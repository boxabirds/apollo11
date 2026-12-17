import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {GET} from '../src/flight/transfer.ts'
import type {State} from '../src/flight/state.ts'
import {Mission} from '../src/flight/mission.ts'
import {tasks,taskOf,placeOf,hatchOut,quietCabin,unbelted} from '../src/world/cabinActivity.ts'
import {CoastCrew,couchX} from '../src/world/coastCrew.ts'
import {solvePose,type Pose} from '../src/world/body.ts'
import {M,V} from '../src/gpu/geometry.ts'
import {at,faults,hms,inside,inPanel,watch} from './cabinWatch.ts'

// Columbia's cabin is drawn in these phases of the coasts (cabin.ts inCabin).
const phaseAt=(t:number):State['phase']=>t<GET.loi?'outward':t<GET.undock?'orbit':t<GET.discard?'link':t<GET.tei?'tei':'inward'
const coasts:[number,number][]=[[at(5,0),GET.loi-1900],[GET.loi+700,GET.undock-60],[GET.dock+120,GET.sm-1900]]
const roles=['CDR','LMP','CMP']

test('every task has a source with a time, and no man has two tasks at once',()=>{
  for(const k of tasks){
    assert(k.from<k.to,k.what)
    assert(/\d{3}:\d\d|PAO|index|journal note/.test(k.source),k.what)
  }
  for(const r of [0,1,2]){
    const own=tasks.filter(k=>k.role===r).sort((a,b)=>a.from-b.from)
    for(let i=1;i<own.length;i++)assert(own[i].from>=own[i-1].to,roles[r]+' '+own[i].what)
  }
})

test('the crew are where the Flight Journal puts them',()=>{
  const s=(t:number)=>({...new Mission('easy').s,time:t,phase:phaseAt(t)}) as State
  const where=(r:0|1|2,t:number)=>placeOf(r,t,quietCabin(s(t)),unbelted(s(t)))
  const expect:[0|1|2,string,string][]=[
    [2,'007:00:00','leb'],[1,'010:40:00','window'],[2,'010:42:19','console'],[0,'018:00:00','sleep'],
    [1,'034:20:41','console'],[2,'035:35:00','leb'],[1,'056:30:00','eagle'],[0,'056:30:00','eagle'],[2,'056:30:00','loose'],
    [2,'082:43:31','leb'],[1,'082:00:00','eagle'],[2,'097:34:47','tunnel'],[2,'097:45:00','hatch'],
    [0,'097:35:00','eagle'],[1,'097:35:00','eagle'],[1,'097:10:00','loose'],[2,'129:05:27','tunnel'],
    [0,'130:00:00','loose'],[2,'155:50:04','console'],[1,'155:47:03','console'],[0,'165:00:00','sleep']]
  for(const [r,get,place] of expect){
    const [h,m,sec]=get.split(':').map(Number)
    assert.equal(where(r,at(h,m,sec)),place,roles[r]+' at '+get)
  }
  // The forward hatch is out for each visit to Eagle and back in between.
  for(const [get,out] of [['055:30:00',true],['060:00:00',false],['082:00:00',true],['090:00:00',false],['097:00:00',true],['098:00:00',false],['129:00:00',true],['130:00:00',false]] as const){
    const [h,m]=get.split(':').map(Number)
    assert.equal(hatchOut(at(h,m)),out,get)
  }
})

test('on every coast, ten seconds at a time, each man is drawn inside the cabin unless he is in Eagle',()=>{
  const gaps:string[]=[]
  for(const [from,to] of coasts){
    let open:string|undefined
    for(const {t,crew} of watch(phaseAt,from,to,10,10))for(const r of [0,1,2]){
      const man=crew[r]
      if(man)for(const p of man.marks)if(!inside(p)||inPanel(p)){gaps.push(`${hms(t)} ${roles[r]} at ${p.toArray().map(v=>v.toFixed(2))}`);break}
      const reason=taskOf(r as 0|1|2,t)?.place==='eagle'
      const key=roles[r]
      if(!man&&!reason&&open!==key){gaps.push(`${hms(t)} ${key} not drawn, no reason`);open=key}
      if(man&&open===key)open=undefined
    }
  }
  assert.deepEqual(gaps.slice(0,12),[],gaps.length+' faults')
})

test('every change of place is a movement at a human pace, and nobody leaves but up the tunnel',()=>{
  // Two minutes at the flight clock's own speed after each task begins and ends.
  const times=[...new Set(tasks.flatMap(k=>[k.from,k.to]))].filter(t=>coasts.some(([a,b])=>t>a&&t<b)).sort((a,b)=>a-b)
  const list:string[]=[]
  // Ninety seconds after going to Eagle a man is out of the cabin until he comes back.
  const settled=90
  for(const t of times){
    const seen=watch(phaseAt,t-5,t+120)
    list.push(...faults(seen))
    for(const {t:now,crew} of seen)for(const r of [0,1,2] as const){
      const k=taskOf(r,now)
      if(k?.place==='eagle'&&now-k.from>settled&&crew[r]&&crew[r]!.pelvis.y<2.18)list.push(`${hms(now)} ${roles[r]} in the cabin while in Eagle`)
    }
  }
  assert.deepEqual(list.slice(0,12),[],list.length+' faults')
})

test('the forward hatch moves only in a man\'s hands, which meet its rim',()=>{
  const rim=[V(.2,2.15,.34),V(-.2,2.15,.34)],reach=.02 // m: a glove on the rim, as for other holds
  for(const k of tasks.filter(k=>k.place==='hatch')){
    const crew=new CoastCrew(),s={...new Mission('easy').s,phase:phaseAt(k.from)} as State
    let clock=0,last:number|undefined,moved=0
    for(let t=k.from-30;t<k.from+180;t+=.1){
      s.time=t;crew.update(s,clock+=.1)
      if(last!==undefined&&crew.hatch!==last){
        moved++
        assert(crew.men[k.role].ready,'held at '+hms(t))
        const seat=crew.roles.indexOf(k.role),offset=crew.hatchOffset()
        const p=solvePose(M(couchX[seat],0,0),{step:0,eva:false,move:0,seated:true,drift:crew.drift(seat)} as Pose,clock)
        p.limbs.forEach((l,i)=>{
          const glove=V().setFromMatrixPosition(l.glove),hold=rim[i].clone().add(offset)
          assert(glove.distanceTo(hold)<reach+crew.men[k.role].pose.wander*2,k.what+' glove '+i+' at '+hms(t))
        })
      }
      last=crew.hatch
    }
    assert(moved>0,k.what)
    assert.equal(Math.round(crew.hatch),Number(hatchOut(k.to)),k.what)
  }
})
