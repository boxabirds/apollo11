// What the work on the Moon leaves behind: every live object and mechanism at
// each change of job, one line each, to compare two versions with diff.
// node --import tsx scripts/walk-outcomes.ts > FILE
import {watch,type Still} from '../tests/jointTrace.ts'

const near=.1,deep=4 // m or units, levels
const passing=/^(time|last|speed|velocity|clear|motor|stance|arm|palm|wrist|grip|walls|goal|elapsed|release|target|active|joints|joint|spec|material|parts|body|mounts|drop|flight|maxError)/
const seen=new Set<object>()
function put(out:Map<string,string>,path:string,v:unknown,depth=0){
  if(v==null||typeof v==='function'||typeof v==='string')return
  if(typeof v==='boolean'){out.set(path,String(v));return}
  if(typeof v==='number'){out.set(path,(Math.round(v/near)*near).toFixed(1));return}
  const o=v as Record<string,unknown>
  if(seen.has(o)||depth>deep)return
  seen.add(o)
  if('isMatrix4' in o){out.set(path,(o.elements as number[]).slice(12,15).map(x=>(Math.round(x/near)*near).toFixed(1)).join());return}
  if('isVector3' in o)return
  for(const k of Object.keys(o))if(!passing.test(k))put(out,path+'.'+k,o[k],depth+1)
}
type Bench={items:Map<string,{frame:unknown,stand?:{key:string}}>,mechanisms:Map<string,unknown>}
function report(s:Still,label:string){
  const bench=s.world.equipment as unknown as Bench,out=new Map<string,string>()
  seen.clear()
  for(const [k,item] of bench.items){put(out,'item '+k,item.frame);out.set('item '+k+' on',item.stand?.key??'-')}
  // Cloth is thousands of points, and no two runs fold it alike.
  for(const [k,m] of bench.mechanisms)if(!/cloth/.test(k))put(out,'work '+k,m)
  for(const [k,v] of [...out].sort())console.log('after '+label+' | '+k+' | '+v)
}
let last:Still|undefined
for await(const s of watch()){
  if(last&&s.label!==last.label)report(s,last.label)
  last=s
}
if(last)report(last,last.label)
console.log('done')
