// Replay the flight's own rehearsal through the two complete rigs at 60 Hz.
// Run from the project root after a build.
// node --import tsx scripts/check-science-grips.mjs [--sweep | 111:02:45 ...] [--misses]
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Mission} from '../src/flight/mission.ts'
import {neutral} from '../src/flight/state.ts'
import {job} from '../src/flight/jobs.ts'
import {FlightArchive} from '../src/flight/seek.ts'
import {installRehearsal,unpackRehearsal} from '../src/flight/rehearsal.ts'
import {approach} from '../src/world/approachWork.ts'
import {FlagWork} from '../src/world/flagWork.ts'
import {LooseScene} from '../src/world/loose.ts'
import {surfaceWork} from '../src/world/surfaceWork.ts'
import {makeWalk} from '../tests/evaHands.ts'

const html=readFileSync('dist/index.html','utf8')
const path=html.match(/content="(assets\/rehearsal-[^"]+\.bin)"/)?.[1]
assert(path,'Build the game in this tree before checking time links')
const rep=unpackRehearsal(gunzipSync(readFileSync('dist/'+path)).toString())
const dt=1/60
const round=t=>Math.round(t*1000)/1000
const labels=['tip laser','tip seismic']

async function check(start,miss=-1){
  assert(/^\d{3}:\d{2}:\d{2}$/.test(start),'Expected mission time in hhh:mm:ss')
  const time=start.split(':').reduce((n,s)=>n*60+Number(s),0)
  const walk=makeWalk() // loads the terrain used to validate the rehearsal
  installRehearsal(rep)
  const m=new Mission('easy')
  const sought=new FlightArchive(rep.clock).seek(time,'easy','us',Infinity).next()
  assert(sought.done)
  m.s=sought.value
  m.setAutoPlay(true)
  m.rate=1
  const a=m.s.astronaut
  assert(a.work===job.reflector&&!a.staging&&a.workAt<22,'Choose a time during the science deployment before both pallets are down')
  const scene=new LooseScene(),staffWork=new FlagWork()
  await scene.prepare()
  assert(scene.contact,'Rapier did not load')
  const grip=[null,null],seat=[null,null]
  let bench,warm=0,steps=0
  const step=s=>{
    scene.begin(s)
    const frame=walk(s)
    const {f,space,field,crew,hands}=frame
    bench=frame.bench
    const t=s.astronaut.workAt
    // Fault injection at the contact boundary. Leave the reach and the
    // mission untouched so a clock-driven lowering would still be caught.
    if(miss===0&&t>=15)hands[0].limbs[0].holding=false
    if(miss===1&&t>=18.06)hands[1].limbs[0].holding=false
    surfaceWork({equipment:bench,hands:space,staffWork},s,f,field,crew[0],hands,scene.contact)
    scene.end(hands.flatMap(h=>h?.limbs.map(l=>l.sole)??[]))
    for(const [i,label] of labels.entries()){
      const unit=bench.get(label)
      if(!unit)continue
      if(unit.held)grip[i]??=round(t)
      if(unit.seated)seat[i]??=round(t)
      if(i===miss)assert.equal(unit.travel,0,start+' moved without the required grip on '+label)
    }
  }
  try{
    for(const prior of approach(m.s)){step(prior);warm++}
    if(warm){bench.resume(m.s);scene.resume(m.s)}
    while(a.workAt<22.16){
      assert(steps++<60*90&&a.work===job.reflector,'Did not complete the science interval at '+start)
      m.advance(dt,neutral())
      step(m.s)
    }
    for(const [i,label] of labels.entries()){
      const unit=bench.get(label)
      assert(unit,'Missing mechanism for '+label)
      assert.equal(unit.seated,i!==miss,start+' final position of '+label)
      if(i!==miss)assert(grip[i]!==null&&seat[i]>=grip[i],start+' missing grip before seating '+label)
    }
    console.log(JSON.stringify({start,miss:labels[miss]??null,warm,steps,grip,seat}))
  }finally{scene.world?.free()}
}

const args=process.argv.slice(2)
const sweep=['110:59:34','110:59:55','111:00:27','111:00:52','111:01:28','111:01:56',
  '111:02:25','111:02:37','111:02:45','111:02:52','111:03:06','111:03:11',
  ...[16,22,28,34,37,39,41,43,45,47,49,51,52,53,54,55,56,57,58,59].map(s=>'111:03:'+s),
  ...[0,1,2,3,5,9,17,24,29,36].map(s=>'111:04:'+String(s).padStart(2,'0'))]
const starts=args.includes('--sweep')?sweep:args.filter(x=>x!=='--misses')
for(const start of starts.length?starts:['111:02:45'])await check(start)
if(args.includes('--misses'))for(const i of [0,1])await check('111:03:20',i)
