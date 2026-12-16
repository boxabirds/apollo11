import {ringAt} from '../src/world/mesaRelease.ts'
import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import access from '../src/data/egress.json'
import g from '../src/data/spacecraft.json'
import {Mission} from '../src/flight/mission.ts'
import {GET} from '../src/flight/transfer.ts'
import {DEG} from '../src/flight/math.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {neutral} from '../src/flight/state.ts'
import {gearTime,extension,linkage} from '../src/flight/gear.ts'
import {ladderTime} from '../src/flight/eva.ts'
import {inspection,reach,turnEnd,smRcs} from '../src/flight/docking.ts'
import {panelTransform,panelRelease,ships} from '../src/world/vehicles.ts'
import {ladder} from '../src/world/moonwalk.ts'
import {surfaceFrame} from '../src/world/lander.ts'
import {solvePose} from '../src/world/body.ts'
import {M,X,V} from '../src/gpu/geometry.ts'

setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)
const near=(a:number,b:number,tol=1e-6)=>assert(Math.abs(a-b)<tol, a+' expected '+b+' ± '+tol)
test('fixed-length truss closes throughout deployment and the pivot stays on the adapter station',()=>{
  near(g.landerDatum+g.knee[0],g.adapterHinge)
  near(g.adapterTop-g.adapterHinge,252*.0254,.003)
  near(g.socket[1],167.57*.0254)
  const length=Math.hypot(g.clevis[0]-g.trussJoint[0],g.clevis[1]-g.trussJoint[1])
  const truss=Math.hypot(g.trussJoint[0]-g.trussRoot[0],g.trussJoint[1]-g.trussRoot[1])
  for(let n=0;n<=150;n++){
    const q=linkage(n/150)
    near(Math.hypot(q.y-q.jointY,q.z-q.jointZ),length)
    near(Math.hypot(q.jointY-g.trussRoot[0],q.jointZ-g.trussRoot[1]),truss)
  }
  const q=linkage(1)
  near(q.rocker,0);near(q.brace,0);near(q.theta,0)
  for(let k=0;k<4;k++){near(extension(0,k),0);near(extension(gearTime,k),1)}
})

test('stowed Sculta assemblies stay inside the tapered adapter and clear the SPS exit lip',()=>{
  const [y,z]=g.knee,[a,b]=g.trussRoot
  const q=linkage(0)
  const leg=M(0,y,z).multiply(X(g.fold)).multiply(M(0,-y,-z))
  const rocker=M(0,a,b).multiply(X(q.rocker)).multiply(M(0,-a,-b))
  const links=M(0,q.jointY,q.jointZ).multiply(X(q.brace)).multiply(M(0,-g.trussJoint[0],-g.trussJoint[1]))
  const fixed=M()
  const stowed={upper:fixed,descent:fixed,mesaCase:fixed,mesaApron:M(0,3.041,2.641).scale(V(1,.597,1)),mesaPull:ringAt(fixed,0),drogue:fixed,lunarHatch:fixed,stair:leg,shoe:leg,strut:leg,piston:leg,truss:rocker,strutPair:links}
  for(const [name,frame] of Object.entries(stowed)){
    const mesh=gunzipSync(readFileSync('public/assets/models/'+name+'.mesh'))
    const points=mesh.readUInt32LE(4)
    assert(points>100)
    const p=V()
    let gap=Infinity,exit=Infinity
    for(let i=0;i<points;i++){
      const offset=16+i*24
      p.set(mesh.readFloatLE(offset),mesh.readFloatLE(offset+4),mesh.readFloatLE(offset+8)).applyMatrix4(frame)
      const r=Math.hypot(p.x,p.z),h=p.y+g.landerDatum
      const limit=Math.min(3.302,g.adapterRadius+(h-g.adapterHinge)*(1.956-g.adapterRadius)/(g.adapterTop-g.adapterHinge))
      gap=Math.min(gap,limit-r)
      const above=h-g.commandDatum-g.propulsionExit
      if(above>-.035)exit=Math.min(exit,Math.abs(1.245-.075*above-r))
    }
    assert(gap>.036,name+' at adapter, gap '+gap)
    assert(exit>.076,name+' at SPS, gap '+exit)
  }
})
test('panel hinges stay fixed up to 45 degrees and shells separate at 5.5 mph',()=>{
  const hinge=V(0,g.adapterHinge,g.adapterRadius-.063)
  for(let n=0;n<12;n++){
    const m=panelTransform(panelRelease*n/11)
    near(hinge.distanceTo(hinge.clone().applyMatrix4(m)),0)
    near(m.determinant(),1)
  }
  const a=g.adapterRadius,b=1.956
  const center=V(0,hinge.y+(g.adapterTop-hinge.y)*(a+2*b)/(3*(a+b)),Math.SQRT2*2/Math.PI*2*(a*a+a*b+b*b)/(3*(a+b)))
  const at=panelTransform(panelRelease)
  near(Math.acos(at.elements[5]),45*DEG)
  const travel=center.clone().applyMatrix4(panelTransform(panelRelease+1)).sub(center.applyMatrix4(at))
  near(travel.length(),5.5*.44704)
  near(Math.acos(travel.y/travel.length()),110*DEG)
})
test('turnaround, soft capture, retraction, extraction and duration of the SPS clearance burn',()=>{
  const m=Mission.start('separate','easy')
  m.act()
  const s=m.s,first=ships(s)
  const origin=V().applyMatrix4(first.cm),stage=V(0,g.commandDatum-g.landerDatum,0).applyMatrix4(first.lm)
  near(origin.distanceTo(stage),0)
  const reserve=s.rcs
  m.expedite()
  near(s.age,turnEnd,.017)
  near(s.docking.roll,0)
  assert(s.docking.range>30.48)
  assert(s.smRcs<smRcs&&s.rcs===reserve)
  m.act()
  for(let j=0;j<18000&&s.docking.contactAge<0;j++)m.step(1/60)
  assert.equal(s.docking.contactAge,0)
  near(s.time,3*3600+24*60+3.1,2)
  near(s.stats.dockRate,.03048,.002)
  const touch=ships(s)
  near(V().applyMatrix4(touch.lm).distanceTo(V().applyMatrix4(touch.cm)),reach+g.extension,.001)
  m.step(.5)
  assert(!s.docking.locked)
  m.expedite()
  assert(s.docking.locked)
  assert.equal(s.phase,'extract')
  const docked=ships(s)
  near(V(0,g.commandRing,0).applyMatrix4(docked.cm).distanceTo(V(0,g.landerRing,0).applyMatrix4(docked.lm)),0)
  m.act()
  near(s.time,GET.extract)
  const prop=s.sps
  m.step(GET.clearance-s.time-.5)
  near(s.sps,prop)
  m.step(.55)
  assert(s.sps<prop-1&&s.sps>prop-2)
  assert(s.telemetry.thrust>88000)
  m.step(2.85)
  near(prop-s.sps,91.788,.02)
  assert.equal(s.telemetry.thrust,0)
})
test('manual approach has no assisted damping, rejects an excessive closing rate and permits a retry',()=>{
  const m=Mission.start('dock','hard')
  const d=m.s.docking
  m.step(.1,{...neutral(),z:1})
  const v=d.closing
  m.step(1)
  near(d.closing,v)
  d.x=d.y=0
  d.range=.006;d.closing=.31
  m.step(.03)
  assert.match(m.s.failure,/impact/)
  m.retry()
  assert(!m.s.failure&&m.s.docking.range>5)
})
test('inspection uses a 40 foot station and one complete yaw turn',()=>{
  const m=Mission.start('undock','easy')
  m.act();m.step(gearTime)
  near(inspection(m.s.age).gap,0)
  m.expedite()
  const station=inspection(m.s.age)
  near(station.gap,12.192)
  near(station.angle,Math.PI*2)
  assert(!m.s.running)
})
test('nine-rung descent solves a common pelvis and reachable rail grips, including idle torso motion',()=>{
  const s=Mission.start('eva','easy').s
  const d=s.descent
  const inv=surfaceFrame(d.x,d.floor,d.z).invert()
  let support=0
  for(let j=0;j<ladderTime*60;j++){
    const t=j/60
    const q=ladder(s,t)
    for(let l=0;l<9;l++){
      const rig=solvePose(q.frame,q.pose,t+l*5.19)
      let held=false
      for(const limb of rig.limbs){
        const grip=limb.k===-1?q.pose.right:q.pose.left
        if(grip)near(limb.arm.end.distanceTo(grip),0,.001)
        if(q.pose.treads){
          const foot=V().applyMatrix4(limb.sole).applyMatrix4(inv)
          const j=(foot.y-access.bottom)/access.rise
          held||=Math.abs(foot.y-access.porchY)<.002||Math.abs(j-Math.round(j))<.003
          near(limb.leg.end.distanceTo(limb.ankle),0,.002)
        }
      }
      if(q.pose.treads){assert(held);support++}
      const {y,z}=V(0,.162,.052).applyMatrix4(rig.helmet).applyMatrix4(inv)
      if(y>3.29)assert(z-.209>(y>4.9?1.99:2.14))
      if(Math.abs(y-3.19)<.21)assert(z>2.805+.21)
    }
  }
  assert(support>3800)
})
