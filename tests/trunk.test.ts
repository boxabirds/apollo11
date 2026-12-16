import {test} from 'node:test'
import assert from 'node:assert/strict'
import {M,V,X,Y,Z} from '../src/gpu/geometry.ts'
import {body} from '../src/flight/locomotion.ts'
import {DEG} from '../src/flight/math.ts'
import {supportTrunk,trunkAngles} from '../src/world/trunk.ts'

const near=(a:number,b:number)=>assert(Math.abs(a-b)<1e-9,`${a} vs ${b}`)
const stop=5*DEG

test('spinal rotation is measured about the tilted trunk, independently of camera and hip yaw',()=>{
  const center=V(0,body.lumbarY,body.lumbarZ)
  for(const heading of [-2.745,-.371,0,.516,3.779]){
    for(const bend of [-7,-4,0,27,86,90,97]){
      for(const [side,yaw] of [[0,0],[1,3],[-21,27],[18,-45],[-8,-30],[5.8,18]]){
        const pelvis=M(4.817,1.238,-8.304).multiply(Y(heading)).multiply(X(-.482)).multiply(Z(.073))
        const old=pelvis.clone()
        const chest=pelvis.clone().multiply(X(bend*DEG)).multiply(Z(side*DEG)).multiply(Y(yaw*DEG))
        const held=chest.clone()
        const before=trunkAngles(pelvis,chest)
        near(before.flex,bend*DEG)
        near(before.lateral,side*DEG)
        near(before.twist,yaw*DEG)
        supportTrunk(pelvis,chest)
        assert(chest.equals(held))
        near(center.clone().applyMatrix4(old).distanceTo(center.clone().applyMatrix4(pelvis)),0)
        if(Math.max(Math.abs(side),Math.abs(yaw))<=4&&bend>=-5&&bend<=95)assert(old.equals(pelvis))
        // Construct the common perpendicular from world axes. Flexion
        // alone, including a right angle, must leave the twist at zero.
        const hip=V(1).transformDirection(pelvis)
        const top=V(0,1).transformDirection(chest)
        const across=V().crossVectors(hip,top).normalize()
        const front=V(0,0,1).transformDirection(chest)
        assert(Math.abs(hip.dot(top))<=Math.sin(stop)+1e-9)
        assert(front.angleTo(across)<=stop+1e-9)
        const after=trunkAngles(pelvis,chest)
        assert(after.flex>=-stop-1e-9&&after.flex<=95*DEG+1e-9)
        near(pelvis.determinant(),1)
      }
    }
  }
})

