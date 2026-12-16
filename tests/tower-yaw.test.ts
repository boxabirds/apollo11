import test from 'node:test'
import assert from 'node:assert/strict'
import {towerYaw,towerDrift} from '../src/flight/saturn.ts'
import {leanFromTower} from '../src/world/towerLean.ts'
import {M,V,Y} from '../src/gpu/geometry.ts'
import {DEG} from '../src/flight/math.ts'

test('the rocket yaws away from the tower as AS-506 measured it, and is upright again before the roll ends',()=>{
  // AS-506 table 2-2: the manoeuvre runs from 1.7 to 9.7 s. Figure 11-2 shows
  // the attitude peaking near 1.45° at 7 s, then passing zero near 12.5 s.
  assert.equal(towerYaw(0),0)
  assert.equal(towerYaw(1.7),0)
  assert(towerYaw(7)>1.25&&towerYaw(7)<1.6)
  assert(towerYaw(9.7)>.9)
  assert(Math.abs(towerYaw(12.5))<.1)
  assert(towerYaw(15.5)<-.2&&towerYaw(15.5)>-.6)
  assert.equal(towerYaw(22),0)
  let last=0
  for(let t=0;t<24;t+=1/60){
    const yaw=towerYaw(t)
    assert(Math.abs(yaw-last)*60<.8,'rate at '+t)
    last=yaw
  }
})

test('the lean moves the nose away from the tower and carries the stack clear',()=>{
  const azimuth=72.058*DEG,tower=V(1,0,0).transformDirection(Y(azimuth))
  const upright=M(0,0,0),nose=V(0,60,0)
  const moved=nose.clone().applyMatrix4(leanFromTower(7,azimuth).multiply(upright)).sub(nose)
  assert(moved.dot(tower)< -1.2&&moved.dot(tower)> -1.8)
  assert(moved.clone().addScaledVector(tower,-moved.dot(tower)).length()<.05)
  assert(leanFromTower(0,azimuth).equals(M())&&leanFromTower(60,azimuth).equals(M()))
  assert.equal(towerDrift(1),0)
  assert(towerDrift(10)>1&&towerDrift(10)<8)
  for(let t=1;t<30;t++)assert(towerDrift(t+1)>=towerDrift(t))
})
