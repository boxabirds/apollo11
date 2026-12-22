import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Mission} from '../src/flight/mission.ts'
import {MOON_G} from '../src/flight/dynamics.ts'
import {M,V,Y} from '../src/gpu/geometry.ts'
import {origin} from '../src/world/fieldKit.ts'
import {block,tubeBetween,locate,transportAxis} from '../src/world/contactGeometry.ts'
import {ready,LooseWorld} from '../src/world/looseWorld.ts'
import {setTerrain,ground} from '../src/flight/terrain.ts'
import {readFileSync} from 'node:fs'

test('a Rapier line hangs slack, loads an off-centre eye, and stays joined after release',async()=>{
  await ready()
  setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
  const d=Mission.field('science','easy').s.descent
  const w=new LooseWorld(d)
  const x=d.x+7,z=d.z-22,y=ground(x,z)
  const material={mass:.4,parts:[block(.24,.0095,.239)],friction:.6,restitution:.1,ccd:true}
  const bar={...material,mass:.052,parts:[tubeBetween(V(-.051),V(.051),.006)]}
  const local=V(.15),p=M(x,y+1,z)
  const rest={center:V(),velocity:V(),angular:V()}
  const length=.137
  let high=0
  try{
    for(let i=0;i<135;i++){
      w.begin(1/60)
      const at=M(x+.15,y+1.04,z)
      w.place({key:'plate',frame:()=>p,spec:material,age:0,initial:rest})
      w.place({key:'loop',frame:()=>at,spec:bar,age:0,initial:rest})
      w.tie('plate',local,'loop',V(),length)
      w.grip('loop',i<31?{hand:0,at,seat:V(),pivot:true}:undefined)
      w.end([])
      const a=w.pose('plate')!,b=w.pose('loop')!
      const span=local.clone().applyMatrix4(a).distanceTo(origin(b))
      high=Math.max(high,span)
      if(i===5)assert(Math.abs(origin(a).y-(y+1-.005*MOON_G))<.001)
      if(i===28){
        assert(V(0,1).transformDirection(a).x<-.07,'no torque on the plate')
        assert(Math.abs(origin(b).y-(y+1.04))<.003,'lost its pivot')
      }
      if(i===134)assert(origin(b).y<y+.2,'still hanging from an open glove')
    }
    assert(high<length+.012,'line length reached '+high)
    w.reset()
    assert.equal(w.world.impulseJoints.len(),0)
  }finally{w.free()}
})

test('rounded limb contacts follow their endpoints across vertical without a phantom spin',()=>{
  const shape=(x:number,z:number)=>locate(tubeBetween(V(.1,.85),V(.1+x,.39,z),.105))
  const p=shape(.00086,0),q=shape(0,.00086)
  const angle=p.rotation.angleTo(q.rotation)
  assert(angle>2.5,'case no longer crosses the axis singularity')
  transportAxis(q,p)
  assert(p.rotation.angleTo(q.rotation)<.003)
  const axis=V(0,1).applyQuaternion(q.rotation)
  assert(axis.distanceTo(V(0,-.46,.00086).normalize())<1e-7)
  const next=shape(.00086,0)
  transportAxis(next,q)
  assert(p.rotation.angleTo(next.rotation)<1e-6,'the return stroke added roll')
  const box=locate(block(.07,.29,.016,Y(1.21)))
  const turn=box.rotation.clone()
  transportAxis(box,locate(block(.07,.29,.016)))
  assert(box.rotation.angleTo(turn)<1e-6,'a keyed part lost its roll')
})
