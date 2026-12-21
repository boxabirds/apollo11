import {rodPanel} from './gloveContact.ts'
import {toolGrip} from './toolGrip.ts'
import {M,V,X,Y,child,type Frame} from '../gpu/geometry.ts'
import {type Matrix4} from 'three'
import {skinOffset,SpecimenDrop} from '../flight/specimen.ts'
import {MOON_G} from '../flight/dynamics.ts'
import {clamp,mix,smooth} from '../flight/math.ts'
import {job,rockMass,closeAt,inspectAt,rockFocus,dropAt,basaltSite} from '../flight/fieldwork.ts'
import type {State} from '../flight/state.ts'
import {bagDrop,depth,type SampleBag} from '../cloth/sampleBag.ts'
import {between,grasp,origin,phase,place,pos,poseAt,stationFrame,type Actor} from './fieldKit.ts'

// Fit both 3.175 mm wire loops to opposing points below the widest
// section of the Sculta solid. Stop the mechanism on contact.
export const jawStop=.192916
// A11 Lunar Sample Catalog, fig. 2d. The return spring closes the
// wire loops. Squeezing the sliding bar pulls the cable to open them.
// Empty jaws stop where two 1/8-inch wire tips meet on the centreline.
const freeStop=Math.asin((.003175/2-.006)/Math.hypot(.019,.1))-Math.atan2(.019,.1)
const spread=.469
export function tongHandles(t:number){
  const open=smooth(.738,2.041,t)*(1-smooth(dropAt+1.14,dropAt+2.175,t))
  const loaded=smooth(closeAt,contact,t)*(1-smooth(dropAt,dropAt+.312,t))
  const aperture=mix(mix(freeStop,spread,open),jawStop,loaded)
  const travel=(aperture-freeStop)/(spread-freeStop)
  // Slide travel is inferred from Allton fig. 49. Keep clear of
  // the fixed collar and move the contact centre with the two bars.
  const slide=.618+.014*travel
  return {slide,aperture,centre:.654,travel}
}
export const specimenOffset=V(.000562,.023,-.000455)
const clamped=(holder:Matrix4)=>child(holder,specimenOffset.x,specimenOffset.y,specimenOffset.z,0,1.199867)
const contact=closeAt+.64
const release=dropAt
const mouth=(frame:Matrix4)=>child(frame,.02,.798,.542,0,.499)
const tip=(frame:Matrix4)=>child(frame,.02,.996,.542,.115,.14,.433).multiply(Y(-1.267))
// The grip has stopped moving at release. Solve from the actual tong
// transform in the unloaded floor frame of the upright bag.
export const releasePose=()=>child(mouth(M()),0,-depth-skinOffset,0).invert().multiply(clamped(tip(M())))
const dropMotion=new SpecimenDrop(releasePose())
const neutralY=.639
const rockYaw=3.017
const gripX=.151
const bagAt=[gripX,.029,0]
// Present the broad side of the carry loop to the fingers. Pivot about
// the palm during transport and keep the mouth centred under the jaws.
const handleOut=(m:Matrix4)=>m.multiply(M(gripX,0,0)).multiply(Y(-.476)).multiply(M(-gripX,0,0))

// Solve as one articulated object from top T to bottom loop. The same
// contact frame then drives both the jaws and the 10072 specimen.
export function collect(s:State,f:Frame,table:Matrix4,box:Matrix4,actor?:Actor,bag?:SampleBag){
  const a=s.astronaut
  const t=phase(s,job.basalt),equip=phase(s,job.tools)
  // Once the hoop is down the bag can finish settling while the crew
  // attend to the stereo camera, independently of the lid.
  const pack=phase(s,job.seal)+Math.min(.25,a.filmAt??0)
  const active=actor&&a.work===job.basalt&&!a.staging
  const point=place(s.descent,basaltSite)
  const rest=poseAt(point).multiply(Y(rockYaw))
  const floor=child(rest,0,-.004,0)
  const parked=child(table,.551,-.326,-.108)
  // Rest the near corner of the 4.8 mm hoop on the upturned
  // 14 mm table hook and leave its padded end clear of the tongs.
  const hanging=child(stationFrame(s),.765,.3147,-.1787,0,-.96).multiply(M(.11,0,-.066))
  let rim=hanging.clone()
  let holder=parked.clone()
  let rock=clamped(floor)
  const lower=smooth(.39,closeAt,t)
  const lift=smooth(contact+.195,6.558,t)
  const across=smooth(inspectAt+1.17,dropAt-.482,t)
  const back=smooth(dropAt+1.11,17.53,t)
  const {slide,centre,aperture,travel}=tongHandles(t)
  const toBox=smooth(2.115,3.517,pack)*(1-smooth(4.131,4.711,pack))
  // Keep it folded against the table until the surface swings down.
  const stowed=1-smooth(10.955,11.886,phase(s,job.station))
  const fold=Math.max(stowed,smooth(3.292,4.352,pack))
  const drop=.121,start=4.352-Math.sqrt(2*drop/MOON_G)
  const elapsed=a.sample?Math.max(t-release,dropMotion.contact+1.5):t-release
  const stone=elapsed>0?dropMotion.at(elapsed):undefined
  const fall=stone?elapsed-dropMotion.contact:-1
  const deployed=smooth(1.421,2.851,equip)
  // Lift vertically over the retaining lip before pulling forward.
  const unhook=smooth(2.84,3.341,equip)
  const bagLift=smooth(3.21,4.781,equip)
  const rack=smooth(.112,1.443,pack)
  const packed=child(box,.021,.134,-.041)
  if(actor&&equip>0&&pack<4.76){
    const {pose,frame}=actor
    // Support the two independent loads from the handles. Keep the
    // wire jaws ahead of the swinging boot, bag to the outside of
    // the left knee. Allton table 2 lists a 140 g tong and two weigh
    // bags (125 and 141 g). Use their mean before adding the sample.
    const full=smooth(dropAt,dropAt+.61,t)
    const carry=smooth(2.42,3.013,equip)*(1-lower+back)*(1-smooth(0,1.1,pack))
    pose.carrying=carry
    const handle=child(frame,-.39,.964,.309,-.794,.663).multiply(Y(Math.PI))
    const atRest=toolGrip(actor,handle,-1,{mass:.14,length:.654,offset:-.28},carry)
      .multiply(M(0,-centre,0))
    const loop=child(frame,.48,.928,.274,-.524,-.733)
    const hangingHand=toolGrip(actor,loop,1,{mass:.133+rockMass*full,length:depth,offset:-depth*(.5+.37*full)},carry)
      .multiply(M(-gripX,-.029,0))
    // Turn the long tool at the grip. Interpolating about the jaws
    // would put the squeeze bar outside the arm's reach in mid-turn.
    const rotate=(from:Matrix4,to:Matrix4,u:number,lift=0)=>
      between(child(from,0,centre,0),child(to,0,centre,0),u,lift).multiply(M(0,-centre,0))
    const swung=child(frame,-.361,1.178,.39,-.213,-.22,.185).multiply(M(0,-neutralY,0))
    const fromRack=between(parked,swung,smooth(1.421,2.357,equip),.061)
    holder=rotate(fromRack,atRest,smooth(2.357,3.76,equip))
    rim=between(child(hanging,0,.074*unhook,0),hangingHand,bagLift,.081)
    const tether=handleOut(child(frame,.413,.843,.398))
    const pickup=rotate(atRest,floor,lower,.069)
    const cameraHold=child(frame,-.046,1.058,.495,.053,.166,.865).multiply(Y(-1.267))
    // Turn the mouth towards the tongs around its own centre. This
    // moves the side handle outside the suit while the hole stays
    // vertically below the rock.
    const throat=mouth(frame),over=tip(frame)
    if(active){
      // 111:21:16. Right knee bears weight, torso turns slightly to
      // the left, then uncoils as the left hand brings the bag across.
      const knee=lower*(1-lift)
      const moving=lift*(1-back)
      pose.reach=1.156*knee+.242*moving
      pose.trunkYaw=.269*knee+.079*moving
      pose.shift=-.061*knee
      pose.crouch=.173*knee
      pose.look=-.287*knee-.133*moving
      pose.neckPitch=.24*knee+.228*moving
      rim=between(hangingHand,tether,knee)
      rim=between(rim,throat,across)
      rim=between(rim,hangingHand,back,.047)
      holder=between(pickup,cameraHold,lift)
      // Bring the hand in as the knee straightens, then present the
      // rock to the camera. A straight lift would roll the wrist
      // across a joint stop while the fingers still held the slide.
      const cradle=smooth(4.079,4.934,t)*(1-smooth(5.327,6.459,t))
      if(cradle)holder.setPosition(origin(holder).addScaledVector(V(.133,.026,-.079)
        .applyMatrix4(frame.clone().setPosition(0,0,0)),cradle))
      holder=between(holder,over,across)
      // Return the empty jaws away from the mouth before lowering.
      const sweep=child(frame,-.396,1.125,.482,-.127,.28,.417).multiply(Y(-.797)).multiply(M(0,-neutralY,0))
      holder=between(holder,sweep,smooth(dropAt+.375,dropAt+1.974,t),.159)
      holder=rotate(holder,atRest,smooth(dropAt+1.974,17.44,t))
      const clear=smooth(14.076,14.99,t)*(1-smooth(15.462,16.671,t))
      if(clear)holder.setPosition(origin(holder).addScaledVector(V(.118,-.159,-.218)
        .applyMatrix4(frame.clone().setPosition(0,0,0)),clear))
      if(t>=contact)rock=clamped(holder)
    }
    if(pack>0){
      holder=rotate(holder,parked,rack,.137)
      const above=child(box,.021,.687,-.041)
      const dt=clamp(pack-start,0,4.352-start)
      // Pass the load to the right hand at the front hoop while the
      // side grip is still held. Keep the hoop horizontal over both
      // rails before letting go. No roll through the left wrist.
      const lifted=child(frame,.218,1.509,.21,0,-1.174)
      const present=child(frame,.056,1.528,.519,0,-1.121)
      const high=between(rim,lifted,smooth(.528,1.711,pack),.024)
      const over=between(high,present,smooth(1.601,2.438,pack),.022)
      rim=between(over,above,smooth(2.529,3.279,pack),.016)
      rim=between(rim,child(packed,0,drop,0),smooth(3.292,start,pack))
      rim.elements[13]-=.5*MOON_G*dt*dt
      const turn=smooth(.842,1.363,pack)*(1-.54*smooth(1.935,2.396,pack))*(1-smooth(2.532,3.372,pack))
      if(turn>0)rim.multiply(M(.151,.029,0)).multiply(Y(-.581*turn)).multiply(X(-.176*turn)).multiply(M(-.151,-.029,0))
      const swing=smooth(2.11,2.93,pack)*(1-smooth(3.974,4.571,pack))
      pose.reach=.213*rack*(1-smooth(1.59,2.23,pack))+.449*toBox-.23*swing+(pose.reach??0)
      pose.shift=(pose.shift??0)-.158*toBox+.074*swing
      pose.trunkYaw=(pose.trunkYaw??0)-.33*toBox+.127*swing
      // Straighten as the sample reaches chest height. Hold it away
      // from the visor while transferring its weight to the right hand.
      const transfer=smooth(1.473,1.967,pack)*(1-smooth(2.959,3.439,pack))
      if(transfer){
        pose.reach-=.136*transfer
        pose.shift-=.011*transfer
        // Test the padding of each finger against the short ends
        // and the long sides as it works around the near corner.
        const half=Math.PI/2,h=.0038
        const hoops=[rodPanel(child(rim,-.11,0,0,half),h,.075),rodPanel(child(rim,.11,0,0,half),h,.075),
          rodPanel(child(rim,0,0,-.075,0,0,half),h,.11),rodPanel(child(rim,0,0,.075,0,0,half),h,.11)]
        ;(pose.panels??=[]).push(...hoops)
        ;(pose.rightPanels??=[]).push(...hoops)
      }
      if(pack>=1.49&&pack<=2.12)pose.axisWeight=234
      if(pack>2.12){
        // Keep the right wrist outboard of the visor as the side
        // grip comes free. Leave the hoop over the open compartment.
        const pass=smooth(2.535,2.863,pack)*(1-smooth(3.047,3.401,pack))
        pose.trunkYaw-=.242*pass
        pose.shift+=.143*pass
        pose.reach-=.102*pass
        const down=smooth(2.713,3.178,pack)*(1-smooth(3.899,4.237,pack))
        pose.trunkYaw+=.059*down
        pose.shift+=.047*down
        pose.reach-=.159*down
        // After the hoop is loose the gloves are free for the seal
        // tabs, even while the hips are still shifting out of the way.
        if(pack<4.497){
          pose.axisWeight=81+206*down
          pose.handArc=pack<3.1?{x:.096,y:.209,z:.081}:{x:.193,y:.079,z:.058}
        }
      }
    }
    const right=smooth(.224,1.403,equip)*(1-smooth(1.491,2.414,pack))
    const left=smooth(1.875,2.84,equip)*(1-smooth(2.49,3.051,pack))
    if(equip>0&&equip<1.403)pose.handArc={x:-.062,y:.312,z:-.156}
    // Reach over the hanger before curling around the padded loop.
    if(equip>1.875&&equip<2.84)pose.handArc={x:.123,y:.174,z:-.137}
    if(right>0&&pack<1.49){
      pose.axisWeight=234
      // The flexible bag loop admits a little angular freedom. Keep
      // the palm inside the handle, independently of the rigid tongs.
      pose.axisWeightLeft=21+99*carry
      pose.palmLeft=V(-1,-.32,0).normalize().transformDirection(rim)
      pose.signedRight=true
      pose.palmRight=V(0,-1,0).transformDirection(holder)
      pose.shaftRight={a:pos(holder,0,slide,-.047),b:pos(holder,0,slide,.047),r:.005,bridge:.009}
    }
    grasp(actor,true,holder,[0,centre,0],V(0,0,1),right,.021-.003*travel)
    const grip=pack>start?child(packed,0,drop+.11*smooth(start,4.242,pack),-.118*smooth(4.063,4.498,pack)):rim
    if(left)pose.shaftLeft={a:pos(rim,.151,.029,-.057),b:pos(rim,.151,.029,.057),r:.009}
    grasp(actor,false,grip,bagAt,V(0,0,1),left,.009)
    const support=smooth(1.491,2.414,pack)*(1-smooth(4.065,4.497,pack))
    if(support){
      pose.gripLeft=1-.84*smooth(2.41,2.722,pack)
      pose.gripRight=.127+.873*smooth(2.101,2.445,pack)*(1-smooth(3.83,4.092,pack))
      if(pack>1.329)pose.signedRight=true
      const corner=smooth(2.534,3.111,pack)
      const across=smooth(2.52,2.782,pack)
      const along=smooth(2.77,3.122,pack)
      const axis=V(0,0,1).lerp(V(-1,0,0),corner).normalize()
      pose.shaftRight=corner<.5?
        {a:pos(rim,-.11,0,-.075),b:pos(rim,-.11,0,.075),r:.0038}:
        {a:pos(rim,-.11,0,-.075),b:pos(rim,.11,0,-.075),r:.0038}
      pose.gripRight*=1-.554*Math.sin(Math.PI*corner)
      grasp(actor,true,grip,[-.11+.07*along,0,-.075*across],axis,support,.0038)
      if(pack<2.414&&pose.right){
        // Come around the open end of the wire frame before closing
        // on it. The sample and the cloth stay under the same rim.
        const arc=4*support*(1-support)
        pose.right.y+=.092*arc
        pose.right.addScaledVector(V(0,0,1).transformDirection(frame),.024*arc)
        const curve=smooth(1.654,1.971,pack)*(1-smooth(2.119,2.391,pack))
        pose.right.addScaledVector(V(0,0,1).transformDirection(rim),.163*curve)
        pose.right.addScaledVector(V(1,0,0).transformDirection(rim),-.057*curve)
        pose.rightAxis=V(0,0,1).transformDirection(holder).lerp(V(0,0,1).transformDirection(grip),support).normalize()
      }
    }
    const guards=pose.guards??=[]
    guards.push({a:pos(holder,0,.052,0),b:pos(holder,0,.608,0),r:.016})
    if(deployed>0&&deployed<1)pose.reach=.073
  }
  if(pack>=4.76)rim=packed
  const settled=fall>=0
  const extension=stone?.compression??0
  if(bag)bag.advance(rim,s.age,settled,fold,fall,undefined,smooth(2.721,3.265,pack),stone)
  const bottom=bag?.base??V(0,-bagDrop(fold)-extension,0)
  const base=rim.clone().multiply(poseAt(bottom))
  if(stone){
    // The specimen is independent of bottom-frame swing during free fall.
    // After impact the bottom frame already includes the spring deflection.
    const offset=bag?.impactOffset
    const local=settled
      ?child(base,-(offset?.x??0),extension-skinOffset,-(offset?.z??0))
      :child(rim,0,-depth-skinOffset,0)
    rock=local.multiply(stone.pose)
  }
  f.draw('tongs',holder)
  f.draw('tongSlide',child(holder,0,slide,0))
  for(const k of [-1,1]){
    const jaw=child(holder,k*.006,.105,0,0,k>0?0:Math.PI,aperture)
    f.draw('tongJaw',jaw)
  }
  f.draw('bagRim',rim)
  f.draw('bagBase',base)
  f.draw('sample10072',rock,1,rockFocus(t),true,Number(f.inspectionLamp))
  return {holder,rim,base,rock,open:travel,fall,aperture}
}
export type Collection=ReturnType<typeof collect>
