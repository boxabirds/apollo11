import {test} from 'node:test'
import assert from 'node:assert/strict'
import {job} from '../src/flight/jobs.ts'
import {openDelay,returnAt} from '../src/flight/bulk.ts'
import {cameraWork} from '../src/world/cameraWork.ts'
import {stationWork} from '../src/world/stationWork.ts'
import {caseHinges} from '../src/world/caseHinges.ts'
import {Bench} from '../src/world/handling.ts'
import {makeWalk,walkUntil} from './evaHands.ts'

test('two gloves raise the blanket, two more lower the table and then let go',async()=>{
  const step=makeWalk(),one=new Bench()
  const used=[false,false],released=[false,false]
  await walkUntil(340,s=>{
    const a=s.astronaut,t=a.workAt
    if(a.work!==job.station||a.staging||!t||t>4.26&&t<7.5||t>12.4)return
    const {f,hands,bench,space}=step(s)
    const {roll,table}=stationWork(bench,s,f,hands,space)!
    const index=t<7?0:1
    const guide=index?table:roll
    if(guide.q>.05&&guide.q<.95){
      assert.deepEqual(guide.active,index?[2,3]:[0,1])
      used[index]=true
    }
    if(index?t>12:t>=4.21){
      assert.equal(guide.q,1)
      assert.equal(guide.active.length,0)
      released[index]=true
    }
    if(index===0){
      hands[0]!.limbs[1].holding=false
      one.begin(s)
      const failed=stationWork(one,s,f,hands,space)!
      assert.equal(failed.roll.q,0)
    }
  },12)
  assert.ok(used.every(Boolean)&&released.every(Boolean))
})

test('each sample case needs both cam levers, two loaded straps to lift, and both cams back to seal',async()=>{
  const step=makeWalk(),one=new Bench()
  const opened=new Set<number>(),sealed=new Set<number>(),missed=new Set<number>()
  await walkUntil(1952,s=>{
    const a=s.astronaut,t=a.workAt
    if(a.staging)return
    const pilot=a.boxPrep!=null&&a.boxPrep>=0&&a.boxPrep<6
    const bulk=a.work===job.bulk&&t>returnAt+openDelay+1.6
    const last=a.work===job.seal&&t>4.2&&t<9.4
    if(!bulk&&!pilot&&!last)return
    const {f,hands,bench,space,crew}=step(s)
    stationWork(bench,s,f,hands,space)
    cameraWork(bench,s,f,crew,hands,space)
    const index=Number(bulk)
    const b=caseHinges(bench,s,f,hands,space)![index]
    if(b.lid.q>.03)assert.ok(b.lever.every(g=>g.q>.97),'lid against cam '+a.work+' '+t)
    if(b.lid.q===b.limit)opened.add(index)
    if(opened.has(index)&&b.lid.q===0&&b.lever.every(g=>g.q===0))sealed.add(index)
    if(last)return
    hands[pilot?1:0]!.limbs[1].holding=false
    one.begin(s)
    const locked=caseHinges(one,s,f,hands,space)![index]
    if(locked.lever[0].q===1&&locked.lever[1].q===0)missed.add(index)
    assert.equal(locked.lid.q,0,'one strap alone lifted a loaded lid')
  },12)
  assert.equal(opened.size,2)
  assert.equal(sealed.size,2)
  assert.equal(missed.size,2)
})
