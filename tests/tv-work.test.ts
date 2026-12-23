import {test} from 'node:test'
import assert from 'node:assert/strict'
import {visorTimes} from '../src/flight/tvTimes.ts'
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {ground,setTerrain} from '../src/flight/terrain.ts'
import {liftStand,offBay,onHead,padsDown,tv,tvTime} from '../src/flight/tvDeploy.ts'
import {Frame,V} from '../src/gpu/geometry.ts'
import {assistant,equipment,lead,seismicStation} from '../src/world/moonwalk.ts'
import {CrewMember} from '../src/world/astronaut.ts'
import {palmPoint} from '../src/world/gripJoint.ts'
import {Bench} from '../src/world/handling.ts'
import {HandSpace} from '../src/world/handSpace.ts'
import {ready,rigidContact} from '../src/world/looseWorld.ts'
import {televisionWork} from '../src/world/tvWork.ts'
import {cameraWork} from '../src/world/cameraWork.ts'
import {cameraFrame} from '../src/world/dataCamera.ts'
import {cameraHulls} from '../src/world/cameraContact.ts'
import {locate} from '../src/world/contactGeometry.ts'
import {tvParts,lastRig,legFrame,legLength,soleDepth} from '../src/world/tvDeploy.ts'
import {origin,pos} from '../src/world/fieldKit.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)

test('TV through deployment and pan stays in the hands or on its actual supports',async()=>{
  await ready()
  const m=Mission.start('eva','easy'),s=m.s,a=s.astronaut
  const bench=new Bench(),missed=new Bench(),space=new HandSpace()
  const f=new Frame({get:(id:string)=>({id})} as never)
  const models=[new CrewMember(null as never),new CrewMember(null as never)]
  const dt=1/60,settle=.15 // s, for the hand that comes back to close
  let onGround=0,atHead=0,pans=0,previous:ReturnType<typeof V>|undefined
  for(let i=0;i<33000;i++){
    if(s.hold||!(i%30)&&a.ladder>=1&&!a.move&&!a.work)m.act()
    m.step(dt)
    const t=tvTime(a)
    if(t<=0)continue
    if(t>tv.back[0]+1)break
    const crew=[lead(s),assistant(s)]
    f.reset()
    f.clock=s.age
    equipment(s,f,crew[0],crew[1])
    seismicStation(s,f,crew[1])
    const hands=crew.map((c,j)=>c&&models[j].prepare(f,c.frame,c.pose).skeleton)
    bench.begin(s)
    space.begin(s.age,hands,crew.map(c=>c?.pose),rigidContact)
    cameraWork(bench,s,f,crew,hands,space)
    const {post,device,kit,mast,camera}=televisionWork(bench,s,hands,space)!
    const label=' at '+t.toFixed(3)+' s'
    if(t<offBay+.22){
      missed.begin(s)
      const still=televisionWork(missed,s,[],space)!
      assert.equal(still.post.stand?.key,'bay')
      assert.equal(still.device.stand?.key,'bay')
      assert.equal(still.kit.stroke,0)
      assert.equal(still.kit.cord.paid,0)
      const rig=lastRig(s)!
      rig.camera=device.frame
      rig.tripod=post.frame
    }
    if(kit.cord.pin){
      const pin=kit.cord.pin,hand=hands[1]!.limbs[pin.hand!-2]
      assert(hand.curl>.43,'line on an open hand'+label)
      assert(pin.where.distanceTo(palmPoint(hand))<.002,'hand and cable'+label)
    }
    if(t>62){
      assert.deepEqual(kit.cord.pulls,[17,16])
      assert(kit.cord.paid>8&&kit.cord.paid<12)
    }
    if(t>offBay)assert(kit.stroke>.03,'pin'+label)
    if(t>offBay+.01&&t<onHead){
      assert.equal(device.active.length,2,'camera support'+label)
      assert(!device.stand)
    }
    if(t>onHead+.14){
      assert.equal(device.stand?.key,'head','camera on its mounting'+label)
      assert(post.body.mass>4)
      atHead++
    }
    if(t>tv.out[0]+.3&&t<tv.place[1]-.48||t>liftStand+.002&&t<padsDown-.001){
      // The right hand is at his visor for a moment (visor.test.ts).
      const away=t>visorTimes.reach[0]-dt&&t<visorTimes.back[1]+settle
      if(away)assert(post.active.some(g=>g.id===1),'left hand on the mast'+label)
      else assert.equal(post.active.length,2,'mast support'+label)
      assert(!post.stand,'mast stuck'+label)
    }
    if(t>padsDown+.091&&t<tv.aim[0]-.05)assert.equal(post.stand?.key,'soil','feet off ground'+label)
    if(t>tv.aim[0]&&!post.stand)pans++
    // A supported object can be stationary while a crew member
    // walks into it. Check the actual shapes even between grips.
    const rig=hands[0]!,cameraPose=crew[0]!.pose.camera
    if(cameraPose){
      const worn=cameraFrame(cameraPose,rig.chest,rig.limbs)
      for(const part of tvParts){
        const mounted=locate(part,device.frame)
        for(const housing of cameraHulls){
          const hit=rigidContact(mounted,locate(housing,worn))
          assert((hit?.depth??0)<.001,'TV crosses worn camera'+label)
        }
      }
    }
    const eye=origin(device.frame)
    if(previous)assert(previous.distanceTo(eye)<.06,'TV displacement '+previous.distanceTo(eye).toFixed(4)+label)
    previous=eye
    assert(eye.distanceTo(origin(camera))<.04,'camera drift'+label)
    assert(origin(post.frame).distanceTo(origin(mast))<.11,'mast drift'+label)
    if(t>tv.final[1]+.45){
      assert.equal(post.stand?.key,'soil')
      const rig=lastRig(s)!
      for(const [j,q] of rig.legs.entries()){
        const p=pos(legFrame(rig.tripod,j,q),0,legLength-.006,0)
        assert(Math.abs(p.y-ground(p.x,p.z)-soleDepth(q))<.001,'tripod foot '+j+label)
      }
      onGround++
    }
  }
  assert(onGround>10&&atHead>1500&&pans>300)
})
