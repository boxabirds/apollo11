// Record the Director's camera over the whole mission in screen time, one
// JSON line a frame. RUN is one of the names below. OUT is the file.
import {createWriteStream} from 'node:fs'
import {play} from '../tests/cameraTrace.ts'
const runs={
  flight:{start:'arm',until:s=>s.phase==='eva'},
  moonwalk:{start:'eva',until:s=>s.phase==='return'},
  home:{start:'return'},
  bulk:{start:'bulk',until:s=>s.astronaut.done>=4},
  clock:{start:'bulk',trueClock:true,until:s=>s.astronaut.done>=4},
}
const name=process.env.RUN??'flight',out=createWriteStream(process.env.OUT??name+'.jsonl')
const n=x=>+x.toPrecision(12)
let frames=0,last
for(const q of play({...runs[name],hz:Number(process.env.HZ??60)})){
  out.write(JSON.stringify([n(q.wall),n(q.time),q.phase,q.label,n(q.rate),+q.inside,+q.map,q.eye.toArray().map(n),q.turn.toArray().map(n),n(q.tangent),n(q.distance),
    q.columbia?q.columbia.elements.map(n):0,q.eagle?q.eagle.elements.map(n):0,q.people.map(p=>p.toArray().map(n)),q.asked?[...q.asked.at.toArray(),...q.asked.from.toArray(),q.asked.fov].map(n):0,q.near?[q.near.name,n(q.near.distance)]:0])+'\n')
  frames++
  if(q.phase!==last){last=q.phase;console.log(name,q.phase,q.wall.toFixed(1),q.time.toFixed(1))}
}
out.end(()=>console.log(name,'frames',frames))
