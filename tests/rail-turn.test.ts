import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import type {Vector3} from 'three'
import {V} from '../src/gpu/geometry.ts'
import {Mission} from '../src/flight/mission.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {climbTime,dropAt,exitCrawl,jumpTime,rungPhase,upClock} from '../src/flight/ladder.ts'
import {DEG} from '../src/flight/math.ts'
import {ladder} from '../src/world/moonwalk.ts'
import {solvePose,type Pose,type Skeleton} from '../src/world/body.ts'
import {jointAngles} from '../src/world/handPose.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)

test('one full grip supports each body through the handrail fork without locking the elbow',()=>{
  const s=Mission.start('eva','easy').s
  for(const climb of [false,true])for(const pilot of [true,false])for(const hz of [30,60,120]){
    const first=climb?jumpTime(pilot):exitCrawl,end=climb?climbTime:dropAt
    let previous:Pose|undefined,last:Skeleton|undefined
    let locked=0,worst=0,extension=180
    const planted=(p:Vector3|undefined,other:Vector3|undefined,grip=1)=>
      p&&other&&grip>.989&&p.distanceToSquared(other)<1e-12
    for(let i=0;i/hz<end-first;i++){
      const t=first+i/hz
      const clock=climb?upClock(t,pilot):t
      const {steps}=rungPhase(clock,climb,pilot)
      if(steps<2.7||steps>7.85)continue
      const {frame,pose}=ladder(s,clock,pilot,climb,!pilot)
      if(previous&&!planted(pose.left,previous.left,pose.gripLeft)&&!planted(pose.right,previous.right,pose.gripRight))locked++
      previous=pose
      const rig=solvePose(frame,pose,t,last,1/hz)
      for(const [j,arm] of rig.limbs.entries()){
        if(steps>=3.8&&steps<=6.63){
          const elbow=jointAngles(rig.chest,arm).elbow/DEG
          extension=Math.min(extension,elbow)
        }
        const grip=j?pose.left:pose.right
        assert(grip)
        assert(V(0,-.093,.066).applyMatrix4(arm.glove).distanceTo(grip)<.001)
        if(last){
          const before=V().setFromMatrixPosition(last.limbs[j].wrist)
          worst=Math.max(worst,before.distanceTo(V().setFromMatrixPosition(arm.wrist))*hz)
        }
      }
      last=rig
    }
    const run=JSON.stringify({climb,pilot,hz,locked,worst,extension})
    assert.equal(locked,0,run)
    assert(extension>6,run)
    assert(worst<2.7,run)
  }
})
