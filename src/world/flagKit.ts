import {unpackFlag,holdStaff,staffGuard,carryY,receiveY,bundleSide} from './flagCarrier.ts'
import {type State} from '../flight/state.ts'
import {job} from '../flight/fieldwork.ts'
import {armTravel,flagDepth,flagHeight} from '../flight/operations.ts'
import {shoulderAngle,salute,poleClearance,inclination,liftToMouth,staffForward,staffAcross,alignPoles,seatGap,slideTogether} from '../flight/flagProgram.ts'
import {carrier,staff} from '../data/flagKit.ts'
import {clamp,mix,smooth} from '../flight/math.ts'
import {BAR,staffPush,staffAngle} from '../cloth/flag.ts'
import {type Frame,V,M,Y,Z,child} from '../gpu/geometry.ts'
import {ladderBracket,surfaceFrame} from './lander.ts'
import {flagFall} from './flagFall.ts'
import {between,grasp,origin,pos,phase,place,poseAt,type Actor} from './fieldKit.ts'
import {closeFingers} from './glove.ts'
import {salute as saluteWith} from './ceremony.ts'
import {rodPanel} from './gloveContact.ts'
import type {Matrix4} from 'three'

const to=(t:number,a:number,b:number,c:number,d:number)=>smooth(a,b,t)*(1-smooth(c,d,t))
export const armLength=staff.reach

// A rounded pilot enters the open tube. Two short lands locate the fit.
// Limit insertion by the projected bearing radius, then let the shoulder
// seat on the upper rim. The lower section remains hollow throughout.
export function insertion(wanted:number,offset:number,tilt:number){
  const radial=staff.socket*Math.cos(Math.PI/staff.facets)-staff.bearing/Math.max(.001,Math.cos(tilt))-offset
  if(radial<0)return 0
  return Math.max(0,Math.min(wanted,staff.seat,radial/Math.max(1e-12,Math.abs(Math.tan(tilt)))))
}
export function telescoping(wanted:number){
  return Math.min(Math.max(armLength,wanted),armLength+staff.rodLength-staff.overlap)
}
function tube(a:Matrix4,y:number,end:number,r:number){
  return {a:pos(a,0,y,0),b:pos(a,0,end,0),r}
}

export function flagAssembly(s:State,f:Frame,lead?:Actor,pilot?:Actor){
  const a=s.astronaut,t=phase(s,job.flag)
  const rail=ladderBracket(surfaceFrame(s.descent.x,s.descent.floor,s.descent.z))
  const parts=unpackFlag(f,s,rail,lead,pilot)
  const site=poseAt(place(s.descent,{x:a.flagX,z:a.flagZ})).multiply(flagFall(s)).multiply(Y(a.flagYaw))
  const push=staffPush(t),twist=staffAngle(t)
  const hinge=shoulderAngle(t)
  const extension=armTravel(t)
  const span=telescoping(mix(armLength,BAR,extension))
  // The lower rim approaches the undisturbed surface before the first
  // downward impulse. Inclining the pole places mass closer to the tip.
  const clearance=poleClearance(t)
  const insert=child(site,0,clearance,0,0,twist,inclination(t))
    .multiply(M(0,-flagDepth*push,0))
  const lower=between(parts.foot,insert,smooth(11.736,13.904,t),.084)
  // Bring the open tube around the outside of the supporting glove
  // before moving in under the spigot.
  if(t>12.04&&t<13.87){
    const around=to(t,12.04,12.95,13.24,13.87)
    lower.multiply(M(0,0,-.067*around))
  }
  const waist=child(site,staffForward(t),liftToMouth(t),staffAcross(t))
  const lifted=between(parts.top,waist,smooth(.127,2.132,t),.054)
  // Wait above the mouth for the lower pole to arrive. Align the two
  // axes in free space, then feed the spigot into the actual bore.
  const mouth=child(lower,0,staff.lower,0)
  const above=between(lifted,child(mouth,0,.136,0),alignPoles(t))
  const gap=seatGap(t)
  const delta=origin(above).sub(origin(mouth))
  const axis=V(0,1,0).transformDirection(mouth)
  const offset=delta.addScaledVector(axis,-delta.dot(axis)).length()
  const tilt=axis.angleTo(V(0,1,0).transformDirection(above))
  const seat=insertion(staff.seat*slideTogether(t),offset,tilt)
  const upper=t<14.726?above:child(mouth,0,gap-seat,0)
  const pivot=child(upper,carrier.bar,flagHeight,0)
  const arm=pivot.clone().multiply(Z(hinge))
  const slide=child(arm,span,0,0)
  const draws=[lower,upper,arm,slide].map((part,i)=>{
    const start=f.count
    f.draw(['flagpole','flagTop','flagHinge','flagSlide'][i],part)
    return f.count>start?start:-1
  })

  if(t>0&&!a.flag&&lead&&pilot){
    const body=lead.pose
    body.axisWeight=37
    pilot.pose.axisWeight=51
    const high=to(t,1.582,3.062,10.75,11.49)
    const left=1-smooth(20.341,21.426,t)
    const right=to(t,.42,2.211,20.388,21.671)
    const regain=smooth(9.682,11.064,t),low=smooth(12.91,14.385,t)
    const slideDown=4*regain*(1-regain),transfer=4*low*(1-low)
    // The right glove bears the upper section until the left has
    // moved below it and taken the weight. Never open both at once.
    const change=smooth(11.545,12.535,t),travel=4*change*(1-change)
    const x=V(1,0,0).transformDirection(site),z=V(0,0,1).transformDirection(site)
    const gripPoint=mix(mix(carryY,.623,smooth(.278,1.807,t)),.206,change)
    // Slide along both folded tubes. As the right glove braces the hinge,
    // clear the bar on the outside and close the left glove on the mast.
    const side=bundleSide*(1-smooth(2.288,2.531,t))
    holdStaff(lead,false,upper,gripPoint,left,staff.upper+side,side)
    const pass=to(t,2.201,2.462,2.6,2.963)
    if(body.left)body.left.addScaledVector(z,-.077*travel-.084*pass).addScaledVector(x,-.027*pass)
    // Once seated, let go of the staff and relax each hand as its
    // own wrist comes away. Preserve the directed grip during the lift.
    if(left)body.gripLeft=mix(.92-.798*to(t,11.446,11.703,12.346,12.603)-.798*to(t,2.158,2.351,2.706,2.988),closeFingers(undefined,true,left),smooth(20.341,20.592,t))
    if(body.gripLeft!=null){
      body.gripLeft-=.226*to(t,.255,.479,1.609,1.847)
      body.gripLeft*=1-.91*smooth(20.275,20.417,t)*(1-smooth(20.551,21.205,t))
    }
    if(travel>.23)body.shaftLeft=undefined
    // The right glove first cups both tubes near the hinge, then rolls
    // around the mast to lift the bar clear of the left glove.
    if(right){
      const brace=1-smooth(2.705,3.165,t)
      const hold=pos(arm,.14,0,0).addScaledVector(x,-bundleSide*brace)
        .lerp(pos(upper,0,Math.min(.817,1.487-origin(upper).y+origin(site).y),0),regain)
        .lerp(pos(lower,0,1.068,0),low)
      hold.addScaledVector(x,.044*slideDown).addScaledVector(z,.229*slideDown+.216*transfer)
      const direction=V(1,0,0).transformDirection(arm)
        .lerp(V(0,-1,0).transformDirection(upper),regain)
        .lerp(V(0,-1,0).transformDirection(lower),low).normalize()
      body.signedRight=true
      body.right=hold
      body.rightAxis=direction
      body.reachRight=right
      // Uncurl the fingers before crossing the upper tube. Keep them
      // open through the transfer and close around the lower section.
      const release=to(t,12.538,12.919,13.648,14.385)
      const carried=.927-.681*(slideDown+release)-.399*to(t,9.471,9.682,9.881,10.225)
      body.gripRight=mix(carried,closeFingers(undefined,true,right),Math.max(1-smooth(2.317,2.757,t),smooth(20.388,20.665,t)))
      body.gripRight*=1-.91*smooth(20.311,20.468,t)*(1-smooth(20.64,21.354,t))
      body.radiusRight=mix(staff.sleeve+bundleSide*brace,staff.radius,regain)
      body.palmRight=V(1,0,.2).normalize().transformDirection(lead.frame)
      if(slideDown+transfer<.12){
        if(regain<.5)body.shaftRight={a:pos(arm,.016,0,0),b:pos(arm,armLength,0,0),r:staff.sleeve,
          parallel:brace?{...tube(upper,.41,staff.height,staff.upper),weight:brace}:undefined}
        else body.shaftRight=low<.5?tube(upper,staff.seat,flagHeight,staff.upper):tube(lower,0,staff.lower,staff.radius)
      }
    }
    body.reach=.123*to(t,.107,1.68,10.876,11.988)+.12*push*left
    body.shift=.064*push*left
    body.trunkYaw=.084*push*left
    body.look=-.117*high
    body.neckPitch=-.214*high+.116*push*left
    if(left+right>.14)staffGuard(lead,upper,0,staff.height,staff.upper)
    if(low>.31)staffGuard(lead,lower,0,staff.lower,staff.radius)
    const pull=to(t,4.974,5.618,9.784,10.592)
    const hold=1-smooth(17.166,18.188,t)
    const hand=mix(receiveY,.794,smooth(11.42,13.755,t))
    holdStaff(pilot,true,lower,hand,hold)
    if(hold>0){
      pilot.pose.gripRight=closeFingers(undefined,true,hold)*(1-.92*smooth(17.113,17.303,t)*(1-smooth(17.42,18.06,t)))
      pilot.pose.shaftRight=tube(lower,0,staff.lower,staff.radius)
      staffGuard(pilot,lower,0,staff.lower,staff.radius)
    }
    if(pull){
      grasp(pilot,false,slide,[.015,.003,0],V(1,0,0),pull,.0108)
      pilot.pose.shaftLeft={a:pos(slide,-.074,0,0),b:pos(slide,.03,0,0),r:.0108}
    }
    pilot.pose.neckPitch=-.196*pull+.215*to(t,11,13.8,17.14,18.76)
    pilot.pose.reach=-.168*to(t,4.622,5.653,10.047,11.118)+.254*to(t,11.631,13.756,17.189,18.398)
    // The first salute, in the 16 mm film, from the fly end (110:09:50).
    saluteWith(pilot,salute(t))
  }
  // Work out in front of the lens. Bring the load in low for the
  // catch, then straighten, take the weight and press down through
  // both shoulders.
  if(lead?.pose.camera&&t>0&&t<27.2){
    const pose=lead.pose,ready=to(t,.24,1.33,25.73,27.2)
    const open=to(t,.62,1.76,3.26,4.71)
    const stretch=to(t,2.27,3.41,4.15,5.27)
    const brace=to(t,3.65,4.29,9.928,11.347)
    const socket=to(t,9.928,11.347,16.69,17.83)
    // As he joins the sections his left hand is as far out as it gets. Leaning back, he had that arm locked
    // straight, and the last digit of a number decided how it came out of it. So he leans in a little.
    const far=to(t,12.9,13.6,14.9,15.7)
    const press=to(t,16.69,17.83,20.52,21.71)
    const stepBack=to(t,23.92,24.91,25.32,26.48)
    const lift=to(t,10.12,10.59,10.87,11.49)
    const letGo=to(t,20.18,20.78,21.32,22.46)
    const drive=to(t,16.75,17.93,20.43,21.78)
    const high=to(t,16.91,17.22,17.4,17.89)
    pose.crouch=.512*open+.389*brace+.18*socket+.212*press+.44*drive+.073*high+.151*lift
    pose.shift=-.036*open-.071*stretch-.066*brace+.017*press
    pose.trunkYaw=-.172*open-.223*brace+.078*press-.19*to(t,20.52,21.71,24.46,25.37)
    pose.poise={weight:ready,dz:-.082*open+.126*stretch+.047*brace-.103*socket-.112*press-.037*drive+.012*high-.082*letGo-.026*lift-.135*stepBack+.05*far,
      da:.124*open+.095*stretch+.053*brace-.153*socket-.14*press+.291*drive-.152*letGo-.033*lift-.154*stepBack}
  }  // Resolve finger and wrist contact against both halves of the folded
  // assembly, even before the first hand has completely closed.
  if(lead&&pilot&&!a.flag&&parts.elapsed>6.12){
    const half=staff.height*.5
    const poles=[rodPanel(child(upper,0,half,0),staff.upper,half),
      rodPanel(child(arm,span*.5,0,0,0,0,-Math.PI*.5),staff.sleeve,span*.5),
      rodPanel(child(slide,staff.nose*.5,0,0,0,0,-Math.PI*.5),.0087,staff.nose*.5),
      rodPanel(child(lower,0,staff.lower*.5,0),staff.radius,staff.lower*.5)]
    for(const {pose} of [lead,pilot]){
      pose.panels=[...pose.panels??[],...poles]
      pose.rightPanels=[...pose.rightPanels??[],...poles]
    }
  }
  return {lower,upper,draws,site,wrapper:parts.wrapper,carrier:parts,pivot,arm,slide,hinge,span,extension,seat,offset,
    clock:a.flag?a.flagT:t,twist}
}
