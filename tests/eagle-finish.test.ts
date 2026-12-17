import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {missionMarkings} from '../src/data/markings.ts'
// @ts-expect-error a plain module shared with the model build
import {crumple,tile} from '../models/crumple.mjs'
// @ts-expect-error the same for the blankets that hang on it
import {hungHeight} from '../models/lmHardware.mjs'
import gear from '../src/data/spacecraft.json' with {type:'json'}

// The name plate and flag are drawn by the shader in mesh coordinates, so
// the plates in the meshes must sit exactly where the shader expects them.
const shader=readFileSync('src/gpu/surface.wgsl','utf8')
// Finish name to [colour, surface code], read from the model kit's table.
const finishes=Object.fromEntries([...readFileSync('models/kit.mjs','utf8').matchAll(/(\w+):\[["']([0-9a-f]{6})["'],(\d+)\]/g)]
  .map(m=>[m[1],[m[2],+m[3]] as [string,number]]))
const constant=(name:string)=>shader.match(new RegExp('const '+name+'=vec4f\\(([^)]*)\\)'))![1].split(',').map(Number)
function bounds(mesh:string,code:number,along:(x:number,z:number)=>number){
  const file=gunzipSync(readFileSync('public/assets/models/'+mesh+'.mesh')),count=file.readUInt32LE(4)
  const b={lo:Infinity,hi:-Infinity,bottom:Infinity,top:-Infinity,x:0,n:0}
  for(let i=0;i<count;i++){
    const o=16+i*24
    if(file[o+19]!==code)continue
    const x=file.readFloatLE(o),y=file.readFloatLE(o+4),z=file.readFloatLE(o+8),u=along(x,z)
    b.lo=Math.min(b.lo,u);b.hi=Math.max(b.hi,u);b.bottom=Math.min(b.bottom,y);b.top=Math.max(b.top,y);b.x+=x;b.n++
  }
  b.x/=b.n
  return b
}
const near=(a:number,b:number,what:string)=>assert(Math.abs(a-b)<.006,what+': '+a+' vs '+b)
const diagonal=Math.SQRT1_2

test('M64: the name plate is on the black bay right of the ladder, where the shader letters it',()=>{
  const [centre,top,width,height]=constant('lmPlate')
  const b=bounds('descent',finishes.lmPlate[1],(x,z)=>diagonal*(x-z))
  assert(b.n>0,'no plate in the descent stage')
  near(b.lo,centre-width/2,'ladder edge');near(b.hi,centre+width/2,'outer edge')
  near(b.top,top,'top');near(b.bottom,top-height,'bottom')
  // +X is the viewer's right when facing the ladder. AS11-40-5864.
  assert(b.x>1)
  // Low on the bay: under half way up the 1.5 to 3.2 m side.
  assert(top<2.3)
  // About a third of the 1.6 m black bay across, as photographed.
  assert(width>.5&&width<.62&&width/height>1.5&&width/height<1.8)
})
test('M65: the flag is on the MESA blanket, on the half away from the ladder',()=>{
  const [centre,top,width,height]=constant('lmFlag')
  const b=bounds('mesaCase',finishes.lmFlag[1],(x,z)=>diagonal*(x+z))
  assert(b.n>0,'no flag on the MESA')
  near(b.lo,centre-width/2,'outer edge');near(b.hi,centre+width/2,'ladder edge')
  near(b.top,top,'top');near(b.bottom,top-height,'bottom')
  assert(b.x<-1&&centre<-.3)
})
test('a custom flag letters the plate with that country, as on the Saturn',()=>{
  const text=(code:string)=>{
    const m=missionMarkings(code)
    return Array.from(m.subarray(4,4+m[3]),v=>v<0?' ':String.fromCharCode(v-16+65)).join('')
  }
  assert.equal(text('us'),'UNITED STATES')
  assert.equal(text('fr'),'FRANCE')
  assert.equal(text('nz'),'NEW ZEALAND')
  // The shader breaks the name at the space nearest its middle and fits 16 letters.
  for(const code of ['us','fr','nz','gb','de','jp','br'])assert(text(code).length<=16)
})
test('Eagle wears its own finishes',()=>{
  const has=(mesh:string,name:string)=>bounds(mesh,finishes[name][1],x=>x).n>0
  assert(has('descent','lmBlanket')&&has('descent','lmSkinDark')&&has('descent','copperFilm'))
  assert(has('descent','hungGold')&&has('descent','hungCopper')&&has('descent','hungBlack'))
  assert(has('upper','lmSkin'))
  // No other finish may share these codes: the shader keys on them.
  const mine=new Set(['lmBlanket','lmSkin','lmSkinDark','lmSkinPale','lmPlate','lmFlag','hungGold','hungCopper','hungBlack','navRed','navGreen','navWhite','plaque'])
  for(const [name,[,code]] of Object.entries(finishes))if(code>=90&&code<=97)assert(mine.has(name),name+' uses code '+code)
})

// Second pass: real folds in the blankets and struts of the photographed width.
function vertices(mesh:string,code:number){
  const file=gunzipSync(readFileSync('public/assets/models/'+mesh+'.mesh')),count=file.readUInt32LE(4),out:number[][]=[]
  for(let i=0;i<count;i++){
    const o=16+i*24
    if(file[o+19]===code)out.push([file.readFloatLE(o),file.readFloatLE(o+4),file.readFloatLE(o+8)])
  }
  return out
}
test('the crumple repeats exactly, so the baked map tiles and the meshes agree with it',()=>{
  for(const [u,v] of [[.13,.72],[.5,.5],[.99,.01],[0,.31]]){
    assert(Math.abs(crumple(u,v)-crumple(u+1,v-2))<1e-9)
    assert.equal(crumple(u,v),crumple(u,v))
  }
  let lo=Infinity,hi=-Infinity
  for(let i=0;i<4000;i++){const h=crumple(i*.6180339%1,i*.7548777%1);lo=Math.min(lo,h);hi=Math.max(hi,h)}
  // Heights are metres: folds of a few centimetres over a hand's width.
  assert(hi-lo>.03&&hi-lo<.08,'relief '+(hi-lo))
})
test('E103: the blanket behind the ladder is folded in depth and has a ragged lower edge',()=>{
  // Face 0 looks along +Z: its film spans the bay between the corner posts.
  const film=vertices('descent',finishes.hungGold[1]).filter(([x,,z])=>Math.abs(x)<.84&&z>2.19)
  const sheet=film.filter(([,y])=>y>1.75&&y<2.75)
  assert(sheet.length>1000,'only '+sheet.length+' vertices')
  const depth=sheet.map(p=>p[2])
  assert(Math.max(...depth)-Math.min(...depth)>.04,'folds are only '+(Math.max(...depth)-Math.min(...depth))+' m deep')
  const hem=film.filter(([,y])=>y<1.45).map(p=>p[1])
  assert(Math.max(...hem)-Math.min(...hem)>.02,'the hem is straight')
})
test('E103: a crease in the mesh is the same crease the shader mirrors with',()=>{
  // The shader starts from the flat face and adds the folds from the map, so
  // both must read the same place in the tile.
  assert.equal(+shader.match(/const lmTile=([\d.]+);/)![1],tile)
  assert(shader.includes('vec2f(.37,.61)*f32(i)+select(select(0.,.83,tint.g/tint.r<.55),1.31,k==97)'))
  for(const [id,shift] of [['hungGold',0],['hungCopper',.83],['hungBlack',1.31]] as const)for(const bay of [0,2,5,7])
    assert.equal(hungHeight(id,bay,.3,2),crumple((.3+.37*bay+shift)/tile,(2+.61*bay+shift)/tile))
  const ratio=(name:string)=>parseInt(finishes[name][0].slice(2,4),16)/parseInt(finishes[name][0].slice(0,2),16)
  assert(ratio('hungGold')>.64&&ratio('hungCopper')<.52)
  // The sheet itself stands where the crumple says, away from its loose edges.
  const gold=vertices('descent',finishes.hungGold[1]).filter(([x,y,z])=>x>-.45&&x<0&&y>1.9&&y<2.75&&z>2.2)
  const gaps=gold.map(([x,y,z])=>z-2.264-hungHeight('hungGold',0,x,y)).map(Math.abs).sort((a,b)=>a-b)
  assert(gaps[gaps.length>>1]<.009,'median gap '+gaps[gaps.length>>1])
})
test('M66: the bays are black or amber as photographed',()=>{
  // Outer film on a bay face, by its own axes: across, up, and out.
  const on=(bay:number,codes:number[])=>codes.flatMap(code=>vertices('descent',code)).map(([x,y,z])=>{
    const a=bay*Math.PI/4
    return [x*Math.cos(a)-z*Math.sin(a),y,x*Math.sin(a)+z*Math.cos(a)]
  }).filter(([u,y,out])=>Math.abs(u)<.7&&y>1.75&&y<2.7&&out>2.2)
  const film=[finishes.foil[1],finishes.hungGold[1]],black=[finishes.hungBlack[1],finishes.lmSkinDark[1]]
  // Ladder, +X, rear and -X faces are film (AS11-44-6574, 6581, 6584).
  for(const bay of [0,2,4,6]){assert(on(bay,film).length>500,'bay '+bay);assert.equal(on(bay,black).length,0)}
  // Quad I has black panels (AS11-40-5864), Quad III a black blanket with
  // nothing amber on it but small squares of tape (5915, 5922).
  assert(on(1,black).length>20);assert.equal(on(1,film).length,0)
  assert(on(5,black).length>1000);assert(on(5,film).length<300)
})
test('E23: the plaque is bent round the ladder strut, its own size, where the shader engraves it',()=>{
  const plate=vertices('stair',finishes.plaque[1]),[y,,bend,wide]=constant('plaqueArc')
  assert(plate.length>50)
  const xs=plate.map(p=>p[0]),ys=plate.map(p=>p[1]),zs=plate.map(p=>p[2])
  // 9 inches round the bend and 7 5/8 up the strut.
  near(wide,9*.0254,'width');near(+shader.match(/const plaqueRise=([\d.]+);/)![1],7.625*.0254,'height')
  near(Math.max(...xs),bend*Math.sin(wide/2/bend),'half width')
  const middle=plate.filter(p=>Math.abs(p[0])<.002)
  near(Math.hypot(Math.max(...middle.map(p=>p[1]))-Math.min(...middle.map(p=>p[1])),Math.max(...middle.map(p=>p[2]))-Math.min(...middle.map(p=>p[2]))),7.625*.0254,'rise')
  near((Math.max(...middle.map(p=>p[1]))+Math.min(...middle.map(p=>p[1])))/2,y,'centre')
  // Between two rungs, whose centres are at 1.47 and 1.70 m.
  assert(Math.min(...zs)>3.3&&Math.min(...ys)>1.4&&Math.max(...ys)<1.7)
})
test('E10: the docking and tracking lamps have a finish that goes dark on the Moon',()=>{
  for(const id of ['navRed','navGreen','navWhite'])assert.equal(finishes[id][1],95)
  assert(vertices('upper',95).length>50)
  // Codes 6 and 7 always glow. Only the floodlight inside the cabin keeps one.
  const glowing=[6,7].flatMap(code=>vertices('upper',code))
  assert(glowing.every(([x,,z])=>Math.abs(x)<.8&&z<.5),'a lamp still glows outside')
  assert(/if\(k==95\)\{[^}]*select\(toLinear\(color\)\*2\.,vec3f\(0\.\),scene==3\.\)/.test(shader))
})

test('the primary strut is 0.17 m across, as against the 0.94 m footpad in AS11-40-5915',()=>{
  const [cy,cz]=gear.clevis,[py,pz]=gear.knee,len=Math.hypot(py-cy,pz-cz)
  const radius=([x,y,z]:number[])=>{
    const t=((y-cy)*(py-cy)+(z-cz)*(pz-cz))/len
    return Math.hypot(x,y-cy-t*(py-cy)/len,z-cz-t*(pz-cz)/len)
  }
  const film=vertices('strut',finishes.silverFoil[1]).map(radius)
  assert(film.length>20)
  // Film and its tape bands: 0.16 to 0.19 m across, where it was 0.26 to 0.33.
  // The copper half stands 13 mm inboard, so its hidden side is nearer the axis.
  assert(Math.max(...film)<.095&&Math.min(...film)>.067,'film radius '+Math.min(...film)+' to '+Math.max(...film))
  // It still runs the whole way between the two joints the gear turns on.
  const along=vertices('strut',finishes.silverFoil[1]).map(([,y,z])=>((y-cy)*(py-cy)+(z-cz)*(pz-cz))/len/len)
  assert(Math.min(...along)<.01&&Math.max(...along)>.99)
})

test('E103: film facing black sky is dark red, not black, and its highlights whiten at a slant',()=>{
  // Crinkle finer than the map sends part of the light into a wide lobe. The
  // share is fitted to AS11-40-5864, whose median tone on the film is a tenth
  // of its highlights (sRGB 35,21,20 against 197,145,95).
  const share=+shader.match(/const filmHaze=([\d.]+);/)![1]
  assert(share>.15&&share<.45,'haze '+share)
  assert(/mix\(seen\.sharp,seen\.wide,filmHaze\)/.test(shader))
  // The Kapton's own face reflects white light: (n-1)^2/(n+1)^2 at n = 1.7.
  const n=+shader.match(/const kaptonIndex=([\d.]+);/)![1],r0=((n-1)/(n+1))**2
  assert(r0>.06&&r0<.075)
  assert(/fn kaptonFilm[\s\S]*?face\+sqr\(1\.-face\)\*tinted/.test(shader))
})
