import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {crewCommand} from '../src/flight/checklist.ts'
import {timed} from '../src/flight/handsOn.ts'
import {firstView} from '../src/flight/firstStep.ts'
import {posing} from '../src/flight/crater.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {neutral,type Difficulty,type Phase} from '../src/flight/state.ts'
import {brief} from '../src/ui/task.ts'
import {axes} from '../src/ui/axes.ts'
import {Leash} from '../src/world/leash.ts'
import {Control,headsUpSeconds,jobOf,playerJob,resultSeconds,returnSeconds,stuckSeconds,type Cue} from '../src/ui/control.ts'
setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)

// A tenth of a second keeps the whole flight affordable. The game runs at 60 Hz.
const frame=1/10
// Reaching a phase means flying there. Do it once and copy the result.
const reached=new Map<Phase,Mission['s']>()
function start(phase:Phase,level:Difficulty){
  if(!reached.has(phase))reached.set(phase,Mission.start(phase,'easy').s)
  const m=new Mission(level)
  m.s=structuredClone(reached.get(phase)!);m.s.level=level
  return m
}
/** One flight as main.ts runs it: the leash reads the director's tension,
 * control.ts decides, and the mission waits while control holds it. */
class Game{
  leash=new Leash();control=new Control();cue!:Cue;wall=0
  constructor(public m:Mission){this.frame(false)}
  frame(input:boolean){
    const {m,leash,control}=this
    leash.update([],m.s,frame,m.speedFactor,false)
    this.cue=control.update(m,leash.tension,frame,input,leash.until)
    if(!control.ceded&&m.autoPlay)m.setAutoPlay(false)
    if(!this.cue.holding)m.advance(frame,neutral())
    this.wall+=frame
    return this.cue
  }
  /** Leave it alone for this many wall-clock seconds, or until `done`. */
  run(seconds:number,done=()=>false,input=false){
    for(let t=0;t<seconds&&!done()&&!this.m.s.failure;t+=frame)this.frame(input)
  }
  esc(){
    const ok=this.control.cede(this.m)
    if(ok)this.m.setAutoPlay(true)
    return ok
  }
}
/** Fly on with the crew until the player is given control. */
function given(level:Difficulty,phase:Phase){
  const g=new Game(start(phase,level))
  // Above Easy time is not hurried by itself, so the player presses N on the way.
  const mine=()=>g.control.step==='given'||g.control.step==='yours'
  g.run(4*3600,()=>{if(mine())return true;if(level!=='easy'&&!g.m.fast)g.m.hasten();return false})
  g.m.fast=g.m.rush=false
  assert.equal(g.control.step,'given',phase+' '+level+' '+g.m.s.phase+' '+g.m.s.failure)
  return g
}
// Where each job that the player is given begins, by level.
const easy:Phase[]=['arm','separate','landed','rendezvous','service']
const harder:Phase[]=[...easy,'hatch','count','entry']
const state=(m:Mission)=>{
  const s=m.s,d=s.docking,a=s.astronaut
  return JSON.stringify({phase:s.phase,x:d.x,y:d.y,range:d.range,turn:s.turn?.off,done:a.done,ladder:a.ladder,x0:a.x,walk:s.walk,order:s.order})
}

test('nothing happens to an untouched task, however long it waits, at every level',()=>{
  for(const level of ['easy','medium','hard'] as Difficulty[])for(const phase of easy){
    const g=given(level,phase),label=level+' '+phase
    const before=state(g.m),time=g.m.s.time
    g.run(10*60) // ten minutes of wall time
    // A walk waits by itself and its clock may run. Elsewhere the clock waits too.
    if(phase!=='arm'&&phase!=='landed')assert.equal(g.m.s.time,time,label+' the clock waited')
    assert.equal(g.m.s.failure,'',label)
    assert.equal(g.control.step,'given',label)
    assert.equal(state(g.m),before,label+' the task is as it was')
    assert.equal(g.cue.label,'You have control');assert(g.cue.yours)
    assert(!g.m.autoPlay,label+' the crew did not step in')
  }
})
test('the first input is the confirmation, and then the job runs at its own pace',()=>{
  const g=given('easy','service'),t=g.m.s.time
  g.run(5);assert.equal(g.m.s.time,t,'waiting')
  g.frame(true)
  assert.equal(g.control.step,'yours')
  g.run(5);assert(g.m.s.time>t)
})
test('every task can be handed over with Esc and the crew finishes it',()=>{
  for(const level of ['easy','medium'] as Difficulty[])for(const phase of level==='easy'?easy:harder.filter(p=>!easy.includes(p))){
    const g=given(level,phase),job=jobOf(g.m.s.phase),label=level+' '+phase
    assert(g.esc(),label)
    assert.equal(g.control.cue.label,'Computer has control')
    assert.equal(g.control.said,'Computer has control.')
    assert.equal(g.control.cue.line,'')
    assert(g.m.autoPlay)
    g.run(4*3600,()=>jobOf(g.m.s.phase)!==job)
    assert.equal(g.m.s.failure,'',label)
    assert.notEqual(jobOf(g.m.s.phase),job,label+' finished')
    g.frame(false)
    assert(!g.m.autoPlay,label+' the next job is the player’s again')
  }
})
test('each mode has its label: key, quiet, free and task',()=>{
  // Liftoff is a key moment that the crew flies: a caption and nothing else.
  const launch=new Game(start('count','easy'))
  launch.run(60,()=>launch.cue.mode==='key')
  assert.equal(launch.cue.mode,'key');assert.equal(launch.cue.owner,'crew')
  assert(launch.cue.line);assert(!launch.cue.yours)
  // A coast: grey, and what comes next.
  const coast=new Game(start('outward','easy'))
  coast.run(600,()=>coast.cue.mode==='quiet')
  assert.equal(coast.cue.mode,'quiet');assert.match(coast.cue.label,/^Crew flying · Next: /);assert(!coast.cue.yours)
  // Walking on the arm is free. Docking is a task.
  const arm=new Game(start('arm','easy'))
  assert.equal(arm.cue.mode,'free');assert.equal(arm.cue.label,'You have control');assert(arm.cue.yours)
  const dock=given('easy','rendezvous')
  assert.equal(dock.cue.mode,'task');assert.equal(dock.cue.label,'You have control');assert(dock.cue.yours)
  // An offer stays grey and has no timer.
  const burn=new Game(start('capture','easy'))
  burn.run(600,()=>burn.cue.owner==='offer')
  assert.equal(burn.cue.label,'Crew flying · Your choice');assert(!burn.cue.yours)
})
test('before the turn, a heads-up says what is next and whose it is',()=>{
  const g=new Game(start('separate','easy'))
  assert.equal(g.cue.line,'');assert.match(g.cue.label,/^Crew flying · Next: /)
  g.run(3600,()=>!!g.cue.line)
  assert.equal(g.cue.line,'Docking is next. You’ll fly it.')
  assert.equal(g.cue.label,'Crew flying')
  assert(g.leash.until<headsUpSeconds)
  const moon=new Game(start('outward','easy'))
  moon.run(3*3600,()=>!!moon.cue.line)
  assert.equal(moon.cue.line,'Lunar orbit insertion is next. You can stop the engine.')
})
test('routine steps inside the player’s job keep the one handover, and the label says what the player can do',()=>{
  const g=given('easy','landed'),job=jobOf(g.m.s.phase)
  let changes=0,looked=0,acted=0
  g.control.said='';g.control.chime=false
  for(let t=0;t<3*3600&&jobOf(g.m.s.phase)===job&&!g.m.s.failure;t+=frame){
    const own=g.cue.owner==='player'
    // The player does each of his own steps as the crew would.
    if(own&&!timed(g.m.s))crewCommand(g.m)
    // The label is decided before the step, from the state as it was.
    const a={...g.m.s.astronaut},crewStep=a.work>0||a.staging||firstView(g.m.s)||posing(g.m.s)
    g.frame(own)
    if(jobOf(g.m.s.phase)!==job)break
    if(a.ladder<1)continue
    // Control never changes hands inside the job: no tone, no announcement.
    if(g.control.step!=='yours'||g.control.chime||g.control.said)changes++
    assert.equal(g.cue.owner,'player')
    if(g.cue.look){
      // A scripted step the player cannot steer: grey, and only the camera is his.
      looked++
      assert.equal(g.cue.label,'You can look around');assert(!g.cue.yours)
      assert(crewStep,'look around only while the crew does a step, at work '+a.work)
    }else{
      acted++
      assert.equal(g.cue.label,'You have control');assert(g.cue.yours)
    }
  }
  assert.equal(g.m.s.failure,'');assert.equal(g.m.s.phase,'return')
  g.frame(false)
  assert.equal(changes,0,'one handover for the whole moonwalk')
  assert(looked>0&&acted>0,'both labels appear: look '+looked+', act '+acted)
  // Then the result, then “Computer has control”, then grey.
  assert(g.cue.yours);assert.equal(g.cue.line,'Both astronauts are back in Eagle.')
  g.run(resultSeconds+frame)
  assert(!g.cue.yours);assert.equal(g.cue.label,'Computer has control')
  g.run(returnSeconds)
  assert.equal(g.control.step,'crew')
})
test('both docking approaches keep all six keys visible after the first input',()=>{
  for(const phase of ['transpose','dock'] as const){
    const g=new Game(start(phase,'medium'))
    g.run(300,()=>g.m.s.docking.roll===0)
    g.frame(true)
    assert.equal(g.m.s.phase,phase)
    assert.equal(g.cue.step,'yours')
    const task=brief(g.m,['',''])!
    assert.match(task.goal,/Forward \(E\).*Back \(Q\)/)
    assert.match(task.detail,/Esc.*Give control to the crew/)
    const controls=axes(g.m.s)
    assert.equal(controls.length,6)
    for(const [k,name] of controls)assert(task.detail.includes(name+' ('+k.toUpperCase()+')'))
    for(let i=0;i<20;i++)assert(!g.frame(i%2===0).compact,'lost the keys during '+phase)
  }
})
test('the keys shrink to "?" once used, and come back when the player seems stuck',()=>{
  const g=new Game(start('arm','easy'))
  assert(!g.cue.compact)
  g.frame(true);assert(g.cue.compact)
  g.run(stuckSeconds-1,()=>false);assert(g.cue.compact)
  g.run(2);assert(!g.cue.compact)
  g.frame(true);assert(g.cue.compact)
  g.control.peek();g.frame(false);assert(!g.cue.compact)
})
test('a missed engine cutoff is covered by the crew, and the result says so',()=>{
  for(const phase of ['capture','depart'] as Phase[]){
    const m=start(phase,'easy')
    const g=new Game(m)
    g.run(3600,()=>g.cue.owner==='offer')
    m.proceed() // take the offer, then do nothing
    g.run(3600,()=>m.s.phase!==phase)
    g.frame(false)
    assert.equal(m.s.failure,'',phase)
    assert.match(m.told!.text,/the crew stopped the engine/,phase)
    assert.match(g.cue.line,/crew/,phase)
  }
})
test('an offer left alone is carried on by the crew on time, with no countdown',()=>{
  for(const phase of ['capture','depart'] as Phase[]){
    const g=new Game(start(phase,'easy'))
    g.run(3600,()=>g.m.s.phase!==phase)
    assert.equal(g.m.s.failure,'',phase)
    assert.equal(g.control.step,'crew',phase+' never the player’s')
  }
})
test('a heat shield turn begun and then left is finished by the crew as the air arrives in Easy',()=>{
  const g=given('easy','service'),m=g.m
  for(let i=0;i<45;i++)g.frame(true)
  m.advance(1.5,{...neutral(),x:-1})
  g.run(3600,()=>m.s.phase!=='orient')
  assert.equal(m.s.failure,'');assert.equal(m.s.phase,'entry')
  assert.match(m.told!.text,/crew turned the heat shield/)
})
test('the jobs that are the player’s, by level',()=>{
  for(const j of ['gangway','tli','dock1','capture','landing','moonwalk','liftoff','dock2','home','shield'])assert(playerJob(j,'easy'),j)
  for(const j of ['launch','staging','chutes','splash']){assert(!playerJob(j,'easy'),j);assert(playerJob(j,'medium'),j)}
})
test('the walking keys stay on the screen for the whole moonwalk, however much the player has pressed',()=>{
  const g=given('easy','landed')
  let walked=0
  for(let t=0;t<3*3600&&g.m.s.phase!=='return'&&!g.m.s.failure;t+=frame){
    const own=g.cue.owner==='player'
    if(own&&!timed(g.m.s))crewCommand(g.m)
    g.frame(true)
    if(g.m.s.phase==='eva'&&g.cue.yours){
      walked++
      assert(!g.cue.compact,'the W A S D guide must not shrink to "?" at '+t+' s')
    }
  }
  assert(walked>0,'the player had control on the Moon')
})
