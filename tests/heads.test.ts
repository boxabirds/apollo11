import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Ray,type Vector3} from 'three'
import {type Frame,headMaterials,M,V} from '../src/gpu/geometry.ts'
import {eyesAt,packSight,drawHead} from '../src/world/heads.ts'
import {capMesh,headNames,headParts,type HeadName} from '../src/world/headMeshes.ts'
import {emblem} from '../src/world/suitPatches.ts'
import {World} from '../src/world/world.ts'
import {SightMesh} from './sight-line.ts'

const crew:HeadName[]=['commander','lander','pilot'],team:HeadName[]=['leader','helper','technician']
const meshes=new Map<string,SightMesh>()
const mesh=(name:string)=>meshes.get(name)??meshes.set(name,SightMesh.read(name)).get(name)!
const near=(name:HeadName)=>mesh(headParts.get(name)!.near)
// Eye centres and radii as the shader has them.
const table=[...readFileSync('src/gpu/heads.wgsl','utf8').matchAll(/Head\(vec4f\(([^)]+)\),vec4f\(([^)]+)\)/g)].map(m=>[m[1],m[2]].map(v=>v.split(',').map(Number)))
const eyes=(name:HeadName)=>table[headNames.indexOf(name)]

test('a sight packs into bits the shader reads back, exact in a float',()=>{
  // As headSight in skin.wgsl.
  const read=(c:number)=>[(c&63)/63,((c>>6&127)/63.5-1)*.6,((c>>13&255)/127.5-1)*.45]
  for(const blink of [0,.4,1])for(const yaw of [-.6,-.13,0,.42])for(const pitch of [-.45,0,.3]){
    const code=packSight({blink,yaw,pitch}),back=read(code)
    assert.equal(Math.fround(code),code)
    for(const [i,x] of [blink,yaw,pitch].entries())assert(Math.abs(back[i]-x)<.009,back+' for '+[blink,yaw,pitch])
  }
})
test('both eyes meet on what a man looks at, near or far',()=>{
  // Eyes that stay parallel look through a man an arm's length away: that is a blank stare.
  const wgsl=readFileSync('src/gpu/skin.wgsl','utf8')
  assert.match(wgsl,/sight\.y-=sign\(x\)\*f32\(\(c>>21u\)&7u\)\*meetStep/)
  const step=+wgsl.match(/const meetStep=([.\d]+)/)![1]
  for(const name of crew)for(const distance of [.45,.86,1.6,30]){
    let code=0
    const f={cam:{eye:V(0,.16,1),fov:40},clock:3,draw:(n:string,_m:unknown,...r:unknown[])=>{if(n.startsWith('head'))code=r[3] as number}} as unknown as Frame
    drawHead(f,name,M(),false,V(0,.16,.05+distance))
    const [left,right]=eyes(name),apart=left[0]-right[0],needed=Math.atan(apart/2/(distance+.05-left[2]))
    assert(Math.abs((code>>21&7)*step-needed)<=step*.51+.002,`${name} at ${distance} m: ${((code>>21&7)*step).toFixed(3)} for ${needed.toFixed(3)}`)
  }
})
test('every man blinks, looks about without leaving his task, and never in step with another',()=>{
  const step=.02,span=120,shut:boolean[][]=[]
  for(let seed=1;seed<=headNames.length;seed++){
    let blinks=0,last=false,fixed=0,longest=0,before={yaw:9,pitch:9}
    const track:boolean[]=[]
    for(let t=0;t<span;t+=step){
      const e=eyesAt(t,seed,.1,-.16)
      assert(Math.abs(e.yaw)<=.42&&Math.abs(e.pitch)<=.3&&e.blink>=0&&e.blink<=1)
      const closed=e.blink>.8;if(closed&&!last)blinks++
      last=closed;track.push(closed)
      fixed=Math.hypot(e.yaw-before.yaw,e.pitch-before.pitch)<1e-4&&!closed?fixed+step:0
      longest=Math.max(longest,fixed);before={yaw:e.yaw,pitch:e.pitch}
    }
    assert(blinks>=18&&blinks<=50,blinks+' blinks in two minutes')
    assert(longest<4,'stared for '+longest+' s')
    shut.push(track)
  }
  for(let i=1;i<shut.length;i++){
    const both=shut[i].filter((x,j)=>x&&shut[0][j]).length,own=shut[i].filter(Boolean).length
    assert(both<own*.4,'men 1 and '+(i+1)+' blink together')
  }
})
test('the six men are different men',()=>{
  // Depth of the face at points across it, about each head's own eyes.
  const face=(name:HeadName)=>[-40,-20,0,20,40].flatMap(x=>[60,30,-20,-40,-60,-80].map(y=>near(name).firstHit(new Ray(V(x/1000,.177+y/1000,.3),V(0,0,-1)))?.z??0))
  // Breadth of the head at heights from the chin to the crown: two men can share a relief and not an outline.
  const breadth=(name:HeadName)=>[-90,-75,-60,-40,-20,0,20,45,70].map(y=>[1,-1].reduce((w,s)=>w+Math.abs(near(name).firstHit(new Ray(V(s*.3,.177+y/1000,.035),V(-s,0,0)))?.x??0),0))
  const faces=headNames.map(name=>[...face(name),...breadth(name)])
  for(let i=0;i<faces.length;i++)for(let j=0;j<i;j++){
    const apart=faces[i].reduce((s,z,k)=>s+Math.abs(z-faces[j][k]),0)/faces[i].length
    assert(apart>.0015,headNames[i]+' and '+headNames[j]+' differ by '+(apart*1000).toFixed(1)+' mm')
  }
})
test('each man has eyes a man\'s distance apart in a skull of a man\'s breadth',()=>{
  // The first crew heads had 68 to 72 mm between the pupils in skulls 145 mm across, which read as long, tall faces.
  // Bounds in mm: about the 1st to 99th percentile of men's pupil distance and head breadth (estimate).
  const pupils=[56,72],skull=[138,175],share=[.36,.46]
  for(const name of headNames){
    const [l,r]=eyes(name),apart=(l[0]-r[0])*1000
    let broad=0
    for(let y=.215;y<=.25;y+=.005)for(let z=-.05;z<=.03;z+=.01)broad=Math.max(broad,[1,-1].reduce((w,s)=>w+Math.abs(near(name).firstHit(new Ray(V(s*.3,y,z),V(-s,0,0)))?.x??0),0)*1000)
    const seen=name+': '+apart.toFixed(1)+' mm between the pupils, skull '+broad.toFixed(1)+' mm'
    assert(apart>pupils[0]&&apart<pupils[1]&&broad>skull[0]&&broad<skull[1]&&apart/broad>share[0]&&apart/broad<share[1],seen)
  }
})
test('every eyeball is the size of a man\'s, and his upper lids rest on it',()=>{
  const least=.0104,most=.0130,gap=.002,fold=.004,below=.7,step=.0003,onBall=.00015 // metres, radians; a grown man's eye is about 12 mm in radius, a lid is under 2 mm thick, and the roll of skin over the edge of a lid stands under 4 mm off it
  // The lander's head was accepted by eye before eyeballs had one size: his are larger, and hidden but for the iris.
  for(const name of headNames.filter(n=>n!=='lander'))for(const [x,y,z,r] of eyes(name)){
    assert(r>least&&r<most,name+' has an eye of radius '+(r*1000).toFixed(1)+' mm')
    for(const dx of [-.004,0,.004]){
      // Up over the ball to the first of the upper lid. A lash can stand before it, so the nearest of a few hits is the lid.
      const lid:number[]=[]
      for(let up=0;up<.012&&lid.length<4;up+=step){
        const off=(near(name).firstHit(new Ray(V(x+dx,y+up,.4),V(0,0,-1)))?.distanceTo(V(x,y,z))??0)-r
        if(off>onBall)lid.push(off)
      }
      assert(lid.length,name+' has no upper lid at '+dx*1000)
      const off=Math.min(...lid)
      assert(off<fold,name+' has a fold of skin '+(off*1000).toFixed(1)+' mm off the eye at '+dx*1000)
      // The fold hides the edge itself from the front: seen from below, that edge rests on the ball.
      const up=V(0,Math.sin(below),-Math.cos(below)),edge:number[]=[]
      for(let rise=0;rise<.014&&edge.length<4;rise+=step){
        const from=V(x+dx,y+rise*Math.cos(below),z+rise*Math.sin(below)),hit=near(name).firstHit(new Ray(from.addScaledVector(up,-.3),up)),off=(hit?.distanceTo(V(x,y,z))??0)-r
        if(hit&&hit.y>y&&off>onBall)edge.push(off) // lower down it is the other lid
      }
      assert(edge.length&&Math.min(...edge)<gap,name+' has the edge of a lid '+(Math.min(...edge)*1000).toFixed(1)+' mm off the eye at '+dx*1000)
    }
  }
})
test('no line of sight passes beside an eye into the hollow of the head',()=>{
  const out=.018,up=.008,step=.001,behind=.03 // metres
  for(const name of headNames)for(const [x,y,z] of eyes(name))for(let dx=-out;dx<=out;dx+=step)for(let dy=-up;dy<=up;dy+=step){
    const hit=near(name).firstHit(new Ray(V(x+dx,y+dy,.4),V(0,0,-1)))
    assert(hit&&hit.z>z-behind,name+' is open at '+[dx*1000,dy*1000].map(v=>v.toFixed(0))+' mm from an eye')
  }
})
test('only the lining of the lids carries the mark that turns skin into the white of an eye',()=>{
  for(const name of headNames)for(const id of [headParts.get(name)!.near,headParts.get(name)!.far]){
    const b=gunzipSync(readFileSync('public/assets/models/'+id+'.mesh')),count=b.readUInt32LE(4);let marked=0
    for(let i=0;i<count;i++){
      const o=16+24*i;if(b[o+19]!==140||b[o+17]!==255)continue
      const at=[0,4,8].map(k=>b.readFloatLE(o+k)),off=Math.min(...eyes(name).map(([x,y,z])=>Math.hypot(at[0]-x,at[1]-y,at[2]-z)))
      marked++;assert(off<.021,id+' has eye white '+(off*1000).toFixed(0)+' mm from the eye')
    }
    if(id===headParts.get(name)!.near)assert(marked>0,id+' has no lining') // a far eye is too small to need one
  }
})
test('shut lids cover the ball of every eye, and are skin in the light, not a dark hole',()=>{
  // Lids turned about the eye as headSkinning in skin.wgsl turns them at a full blink.
  const range=1.1,least=.006,liftRange=.4,marked=255,dark=60,skin=140,ball=141
  for(const name of headNames)for(const id of [headParts.get(name)!.near,headParts.get(name)!.far]){
    const b=gunzipSync(readFileSync('public/assets/models/'+id+'.mesh')),count=b.readUInt32LE(4),indices=b.readUInt32LE(8),rows=16,wide=(b.length-rows-24*count)/indices>=4
    const p:Vector3[]=[],finish:number[]=[],sky:number[]=[],ahead:number[]=[]
    for(let i=0;i<count;i++){
      const o=rows+24*i,v=V(b.readFloatLE(o),b.readFloatLE(o+4),b.readFloatLE(o+8)),turn=(b[o+16]-128)/127*range,off=1+b.readInt8(o+15)/127*liftRange,ny=b.readInt8(o+13),nz=b.readInt8(o+14)
      ahead.push((nz*Math.cos(turn)-ny*Math.sin(turn))/127)
      finish.push(b[o+19]);sky.push(b[o+17])
      if(b[o+19]===skin&&(Math.abs(turn)>=least||off!==1)){
        const [x,y,z]=eyes(name)[v.x>0?0:1],r=v.sub(V(x,y,z)),s=Math.sin(turn),c=Math.cos(turn)
        v.set(x+r.x,y+off*(r.y*c+r.z*s),z+off*(r.z*c-r.y*s))
      }
      p.push(v)
    }
    const at=(k:number)=>wide?b.readUInt32LE(rows+24*count+4*k):b.readUInt16LE(rows+24*count+2*k)
    const tri=[...Array(indices/3).keys()].map(k=>[at(3*k),at(3*k+1),at(3*k+2)]).filter(t=>t.every(i=>finish[i]===skin||finish[i]===ball))
    for(const [x,y] of eyes(name))for(const dx of [-.008,-.004,0,.004,.008])for(const dy of [-.004,0,.004,.007]){
      const ray=new Ray(V(x+dx,y+dy,.4),V(0,0,-1)),hit=V();let best=Infinity,face:number[]|undefined
      for(const t of tri){
        if(Math.min(...t.map(i=>Math.hypot(p[i].x-x,p[i].y-y)))>.012)continue
        if(ray.intersectTriangle(p[t[0]],p[t[1]],p[t[2]],false,hit)&&.4-hit.z<best){best=.4-hit.z;face=t}
      }
      const where=id+' at '+[dx*1000,dy*1000]+' mm from the eye'
      assert(face&&face.every(i=>finish[i]===skin),where+' shows the ball through shut lids')
      const light=face.map(i=>sky[i]).filter(g=>g<marked);assert(light.length&&light.reduce((a,g)=>a+g,0)/light.length>dark,where+' is dark: '+light)
      assert(face.reduce((a,i)=>a+ahead[i],0)/3>.1,where+' faces '+face.map(i=>ahead[i].toFixed(2))+' ahead, away from the light')
    }
  }
})
test('no upper lid turns its folded inner side out as a man looks down',()=>{
  // The lines of headSkinning in skin.wgsl that turn a lid, run as they stand in the shader.
  const wgsl=readFileSync('src/gpu/skin.wgsl','utf8'),shader=wgsl.slice(wgsl.indexOf('fn headSkinning'))
  const js=(code:string)=>code.replace(/\/\/.*/g,'').replace(/\blet /g,'var ').replace(/vec[23]f\(([^)]*)\)/g,(_,v)=>'(([x,y,z])=>({x,y,z}))(['+v+'])').replace(/:(vec3f|f32)/g,'').replace(/->f32/g,'').replace(/\bfn /g,'function ')
  const constants=[...wgsl.matchAll(/^const lid(?:Follows|Rests|Travel)=[^;]+;/gm)].map(m=>js(m[0])).join('\n')
  const lines=shader.slice(shader.indexOf('// The upper lid also rides'),shader.indexOf('var w=vec3f'))
  const maths={abs:Math.abs,max:Math.max,sin:Math.sin,cos:Math.cos,sat:(x:number)=>Math.min(1,Math.max(0,x)),select:(no:unknown,yes:unknown,if_:boolean)=>if_?yes:no,
    smoothstep:(a:number,b:number,x:number)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)}}
  const lid=new Function(...Object.keys(maths),'sight','turn','lift',constants+'\n'+js(wgsl.match(/^fn lidShut.*$/m)?.[0]??'')+'\n'+js(lines)+'\nreturn [s,q,off]').bind(null,...Object.values(maths)) as (sight:{x:number,y:number,z:number},turn:number,lift:number)=>number[]
  const range=1.1,liftRange=.4,skin=140,ball=141,lining=255,step=.0005,corner=.010,most=2 // metres; hits of a grid of rays
  for(const name of crew){
    const b=gunzipSync(readFileSync('public/assets/models/'+headParts.get(name)!.near+'.mesh')),count=b.readUInt32LE(4),indices=b.readUInt32LE(8),rows=16
    const [x,y,z]=eyes(name)[1],near:number[][]=[],a=V(),c=V(),n=V(),hit=V()
    for(let i=0;i<indices;i+=3){
      const t=[0,1,2].map(k=>b.readUInt32LE(rows+24*count+4*(i+k)))
      if(t.every(k=>(b[rows+24*k+19]===skin||b[rows+24*k+19]===ball)&&Math.hypot(b.readFloatLE(rows+24*k)-x,b.readFloatLE(rows+24*k+4)-y)<.024&&b.readFloatLE(rows+24*k+8)>z-.012))near.push(t)
    }
    for(const pitch of [0,-.1,-.2,-.3]){
      const at=new Map<number,Vector3>()
      for(const k of new Set(near.flat())){
        const o=rows+24*k,v=V(b.readFloatLE(o),b.readFloatLE(o+4),b.readFloatLE(o+8)),turn=(b[o+16]-128)/127*range,lift=b.readInt8(o+15)/127*liftRange
        if(b[o+19]===skin&&(Math.abs(turn)>=.006||Math.abs(lift)>=.012)){
          const [s,q,off]=lid({x:0,y:0,z:pitch},turn,lift),ry=v.y-y,rz=v.z-z
          v.set(v.x,y+off*(ry*q+rz*s),z+off*(rz*q-ry*s))
        }
        at.set(k,v)
      }
      let inner=0
      // From the outer corner to short of the inner one, where flesh shows in every eye.
      for(let dx=-.013;dx<corner;dx+=step)for(let dy=-.004;dy<.012;dy+=step){
        const ray=new Ray(V(x+dx,y+dy,.4),V(0,0,-1));let best=Infinity,back=false
        for(const t of near){
          const [p,r,u]=t.map(k=>at.get(k)!)
          if(!ray.intersectTriangle(p,r,u,false,hit)||.4-hit.z>=best)continue
          best=.4-hit.z;n.crossVectors(a.subVectors(r,p),c.subVectors(u,p))
          back=n.z<0&&t.every(k=>b[rows+24*k+19]===skin&&b[rows+24*k+16]<128&&b[rows+24*k+17]<lining)
        }
        if(back)inner++
      }
      assert(inner<=most,name+' shows the inner side of a lid at '+inner+' points, looking '+-pitch+' rad down')
    }
  }
})
test('the cornea lifts the skin of a lower lid that lies on it, and does not come through',()=>{
  const front=1.086 // of the ball's radius, how far the top of the cornea stands from its middle (corneaOf in skin.wgsl)
  const lies=headNames.filter(name=>{
    const b=gunzipSync(readFileSync('public/assets/models/'+headParts.get(name)!.near+'.mesh')),count=b.readUInt32LE(4)
    return eyes(name).some(([x,y,z,r])=>[...Array(count).keys()].some(i=>{
      const o=16+24*i,d=V(b.readFloatLE(o)-x,b.readFloatLE(o+4)-y,b.readFloatLE(o+8)-z)
      return b[o+19]===140&&b[o+16]===128&&Math.abs(b.readInt8(o+15)/127*.4)<.012&&d.y<0&&d.z>.7*r&&d.length()<front*r
    }))
  })
  assert(lies.length>0) // or this test guards nothing
  const wgsl=readFileSync('src/gpu/skin.wgsl','utf8'),turn=wgsl.slice(wgsl.indexOf('fn headSkinning'),wgsl.indexOf('// The upper lid also rides'))
  for(const [line] of turn.matchAll(/.*return mat2x3f\(pos,nor\).*/g))assert(/if\(kind==headHair\)|lidRides\.y\*eye\.w/.test(line),'skin on the cornea of '+lies+' is left where it is: '+line.trim())
})
test('the hairs of a brow stand on the brow in the man\'s own photographs, and are no lighter than it',()=>{
  // Read off the skin map, seen from the front: m outward from the middle of the eye, and above it, on his left and right.
  const painted:Record<string,[number,number,number][]>={commander:[[-.004,.0168,.0162],[.004,.0179,.0171],[.012,.0204,.0184]],pilot:[[-.004,.0166,.0161],[.004,.0169,.0162],[.012,.018,.0165]],lander:[[-.004,.0145,.0161],[.004,.0174,.0175],[.012,.0179,.0183]]}
  const core:Record<string,number>={commander:.118,pilot:.108,lander:.17},about=.0015,off=.0016 // green of the paint's dark core; m
  for(const name of crew){
    const b=gunzipSync(readFileSync('public/assets/models/'+headParts.get(name)!.near+'.mesh')),count=b.readUInt32LE(4),index=headNames.indexOf(name)
    const hairs:Vector3[]=[];for(let i=0;i<count;i++){const o=16+24*i;if(b[o+19]===142&&Math.abs(b[o+16]-128)<1)hairs.push(V(b.readFloatLE(o),b.readFloatLE(o+4),b.readFloatLE(o+8)))}
    for(const [k,[x,y]] of eyes(name).entries())for(const [out,...up] of painted[name]){
      const here=hairs.filter(p=>Math.abs((k?-1:1)*(p.x-x)-out)<about&&p.y>y+.004&&p.y<y+.03).map(p=>p.y-y)
      assert(here.length>5,name+' has no brow at '+out*1000)
      const at=here.reduce((a,v)=>a+v,0)/here.length
      assert(Math.abs(at-up[k])<off,`${name}'s ${k?'right':'left'} brow has its hairs ${((at-up[k])*1000).toFixed(1)} mm above the paint, ${out*1000} mm out`)
    }
    // By the nose the paint ends 8 to 12 mm in from the middle of the eye. Hairs on the bare skin there stand alone.
    for(const [k,[x,y]] of eyes(name).entries()){const lone=hairs.filter(p=>p.x*x>0&&(k?-1:1)*(p.x-x)<-(name==='pilot'?.0115:.014)&&p.y>y+.004&&p.y<y+.035).length;assert(lone<4,name+' has '+lone+' points of brow hair on the bare skin by his nose')}
    const row=readFileSync('src/gpu/heads.wgsl','utf8').split('\n').filter(l=>l.startsWith('  Head('))[index],colour=[...row.matchAll(/vec4f\(([^)]+)\)/g)][4][1].split(',').map(Number)
    assert(colour[1]<=core[name],name+' has brow hairs of '+colour[1]+' green, lighter than the paint')
  }
})
test('the white of an eye and the lining behind the lid share colour, sky and the way they face, so that no edge shows',()=>{
  const wgsl=readFileSync('src/gpu/skin.wgsl','utf8'),part=(from:string,to:string)=>wgsl.slice(wgsl.indexOf(from),wgsl.indexOf(to))
  const lining=part('if(base.g>.9985||inner)','// What the head hides from the sky'),ball=part('fn eyeFinish','const strandPixels')
  for(const [name,code] of [['lining',lining],['ball',ball]]){
    assert.match(code,/eyeWhite\(abs\(d\.x\),h\.skin\.rgb,/,'the '+name+' has a white of its own')
    assert.match(code,/f\.ao=.*cornerSky/,'the '+name+' has a sky of its own at the corner')
  }
  // The light of a room is looked up by the normal of the vertex, so there the lining faces as the ball does.
  assert.match(part('fn headSkinning','fn skinFinish'),/1\.-smoothstep\(0\.,cornerFlesh,length\(w\)-eye\.w\),base\.g>\.9985\)/)
})
test('the communications cap and the cloth cap leave every eye clear',()=>{
  for(const [names,worn] of [[crew,''],[crew,'headset'],[team,'padCap']] as const)for(const name of names)for(const cap of [worn||capMesh(name)])for(const [x,y,z,r] of eyes(name)){
    for(const dx of [-.009,0,.009])for(const dy of [-.005,0,.004])for(const yaw of [-.35,0,.35]){
      const at=V(x+dx,y+dy,z+r*.8),toward=V(Math.sin(yaw),0,Math.cos(yaw))
      const hit=mesh(cap).firstHit(new Ray(at.clone().addScaledVector(toward,.004),toward))
      assert(!hit||hit.distanceTo(at)>.05,cap+' covers an eye of '+name+' at '+[dx,dy,yaw])
    }
  }
})
test('Armstrong\'s fringe falls from under the edge of his cap and leaves his eyes and brows clear',()=>{
  // AS11-37-5528, 6900844: it sweeps from under the white strip almost level to his right temple.
  const fringe=mesh('fringeCommander'),face=near('commander'),cap=mesh('carrier')
  const ahead=(x:number,y:number)=>new Ray(V(x,y,.3),V(0,0,-1)),top=.285,strip=.268
  let shown=0,right=0
  for(let x=-.05;x<=.05;x+=.001)for(let y=.235;y<strip;y+=.001){
    const lock=fringe.firstHit(ahead(x,y));if(!lock)continue
    const skin=face.firstHit(ahead(x,y)),cloth=cap.firstHit(ahead(x,y))
    if(skin&&lock.z>skin.z&&(!cloth||lock.z>cloth.z)){shown++;if(x<0)right++}
  }
  assert(shown>120&&shown<1100,'fringe covers '+shown+' mm2 of his forehead')
  assert(right>shown*.6,'it falls to his right: '+right+' of '+shown)
  let lowest=9
  for(const p of fringe.points){
    lowest=Math.min(lowest,p.y);assert(p.y<top,'above the hem at '+p.y)
    if(p.y<=strip)continue
    const out=p.clone().sub(V(0,.19,0)).normalize(),skin=face.firstHit(new Ray(p.clone().addScaledVector(out,.05),out.negate()))
    assert(!skin||p.distanceTo(skin)<.004,'would come through the strip at '+p.toArray().map(q=>(q*1000).toFixed(0)))
  }
  assert(lowest>.225,'hangs into his brows: '+lowest)
})
test('no face or ear comes through the communications cap, the headset band or the cloth cap',()=>{
  for(const name of crew){
    let out=0,all=0
    for(let a=.5;a<=1.5;a+=.1)for(let y=.2;y<=.29;y+=.01)for(const s of [-1,1]){
      const d=V(s*Math.sin(a*Math.PI/1.6),0,Math.cos(a*Math.PI/1.6)),ray=new Ray(V(0,y,-.01).addScaledVector(d,.4),d.clone().negate())
      const cap=mesh(capMesh(name)).firstHit(ray),skin=near(name).firstHit(ray)
      if(!cap||!skin)continue
      all++;if(skin.distanceTo(ray.origin)<cap.distanceTo(ray.origin)-.0005)out++
    }
    assert(all>40&&out<all*.02,name+' shows through the cap at '+out+' of '+all)
  }
})
test('no nose or brow comes through the swimmers\' masks',()=>{
  // Seen from ahead, from the brow to below the nose and across the width of the glass.
  for(const name of team)for(let x=-.06;x<=.06;x+=.006)for(let y=.128;y<=.205;y+=.005){
    const ray=new Ray(V(x,y,.4),V(0,0,-1)),hood=mesh('frogmanHood').firstHit(ray),skin=near(name).firstHit(ray)
    if(hood&&skin&&hood.z>.09)assert(skin.z<hood.z,name+' shows through the mask at '+[x.toFixed(3),y.toFixed(3)])
  }
})
test('every head takes the pipeline of its own, and nothing else does',()=>{
  const bytes=(id:string)=>{const b=gunzipSync(readFileSync('public/assets/models/'+id+'.mesh'));return new Uint8Array(b.subarray(16,16+24*b.readUInt32LE(4)))}
  for(const name of headNames)for(const id of Object.values(headParts.get(name)!))assert(headMaterials(bytes(id)),id)
  for(const id of ['carrier','carrierLander','carrierPilot','headset','padCap','frogman','frogmanHood'])assert(!headMaterials(bytes(id)),id)
})
test('each crew place draws its own man, near and far',()=>{
  if(!globalThis.GPUBufferUsage)Object.assign(globalThis,{GPUBufferUsage:{INDEX:16,VERTEX:32,COPY_DST:8}})
  const w=new World({createBuffer:({size}:GPUBufferDescriptor)=>({getMappedRange:()=>new ArrayBuffer(size),unmap(){}})} as unknown as GPUDevice)
  assert.deepEqual(w.crew.map(c=>c.head),crew)
  assert.deepEqual(w.crew.map(c=>c.name),[emblem.commander,emblem.aldrin,emblem.collins])
  for(const [i,name] of crew.entries()){
    for(const [d,part] of [[.6,'near'],[12,'far']] as const){
      const drawn:string[]=[],stub={cam:{eye:V(0,.16,d),fov:40},clock:3,draw:(id:string)=>{drawn.push(id)}} as unknown as Frame
      drawHead(stub,w.crew[i].head,M(),true)
      assert.deepEqual(drawn,[headParts.get(name)![part],headParts.get(name)![part==='near'?'hair':'thin']])
    }
  }
})
// The least green and blue, as shares of red, among measured people of each brightness of red:
// 100 inner forearms from white to dark brown (NIST, Cooksey, Allen and Tsai 2017,
// doi 10.18434/M38597), as linear sRGB in daylight. A face is redder than a forearm, so a
// paint at this limit is already generous.
const measuredSkin=[[.3,.56,.3],[.35,.54,.29],[.4,.56,.32],[.45,.58,.38],[.5,.62,.4]]
test('no man is painted a more orange skin than any measured one as light as his',()=>{
  const heads=JSON.parse(readFileSync('models/heads.json','utf8')) as Record<string,{tone?:number[]}>
  let men=0
  for(const [name,{tone}] of Object.entries(heads)){
    if(!tone)continue
    const [red,green,blue]=tone,[,leastGreen,leastBlue]=measuredSkin.findLast(([from])=>red>=from)!
    assert(green/red>=leastGreen,`${name}: green is ${(green/red).toFixed(3)} of red, the least measured is ${leastGreen}`)
    assert(blue/red>=leastBlue,`${name}: blue is ${(blue/red).toFixed(3)} of red, the least measured is ${leastBlue}`)
    men++
  }
  assert.equal(men,table.length)
})
test('skin in the shade of a helmet has no red line where it turns from the sun, and in the open the light still wraps',()=>{
  const wgsl=readFileSync('src/gpu/skin.wgsl','utf8'),surface=readFileSync('src/gpu/surface.wgsl','utf8')
  const old='mix(1.,sunlit,smoothstep(0.,.12,s))',body=wgsl.match(/fn skinOpen\(s:f32,sunlit:f32,around:f32\)->f32\{return ([^;]*);\}/)?.[1]??old
  const smoothstep=(a:number,b:number,x:number)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)},mix=(a:number,b:number,t:number)=>a+(b-a)*t
  const open=new Function('s','sunlit','around','mix','smoothstep','const skinTurns=.12;return '+body) as (s:number,sunlit:number,around:number,m:typeof mix,k:typeof smoothstep)=>number
  // The sun's map is not asked about a surface that faces away, so there it says 1 even in the shade.
  for(let s=-.17;s<=1;s+=.01)assert(open(s,s>0?0:1,0,mix,smoothstep)<.001,'lit in the shade at '+s.toFixed(2))
  for(let s=-.17;s<=0;s+=.01)assert.equal(open(s,0,1,mix,smoothstep),1)
  assert.equal(open(.5,1,1,mix,smoothstep),1)
  assert.match(surface,/around=shadow\(\(g\.lightVP\*vec4f\(in\.pos\+head\.soft\*skinClear\.x\+l\*skinClear\.y,1\.\)\)\.xyz,1\.\)/)
})
test('pores hardly show in matte light, in a room as in the sun, and no relief is steeper where the skin map is squeezed',()=>{
  const read=(name:string)=>readFileSync('src/gpu/'+name+'.wgsl','utf8'),skin=read('skin'),light=read('light'),surface=read('surface')
  const shows=skin.match(/const poreShows=vec3f\(([^)]+)\)/)?.[1].split(',').map(Number)??[1,1,1],least=.35,slope=.27 // cosine to the lamps that indoorShade divides by, and the steepest side of a pore 0.085 mm deep
  // The change of green light across a pore lit from the side: over a third, it is a pit.
  assert(shows[1]*slope/least<.35,'a pore changes the light of a cabin lamp by '+(100*shows[1]*slope/least).toFixed(0)+'%')
  assert.match(light,/let grain=mix\(vec3f\(dot\(matte\.broad,l\)\),vec3f\(dot\(n,l\)\),matte\.keeps\)/)
  assert.match(skin,/let near=mix\(vec3f\(sat\(dot\(f\.broad,l\)\)\),vec3f\(nl\),poreShows\)/)
  // Deep in a room and in a doorway the light takes two ways through surface.wgsl. Both have the skin's own.
  const chosen=surface.indexOf('matte=Matte(head.broad,poreShows)'),calls=[...surface.matchAll(/roomShade\(in,n,(\w+)/g)]
  assert.equal(calls.length,2);for(const call of calls)assert(call[1]==='matte'&&chosen>0&&chosen<call.index,'a room lights skin by its pores')
  // On every head some skin that shows has the map squeezed past what the relief is drawn for.
  const dense=Number(skin.match(/const skinDense=([\d.]+)/)?.[1]??Infinity)
  for(const name of headNames){
    const b=gunzipSync(readFileSync('public/assets/models/'+headParts.get(name)!.near+'.mesh')),count=b.readUInt32LE(4),size=b.readUInt32LE(8);let all=0,squeezed=0
    for(let i=0;i<size;i+=3){
      const o=[0,1,2].map(k=>16+24*b.readUInt32LE(16+24*count+4*(i+k)));if(o.some(k=>b[k+19]!==140||b[k+17]>=254))continue
      const [p,q,r]=o.map(k=>V(b.readFloatLE(k),b.readFloatLE(k+4),b.readFloatLE(k+8))),[s,t,w]=o.map(k=>[b.readUInt16LE(k+20)/65535,b.readUInt16LE(k+22)/65535])
      if(p.z<.05||p.y<.09||p.y>.24)continue
      q.sub(p);r.sub(p);const area=V().crossVectors(q,r).length();if(area<1e-10)continue
      const n=V().crossVectors(q,r).divideScalar(area),across=V().crossVectors(r,n),along=V().crossVectors(n,q)
      const steep=Math.max(...[0,1].map(k=>V().addScaledVector(across,t[k]-s[k]).addScaledVector(along,w[k]-s[k]).length()/area))
      all+=area;if(steep>dense)squeezed+=area
    }
    assert(squeezed/all>.005&&squeezed/all<.12,name+' has '+(100*squeezed/all).toFixed(1)+'% of the skin of his face squeezed in the map')
  }
  assert.match(skin,/let pores=\(fine\.rg-\.502\)\*2\.\*skinSlope\*loaded\/dense;/);assert.match(skin,/let lines=.*\*loaded\/dense;/)
})
test('a strand of hair only a pixel or two wide is drawn flat, so that its round side does not sparkle',()=>{
  const wgsl=readFileSync('src/gpu/skin.wgsl','utf8'),hair=wgsl.slice(wgsl.indexOf('fn hairFinish'),wgsl.indexOf('fn headFinish'))
  const [from,to]=wgsl.match(/const strandPixels=vec2f\(([\d.]+),([\d.]+)\)/)?.slice(1).map(Number)??[9,10]
  // Armstrong's fringe in Eagle: strands of 0.6 mm where a pixel is 0.4 mm. In a near view a pixel is 0.05 mm.
  const round=(pixel:number)=>{const t=Math.min(1,Math.max(0,(pixel/.0006-from)/(to-from)));return 1-t*t*(3-2*t)}
  assert.equal(round(.0004),0);assert(round(.00005)>.9)
  assert.match(hair,/smoothstep\(strandPixels\.x,strandPixels\.y,fwidth\(locks\)\)/)
  assert.match(hair,/f\.normal=normalize\(n\+across\*\(\(id-\.5\)\*1\.1\*drawn\+/)
})
test('the solid layer under a capped man\'s hair ends inside his hairline, so that the painted roots make its edge',()=>{
  const list=(name:string)=>readFileSync('src/gpu/skin.wgsl','utf8').match(new RegExp('const '+name+'=array<f32,\\d+>\\(([^)]+)\\)'))![1].split(',').map(Number)
  const bearings=list('hairBearings').slice(5),lows=list('hairLows'),solid=140,out=.2,inside=.005 // byte of open sky that only this layer has; m
  const foot=+readFileSync('src/gpu/skin.wgsl','utf8').match(/const hairFoot=([.\d]+)/)![1],soft=.013 // m the painted roots thin out over, ragged edge and all
  assert(foot<=Math.min(...lows)-soft,'the painted roots are cut off')
  const low=(b:number)=>{let k=0;while(k<bearings.length-2&&b>bearings[k+1])k++;return lows[k]+(lows[k+1]-lows[k])*(b-bearings[k])/(bearings[k+1]-bearings[k])}
  for(const name of team){
    const b=gunzipSync(readFileSync('public/assets/models/'+headParts.get(name)!.hair+'.mesh')),n=b.readUInt32LE(4),m=b.readUInt32LE(8),faces:Vector3[][]=[]
    for(let i=0;i<m;i+=3){
      const o=[0,1,2].map(k=>16+24*b.readUInt32LE(16+24*n+4*(i+k)))
      if(o.every(o=>b[o+17]===solid))faces.push(o.map(o=>V(b.readFloatLE(o),b.readFloatLE(o+4),b.readFloatLE(o+8))))
    }
    assert(faces.length>200,name+' has none')
    const hit=V();let seen=0
    for(let a=2.35;a<3.1;a+=.03)for(const side of [-1,1])for(let up=-.012;up<.03;up+=.0015){
      const y=low(a)+up,way=V(side*Math.sin(a),0,Math.cos(a)),ray=new Ray(V(0,y,-.004).addScaledVector(way,out),way.clone().negate())
      const skin=near(name).firstHit(ray),far=skin?skin.distanceTo(ray.origin):Infinity
      if(!faces.some(([p,q,r])=>ray.intersectTriangle(p,q,r,false,hit)&&hit.distanceTo(ray.origin)<far))continue
      seen++;assert(up>inside,`${name} shows a hard edge ${(1000*up).toFixed(1)} mm from the hairline at bearing ${a.toFixed(2)}`)
    }
    assert(seen>100,name+' has no hair there')
  }
})
