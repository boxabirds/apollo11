// Run the guided surface tour with both animated suits. The regular
// tests check the boot opening. This slower check catches folds that reach
// back over the toe above the opening. Run with node --import tsx.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Box3,Ray} from 'three'
import {Frame,V} from '../src/gpu/geometry.ts'
import {Mission} from '../src/flight/mission.ts'
import {job} from '../src/flight/fieldwork.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {MOON_G} from '../src/flight/dynamics.ts'
import {lead,assistant,equipment,seismicStation} from '../src/world/moonwalk.ts'
import {solvePose} from '../src/world/body.ts'
import {ankleHeight,ankleSwing,tuckAnkles} from '../src/world/overshoe.ts'
import {PressureCover} from '../src/cloth/cover.ts'
import {skinBoot} from '../tests/skinBoot.ts'

const data=gunzipSync(readFileSync('public/assets/models/boot.mesh'))
const rest=Array.from({length:data.readUInt32LE(4)},(_,i)=>{
  const j=16+i*24
  return V(data.readFloatLE(j),data.readFloatLE(j+4),data.readFloatLE(j+8))
})
const tris=new Uint32Array(data.buffer,data.byteOffset+16+rest.length*24,data.readUInt32LE(8))
const boot=rest.map(()=>V())

// Non-coplanar triangle crossings, in the moving sole frame. Try the edges
// in both directions so that a narrow strip through a large face counts.
const ray=new Ray(),hit=V()
function crosses(a,b,u,v,w){
  ray.origin.copy(a)
  ray.direction.subVectors(b,a)
  return ray.intersectTriangle(u,v,w,false,hit)&&a.distanceToSquared(hit)<ray.direction.lengthSq()
}
function overlap(a,b,c,{u,v,w}){
  return crosses(a,b,u,v,w)||crosses(b,c,u,v,w)||crosses(c,a,u,v,w)||
    crosses(u,v,a,b,c)||crosses(v,w,a,b,c)||crosses(w,u,a,b,c)
}

// Group neighbouring cloth triangles on the sewing pattern once and
// refit their bounding boxes to the solved folds before each comparison.
function patch(pattern,side){
  const rows=pattern.limb[side].leg.slice(-13),ids=new Map()
  for(const [j,row] of rows.entries())for(const [i,k] of row.entries())ids.set(k,{i,j,p:V()})
  const pieces=[]
  for(let q=0;q<pattern.indices.length;q+=3){
    const [a,b,c]=[0,1,2].map(k=>ids.get(pattern.indices[q+k]))
    if(a&&b&&c)pieces.push({i:a.i,j:a.j,u:a.p,v:b.p,w:c.p})
  }
  assert(pieces.length===24*rows[0].length)
  function split(faces,axis){
    const box=new Box3()
    if(faces.length<=8)return {box,faces}
    faces.sort((a,b)=>a[axis]-b[axis])
    const mid=faces.length>>>1,next=axis==='i'?'j':'i'
    return {box,left:split(faces.slice(0,mid),next),right:split(faces.slice(mid),next)}
  }
  const root=split(pieces,'i')
  function refit({box,left,right,faces}){
    box.makeEmpty()
    if(faces){
      for(const {u,v,w} of faces)box.expandByPoint(u).expandByPoint(v).expandByPoint(w)
    }else box.union(refit(left)).union(refit(right))
    return box
  }
  const bounds=new Box3()
  function intersects({box,left,right,faces},a,b,c){
    if(!box.intersectsBox(bounds))return false
    if(!faces)return intersects(left,a,b,c)||intersects(right,a,b,c)
    for(const face of faces)if(overlap(a,b,c,face))return true
    return false
  }
  return (fabric,local,k,swing)=>{
    for(const [id,{p}] of ids)p.fromArray(fabric,3*id).applyMatrix4(local)
    refit(root)
    for(let i=0;i<rest.length;i++)skinBoot(boot[i].copy(rest[i]),k,swing)
    for(let j=0;j<tris.length;j+=3){
      const a=boot[tris[j]],b=boot[tris[j+1]],c=boot[tris[j+2]]
      bounds.makeEmpty().expandByPoint(a).expandByPoint(b).expandByPoint(c)
      if(intersects(root,a,b,c))return hit.toArray()
    }
  }
}

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const m=Mission.start('eva','easy'),s=m.s,a=s.astronaut,f=new Frame(new Map())
const hz=Number(process.env.HZ||30),dt=1/hz
assert(Number.isInteger(hz)&&hz>=15&&hz<=120)
const last=[],covers=[new PressureCover(),new PressureCover()]
const check=[0,1].map(side=>patch(covers[0].pattern,side))
const seen=new Set(),halfSecond=Math.round(hz/2)
let pairs=0,ankles=0,worst=0,crossings=0
for(let i=0;i<hz*3600&&s.phase==='eva';i++){
  if(s.hold||i%halfSecond===0&&a.ladder>=1&&!a.move&&!a.work)m.act()
  m.step(dt)
  if(s.phase!=='eva')break
  if(process.env.VERBOSE&&i%(hz*120)===0)console.log({at:i/hz,job:a.work,pairs,ankles,crossings})
  seen.add(a.work)
  const actor=lead(s),buddy=assistant(s)
  f.reset();f.clock=s.age
  equipment(s,f,actor,buddy)
  seismicStation(s,f,buddy)
  for(const [id,member] of [actor,buddy].entries()){
    if(!member){last[id]=undefined;continue}
    const {frame,pose}=member,cover=covers[id]
    const rig=solvePose(frame,pose,s.age,last[id],dt)
    last[id]=rig
    cover.update(rig,true,dt,MOON_G,pose.crawl??pose.aperture)
    tuckAnkles(cover,rig)
    for(const [side,{sole,leg,k,ankle}] of rig.limbs.entries()){
      worst=Math.max(worst,V(0,ankleHeight,0).applyMatrix4(sole).distanceTo(ankle))
      ankles++
      const swing=ankleSwing(sole,leg.lower)
      // Check every deep fold, the whole hatch and porch transfer, and
      // ordinary activity twice a second. This is a sampled test.
      if(i%halfSecond&&!pose.crawl&&!pose.aperture&&swing.length()<.88)continue
      const local=sole.clone().invert().multiply(rig.chest)
      const point=check[side](cover.p,local,k,swing)
      pairs++
      if(point&&++crossings<=5)console.error({get:s.time,job:a.work,id,k,point})
    }
  }
}
console.log({hz,ankles,pairs,crossings,maxJointErrorMM:1000*worst})
assert.equal(s.phase,'return')
assert.deepEqual(seen,new Set(Object.values(job)))
assert(worst<1e-6)
assert.equal(crossings,0)
