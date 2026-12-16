import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {missionMarkings} from '../src/data/markings.ts'
// @ts-expect-error a plain module shared with the model build
import {crumple} from '../models/crumple.mjs'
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
  assert(has('upper','lmSkin'))
  // No other finish may share these codes: the shader keys on them.
  const mine=new Set(['lmBlanket','lmSkin','lmSkinDark','lmSkinPale','lmPlate','lmFlag'])
  for(const [name,[,code]] of Object.entries(finishes))if(code>=90&&code<=93)assert(mine.has(name),name+' uses code '+code)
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
  assert(hi-lo>2.5&&hi-lo<6,'relief '+(hi-lo))
})
test('E103: the blanket behind the ladder is folded in depth and has a ragged lower edge',()=>{
  // Face 0 looks along +Z: its amber blanket spans the bay between the corner posts.
  const sheet=vertices('descent',finishes.copperFilm[1]).filter(([x,y,z])=>Math.abs(x)<.8&&y>1.5&&y<2.55&&z>2.19)
  assert(sheet.length>1000,'only '+sheet.length+' vertices')
  const depth=sheet.map(p=>p[2])
  assert(Math.max(...depth)-Math.min(...depth)>.06,'folds are only '+(Math.max(...depth)-Math.min(...depth))+' m deep')
  const hem=vertices('descent',finishes.copperFilm[1]).filter(([x,y,z])=>Math.abs(x)<.8&&y<1.55&&y>1.38&&z>2.2).map(p=>p[1])
  assert(Math.max(...hem)-Math.min(...hem)>.02,'the hem is straight')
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
  assert(Math.max(...film)<.095&&Math.min(...film)>.07,'film radius '+Math.min(...film)+' to '+Math.max(...film))
  // It still runs the whole way between the two joints the gear turns on.
  const along=vertices('strut',finishes.silverFoil[1]).map(([,y,z])=>((y-cy)*(py-cy)+(z-cz)*(pz-cz))/len/len)
  assert(Math.min(...along)<.01&&Math.max(...along)>.99)
})
