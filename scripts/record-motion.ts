// Records both men's joints over the moonwalk for scripts/measure-motion.ts.
// node --import tsx scripts/record-motion.ts OUT [hz|uneven] [from s] [to s] [clock]
// Without a GPU. `from` and `to` are seconds on the crew's own clock (s.age).
import {createWriteStream} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {watch,joints} from '../tests/jointTrace.ts'
import {trial} from '../src/flight/trueClock.ts'
import {neutral,type State} from '../src/flight/state.ts'

const [out,mode='60',from='0',to='99999',clock='']=process.argv.slice(2)
// A busy display: mostly 60 Hz, some long frames and a few short ones.
const uneven=[16.7,16.7,16.7,33.3,16.7,8.4,16.7,16.7,25,16.7].map(ms=>ms/1000)
const frame=mode==='uneven'?(i:number)=>uneven[i%uneven.length]:1/Number(mode)
trial.on=clock==='clock'
let start:State|undefined
if(Number(from)>0){
  const m=Mission.start('eva','easy')
  m.setAutoPlay(true)
  while(m.s.phase==='eva'&&m.s.age<Number(from))m.advance(1/60,neutral())
  start=m.s
}
const file=createWriteStream(out)
const r=(x:number)=>Math.round(x*1e6)/1e6
let n=0
const begun=Date.now()
for await(const s of watch({frame,trueClock:trial.on,from:start,until:s=>s.age>=Number(to)})){
  const d=s.state.descent
  const line={w:r(s.wall),t:r(s.time),a:r(s.age),r:r(s.rate),l:s.label,k:r(s.state.astronaut.workAt),men:s.men.map(m=>m&&{
    p:m.points.flatMap(p=>[r(p.x-d.x),r(p.y),r(p.z-d.z)]),g:m.gloves.flatMap(q=>q.toArray().map(r)),c:m.chest.toArray().map(r),
    aim:[m.pose.right,m.pose.left].map(p=>p?[r(p.x-d.x),r(p.y),r(p.z-d.z)]:0),
    axis:[m.pose.rightAxis,m.pose.leftAxis].map(p=>p?[r(p.x),r(p.y),r(p.z)]:0),
    reach:[m.pose.reachRight??1,m.pose.reachLeft??1].map(r),grip:[m.pose.gripRight??-1,m.pose.gripLeft??-1].map(r)
  })}
  if(!file.write(JSON.stringify(line)+'\n'))await new Promise(go=>file.once('drain',go))
  if(!(++n%3600))console.log(n,s.label,s.age.toFixed(0),((Date.now()-begun)/1000).toFixed(0)+' s')
}
file.end()
console.log('done',n,((Date.now()-begun)/1000).toFixed(0)+' s')
