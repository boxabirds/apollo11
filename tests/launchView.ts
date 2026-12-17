import {Mission} from '../src/flight/mission.ts'
import {Frame} from '../src/gpu/geometry.ts'
import {World} from '../src/world/world.ts'

// The default outside camera through the launch, in site axes, and the foot
// of the first-stage engines. The packer of the launch smoke judges the
// cloud from here (scripts/launch-smoke-pack.py) and the tests hold it to that.
export type View={t:number,eye:number[],forward:number[],fov:number,engines:number[]}
const aspect=1.6
const tidy=(v:{toArray():number[]})=>v.toArray().map(x=>+x.toFixed(3))
export function launchView(from:number,to:number,step:number):View[]{
  if(!globalThis.GPUBufferUsage)Object.assign(globalThis,{GPUBufferUsage:{INDEX:16,VERTEX:32,COPY_DST:8}})
  const device={createBuffer:({size}:GPUBufferDescriptor)=>({getMappedRange:()=>new ArrayBuffer(size),unmap(){}})}
  const w=new World(device as unknown as GPUDevice)
  w.shake=false
  const f=new Frame(new Map()),m=Mission.start('count','easy'),out:View[]=[]
  for(let k=0;from+k*step<=to+1e-6;k++){
    const t=+(from+k*step).toFixed(3)
    while(m.s.time<t-1e-9&&!m.s.failure){
      if(m.s.hold)m.act()
      m.step(Math.min(1/60,t-m.s.time))
    }
    f.reset();w.reset();w.draw(f,m.s,aspect,0)
    const toSite=f.cloud!.matrix.clone().invert()
    const engines=f.cam.eye.clone()
    if(f.params[143]>0)engines.set(f.params[140],f.params[141],f.params[142]).applyMatrix4(toSite)
    else engines.set(0,0,0)
    out.push({t,eye:tidy(f.cam.eye.clone().applyMatrix4(toSite)),forward:tidy(f.cam.forward.clone().transformDirection(toSite)),fov:f.cam.fov,engines:tidy(engines)})
  }
  return out
}
