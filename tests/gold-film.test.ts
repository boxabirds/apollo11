import type {Matrix4} from 'three'
import {solvePose} from '../src/world/body.ts'
import {origin,pos} from '../src/world/fieldKit.ts'
import {drawUtility,utility,seated,restingFilm} from '../src/world/stereoParts.ts'
import glove from '../src/data/glove.json' with {type:'json'}
import {Frame,V} from '../src/gpu/geometry.ts'
import {assistant,equipment,lead} from '../src/world/moonwalk.ts'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {pilotInside,pilotPorch} from '../src/flight/closeout.ts'
import {MOON_G} from '../src/flight/dynamics.ts'
import {job} from '../src/flight/jobs.ts'
import {buddyReturn,cdrStation} from '../src/flight/mesa.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)

test('the pilot collects the camera, goes into shadow and joins the commander before the first load leaves',()=>{
  const m=Mission.field('basalt','easy'),s=m.s,a=s.astronaut
  let c={x:a.x,z:a.z},p={x:a.partnerX,z:a.partnerZ},previous=s.time
  const times=new Map<number,number>()
  let meeting=0
  for(let i=0;i<60*215&&a.done<job.seal;i++){
    if(s.hold||!a.move&&!a.work&&i%30===0)m.act()
    m.step(1/60)
    assert(s.time>=previous)
    previous=s.time
    if(a.filmAt!=null&&a.filmAt>0&&a.workAt<5&&a.work===job.seal){
      const t=a.filmAt
      const dist=Math.hypot(a.partnerX-a.x,a.partnerZ-a.z)
      assert(dist>.896,'crew overlap at '+t)
      assert(60*Math.hypot(a.x-c.x,a.z-c.z)<1.041,'commander pace at '+t)
      assert(60*Math.hypot(a.partnerX-p.x,a.partnerZ-p.z)<1.041,'pilot pace at '+t)
      if(t>8&&t<11)assert(a.partnerZ>3.92&&a.partnerX<3)
      if(t>22&&t<29)assert(a.partnerX>4&&a.partnerZ<1.8)
      if(t>36&&t<47){assert(dist<1.02);meeting++}
      for(const mark of [8,12,32,36,43,47])if(t>=mark&&!times.has(mark))times.set(mark,s.time-111*3600)
      if(t>55.9){
        assert(Math.hypot(a.partnerX-buddyReturn.x,a.partnerZ-buddyReturn.z)<.03)
        assert(Math.hypot(a.x-cdrStation.x,a.z-cdrStation.z)<.03)
      }
    }
    c={x:a.x,z:a.z};p={x:a.partnerX,z:a.partnerZ}
  }
  assert.equal(a.done,job.seal)
  for(const [mark,time] of [[8,23*60+7],[12,23*60+19],[32,24*60+4],[36,24*60+18],[43,24*60+39],[47,24*60+52]]){
    const recorded=times.get(mark)
    assert(recorded&&Math.abs(time-recorded)<30,mark+'s at '+recorded)
  }
  assert(meeting>600)
})

test('one cassette leaves the stereo camera, passes through the open flap and stays with the pilot',()=>{
  const m=Mission.field('basalt','easy'),s=m.s,a=s.astronaut
  const f=new Frame(new Map()),draws=new Map<string,Matrix4>()
  f.draw=(id,mat)=>{
    if(typeof id!=='string'||!id.startsWith('gold')&&id!=='closeupCamera')return
    assert(!draws.has(id),'second '+id)
    draws.set(id,mat)
  }
  let grips=0,opening=0,stowing=0,packed=0,returned=0,climbing=0,inside=false
  let previous:ReturnType<typeof V>[]|undefined
  const poses:ReturnType<typeof solvePose>[]=[]
  for(let i=0;i<60*320&&!inside;i++){
    if(s.hold||!a.move&&!a.work&&i%30===0)m.act()
    m.step(1/60)
    if(a.filmAt==null||a.filmAt<6.8)continue
    const t=a.filmAt,c=lead(s),p=assistant(s)!
    f.clock=s.age
    draws.clear()
    equipment(s,f,c,p)
    const points:ReturnType<typeof V>[]=[]
    for(const [k,actor] of [c,p].entries()){
      const rig=poses[k]=solvePose(actor.frame,actor.pose,s.age,poses[k],1/60)
      for(const [j,arm] of rig.limbs.entries()){
        const anchor=V(...glove.anchor).applyMatrix4(arm.glove)
        points.push(anchor)
        const target=j?actor.pose.left:actor.pose.right
        const reach=j?actor.pose.reachLeft:actor.pose.reachRight
        if(t>=47.82||!target||reach!==1)continue
        const offset='contactOffset' in arm&&arm.contactOffset||V()
        const gap=anchor.distanceTo(target.clone().add(offset))
        assert(gap<.001,'grip slipped by '+gap+' at '+[k,j,t])
        grips++
      }
    }
    drawUtility(f,poses[1].limbs[1].leg.upper,p.pose)
    assert.equal(draws.size,5,'complete assembly at '+t)
    const camera=draws.get('closeupCamera')!,cassette=draws.get('goldCassette')!
    const slot=seated(camera),magazine=origin(cassette)
    points.push(magazine,pos(camera,0,.725,-.045))
    if(t<47.82&&previous)for(const [j,v] of points.entries()){
      const speed:number=60*v.distanceTo(previous[j])
      assert(speed<4.55,'sudden hand or tool jump at '+[t,j,speed])
    }
    previous=points
    if(t<28.77)assert(magazine.distanceTo(origin(slot.cassette))<1e-6)
    if(t>9.95&&t<11.99){
      assert.equal(p.pose.reachLeft,1)
      assert(points[3].distanceTo(p.pose.left!)<.001)
      assert(points[2].distanceTo(points[5])<.001)
      opening++
    }
    if(t>28.22){
      assert(origin(draws.get('goldCover')!).distanceTo(origin(slot.cover))>.22)
      assert(V(1,0,0).transformDirection(draws.get('goldKnife')!).angleTo(V(1,0,0).transformDirection(slot.cutter))>1.6)
      assert(V(1,0,0).transformDirection(draws.get('goldCatch')!).angleTo(V(1,0,0).transformDirection(slot.catchArm))>1.8)
    }
    if(t>30&&t<39.42)assert(points[3].distanceTo(magazine)<.013)
    if(t>39.42&&t<42.87)assert(points[1].distanceTo(pos(cassette,0,.063,0))<.001)
    if(t>41.72){
      // The sewn pocket opens on the inner edge (Aldrinsuit13).
      // X along the aperture points up the leg. Insertion is along -Y.
      const kit=utility(poses[1].limbs[1].leg.upper,p.pose.utility??0,t<43.35?poses[1].chest:undefined)
      const local=magazine.clone().applyMatrix4(kit.mouth.invert())
      const drop=Math.max(0,t-42.87)
      const level=Math.max(-.073,.021-.5*MOON_G*drop**2)
      assert(Math.abs(local.x-level)<.005&&Math.abs(local.z-.043)<.004,'missed mouth at '+t)
      if(t<42.87)assert(local.y>=-.019&&local.y<.1,'missed the side slot at '+t)
      if(t<43.35){
        assert.equal(p.pose.utility,1)
        assert.equal(p.pose.reachLeft,1)
        const [right,left]=poses[0].limbs.map(l=>l.leg.flex)
        assert(right>1.37&&right>left,'commander must bend the right knee')
        stowing++
      }
      if(t>43.44){
        assert(local.distanceTo(origin(restingFilm))<.002,'left the lower seam at '+t)
        packed++
      }
      if(t>46.61){assert(!p.pose.utility);returned++}
      if(a.work===job.board&&!a.staging){
        if(a.workAt<pilotPorch)climbing++
        if(a.workAt>=pilotInside)inside=true
      }
    }
  }
  assert(grips>900&&opening>50&&stowing>40&&packed>540&&returned>400&&climbing>100&&inside)
})

test('the pilot bends to his work as he cuts the film, and does not count on his breathing to move',()=>{
  const m=Mission.field('basalt','easy'),s=m.s,a=s.astronaut,f=new Frame(new Map())
  const seen:{t:number,marks:ReturnType<typeof V>[]}[]=[]
  for(let i=0;i<60*215&&!(a.filmAt!=null&&a.filmAt>30);i++){
    if(s.hold||!a.move&&!a.work&&i%30===0)m.act()
    m.step(1/60)
    if(a.filmAt==null||a.filmAt<22.5||i%3)continue
    const p=assistant(s)!
    equipment(s,f,lead(s),p)
    const rig=solvePose(p.frame,p.pose,0) // his breath held, and his arms as they come
    // The points of idle.test.ts.
    seen.push({t:a.filmAt,marks:[...rig.limbs.map(l=>V(...glove.anchor).applyMatrix4(l.glove)),...rig.limbs.map(l=>origin(l.arm.lower)),
      V(0,.3,.25).applyMatrix4(rig.helmet),V(0,.3,.3).applyMatrix4(rig.chest),origin(rig.pelvis),...rig.limbs.map(l=>origin(l.leg.lower))]})
  }
  const watched=4,visible=.08 // s and m, of idle.test.ts
  let windows=0,least=Infinity
  for(const from of seen){
    const span=seen.filter(h=>h.t>=from.t&&h.t<=from.t+watched)
    if(span.at(-1)!.t<from.t+watched-.1)continue
    windows++
    const most=Math.max(...from.marks.map((_,j)=>{
      const [x,y,z]=(['x','y','z'] as const).map(c=>{const v=span.map(h=>h.marks[j][c]);return Math.max(...v)-Math.min(...v)})
      return Math.hypot(x,y,z)
    }))
    least=Math.min(least,most)
  }
  assert(windows>20)
  assert(least>1.25*visible,'only '+least.toFixed(3)+' m in 4 s')
})
