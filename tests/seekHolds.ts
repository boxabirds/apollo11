import './cameraTrace.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {Mission} from '../src/flight/mission.ts'
import {neutral,type State} from '../src/flight/state.ts'
import {installRehearsal} from '../src/flight/rehearsal.ts'
import {Frame} from '../src/gpu/geometry.ts'
import {World} from '../src/world/world.ts'
import {Workpiece} from '../src/world/workpiece.ts'
import {palmPoint} from '../src/world/gripJoint.ts'

// Who holds what on the moonwalk, in a run without a break and after a jump into its middle.
const hz=60
const gloves=['commander right','commander left','pilot right','pilot left']
/** A hand counts as holding only if it does so this long on either side, s: hand-overs may differ a little. */
const settled=.15
const cadence=8 // s between archived states on the moonwalk, as FlightArchive.rehearse()
const pause=1 // s, more than CrewMember.prepare() bridges
const watched=1 // s after the jump
/** So far from its place in the unbroken run an object is lost, m. */
const lost=.05

/** So far from the palm that holds it a load may be in the first picture, m. */
const inHand=.03
const measured=[2,5,8,9,12,13]
// How far each load was from the palms that hold it, when it was last moved, m.
const gaps=new Map<string,number>(),advance=Workpiece.prototype.advance
Workpiece.prototype.advance=function(dt,work,space){
  advance.call(this,dt,work,space)
  const open=work.hands.filter(h=>h.hand&&this.active.some(g=>g.id===h.id)).map(({hand,point,attachment})=>
    palmPoint(hand!).distanceTo((attachment?point.clone().applyMatrix4(attachment):point.clone()).applyMatrix4(this.frame)))
  gaps.set(this.material.name,this.stand?0:Math.max(0,...open))
}

class Buffers extends Map<string,never>{override get(){return {} as never}}
const device={createBuffer:({size}:{size:number})=>({getMappedRange:()=>new ArrayBuffer(size),unmap(){}})} as never
type Held=Map<string,{hands:number[],stand:boolean,at:Vector3}>
type Item={stand?:unknown,active:{id?:number}[],frame:import('three').Matrix4}

class Stage{
  readonly world=new World(device)
  readonly frame=new Frame(new Buffers() as never)
  wall=0
  async ready(){this.world.shake=false;await (this.world as unknown as {loose:{prepare():Promise<void>}}).loose.prepare();return this}
  show(m:Mission):Held{
    this.wall+=1/hz
    this.frame.reset();this.frame.clock=this.wall
    this.world.draw(this.frame,m.s,1.6,this.wall,m.speedFactor)
    const held:Held=new Map()
    for(const [name,item] of this.world.equipment.items as Map<string,Item>){
      held.set(name,{hands:item.active.map(g=>g.id!).sort(),stand:!!item.stand,at:new Vector3().setFromMatrixPosition(item.frame)})
    }
    return held
  }
}
const play=(s:State)=>{const m=new Mission('easy');m.s=structuredClone(s);m.setAutoPlay(true);return m}

export type Drop={job:number,at:number,age:number,name:string,hand:string,when:'first'|'later'|'too many',off:number,held:boolean,
  /** Nobody has it, and it stands on nothing. */free:boolean}
/** Every entry point of one job, `every` seconds apart from `offset`. */
export async function drops(job:number,every:number,offset=0,limit=Infinity,span=[-1,Infinity]){
  // Play up to the job, and keep states on the way as the shipped archive does.
  const m=Mission.field('contingency' as never,'easy'),clock:State[]=[]
  m.setAutoPlay(true)
  const kept=(s:State)=>{const last=clock.at(-1);if(!last||s.age-last.age>=cadence)clock.push(structuredClone(s))}
  const ahead=play(m.s)
  while(ahead.s.phase==='eva'&&ahead.s.astronaut.done<job){kept(ahead.s);ahead.advance(1/hz,neutral())}
  installRehearsal({chapters:{},field:{},clock})
  // The unbroken run begins on the way to this job, with nothing in the hands of the job.
  const near=clock.findIndex(p=>p.astronaut.work===job||p.astronaut.done>=job)
  m.s=structuredClone(clock[Math.max(0,(near<0?clock.length:near)-1)])
  const whole=await new Stage().ready(),track:Held[]=[],entries:{n:number,s:State}[]=[]
  const from=()=>m.s.astronaut.work===job&&!m.s.astronaut.staging
  let next=NaN,first=Infinity,cost=performance.now()
  for(let n=0;n<4e4;n++){
    m.advance(1/hz,neutral())
    track.push(whole.show(m))
    const a=m.s.astronaut
    if(m.s.phase!=='eva'||a.done>=job||m.s.age-first>span[1]+watched+settled)break
    if(!from())continue
    if(Number.isNaN(next)){first=m.s.age;next=first+offset}
    if(m.s.age>=next-1e-6&&m.s.age-first>=span[0]&&m.s.age-first<=span[1]&&entries.length<limit){entries.push({n,s:structuredClone(m.s)});next+=every}
  }
  cost=(performance.now()-cost)/track.length
  const window=Math.round(settled*hz),out:Drop[]=[],apart:string[]=[],slow:number[]=[]
  const sure=(n:number,name:string)=>{
    const seen=track.slice(Math.max(0,n-window),n+window+1).map(t=>t.get(name))
    return [0,1,2,3].filter(h=>seen.every(s=>s?.hands.includes(h)))
  }
  const stage=await new Stage().ready()
  for(const {n,s} of entries){
    // As a link into the middle: after such a pause no arm starts from where it was last drawn.
    stage.wall+=pause
    const run=play(s),t0=performance.now()
    gaps.clear()
    let now=stage.show(run)
    for(const [name,gap] of gaps)if(gap>inHand)apart.push(`${name}, ${(s.age-first).toFixed(1)} s into the job, ${(100*gap).toFixed(1)} cm from the palm`)
    slow.push(performance.now()-t0)
    const check=(n:number,when:Drop['when'])=>{
      for(const [name,truth] of track[n]??[])for(const h of sure(n,name)){
        const mine=now.get(name),off=mine?mine.at.distanceTo(truth.at):NaN
        if(!mine?.hands.includes(h)||off>lost)out.push({job,at:s.astronaut.workAt,age:s.age-first,name,hand:gloves[h],when,off,held:!!mine?.hands.includes(h),free:!mine||!mine.hands.length&&!mine.stand})
      }
    }
    check(n,'first')
    // Nor may the jump put something into a hand that does not have it for a while on either side.
    for(const [name,mine] of now)for(const h of mine.hands){
      const seen=track.slice(Math.max(0,n-window),n+window+1)
      if(seen.every(t=>!t.get(name)?.hands.includes(h)))out.push({job,at:s.astronaut.workAt,age:s.age-first,name,hand:gloves[h],when:'too many',off:0,held:true,free:false})
    }
    const steps=Math.min(watched*hz,track.length-1-n)
    for(let i=0;i<steps;i++){run.advance(1/hz,neutral());now=stage.show(run)}
    check(n+steps,'later')
  }
  slow.sort((a,b)=>a-b)
  return {out,apart,entries:entries.length,cost,middle:slow[slow.length>>1]??0,worst:slow.at(-1)??0}
}

/** One test for each job. The long ones are entered less often, or this would take all day,
 * and `until` ends a job that only repeats itself, s. */
export function keepsHolds(...jobs:[job:number,every:number,until?:number][]){
  for(const [job,every,until=Infinity] of jobs)test(`a jump into job ${job} of the moonwalk drops nothing`,async()=>{
    const {out,apart,entries}=await drops(job,every,0,Infinity,[-1,until])
    assert.ok(entries>0,'the job was never entered')
    const wrong=out.filter(d=>d.free)
    assert.deepEqual(wrong.map(d=>`${d.name}, ${d.hand}, ${d.age.toFixed(1)} s into the job, ${d.when}`),[])
    if(measured.includes(job))assert.deepEqual(apart,[],'not in the glove in the first picture')
  })
}
