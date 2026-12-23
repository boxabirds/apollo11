import table from '../data/radioRank.json'
import lengths from '../data/radioLengths.json'
import type {Line} from '../flight/state.ts'

/* Who speaks next on the radio. Present passes hours in minutes, so calls that were far apart come close together.
 * - A call on the air is heard to its end. Only a call that belongs to what is seen at that moment ("now") may cut
 *   it, and only when it ranks higher.
 * - A call that has to wait follows in the next silence. More important calls go first.
 * - An answer comes straight after its question, and goes with it if the question goes.
 * - A waiting call is dropped when it no longer makes sense: a later call has overtaken it ("until"), or it has
 *   waited too long.
 * The rank of every call, with the reason, is in src/data/radioRank.json. The rules know no times of the flight. */
const order=['routine','flight','famous','safety'] as const
type Rule={rank:typeof order[number],why:string,answers?:string,until?:string[],
  /** Belongs to what is seen at that moment. */
  now?:boolean,
  /** Seconds of listening it may wait, when not `patience`. */
  wait?:number}
const rules=table as Record<Line,Rule>
/** Seconds of listening after which a waiting call is no longer worth hearing (a choice, not a measurement). */
export const patience=10
export type Waiting={line:Line,tape?:Line,
  /** When it began to wait, on the clock of the sound. */
  asked?:number,
  /** Where to go on in a call that was broken off for a remark. */
  offset?:number}

/** Seconds that a caption needs to be read (a choice, not a measurement). */
export const readingTime=(words:string)=>Math.min(7,Math.max(3.4,words.length*.066))
/** Seconds that a call takes when nothing can be heard: the length of its recording, or the time to read it. */
export function spokenTime({file,words}:{file?:string,words:string}){
  const known=lengths as Record<string,number>
  return file&&(known[file]??known['radio/'+file.slice(file.lastIndexOf('/')+1)])||readingTime(words)
}
const key=(c:Waiting):Line=>c.tape??c.line
export const ruleOf=(c:Waiting)=>rules[key(c)]
const rank=(c:Waiting)=>order.indexOf(ruleOf(c).rank)
const answers=(c:Waiting,question?:Waiting)=>!!question&&ruleOf(c).answers===key(question)
/** Whether a remark must leave this call alone. */
export const protectedCall=(c:Waiting)=>rank(c)>=order.indexOf('famous')||!!ruleOf(c).now
/** Whether everything else on the radio stops for this call. */
export const silences=(c:Waiting)=>ruleOf(c).rank==='safety'
/** Whether `next` cuts the call on the air. */
export const cuts=(next:Waiting,current:Waiting)=>!!ruleOf(next).now&&rank(next)>rank(current)

/** Puts a call in its place among those that wait. */
export function enqueue<T extends Waiting>(queue:T[],call:T,current?:Waiting){
  const question=queue.findIndex(q=>answers(call,q))
  let at=queue.length
  if(question>=0)at=question+1
  else if(answers(call,current)||ruleOf(call).now)at=0
  else{
    // An answer that waits behind its question counts as much as the question.
    let weight=0
    for(let i=0;i<queue.length;i++){
      const before=i?queue[i-1]:current
      weight=answers(queue[i],before)?Math.max(rank(queue[i]),i?weight:rank(before!)):rank(queue[i])
      if(queue[i].offset===undefined&&rank(call)>weight){at=i;break}
    }
  }
  queue.splice(at,0,call)
}
/** Leaves out some waiting calls, and the answers to them. */
export function without<T extends Waiting>(queue:T[],gone:(call:T)=>boolean){
  const left:T[]=[]
  let lost:T|undefined
  for(const call of queue){
    if(gone(call)||answers(call,lost))lost=call
    else left.push(call)
  }
  return left
}
/** What still makes sense once `next` is said. */
export const overtaken=<T extends Waiting>(queue:T[],next:Waiting)=>without(queue,c=>!!ruleOf(c).until?.includes(key(next)))
/** What is still worth hearing at `now`. An answer does not grow old while its question waits. */
export const fresh=<T extends Waiting>(queue:T[],now:number)=>without(queue,c=>
  c.offset===undefined&&c.asked!==undefined&&!queue.some(q=>answers(c,q))&&now-c.asked>(ruleOf(c).wait??patience))
/** A question has been heard: its answer begins to wait now. */
export function heardOut(queue:Waiting[],question:Waiting,now:number){
  for(const c of queue)if(answers(c,question))c.asked=now
}
