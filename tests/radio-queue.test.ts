import {test} from 'node:test'
import assert from 'node:assert/strict'
import {listen,name,fate,table,type Heard} from './radioRun.ts'
import {enqueue,fresh,overtaken,cuts,heardOut,without,patience,type Waiting} from '../src/sound/radioQueue.ts'
import ranking from '../src/data/radioRank.json'
import radio from '../src/data/radio.json'
import archive from '../src/data/archive.json'
import lengths from '../src/data/radioLengths.json'
import {measure} from '../scripts/radio-lengths.ts'
import type {Line} from '../src/flight/state.ts'
import type {Mission} from '../src/flight/mission.ts'

type Rule={rank:string,why:string,answers?:string,until?:string[],now?:boolean,wait?:number}
const ranks=ranking as Record<string,Rule>
const call=(line:string,asked=0):Waiting=>({line:line as Line,asked})
const lines=(queue:Waiting[])=>queue.map(c=>c.line)
const slack=.1 // s, the mixer looks at the silent clock every four pictures
const heardFrom=20 // s of viewing: the alarm is on the radio and its answer waits

/** What must hold for any flight at any pace. `blackout`: a call that the loss of the radio link may end. */
function check(heard:Heard[],blackout=''){
  const all='\n'+table(heard)
  const aired=heard.filter(h=>h.from!==undefined).sort((a,b)=>a.from!-b.from!)
  aired.forEach((h,i)=>{
    const next=aired[i+1],rule=ranks[name(h)]
    if(next)assert.ok(next.from!>=h.from!+h.played-slack,name(next)+' speaks over '+name(h)+all)
    assert.equal(h.caption,h.from,'the words of '+name(h)+' come with its sound')
    // An answer follows its question with nothing between them that was asked for later.
    const question=rule.answers&&aired.findIndex(q=>name(q)===rule.answers)
    if(typeof question==='number'&&question>=0)for(const between of aired.slice(question+1,i))
      assert.ok(between.asked<=h.asked,name(between)+' stands between '+rule.answers+' and '+name(h)+all)
    for(const later of rule.until??[]){
      const l=heard.find(x=>name(x)===later)
      if(l&&l.asked>=h.asked)assert.ok(h.from!<=l.asked+slack,name(h)+' came after '+later+all)
    }
  })
  for(const h of heard)if(ranks[name(h)].rank==='famous'&&name(h)!==blackout)assert.equal(fate(h),'heard',name(h)+all)
}
const find=(heard:Heard[],line:string)=>heard.find(h=>name(h)===line)!

for(const authentic of [true,false])test('from the hatch to the ship nothing on the radio is cut or lost in Present, with '+(authentic?'tapes':'game voices'),async()=>{
  const {heard,m}=await listen('hatch',{authentic})
  assert.equal(m.s.phase,'complete')
  assert.ok(heard.length>60)
  // The game voice's words before the blackout are longer than the tape, and the blackout itself ends them.
  const blackout=authentic?'':'entry'
  check(heard,blackout)
  assert.deepEqual(heard.filter(h=>fate(h)!=='heard'&&name(h)!==blackout).map(h=>name(h)+' '+fate(h)),[])
})
test('in the descent both answers of Houston and the whole 1201 exchange are heard, in the order of the record',async()=>{
  const {heard}=await listen('pdi',{to:'eva'})
  const order=['alarm','goalarm','throttle','approachMoon','alarm1201','alarm1202','terminal','hundred']
  const aired=heard.filter(h=>order.includes(name(h))).sort((a,b)=>a.from!-b.from!)
  assert.deepEqual(aired.map(name),order)
  assert.ok(aired.every(h=>fate(h)==='heard'))
  // No later than the record has it: Aldrin's "400 feet" is at 102:43:26.
  assert.ok(find(heard,'terminal').fromMet!<102*3600+43*60+26)
})
for(const most of [1,3])test('the same rules hold when the alarms and the approach are given more time, at '+most+' times speed',async()=>{
  const slow=(m:Mission)=>['brake','approach','final'].includes(m.s.phase)&&m.s.time>102*3600+38*60?most:Infinity
  const {heard}=await listen('pdi',{to:'landed',pace:slow})
  check(heard)
  assert.deepEqual(heard.filter(h=>fate(h)!=='heard').map(name),[])
  if(most===1)assert.ok(find(heard,'goalarm').from!-find(heard,'goalarm').asked<.1,'in real time the answer does not wait')
})
test('every call has a rank and a reason, and the rules name real calls',()=>{
  const known=new Set([...Object.keys(radio),...Object.keys(archive)])
  assert.deepEqual([...known].filter(k=>!ranks[k]),[])
  for(const [line,r] of Object.entries(ranks)){
    assert.ok(known.has(line),line)
    assert.ok(['routine','flight','famous','safety'].includes(r.rank)&&r.why.length>5,line)
    for(const other of [...r.until??[],...r.answers?[r.answers]:[]])assert.ok(known.has(other)&&other!==line,line+' names '+other)
  }
})
test('the more important call goes first, and an answer stays with its question',()=>{
  const queue:Waiting[]=[]
  for(const line of ['throttle','fixed','alarm','goalarm'])enqueue(queue,call(line))
  assert.deepEqual(lines(queue),['alarm','goalarm','throttle','fixed'])
  const behind:Waiting[]=[call('throttle')]
  enqueue(behind,call('goalarm'),call('alarm'))
  enqueue(behind,call('approachMoon'),call('alarm'))
  assert.deepEqual(lines(behind),['goalarm','approachMoon','throttle'])
  // A call broken off for a remark goes on before anything new.
  const parked:Waiting[]=[{...call('outside'),offset:2}]
  enqueue(parked,call('desolation'))
  assert.deepEqual(lines(parked),['outside','desolation'])
})
test('a waiting call is dropped when it no longer makes sense, and its answer with it',()=>{
  assert.deepEqual(lines(overtaken([call('terminal'),call('base')],call('hundred'))),['base'])
  assert.deepEqual(lines(without([call('alarm'),call('goalarm'),call('throttle')],c=>c.line==='alarm')),['throttle'])
  assert.deepEqual(lines(fresh([call('throttle'),call('radar',5)],patience+1)),['radar'])
  const queue=[call('goalarm')]
  heardOut(queue,call('alarm'),20)
  assert.deepEqual(lines(fresh(queue,20+patience)),['goalarm'])
})
test('only what belongs to the moment cuts a call, and never a famous one',()=>{
  assert.ok(cuts(call('landed'),call('dust')))
  assert.ok(!cuts(call('low'),call('alarm1201')))
  assert.ok(!cuts(call('terminal'),call('alarm1201')))
  assert.ok(!cuts(call('alarm'),call('radar')))
})
for(const authentic of [true,false])test('with the sound off the words follow the same rules: none is lost or taken away early, with '+(authentic?'tapes':'game voices'),async()=>{
  const {heard}=await listen('hatch',{authentic,silent:true})
  const blackout=authentic?'':'entry'
  check(heard,blackout)
  assert.deepEqual(heard.filter(h=>fate(h)!=='heard'&&name(h)!==blackout).map(h=>name(h)+' '+fate(h)),[])
})
test('with the sound off the descent shows its calls in the same order as they are heard',async()=>{
  const order=async(silent:boolean)=>(await listen('pdi',{to:'eva',silent})).heard.sort((a,b)=>a.from!-b.from!).map(name)
  assert.deepEqual(await order(true),await order(false))
})
test('when the sound comes on in the middle, what still waits is heard and nothing old piles up',async()=>{
  const {heard}=await listen('pdi',{to:'landed',silent:heardFrom})
  const later=heard.filter(h=>h.from!>=heardFrom)
  assert.ok(later.length>8)
  check(later)
  assert.ok(heard.every(h=>h.from!==undefined&&h.from-h.asked<=patience+1),table(heard))
})
test('the lengths on file are those of the recordings',()=>assert.deepEqual(lengths,measure()))
