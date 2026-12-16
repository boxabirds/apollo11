import {Matrix4,Quaternion,Vector3} from 'three'
import {supportDrop} from '../flight/bulk.ts'
import {samplerSeconds} from '../flight/fieldwork.ts'
import {MOON_G} from '../flight/dynamics.ts'
import {clamp} from '../flight/math.ts'
import {radius,separateFraction} from './loads.ts'

// Packed path. Times are integer solver ticks, lengths are signed
// 1/4096 m. Bit 15 marks a collision-free interval in a gravity frame.
// Each orientation is an independently renormalised unit quaternion.
export const magic=0x34514d44,unit=4096,header=24,keyBytes=12
export const bulkBegin=7.264,pouchBegin=samplerSeconds(8.115)
export type Track={
  kind:number;carried:boolean;site:number;early:boolean
  mass:number;r:number;seat:number;first:number;last:number;middle:number;caught:number;splitOff:number
  nominal:Vector3;initial:Quaternion
}
export type Clips={
  data:DataView;bulk:Track[][];early:Track[][];byKind:Track[][][];x:number;z:number
  bulkHz:number;earlyHz:number
}
const point=(d:DataView,o:number,p:Vector3)=>p.set(d.getInt16(o,true)/unit,d.getInt16(o+2,true)/unit,d.getInt16(o+4,true)/unit)
const angle=(d:DataView,o:number,q:Quaternion)=>q.set(d.getInt8(o),d.getInt8(o+1),d.getInt8(o+2),d.getInt8(o+3)).normalize()
export function readSamples(bin:ArrayBuffer):Clips{
  const d=new DataView(bin)
  if(d.getUint32(0,true)!==magic)throw new Error('Invalid scoop data')
  const n=d.getUint32(4,true),bulkHz=d.getUint16(8,true),earlyHz=d.getUint16(10,true)
  const x=d.getFloat32(12,true),z=d.getFloat32(16,true)
  const bulk:Track[][]=[],early:Track[][]=[]
  let i=20
  for(let j=0;j<n;j++){
    const flag=d.getUint8(i),site=d.getUint8(i+1)
    const count=d.getUint16(i+2,true),mass=d.getFloat32(i+4,true)
    const first=i+header,last=first+(count-1)*keyBytes,middle=first+d.getUint16(i+8,true)*keyBytes
    const seat=flag&4&&!(flag&8)?supportDrop(site,bulkBegin+stamp(d,last)/bulkHz):0
    const t={kind:flag&3,seat,carried:!!(flag&4),early:!!(flag&8),site,mass,r:radius(mass),first,last,middle,
      splitOff:d.getUint16(i+22,true),caught:d.getUint16(i+20,true),nominal:point(d,i+10,new Vector3()),initial:angle(d,i+16,new Quaternion())}
    if(!(count>0&&mass>0&&middle<=last+keyBytes&&last+keyBytes<=bin.byteLength&&site<(t.early?5:22)))throw new Error('Malformed sample track')
    ;((t.early?early:bulk)[site]??=[]).push(t)
    i=last+keyBytes
  }
  if(i!==bin.byteLength||bulk.length!==22||early.length!==5||!bulkHz||!earlyHz||
    [...bulk,...early].some(group=>!group?.length))throw new Error('Incomplete scoop data')
  const byKind=bulk.map(items=>[0,1,2,3].map(kind=>items.filter(p=>p.kind===kind)))
  return {data:d,x,z,bulk,early,byKind,bulkHz,earlyHz}
}
export let cache:Clips|undefined
export function installSamples(bin:ArrayBuffer){cache=readSamples(bin)}
const p=new Vector3(),q=new Vector3(),a=new Quaternion(),b=new Quaternion()
const stamp=(d:DataView,i:number)=>d.getUint16(i,true)&32767
export function ticks(clips:Clips,early:boolean,time:number){
  return early?(time-pouchBegin)*clips.earlyHz:(time-bulkBegin)*clips.bulkHz
}
export function started(d:DataView,body:Track,k:number){return k>=stamp(d,body.first)}
// The parent owns the mass up to the same tick that frees its grains.
export function massAt(clip:Clips,p:Track,k:number){
  if(p.kind===3&&!started(clip.data,p,k))return 0
  return p.splitOff!==65535&&k<p.splitOff?p.mass/(1-separateFraction):p.mass
}
export function poured(d:DataView,body:Track,k:number){return body.middle<=body.last&&k>=stamp(d,body.middle)}
export function finished(d:DataView,body:Track,k:number){return k>=stamp(d,body.last)}
export function readKey(d:DataView,index:number,m:Matrix4){
  return m.makeRotationFromQuaternion(angle(d,index+8,a)).setPosition(point(d,index+2,p))
}
/** No integration depends on the display rate. Evaluate collisions on
 * the recorded contact clock, including the kinematic change of basis
 * from scoop to stationary receiver during the pre-tip command hold. */
export function pose(clips:Clips,body:Track,k:number,out:Matrix4){
  const d=clips.data
  let lo=body.first,hi=body.last
  if(k<=stamp(d,lo))return readKey(d,lo,out)
  if(k>=stamp(d,hi))return readKey(d,hi,out)
  while(hi-lo>keyBytes){
    const mid=lo+Math.floor((hi-lo)/(2*keyBytes))*keyBytes
    if(stamp(d,mid)>k)hi=mid
    else lo=mid
  }
  const t0=stamp(d,lo),t1=stamp(d,hi)
  const u=clamp((k-t0)/(t1-t0))
  point(d,lo+2,p).lerp(point(d,hi+2,q),u)
  if(d.getUint16(lo,true)&32768){
    const hz=body.early?clips.earlyHz:clips.bulkHz
    p.y+=.5*MOON_G*(k-t0)*(t1-k)/(hz*hz)
  }
  angle(d,lo+8,a).slerp(angle(d,hi+8,b),u)
  return out.makeRotationFromQuaternion(a).setPosition(p)
}
