import {test} from 'node:test'
import assert from 'node:assert/strict'
import {play,type Run} from './cameraTrace.ts'
import {MotionMeter} from './cameraMotion.ts'

// The Director's outside camera in screen time: no cut, no snap of the head,
// and no string of halts. Views from a seat, passes through a window and the
// maps have their own moves (windowFlight.ts, chart.ts) and are left out.
export const snap=9 // rad/s², change of turn rate. A cut measures hundreds.
export const shove=80 // subject distances per second², change of travel. The cut measured 592
// Of the same unit, for the shots of the walk. They used to leap in places, where the
// operator can only follow: off the cutter just before the first blow, past the turning
// pilot with the lens against the bit, to a dead stop with the magazine that fell (31 to
// 36), and with the ring of the hook line as he let it drop (116). The rest stays below 21.
const jolt=25
const still=.03,moving=.15 // of the same units per second
const restSeconds=1
const hz=60
export function watch(run:Run){
  const meter=new MotionMeter(),speeds:number[]=[]
  let clear=0,twist=0,push=0,where='',pushed=''
  for(const q of play({...run,hz})){
    const m=meter.add(q)
    clear=q.inside||q.map?0:clear+1
    // The meter looks back over a few frames, all of them outside.
    if(!m||clear<8){speeds.push(NaN);continue}
    if(m.twist>twist){twist=m.twist;where=q.wall.toFixed(2)+' s '+q.phase+' '+q.label}
    if(m.push>push){push=m.push;pushed=q.wall.toFixed(2)+' s '+q.phase+' '+q.label}
    speeds.push(m.speed)
  }
  let halts=0
  const peak=(a:number,b:number)=>speeds.slice(Math.max(0,a),b).reduce((x,v)=>v>x?v:x,0)
  for(let i=1;i<speeds.length;i++)if(speeds[i]<still&&speeds[i-1]>=still){
    let j=i;while(speeds[j]<still)j++
    if(j<speeds.length&&(j-i)/hz<restSeconds&&Math.min(peak(i-hz,i),peak(j,j+hz))>moving)halts++
  }
  return {twist,push,halts,where,pushed}
}
/** Part of the walk, on the usual clock unless it says so. The camera-flow-*.test.ts files together
 * play all of it, in parts so that no file runs long. */
export const part=(name:string,run:Omit<Run,'start'>,most=jolt)=>test(name+': no cut, no snap and no jolt',()=>{
  const r=watch({start:'eva',...run})
  assert(r.twist<snap,'turn changes at '+r.twist.toFixed(1)+' rad/s² at '+r.where)
  assert(r.push<most,'travel changes at '+r.push.toFixed(1)+'/s² at '+r.pushed)
})
