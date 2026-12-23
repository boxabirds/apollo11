import {bagTime,takingWind} from '../flight/windTimes.ts'
import {onScoop} from '../flight/cableSnags.ts'
import {offer} from '../flight/cableTools.ts'
import type {Matrix4} from 'three'
import {M,V,X,Y,Z,child,type Frame} from '../gpu/geometry.ts'
import {clamp,mix,smooth,DEG} from '../flight/math.ts'
import {bulkStation} from '../flight/mesa.ts'
import {ground} from '../flight/terrain.ts'
import {MOON_G} from '../flight/dynamics.ts'
import {bailLift,drawBails} from './srcBail.ts'
import {pilotInside} from '../flight/closeout.ts'
import {job} from '../flight/fieldwork.ts'
import {bagClamp,bagStretch,bulkStroke,scoops,lapTime,sweepProgress,sweepLength,cycle,
  firstOfTrip,lastOfTrip,weighedTrips,startBulk,bulkSeconds,returnAt,openDelay,packDelay,sealBulk,loads,weighed,depthAt,meanDepth,swath} from '../flight/bulk.ts'
import {depth,type SampleBag} from '../cloth/sampleBag.ts'
import type {State} from '../flight/state.ts'
import {lockBox,between,grasp,origin,phase,place,poseAt,pos,mesaRack,type Actor} from './fieldKit.ts'
import {panel,rodPanel} from './gloveContact.ts'
import {bulkSoil} from './soilSamples.ts'
import {carryGrip} from './carried.ts'

const seat=.357,t=seat+.567
const around=(time:number,a:number,b:number,c:number,d:number)=>smooth(a,b,time)*(1-smooth(c,d,time))
const up=()=>V(0,1,0),side=()=>V(1,0,0),axial=()=>V(0,0,1)
const handSeat=(pan:Matrix4)=>child(pan,0,t,-.019)
// s after the last load: the scoop is on the rack, and the handle is turned out of it
const racked=1.436,unlocked=1.79
const dock=(pan:Matrix4)=>child(pan,0,seat,-.019)
const aboutPalm=(a:Matrix4,b:Matrix4,q:number,lift=0)=>between(handSeat(a),handSeat(b),q,lift).multiply(M(0,-t,.019))
const press=(s:State,q:typeof scoops[number],u:number)=>{
  const d=s.descent
  const x=d.x+q.x+sweepLength*(u-.5)*Math.sin(q.heading)
  const z=d.z+q.z+sweepLength*(u-.5)*Math.cos(q.heading)
  // Reference the 93 mm leading edge. The rake keeps the heel above
  // the cut. Match the along-track terrain slope over a pan length.
  const dx=.076*Math.sin(q.heading),dz=.076*Math.cos(q.heading)
  const gradient=(ground(x+dx,z+dz)-ground(x-dx,z-dz))/.152
  const rake=clamp(.086-Math.atan(gradient),.029,.151)-swath.bend*smooth(.6,1,u)
  return child(M(x,ground(x,z)-depthAt(q.n,u),z),0,0,0,rake,q.heading)
    .multiply(M(0,0,-.076))
}

const turn={angle:149,height:.178,offsetX:.019,offsetZ:-.06,start:17.41,end:17.978,lift:.045,z:.04,x:.036,shoulder:-.153,reach:.052,yaw:.069}
const tipRoll=(t:number)=>-turn.angle*DEG*smooth(turn.start,turn.end,t)
// Roll the open pan about its shaft, keeping the T between the same
// fingers. The left glove takes some of the load as the pan tips over.
function pour(rim:Matrix4,angle:number){
  const y=V(-.953,.116,-.239).normalize().addScaledVector(V(-turn.offsetX,.218-turn.height,-turn.offsetZ),1/.853).normalize()
  const z=up().addScaledVector(y,-y.y).normalize().applyAxisAngle(y,angle)
  const x=y.clone().cross(z)
  const shaft=M().makeBasis(x,y,z)
  return child(rim,turn.offsetX,turn.height,turn.offsetZ).multiply(shaft).multiply(M(0,-.071,.019))
}

export function sampling(s:State,at:number,table:Matrix4,extension:Matrix4,actor?:Actor){
  const id=bulkStroke(at),local=lapTime(at)
  const site=scoops[id],load=at-returnAt
  const rack=child(table,-.601,-.523,-.394)
  const receiving=child(table,...bagClamp)
  const sweep=sweepProgress(at,id)
  const upAt=7.264+swath.length
  const lower=around(local,6.017,7.075,upAt,upAt+swath.lift)
  const tip=around(local,15.957,17.286,18.591,19.592)
  const roll=tipRoll(local)
  const carried=!!s.astronaut.trueClock&&id!==firstOfTrip(id)&&local<8
  const fill=carried?1:around(local,7.363,7.76,17.793,18.017)
  let pan=rack
  const handling=at>0&&at<bulkSeconds&&actor
  const braceWeight=around(local,16.999,17.324,18.579,18.919)
  if(handling){
    const {pose}=actor
    const launch=1-smooth(1.259,2.616,local)+smooth(18.617,19.609,local)
    const walk=child(carryGrip(actor,-1),-.356,1.139,.35,-.241-.244*fill+.269*launch,-.148,-.036)
                  .multiply(M(0,-t,.019))
    const lifting=around(at,2.556,4.501,returnAt+.056,returnAt+racked)
    let steadyY=0
    if(local>9.297&&local<16.89){
      // The crew member's feet follow small mounds, but both elbows
      // recover that height. Otherwise an inflection can launch a load
      // straight out of the pan even on a level traverse.
      const level=(loc:{x:number,z:number})=>ground(s.descent.x+loc.x,s.descent.z+loc.z)
      const path=mix(level(site.feet),level(bulkStation),smooth(10.66,15.83,local))
      steadyY=path-actor.frame.elements[13]
      walk.elements[13]+=steadyY
    }
    pan=aboutPalm(rack,walk,lifting,.076)
    if(lower>0){
      pan=aboutPalm(pan,press(s,site,sweep),lower)
      const k=clamp((local-upAt)/swath.lift)
      const u=swath.lift*swath.velocity/swath.length*k*(1-k)**2
      pan.elements[12]+=u*sweepLength*Math.sin(site.heading)
      pan.elements[13]+=u*6*meanDepth(id)
      pan.elements[14]+=u*sweepLength*Math.cos(site.heading)
    }
    if(local>10.302&&local<18.591&&at<returnAt){
      const balanced=pour(child(actor.frame,.481+turn.x,.845,.508+turn.z),0)
      const ready=smooth(10.302,14.811,local)
      balanced.elements[13]+=steadyY+turn.lift
      pan=aboutPalm(pan,balanced,ready)
      pan=aboutPalm(pan,pour(receiving,0),tip)
      pan=handSeat(pan).multiply(Y(roll*(1-smooth(18.563,19.407,local)))).multiply(M(0,-t,.019))
    }else if(tip>0){
      pan=aboutPalm(pan,pour(receiving,0),tip,.061)
      // Sweep around the front of the boxes. Keep the hand stationary
      // while rotating the rigid scoop and shaft about the T.
      const right=pos(pan,-.063,t,-.019)
      const x=side().transformDirection(table)
      const pitch=.89*(4*tip*(1-tip))**.643*(1-tip)**1.3
      const around=M().makeRotationAxis(x,pitch).multiply(Y((.991-.752*tip)*4*tip*(1-tip)))
      pan.premultiply(around)
      pan.setPosition(origin(pan).add(right.clone().sub(pos(pan,-.063,t,-.019))))
      pan.elements[13]+=.214*(4*tip*(1-tip))**1.23
      const swivel=roll*(1-smooth(18.563,19.407,local))
      pan=handSeat(pan).multiply(Y(swivel)).multiply(M(0,-t,.019))
    }
    const opening=around(at,.07,1.412,2.57,3.195)+around(load,.712,1.433,2.546,2.975)
    pose.reach=(.643+.137*sweep+1.64*Math.max(0,actor.frame.elements[13]-pan.elements[13]))*lower+.308*opening+.167*tip
    pose.neckPitch=.346*lower+.218*tip+.228*opening
    pose.trunkYaw=-.217*lower+.112*tip-.025*opening
    pose.crouch=.14*lower
    pose.look=-.157*lower+.164*tip
    // Face the rack while both gloves are on the extension. Move back
    // over the right boot once the coupling has taken the weight.
    pose.shift=.048*opening-.109*tip+.062*around(load,.309,.724,1.383,1.877)
    const rollIn=around(local,16.112,16.654,17.058,17.312)
    pose.shift-=.133*braceWeight
    pose.reach-=.118*braceWeight
    pose.trunkYaw-=.128*rollIn
    pose.shift-=.043*rollIn
    pose.reach+=.079*rollIn
    // Move the shoulder over the supporting hand during the pour.
    const pourLean=around(local,17.14,17.447,18.239,18.708)
    pose.trunkYaw+=.078*pourLean
    pose.shift-=.052*pourLean
    pose.reach+=.009*pourLean
    // Pivot toward the next cut as the pan returns upright. The
    // empty hand passes the front of the suit before the step.
    const leave=around(local,18.84,19.16,19.496,19.618)
    pose.trunkYaw-=.079*leave
    pose.shift-=.024*leave
    pose.reach+=.038*leave
    const brace=around(local,11.351,13.272,15.875,17.093)
    pose.trunkYaw+=turn.yaw*brace
    pose.shift+=turn.shoulder*brace
    pose.reach+=turn.reach*brace
    pose.axisWeight=19+255*opening+133*tip+133*brace
  }
  if(handling&&onScoop(s.astronaut)){
    const {frame,bend,raise}=offer(s)
    pan=aboutPalm(pan,frame,bend,.035)
    const p=actor.pose
    p.reach=(p.reach??0)+bend*mix(.344,.127,raise)
    p.crouch=(p.crouch??0)+.065*bend*(1-raise)
    p.neckPitch=.34*bend
    p.trunkYaw=(p.trunkYaw??0)+.07*bend
  }
  const couple=around(at,.913,2.039,returnAt+unlocked,returnAt+2.608)
  const tool=between(extension,dock(pan),couple,.094)
  // At the end he turns the handle out of the socket once the scoop lies on the rack, not on the way there.
  tool.multiply(Y(.827*around(at,1.033,1.463,1.826,2.331)+.827*around(load,racked,unlocked,2.1,2.5)))
  if(handling){
    // The rack is beside the right boot. Keep the T in the near
    // glove from pickup until the shaft is back on that rack.
    const right=around(at,.059,.842,returnAt+2.76,returnAt+3.188)
    const release=around(at,1.357,2.246,2.472,3.079)+around(load,.814,1.394,1.466,2.012)
    const steady=around(local,16.894,17.591,18.341,18.928)
    if(right){
      actor.pose.signedRight=true
      actor.pose.shaftRight={a:pos(tool,-.0775,.567,0),b:pos(tool,.0775,.567,0),r:.0104,
        section:y=>Math.abs(y-.0775)<.015?.04:.0104}
      // The web of the glove must clear the striking face while the
      // bayonet turns. Constrain its bearing on the end of the T.
      const boss=actor.pose.rightPanels??=[]
      boss.push(rodPanel(child(tool,0,.579,0),.014,.03),
        rodPanel(child(tool,0,.604,0),.0166,.006),
        rodPanel(child(tool,0,.558,0),.017,.004))
    }
    const near=1-smooth(1.061,2.069,at)+smooth(.361,.97,load)
    const away=smooth(2.584,2.799,load)
    if(near&&right)actor.pose.handArc=at<1.33?{x:-.032,y:-.007,z:-.167}:{x:.046,y:.026,z:-.061}
    if((at>2.469&&at<3.079)||(load>.766&&load<2.015))actor.pose.handArc={x:.103,y:.103,z:.076}
    if(at>.059&&at<.882)actor.pose.gripRight=.11+.483*(1-smooth(.059,.359,at))+.89*smooth(.704,.849,at)
    if(load>2.47&&right)actor.pose.gripRight=1-.878*smooth(2.601,2.747,load)+.471*smooth(2.893,3.16,load)
    // Seat the hand against the outside end of the T as the shaft leaves the rack.
    const settle=smooth(.788,1.269,at)
    const slip=-.073-.0044*settle-.024*away-.011*around(local,15.913,16.504,17.128,17.75)
    const gripX=slip-.006*around(local,17.21,17.75,18.577,19.2)
    grasp(actor,true,tool,[gripX,.567+.064*away,-.16*away],side().negate(),right,.0104)
    if(steady&&local<17.591){
      const clear=1-smooth(17.113,17.364,local)
      const join=smooth(16.894,17.013,local)
      actor.pose.handArc={x:mix(.012,.113,join)*clear,y:mix(.123,.221,join)*clear,z:mix(-.018,-.097,join)*clear}
    }
    if(steady)grasp(actor,false,tool,[0,.126,0],up().negate(),steady,.01143)
    // Only one pressure glove fits on the crossbar. The left glove
    // supports the shaft 213 mm below the T during coupling, then
    // 441 mm below it during each pour.
    else {
      const back=smooth(1.443,1.721,load)
      if(release&&at<2.3)actor.pose.gripLeft=.104+.489*(1-smooth(1.357,1.655,at))+.896*smooth(2.088,2.242,at)
      if(back&&release)actor.pose.gripLeft=.114+.886*(1-smooth(1.369,1.527,load))+.479*smooth(1.736,2,load)
      grasp(actor,false,tool,[.087*back,.354,-.097*back],up(),release,.01143)
    }
    // The free glove rises outside the parked tether before moving in
    // below the T. Begin bending the elbow on the walk back to the table.
    if(local>13.644&&local<17.591){
      if(!steady)actor.pose.handArc={x:.012,y:.123,z:-.018}
      const brace=.827*around(local,13.644,14.524,17.084,17.591)
      const held=actor.pose.reachLeft??0
      const gate=pos(actor.frame,.423,1.02,.171)
      actor.pose.left=actor.pose.left?gate.lerp(actor.pose.left,held):gate
      actor.pose.reachLeft=brace+(1-brace)*held
      // Bring the palm round to the shaft before transferring weight.
      const ready=V(-.303,.571,.762).transformDirection(actor.frame)
      const axis=actor.pose.leftAxis??V(.953,-.116,.239).transformDirection(table)
      actor.pose.leftAxis=ready.lerp(axis,smooth(16.477,17.451,local)).normalize()
      actor.pose.gripLeft=.192+.401*(1-smooth(13.644,14.36,local))+.808*smooth(17.348,17.591,local)
    }
    if(right||steady||release){
      const guards=actor.pose.guards??=[]
      const shaft={a:pos(tool,0,.018,0),b:pos(tool,0,.582,0),r:.01143}
      guards.push(shaft)
      if(local>14.6&&local<cycle){
        guards.push({a:pos(pan,0,.025,-.023),b:pos(pan,0,.127,-.023),r:.069,solid:true})
        ;(actor.pose.panels??=[]).push(rodPanel(child(tool,0,.025,0),.02,.025))
      }
      if(steady||release)actor.pose.shaftLeft=shaft
    }
  }
  return {id,local,site,pan,tool,sweep,tip,lower,receiving}
}

// The pilot reported the table out and a weigh bag deployed at
// 110:01:26. Reconstruct the lift from a saddle above the right case.
// Clamping the top hoop frees the bottom one to travel under gravity.
const hookAt=(rim:Matrix4,q:number,swivel=0)=>child(rim,0,0,-.075,-.5*Math.PI*(1-q)).multiply(Z(swivel))
const holdHook=(actor:Actor,hook:Matrix4,grip:number)=>{
  grasp(actor,true,hook,[0,0,-.091],side().negate(),grip,.0078)
  actor.pose.shaftRight={a:pos(hook,-.066,0,-.091),b:pos(hook,.066,0,-.091),r:.0078}
}
function hang(table:Matrix4,home:Matrix4,t:number,actor?:Actor){
  const raise=smooth(7.349,7.664,t)
  const off=smooth(7.646,8.409,t)
  const cross=smooth(9.476,10.78,t)
  const lower=smooth(10.691,11.479,t)
  const drop=clamp(t-11.479,0,Math.sqrt(2*(depth-.107)/MOON_G))
  const fold=clamp(1-.5*MOON_G*drop*drop/(depth-.107))
  // The two saddle fingers end in vertical stops. Raise the folded
  // load clear of them before translating it. The wire rests at an
  // angle between the stowed bag and the lowered blanket.
  const from=child(table,.214,.4648+.042*raise,-.131,0,.217)
  const held=between(from,child(table,.176,.465,-.33,0,.209,-.043),off,.022)
  const clear=between(held,child(home,0,.263,-.02),cross,.078)
  const rim=between(clear,home,lower)
  const hook=hookAt(rim,.433+.567*smooth(6.839,7.326,t)+.13*smooth(11.82,12.398,t))
  if(actor){
    const grip=around(t,6.036,6.796,11.489,12.23)
    const pose=actor.pose
    pose.handArc={x:.04-.118*cross,y:.15,z:-.112-.058*cross}
    pose.shift=(-.038-.146*cross)*grip
    pose.reach=(.228-.167*off+.25*cross+.357*lower)*grip
    pose.trunkYaw=(-.09-.435*cross)*grip
    pose.neckPitch=.238*grip
    pose.axisWeight=310
    pose.signedRight=true
    pose.gripRight=.19+.81*around(t,6.468,6.811,11.523,11.716)
    holdHook(actor,hook,grip)
    const shove=around(t,mesaRack.leaves-1.3,mesaRack.leaves-.7,mesaRack.leaves,mesaRack.leaves+.55)
    if(shove>0){
      // His left glove on the end of the nearer finger, pushing until he lets it go.
      const rack=child(table,0,0,mesaRack.at(Math.min(t,mesaRack.leaves)))
      grasp(actor,false,rack,[.3,.353,-.236],V(0,1,0),shove,.006)
      pose.gripLeft=.1+.5*smooth(.8,1,shove)
    }
  }
  return {rim,fold,hook}
}

function pack(f:Frame,at:number,box:Matrix4,home:Matrix4,actor?:Actor){
  const u=at-returnAt-packDelay,tabTime=at-returnAt-openDelay
  // The swivel allows a gloved hand to pick the tether up from the
  // front of the bag. The other hand slides to the base hoop before
  // the load is horizontal. Lay the two hoops down between the seals.
  const top=child(home,-.134,.398,.043)
  const cradle=child(box,-.208,.093,0).multiply(M().makeBasis(V(0,0,1),V(-1,0,0),V(0,-1,0)))
  const raised=child(cradle,0,0,-.326)
  const off=smooth(5.163,6.134,u),rotate=smooth(6.068,7.286,u)
  const fall=.103,start=8.156
  const release=clamp(u-start,0,Math.sqrt(2*fall/MOON_G))
  const down=smooth(7.286,start,u)*(1-fall/.326)
  const rim=between(between(home,top,off),raised,rotate,.088)
  const guide=between(rim,cradle,down)
  const bag=guide.clone()
  bag.elements[13]-=.5*MOON_G*release**2
  // Leave the tether accessible above its pivot stop at the bench.
  // Raise it as the weight comes onto the right hand. The joint folds
  // back against the empty side of the bag once it is in the box.
  const unfold=1.13-.13*smooth(4.943,5.16,u)+.59*around(u,4.85,5.48,6.123,6.636)-smooth(8.598,9.056,u)
  const swivel=mix(-.12,-1.061,rotate)*around(u,4.791,5.161,8.157,8.516)
  const hook=hookAt(bag,unfold,swivel)
  const grip=around(u,4.458,4.952,start,9.014)
  const latch=around(at,sealBulk-.829,sealBulk-.292,sealBulk+2.574,sealBulk+3.034)
  const lidAngle=1.633*around(at,returnAt+openDelay+3.686,returnAt+openDelay+4.377,sealBulk,sealBulk+1.625)
  const lid=child(box,0,.169,.139,lidAngle).multiply(M(0,-.169,-.139))
  const loose=smooth(2.885,3.165,tabTime)
  const lift=smooth(3.225,3.519,tabTime)
  const opening=around(tabTime,2.147,2.627,4.432,5.012)
  if(actor&&opening){
    const hand=actor.pose
    hand.shift=.044*opening
    hand.reach=(.593+.124*lift-.319*smooth(3.716,4.196,tabTime))*opening
    hand.neckPitch=.183*opening
    hand.handArc=tabTime>4.382?{x:.066,y:.061,z:-.083}:{x:.173,y:.159,z:-.093}
    if(tabTime>4.382)hand.axisWeight=7.3*opening**3
  }
  if(actor&&grip>0){
    const pose=actor.pose
    pose.reach=(.372-.332*off+.311*rotate+.277*down)*grip
    const reaching=around(u,4.321,4.598,4.867,5.492)
    pose.handArc={x:.045-.124*down-.052*reaching,y:.171+.133*down,z:-.035}
    if(u<4.952){
      pose.handArc={x:.019,y:.204,z:-.037}
    }
    pose.neckPitch=.337*grip
    pose.shift=(.18-.059*rotate)*grip
    pose.trunkYaw=(.192-.071*reaching)*(1-rotate)*grip
    const heave=around(u,5.55,6.143,6.709,7.417)
    pose.reach-=.075*heave
    pose.shift+=.056*heave
    pose.trunkYaw-=.14*heave
    pose.axisWeight=76
    pose.signedRight=pose.signedLeft=true
    const slack=.148+.445*(1-smooth(0,.61,grip))
    pose.gripRight=mix(slack,1,around(u,4.842,5.16,start-.105,start+.066))
    // The hook turns back on its hinge once the weight is off.
    // Let it go. Following the unloaded swivel with curled fingers
    // would force a twist through the right shoulder's end stop.
    holdHook(actor,hookAt(guide,unfold,u>start?-1.061:swivel),grip)
    if(u>start){
      pose.handArc={x:.01,y:.158,z:-.071}
      pose.axisWeight=76*grip**6
    }
    // With the upper hand bearing the load the open fingers pass
    // outside the Teflon film and grip the bottom hoop from below.
    const take=smooth(5.916,7.078,u)
    const open=Math.sin(Math.PI*take)
    // A gloved finger cannot get into the 9 mm spacing between the
    // rim and the top handle. Close around both. Their centre lines
    // are 8.944 mm apart, with 6 and 3.8 mm covering radii.
    const hand=V(.11249,.00498,0).lerp(V(-.057,-depth,-.075),take)
    const clear=around(u,5.779,6.127,6.514,6.997)
    hand.x+=.104*open+.102*clear
    hand.y+=.113*clear
    hand.z-=.072*open+.014*clear
    const axis=V(0,0,-1).lerp(V(-1,0,0),take).normalize()
    pose.gripLeft=mix(slack,1,around(u,4.723,4.985,start-.104,start+.055)*(1-.876*Math.max(open,clear)))
    grasp(actor,false,guide,hand.toArray(),axis,grip,mix(.00938,.0038,take))
    pose.shaftLeft=take<.5?{a:pos(bag,.11249,.00498,-.047),b:pos(bag,.11249,.00498,.047),r:.00938}:
      {a:pos(bag,-.11,-depth,-.075),b:pos(bag,.11,-depth,-.075),r:.0038}
  }
  const taking=smooth(sealBulk+1.547,sealBulk+1.948,at)
  lockBox(f,actor,box,lid,latch+opening,opening?1-lift:taking,1-loose+smooth(sealBulk+2.173,sealBulk+2.539,at),
    around(tabTime,2.669,2.868,3.275,3.576)+around(at,sealBulk+1.968,sealBulk+2.16,sealBulk+2.578,sealBulk+3.015),
    around(tabTime,3.529,3.677,4.389,4.753)+around(at,sealBulk-.264,sealBulk-.039,sealBulk+1.554,sealBulk+2.042),
    opening?smooth(4.341,4.44,tabTime):smooth(sealBulk+2.501,sealBulk+2.59,at))
  if(actor&&(latch||opening)){
    actor.pose.signedRight=actor.pose.signedLeft=true
    actor.pose.leftAxis?.negate()
    actor.pose.rightAxis?.negate()
    if(latch){
      const held=smooth(sealBulk+.166,sealBulk+1.208,at)
      actor.pose.reach=(.829-.364*held+.075*taking)*latch
      actor.pose.handArc={x:.048,y:.081,z:-.123}
      if(at>sealBulk+2.574)actor.pose.handArc={x:.064,y:.102,z:-.067}
      actor.pose.neckPitch=.256*latch
    }
  }
  return {rim:bag,lid,packed:rotate,hook}
}

export function bulkCollection(s:State,f:Frame,table:Matrix4,extension:Matrix4,box:Matrix4,actor?:Actor,bag?:SampleBag,pilot?:Actor){
  if(s.astronaut.legacyTransfer)return
  const at=phase(s,job.bulk),n=bulkStroke(at)
  const active=s.astronaut.work===job.bulk&&!s.astronaut.staging
  const q=sampling(s,at,table,extension,active?actor:undefined)
  const stage=bagTime(s.astronaut,phase(s,job.station))
  const hanging=takingWind(s.astronaut)?pilot:actor
  const deploy=stage<12.411?hang(table,q.receiving,stage,stage>6.033?hanging:undefined):null
  const packing=pack(f,at,box,deploy?.rim??q.receiving,active?actor:undefined)
  const {pan,tool,receiving}=q
  // The weigh-bag hook remains on its stop between lifts. Keep the
  // returning support glove and wrist clear of the grip and wire sides.
  if(active&&actor&&at<returnAt+2.9&&(q.local<2.32||q.local>13.216)){
    const {hook}=packing,pose=actor.pose
    const guards=pose.guards??=[],panels=pose.panels??=[]
    guards.push({a:pos(hook,-.066,0,-.091),b:pos(hook,.066,0,-.091),r:.0078,solid:true})
    panels.push(panel(child(hook,0,0,-.091),.066,.008,.008))
    guards.push({a:pos(hook,-.059,0,-.016),b:pos(hook,.059,0,-.016),r:.004,solid:true})
    panels.push(panel(child(hook,0,0,-.016),.059,.004,.004))
    for(const x of [-.114,.114]){
      guards.push({a:pos(receiving,x,0,-.075),b:pos(receiving,x,0,.075),r:.009,solid:true})
      panels.push(panel(child(receiving,x,.004,0),.006,.009,.075))
    }
    for(const x of [-.068,.068]){
      guards.push({a:pos(hook,x,0,-.017),b:pos(hook,x,0,-.091),r:.003,solid:true})
      panels.push(panel(child(hook,x,0,-.054),.003,.003,.037))
    }
  }
  const {rim,lid,packed}=packing
  const trips=!!s.astronaut.trueClock,before=trips?firstOfTrip(n):n
  const kg=trips?weighedTrips(at):weighed(at),load=loads[n]
  const impact=q.local-load.hit
  const height=mix(before?loads[before-1].height:0,load.height,trips&&n!==lastOfTrip(n)?0:smooth(0,.44,impact))
  const compression=bagStretch(at)
  bag?.advance(rim,s.age,kg>0,deploy?.fold??0,impact,{height,packed,compression})
  const foot=bag?.base??V(0,-depth-compression+(depth-.107)*(deploy?.fold??0),0)
  const base=rim.clone().multiply(poseAt(foot))
  for(const site of scoops){
    const i=site.n,cut=sweepProgress(at,i)
    if(cut>0&&f.tracks)(f.tracks.cuts??=[]).push({x:s.descent.x+site.x,z:s.descent.z+site.z,yaw:site.heading,progress:-cut,
      meanDepth:meanDepth(i),time:s.astronaut.soil?.scars?.blade?.[i]})
  }
  const selected=bulkSoil(f,s.descent,at,n,pan,rim,base,height,trips)
  if(active&&at>0&&at<bulkSeconds)f.draw('extension',tool)
  f.draw('bulkPan',pan)
  f.draw('bulkClamp',receiving)
  f.draw('bulkRim',rim)
  f.draw('bulkHook',deploy?.hook??packing.hook)
  f.draw('bulkBase',base)
  f.draw('rockBox',box)
  f.draw('rockLid',lid)
  drawBails(f,lid,bailLift(phase(s,job.seal)-12.88,phase(s,job.board)-pilotInside))
  return {...q,rim,base,lid,box,rock:selected,height}
}

