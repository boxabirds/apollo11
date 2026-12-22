import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {neutral} from '../src/flight/state.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {signedGET} from '../src/flight/missionTime.ts'
import {angle} from '../src/flight/math.ts'
import {canChangeWalker,chooseWalker,walksPilot} from '../src/flight/crewWalk.ts'
import {fieldGuide} from '../src/flight/fieldwork.ts'
import {job} from '../src/flight/jobs.ts'
import {advance,cue,onTrueClock,shots,trial} from '../src/flight/trueClock.ts'
import {pilotSalute} from '../src/flight/ceremony.ts'
import {saluteTime,scuffPose} from '../src/flight/mobility.ts'
import {beforeCut,pullAside} from '../src/flight/cableSnags.ts'
import {bulkCount,firstCut,cycle,returnAt,sealBulk,bulkMass,startBulk} from '../src/flight/bulk.ts'
setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)

const frame=1/60
// Fastest walk on the scripted routes of this job, m/s, and a turn or a
// hop measured over a single step.
const fastest=1.6
const onTime=12 // s: they answer Houston before they set off
// Longest the watched astronaut may stand still in a slow shot, s on screen.
const longestStill=2.5

test('a task cannot pass a recorded time early, and is not hurried when late',()=>{
  const beats=[[2,100],[4,110]] as const
  assert.equal(advance(beats,1.99,50,.1),2)
  assert.equal(advance(beats,2,99,.1),2)
  assert.equal(advance(beats,2,100,.1),2.1)
  assert.equal(advance(beats,3,200,.1),3.1)
})
test('the bulk sample runs on one clock with both men at their recorded places',()=>{
  trial.on=true
  try{
    const m=Mission.field('bulk','easy'),s=m.s,a=s.astronaut
    m.autoPlay=true
    const seen:Record<string,number>={},note=(k:string,yes:boolean)=>{if(yes)seen[k]??=s.time}
    let real=0,wall=0,screen:Record<string,number>={}
    const still={commander:0,pilot:0},idle:string[]=[]
    let shown=''
    for(;s.phase==='eva'&&a.done<job.bulk&&wall<900&&!s.failure;wall+=frame){
      const before={t:s.time,age:s.age,x:a.x,z:a.z,px:a.partnerX,pz:a.partnerZ,on:onTrueClock(a),w:a.workAt,scoop:a.wire?.scoop??0,turn:a.partnerAngle}
      m.advance(frame,neutral())
      if(!before.on||!onTrueClock(a))continue
      const dt=s.age-before.age
      real+=dt
      assert(Math.abs(s.time-before.t-dt)<1e-6,'clock and men part at '+signedGET(s.time))
      const lead=Math.hypot(a.x-before.x,a.z-before.z),pilot=Math.hypot(a.partnerX-before.px,a.partnerZ-before.pz)
      assert(lead<=fastest*dt+.002,'commander jumps '+lead.toFixed(3)+' m at '+signedGET(s.time))
      assert(pilot<=fastest*dt+.002,'pilot jumps '+pilot.toFixed(3)+' m at '+signedGET(s.time))
      // Whoever the Director watches in real time is doing something. Only the
      // call from the President is a time to stand still.
      const q=shots.findLast(q=>s.time>=q.from)!,why=q.why,stage=a.mobility?.stage,e=a.errand
      const busy={commander:lead/dt>.05||a.workAt!==before.w||(a.wire?.scoop??0)!==before.scoop,
        pilot:pilot/dt>.05||Math.abs(angle(a.partnerAngle-before.turn))/dt>.1||!!a.partnerJump||!!e&&e.t>0&&(e.leg>=11&&e.leg<=16&&!!a.pilotCamera||stage==='scuff'&&!!scuffPose(a))}
      if(shown!==why){still.commander=still.pilot=0;shown=why}
      for(const who of ['commander','pilot'] as const)still[who]=busy[who]?0:still[who]+frame
      const watched=q.framing==='task'?'commander':q.framing==='pilot'?'pilot':undefined
      if(watched&&q.rate<=3&&stage!=='call'&&still[watched]>longestStill){idle.push(watched+' at '+signedGET(s.time,false)+' in '+why);still[watched]=0}
      screen[why]=(screen[why]??0)+frame
      // The Director is there when the new thing happens.
      if(a.partnerJump)assert.match(why,/hop/,'he hops during '+why)
      note('hop',!!a.partnerJump);note('call',a.mobility?.stage==='call');note('salute',stage==='call'&&pilotSalute(saluteTime(a))>.1);note('scuff',a.mobility?.stage==='scuff')
      note('snag',a.workAt>=beforeCut);note('clear',(a.wire?.scoop??0)>=pullAside)
      note('first cut',a.workAt>firstCut);note('camera',a.errand?.leg===11&&a.errand.t>0)
      note('print',a.errand?.leg===13&&a.errand.t>0);note('panorama',a.errand?.leg===30&&a.errand.t>0)
      note('strut',a.errand?.leg===33&&a.errand.t>0)
      note('last cut',a.workAt>firstCut+(bulkCount-1)*cycle);note('packing',a.workAt>returnAt);note('seal',a.workAt>sealBulk)
    }
    if(process.env.SHOW){
      for(const [k,t] of Object.entries(seen))console.log(k.padEnd(12),signedGET(t,false))
      for(const [k,t] of Object.entries(screen))console.log(t.toFixed(1).padStart(6),k)
      console.log('screen',Object.values(screen).reduce((x,y)=>x+y,0).toFixed(0),'real',real.toFixed(0),'end',signedGET(s.time),s.failure)
    }
    assert.equal(s.failure,'');assert.equal(a.done,job.bulk)
    assert(Math.abs(a.bulkMass-bulkMass)<1e-6,'every scoop is weighed once')
    assert.deepEqual(idle,[],'the camera watches somebody doing nothing')
    assert(Math.abs(seen.hop-shots.find(q=>/hop/.test(q.why))!.from)<2,'the hop starts with its shot')
    for(const [k,at] of [['call',cue.toFlag],['salute',cue.salute],['scuff',cue.callEnd],['first cut',cue.firstCut],['seal',cue.seal]] as const)
      assert(Math.abs(seen[k]-at)<onTime,k+' at '+signedGET(seen[k])+', recorded '+signedGET(at))
    // The walk to each place takes a while: arrive within half a minute.
    for(const [k,at] of [['camera',cue.camera],['print',cue.print],['panorama',cue.panorama],['strut',cue.strut]] as const)
      assert(Math.abs(seen[k]-at)<30,k+' at '+signedGET(seen[k])+', recorded '+signedGET(at))
  }finally{trial.on=false}
})

test('a player at the prompts, a save and a resume keep the one clock and finish the sample',()=>{
  trial.on=true
  let m:Mission
  try{
    m=Mission.field('bulk','easy');m.autoPlay=false;m.act()
    for(let i=0;i<600&&!onTrueClock(m.s.astronaut);i++)m.step(frame)
  }finally{trial.on=false}
  assert(onTrueClock(m.s.astronaut))
  let saved=false,holds=0
  for(let i=0;i<200*60*20&&m.s.astronaut.done<job.bulk&&!m.s.failure;i++){
    const s=m.s,a=s.astronaut
    if(s.hold){holds++;m.act()}
    if(!saved&&a.workAt>200){
      // The job keeps its clock after a reload without the switch.
      saved=true
      const next=new Mission('easy');next.s=structuredClone(s);m=next
      continue
    }
    const t=s.time,age=s.age,on=onTrueClock(a)
    m.step(1/60)
    if(on&&onTrueClock(m.s.astronaut)&&!m.s.hold)assert(Math.abs(m.s.time-t-(m.s.age-age))<1e-6)
  }
  assert(saved);assert(holds>=4,'the player is asked at the scoop and the box: '+holds)
  assert.equal(m!.s.failure,'');assert.equal(m!.s.astronaut.done,job.bulk)
  assert(Math.abs(m!.s.astronaut.bulkMass-bulkMass)<1e-6)
})

test('the player can take the pilot in the middle of the job: the clock never stops, joint work waits, the crew catches up',()=>{
  trial.on=true
  let m:Mission
  try{
    m=Mission.field('bulk','easy');m.autoPlay=false;m.act()
    for(let i=0;i<600&&!onTrueClock(m.s.astronaut);i++)m.step(frame)
  }finally{trial.on=false}
  assert(onTrueClock(m.s.astronaut))
  const s=m.s,a=s.astronaut,free=neutral(),east={...neutral(),z:-1,yaw:.6}
  const go=(until:()=>boolean,input=free,limit=900)=>{
    for(let i=0;i<limit*60&&!until()&&!s.failure;i++){
      if(s.hold)m.act()
      const t=s.time,age=s.age,on=onTrueClock(a)
      m.step(frame,input)
      if(on&&onTrueClock(a)&&!s.hold)assert(Math.abs(s.time-t-(s.age-age))<1e-6)
    }
    assert(until(),'stuck at '+signedGET(s.time)+' '+a.mobility?.stage)
  }
  go(()=>s.time>=cue.trial+30)
  assert(canChangeWalker(s));assert(chooseWalker(s,'pilot'));go(()=>walksPilot(a),free,5)
  assert.equal(m.speedFactor,1,'real time while the player has him')
  const x=a.partnerX,z=a.partnerZ
  go(()=>Math.hypot(a.partnerX-x,a.partnerZ-z)>4,east,60)
  // Houston asks for both men, and waits.
  go(()=>s.time>=cue.call+90)
  assert.equal(a.mobility?.stage,'trial');assert(a.lag>60)
  assert.match(fieldGuide(s)[1],/they will wait/)
  const heard=(line:string)=>s.log.filter(e=>e.line===line).length
  assert.equal(heard('president'),0,'the President speaks to an empty picture')
  chooseWalker(s,'commander')
  go(()=>a.mobility?.stage==='call',free,60);go(()=>a.mobility?.stage==='collect',free,600)
  assert.equal(heard('president'),1);assert.equal(heard('honor'),1)
  const most=a.lag
  go(()=>a.workAt>startBulk+3*cycle)
  // Now during the trips: the commander goes on collecting without him.
  assert(chooseWalker(s,'pilot'));go(()=>walksPilot(a),free,5)
  const scoops=a.bulkMass;go(()=>false||a.bulkMass>scoops+1,east,120)
  chooseWalker(s,'commander')
  go(()=>a.done===job.bulk,free,1200)
  assert(a.lag<.25*most,'made up '+(most-a.lag).toFixed(0)+' of '+most.toFixed(0)+' s')
  assert(Math.abs(a.bulkMass-bulkMass)<1e-6);assert.equal(s.failure,'')
})
