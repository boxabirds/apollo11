// Independent surface checks for the two adjacent loops on the SEQ bay.
// The first belongs to the insulating blanket. The second pulls the door.
// All distances are measured in metres in the hardware's current frame.
import {V} from '../src/gpu/geometry.ts'
import {origin,pos} from '../src/world/fieldKit.ts'
import {boxMargin} from './contact-mesh.mjs'

export function doorContact(part,count,bay,glove,bound,attachment=.077,bar=.08){
  const hand=origin(glove),local=V()
  const number=count('seqStripe'),web=[]
  // The two sides of the lanyard are the first white and striped runs.
  // The other white spans suspend the experiment packages.
  for(const id of ['seqStripe','seqTape'])for(let i=0;i<number;i++){
    const frame=part(id,i)
    const length=origin(frame).distanceTo(pos(frame,0,1,0))
    if(!length||hand.distanceTo(pos(frame,0,.5,0))>.308+length*.5)continue
    web.push({matrix:frame.clone().invert().multiply(bay),length,striped:id==='seqStripe'})
  }
  const flap=part('seqBlanket'),handle=part('seqDoorLoop')
  const cover=hand.distanceTo(pos(flap,-.096,0,.07))<.487?flap.clone().invert().multiply(bay):null
  const loop=hand.distanceTo(origin(handle))<.387?handle.clone().invert().multiply(bay):null
  if(!web.length&&!cover&&!loop)return
  return p=>{
    if(cover){
      const q=local.copy(p).applyMatrix4(cover)
      // A conservative outer bound contains the corrugations and lining.
      bound('glove vs cover',boxMargin(q,-.0965,0,.028,.0965,.1715,.0098))
      const x=Math.abs(q.x+.106),y=q.y+.108,z=q.z-.137
      bound('glove vs cover bar',Math.max(x-bar,Math.hypot(y,z)-.009))
      const dx=bar-attachment,dz=.091
      const u=Math.max(0,Math.min(1,((x-attachment)*dx+(z+dz)*dz)/(dx*dx+dz*dz)))
      bound('glove vs cover ties',Math.hypot(x-attachment-u*dx,y,z+dz*(1-u))-.007)
    }
    if(loop){
      const q=local.copy(p).applyMatrix4(loop),x=Math.abs(q.x)
      const radial=Math.hypot(q.y,q.z)
      bound('glove vs sewn pull',Math.max(x-.094,radial-.0104))
      bound('glove vs sewn cuff',Math.max(Math.abs(x-.084)-.01,radial-.0114))
    }
    for(const {matrix,length,striped} of web){
      const q=local.copy(p).applyMatrix4(matrix)
      // Span geometry scales from 0 to 1. Convert the axial margin
      // back to metres before comparing against transverse distances.
      const d=Math.max(Math.abs(q.x)-.011,(Math.abs(q.y-.5)-.5)*length,Math.abs(q.z)-(striped?.002:.001))
      bound(striped?'glove vs striped tape':'glove vs white tape',d)
    }
  }
}
