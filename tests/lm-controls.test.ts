import {test} from 'node:test'
import assert from 'node:assert/strict'
import type {Matrix4} from 'three'
import {M,V,X,Y,Z,child,Frame} from '../src/gpu/geometry.ts'
import {DEG} from '../src/flight/math.ts'
import {MOON_G} from '../src/flight/dynamics.ts'
import {throttleBand} from '../src/flight/eagle.ts'
import {Mission} from '../src/flight/mission.ts'
import {PressureCover} from '../src/cloth/cover.ts'
import {glass} from '../src/world/neckRing.ts'
import {solvePose,type Pose} from '../src/world/body.ts'
import {stops,jointAngles,shoulderLimit} from '../src/world/handPose.ts'
import {glassAt,handControls,lmView,lmParallax,throttleThrow} from '../src/world/lmCabin.ts'
import type {CrewMember} from '../src/world/astronaut.ts'
import {CabinClearance,cabin,pads,model,type Controls} from './lm-fit.ts'
import layout from '../models/lm-layout.json' with {type:'json'}

const station=layout.controllers
const local=child(M(),0,layout.eye[1],layout.eye[2],0,Math.PI).invert()
const origin=(m:Matrix4)=>V().setFromMatrixPosition(m)
const near=(x:number,y:number,e=1e-7)=>assert(Math.abs(x-y)<e,x+' ≠ '+y)
function cockpit(){
  const f=new Frame(new Map()),s=Mission.start('final','hard').s
  s.telemetry.thrust=s.telemetry.mass*1.8
  const pilots=[0,1].map(()=>({
    base:M(),pose:{step:0,move:0,eva:false} as Pose,
    render(_f:Frame,base:Matrix4,pose:Pose){this.base=base;this.pose=pose},
    rig(){return solvePose(this.base,this.pose,f.clock)}
  }))
  function view(aspect:number,yaw:number,pitch:number,zoom=1,vehicle=M()){
    f.reset()
    lmView(f,s,vehicle.clone().multiply(local),pilots as unknown as CrewMember[],aspect,yaw,pitch,zoom,false)
    return f.cam
  }
  return {f,s,view,pilots}
}
test('the thrust T follows its crank and the ACA pitches through the palm above the roll pivot',()=>{
  const {minimum,maximum}=throttleBand
  near(throttleThrow(0),0);near(throttleThrow(minimum),0)
  near(throttleThrow(maximum),53*DEG);near(throttleThrow(1),63*DEG)
  const x=layout.eye[0]
  let last=-Infinity
  for(let i=0;i<=120;i++){
    const power=i/120,roll=2*power-1,pitch=Math.cos(i*DEG*6)
    const c=handControls(M(),x,power,pitch,roll),arm=origin(c.left)
    assert(arm.y>=last-1e-10)
    last=arm.y
    near(V(0,0,station.lever).applyMatrix4(c.shaft).distanceTo(V(0,0,-station.stem).applyMatrix4(c.left)),0)
    near(origin(c.right).distanceTo(origin(c.gimbal)),station.grip)
    near(origin(c.right).distanceTo(origin(handControls(M(),x,power,0,roll).right)),0)
    near(V(0,1).transformDirection(c.stick).angleTo(V(0,1).transformDirection(c.gimbal)),Math.abs(pitch)*9*DEG)
  }
  const max=handControls(M(),x,1,1,-1),over=handControls(M(),x,1.1,2,-2)
  near(origin(max.left).distanceTo(origin(over.left)),0)
  near(origin(max.stick).distanceTo(origin(over.stick)),0)
})

test('both stations keep closed hands on their grips and the pressure suit clear of the window, bay and mounts',()=>{
  const fit=new CabinClearance()
  for(const x of [layout.eye[0],-layout.eye[0]])for(const q of [0,.39,1]){
    for(const [pitch,roll]of [[0,0],[1,1],[-1,1],[-1,-1],[1,-1]]){
      const c=handControls(M(),x,q,pitch,roll)
      const base=child(M(),x,-1.682,station.stanceZ,0,Math.PI)
      const rig=solvePose(base,{step:0,move:0,eva:false,controls:c,deckLean:station.lean},q*7+roll+pitch)
      fit.check(rig,c,base,.3,4.5*q)
      if(x<0&&!pitch&&!q)for(const distances of pads(rig,c))for(const d of distances)assert(d<.0005)
      for(const hand of rig.limbs){
        const handle=hand.k>0?c.left:c.right
        near(V(0,-.093,.049).applyMatrix4(hand.glove).distanceTo(origin(handle)),0)
        const a=jointAngles(rig.chest,hand)
        assert(Math.cos(a.elevation)>=shoulderLimit(Math.sin(a.forward)))
        assert(a.forward>=-47*DEG&&a.outward>=-35*DEG)
        for(const key of Object.keys(stops) as Array<keyof typeof stops>){
          const [lo,hi]=stops[key]
          assert(a[key]>=lo&&a[key]<=hi,key+' at '+[x,q,pitch,roll])
        }
      }
    }
  }
})

test('window returns seal the shoulders without placing wiring or switch housings over the glass',()=>{
  const n=V(...layout.normal).normalize()
  const u=V(1,.184,-(n.x+.184*n.y)/n.z).normalize(),v=n.clone().cross(u)
  const eye=V(layout.eye[0])
  const [a,b,c]=layout.aperture.map(([x,y])=>V(x,y))
  const centroid=a.clone().add(b).add(c).divideScalar(3)
  // Stay clear of the triangular glazing's radiused corners and gasket.
  for(let i=0;i<=16;i++)for(let j=0;j<=16-i;j++){
    const p=a.clone().multiplyScalar(i/16).addScaledVector(b,j/16)
      .addScaledVector(c,1-(i+j)/16).lerp(centroid,.20)
    const d=V(0,0,-layout.distance).addScaledVector(u,p.x-layout.neutral[0])
      .addScaledVector(v,p.y-layout.neutral[1]).normalize()
    assert(!cabin.some(s=>s.blocks(eye,d)))
  }
  // Previously visible slits below the sill and above the opposite seat.
  for(const [x,y,z,az,el] of [[0,0,0,71,-41],[0,0,0,-85,-15],[-.046,-.018,-.063,-82.5,11.5]]){
    const from=eye.clone().add(V(x,y,z)),d=V(0,0,-1).applyMatrix4(X(el*DEG)).applyMatrix4(Y(az*DEG))
    assert(cabin.some(s=>s.blocks(from,d)))
  }
})

test('the LPD keeps the surveyed eye and a glance down exposes both controls on desktop and portrait screens',()=>{
  const {s,f,view,pilots}=cockpit(),knownEye=V(layout.eye[0],0,0)
  const fit=new CabinClearance()
  for(const q of [0,.46,1]){
    f.clock=q*7
    Object.assign(s.descent,{lever:q,stickPitch:2*q-1,stickRoll:1-2*q})
    const cam=view(16/9,0,0),[commander,pilot]=pilots
    const rig=commander.rig(),controls=commander.pose.controls as Controls
    near(cam.eye.distanceTo(knownEye),0)
    const idle=handControls(M(),-layout.eye[0],0,0,0)
    near(origin(pilot.pose.controls!.left).distanceTo(origin(idle.left)),0)
    fit.check(rig,controls,commander.base,.3,1.8)
    const occluders:[ReturnType<typeof model>,Matrix4][]=[
      ...cabin.map(({shape})=>[shape,M()]as [typeof shape,Matrix4]),
      [model('pressureHelmet'),child(rig.chest,0,.624,0)],
      [model('torso'),rig.chest],[fit.sleeve,M()]
    ]
    for(let d=0;d<=60;d+=5){
      const goal=cam.eye.clone().add(V(0,0,-1).applyMatrix4(X(-d*DEG)))
      for(const [shape,m] of occluders)assert.equal(shape.obstruction(m,cam.eye,goal),'')
    }
    for(const aspect of [16/9,390/844])for(const yaw of [0,1.29,-1.34]){
      view(aspect,yaw,yaw?-.77:-.89)
      for(const k of [-1,1]){
        if(yaw*k<0)continue
        const handle=k>0?controls.left:controls.right
        for(const p of [V(),V(0,k>0?.042:.053,.008)]){
          const goal=p.applyMatrix4(handle),frame=cam.ndc(goal)
          assert(Math.max(Math.abs(frame.x),Math.abs(frame.y))<.9)
          for(const [shape,m] of occluders)assert.equal(shape.obstruction(m,cam.eye,goal),'')
        }
      }
    }
  }
})

test('turning the whole vehicle leaves the supported sleeve folds in the same place',()=>{
  const {view,pilots}=cockpit(),vehicle=X(.12).multiply(Z(-1.56)).multiply(Y(.67))
  view(1.6,0,0)
  const rig=pilots[0].rig(),base=pilots[0].base
  const turn=(m:Matrix4)=>vehicle.clone().multiply(m)
  const turned={chest:turn(rig.chest),pelvis:turn(rig.pelvis),limbs:rig.limbs.map(({arm,leg})=>({
    arm:{upper:turn(arm.upper),flex:arm.flex},leg:{upper:turn(leg.upper),flex:leg.flex}
  }))}
  const a=new PressureCover(),b=new PressureCover(),free=new PressureCover()
  for(let i=0;i<16;i++){
    a.update(rig,false,1/60,3.2,undefined,base)
    b.update(turned,false,1/60,3.2,undefined,turn(base))
    free.update(rig,false,1/60,0,undefined,base)
  }
  assert(a.p.some((x,i)=>Math.abs(x-free.p[i])>.0001))
  assert(a.p.every((x,i)=>Math.abs(x-b.p[i])<.00001))
})

test('parallax stays inside the pressure bubble throughout a tilted cabin and the fabric follows support force',()=>{
  const {f,s,view,pilots}=cockpit()
  const vehicle=M(225,41,123).multiply(X(.128)).multiply(Z(-1.113)).multiply(Y(-.718))
  for(const yaw of [-4,-1.4,0,.84,1.29,4])for(const pitch of [-1.53,-.89,-.57,-.24,0,1.53]){
    f.clock=7*yaw+pitch
    const cam=view(.462,yaw,pitch,1.4,vehicle)
    const rig=pilots[0].rig()
    const inv=glassAt(rig.chest,pitch).invert()
    for(let j=0;j<24;j++){
      const offset=cam.up.clone().multiplyScalar(Math.sin(j*Math.PI/12)).addScaledVector(cam.right,Math.cos(j*Math.PI/12))
      lmParallax(cam.eye,offset,rig.chest,pitch)
      assert(offset.length()>.001&&offset.length()<=.056)
      const p=cam.eye.clone().add(offset).applyMatrix4(inv)
      assert(p.divide(V(...glass.half)).length()<.925)
    }
  }
  for(const [phase,a]of [['final',1.8],['landed',MOON_G],['return',MOON_G],['rendezvous',0]]as const){
    s.phase=phase
    if(phase==='rendezvous')s.telemetry.thrust=0
    view(16/9,0,0)
    for(const pilot of pilots)near(pilot.pose.controls!.specificForce!,a)
  }
})

