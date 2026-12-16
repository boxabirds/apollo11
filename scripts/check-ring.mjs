// node --import tsx scripts/check-ring.mjs
// Sweep the entire contingency ring (including the release fitting)
// on its way under Eagle, against the actual Sculta stage and leg faces.
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {Box3,Triangle} from 'three'
import {Frame,V} from '../src/gpu/geometry.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {Mission} from '../src/flight/mission.ts'
import {lowerStage,surfaceFrame} from '../src/world/lander.ts'
import {contingency} from '../src/world/contingency.ts'
import {lead} from '../src/world/moonwalk.ts'
import {geometry} from './contact-mesh.mjs'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const f=new Frame(new Map()),s=Mission.field('contingency','easy').s,a=s.astronaut,d=s.descent
a.work=1;a.staging=false
const path=[],dt=1/120
for(let i=0;i<=480;i++){
  a.workAt=25.47+i*dt
  const at=contingency(s,f,lead(s)).ring
  path.push(V().setFromMatrixPosition(at))
}
const radius=geometry('fieldRing').reduce((r,v)=>Math.max(r,v.p.length()),0)
const speed=Math.max(...path.slice(1).map((p,i)=>p.distanceTo(path[i])/dt))
const hold=surfaceFrame(d.x,d.floor,d.z)
const hit=V()
let min=.65,candidate,faces=0
const bbox=new Box3().setFromPoints(path).expandByScalar(min)
const cell=new Box3()
f.mode=3
f.draw=(id,matrix)=>{
  const data=gunzipSync(readFileSync('public/assets/models/'+id+'.mesh'))
  const points=geometry(id).map(v=>v.p.clone().applyMatrix4(matrix))
  let offset=16+24*points.length
  const read=()=>points[data.readUInt32LE((offset+=4)-4)]
  for(;offset<data.length;){
    const tri=new Triangle(read(),read(),read())
    faces++
    cell.makeEmpty().expandByPoint(tri.a).expandByPoint(tri.b).expandByPoint(tri.c)
    if(!cell.intersectsBox(bbox))continue
    cell.expandByScalar(min)
    for(const [i,p] of path.entries()){
      if(!cell.containsPoint(p))continue
      const diff=tri.closestPointToPoint(p,hit).distanceTo(p)
      if(diff<min){min=diff;candidate=[id,i*dt]}
    }
  }
}
lowerStage(f,hold,2,0,true,d.impact)
const margin=min-radius-(speed+.1)*dt/2
console.log({faces,radius,speed,candidate,margin})
assert(margin>0)
