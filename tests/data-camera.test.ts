import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {M,V,Frame} from '../src/gpu/geometry.ts'
import {cameraHook,cameraFrame,cameraOnTable,cameraGrip,chestMount,magazineBehind} from '../src/world/dataCamera.ts'
import {controller} from '../src/data/rcu.ts'
import {Box3,Line3,Triangle,type Matrix4,type Vector3} from 'three'
import {Mission} from '../src/flight/mission.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {lastSetDown,lineDown,sinceStepOff} from '../src/flight/dataCamera.ts'
import {collectFoilTime} from '../src/flight/operations.ts'
import {job} from '../src/flight/jobs.ts'
import {MOON_G} from '../src/flight/dynamics.ts'
import {sealCrew} from '../src/flight/closeout.ts'
import {station} from '../src/world/fieldKit.ts'
import {solvePose} from '../src/world/body.ts'
import {equipment,lead} from '../src/world/moonwalk.ts'
import {tether} from '../src/world/tether.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)

function mesh(name:string){
  const buf=gunzipSync(readFileSync('public/assets/models/'+name+'.mesh'))
  return Array.from({length:buf.readUInt32LE(4)},(_,j)=>{
    const i=16+j*24
    return {k:buf.readUInt8(i+19),p:V(buf.readFloatLE(i),buf.readFloatLE(i+4),buf.readFloatLE(i+8))}
  })
}
const body=mesh('filmBody'),back=mesh('filmBack')
test('the magazine S case and hook stand clear of the chest control box',()=>{
  const mount=chestMount(M())
  const rear=back.map(({p})=>p.clone().sub(V(0,0,magazineBehind)).applyMatrix4(mount))
  for(const p of rear)assert(p.y>controller.y+controller.height/2||p.z>controller.z+controller.depth/2,'film back enters the controller at '+p.toArray())
  assert(back.filter(v=>v.k===100).length>120)
  const chart=back.filter(v=>v.k===101)
  assert(chart.length>=4&&chart.every(v=>v.p.y>=Math.fround(.038)),'exposure chart on top')
})
test('the silver data camera has a handle under the motor, a clear entrance pupil and glove tabs',()=>{
  assert(body.filter(v=>v.k===100).length>300)
  const grip=V(...cameraGrip)
  const handle=body.filter(({p})=>p.y<-.11&&Math.abs(p.x)<.024&&p.z>-.026)
  assert(handle.some(v=>v.p.distanceTo(grip)<.026)&&handle.some(v=>v.p.y<-.224),'handle at the glove')
  assert(body.some(({p})=>p.z>.046&&p.y<-.111),'trigger below the motor')
  for(const k of [-1,1])assert(body.some(({p})=>p.x*k>.046&&p.z>.054&&p.y>-.034&&p.y<.034),'glove tab')
  const glass=body.filter(v=>v.k===102)
  const front=Math.max(...glass.map(v=>v.p.z))
  assert(front>.112&&front<.168)
  assert(body.every(({k,p})=>k===102||p.z<front||Math.hypot(p.x,p.y)>.022),'clear lens')
})

test('the camera stays on the webbing without passing it through magazine S',()=>{
  const m=Mission.start('eva','easy'),s=m.s,a=s.astronaut
  const pieces:Matrix4[]=[]
  const f=new Frame(new Map())
  const backs:Matrix4[]=[]
  f.draw=(id,matrix)=>{
    if(id==='cable')pieces.push(matrix)
    if(id==='filmBack')backs.push(matrix)
  }
  let count=0,miss=0,penetration=-Infinity
  for(let tick=0;tick<12000;tick++){
    if(s.hold)m.act()
    m.step(1/60)
    if(a.ladder<1||a.printAt<0||sinceStepOff(s)<lineDown[0])continue
    if(sinceStepOff(s)>=lineDown[1])break
    pieces.length=backs.length=0
    tether(s,f,lead(s))
    assert.equal(backs.length,1)
    const inverse=backs[0].clone().invert()
    const bend=V(...cameraHook).add(V(0,0,magazineBehind))
    let distance=Infinity
    // The last piece is not loaded: it goes from the hatch in to the pulley.
    assert.equal(pieces.length,7)
    for(const matrix of pieces.slice(0,-1)){
      const part=inverse.clone().multiply(matrix)
      const edge=V(1,0,0).transformDirection(part)
      assert(Math.abs(edge.x)>.995,'twisted webbing at the clip '+edge.x)
      const line=new Line3(V(0,-.5,0).applyMatrix4(part),V(0,.5,0).applyMatrix4(part))
      distance=Math.min(distance,line.closestPointToPoint(bend,true,V()).distanceTo(bend))
      for(const x of [-1,1])for(let i=0;i<=60;i++){
        const p=V(x,i/60-.5,0).applyMatrix4(part)
        if(Math.abs(p.y+.006)<.044&&Math.abs(p.x)<.044)penetration=Math.max(penetration,p.z+.0335)
      }
    }
    miss=Math.max(miss,distance)
    count++
  }
  assert(count>180,'missing the descent')
  assert(miss<1e-6,'the strap misses the clip by '+miss+' m')
  assert(Number.isFinite(penetration)&&penetration<-.003,'broad edge passes the case by '+penetration+' m')
})

test('the camera runs down the webbing no faster than its weight takes it',()=>{
  const m=Mission.start('eva','easy'),s=m.s,a=s.astronaut,f=new Frame(new Map()),was:Vector3[]=[]
  const step=1/60,every=6,rate=1/(step*every)
  f.draw=(id,matrix)=>{if(id==='filmBody')was.push(V().setFromMatrixPosition(matrix))}
  const allowed=.005 // m²/s²: the ends of the pieces of the webbing
  for(let tick=0;tick<12000;tick++){
    if(s.hold)m.act()
    m.step(step)
    if(a.ladder<1||a.printAt<0||sinceStepOff(s)<lineDown[0])continue
    if(sinceStepOff(s)>=lineDown[1])break
    if(tick%every)continue
    tether(s,f,lead(s))
    const [p,q,r]=was.slice(-3)
    if(!r)continue
    const gain=((r.distanceTo(q)*rate)**2-(q.distanceTo(p)*rate)**2)/2+MOON_G*(r.y-p.y)/2
    assert(gain<allowed,`it gains ${gain.toFixed(3)} at ${sinceStepOff(s).toFixed(2)} s`)
  }
  assert(was.length>20)
  assert(was[0].y-was.at(-1)!.y>2,'it comes down')
})

const rail=new Box3(V(-.95,-.0055,-.151),V(.72,.0255,-.109)) // 31 × 42 mm crossbar in mesa()
test('the shoe rests on the MESA rail with the handle and brace on opposite sides',()=>{
  const contact=rail.clone().expandByScalar(.00005)
  const solid=rail.clone().expandByScalar(-.00005)
  const placed=cameraOnTable(M())
  const buf=gunzipSync(readFileSync('public/assets/models/filmBody.mesh'))
  const points=body.map(({p})=>p.clone().applyMatrix4(placed))
  const index=(n:number)=>points[buf.readUInt32LE(16+24*points.length+n*4)]
  let touches=0
  for(let i=0;i<buf.readUInt32LE(8);i+=3){
    const tri=new Triangle(index(i),index(i+1),index(i+2))
    assert(!solid.intersectsTriangle(tri),'rail crosses camera at '+tri.a.toArray())
    if(contact.intersectsTriangle(tri))touches++
  }
  assert(touches>1,'no support')
  assert(points.some(p=>p.y<0&&p.z>rail.max.z))
  assert(points.some(p=>p.y<0&&p.z<rail.min.z))
})

test('the trigger handle clears both sample boxes and the rail on the final set-down',()=>{
  const s=Mission.start('eva','easy').s,a=s.astronaut
  Object.assign(a,{done:job.basalt,flag:true,work:job.seal,ladder:1,exitTime:40,pilotAt:42,foilTime:collectFoilTime,staging:false})
  const f=new Frame(new Map()),toTable=station(s).invert()
  const bar=rail.clone().expandByScalar(-.00005)
  // Outer bounds of the two cases and their closed lids in boxContact.ts.
  const cases=new Box3(V(-.51,.049,-.22),V(.475,.251,.058))
  const [start,end]=lastSetDown
  const points=[...body.map(v=>v.p),...back.map(v=>v.p.clone().sub(V(0,0,magazineBehind)))]
  const v=V()
  let carried=0
  for(let i=0;i<120;i++){
    const t=start+(end-start)*i/120
    s.age=600+t
    Object.assign(a,sealCrew(t),{workAt:t})
    const c=lead(s)
    f.reset()
    equipment(s,f,c)
    const camera=c.pose.camera
    assert(camera)
    const rig=solvePose(c.frame,c.pose,s.age)
    const lens=cameraFrame(camera,rig.chest,rig.limbs)
    if(camera.held===1&&camera.mount===0){
      carried++
      const palm=rig.limbs.find(l=>l.k===-1)!.arm.end
      assert(palm.distanceTo(V(...cameraGrip).applyMatrix4(lens))<.001,'trigger at '+t)
    }
    const frame=toTable.clone().multiply(lens)
    for(const p of points){
      v.copy(p).applyMatrix4(frame)
      if(bar.containsPoint(v)||cases.containsPoint(v))assert.fail('camera at '+[t,v.toArray()])
    }
  }
  assert(carried>55)
})
