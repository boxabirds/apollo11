import {test} from 'node:test'
import assert from 'node:assert/strict'
import {contact,flotationStep,cutMains,inAirHeight,recoveryYaw} from '../src/flight/flotation.ts'
import {immersion,waterReaction,passage,firstContact,seaDensity} from '../src/flight/hull.ts'
import {openHull,cg} from '../src/data/cmHull.ts'
import {pacific,lee,windSpeed} from '../src/flight/sea.ts'
import {V,X,Y,Z} from '../src/gpu/geometry.ts'
import {DEG} from '../src/flight/math.ts'

const flat={h:0,sx:0,sz:0,vx:0,vy:0,vz:0}
const near=(a:number,b:number,eps=1e-8)=>assert(Math.abs(a-b)<eps,`${a} vs ${b}`)

test('water reaction begins at the lowest point of the actual shell on a tilted wave',()=>{
  const b=contact(8.676,-.033,undefined,.305,.05)
  const wave=pacific().surface(b.x,b.z,b.seconds)
  near(b.y-wave.h,inAirHeight(b.pitch,wave))
  for(const pitch of [0,27.5,70,90,121,155,180]){
    b.pitch=pitch*DEG
    b.roll=.07;b.yaw=recoveryYaw+.21
    const c=immersion(passage(b,wave,0,0))
    const matrix=Y(b.yaw).multiply(X(b.roll)).multiply(Z(b.pitch)).multiply(Y(Math.PI/2))
    let bottom=1e6
    for(const [r,y] of openHull)for(let i=0;i<720;i++){
      const a=i*Math.PI/360,p=V(r*Math.sin(a),y-cg.y,r*Math.cos(a)-cg.z).applyMatrix4(matrix)
      bottom=Math.min(bottom,p.y-p.x*wave.sx-p.z*wave.sz)
    }
    near(firstContact(c),-bottom,.00003)
    assert.equal(waterReaction({...c,level:bottom-.001}).area,0)
    assert(waterReaction({...c,level:bottom+.034}).area>0)
  }
})
test('a stationary hull adds no impact. Translating with the water changes no pressure integral',()=>{
  const b=contact(8,0)
  b.y=.12;b.surge=0;b.sink=0
  const still=waterReaction(immersion(passage(b,flat,0,0)))
  assert(still.area>1);assert.equal(still.power,0)
  b.surge=windSpeed;b.sink=-8
  const w={...flat,vx:b.surge*lee.x,vz:b.surge*lee.z,vy:b.sink}
  const moving=waterReaction(immersion(passage(b,w,0,0)))
  assert.deepEqual(moving,still)
  b.surge=0;b.pitch=0;b.y=cg.y-.2
  const down=waterReaction(immersion(passage(b,flat,0,0)))
  near(down.fx,0);near(down.fz,0)
  assert(down.fy>0)
  near(down.volumeRate,Math.PI*1.953**2*8,.5)
  near(down.massFlux,down.volumeRate*seaDensity)
  b.sink=-4
  const slower=waterReaction(immersion(passage(b,flat,0,0)))
  near(slower.fy,down.fy/4)
  near(slower.power,down.power/8)
})
test('normal momentum and pitch torque account for the work of each entering panel',()=>{
  const b=contact(8.676,0)
  b.y=.45
  for(const spin of [-.91,0,.5]){
    b.spin=spin
    const a=waterReaction(immersion(passage(b,flat,0,0)))
    const drag=a.fx*lee.x+a.fz*lee.z
    near(a.power,-(b.sink*a.fy+b.surge*drag+b.spin*a.torque),1e-7)
    assert(a.fy>0&&drag<0&&a.power>0)
  }
})
test('release timing changes rollover, a hold without compressor power cannot inflate bags',()=>{
  const before=contact(8.676,-.033,undefined,.305,.05)
  const after=structuredClone(before)
  for(let i=0;i<600;i++){
    if(i===34)cutMains(before)
    for(const b of [before,after])flotationStep(b,1/60,true,true,28)
  }
  assert(!before.inverted&&before.stableAt>0)
  assert(after.inverted&&after.stableAt<0)
  after.pumpAt=after.elapsed
  for(let j=0;j<420;j++)flotationStep(after,1/60,false,true,0)
  near(after.amps,0);near(after.filled,0)
  for(let j=0;j<4000&&after.stableAt<0;j++)flotationStep(after,1/60,true,true,28)
  assert(after.stableAt>0&&after.filled>.7)
})
test('collision state and surface history survive save and frame batching',()=>{
  const a=contact(8.676,-.033,undefined,.305,.05)
  for(let j=0;j<19;j++)flotationStep(a,1/60,true,true,28)
  const b=JSON.parse(JSON.stringify(a))
  for(let i=0;i<80;i++){
    flotationStep(b,1/30,true,true,28)
    for(let j=0;j<4;j++)flotationStep(a,1/120,true,true,28)
  }
  assert.deepEqual(a,b)
  assert(a.cuts.length>300)
})

