// Training loads for Luminary 099 and Comanche 055. See
// docs/audit/guidance-computer.md for the packet and coordinate frames.
import {Mission} from '../flight/mission.ts'
import {neutral} from '../flight/state.ts'
import {GET} from '../flight/transfer.ts'
import {siteAngle} from '../flight/lunar.ts'
import {lunarCoast} from '../flight/lunarGravity.ts'
import {coast,MOON,type Orbit} from '../flight/dynamics.ts'
import {columbiaAtDocking} from '../flight/rendezvous.ts'
import {displayReady,readDisplay,computer,startComputer,advanceComputer,processor,type Computer} from './computer.ts'
import type {Craft} from './programs.ts'
import {bank,put} from './erasable.ts'

// NASA LM-5 G prelaunch load, table LM5/4.5.1-1. Addresses 2402–2507.
// Braking, approach and ignition parameters in the order required by
// ERASABLE_ASSIGNMENTS. Preserve the original octal fractions.
const landing=`00000 01506 00000 00000 77774 72222
77772 72612 00000 00000 77777 76300
00004 37445 00000 00000 77667 50111
77777 74261 77113 60670 77472 72437
37777 37777 00567 25762
00000 01036 00000 00000 77777 77574
77777 70152 00000 00000 00000 00306
77775 74720 00000 00000 77773 75055
00000 00676 77747 56422 00022 35646
00000 00000 00567 04704
00416 16071 77731 44630 77125 62404
76607 61356 72634 51602 72775 57777 04114 04454`.split(/\s+/).map(k=>parseInt(k,8))
const site=[1588471.994,697547.4954,21616.9998]
const unit=(a:number[])=>a.map(x=>x/Math.hypot(...a))
const cross=(a:number[],b:number[])=>unit(a.map((_,i)=>a[(i+1)%3]*b[(i+2)%3]-b[(i+1)%3]*a[(i+2)%3]))

// The Moon rotates between landing and ascent. Get the local axes from
// Luminary's RP-TO-R acting on the LM-5 site vector and the lunar pole at
// each epoch. These are frame references, never displayed answers.
function frame(ascent:boolean){
  const up=unit(ascent?[1101881,1236305,517387]:[1353808,999900,421528])
  const north=ascent?[4906,-647794,1609971]:[4868,-647790,1609973]
  const along=cross(up,north),side=cross(along,up)
  const inertial=(x:number,z:number)=>up.map((v,i)=>x*v+z*along[i])
  return {inertial,axes:[...up,...side,...along]}
}

function eagle(ascent:boolean){
  const c=startComputer('lm'),r=c.core.ram
  const event=ascent?GET.liftoff:GET.pdi,t=event-300
  const {inertial,axes}=frame(ascent)
  const centre=siteAngle(ascent?GET.liftoff:GET.touchdown)
  processor(c).input(0o30,0o37377) // IMU operating
  r[0o1302]&=~0o400
  r[0o77]|=0o10000 // platform reference valid
  r[0o104]|=0o6000|(ascent?0o200:0) // both vehicles lunar, surface for P12
  r[0o74]|=0o4000
  put(r,0o24,[100*t],28)
  put(r,0o1234,[100*t],28)
  function state(o:Orbit,base:number){
    const d=o.theta-centre,cos=Math.cos(d),sin=Math.sin(d)
    const pos=inertial(o.r*cos,o.r*sin)
    const vel=inertial((o.u*cos-o.v*sin)/100,(o.u*sin+o.v*cos)/100)
    // The permanent solution includes the conic reference and its
    // propagated state. The perturbation integrals start at zero.
    for(const offset of [base,base+0o32]){
      put(r,bank(3,offset),pos,27)
      put(r,bank(3,offset+6),vel,5)
    }
    put(r,bank(3,base+12),[t*100],28)
  }
  const cm=columbiaAtDocking()
  coast(cm,MOON,t-GET.dock)
  state(cm,0o1554)
  const lm=ascent?{r:Math.hypot(...site),theta:siteAngle(t),u:0,v:-Math.hypot(...site)*MOON.omega}:
    Mission.start('pdi','hard').s.orbit
  if(!ascent)lunarCoast(lm,event,t,4)
  state(lm,0o1626)
  put(r,0o2022,site,27)
  r.splice(0o1706,3,0,0o20017,0o20500) // TEPHEM, 16 July 1969 13:32 GMT
  put(r,0o1733,axes,1)
  put(r,0o3441,[100*event],28) // TIG
  put(r,0o2400,[100*GET.touchdown],28) // replace prelaunch TLAND with the flight epoch
  r.splice(0o2402,landing.length,...landing)
  // LM-5 load, ZOOMTIME (centiseconds, octal address 3422). P63
  // subtracts the initial low-throttle interval when solving for TIG.
  r[0o3422]=0o5050
  // RADMODES records the expected position of the landing antenna.
  // At fresh start this comes from channel 33. Expect position 1 here,
  // but leave the physical contact open until the player moves it.
  r[0o110]&=~0o40
  r[0o3000]=0o2350 // HIASCENT
  r[0o1331]=Math.round((ascent?5023.6:15151)/4)
  r[0o1332]=Math.round(17500/4)
  return c
}
// Let an actual crew flight deliver the engine pulses, then keep the
// computer at its first request after shutdown. Do not patch registers
// to manufacture residuals or an orbit.
export function prepareCutoff(){
  const m=Mission.start('loi','medium')
  m.configureCabin()
  m.setAutoPlay(true)
  const job=m.s.cabin!
  for(let n=0;n<13000&&!job.cutoff&&!m.s.failure;n++)m.advance(.05,neutral())
  if(m.s.failure||!job.cutoff)throw Error(m.s.failure||'No P40 cutoff')
  const c=job.flight.computer
  for(let i=0;i<200;i++){
    const d=readDisplay(c)
    if(d.flash&&d.verb==='16'&&d.noun==='40'&&displayReady(c))return c
    advanceComputer(c,.05)
  }
  throw Error('No P40 cutoff indication')
}
export type Load='cutoff'|'cold'|'idle'|'insertion'|'descent'|'ascent'|'1201'|'1202'
export function load(craft:Craft,which:Load):Computer{
  if(which==='cutoff')return prepareCutoff()
  if(which==='cold'){
    const c=computer(craft)
    advanceComputer(c,2)
    return c
  }
  if(which==='idle')return startComputer(craft)
  if(which==='insertion'){
    const m=Mission.start('loi','hard')
    m.configureCabin()
    return m.s.cabin!.flight.computer
  }
  const c=eagle(which==='ascent')
  // Two repeatable overload exercises. Occupy a resource before the
  // next real job request. Luminary attempts to allocate, restarts,
  // records the appropriate alarm and releases the resource itself.
  if(which==='1201')for(const k of [0o400,0o454,0o530,0o604,0o660])c.core.ram[k]=0
  if(which==='1202')for(let k=0;k<8;k++)c.core.ram[0o167+k*12]=0o77776
  return c
}
export function antenna(c:Computer){processor(c).input(0o33,c.core.channels[0o33]&~0o40)}
