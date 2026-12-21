import {strict as assert} from 'node:assert'
import test from 'node:test'
import type {Matrix4} from 'three'
import {Camera,Frame,gridIndices} from '../src/gpu/geometry.ts'
import {Mission} from '../src/flight/mission.ts'
import {GET} from '../src/flight/transfer.ts'
import {interactive} from '../src/flight/cabinControls.ts'
import {smooth} from '../src/flight/math.ts'
import {CrewMember} from '../src/world/astronaut.ts'
import {aimCabin,focusControl,panelPoint} from '../src/world/cabinAim.ts'
import {cabinView} from '../src/world/cabin.ts'
import {SightMesh} from './sight-line.ts'

function cabin(){
  Object.assign(globalThis,{GPUBufferUsage:{INDEX:16,VERTEX:32,COPY_DST:8}})
  const device={createBuffer:({size}:GPUBufferDescriptor)=>({getMappedRange:()=>new ArrayBuffer(size),unmap(){}})} as unknown as GPUDevice
  const f=new Frame(new Map()),crew=[0,1,2].map(()=>new CrewMember(device))
  const shapes=new Map<string,SightMesh>()
  const solids:[SightMesh,Matrix4][]=[]
  const panel=new Set(['cmCover','cmToggle','cmCentre','dskyDigit','cmPointer','lens','cmNeedle','cmStripedCover','cmKnob','flightBall','instrumentPanel'])
  f.cloth=(_mesh,mat,g,_shade,_variant,_cast,name)=>{
    const cloth=new SightMesh(name||'coveralls',g.w*g.h,gridIndices(g.w,g.h))
    cloth.points.forEach((p,i)=>p.fromArray(g.p,i*3))
    cloth.refit()
    solids.push([cloth,mat.clone()])
  }
  f.draw=(id,mat,_shade,variant,_shadow,flex=0)=>{
    if(typeof id!=='string'||panel.has(id))return
    const key=id+flex
    let mesh=shapes.get(key)
    if(!mesh){
      mesh=SightMesh.read(id)
      shapes.set(key,mesh)
      if(variant===101||variant===102){
        // Match bendPart in surface.wgsl. The lower row used to be
        // behind the commander's raised knee in the directed view.
        const cs=Math.cos(flex),sn=Math.sin(flex)
        for(const p of mesh.points){
          const y=p.y+(variant===101?.286735:.404427),z=p.z,t=smooth(-.079,.079,-y)
          p.y+=t*((cs-1)*y-sn*z)
          p.z+=t*(sn*y+(cs-1)*z)
        }
        mesh.refit()
      }
    }
    solids.push([mesh,mat.clone()])
  }
  return {f,crew,solids}
}

test('every working control is clear of knees, sleeves and the side breaker panel',()=>{
  const {f,crew,solids}=cabin(),cam=new Camera()
  const m=Mission.start('loi','hard')
  m.configureCabin()
  const j=m.s.cabin!
  let t=0
  const problems=new Set<string>()
  for(const offset of [-510,-12,4,370]){
    m.s.time=GET.loi+offset
    f.clock+=1.7
    solids.length=0
    cabinView(f,m.s,crew,1.6,0,0,1,false)
    assert.ok(solids.length>50)
    for(const aspect of [16/10,390/844,844/390]){
      for(const v of interactive){
        focusControl(j,v.id)
        aimCabin(cam,j,t+=2,aspect,0,0,1)
        aimCabin(cam,j,t+=2,aspect,0,0,1)
        cam.build(aspect)
        const z=v.key?.007:.022
        const q=cam.ndc(panelPoint(v.x,v.y,z))
        assert.ok(Math.max(Math.abs(q.x),Math.abs(q.y))<.95&&q.z>0&&q.z<1,v.id+' '+q.toArray())
        for(const [dx,dy] of [[0,0],[0,-9],[0,9],[-8,0],[8,0]]){
          const p=panelPoint(v.x+dx,v.y+dy,z)
          for(const [mesh,mat] of solids){
            if(mesh.obstruction(mat,cam.eye,p))problems.add(v.id+' hidden by '+mesh.name+' at '+aspect.toFixed(2))
          }
        }
      }
    }
  }
  assert.deepEqual([...problems],[])
})
