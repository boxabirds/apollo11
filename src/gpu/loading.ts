import {browser} from './adapter.ts'

/** The device refused the memory or the graphics chip the game needs. */
export class DeviceTooSmall extends Error{
  constructor(readonly cause='Graphics memory'){super(cause)}
}
/** The memory of a buffer made with mappedAtCreation. Safari returns an empty
 * range, or refuses it, when it has none left or its graphics process stopped. */
export function mappedRange(b:GPUBuffer,size:number){
  let range:ArrayBuffer|undefined
  try{range=b.getMappedRange()}catch{/* Reported below. */}
  if(!range||range.byteLength<size)throw new DeviceTooSmall()
  return range
}
export const isPhone=()=>matchMedia('(pointer: coarse)').matches

/** What the player reads when the game cannot go on. */
export function plainFailure(e:unknown,phone:boolean){
  const message=e instanceof Error?e.message:String(e)
  const cause=e instanceof DeviceTooSmall?e.cause:e instanceof RangeError&&/memory|allocat/i.test(message)?'Memory':''
  // Each browser has its own words for a connection that dropped.
  if(e instanceof TypeError&&/fetch|load failed|network/i.test(message))return 'The download was interrupted. Check your connection, then reload the page.'
  if(!cause)return message
  return (phone?'Apollo 11 doesn’t run on this device. Please try it on a desktop computer.':
    'The game could not get enough graphics memory. Close other tabs and apps, then reload the page.')+' ('+cause+' · '+browser()+')'
}

// Unpacked by the browser, before our own unpacking. scripts/check-loading.mjs
// compares both with what a load really fetches.
const MB=1e6
export const loadBytes={phone:111*MB,desktop:128*MB}
const almost=99
export class Loading{
  private received=0
  percent=0
  changed?:()=>void
  constructor(readonly expected:number){}
  add(bytes:number){
    this.received+=bytes
    const percent=Math.min(almost,Math.floor(100*this.received/this.expected))
    if(percent===this.percent)return
    this.percent=percent
    this.changed?.()
  }
  get bytes(){return this.received}
}
export const loading=new Loading(typeof matchMedia==='function'&&isPhone()?loadBytes.phone:loadBytes.desktop)

/** The same response, reporting its bytes as they arrive. */
export function counted(response:Response,add:(bytes:number)=>void){
  if(!response.ok||!response.body)return response
  const body=response.body.pipeThrough(new TransformStream<Uint8Array<ArrayBuffer>,Uint8Array<ArrayBuffer>>({
    transform(chunk,out){add(chunk.byteLength);out.enqueue(chunk)}
  }))
  return new Response(body,{status:response.status,headers:response.headers})
}
