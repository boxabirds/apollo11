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
import {eyes,FollowSuit,gaze,bearing,HelmetAim,MoonMove,PairSide,eagleBetween,together} from '../src/world/crewCamera.ts'
import {World} from '../src/world/world.ts'
import {SurveyLens} from '../src/world/fieldCamera.ts'
import {job} from '../src/flight/jobs.ts'
import {outsideCrew} from '../src/flight/firstMinutes.ts'
import {finishFlag,prepare} from '../src/flight/mobility.ts'
import {leadSpot,pilotSpot,pictureEnd} from '../src/flight/ceremony.ts'
import {walkOffset} from '../src/world/chase.ts'
import {capturePose} from '../src/world/cameraPath.ts'
import {bayElapsed,offloadPhotos,rockStance,serviceTime} from '../src/flight/scienceSurvey.ts'
import {exchanges,inspectionCrew} from '../src/flight/inspection.ts'
import {handoverFrame} from '../src/world/pilotCamera.ts'
import {lead,assistant,equipment} from '../src/world/moonwalk.ts'
import {origin,pos} from '../src/world/fieldKit.ts'
import {angle,clamp} from '../src/flight/math.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const person=(x:number,z:number,h=0)=>({frame:M(x,h,z).multiply(Y(1)),pose:{step:0,move:0,eva:true}})
test('the shot of both men is low: both whole in the picture, and the horizon behind them',()=>{
  for(const aspect of [.46,1,1.6,2.2]){
    const f=new Frame(new Map())
    const w:World=Object.assign(Object.create(World.prototype),{aspect,lens:new SurveyLens(),mode:1,yaw:0,pitch:0,zoom:1})
    for(let i=0;i<36;i++)for(const gap of [1.2,4,7]){
      const a=person(30,2),b=person(30+gap*Math.cos(i),2+gap*Math.sin(i),.31)
      const {eye,at,fov}=new PairSide().shot(a,b,aspect,{x:0,z:0},0)
      w.look(f,at,eye,fov)
      const c=f.cam,half=c.fov*Math.PI/360,down=Math.asin(-c.forward.y)
      assert(down>0&&down<.8*half,'no horizon: '+[aspect,i,gap,down,half].join(' '))
      for(const actor of [a,b])for(const y of [0,2])for(const x of [-.44,.44])for(const z of [-.41,.41]){
        const q=c.ndc(origin(actor.frame).add(V(x,y,z)))
        assert(Math.max(Math.abs(q.x),Math.abs(q.y))<.97,[aspect,i,gap,q.x,q.y].join(' '))
      }
    }
  }
})
test('far apart, one man is large in the foreground and the other is beyond him, both whole',()=>{
  for(const aspect of [.46,1,1.6,2.2])for(const gap of [9,14,30,60])for(let i=0;i<24;i++){
    const f=new Frame(new Map())
    const w:World=Object.assign(Object.create(World.prototype),{aspect,lens:new SurveyLens(),mode:1,yaw:0,pitch:0,zoom:1})
    const a=person(200,2),b=person(200+gap*Math.cos(i),2+gap*Math.sin(i))
    const {eye,at,fov}=new PairSide().shot(a,b,aspect,{x:0,z:0},0)
    w.look(f,at,eye,fov)
    const c=f.cam,says=[aspect,gap,i].join(' ')
    const [front,back]=[a,b].map(q=>origin(q.frame)).sort((p,q)=>p.distanceTo(eye)-q.distanceTo(eye))
    const box=(p:typeof front)=>[0,2].map(y=>c.ndc(p.clone().add(V(0,y,0))))
    const near=box(front),far=box(back),tall=(q:typeof near)=>(q[1].y-q[0].y)/2
    for(const q of [...near,...far])assert(Math.max(Math.abs(q.x),Math.abs(q.y))<.97,'cut off '+says)
    // An upright phone has little width for two men.
    assert(tall(near)>(aspect<1?.15:.3),'the man in front is small: '+says+' '+tall(near))
    assert(tall(near)>1.5*tall(far),'no depth: '+says)
    // Half the width of each suit, as a share of its height.
    assert(Math.abs(near[0].x-far[0].x)*aspect>.27*2*(tall(near)+tall(far))/2,'one hides the other: '+says+' '+Math.abs(near[0].x-far[0].x)*aspect/(tall(near)+tall(far)))
    assert(Math.asin(-c.forward.y)<.8*c.fov*Math.PI/360,'no horizon: '+says)
  }
})
test('the shot of both men opens into depth without a jump as they part and meet',()=>{
  const side=new PairSide();let last:{eye:ReturnType<typeof V>,fov:number}|undefined
  for(let i=0;i<=2400;i++){
    const t=i/60,gap=t<20?2+.9*t:20-.9*(t-20),{eye,fov}=side.shot(person(30,0),person(30+gap,0),1.6,{x:0,z:0},t)
    if(last){
      assert(eye.distanceTo(last.eye)*60<12,'the lens jumped at '+t+' '+eye.distanceTo(last.eye)*60)
      assert(Math.abs(fov-last.fov)*60<3,'the lens zoomed at '+t)
    }
    last={eye:eye.clone(),fov}
  }
})
test('the shot of both men keeps Eagle out of the way and walks round slowly as they pass',()=>{
  const lm={x:0,z:0}
  for(const r of [3.7,6,9,14])for(let i=0;i<24;i++)for(const gap of [1.4,3,12]){
    const q=i*Math.PI/12,x=r*Math.sin(q),z=r*Math.cos(q),a=person(x,z),b=person(x+gap*Math.cos(q),z-gap*Math.sin(q))
    const {eye}=new PairSide().shot(a,b,1.6,lm,0)
    for(const man of [a,b]){
      const at=origin(man.frame)
      assert(!eagleBetween(at,Math.atan2(eye.x-at.x,eye.z-at.z),Math.hypot(eye.x-at.x,eye.z-at.z),lm),'Eagle hides one at '+[r,i,gap])
    }
    assert(Math.hypot(eye.x,eye.z)>4.5,'the lens is in Eagle at '+[r,i,gap])
  }
  // One man walks past the other, 6 m from Eagle.
  const side=new PairSide();let last:number|undefined
  for(let i=0;i<=600;i++){
    const t=i/60,{at,eye}=side.shot(person(9,0),person(10.2,-3+.6*t),1.6,lm,t),yaw=Math.atan2(eye.x-at.x,eye.z-at.z)
    if(last!==undefined)assert(Math.abs(angle(yaw-last))*60<.5,'turned too fast at '+t)
    last=yaw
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
test('the automatic gaze turns by the short arc at the same pace on three displays',()=>{
  for(const hz of [30,60,120]){
    const aim=new HelmetAim(),yaw=Math.PI-.23,goal=-Math.PI+.42
    aim.follow(0,yaw,.2)
    for(let i=1;i<=hz;i++){
      const last=aim.yaw,down=aim.down
      aim.follow(i/hz,goal,1.08)
      const step=angle(aim.yaw-last)
      assert(step>=-1e-12&&Math.hypot(step,aim.down-down)<=2.86/hz)
      if(i===hz/2)assert(Math.abs(angle(aim.yaw-goal))<1e-8&&aim.down===1.08)
    }
    aim.follow(1,0,.4)
    assert(Math.abs(angle(aim.yaw-goal))<1e-8&&aim.down===1.08)
    aim.reset()
    aim.follow(1,0,.4)
    assert.equal(aim.yaw,0)
    assert.equal(aim.down,.4)
  }
})
function cameraWorld(){
  if(!globalThis.GPUBufferUsage)Object.assign(globalThis,{GPUBufferUsage:{INDEX:16,VERTEX:32,COPY_DST:8}})
  const device={createBuffer:({size}:GPUBufferDescriptor)=>({getMappedRange:()=>new ArrayBuffer(size),unmap(){}})} as unknown as GPUDevice
  const w=new World(device),f=new Frame(new Map())
  f.cloth=f.draw=()=>{}
  w.shake=w.livePhysics=false
  for(const member of w.crew)member.render=()=>{}
  const s=new Mission('easy').s
  s.phase='eva'
  Object.assign(s.descent,{h:0,x:0,z:0,floor:ground(0,0),tilt:0})
  return {w,f,s,a:s.astronaut}
}

test('the director picks up the pilot at the hatch without stepping forward in one frame',()=>{
  const {w,f,s,a}=cameraWorld()
  Object.assign(a,{done:job.contingency,work:job.station,ladder:1,exitTime:70,pilotAt:155,joined:true,staging:false})
  let prev
  for(let i=-9;i<=45;i++){
    const t=i/30
    s.age=a.pilotAt+t
    Object.assign(a,outsideCrew(false,t))
    f.reset();f.clock=s.age
    w.draw(f,s,390/844,f.clock)
    if(prev)assert(f.cam.eye.distanceTo(prev)<.32,'at '+t)
    prev=f.cam.eye.clone()
  }
})

test('after the flag photographs the director returns to every side of the walking shot',()=>{
  const {w,f,s,a}=cameraWorld()
  Object.assign(a,{ladder:1,exitTime:70,pilotAt:155,flag:true,flagX:6.03,flagZ:8.12,flagYaw:2.548,
    mobility:prepare(),staging:false})
  const offset=Math.atan2(walkOffset.x,walkOffset.z)
  const end=finishFlag(a)
  for(const degrees of [-45,-180,-135,-90,-20,0,45,90,135,175]){
    let last
    for(let i=-4;i<=85;i++){
      const t=Math.min(end,pictureEnd+i/30)
      s.age=460+t
      const p=pilotSpot(a,t)
      Object.assign(a,leadSpot(a,t),{partnerX:p.x,partnerZ:p.z,partnerAngle:p.heading,
        done:t<end?job.station:job.flag,work:t<end?job.flag:0,workAt:t<end?t:0})
      f.reset();f.clock=s.age
      w.chase.turn=degrees*Math.PI/180-offset
      w.draw(f,s,16/9,f.clock)
      const pose=capturePose(f.cam)
      if(last){
        assert(last.rotation.angleTo(pose.rotation)<.08,[degrees,t].join(' '))
        assert(f.cam.eye.distanceTo(last.eye)<.41,[degrees,t].join(' '))
      }
      last={rotation:pose.rotation,eye:f.cam.eye.clone()}
    }
  }
})

test('both helmets smooth a sudden suit turn while a paused drag still moves the view immediately',()=>{
  const {w,f,s,a}=cameraWorld()
  s.age=250
  Object.assign(a,{ladder:1,pilotAt:15,done:job.bulk,x:6,z:4,partnerX:4,partnerZ:3})
  const draw=(clock:number)=>{
    f.reset();f.clock=clock
    w.draw(f,s,16/9,clock)
    const dir=f.cam.forward
    return Math.atan2(-dir.x,-dir.z)
  }
  for(const mode of [view.commanderHelmet,view.pilotHelmet]){
    w.reset();w.mode=mode
    a.heading=a.partnerAngle=0
    const start=draw(0)
    a.heading=a.partnerAngle=.8
    const next=draw(1/60)
    assert(angle(next-start)>0&&angle(next-start)<.05)
    const eye=f.cam.eye.clone()
    w.yaw+=.62
    const drag=draw(1/60)
    assert(Math.abs(angle(drag-next)-.62)<1e-6)
    assert(f.cam.eye.distanceTo(eye)<1e-6)
    let last=drag
    for(let i=2;i<=30;i++)last=draw(i/60)
    assert(Math.abs(angle(last-start)-1.42)<1e-6)
  }
})
test('the commander keeps looking ahead between survey photos until setting the stereo camera down',()=>{
  const {s,a,f}=cameraWorld()
  s.age=1200
  Object.assign(a,{ladder:1,pilotAt:15,staging:false,survey:true,work:job.fetch,done:job.inspection})
  const pitch=(t:number)=>{
    a.workAt=serviceTime(a.work,t)
    a.carryTime=a.work===job.fetch?Math.max(0,t-bayElapsed(a.workAt)):0
    const actor=lead(s)
    f.reset()
    equipment(s,f,actor,assistant(s))
    return gaze(s,actor,eyes(actor,s.age),false).down
  }
  for(const {frame,t} of offloadPhotos){
    const before=pitch(t-.61),after=pitch(t+.61)
    assert(before<.34&&after<.34,'frame '+frame)
    assert(Math.abs(before-pitch(t-.56))<.025&&Math.abs(after-pitch(t+.56))<.025)
  }
  Object.assign(a,rockStance)
  a.done=job.fetch;a.work=job.reflector
  assert(pitch(1)<.34&&pitch(4.7)>.5)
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

test('the pilot follow shot approaches the table smoothly when the pilot is already beside it',()=>{
  const s=new Mission('easy').s,a=s.astronaut
  s.phase='eva';s.age=140
  const p=stepAcross(0)
  Object.assign(a,{done:job.reflector,ladder:1,pilotAt:10,partnerX:p.x,partnerZ:p.z,partnerAngle:p.heading})
  const pilot=assistant(s)!
  for(const hz of [30,60,120]){
    const follow=new FollowSuit()
    a.boxPrep=undefined
    let prior=follow.shot(pilot,s,0,true).eye
    for(let i=1;i<=2*hz;i++){
      a.boxPrep=i<=hz?i/hz:undefined
      const {eye,at}=follow.shot(pilot,s,i/hz,true)
      assert(eye.distanceTo(prior)*hz<7)
      const radius=Math.hypot(eye.x-at.x,eye.z-at.z)
      if(i===hz)assert(Math.abs(radius-2.74)<1e-6)
      if(i===2*hz)assert(Math.abs(radius-4.16)<1e-6)
      prior=eye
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
