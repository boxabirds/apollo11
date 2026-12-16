import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {crewCommand,request,routine} from '../src/flight/checklist.ts'
import {armFrom,lunarOrbit,mine,standby,offered,timedStep,untilMoment} from '../src/flight/handsOn.ts'
import {captureTarget,injectionTarget} from '../src/flight/guidance.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {startTurn,turnLimit,stepTurn,vent,yawOut} from '../src/flight/entryTurn.ts'
import {returnPose} from '../src/world/reentry.ts'
import {StandIn} from '../src/ui/standIn.ts'
import {brief,patience,timeLeft} from '../src/ui/task.ts'
import {axes} from '../src/ui/axes.ts'
import {aim} from '../src/ui/aim.ts'
import {V} from '../src/gpu/geometry.ts'
import {GET} from '../src/flight/transfer.ts'
import {speed} from '../src/flight/dynamics.ts'
import {neutral,type Difficulty,type Phase} from '../src/flight/state.ts'
setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)

const tick=1/60,km=1000
// Reaching a phase means flying there. Do it once and copy the result.
const reached=new Map<Phase,Mission['s']>()
function start(phase:Phase,level:Difficulty){
  if(!reached.has(phase))reached.set(phase,Mission.start(phase,'easy').s)
  const m=new Mission(level)
  m.s=structuredClone(reached.get(phase)!);m.s.level=level
  return m
}
/** Run at the game's own pace until `left` seconds before the planned cutoff. */
function wait(m:Mission,left:number){
  const p=m.s.phase
  for(let i=0;i<60*600&&m.s.phase===p&&!m.s.failure&&untilMoment(m.s)>left;i++)m.advance(tick,neutral())
}
/** Cut by hand, `off` seconds from the plan. */
function cut(phase:Phase,level:Difficulty,off:number){
  const m=start(phase,level)
  if(level==='easy'){wait(m,12);m.proceed();assert.equal(m.s.hands,'player')}
  wait(m,-off)
  m.proceed()
  return m
}
/** The crew flies the rest of the way to a later phase. */
function onward(m:Mission,to:Phase){
  m.autoPlay=true
  for(let i=0;i<60*400&&m.s.phase!==to&&!m.s.failure;i++){m.fast=true;m.rush=true;m.advance(tick,neutral())}
  assert.equal(m.s.failure,'');assert.equal(m.s.phase,to)
}

for(const [phase,next,target] of [['capture','orbit',captureTarget],['depart','inward',injectionTarget]] as const){
  test(phase+': untouched in Easy, or on Auto play, the computer cuts exactly as before',()=>{
    const plain=start(phase,'easy')
    while(plain.s.phase===phase)plain.step(tick)
    for(const auto of [false,true]){
      const m=start(phase,'easy');m.autoPlay=auto
      for(let i=0;i<60*400&&m.s.phase===phase;i++)m.advance(tick,neutral())
      assert.equal(m.s.phase,next)
      assert.ok(Math.abs(m.s.transferOrigin?m.s.transferOrigin.time-plain.s.transferOrigin!.time:m.s.orbit.v-plain.s.orbit.v)<1e-3)
    }
  })
  test(phase+': Easy offers it in time to read it, at 1×, and the crew takes it when told to',()=>{
    const m=start(phase,'easy')
    assert.equal(request(m),undefined)
    wait(m,14.5)
    assert(offered(m)&&request(m)==='confirm'&&!routine(m))
    assert.equal(m.speedFactor,1)
    assert(standby>patience+armFrom,'the whole offer fits before the count')
    crewCommand(m)
    assert.equal(m.s.hands,'crew');assert.equal(request(m),undefined)
    for(let i=0;i<60*60&&m.s.phase===phase;i++)m.advance(tick,neutral())
    assert.equal(m.s.phase,next)
  })
  test(phase+': a cut in Easy far too soon is refused, and one that never comes is made by the crew',()=>{
    const m=start(phase,'easy')
    wait(m,12);m.proceed();m.proceed()
    assert.equal(m.s.phase,phase);assert(m.told)
    for(let i=0;i<60*60&&m.s.phase===phase;i++)m.advance(tick,neutral())
    assert.equal(m.s.phase,next);assert.equal(m.s.failure,'')
  })
  test(phase+': the player’s cut decides the speed, and the planned moment gives the planned speed',()=>{
    const goal=speed(target())
    for(const level of ['easy','medium','hard'] as const){
      const m=start(phase,level)
      wait(m,12);if(level==='easy')m.proceed()
      wait(m,.02)
      assert(mine(m)&&Math.abs(speed(m.s.orbit)-goal)<.3,level)
      const before=speed(m.s.orbit)
      wait(m,-.5)
      assert(Math.abs(speed(m.s.orbit)-before)>1.2,'the engine is still running')
      m.proceed()
      assert.equal(m.s.phase,next,level+' '+m.s.failure)
    }
  })
  test(phase+': handing the flight to the crew when already late stops the engine at once',()=>{
    const m=start(phase,'medium')
    wait(m,-.4)
    m.setAutoPlay(true);m.advance(tick,neutral())
    assert.equal(m.s.phase,next)
  })
  test(phase+': a rewound flight repeats the same cut',()=>{
    const m=start(phase,'hard')
    wait(m,5)
    const saved=structuredClone(m.s),run=(s:typeof saved)=>{
      const k=new Mission('hard');k.s=structuredClone(s);wait(k,-.7);k.proceed();return k.s
    }
    assert.deepEqual(run(saved).orbit,run(JSON.parse(JSON.stringify(saved))).orbit)
  })
}
test('a lunar orbit cut early or late is repaired by the second burn and still leads to the landing',()=>{
  for(const [level,off] of [['easy',-4],['easy',-1],['easy',1],['easy',3],['medium',-8],['medium',5]] as [Difficulty,number][]){
    const m=cut('capture',level,off),label=level+' '+off
    assert.equal(m.s.phase,'orbit',label+' '+m.s.failure)
    const {high}=lunarOrbit(m.s.orbit)
    // A second of this burn moves the far end of the orbit by about 15 km.
    assert(Math.abs(high/km-315+off*14.8)<25,label+' '+high/km)
    onward(m,Math.abs(off)>=5?'final':'pdi')
  }
})
test('in Hard the engine can run until the orbit meets the ground, or stop before the Moon holds the ship',()=>{
  const long=start('capture','hard')
  for(let i=0;i<60*600&&long.s.phase==='capture'&&!long.s.failure;i++)long.advance(tick,neutral())
  assert.match(long.s.failure,/hits the Moon/)
  const short=start('capture','hard')
  wait(short,310);short.proceed()
  assert.match(short.s.failure,/did not capture/)
  const high=cut('capture','hard',-20)
  assert.match(high.s.failure,/too high/)
  const low=cut('capture','hard',14)
  assert.match(low.s.failure,/too low/)
})
test('a return cut early or late costs a bigger correction, and too much cannot be corrected',()=>{
  const planned=cut('depart','medium',0);onward(planned,'service')
  for(const [level,off] of [['easy',-1.5],['easy',1],['medium',-2],['medium',1.5],['hard',2],['hard',2.5]] as [Difficulty,number][]){
    const m=cut('depart',level,off),label=level+' '+off
    assert.equal(m.s.phase,'inward',label+' '+m.s.failure)
    onward(m,'service')
    assert(m.s.mcc>planned.s.mcc+8&&m.s.smRcs<planned.s.smRcs-40,label+' '+m.s.mcc)
  }
  for(const off of [-6,-60]){
    const m=cut('depart','hard',off)
    assert.match(m.s.failure,/early/,String(off))
  }
  const late=start('depart','hard')
  for(let i=0;i<60*600&&late.s.phase==='depart'&&!late.s.failure;i++)late.advance(tick,neutral())
  assert.match(late.s.failure,/late/)
})

const stepAction=(m:Mission):[string,string]=>[timedStep(m)??(m.s.phase==='orient'?'Let the computer hold it':''),'']
const A={...neutral(),x:-1},S={...neutral(),y:-1}
/** Rest on the Moon until the last seconds of the count. */
function countdown(level:Difficulty,left:number){
  const m=start('return',level)
  m.proceed()
  // In Hard the clock does not hurry through the rest by itself.
  if(level==='hard')m.hasten()
  wait(m,left)
  return m
}
const press=(m:Mission,key:typeof A)=>{m.advance(tick,key);m.advance(tick,neutral())}
test('liftoff: untouched, the crew launches at the recorded time with the recorded count',()=>{
  for(const auto of [false,true]){
    const m=start('return','easy');m.autoPlay=auto
    let spoken=0
    m.onRadio=line=>{if(line==='abortStage')spoken=m.s.time}
    m.proceed()
    for(let i=0;i<60*120&&m.s.phase==='return';i++){
      m.advance(tick,neutral())
      if(!auto&&untilMoment(m.s)<10&&!m.s.hands)crewCommand(m)
    }
    assert.equal(m.s.phase,'rise')
    assert(Math.abs(m.s.time-GET.liftoff)<.02)
    assert(Math.abs(spoken-(GET.liftoff-5))<.05,'the tape begins at 5')
    assert.equal(m.told,undefined)
  }
})
test('liftoff: three controls in order, not before five seconds, and the engine fires at zero',()=>{
  for(const level of ['easy','medium','hard'] as const){
    const m=countdown(level,12)
    if(level==='easy')m.proceed()
    assert.equal(m.s.hands,level==='easy'?'player':'')
    assert.deepEqual(axes(m.s).map(([key])=>key),['a','s'])
    press(m,A);assert.equal(m.s.armed,0,'too early')
    wait(m,4.8)
    press(m,S);assert.equal(m.s.armed,0,'out of order');assert.match(m.told!.text,/Abort Stage/)
    m.proceed();assert.equal(m.s.armed,0)
    press(m,A);assert.equal(m.s.armed,1)
    press(m,S);assert.equal(m.s.armed,2)
    m.proceed();assert.equal(m.s.armed,3)
    assert.equal(m.s.phase,'return')
    wait(m,0)
    assert.equal(m.s.phase,'rise');assert(Math.abs(m.s.time-GET.liftoff)<.02)
    assert.match(m.told!.text,/on time/)
  }
})
test('liftoff: late, Eagle chases Columbia and still meets her; much too late she is out of reach',()=>{
  const m=countdown('medium',4)
  press(m,A);press(m,S)
  for(let i=0;i<60*8;i++)m.advance(tick,neutral())
  m.proceed()
  assert.equal(m.s.phase,'rise');assert(m.s.time>GET.liftoff+3.5)
  assert.match(m.told!.text,/late\. Columbia is \d+ km farther/)
  onward(m,'dock')
  const easy=countdown('easy',12);easy.proceed()
  for(let i=0;i<60*20&&easy.s.phase==='return';i++)easy.advance(tick,neutral())
  assert.equal(easy.s.phase,'rise','the crew finishes the list')
  const hard=countdown('hard',4)
  for(let i=0;i<60*90&&!hard.s.failure&&hard.s.phase==='return';i++)hard.advance(tick,neutral())
  assert.match(hard.s.failure,/too late/)
})
test('the turn before entry: in Easy it stops on release, above it the capsule keeps turning and the vent pushes',()=>{
  const right=(level:Difficulty)=>{const t=startTurn();for(let i=0;i<60;i++)stepTurn(t,1,tick,level,false);return t}
  const easy=right('easy'),hard=right('hard')
  assert(easy.off<yawOut&&hard.off<yawOut&&hard.jet<0)
  for(let i=0;i<120;i++){stepTurn(easy,0,tick,'easy',false);stepTurn(hard,0,tick,'hard',false)}
  assert(Math.abs(easy.rate)<1e-9)
  const before=hard.rate;stepTurn(hard,0,1,'hard',false)
  assert(Math.abs(hard.rate-before-vent)<1e-9&&before<-.5)
})
test('the turn before entry: flown by hand, handed over within 5°, and seen in the scene',()=>{
  for(const level of ['easy','medium','hard'] as const){
    const m=start('orient',level),s=m.s
    for(let i=0;i<60*14;i++)m.advance(tick,neutral())
    assert.equal(Math.round(s.turn!.off),yawOut);assert.equal(s.shield,false);assert.equal(m.speedFactor,1)
    assert.deepEqual(axes(s).map(([key])=>key),['a','d'])
    m.proceed();assert.equal(s.shield,false,'not facing forward yet')
    const nose=()=>V(0,1,0).transformDirection(returnPose(s,1e6).cm),away=nose()
    for(let i=0;i<60*60&&Math.abs(s.turn!.off)>2;i++){
      const want=-Math.sign(s.turn!.off)*Math.min(3,Math.abs(s.turn!.off)*.4),x=s.turn!.rate>want+.15?1:s.turn!.rate<want-.15?-1:0
      m.advance(tick,{...neutral(),x})
    }
    assert(Math.abs(Math.acos(nose().dot(away))*57.3-yawOut)<8,'Columbia turned on screen')
    m.proceed()
    assert.equal(s.shield,true,level+' '+JSON.stringify(s.turn))
    onward(m,'entry')
  }
})
test('the turn before entry: an untouched prompt goes to the crew, and no turn at all ends the flight',()=>{
  const m=start('orient','easy'),s=m.s
  for(let i=0;i<60*14;i++)m.advance(tick,neutral())
  const task=brief(m,stepAction(m))
  assert.equal(timeLeft(task,true,patience+1),0)
  crewCommand(m);assert.equal(s.shield,true)
  for(let i=0;i<60*60&&Math.abs(s.turn!.off)>.5;i++)m.advance(tick,neutral())
  assert(Math.abs(s.turn!.off)<=.5);onward(m,'entry')
  const none=start('orient','medium')
  for(let i=0;i<9000&&none.s.phase==='orient'&&!none.s.failure;i++)none.advance(.1,neutral())
  assert.match(none.s.failure,/Heat shield/)
})
test('each task says what to do in plain words, and Hard shows only the instruments',()=>{
  for(const phase of ['capture','depart'] as const){
    const easy=start(phase,'easy');wait(easy,12)
    const offer=brief(easy,stepAction(easy))!
    assert.match(offer.goal,/You can do it yourself/);assert.equal(offer.kind,'confirm')
    easy.proceed()
    const task=brief(easy,stepAction(easy))!
    assert.equal(task.action,'Stop engine');assert.match(task.goal,/speed (falls to 1,670|reaches 2,618) m\/s/)
    assert.equal(timeLeft(task,true,60,true),undefined,'watching the speed is not leaving it alone')
    assert(aim(easy))
    wait(easy,.02);assert(aim(easy)!.good&&Math.abs(aim(easy)!.at)<.05)
    const hard=start(phase,'hard');wait(hard,12)
    const bare=brief(hard,stepAction(hard))!
    assert.equal(bare.goal,bare.title);assert.equal(bare.action,'Stop engine')
    assert.equal(aim(hard),undefined)
  }
})
test('the player’s crew partner is told how late a task is, and the task is never left on screen',()=>{
  const m=start('capture','easy');wait(m,12)
  m.setAutoPlay(true);m.advance(tick,neutral())
  assert.equal(brief(m,stepAction(m)),undefined);assert.equal(request(m),undefined)
  m.setAutoPlay(false)
  assert(offered(m),'taking control again offers it again')
})

test('each task has one wait of five seconds, and the crew then does all of it',()=>{
  for(const [phase,next] of [['capture','orbit'],['depart','inward'],['return','rise'],['orient','entry']] as [Phase,Phase][]){
    const m=start(phase,'easy'),helper=new StandIn(),dt=1/20
    if(phase==='return')m.proceed()
    let shown=0,acts=0
    for(let i=0;i<20*400&&m.s.phase===phase&&!m.s.failure;i++){
      const r=helper.update(m,brief(m,stepAction(m)),dt,false,false)
      if(r.left!==undefined)shown+=dt
      if(r.act){acts++;crewCommand(m)}
      m.advance(dt,neutral())
    }
    assert.equal(m.s.phase,next,phase+' '+m.s.failure)
    assert.equal(acts,1,phase);assert(Math.abs(shown-patience)<.2,phase+' '+shown)
  }
})
test('a player who takes a task is not hurried again, through all its steps',()=>{
  const m=countdown('easy',14),helper=new StandIn(),dt=1/20
  helper.update(m,brief(m,stepAction(m)),dt,false,false)
  m.proceed();helper.touched()
  for(let i=0;i<20*30&&m.s.phase==='return';i++){
    const r=helper.update(m,brief(m,stepAction(m)),dt,false,false)
    assert(!r.act&&r.left===undefined)
    if(i===200)press(m,A)
    m.advance(dt,neutral())
  }
  assert.equal(m.s.phase,'rise')
})

test('a player who starts a task in Easy and then stops is never stranded, with no help from the crew',()=>{
  for(const [phase,next] of [['capture','orbit'],['depart','inward'],['return','rise'],['orient','entry']] as [Phase,Phase][])
    for(const taken of [false,true]){
      const m=start(phase,'easy'),label=phase+' '+taken
      if(phase==='return')m.proceed()
      if(phase==='orient'){
        while(m.s.age<15)m.advance(tick,neutral())
        // One touch the wrong way, then nothing.
        for(let i=0;i<90;i++)m.advance(tick,{...neutral(),x:-1})
        while(m.s.age<turnLimit-1)m.advance(tick,neutral())
        assert.equal(m.s.shield,false,'the job stays with the player')
      }else{
        wait(m,12);if(taken){m.proceed();assert.equal(m.s.hands,'player')}
        if(phase==='return'&&taken){wait(m,4);press(m,A)}
      }
      for(let i=0;i<60*200&&m.s.phase===phase&&!m.s.failure;i++)m.advance(tick,neutral())
      assert.equal(m.s.phase,next,label+' '+m.s.failure)
      assert(!m.autoPlay&&!m.s.hold,label)
    }
})
