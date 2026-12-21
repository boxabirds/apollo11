import {view,helmetView} from '../src/flight/crewViews.ts'
import {nearest,farthest,lensRange} from '../src/world/lensLimits.ts'
import {bayCrew} from '../src/flight/operations.ts'
import {stepAcross} from '../src/flight/coreSetup.ts'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {Camera,Frame,M,V,Y,X} from '../src/gpu/geometry.ts'
import {setTerrain,ground} from '../src/flight/terrain.ts'
import {Mission} from '../src/flight/mission.ts'
import {eyes,FollowSuit,gaze,bearing,MoonMove,together} from '../src/world/crewCamera.ts'
import {World} from '../src/world/world.ts'
import {SurveyLens} from '../src/world/fieldCamera.ts'
import {job} from '../src/flight/jobs.ts'
import {exchanges,inspectionCrew} from '../src/flight/inspection.ts'
import {handoverFrame} from '../src/world/pilotCamera.ts'
import {lead,assistant,equipment} from '../src/world/moonwalk.ts'
import {origin,pos} from '../src/world/fieldKit.ts'
import {angle,clamp} from '../src/flight/math.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const person=(x:number,z:number,h=0)=>({frame:M(x,h,z).multiply(Y(1)),pose:{step:0,move:0,eva:true}})
test('the shared overhead lens keeps both helmets, packs and boots in the frame at the boundary',()=>{
  for(const aspect of [.46,1,1.6,2.2]){
    const f=new Frame(new Map())
    const w:World=Object.assign(Object.create(World.prototype),{aspect,lens:new SurveyLens(),mode:1,yaw:0,pitch:0,zoom:1})
    for(let i=0;i<36;i++){
      const a=person(6,2),b=person(6+7*Math.cos(i),2+7*Math.sin(i),.31)
      const {eye,at,fov}=together(a,b,aspect)
      w.look(f,at,eye,fov)
      assert(f.cam.forward.y<-.87)
      for(const actor of [a,b])for(const y of [0,2])for(const x of [-.44,.44])for(const z of [-.41,.41]){
        const q=f.cam.ndc(origin(actor.frame).add(V(x,y,z)))
        assert(Math.max(Math.abs(q.x),Math.abs(q.y))<.9,[aspect,i,q.x,q.y].join(' '))
      }
    }
  }
})
test('each helmet looks at the same physical handover from the correct suit',()=>{
  const s=new Mission('easy').s,a=s.astronaut
  s.phase='eva';s.age=190
  Object.assign(a,{work:job.inspection,done:job.bulk,staging:false,ladder:1,pilotAt:15})
  const f=new Frame(new Map())
  f.draw=()=>{}
  for(const pass of exchanges){
    const t=a.workAt=pass.take[0]+.7
    const c=inspectionCrew(false,t),p=inspectionCrew(true,t)
    Object.assign(a,c,{partnerX:p.x,partnerZ:p.z,partnerAngle:p.heading})
    const me=lead(s),other=assistant(s)!
    equipment(s,f,me,other)
    const place=origin(handoverFrame(s))
    const positions=[me,other].map((actor,i)=>{
      const eye=eyes(actor,s.age)
      const {turn,down}=gaze(s,actor,eye,!!i)
      const ray=V(0,0,-1).applyMatrix4(X(-down)).applyMatrix4(Y(bearing(actor)-Math.PI+turn))
      const expected=place.clone().sub(eye).normalize()
      assert(ray.angleTo(expected)<.26)
      assert(Math.abs(angle(Math.atan2(expected.x,expected.z)-bearing(actor)-turn))<.01)
      return eye
    })
    assert(positions[0].distanceTo(positions[1])>.55)
  }
})
test('the individual follow shot stays with the selected suit through a turn and an abrupt change of heading',()=>{
  const s=new Mission('easy').s,follow=new FollowSuit(),actor=person(8,17)
  let prior
  for(let i=0;i<240;i++){
    actor.frame=M(8+i/60,0,17).multiply(Y(i<60?0:Math.PI))
    const {eye,at}=follow.shot(actor,s,i/60)
    assert(at.distanceTo(origin(actor.frame).add(V(0,.97,0)))<1e-6)
    if(prior)assert(eye.distanceTo(prior)<.14)
    prior=eye
  }
})
test('a crossing clears Eagle, remains continuous after a second selection and reaches a moving eye',()=>{
  const s=new Mission('easy').s
  Object.assign(s.descent,{x:0,z:0})
  for(const hz of [30,60,120])for(const redirect of [false,true]){
    const c=new Camera(),move=new MoonMove()
    const aim=(x:number,z:number,yaw:number)=>{
      c.eye.set(x,ground(x,z)+1.72,z)
      c.target.copy(c.eye).add(V(Math.sin(yaw),0,Math.cos(yaw)))
      c.vertical.set(0,1,0);c.fov=79;c.near=.028;c.build(1.62)
    }
    aim(-9,0,Math.PI/2)
    const prior=c.eye.clone(),look=c.forward.clone()
    move.begin(c,0)
    assert.equal(Number(move.progress),0)
    let peak=0,above=Infinity
    for(let i=0;i<hz*6;i++){
      const t=i/hz,again=redirect&&t>=.66
      if(again&&t-1/hz<.66)move.begin(c,t)
      aim(again?-8:9,again?12:.3*Math.sin(t),-Math.PI/2+.16*Math.sin(t*3.5))
      const target=c.eye.clone()
      move.update(c,s,t)
      if(i===0)assert(c.eye.distanceTo(prior)<1e-8)
      if(i>0)assert(c.forward.angleTo(look)*hz<5,'unexpected rotation at '+t)
      peak=Math.max(peak,c.eye.distanceTo(prior)*hz)
      if(Math.hypot(c.eye.x,c.eye.z)<3.35)above=Math.min(above,c.eye.y-ground(c.eye.x,c.eye.z))
      prior.copy(c.eye);look.copy(c.forward)
      if(move.progress===1)assert(c.eye.distanceTo(target)<1e-8)
    }
    assert.equal(move.progress,1)
    assert(peak<22,'peak speed '+peak)
    if(!redirect)assert(Number.isFinite(above)&&above>7.1,'height over Eagle '+above)
  }
})

test('all five views leave from the displayed pan and zoom and arrive at the selected helmet',()=>{
  const s=new Mission('easy').s
  s.phase='eva'
  s.descent.x=s.descent.z=0
  const a=person(7,2)
  const shots=[view.together,view.commander,view.pilot,view.commanderHelmet,view.pilotHelmet]
  for(const aspect of [.46,1.62])for(const mode of shots)for(const zoom of [nearest,farthest]){
    const b=person(mode===view.together?10:22,3)
    const f=new Frame(new Map()),c=f.cam
    const w:World=Object.assign(Object.create(World.prototype),{aspect,mode,lens:new SurveyLens(),moonMove:new MoonMove(),
      zoom,yaw:2.8,pitch:.21,panX:-2.2,panY:zoom===nearest?-1.8:1.8})
    const fromPilot=mode===view.pilot||mode===view.pilotHelmet
    const wearer=fromPilot?b:a
    if(helmetView(mode)){
      const eye=eyes(wearer,0)
      w.look(f,eye.clone().add(V(.4,.07,-1)),eye,79*clamp(zoom,...lensRange),false)
    }else{
      const {eye,at,fov}=mode===view.together?together(a,b,aspect):new FollowSuit().shot(wearer,s,0,fromPilot)
      if(mode!==view.together)w.body=at.clone()
      w.look(f,at,eye,fov)
    }
    w.frameCamera(f,s)
    const start=c.eye.clone(),look=c.forward.clone(),up=c.up.clone(),lens=c.fov
    f.cameraClock=7
    w.changeMoonView(fromPilot?view.commanderHelmet:view.pilotHelmet,f)
    assert.deepEqual([w.zoom,w.pitch,w.yaw,w.panX,w.panY],[1,0,0,0,0])
    const finish=eyes(fromPilot?a:b,0),end=finish.clone().add(V(0,-.14,1))
    for(let i=0;i<=240;i++){
      c.vertical.set(0,1,0)
      w.look(f,end,finish,79,false)
      w.moonMove.update(c,s,7+i/60)
      w.frameCamera(f,s)
      assert(c.vp.elements.every(Number.isFinite))
      if(!i){
        assert(c.eye.distanceTo(start)<1e-8)
        assert(c.forward.distanceTo(look)<1e-8&&c.up.distanceTo(up)<1e-8)
        assert(Math.abs(c.fov-lens)<1e-8)
      }else assert(c.forward.angleTo(look)*60<5,'frame turn at '+[aspect,mode,zoom,i])
      assert(c.eye.y>ground(c.eye.x,c.eye.z))
      look.copy(c.forward)
    }
    assert.equal(w.moonMove.progress,1)
    assert(c.eye.distanceTo(finish)<1e-8&&c.target.distanceTo(end)<1e-8)
  }
})

test('the pilot can watch the toe pass and the soil fall from inside the helmet',()=>{
  const s=new Mission('easy').s,a=s.astronaut
  s.phase='eva';s.age=200
  Object.assign(a,{work:job.bulk,done:job.flag,staging:false,ladder:1,pilotAt:15,
    mobility:{stage:'scuff',time:22},partnerX:10,partnerZ:10,partnerAngle:-.231})
  const f=new Frame(new Map())
  f.draw=()=>{}
  for(const [kick,side] of [[1.26,0],[9.45,1]]){
    for(const dt of [0,.12,.23,.38]){
      a.errand={leg:20,t:kick+dt,stuck:0}
      const me=lead(s),pilot=assistant(s)!
      equipment(s,f,me,pilot)
      const eye=eyes(pilot,s.age)
      const {turn,down}=gaze(s,pilot,eye,true)
      const ray=V(0,0,-1).applyMatrix4(X(-down)).applyMatrix4(Y(bearing(pilot)-Math.PI+turn))
      const toe=V(0,.067,.21).applyMatrix4(pilot.pose.treads![side])
      const groundAhead=V(0,0,1.62).applyMatrix4(pilot.frame)
      assert(ray.angleTo(toe.sub(eye))<.353,'toe missed at '+(kick+dt))
      assert(ray.angleTo(groundAhead.sub(eye))<.59,'ground missed at '+(kick+dt))
    }
  }
})

test('the pilot follow view sees past the pack to the lid and both extension and hammer grips',()=>{
  const s=new Mission('easy').s,a=s.astronaut,follow=new FollowSuit()
  s.phase='eva';s.age=140
  Object.assign(a,{done:job.reflector,ladder:1,pilotAt:10,x:20,z:10})
  const f=new Frame(new Map()),cam=f.cam
  f.draw=()=>{}
  for(let i=0;i<22*30;i++){
    const t=a.boxPrep=i/30
    const p=stepAcross(t)
    Object.assign(a,{partnerX:p.x,partnerZ:p.z,partnerAngle:p.heading})
    const pilot=assistant(s)!
    const field=equipment(s,f,lead(s),pilot)
    const {eye,at,fov}=follow.shot(pilot,s,140+t,true)
    if(!(t>1.71&&t<3.86||t>16&&t<19))continue
    const center=origin(pilot.frame)
    const sight=pos(field.station.table,t<4?.428:-.79,.12,-.2)
    const ray=eye.clone().sub(sight).setY(0).normalize()
    const delta=center.clone().sub(sight).setY(0)
    delta.addScaledVector(ray,-Math.max(0,ray.dot(delta)))
    assert(delta.length()>.32,'blocked by suit at '+t)
    cam.eye.copy(eye);cam.target.copy(at);cam.vertical.set(0,1,0);cam.fov=fov;cam.near=.028
    for(const aspect of [1.62,.46]){
      cam.build(aspect)
      const local=cam.ndc(sight)
      assert(Math.abs(local.x)<.96&&Math.abs(local.y)<.75,'table cropped at '+[aspect,t,local.x,local.y])
    }
  }
})
test('the bay shot sees the handles beyond the pilot’s backpack',()=>{
  const s=new Mission('easy').s,a=s.astronaut
  s.phase='eva';s.age=140
  Object.assign(a,{ladder:1,work:job.fetch,done:job.inspection,pilotAt:10})
  for(const t of [4.6,11,17,21.8,25,31,35]){
    a.workAt=t
    const p=bayCrew(true,t)
    Object.assign(a,{partnerX:p.x,partnerZ:p.z,partnerAngle:p.heading})
    const actor=assistant(s)!,center=origin(actor.frame)
    const {eye}=new FollowSuit().shot(actor,s,0,true)
    // A handle 50 cm ahead of the suit should clear a 32 cm half-width.
    const hand=pos(actor.frame,0,1.2,.5)
    const ray=eye.clone().sub(hand).setY(0).normalize()
    const gap=center.clone().sub(hand).setY(0)
    gap.addScaledVector(ray,-Math.max(0,ray.dot(gap)))
    assert(gap.length()>.32,'pack at '+[t,gap.length()])
    assert(Math.hypot(eye.x-s.descent.x,eye.z-s.descent.z)>5.3,'Eagle at '+t)
  }
})
