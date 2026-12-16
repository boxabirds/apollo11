import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Frame,M,V,X,Y,Z,type Mesh} from '../src/gpu/geometry.ts'
import {DPS,landingYaw,throttleBand} from '../src/flight/eagle.ts'
import {DEG,G0} from '../src/flight/math.ts'
import {MOON_G} from '../src/flight/dynamics.ts'
import {Mission} from '../src/flight/mission.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {cumulative,dustAngle,energyFactor,erosionColumns,erosionRadius,
  radialColumn,sourceAt} from '../src/flight/erosion.ts'
import {DustTrail,approachView} from '../src/world/approach.ts'
import {eagle} from '../src/world/lander.ts'
import {World} from '../src/world/world.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const close=(a:number,b:number,e=1e-8)=>assert(Math.abs(a-b)<e,[a,b].join(' ≠ '))
const down=V(0,-1,0)
const plane=()=>0
const profile=(h:number,t=12000)=>sourceAt(V(0,h,0),down,t,0,plane)
const count=erosionColumns,dr=erosionRadius/count

test('the jet axis meets the tilted bed and resolves its normal force',()=>{
  const bed=(x:number,z:number)=>2+.11*x-.042*z
  const exit=V(0,12,0),axis=V(.16,-1,.25).normalize()
  const q=sourceAt(exit,axis,12000,2,bed)!
  const r=(exit.y-2)/(-axis.y+.11*axis.x-.042*axis.z)
  close(q.height,r,1e-6)
  close(q.x,axis.x*r,1e-6)
  close(q.z,axis.z*r,1e-6)
  close(q.y,bed(q.x,q.z))
  close(q.normal,-12000*axis.dot(V(-.11,1,.042).normalize()))
  assert.equal(sourceAt(exit,axis.negate(),12000,2,bed),undefined)
  assert.equal(profile(1,0),undefined)
  assert.equal(profile(38),undefined)
  assert(profile(30.48))
  assert(profile(46,DPS.thrust))
})

test('each lifted population closes its mass, impulse and kinetic energy budgets',()=>{
  close(cumulative(0),0)
  assert(cumulative(3)>.9997)
  assert(energyFactor>1)
  const limit=DPS.isp*G0
  for(const T of [DPS.thrust*throttleBand.minimum,12000,28000,DPS.thrust]){
    for(const H of [.383,.5,1,2,3.3,5,7,12,14,20,24,30,32,36,50,69]){
      const q=profile(H,T)
      if(!q)continue
      let mass=0,impulse=0,work=0
      for(const b of q.speeds){
        const m=q.mass*b.fraction,u=b.v/Math.cos(dustAngle)
        assert(b.factor>=0&&b.v>0)
        mass+=m
        impulse+=m*u
        work+=.5*m*u*u*energyFactor
      }
      close(mass,q.mass)
      assert(impulse<T&&work<.5*T*limit,[T,H,impulse,work].join(' '))
    }
  }
  const loft=profile(30)!,low=profile(3)!
  assert.equal(loft.speeds.at(-1)!.fraction,0)
  assert(low.speeds.at(-1)!.fraction>0)
  assert(low.mass>loft.mass)
  assert(low.speeds[0].v>low.speeds.at(-1)!.v)
})

test('each finite column clears inside out after cutoff without creating mass or a lingering cloud',()=>{
  const max=Math.sqrt(2*erosionRadius*Math.tan(dustAngle)/MOON_G)
  for(const H of [.383,3,12.2,30.48]){
    const q=profile(H)!
    let old=Infinity
    assert.equal(radialColumn(q,0).tau,0)
    assert.equal(radialColumn(q,erosionRadius).tau,0)
    const prior=new Float64Array(count).fill(Infinity)
    for(const off of [0,.025,.05,.1,.2,.4,.8,1,max+.0001]){
      q.off=off
      let weight=0
      for(let j=0;j<count;j++){
        const r=dr*(j+.5)
        const {tau,y,upper,age}=radialColumn(q,r)
        assert(tau>=0&&tau<=prior[j]&&upper>=y-1e-12&&y>=0)
        assert(2*upper<=r*Math.tan(dustAngle)+1e-12&&age<=max)
        if(tau>0){
          const lower=.5*y,w=lower/(upper-lower)
          assert(w>=0&&w<=1+1e-10)
          close(lower*(1-w)+w*upper,y,1e-10)
        }
        prior[j]=tau
        weight+=tau*r
      }
      assert(weight<=old)
      if(!off)assert(weight>0)
      if(off>=max)assert.equal(weight,0)
      old=weight
    }
  }
})

test('the two fitted vertical layers conserve the incoming optical depth and its first height moment',()=>{
  // Independent integration of the shader kernel along a normal ray.
  // A single symmetric fit to the 40 ft profile put ~17% below ground.
  let profiles=0
  for(const H of [.89,3.9,13.05,31.23]){
    const q=profile(H)!
    for(const off of [0,.05,.27]){
      q.off=off
      for(const radius of [1.44,2.68,7.0625,10,20,42,56]){
        const {tau,y,upper}=radialColumn(q,radius)
        if(tau<.005)continue
        const lower=.5*y,w=lower/(upper-lower)
        const kernel=(z:number,c:number)=>.75*Math.max(0,1-(z/c-1)**2)/c
        const dz=2*upper/8192
        let area=0,moment=0
        for(let i=0;i<8192;i++){
          const z=(i+.5)*dz
          const optical=tau*dz*((1-w)*kernel(z,lower)+w*kernel(z,upper))
          area+=optical
          moment+=z*optical
        }
        close(area/tau,1,.000003)
        close(moment/(tau*y),1,.000003)
        profiles++
      }
    }
  }
  assert(profiles>=32)
})

test('a landing tail follows the touching ship only, including paused and restored states',()=>{
  const s=Mission.start('final','easy').s
  const trail=new DustTrail(),f=new Frame(new Map())
  const craft=M(0,2,0)
  s.telemetry.thrust=12000
  const before=structuredClone(s)
  trail.draw(f,s,craft,0)
  const live=f.erosion!
  assert(live&&live.mass>0)
  assert.deepEqual(s,before)
  s.phase='landed'
  f.reset()
  trail.draw(f,s,craft,.15)
  assert.equal(f.erosion?.off,.15)
  assert.equal(f.erosion?.mass,live.mass)
  f.reset()
  trail.draw(f,structuredClone(s),craft,.16)
  assert.equal(f.erosion,undefined)
  s.phase='final'
  trail.draw(f,s,craft,0)
  s.phase='landed'
  f.reset()
  trail.draw(f,s,craft,2.4)
  assert.equal(f.erosion,undefined)
})


const camera=new World(null as unknown as GPUDevice)
const wide=1812/1046,narrow=412/898
function aim(h:number,aspect:number,roll=0){
  const craft=M(0,h,0).multiply(X(roll)).multiply(Z(.017)).multiply(Y(landingYaw))
  const at=V(0,3.45,0).applyMatrix4(craft)
  const eye=at.clone().add(V(11,4.11,13))
  const fov=47
  approachView({at,eye,fov},craft,h,aspect)
  return {at,eye,fov,craft}
}
test('the descent shot eases both ways and ends exactly at the parked pose',()=>{
  for(const aspect of [wide,1,.79,narrow]){
    const old=V(11,4.11,13)
    let prev=old,delta=V()
    for(let i=0;i<=2150;i++){
      const {at,eye}=aim(43-i*.02,aspect)
      const d=eye.sub(at)
      const v=d.clone().sub(prev)
      assert(v.length()<.112,'position step '+v.length())
      assert(delta.distanceTo(v)<.0015,'slope step '+delta.distanceTo(v))
      prev=d
      delta=v
    }
    close(prev.distanceTo(old),0)
    const angle=(h:number)=>{
      const {at,eye}=aim(h,aspect)
      return Math.asin(eye.sub(at).normalize().y)/DEG
    }
    assert(angle(12.2)>62&&angle(12.2)<68)
    close(angle(13.2),angle(9.73))
    close(angle(.21),angle(41))
  }
})

class SampleMeshes extends Map<string,Mesh>{
  override get(){return {} as Mesh}
}
const meshes=new Map<string,Buffer>()
function checkFrame(aspect:number,roll:number){
  const f=new Frame(new SampleMeshes())
  const {at,eye,fov,craft}=aim(12.2,aspect,roll)
  camera.reset()
  camera.aspect=aspect
  camera.look(f,at,eye,fov)
  eagle(f,craft,true,2,12.2,false)
  const p=V(),vp=M()
  let left=1,right=-1,up=-1,bottom=1
  for(let i=0;i<f.count;i++){
    const name=f.names[i]
    const data=meshes.get(name)??gunzipSync(readFileSync('public/assets/models/'+name+'.mesh'))
    meshes.set(name,data)
    vp.fromArray(f.instances,24*i).premultiply(f.cam.vp)
    for(let j=0;j<data.readUInt32LE(4);j++){
      const ix=16+j*24
      const {x,y}=p.set(data.readFloatLE(ix),data.readFloatLE(ix+4),data.readFloatLE(ix+8)).applyMatrix4(vp)
      left=Math.min(x,left);right=Math.max(x,right)
      up=Math.max(y,up);bottom=Math.min(y,bottom)
    }
  }
  const width=(right-left)/2,height=(up-bottom)/2
  assert(left>-.96&&right<.96&&bottom>-.96&&up<.96,[left,right,bottom,up].join(' '))
  const flight=craft.elements.slice()
  const old=f.cam.eye.clone()
  camera.strafe(140,-40,1000)
  camera.frameCamera(f)
  assert(f.cam.eye.distanceTo(old)>1)
  assert.deepEqual(craft.elements,flight)
  return {aspect,roll,width,height}
}
test('the complete Sculta silhouette fits the forty-foot shot with a pilot bank and on phones',()=>{
  for(const roll of [0,-.1,.1]){
    const portrait=checkFrame(narrow,roll)
    const desktop=checkFrame(wide,roll)
    assert(portrait.width>.6&&portrait.width<.87,JSON.stringify(portrait))
    assert(desktop.width>.27&&desktop.width<.42,JSON.stringify(desktop))
  }
})

