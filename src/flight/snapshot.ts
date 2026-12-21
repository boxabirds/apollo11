import type {Perspective} from './practice.ts'
import type {Print,State} from './state.ts'

export type FlightPoint={s:State,checkpoint:State,practice?:State[],rate?:number,fast?:boolean,accum?:number}
export type Save=FlightPoint&{session?:string,returnView?:Perspective,origin?:FlightPoint,frozen?:boolean,paused?:'jump'|'restored'}

// The active flight, retry checkpoint and two return states can contain
// four separate copies of a long walk. Pool complete blocks of settled
// contacts in one atomic save. The current, unfinished block stays plain
// JSON, as do old records that predate contact mechanics.
const blockSize=24
// The array index is serialized. Append new contact kinds at the end.
const kinds=['step','launch','landing','placement','scuff'] as const
const basic=['x','z','yaw','time','impact','foot','crew','impression'] as const
const impulse=['touch','vx','vz','down','dx','dz','sink','load','normalImpulse','shearImpulse','work'] as const
const stride=(basic.length+1+impulse.length)*8
type StoredState=State&{printBlocks?:number[],printOffset?:number}
type Snapshot=Save&{sole64?:string[]}

// Assigned impression numbers seal contacts for the rest of a walk.
// Weak keys allow abandoned branches and earlier flights to be collected.
const cache=new WeakMap<Print,{last:Print,data:string}>()
function encode(records:Print[],start:number){
  const first=records[start],last=records[start+blockSize-1]
  const prior=cache.get(first)
  if(prior?.last===last)return prior.data
  const data=new DataView(new ArrayBuffer(stride*blockSize))
  let offset=0
  const write=(v:number)=>{data.setFloat64(offset,v,true);offset+=8}
  for(let n=start;n<start+blockSize;n++){
    const mark=records[n],c=mark.contact
    if(!c||mark.impression===undefined||Object.keys(mark).length!==basic.length+1||
      Object.keys(c).length!==impulse.length+1||!kinds.includes(c.kind))return
    for(const key of basic)write(mark[key]!)
    write(kinds.indexOf(c.kind))
    for(const key of impulse)write(c[key])
  }
  const bytes=btoa(String.fromCharCode(...new Uint8Array(data.buffer)))
  cache.set(first,{last,data:bytes})
  return bytes
}
function decode(encoded:string):Print[]{
  const bytes=Uint8Array.from(atob(encoded),ch=>ch.charCodeAt(0))
  if(bytes.length!==blockSize*stride)throw Error('Truncated footprint data')
  const data=new DataView(bytes.buffer)
  let offset=0
  const read=()=>{const x=data.getFloat64(offset,true);offset+=8;return x}
  return Array.from({length:blockSize},()=>{
    const p={} as Print
    for(const k of basic)p[k]=read()
    const kind=kinds[read()]
    if(!kind)throw Error('Unrecognized foot contact')
    const c={kind} as NonNullable<Print['contact']>
    for(const k of impulse)c[k]=read()
    p.contact=c
    return p
  })
}

export function packSave(value:Save):Snapshot{
  const index=new Map<string,number>()
  function reduce(s:State):StoredState{
    const a=s.astronaut,marks=a.prints
    if(!marks||marks.length<blockSize)return s
    const printBlocks=[]
    let start=0,end=0
    for(let i=0;i+blockSize<=marks.length;i+=blockSize){
      const bytes=encode(marks,i)
      if(!bytes){
        if(printBlocks.length)break
        start=i+blockSize
        continue
      }
      end=i+blockSize
      if(!index.has(bytes))index.set(bytes,index.size)
      printBlocks.push(index.get(bytes)!)
    }
    if(!end)return s
    const tail=marks.slice(0,start).concat(marks.slice(end))
    return {...s,astronaut:{...a,prints:tail},printBlocks,printOffset:start}
  }
  function point<T extends FlightPoint>(p:T):T{
    return {...p,s:reduce(p.s),checkpoint:reduce(p.checkpoint)}
  }
  const save:Snapshot=point(value)
  if(value.origin)save.origin=point(value.origin)
  if(index.size)save.sole64=Array.from(index.keys())
  return save
}

// Only call on a fresh parse. Reconstruct each list with independent
// contact records so restoring a checkpoint cannot edit the return point.
export function unpackSave(saved:Snapshot):Save{
  const blocks=saved.sole64
  if(!blocks)return saved
  for(const point of [saved,saved.origin]){
    if(!point)continue
    for(const s of [point.s,point.checkpoint] as StoredState[]){
      if(!s.printBlocks)continue
      const {prints}=s.astronaut,start=s.printOffset??0
      const marked=s.printBlocks.flatMap(id=>decode(blocks[id]))
      s.astronaut.prints=prints.slice(0,start).concat(marked,prints.slice(start))
      delete s.printBlocks
      delete s.printOffset
    }
  }
  delete saved.sole64
  return saved
}
