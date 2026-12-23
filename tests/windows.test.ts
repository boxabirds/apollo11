import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {Ray,type Vector3} from 'three'
import {Mission} from '../src/flight/mission.ts'
import {DEG} from '../src/flight/math.ts'
import {ESCAPE} from '../src/flight/saturn.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {Frame,M,V,VERTEX_BYTES,child,type Mesh} from '../src/gpu/geometry.ts'
import {World} from '../src/world/world.ts'

const door=child(M(),0,1.125,1.521,-28.8*DEG)
const seats=[-.61,0,.61].map(x=>V(x,.861,.713))
const models=['coverLiner','cabinHull','portFrames','hatchDoor','hatchFrame','commandPanes','boostMasks','escape']
const opaque=models.slice(0,5)
const close=(actual:number,expected:number,tolerance=1e-6)=>
  assert.ok(Math.abs(actual-expected)<tolerance,`${actual} vs ${expected}`)

// Intersect the actual packed solids, including the hatch hardware. The
// upper tunnel and lower switch banks can vignette a clear opening even
// if the frame in isolation has the documented dimensions.
function read(name:string){
  const bytes=gunzipSync(readFileSync('public/assets/models/'+name+'.mesh'))
  assert.equal(bytes.readUInt32LE(),0x314c4353)
  const n=bytes.readUInt32LE(4),size=bytes.readUInt32LE(8)
  const pose=name.startsWith('hatch')?door:name==='escape'?child(M(),0,98.28,0,0,Math.PI/2).invert():M()
  const coords=Array.from({length:n},(_,i)=>{
    const p=16+i*VERTEX_BYTES
    return V(bytes.readFloatLE(p),bytes.readFloatLE(p+4),bytes.readFloatLE(p+8)).applyMatrix4(pose)
  })
  return Array.from({length:size},(_,i)=>coords[bytes.readUInt32LE(16+VERTEX_BYTES*n+i*4)])
}
const geometry=Object.fromEntries(models.map(name=>[name,read(name)]))
function contacts(from:Vector3,dir:Vector3,names:string[],first=false){
  const ray=new Ray(from,dir.clone().normalize()),hit=V()
  const depths:number[]=[]
  for(const name of names){
    const mesh=geometry[name]
    for(let i=0;i<mesh.length;i+=3){
      if(ray.intersectTriangle(mesh[i],mesh[i+1],mesh[i+2],false,hit)){
        const t=from.distanceTo(hit)
        if(first)return [t]
        if(!depths.some(x=>Math.abs(x-t)<1e-5))depths.push(t)
      }
    }
  }
  return depths.sort((a,b)=>a-b)
}

test('Block II glazing has three real panes per port and only #2 and #3 are clear on the pad',()=>{
  for(let port=1;port<=5;port++){
    const side=port===1||port===5,k=port<3?-1:1
    const at=side?V(k*.966,.924,.675):port===3?V(0,.073,0).applyMatrix4(door):V(k*.61,1.242,.85)
    const normal=side?V(k,0,0):port===3?V(0,0,1).transformDirection(door):V(0,1,0)
    const origin=at.clone().addScaledVector(normal,-.28)
    const hits=contacts(origin,normal,['commandPanes'])
    assert.equal(hits.length,6,'window '+port)
    const pane=(side?.25:port===3?.23:.2)*.0254
    close(hits[1]-hits[0],pane)
    close(hits[2]-hits[1],.1*.0254)
    close(hits[3]-hits[2],pane)
    close(hits[5]-hits[4],.7*.0254)
    const eye=seats[port===3?1:port<3?0:2],ray=at.clone().sub(eye)
    assert.deepEqual(contacts(eye,ray,opaque),[],'sight line '+port)
    assert.equal(contacts(eye,ray,['boostMasks']).length===0,port===2||port===3,'BPC '+port)
    assert.equal(contacts(eye,ray,['escape']).length===0,port===2||port===3,'outer cover '+port)
  }
  const eye=seats[0]
  for(const pitch of [0,15,31.7,35]){
    const dir=V(0,1,Math.tan(pitch*DEG))
    assert.deepEqual(contacts(eye,dir,opaque),[],'forward angle '+pitch)
    assert.equal(contacts(eye,dir,['commandPanes']).length,6)
  }
  const toCentre=V(0,.073,0).applyMatrix4(door).sub(eye)
  assert.deepEqual(contacts(eye,toCentre,opaque),[])
})
test('Pressure liner seals the gaps between the left and right windows and hatch',()=>{
  const covered=[...opaque,'commandPanes']
  const n=768
  for(let i=0;i<n;i++){
    const z=1-2*(i+.5)/n,a=i*2.399963229,r=Math.sqrt(1-z*z)
    const dir=V(r*Math.cos(a),r*Math.sin(a),z)
    assert.ok(contacts(seats[0],dir,covered,true).length,'unsealed ray '+dir.toArray())
  }
})

test('nothing of the cabin wall stands in the forward windows from the couch beside them',()=>{
  // The mains open here. A corner of the hatch frame covered the third canopy.
  const step=2*DEG,low=-6*DEG,high=38*DEG,side=20*DEG
  for(const seat of [seats[0],seats[2]]){
    let clear=0
    for(let up=low;up<=high;up+=step)for(let right=-side;right<=side;right+=step){
      const dir=V(Math.tan(right),1,Math.tan(up))
      if(contacts(seat,dir,['commandPanes']).length!==6||contacts(seat,dir,['portFrames'],true).length)continue
      clear++
      assert.deepEqual(contacts(seat,dir,['coverLiner','cabinHull']),[],
        `${(up/DEG).toFixed(0)} degrees up, ${(right/DEG).toFixed(0)} to the right`)
    }
    assert.ok(clear>40,'only '+clear+' clear lines')
  }
})
setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)
function scene(){
  const w=new World({} as GPUDevice)
  for(const c of w.crew)c.render=()=>{}
  w.recovery.draw=()=>{}
  w.mode=2;w.shake=false
  const f=new Frame(new Map([...models,'instrumentPanel','command','third','upper'].map(id=>[id,{} as Mesh])))
  return {w,f}
}
test('Through-glass WebGPU view uses the external sun, position, weather origin and clock as the vehicle rolls',()=>{
  const m=Mission.start('sic','easy'),{w,f}=scene(),control=scene()
  control.w.mode=0
  let age=0
  for(const time of [0,15,25,38,59,92]){
    while(age<time-1e-8){m.step(1/60);age+=1/60}
    assert.equal(m.s.phase,'sic')
    for(const aspect of [.47,1.8]){
      f.reset();control.f.reset()
      w.draw(f,m.s,aspect,1)
      control.w.draw(control.f,m.s,aspect,1)
      const out=f.outside!
      assert.equal(f.mode,6);assert.ok(out)
      close(out.altitude,control.f.altitude)
      close(out.sun.distanceTo(control.f.sun),0)
      close(out.weatherTime,m.s.time)
      assert.deepEqual(out.params.slice(120,124),control.f.params.slice(120,124))
      close(f.params[123],m.s.time,.001)
      assert.ok(f.names.slice(0,f.count).includes('instrumentPanel'))
      const base=M().fromArray(control.f.instances,24*control.f.names.indexOf('third'))
      const pose=child(base,0,98.28,0,0,Math.PI*.5)
      close(f.cam.eye.clone().applyMatrix4(pose).distanceTo(out.cam.eye),0,.00002)
      const prev=out.cam.eye.clone()
      w.panX=.06;w.frameCamera(f,m.s);f.syncOutside();w.panX=0
      assert.ok(prev.distanceTo(out.cam.eye)>.04)
      close(f.cam.eye.clone().applyMatrix4(pose).distanceTo(out.cam.eye),0,.00002)
      close(f.cam.forward.clone().transformDirection(pose).distanceTo(out.cam.forward),0)
      close(f.sun.clone().transformDirection(pose).distanceTo(out.sun),0)
      out.pack(690,440,.91)
      close(out.params[107],m.s.time,.001)
      close(out.cam.aspect,aspect);close(out.cam.fov,f.cam.fov)
    }
  }
})

test('Jettison clears the side port and posture follows the spacecraft from Earth orbit through entry',()=>{
  const {w,f}=scene()
  const m=Mission.start('sii','easy')
  for(const time of [ESCAPE-.05,ESCAPE+1]){
    while(m.s.time<time)m.step(1/60)
    f.reset();w.draw(f,m.s,1.7,1)
    assert.equal(f.names.slice(0,f.count).includes('boostMasks'),time<ESCAPE)
  }
  for(const phase of ['park','extract','outward','loi','orbit','link','inward','service','entry','mains','splash'] as const){
    const {s}=Mission.start(phase,'easy')
    f.reset();w.draw(f,s,.48,1)
    const out=f.outside!
    assert.equal(f.mode,6,phase)
    assert.equal(out.mode,['mains','splash'].includes(phase)?4:['loi','orbit','link','inward'].includes(phase)?2:1,phase)
    assert.ok(out.cam.eye.toArray().every(Number.isFinite),phase)
    close(out.cam.forward.length(),1)
    const forward=out.cam.forward.clone()
    w.yaw=1.4
    f.reset();w.draw(f,s,.48,1)
    assert.ok(out.cam.forward.distanceTo(forward)>1,phase)
    w.yaw=0
    if(out.mode===4){
      assert.ok(out.water)
      close(out.params[120],out.water.seconds,.001)
      close(out.params[121],out.water.x,.001)
      close(out.params[122],out.water.z,.001)
    }
  }
  f.reset()
  assert.equal(f.outside,undefined)
})
