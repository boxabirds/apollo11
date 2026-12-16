import assert from 'node:assert/strict'
import {Box3,Ray,Triangle,type Matrix4,type Vector3} from 'three'
import {smooth} from '../src/flight/math.ts'
import {M,V,child} from '../src/gpu/geometry.ts'
import {PressureCover} from '../src/cloth/cover.ts'
import {SightMesh} from './sight-line.ts'
import type {Skeleton} from '../src/world/body.ts'
import type {handControls} from '../src/world/lmCabin.ts'

type Face={a:Vector3,b:Vector3,c:Vector3,box:Box3}
type Tree={box:Box3,faces:Face[]}|{box:Box3,left:Tree,right:Tree}
function divide(faces:Face[]):Tree{
  const box=faces.reduce((b,t)=>b.union(t.box),new Box3())
  if(faces.length<15)return {box,faces}
  const s=box.getSize(V()),axis=s.x>s.y&&s.x>s.z?'x':s.y>s.z?'y':'z'
  const split=faces.length>>1
  faces.sort((a,b)=>a.box.min[axis]+a.box.max[axis]-b.box.min[axis]-b.box.max[axis])
  return {box,left:divide(faces.slice(0,split)),right:divide(faces.slice(split))}
}

// Use the shipped positions and the original triangle indices. Both
// directions matter when a thin object passes between sampled vertices.
export function hull(s:SightMesh){
  const faces:Face[]=[]
  s.forEachFace((a,b,c)=>faces.push({a,b,c,box:new Box3().setFromPoints([a,b,c])}))
  const tree=divide(faces)
  const hit=V(),ray=new Ray(),box=new Box3()
  function pierces(a:Vector3,b:Vector3,x:Vector3,y:Vector3,z:Vector3){
    ray.origin.copy(a)
    ray.direction.copy(b).sub(a)
    const len=ray.direction.length()
    if(!len)return false
    ray.direction.divideScalar(len)
    return ray.intersectTriangle(x,y,z,false,hit)&&hit.distanceTo(a)<len-1e-8
  }
  function crossing(a:Vector3,b:Vector3,c:Vector3,node:Tree):boolean{
    if(!node.box.intersectsBox(box))return false
    if(!('faces' in node))return crossing(a,b,c,node.left)||crossing(a,b,c,node.right)
    for(const {a:x,b:y,c:z,box:bounds} of node.faces){
      if(!bounds.intersectsBox(box))continue
      if(pierces(a,b,x,y,z)||pierces(b,c,x,y,z)||pierces(c,a,x,y,z)||
        pierces(x,y,a,b,c)||pierces(y,z,a,b,c)||pierces(z,x,a,b,c))return true
    }
    return false
  }
  function sees(node:Tree):boolean{
    if(!ray.intersectsBox(node.box))return false
    if(!('faces' in node))return sees(node.left)||sees(node.right)
    return node.faces.some(({a,b,c})=>ray.intersectTriangle(a,b,c,false,hit))
  }
  function clear(model:SightMesh,pose:Matrix4){
    const a=V(),b=V(),c=V()
    model.forEachFace((x,y,z)=>{
      a.copy(x).applyMatrix4(pose);b.copy(y).applyMatrix4(pose);c.copy(z).applyMatrix4(pose)
      box.makeEmpty().expandByPoint(a).expandByPoint(b).expandByPoint(c)
      if(crossing(a,b,c,tree))
        assert.fail(model.name+' crosses '+s.name+' at '+hit.toArray().map(v=>v.toFixed(4)))
    })
  }
  return {shape:s,clear,blocks(eye:Vector3,direction:Vector3){ray.set(eye,direction);return sees(tree)}}
}

const models=new Map<string,SightMesh>()
export function model(name:string){
  if(!models.has(name))models.set(name,SightMesh.read(name))
  return models.get(name)!
}

export const cabin=['cabinLM','lmFront','consoleLM'].map(name=>hull(model(name)))
const gloves=['lmStickGlove','lmThrottleGlove'].map(name=>hull(model(name)))
const torso=hull(model('torso'))
const handles=new Map(['lmLever','lmThrottle','lmStick','lmGimbal'].map(name=>[name,hull(model(name))]))

export type Controls=ReturnType<typeof handControls>
export const reflected=(h:Skeleton['limbs'][number])=>h.glove.clone().scale(V(-h.k,1,1))

// Compare the four finger pads and the opposed thumb with the real
// tapered handle. Check the closest glove vertex to a triangle in
// each band. A rendered contact zone can lie between two vertices.
export function pads(rig:Skeleton,controls:Controls){
  return rig.limbs.map((hand,j)=>{
    const part=model(j?'lmThrottle':'lmStick')
    const m=reflected(hand).invert().multiply(j?controls.left:controls.stick)
    const faces:{tri:Triangle,box:Box3}[]=[]
    part.forEachFace((a,b,c)=>{
      const tri=new Triangle(a,b,c).clone()
      for(const p of [tri.a,tri.b,tri.c])p.applyMatrix4(m)
      faces.push({tri,box:new Box3().setFromPoints([tri.a,tri.b,tri.c])})
    })
    const closest=V(),d=[1,1,1,1,1]
    for(const p of gloves[j].shape.points){
      const i=p.z>.045&&p.y>-.082?4:p.y>-.097?5:p.x<-.026?0:p.x<0?1:p.x<.026?2:3
      if(i===5)continue
      for(const {tri,box} of faces)if(box.distanceToPoint(p)<d[i])
        d[i]=Math.min(d[i],tri.closestPointToPoint(p,closest).distanceTo(p))
    }
    return d
  })
}

export class CabinClearance {
  readonly fabric=new PressureCover()
  readonly bladder=SightMesh.read('arm')
  readonly rest=model('arm').points
  readonly sleeve=new SightMesh('cover',this.fabric.w,this.fabric.pattern.indices)
  check(rig:Skeleton,controls:Controls,frame:Matrix4,dt:number,force:number){
    this.fabric.update(rig,false,dt,force,undefined,frame)
    this.sleeve.points.forEach((p,i)=>p.fromArray(this.fabric.p,3*i).applyMatrix4(rig.chest))
    this.sleeve.refit()
    const local=rig.chest.clone().invert()
    const clear=(part:SightMesh,m:Matrix4)=>{
      for(const wall of cabin)wall.clear(part,m)
    }
    clear(this.sleeve,M())
    clear(torso.shape,rig.chest)
    const ring=child(rig.chest,0,.624,0)
    clear(model('pressureHelmet'),ring);clear(model('bubble'),ring)
    for(const [j,h] of rig.limbs.entries()){
      const g=reflected(h),glove=gloves[j]
      const cuff=model('lmCuff')
      // Replay the IVA (101) elbow blend in surface.wgsl.
      const flex=h.arm.flex,cs=Math.cos(flex),sn=Math.sin(flex)
      this.bladder.points.forEach((p,i)=>{
        p.copy(this.rest[i])
        const y=p.y+.286735,z=p.z,t=smooth(-.079,.079,-y)
        p.y+=t*((cs-1)*y-sn*z);p.z+=t*(sn*y+(cs-1)*z)
      })
      clear(this.bladder,h.arm.upper)
      clear(glove.shape,g);clear(cuff,h.wrist)
      torso.clear(glove.shape,local.clone().multiply(g))
      torso.clear(cuff,local.clone().multiply(h.wrist))
      const parts:[string,Matrix4][]=j?
        [['lmLever',controls.shaft],['lmThrottle',controls.left]]:
        [['lmStick',controls.stick],['lmGimbal',controls.gimbal]]
      for(const [name,m]of parts){
        const piece=model(name)
        clear(piece,m)
        glove.clear(piece,g.clone().invert().multiply(m))
        torso.clear(piece,local.clone().multiply(m))
        const handle=handles.get(name)!,inverse=m.clone().invert()
        handle.clear(cuff,inverse.clone().multiply(h.wrist))
        handle.clear(this.sleeve,inverse)
      }
    }
  }
}
