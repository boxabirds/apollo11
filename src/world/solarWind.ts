import type {Matrix4} from 'three'
import {MOON_G} from '../flight/dynamics.ts'
import {collectorPlanted,collectorReleased} from '../flight/mesa.ts'
import {job,windSite} from '../flight/fieldwork.ts'
import {collectFoilTime,secondStaff,liftStaff,plantStaff,setupCrew} from '../flight/operations.ts'
import {mix,smooth} from '../flight/math.ts'
import type {State} from '../flight/state.ts'
import {V,M,X,Y,Z,child,type Frame} from '../gpu/geometry.ts'
import {rodPanel} from './gloveContact.ts'
import {toolGrip} from './toolGrip.ts'
import {collectorHeight} from '../cloth/collector.ts'
import {between,grasp,origin,phase,place,poseAt,pos,shoved,station,type Actor} from './fieldKit.ts'

const hold=(t:number,a:number,b:number,c:number,d:number)=>smooth(a,b,t)*(1-smooth(c,d,t))
// EASEP Flight Crew Handbook, Table 4.2-1. Peel two straps, take
// the complete package, extend the staff, pull the shade cylinder out,
// align the red indices, draw the foil onto the hook, then press it in.
const half=Math.PI/2
const point=.119,replant=.096,end=.4,travel=.305
// NASA RP-1317 SWC inventory. The empty staff stays on the Moon.
const collectorMass=.43,foilMass=.13
const reelLoad={mass:foilMass,offset:0,length:.379}
const direction=()=>V(0,1,0)
const spindle=()=>V(0,0,1)
const peelAt=[12.984,14.577]
const firstStroke=20.263,cycle=1.112
const red=26.986,hook=29.336,planted=collectorPlanted
const slot=-.434
const boreZ=-.154
const pivotX=-.043

// Each distal section stays nested until the previous witness band
// clears. The free glove returns while the other one bears the load.
export function collectorLocks(t:number){
  let extension=0,slide=0,free=0
  const strokes:number[]=[]
  for(let j=0;j<4;j++){
    const arc=t-firstStroke-j*cycle
    const stroke=smooth(0,.683,arc)
    const change=smooth(.714,1.058,arc)
    strokes.push(stroke)
    extension+=stroke
    slide+=change
    free+=Math.sin(change*Math.PI)
  }
  return {extension,slide,free,strokes}
}
// Once the collector is off it he pushes the empty saddle into the MESA with his right glove, clear of the
// case, and the tapes return against it.
const holder=shoved(17.08,.09,.352)
const saddle=(bench:Matrix4,t:number)=>child(bench,0,0,holder.at(t))
export function collectorLatch(bench:Matrix4,t:number,n:number){
  const u=t-peelAt[n]
  // Free the tab, then let the strip recover against the outer stop.
  const angle=(.532*smooth(0,.504,u)+1.436*smooth(.507,1.169,u))*(1-smooth(18.875,19.66,t))
  return child(saddle(bench,t),-.556,n?.59:.439,-.175,0,angle)
}
// Radius swept by a digit along the four telescoping barrels. A
// sliding pad rides over the raised collars before leaving each stop.
export function staffRadius(strokes:number[]){
  let tip=.364
  const ends=strokes.map(q=>tip+=.009+travel*q)
  return (y:number)=>{
    let radius=.02055+.00039*(1-smooth(.006,.022,Math.min(Math.abs(.048-y),Math.abs(.119-y),Math.abs(.355-y))))
    for(let j=0;j<4;j++){
      const scale=1-.04*j
      const ring=1-smooth(.018,.037,Math.abs(ends[j]-.00375-y))
      radius=mix(radius,scale*(.01994+.001*ring),smooth(j?ends[j-1]:.364,j?ends[j-1]+.009:.373,y))
    }
    return Math.max(radius,.01899*smooth(ends[3]-.022,ends[3]-.01,y))
  }
}
const bind=(actor:Actor|undefined,m:Matrix4,length:number,span:number,strokes:number[])=>{
  if(!actor)return
  const guards=actor.pose.guards??=[]
  actor.pose.shaft={a:pos(m,0,0,0),b:pos(m,0,length,0),r:.0208,section:staffRadius(strokes)}
  guards.push(actor.pose.shaft)
  guards.push({a:pos(m,0,length,-span),b:pos(m,0,length,span),r:.016})
}
function retainer(f:Frame,s:State,t:number,actor?:Actor){
  const bench=station(s)
  f.draw('swcRack',saddle(bench,t))
  for(let n=0;n<2;n++){
    const strip=collectorLatch(bench,t,n)
    f.draw('swcStrap',strip)
    const u=t-peelAt[n],grip=hold(u,-.57,-.008,.477,n?1.064:.767)
    if(actor&&grip){
      actor.pose.reach=(n?.097:.28)*grip
      actor.pose.neckPitch=.121*grip
      actor.pose.axisWeightLeft=7.3+128*grip
      // Open the second strap away from the face before lowering the
      // wrist. Pulling straight down traps the elbow at full flexion.
      if(n&&u>.477)actor.pose.handArc={x:-.05,y:.085,z:.069}
      grasp(actor,false,strip,[.226,0,-.031],V(1,0,0),grip,.006)
    }
  }
  return child(bench,slot,.350,boreZ,0,half)
}

// Build the whole unit around the retaining fingers. The foot first
// lifts out of a 41 mm saddle, slides over the rim, then turns out to
// lie across the body, with the uppermost grip fixed in the left hand.
function placeStaff(s:State,home:Matrix4,mounted:Matrix4,t:number,actor?:Actor){
  const route=setupCrew(true,t)
  const frame=actor?.frame??poseAt(place(s.descent,route)).multiply(Y(route.heading))
  const {extension,slide,free,strokes}=collectorLocks(t)
  const up=smooth(16.493,16.939,t)
  const clear=smooth(16.957,17.628,t)
  const swing=smooth(17.644,18.835,t)
  const lock=smooth(24.766,25.412,t)
  const spin=smooth(25.927,26.635,t)
  const ready=smooth(26.49,27.561,t)
  const pull=smooth(27.471,hook,t)
  const high=smooth(27.731,29.183,t)
  const down=smooth(hook+.266,planted,t)
  const mountGrip=child(home,.161*clear,.088*up,0)
  const checking=hold(t,17.93,18.995,24.354,25.423)
  const anchor=child(frame,.126+.114*(extension-slide)-.043*lock+.009*spin+.04*checking,
    1.215+.111*lock-.09*checking,.514+.155*checking)
    .multiply(Z(-half+.19*hold(t,18.032,18.804,19.263,20.226))).multiply(Y(half))
  const axis=end+travel*extension
  const load={mass:collectorMass,offset:0,length:axis}
  const grip=actor?toolGrip(actor,anchor,0,load,hold(t,18.921,20.113,24.731,25.873)):anchor
  const fixed=grip.multiply(M(0,-axis,0))
  const tilt=high*(1-smooth(hook+.255,30.138,t))
  const atEye=child(mounted,-.004,.199+.291*high+.746,.072,.203*tilt,.331*tilt,.347*tilt).multiply(M(0,-.746,0))
  const vertical=between(atEye,mounted,down)
  const open=between(child(fixed,0,axis,0),child(vertical,0,axis,0),ready).multiply(M(0,-axis,0))
  const pole=between(mountGrip,open,swing,.068)
  // Pass over the first case’s forward lid loop before levelling.
  pole.elements[13]+=.016*hold(t,18.041,18.542,18.891,19.41)
  if(actor){
    const {pose}=actor
    // He will turn the upright package across his body to extend it.
    // Consider the horizontal grip before closing on the stowed one.
    if(swing<1)pose.finishLeft=direction().transformDirection(fixed)
    pose.axisWeight=mix(7.3,17,checking)+31*smooth(25.48,26.01,t)
    if(t<18.857)pose.handArc={x:.044,z:.023+.102*smooth(16.95,17.32,t),y:.166-.107*smooth(16.95,17.32,t)}
    const pick=hold(t,15.737,16.391,16.895,17.778)
    const work=hold(t,18.31,20.289,26.672,27.315)
    const bend=hold(t,28.243,29.26,29.558,30.131)
    const tie=hold(t,27.91,28.85,29.53,30.204)
    pose.neckPitch=.147*pick+.148*work-.114*ready+.324*pull
    // Turn the chest toward the free edge as it passes the camera.
    const pass=hold(t,28.11,28.522,29.392,29.904)
    pose.shift=.133*tie+.104*pass
    // Shift toward the staff before pulling down on the rail. Keep
    // the inside of the upper arm off the OPS actuator conduit.
    const draw=hold(t,27.27,27.59,27.901,28.33)
    pose.shift+=.06*draw
    pose.trunkYaw=-.097*tie+.217*pass
    pose.reach=.082*pick+.039*work+.313*bend+.092*tie+.008*pass+.38*down*(1-smooth(30.419,30.752,t))
    pose.reach-=.035*draw
    pose.crouch=.138*bend
    const head=end+travel*extension
    // Ease the grip over each collar while the other glove bears
    // the load. Keep the hand concentric with the sliding tube.
    const slideY=.073+travel*slide
    const lower=smooth(17.52,18.351,t)
    const shove=hold(t,16.45,holder.leaves-.42,holder.leaves,17.93)
    if(shove>0&&!lower){
      grasp(actor,true,saddle(station(s),Math.min(t,holder.leaves)),[-.556,.59,-.183],direction(),shove,.006)
      pose.gripRight=.1+.5*smooth(.8,1,shove)
    }
    if(t<26.742){
      grasp(actor,true,pole,[0,slideY,0],direction(),lower,.021)
      if(lower)pose.gripRight=.076+(.924-.056*free)*smooth(18.212,18.439,t)
    }
    bind(actor,pole,head,.161*spin,strokes)
  }
  return pole
}
export function solarWind(f:Frame,s:State,box:Matrix4,pilot?:Actor){
  const t=phase(s,job.station),a=s.astronaut,r=a.foilTime
  const home=retainer(f,s,t,pilot)
  const mounted=poseAt(place(s.descent,windSite)).multiply(M(0,-point,0))
  const final=poseAt(place(s.descent,secondStaff)).multiply(M(0,-replant,0))
  const {extension,strokes}=collectorLocks(t)
  const deploy=extension/4
  const recover=smooth(8.193,10.38,r)
  const sheet=smooth(27.471,hook,t)*(1-recover)
  let pole=t<15.681?home:t>30.757?mounted:placeStaff(s,home,mounted,t,pilot)

  // Later the pilot frees the pole, lifts it a little out of the soil and
  // rolls up the foil. The staff keeps its length: it takes two hands to
  // push the tubes together, and one has the foil. The shaft remains on the Moon. The reel goes in the SRC.
  const withdraw=hold(r,liftStaff,8.08,13.019,plantStaff)
  if(pilot&&r>6.12&&r<14.968){
    const {pose,frame}=pilot
    const shifted=between(mounted,final,smooth(11.638,13.162,r))
    const outside=1-smooth(7.14,8.023,r)+smooth(13.183,14.191,r)
    const height=.909+.395*outside
    // Use the left hand as the fulcrum once the point leaves the
    // ground. Swing the reinforced skirt over to the free glove while
    // the upper end clears the helmet, then straighten the mast.
    const tilt=hold(r,7.26,8.099,9.26,10.511)
    const forward=.423+.082*tilt+.056*hold(r,9.13,9.926,10.7,11.619)
    const lower=child(frame,.068,1.02+.09*hold(r,7.25,7.993,8.936,10.163),forward,-.14*tilt,0,-.362*tilt)
      .multiply(Y(half)).multiply(M(0,-height,0))
    pole=between(shifted,lower,withdraw,.052)
    pose.reach=.074*hold(r,6.127,7.562,13.97,14.901)+.063*hold(r,6.53,7.13,7.18,8.418)
    pose.crouch=.161*hold(r,7.139,8.067,8.413,9.287)
    pose.neckPitch=.187*withdraw-.176*recover
    pose.shift=.068*tilt
    pose.trunkYaw=.055*tilt
    pose.axisWeightLeft=32+60*hold(r,7.642,8.135,9.2,9.884)
    pose.signedLeft=true
    pose.palmLeft=V(-.46,0,1).normalize().transformDirection(frame)
    const holdPole=smooth(6.13,7.13,r)
    if(r<14.191)grasp(pilot,false,pole,[0,height,0],direction(),holdPole,.02)
    const length=end+4*travel*deploy
    pose.shaftLeft={a:origin(pole),b:pos(pole,0,length,0),r:.021,section:staffRadius([deploy,deploy,deploy,deploy])}
    ;(pose.guards??=[]).push(pose.shaftLeft)
    if(r>=14.191)pose.handArc={x:.12,y:.124,z:-.04}
    if(r<7.239)pose.handArc={x:.126,y:.097,z:.024}
  }else if(r>=14.968)pole=final
  f.draw('windPole',pole)
  let length=.364
  for(let j=0;j<4;j++){
    const radial=1-.04*j
    length+=.009+travel*(r>0?deploy:strokes[j])
    f.draw('windSection',child(pole,0,length,0).scale(V(radial,1,radial)))
  }
  const head=child(pole,0,length,0)
  f.draw('windHead',head)
  // The shade moves axially out of the innermost bore. Only once
  // the axle clears the mouth is the red-side hinge free to swivel.
  const extend=smooth(25.095,25.793,t)
  const away=smooth(25.802,26.072,t)
  const hinge=smooth(26.08,26.622,t)
  const latch=smooth(26.611,red,t)
  const height=mix(-.171,.193,extend)-.182*latch
  const pivot=child(head,pivotX*away,height,0).multiply(X(-half*(1-hinge)))
  // The spring can take up the free length only after the bottom
  // attachment clears the staff. Keep that rail in the palm, with
  // the foil pivoting about its spindle through the lift.
  const toe=hold(r,8.189,8.913,9.66,10.327)
  const radial=Math.asin(Math.min(.832,.117*toe/Math.max(.0001,sheet*collectorHeight)))
  let reel=pivot.clone().multiply(Z(-radial))
  f.draw('swcPivot',child(head,-.021,.011,0))
  const rail=child(reel,-.014,-sheet*collectorHeight,0)
  if(pilot&&t>15.721&&t<30.851){
    const take=smooth(24.691,25.08,t)
    const steady=smooth(27.113,27.883,t)
    const release=hold(t,15.722,16.409,planted,collectorReleased)
    const shaft=child(head,0,-.018,0)
    const turn=smooth(25.592,26.261,t)
    const cap=Math.sin(Math.PI*turn)
    const edge=child(reel,0,0,.158+.049*cap,half-Math.PI*turn)
    const stay=child(pole,0,1.231+.254*(1-hold(t,28.076,28.992,29.508,30.105)),0,0,0,Math.PI)
    const left=between(between(shaft,edge,take),stay,steady)
    const arch=Math.sin(Math.PI*steady)
    left.elements[12]+=.143*arch
    left.elements[14]+=.074*arch
    if(t>27.247)pilot.pose.palmLeft=V(-1,0,-.025)
    if(t>30.204)pilot.pose.handArc={z:.001,x:.012}
    // Keep the inboard index on the pivot as it swings. The staff
    // itself allows either direction before it comes out of the rack.
    if(steady>0)pilot.pose.signedLeft=true
    grasp(pilot,false,left,[0,0,0],direction(),release,.021)
    const graspLoad=hold(t,16.305,16.489,30.357,30.565)*(1-hold(t,27.033,27.352,27.781,27.996))
    pilot.pose.gripLeft=.058+.942*graspLoad-.079*Math.sin(Math.PI*take)-.661*cap
    if(t>=26.742){
      const across=smooth(26.742,27.455,t)
      const shift=Math.sin(Math.PI*across)
      const next=child(rail,0,-.002,-.088,-half)
      const right=between(child(pole,0,1.293,0),next,across)
      right.elements[12]+=.067*shift+.122*smooth(29.338,29.69,t)
      right.elements[14]-=.095*shift+.096*smooth(29.34,29.697,t)
      // Transfer from the staff onto the wire below the reinforced
      // aperture. Align the glove before pulling the 15 µm sheet.
      if(across>.65){
        pilot.pose.shaftRight={a:pos(rail,0,0,-.15),b:pos(rail,0,0,-.022),r:.00145}
        pilot.pose.axisWeightRight=(pilot.pose.axisWeight??38)+283*hold(t,27.009,27.411,29.405,29.834)
      }
      grasp(pilot,true,right,[0,0,0],direction(),1-smooth(29.619,30.157,t),mix(.021,.00145,across))
      pilot.pose.gripRight=(1-.772*shift)*(1-.91*smooth(29.374,29.65,t))
      if(t>29.35&&t<30.151)pilot.pose.handArc={x:.094,y:.055,z:-.014}
    }
  }

  // The reel slides lengthwise into a Teflon bag before it goes into
  // the sample return container. Keep the empty sleeve flat in two
  // light clips on the pilot’s side of the bench.
  const packed=child(box,0,.098,.079,0,Math.PI/2)
  const sleeveFor=(reel:Matrix4)=>child(reel,-.005,0,-.191,Math.PI/2)
  const folded=child(station(s),-.651,.39,-.071)
  let sleeve=folded
  if(pilot&&r>6.85&&r<collectFoilTime){
    const {pose,frame}=pilot
    const wrap=hold(r,7.36,7.984,8.051,9.52)
    pose.reach=(pose.reach??0)+.118*wrap
    const lean=hold(r,21.652,22.852,23.052,23.783)
    const transit=hold(r,15.735,16.957,20.493,21.707)
    // Bring the reel across the body with two hands on its axis.
    // Hold it forward of the chest-mounted controller until the
    // pilot is back at the open case, reaching for the sleeve.
    const offset=hold(r,20.37,21.924,22.722,23.724)
    const anchor=child(frame,.382+.037*transit-.08*offset,1.097+.04*offset,
      .369+.126*lean+.096*transit+.085*offset,.18+.037*offset,1.24+.289*transit+.383*offset).multiply(M(0,0,.091))
    const load=hold(r,11.36,12.74,21.478,22.428)
    const roll=toolGrip(pilot,anchor,1,reelLoad,load).multiply(M(0,0,-.091))
    const lower=toolGrip(pilot,child(frame,-.401,1.081,.55,.198,1.525),-1,reelLoad,.72*load)
    const clear=child(frame,-.153,1.331,.61,-.129,1.438)
    reel=between(reel,clear,smooth(10.824,11.552,r),.051)
    reel=between(reel,lower,smooth(11.552,12.718,r))
    const receive=toolGrip(pilot,child(frame,-.018,1.106,.629,0,half),0,reelLoad,.576*load)
    reel=between(reel,receive,smooth(15.116,16.227,r),.044)
    const pass=hold(r,15.046,15.665,16.707,17.481)
    reel.setPosition(origin(reel).addScaledVector(V(0,0,1).transformDirection(frame),.085*pass))
    const place=smooth(16.742,18.074,r)
    reel=between(reel,roll,place,.035)
    reel.setPosition(origin(reel).addScaledVector(V(0,0,1).transformDirection(frame),.061*4*place*(1-place)))
    const stage=child(box,0,.363,0,0,Math.PI/2)
    const line=child(frame,.32+.136*lean,1.164-.038*lean,.403+.126*lean,0,Math.PI/2)
    const offer=child(line,0,0,-.389)
    const insert=smooth(23.813,24.442,r)
    reel=between(reel,line,smooth(22.031,23.813,r),.059)
    reel=between(reel,child(line,0,0,-.177),insert)
    // Leave the protected reel beside the tubes. Keep a separate
    // channel for the documented bag. Release clear of the upper seal.
    reel=between(reel,stage,smooth(24.477,25.394,r),.087)
    const letGo=25.827,fall=.208,duration=Math.sqrt(2*fall/MOON_G)
    const dt=Math.max(0,Math.min(duration,r-letGo))
    // Carry the sleeve on centre to clear the raised lid. Give it a
    // small forward velocity before the glove opens. The reel should
    // reach the channel beside the tubes with no horizontal snap.
    const v=.079/(duration+.5*(letGo-25.394))
    const guide=Math.max(0,Math.min(1,(r-25.394)/(letGo-25.394)))
    const z=.5*v*(letGo-25.394)*guide*guide
    const target=child(box,0,.098+fall,z,0,Math.PI/2)
    const hand=between(reel,target,smooth(25.394,letGo,r))
    reel=dt>0?child(box,0,.098+fall-.5*MOON_G*dt**2,z+v*dt,0,Math.PI/2):hand
    const bag=sleeveFor(between(offer,reel,insert))
    const free=child(folded,.071,.057,-.171)
    sleeve=between(between(folded,free,smooth(22.591,23.068,r)),bag,smooth(23.076,23.813,r),.061)
    const arc=hold(r,23.208,23.442,23.728,23.813)
    sleeve.setPosition(origin(sleeve).addScaledVector(V(0,0,-1).transformDirection(box),.021*arc))
    const lift=hold(r,21.545,22.44,22.766,23.521)
    pose.reach+=.232*lift+.725*hold(r,24.321,25.552,26.017,26.639)
    pose.shift=(pose.shift??0)+.137*lean+.146*hold(r,24.428,25.54,26.337,26.66)
    pose.trunkYaw=(pose.trunkYaw??0)+.13*lean+.318*hold(r,24.651,25.446,26.186,26.639)
    const away=smooth(letGo+.069,26.34,r)
    // Keep the departing left palm clear of the replanted staff.
    if(r>=14.191&&r<16.661){
      const staff=rodPanel(child(pole,0,length*.5,0),.0197,length*.5)
      ;(pose.panels??=[]).push(staff)
      if(r>14.968)(pose.guards??=[]).push({a:origin(pole),b:origin(head),r:.022,solid:true})
    }
    pose.sharedLoad=hold(r,7.342,8.183,14.191,14.944)+hold(r,15.602,16.279,16.372,17.137)+smooth(21.651,22.571,r)*(1-smooth(24.442,24.952,r))
    // The 120 mm opening is on the negative-Z side of the foil.
    // Let the fingers enter it before closing on the lower wire.
    // Open them as the spring takes up the last few centimetres and
    // arc the wrist round the free end onto the 27 mm spool.
    if(r<17.137){
      // Centre the open fingers in the aperture. Seat the last 8 mm
      // along the wire before the foil begins winding onto the spool.
      const insertSlot=.008*hold(r,7.67,7.974,8.085,8.17)
      const slot=.071+.0146*hold(r,7.325,7.911,8.615,9.06)-insertSlot
        +.006*smooth(9.23,9.547,r)+.006*hold(r,9.305,9.571,9.967,10.581)
      const close=smooth(9.816,10.726,r)
      const reach=4*close*(1-close)
      const right=between(rail,hand,close)
      right.multiply(M(.037*reach,-.054*reach,-.18*reach))
      const wire=hold(r,7.342,8.183,16.372,17.137)
      const radius=mix(.00145,.0136,close)
      pose.axisWeightRight=32+224*hold(r,7.924,8.169,16.412,16.879)
      if(r>=7.342&&r<8.183)pose.handArc={x:.055,y:.006,z:0}
      if(r>7.815&&r<8.176)pose.gripRight=.094+.906*smooth(8.013,8.176,r)
      if(r>9.741&&r<10.78)pose.gripRight=1-.911*hold(r,9.741,9.981,10.536,10.78)
      grasp(pilot,true,right,[0,0,-slot],spindle(),wire,radius)
      pose.shaftRight={a:pos(right,0,0,-.15),b:pos(right,0,0,-.022),r:radius}
      if(r>=16.279&&r<16.767)pose.gripRight=1-.906*smooth(16.279,16.519,r)
      if(r>=16.372)pose.handArc={x:.182,y:.021,z:.204}
    }
    if(r>=14.191&&r<16.291){
      const loosen=smooth(14.191,14.895,r)
      const take=smooth(15.506,16.291,r)
      const out=child(frame,.247,1.214,.585,0,0,.42)
      const neutral=between(child(pole,0,1.304,0),out,loosen)
      const grab=between(neutral,child(hand,0,0,.091,-half),take)
      pose.signedLeft=true
      pose.axisWeightLeft=32
      pose.gripLeft=1-.887*hold(r,14.191,14.386,16.156,16.291)
      const dir=V(0,1,0).transformDirection(out)
      dir.lerp(spindle().negate().transformDirection(hand),take)
      const q=direction().transformDirection(pole).lerp(dir,loosen).normalize()
      pose.left=origin(grab)
      pose.leftAxis=q
      pose.radiusLeft=mix(.02,.0136,take)
      pose.reachLeft=1
    }
    const left=child(hand,0,.114*smooth(letGo,26.117,r),0)
    if(r>15.971&&r<=24.471){
      pose.axisWeightLeft=7.3+224*hold(r,15.635,16.272,24.482,24.913)
      pose.shaftLeft={a:pos(hand,0,0,.002),b:pos(hand,0,0,.163),r:.0136}
    }
    if(r>=letGo)left.setPosition(origin(left).addScaledVector(V(0,0,1).transformDirection(box),-.218*away))
    if(r>24.47){
      pose.handArc={x:.151,y:.117,z:.043}
      pose.gripLeft=1-.84*smooth(letGo-.159,letGo+.154,r)
      pose.signedLeft=true
      pose.shaftLeft={a:pos(reel,0,0,-.19),b:pos(reel,0,0,.192),r:.037}
    }
    if(r>=16.291){
      pose.signedLeft=true
      grasp(pilot,false,left,[0,0,.091-.187*smooth(24.487,25.325,r)],spindle().negate(),1-smooth(26.143,26.631,r),mix(.0136,.037,insert))
    }
    const present=hold(r,23.33,24.013,24.487,24.896)
    pose.axisWeight=7.3+233*hold(r,21.76,22.37,24.482,24.913)
    pose.shift+=.073*present
    pose.trunkYaw+=.132*present
    if(r>21.62&&r<22.78)pose.handArc={x:-.265,y:.023,z:-.084}
    if(r>24.442&&r<24.952)pose.handArc={x:-.079,y:.084,z:-.091}
    if(r>21.639&&r<24.956)pose.shaftRight={a:origin(sleeve),b:pos(sleeve,0,.379,0),r:mix(.012,.037,insert)}
    grasp(pilot,true,sleeve,[0,.053,0],direction(),hold(r,21.651,22.571,24.442,24.952),mix(.012,.037,insert))
  }else if(r>=collectFoilTime){
    reel=packed
    sleeve=sleeveFor(reel)
  }
  const open=smooth(23.015,23.787,r)
  f.draw('foilSleeve',sleeve.clone().scale(V(1.17-.17*open,1,.171+.829*open)))
  const foot=child(reel,-.014,-collectorHeight*sheet,0)
  f.draw('windReel',reel)
  f.draw('windFoot',foot)
  const bow=.092*sheet*hold(r,6.309,7.201,8.114,8.992)
  return {pole,head,reel,foot,sheet,sleeve,bow,open:deploy}
}
