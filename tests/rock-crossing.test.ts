import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {freshGame,neutral} from '../src/flight/state.ts'
import {walk} from '../src/flight/eva.ts'
import {stance} from '../src/flight/steps.ts'
import {rockField} from '../src/flight/rocks.ts'
import {discContact} from '../src/flight/surfaceSweep.ts'
import {supportLimit} from '../src/flight/soleSupport.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {lead} from '../src/world/moonwalk.ts'
import {solvePose,type Skeleton} from '../src/world/body.ts'
import {origin} from '../src/world/fieldKit.ts'
setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)

const all=rockField(),height=(r:typeof all[number])=>r.top-r.bed
// A stone with no other beside the line across it that is more than a step.
const alone=(low:number,high:number,n:number)=>all.filter(r=>height(r)>=low&&height(r)<high&&Math.hypot(r.x,r.z)>9&&Math.hypot(r.x,r.z)<120&&
  !all.some(o=>o!==r&&height(o)>.2&&Math.hypot(o.x-r.x,o.z-r.z)<r.radius+o.radius+3.2)).slice(0,n)
/** Head straight for the middle of the stone. Report how far past it he got. */
function cross(r:typeof all[number],run:boolean,jumpAt:number|undefined,hz=60){
  const s=freshGame('easy','us'),a=s.astronaut,from=r.radius+(run?4.2:2.4)
  Object.assign(s,{age:420,phase:'eva',running:true});Object.assign(s.descent,{x:0,z:0})
  Object.assign(a,{x:r.x-from,z:r.z,heading:Math.PI/2,ladder:1});a.feet=stance({x:a.x,z:a.z,yaw:a.heading})
  let rig:Skeleton|undefined,hip=9,buried=0,over=9
  for(let i=0;i<(run?13:13)*hz;i++){
    const ahead=r.x-a.x,jump=jumpAt!==undefined&&(ahead<jumpAt||i>6*hz&&a.jumps<1)&&a.jumps<1
    s.age+=1/hz;walk(s,{...neutral(),z:-1,run,yaw:a.heading-Math.PI,jump},1/hz,()=>{})
    // Negative once his centre is above the stone instead of beside it.
    over=Math.min(over,discContact(r,a.x,a.z,0).gap)
    if(i%3)continue
    const p=lead(s);rig=solvePose(p.frame,p.pose,s.age,rig,3/hz)
    const ground=p.frame.elements[13]-a.h
    if(i>hz)hip=Math.min(hip,...rig.limbs.map(l=>origin(l.leg.upper).y-ground))
    for(const {sole} of rig.limbs)buried=Math.max(buried,supportLimit(sole)-sole.elements[13])
  }
  return {past:a.x-r.x-r.radius,hip,buried,over,jumps:a.jumps}
}
test('a stone up to 30 cm high is walked over, at a walk and at a lope',()=>{
  const stones=alone(.19,.295,8)
  assert(stones.length>=5)
  for(const r of stones)for(const run of [false,true]){
    const c=cross(r,run,undefined),label=[r.id,height(r).toFixed(2),run?'lope':'walk',JSON.stringify(c)].join(' ')
    assert(c.past>.5&&c.over<0,label);assert(c.buried<1e-6,label);// One boot on the stone and one below it takes a deep knee bend.
    assert(c.hip>.42,label)
  }
})
test('a stone up to 45 cm high stops a walker, and a running jump takes him over it or onto it and off',()=>{
  const stones=alone(.32,.45,6)
  assert(stones.length>=3)
  for(const r of stones){
    assert(cross(r,false,undefined).over>.4,r.id+' does not stop a walk')
    const tries=[0,.6,.9,1.2,1.6].map(d=>cross(r,true,r.radius+d))
    const label=[r.id,height(r).toFixed(2),'radius',r.radius.toFixed(2),JSON.stringify(tries)].join(' ')
    // A jump far too early may come down short, as it should.
    assert(tries.filter(c=>c.past>.3&&c.over<0).length>=3,label)
    for(const c of tries){assert(c.buried<1e-6,label);assert(c.hip>.45,label)}
  }
})
test('the largest boulders still have to be walked around',()=>{
  for(const r of alone(.62,2,3))for(const d of [0,.75,1.2])assert(cross(r,true,r.radius+d).over>0,r.id+' '+d)
})
