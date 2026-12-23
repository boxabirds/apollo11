import './domShim.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4,Quaternion,Vector3} from 'three'
import {Mission} from '../src/flight/mission.ts'
import {neutral} from '../src/flight/state.ts'
import {Frame,type Mesh} from '../src/gpu/geometry.ts'
import {World} from '../src/world/world.ts'
import {unitCase} from '../src/data/oxygenUnit.ts'
import {armLevel} from '../src/world/access.ts'
import {heldAt,suitHosePaths} from '../src/world/oxygenUnit.ts'
import type {Skeleton} from '../src/world/body.ts'

// The oxygen units as they are drawn: the real world, the real walk and the real solver.
if(!globalThis.GPUBufferUsage)Object.assign(globalThis,{GPUBufferUsage:{INDEX:16,VERTEX:32,COPY_DST:8}})
const device={createBuffer:({size}:GPUBufferDescriptor)=>({getMappedRange:()=>new ArrayBuffer(size),unmap(){}})} as unknown as GPUDevice
const mesh={} as Mesh
class AnyMesh extends Map<string,Mesh>{override get(){return mesh}}
type Seen={t:number,dt:number,p:number,units:Matrix4[],rigs:Skeleton[]}
const ahead=new Vector3(-1,0,0),side=new Vector3(0,0,1)

class Walk{
  readonly mission=Mission.start('arm','easy')
  readonly world=new World(device)
  readonly frame=new Frame(new AnyMesh())
  t=0
  async ready(){this.world.reset();await this.world.loose.prepare();return this}
  private age=0
  draw():Seen{
    const f=this.frame,s=this.mission.s,units:Matrix4[]=[]
    // Rates are over the crew's own clock: the walk advances in its steps, not in frames.
    const dt=s.age-this.age
    this.age=s.age
    f.reset();f.clock=this.t
    const draw=f.draw.bind(f)
    f.draw=((id:string,m:Matrix4,...rest:[])=>{if(id==='airUnit')units.push(m.clone());return draw(id,m,...rest)}) as typeof f.draw
    this.world.draw(f,s,1.6,this.t,1)
    f.draw=draw
    const crew=this.world.padCrew as unknown as Record<'helper'|'suitTech',{skeleton:Skeleton}>
    return {t:this.t,dt,p:s.armPosition,units,rigs:[this.world.crew[0].skeleton!,this.world.crew[2].skeleton!,crew.suitTech.skeleton,crew.helper.skeleton]}
  }
  step(dt:number,walk:boolean){
    this.t+=dt
    this.mission.advance(dt,{...neutral(),z:walk?1:0})
    return this.draw()
  }
  run(seconds:number,walk:boolean,dt=()=>1/60){
    const out:Seen[]=[]
    for(const end=this.t+seconds;this.t<end;)out.push(this.step(dt(),walk))
    return out
  }
}
const bar=(m:Matrix4)=>new Vector3().setFromMatrixPosition(m)
/** Lean of the case along a level direction, rad: how far its foot is ahead of its bar. */
const lean=(m:Matrix4,way:Vector3)=>Math.asin(-new Vector3(0,1,0).transformDirection(m).dot(way))
const deg=180/Math.PI
// A box that swings about its handle, worked out here from its size alone.
const arm=unitCase.drop+(unitCase.height**2+unitCase.depth**2)/12/unitCase.drop
const period=2*Math.PI*Math.sqrt(arm/9.807)

test('the case lags when he sets off, swings on when he stops, and settles with the period of a pendulum of its length',async()=>{
  const w=await new Walk().ready()
  const rest=w.run(2,false).at(-1)!
  for(const m of rest.units.slice(0,3))assert(Math.abs(lean(m,ahead))*deg<2,'not plumb at rest '+lean(m,ahead)*deg)
  const off=w.run(.5,true).map(v=>lean(v.units[0],ahead)*deg)
  assert(Math.min(...off)<-4,'no lag: '+Math.min(...off))
  w.run(5,true)
  const stop=w.run(8,false)
  const from=stop.findIndex((v,i)=>i>0&&bar(v.units[0]).distanceTo(bar(stop[i-1].units[0]))<.0005)
  const swing=stop.slice(from).map(v=>({t:v.t,a:lean(v.units[0],ahead)*deg}))
  assert(Math.max(...stop.map(v=>lean(v.units[0],ahead)*deg))>4,'no swing on')
  const crossings=swing.flatMap((v,i)=>i&&swing[i-1].a*v.a<0?[v.t]:[])
  assert(crossings.length>=3,'crossings '+crossings.length)
  const measured=crossings[2]-crossings[0]
  assert(Math.abs(measured/period-1)<.08,'period '+measured+' for '+period)
  assert(Math.abs(swing.at(-1)!.a)<.5,'does not settle: '+swing.at(-1)!.a)
  // A steady walk leaves it swinging a little, never wildly.
})
test('through the whole walk the bar is in a shut fist, and nothing jumps or shakes at uneven frame times',async()=>{
  const w=await new Walk().ready()
  let i=0
  const uneven=()=>[1/60,1/60,1/50,1/75,1/60,1/90,1/45,1/60,1/120][i++%9]
  const seen=[...w.run(1,false,uneven),...w.run(20,true,uneven)].filter(v=>v.units.length>=3)
  assert(seen.at(-1)!.p>15,'did not get there')
  for(const id of [0,1,2]){
    let turn=new Vector3(),last=seen[0]
    for(const v of seen.slice(1)){
      if(!v.dt)continue
      const q=new Quaternion().setFromRotationMatrix(v.units[id]),q0=new Quaternion().setFromRotationMatrix(last.units[id])
      const d=q.multiply(q0.invert()),k=2*Math.sign(d.w)/v.dt,spin=new Vector3(d.x,d.y,d.z).multiplyScalar(k)
      // Gravity and the hand turn it by some 30 rad/s² each. A push from a knee may add twice that, a rigid blow 300.
      if(last!==seen[0]){
        const change=spin.distanceTo(turn)/v.dt
        assert(change<120,'unit '+id+' shakes at '+v.p.toFixed(2)+': '+change.toFixed(0)+' rad/s²')
      }
      turn=spin
      const speed=bar(v.units[id]).distanceTo(bar(last.units[id]))/v.dt
      assert(speed<2.6,'unit '+id+' jumps at '+v.p.toFixed(2)+': '+speed.toFixed(2)+' m/s')
      for(const way of [ahead,side])assert(Math.abs(lean(v.units[id],way))*deg<32,'unit '+id+' swings wildly at '+v.p.toFixed(2)+': '+lean(v.units[id],way)*deg)
      last=v
    }
  }
})
test('a pause, a jump in time and a fast clock leave the case hanging sensibly from his hand',async()=>{
  const w=await new Walk().ready()
  w.run(1,false);const moving=w.run(3,true).at(-1)!
  const held=w.draw().units[0],again=w.draw().units[0]
  assert(bar(held).distanceTo(bar(moving.units[0]))<.01)
  assert(new Quaternion().setFromRotationMatrix(held).angleTo(new Quaternion().setFromRotationMatrix(again))<1e-6,'moves in a pause')
  for(const at of [2,9,13.9,15]){
    w.mission.s=structuredClone(w.mission.s);w.mission.s.armPosition=at;w.mission.s.armSpeed=0
    const m=w.draw().units[0]
    assert(Math.abs(lean(m,ahead))*deg<1&&Math.abs(lean(m,side))*deg<1,'not plumb after a jump to '+at)
    for(const v of w.run(1,false))assert(Math.abs(lean(v.units[0],ahead))*deg<20)
  }
  w.mission.s=structuredClone(w.mission.s);w.mission.s.armPosition=0
  for(const v of w.run(12,true,()=>.25))for(const m of v.units.slice(0,3))
    assert(Math.abs(lean(m,ahead))*deg<25,'at a fast clock '+lean(m,ahead)*deg)
})
test('wherever he stops on the way in and sets off again, his knee does not throw the case up',async()=>{
  const w=await new Walk().ready()
  for(const at of [11,12.2,12.5,13]){
    w.mission.s=structuredClone(w.mission.s);w.mission.s.armPosition=at;w.mission.s.armSpeed=0
    w.run(.7,false)
    for(const v of w.run((14.2-at)/.8,true)){
      const tip=Math.acos(new Vector3(0,1,0).transformDirection(v.units[0]).y)*deg
      assert(tip<40,'from '+at+' it tips '+tip.toFixed(0)+' degrees at '+v.p.toFixed(2))
    }
  }
})
test('the bar stays in the fist, the case keeps out of the legs, and the hoses go round both',async()=>{
  const w=await new Walk().ready()
  const cloth=.06,thigh=.128 // m: the give of the layers, and the outside of a leg
  for(const v of [...w.run(1,true),...w.run(2,false),...w.run(12,true)]){
    if(v.units.length<3)continue
    for(const [id,k] of [[0,1],[1,-1],[2,-1]]){
      const m=v.units[id],rig=v.rigs[id],inside=m.clone().invert()
      if(v.p<13)assert(heldAt(rig,k).distanceTo(bar(m))<.002,'bar out of the fist of '+id+' at '+v.p)
      const depth=(p:Vector3)=>{
        const q=p.clone().applyMatrix4(inside)
        return Math.min(unitCase.width/2-Math.abs(q.x),unitCase.depth/2-Math.abs(q.z),unitCase.height/2-Math.abs(q.y+unitCase.drop))
      }
      // True distance from a point to the case, so that a corner counts as far as it is.
      const gap=(p:Vector3)=>{
        const q=p.clone().applyMatrix4(inside)
        const x=Math.abs(q.x)-unitCase.width/2,y=Math.abs(q.y+unitCase.drop)-unitCase.height/2,z=Math.abs(q.z)-unitCase.depth/2
        return Math.hypot(Math.max(x,0),Math.max(y,0),Math.max(z,0))+Math.min(0,Math.max(x,y,z))
      }
      for(const {hip,ankle,leg} of rig.limbs){
        const knee=new Vector3().setFromMatrixPosition(leg.lower)
        for(const [a,b] of [[hip,knee],[knee,ankle]])for(let t=0;t<=1;t+=.1)
          assert(gap(a.clone().lerp(b,t))>thigh-cloth,'a leg in case '+id+' at '+v.p.toFixed(2)+' '+gap(a.clone().lerp(b,t)).toFixed(3))
      }
      if(id<2)for(const path of suitHosePaths(rig,m,armLevel))for(const q of path.slice(0,-1))
        assert(depth(q)<.012,'a hose in case '+id+' at '+v.p.toFixed(2)+' '+depth(q).toFixed(3))
    }
  }
})
