import {coasting,flightStep,Mission,sequenced} from './mission.ts'
import {restoreSuits} from './lifeSupport.ts'
import {gearTime} from './gear.ts'
import {between,isDock,type Difficulty,type State} from './state.ts'
import {ESCAPE} from './saturn.ts'
import {terminalHandover} from './pilot.ts'
import {firstTime,hatchClose,lastTime} from './missionTime.ts'

// Only call controls available in a normal flight. A checklist stop can
// share a timestamp with ignition. At that exact time return the stop,
// leaving the actual decision with the player.
function guide(m:Mission){
  const s=m.s,p=s.phase
  if(p==='arm'){if(!s.walk)m.act();return}
  if(p==='hatch'||p==='ready')return
  if(p==='eva'){
    const a=s.astronaut
    if(s.hold||Math.round(s.age*60)%60===0&&a.ladder>=1&&!a.move&&!a.work)m.act()
  }else if(isDock(p))s.docking.auto=true
  else if(p==='splash')m.rate=1 // Never compress the buoyancy / pneumatic clock
  else if(p==='undock'){if(!s.leg&&!s.order&&(!s.gear||s.age>=gearTime))m.proceed()}
  else if(p==='tei'||p==='separate'||p==='extract'){if(!s.order)m.proceed()}
  else if(s.hold||!s.running||sequenced.includes(p)&&!s.leg&&!s.order||p==='orient'&&!s.shield)m.proceed()
}

function interval(s:State){
  if(s.phase==='hatch')return hatchClose-s.time
  if(s.phase==='ready')return -10-s.time
  return coasting(s)?Math.min(120,s.target-s.time):flightStep(s)
}

function tick(m:Mission,dt:number){
  const s=m.s,p=s.phase
  // Let ground elapsed time run through both preflight checklist holds.
  if(p==='hatch'||p==='ready'){
    m.clock(s.time+dt)
    if(s.time>=(p==='hatch'?hatchClose:-10))m.act()
  }else m.step(dt)
}

function handover(s:State,level:Difficulty,flag:string){
  s.flag=flag
  s.level=level
  s.start=s.phase
  if(s.phase==='arm')s.walk=false
  if(level==='easy')return s
  if(isDock(s.phase))s.docking.auto=false
  if(s.phase==='sii'&&!s.tower)s.target=ESCAPE
  if(s.phase==='final')terminalHandover(s)
  if(level==='hard'&&s.phase==='eva')s.astronaut.move=false
  // Keep any already-armed command during its last second. Otherwise
  // restoring Hard just before a cutoff can fail before the first input.
  if(sequenced.includes(s.phase)&&!s.leg&&s.target-s.time>1){
    s.order=false
    s.approvedAt=0
  }
  return s
}

// The EVA clock follows recorded events, with nonlinear motion between
// them. Invert the last local physics step, preserving the crew, PLSS,
// and footprint positions. A skipped archival interval holds the latest
// prior pose until the next action instead of showing a future action.
function finishEVA(m:Mission,target:number){
  const base=m.s
  guide(m)
  let lo=0,hi=flightStep(base),best=base
  for(let j=0;j<25;j++){
    const dt=(lo+hi)/2
    m.s=structuredClone(base)
    m.step(dt)
    if(m.s.time<=target){lo=dt;best=m.s}
    else hi=dt
    if(target-best.time<1e-7)break
  }
  m.s=best
  m.clock(target)
}

// An integration crosses hundreds of thousands of ticks. Cache only
// complete ticks on one chronological baseline. A fractional request must
// never perturb a subsequent replay. All returned objects are disposable.
export type SeekRequest={id:number,time:number,level:Difficulty,flag:string}
export type SeekUpdate={id:number,progress:number,state?:State,error?:string}

export class FlightArchive{
  private onboard?:State['astronaut']
  private points:State[]
  constructor(anchors:State[]=[],private readonly evaCadence=30){
    this.points=anchors.length?anchors.slice():[new Mission('easy').s]
  }
  /** Only complete solver ticks from an independent chronological flight
   * are suitable for time scrubbing. A chapter can have a different hold. */
  static rehearse(){
    const archive=new FlightArchive([],8)
    const route=archive.seek(lastTime,'easy','us',Infinity)
    const end=route.next()
    if(!end.done||end.value.time!==lastTime)throw Error('Interrupted flight archive')
    return archive.points
  }

  private restore(t:number){
    const m=new Mission('easy')
    let i=this.points.length-1
    while(i>0&&this.points[i].time>t)i--
    m.s=structuredClone(this.points[i])
    return m
  }

  private remember(s:State){
    const last=this.points[this.points.length-1]
    if(s.time<=last.time)return
    const cadence=coasting(s)?Infinity:s.phase==='eva'?this.evaCadence:s.phase==='splash'?30:100
    if(s.phase!==last.phase||s.leg!==last.leg||s.age-last.age>=cadence){
      // Share immutable soil records after touchdown. Keep the protected
      // imprint history once both crew are back aboard. restore() always
      // makes a private copy before letting a user play from a checkpoint.
      const record=between(last.phase,'landed','complete')?last.descent.scour:null
      const state=record?{...s,descent:{...s.descent,scour:null}}:s
      if(between(s.phase,'return','splash'))this.onboard??=structuredClone(s.astronaut)
      const copy=this.onboard&&between(s.phase,'return','splash')?
        {...structuredClone({...state,astronaut:null}),astronaut:this.onboard}:structuredClone(state)
      if(record)copy.descent.scour=record
      this.points.push(copy)
    }
  }

  *seek(time:number,level:Difficulty,flag:string,budget=25):Generator<number,State>{
    if(!Number.isFinite(time)||time<firstTime||time>lastTime)throw RangeError('Time outside the mission.')
    let m=this.restore(time),then=performance.now(),stall=0
    const start=m.s.time
    const eps=.000005 // float accumulation at GET 195 h, below display precision
    for(let n=0;time-m.s.time>eps;n++){
      if(n%128===0&&performance.now()-then>budget){
        yield (m.s.time-start)/(time-start)
        then=performance.now()
      }
      const s=m.s,prev=s.time,phase=s.phase
      guide(m)
      const dt=interval(s)
      if(dt<0||!Number.isFinite(dt))throw Error('Invalid replay interval in '+s.phase)
      const full=prev+dt<=time+eps
      tick(m,full?dt:time-prev)
      if(s.failure)throw Error(s.failure)
      // The crew lining up the reflector works while the clock waits (evaAction).
      if(s.time<prev||n>550000||(stall=s.time===prev&&!s.astronaut.crewAligns?stall+1:0)>5)throw Error('No progress in '+s.phase)
      if(s.time>time+eps){
        if(phase!=='eva')throw Error('Missed the target in '+phase)
        // Rewind from the nearest knot just once instead of cloning every
        // one of the 59,000 EVA steps to catch the last partial frame.
        m=this.restore(prev)
        while(prev-m.s.time>eps){
          guide(m)
          tick(m,interval(m.s))
        }
        finishEVA(m,time)
        break
      }
      if(full)this.remember(s)
    }
    m.clock(time)
    const packs=m.s.astronaut.support
    if(m.s.phase==='eva'&&packs&&packs.time>time&&packs.time-time<=eps)packs.time=time
    restoreSuits(m.s)
    return handover(m.s,level,flag)
  }
}
