import {V} from '../gpu/geometry.ts'
import {clamp} from '../flight/math.ts'
import {GET} from '../flight/transfer.ts'
import type {State} from '../flight/state.ts'
import {cabinSeats,columbiaClothes,type Seat} from '../flight/clothing.ts'
import {couchLean,type Drift} from './float.ts'

// Armstrong hung with his feet on the forward hatch and Collins slept under the left
// couch on the way out (Flight Journal, 031:22:25 and 031:23:00). Nobody lay belted for
// days. The man at your left window is you, so the other two use the space to the right.
const margin=1800 // flight seconds in the couches before a burn, and after it
const settle=300
const burns=[GET.clearance,GET.outboundFix,GET.loi,GET.inboundFix,GET.sm]
/** Belts may come off: a long coast, pressure suits off or open, no burn near. */
export function unbelted(s:State){
  const t=s.time
  if(s.phase!=='outward'&&s.phase!=='inward'||s.path?.pulse)return false
  if(s.phase==='inward'&&t<GET.tei+margin)return false
  if(([0,1,2] as const).some(seat=>columbiaClothes(t,seat)==='sealed'))return false
  return burns.every(at=>t<at-margin||t>at+settle)
}

// Places in the cabin, relative to each couch. Couch axes are the cabin's: X right,
// Y to the nose, Z from feet to heads.
type Station=Omit<Drift,'weight'>
const stations:Station[]=[
  // You, loose in the left couch with your hands off the controllers.
  {at:V(0,.738,-.05),up:V(0,0,1),ahead:V(0,1,0),look:[0,.36],lean:couchLean,
    hands:[V(.205,1.06,.12),V(-.205,1.06,.12)],wander:.005}, // clear of the instruments from your own eyes
  // Adrift above the middle couch, turned to the hatch window.
  {at:V(.07,.91,.36),up:V(-.12,.13,1),ahead:V(.35,1,0),look:[-.35,-.15],wander:.026},
  // At the right-hand side window with a hand on its frame.
  {at:V(-.2,1.0,-.04),up:V(.12,-.04,1),ahead:V(.9,.6,0),look:[.5,.2],hands:[V(.27,1.13,.47)],wander:.014}
]
// Two men trade the outer couches for the dockings and the entry. From the left couch
// the man in the middle hides the one on the right, so the exchange waits until all
// three are strapped in and then shows nothing but the colour of your own hands.
const skin=[.453,.088,.61] // by seat role: CDR, LMP, CMP

const easing=6.5 // real seconds from belted to adrift
const toning=3 // real seconds over which your hands take the other man's colour
const longestGap=.5 // after this long out of sight the crew are simply in place
const unseen=-1e3
const assignment=(pilot:boolean):Seat[]=>pilot?[2,1,0]:[0,1,2]
/** Where each man is, in viewing time. The flight clock may run fifty thousand
 * times faster than the crew could move. */
export class CoastCrew{
  private clock=unseen
  private flight?:State
  private loose=0
  private tone=skin[0]
  roles:Seat[]=assignment(false)
  update(s:State,clock:number){
    const {pilot,solo}=cabinSeats(s)
    const dt=clock-this.clock,next=assignment(pilot),target=Number(unbelted(s))
    this.clock=clock
    // A chapter starts a new flight state, and the crew start in their places.
    const fresh=s!==this.flight
    this.flight=s
    if(fresh||dt<0||dt>longestGap||solo){
      this.loose=target;this.roles=next;this.tone=skin[next[0]]
      return
    }
    this.loose=clamp(this.loose+Math.sign(target-this.loose)*Math.min(dt/easing,Math.abs(target-this.loose)))
    if(this.loose===0)this.roles=next
    const change=skin[this.roles[0]]-this.tone
    this.tone+=Math.sign(change)*Math.min(Math.abs(change),dt/toning*Math.abs(skin[2]-skin[0]))
  }
  variant(seat:number){return seat?skin[this.roles[seat]]:this.tone}
  /** The belts come undone before the body leaves the couch. */
  belts(){return clamp(1-this.loose*3)}
  drift(seat:number):Drift|undefined{
    const loose=clamp((this.loose-.25)/.75)
    return loose>0?{...stations[seat],weight:loose}:undefined
  }
}
