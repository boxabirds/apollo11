import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Quaternion,Vector3} from 'three'
import {Frame,M,V} from '../src/gpu/geometry.ts'
import {MOON_G} from '../src/flight/dynamics.ts'
import {earlyMass,samplerPosition,samplerSeconds,samplerTimeStep,job} from '../src/flight/fieldwork.ts'
import {firstTip,bulkMass,loads,bagStretch,startBulk,cycle} from '../src/flight/bulk.ts'
import {Mission} from '../src/flight/mission.ts'
import {topic} from '../src/learn/library.ts'
import {FlightArchive} from '../src/flight/seek.ts'
import {ground,setTerrain} from '../src/flight/terrain.ts'
import {equipment,lead} from '../src/world/moonwalk.ts'
import {Bed,Clod,ToolFrame,PriorLoad,floor,bag} from '../src/sampling/granular.ts'
import {Fragment,Material,bulkCut,total} from '../src/sampling/simulation.ts'
import {fracture} from '../src/sampling/dispersal.ts'
import {bulkBegin,cache,installSamples,keyBytes,massAt,pose,type Track} from '../src/sampling/trace.ts'
import records from '../src/data/collection.json' with {type:'json'}

const near=(a:number,b:number,e=1e-9)=>assert(Math.abs(a-b)<e,[a,b,e].join(' '))
const nearVector=(a:Vector3,b:Vector3)=>near(a.distanceTo(b),0,1e-11)
const kinetic=(p:Clod)=>p.mass*(p.v.lengthSq()+.4*p.r**2*p.spin.lengthSq())/2
const momentum=(p:Clod)=>p.v.clone().multiplyScalar(p.mass)
const angular=(p:Clod)=>p.spin.clone().multiplyScalar(.4*p.mass*p.r**2).add(p.p.clone().cross(momentum(p)))
const sum=(items:Clod[],fn:(p:Clod)=>Vector3)=>items.reduce((q,p)=>q.add(fn(p)),V())

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const raw=Uint8Array.from(gunzipSync(readFileSync('public/assets/world/samples.bin')))
installSamples(raw.buffer)
const clip=cache!
const data=clip.data
const stamp=(i:number)=>data.getUint16(i,true)&32767

test('unconstrained flight, impact against a moving cheek, lip impact and rest in a vacuum',()=>{
  const p=new Clod(.005,.003),dt=1/240
  const bed=new Bed([p])
  p.v.set(.54,-.14,.03);p.p.y=1
  for(let j=0;j<120;j++)bed.step(dt,()=>{})
  near(p.p.x,.27);near(p.p.y,1-.14*.5-.5*MOON_G*.25)
  near(p.v.y,-.14-MOON_G*.5)
  p.v.set(0,0,0);p.p.set(.041,.063,0)
  const tray=new ToolFrame()
  tray.set(M(),M(.002),dt)
  tray.tray(p)
  assert(p.touches>0)
  near(p.v.x,-(1+.23)*.002/dt)
  const rim=new Clod(.004,.001)
  rim.p.set(.11,.005,0);rim.v.y=-.31
  bag(rim,-.42)
  assert(rim.touches&&rim.v.y>0)
  p.p.set(0,.005,0);p.v.set(0,-.31,0);p.touches=0
  bag(p,-.42)
  assert.equal(p.touches,0)
  for(let j=0;j<240;j++)bed.step(dt,q=>floor(q,-.42))
  near(p.v.y,0);near(p.p.y,-.42+p.r)
})

test('unequal masses exchange momentum, and a six-way granular fracture preserves spin and centre of mass',()=>{
  const a=new Clod(.006,.026),b=new Clod(.009,.061)
  a.p.x=-.006;b.p.x=.009
  a.v.x=.14;b.v.x=-.06
  const before=sum([a,b],momentum)
  const bed=new Bed([a,b]);bed.step(1/240,()=>{})
  nearVector(sum([a,b],momentum),before.addScaledVector(V(0,-1,0),MOON_G*total([a,b])/240))
  near(b.v.x-a.v.x,(.14+.06)*.22)
  const p=new Fragment(.008,Material.Soil),orientation=new Quaternion().setFromAxisAngle(V(1,-2,3).normalize(),1.72)
  p.spin.set(24,-21,36);p.v.set(.134,.84,-.09);p.p.set(-.4,.152,.35)
  const m=p.mass,linear=momentum(p),rotation=angular(p),k=kinetic(p)
  const all=[p,...fracture(p,p.spin,orientation)]
  assert.equal(all.length,7)
  near(total(all),m)
  nearVector(sum(all,momentum),linear);nearVector(sum(all,angular),rotation)
  nearVector(sum(all,q=>q.p.clone().multiplyScalar(q.mass)).divideScalar(m),p.p)
  const after=all.reduce((s,q)=>s+kinetic(q),0)
  assert(after<=k&&after>k*.995)
})

test('all 27 cuts balance before and after granular separation, including the portions left on the ground',()=>{
  const early=clip.early.flat(),bulk=clip.bulk.flat()
  assert.equal(early.filter(p=>p.kind===1||p.kind===2).length,12)
  assert.equal(bulk.filter(p=>p.kind===1||p.kind===2).length,22)
  for(const [i,items] of [early,...clip.bulk].entries()){
    const row=i===0?records.early:records.bulk[i-1]
    const splits=new Set(items.filter(q=>q.splitOff!==65535).map(q=>q.splitOff))
    for(const t of [0,1e5,...splits]){
      near(items.reduce((kg,q)=>kg+massAt(clip,q,t),0),row.disturbed,1.1e-6)
      near(items.reduce((kg,q)=>kg+massAt(clip,q,t-.01),0),row.disturbed,1.1e-6)
    }
    const mass=(keep:(q:Track)=>boolean)=>items.filter(keep).reduce((kg,q)=>kg+q.mass,0)
    near(mass(q=>q.carried),row.received,1.1e-6)
    near(mass(q=>q.kind===1||q.kind===2),row.rocks,1.1e-6)
    assert(items.some(q=>!q.carried&&q.kind===0))
    assert(items.some(q=>q.carried&&q.kind===3))
    for(const q of items){
      if(q.carried){
        assert(q.caught>=stamp(q.first)&&q.caught<=stamp(q.last))
        const p=V().setFromMatrixPosition(pose(clip,q,1e4,M()))
        if(q.early)assert(p.z<0&&p.z>-.166&&Math.hypot(p.x,p.y)<.049)
        else assert(Math.abs(p.x)<.111&&Math.abs(p.z)<.076&&p.y+q.seat>=-.421&&p.y+q.seat<0)
      }else assert(q.kind===0||q.kind===3)
    }
  }
  assert(Math.abs(earlyMass-1.01529)<.01)
  assert(Math.abs(bulkMass-14.6)<.05)
  assert(Math.abs(bulk.reduce((sum,p)=>sum+Number(p.kind===3)*p.mass,0))>.04)
})

test('each terminal knot follows the moving support continuously and reconstructs the fill depth',()=>{
  let top=0
  for(const [index,items] of clip.bulk.entries()){
    for(const q of items){
      if(!q.carried)continue
      const last=stamp(q.last),t=startBulk+index*cycle+bulkBegin+last/clip.bulkHz
      const y=pose(clip,q,last,M()).elements[13]
      near(y+q.seat-bagStretch(t),y)
      top=Math.max(top,y+q.seat+q.r+.42)
    }
    near(top,loads[index].height,.0002)
  }
})

test('encoded free flights have lunar acceleration in the inertial frame',()=>{
  const checked=[0,0,0,0]
  for(const row of [...clip.early,...clip.bulk])for(const p of row){
    const hz=p.early?clip.earlyHz:clip.bulkHz
    for(let i=p.first;i<p.last;i+=keyBytes){
      const low=stamp(i),high=stamp(i+keyBytes)
      if(!(data.getUint16(i,true)&32768)||high-low<12)continue
      const y=(u:number)=>pose(clip,p,low+u*(high-low),M()).elements[13]
      const dt=(high-low)*.25/hz
      near((y(.25)-2*y(.5)+y(.75))/(dt*dt),-MOON_G,1e-7)
      checked[p.kind]++
    }
  }
  assert(checked[0]>100&&checked[1]+checked[2]>=22&&checked[3]>500,checked.join())
})

test('the five hoop sweeps use physical elapsed time with reversible holds',()=>{
  for(const n of [8.055,9.37,12.39,17,21.863,23.55,30.65]){
    near(samplerPosition(samplerSeconds(n)),n)
    for(const rate of [30,60,120]){
      let now=n
      for(let i=0;i<rate;i++)now=samplerTimeStep(now,1/rate)
      near(samplerSeconds(now),samplerSeconds(n)+1)
    }
  }
})

test('altering friction changes the independently integrated first cut and the amount lifted',()=>{
  const s=new Mission('easy').s
  s.descent.x=clip.x;s.descent.z=clip.z
  const cut=(mu:number)=>bulkCut(s,0,new PriorLoad(),undefined,{until:10.25,mu})
  const dry=cut(.45),slip=cut(0)
  near(dry.loose,slip.loose)
  assert(dry.particles.some(p=>p.panHits&&p.bedHits))
  assert(dry.carry>0&&dry.carry<dry.loose)
  assert(Math.abs(slip.carry-dry.carry)>.001,[dry.carry,slip.carry].join())
})


test('checklist hold, 30–120 Hz play, saved state and GET seek preserve the same physical pour',()=>{
  const ship=Mission.field('bulk','easy')
  ship.act()
  // Includes the pace trial, call and soil kicks before the scoop.
  for(let i=0;i<240*60;i++){
    if(ship.s.hold&&ship.s.astronaut.workAt===firstTip)break
    if(ship.s.hold)ship.act()
    ship.step(1/60)
  }
  assert(ship.s.hold&&ship.s.astronaut.work===job.bulk)
  const held=structuredClone(ship.s)
  const f=new Frame(new Map())
  const render=(s:typeof held)=>{
    let count=0,moving=0
    f.clock=s.age
    f.draw=(id,mat)=>{
      if(id!=='looseGrain'&&id!=='soilCharge')return
      const e=mat.elements
      if(e[13]-ground(e[12],e[14])>.35)moving++
      count++
    }
    const bulk=equipment(s,f,lead(s)).bulk!
    const deflection=V().setFromMatrixPosition(bulk.base).distanceTo(V().setFromMatrixPosition(bulk.rim))-.42
    return {count,moving,rock:V().setFromMatrixPosition(bulk.rock),deflection}
  }
  f.cam.eye.copy(render(held).rock).add(V(.35,.42,.301))
  const wait=render(held)
  for(let i=0;i<15;i++)ship.step(1/30)
  assert.deepEqual(render(ship.s),wait)
  near(ship.s.time,held.time)
  const advance=(hz:number,reload=false,seconds=1.2)=>{
    const m=new Mission('easy')
    m.s=structuredClone(held)
    m.act()
    for(let i=0;i<Math.round(hz*seconds);i++){
      if(reload&&i===hz*.9)m.s=JSON.parse(JSON.stringify(m.s))
      m.step(1/hz)
    }
    return m.s
  }
  const s=advance(60),expected=render(s)
  const archive=new FlightArchive([held])
  const request=archive.seek(s.time,'easy','us',Infinity).next()
  assert(request.done)
  assert(expected.moving>wait.moving+150,[expected.moving,wait.moving].join())
  for(const state of [advance(30),advance(120),advance(60,true),request.value]){
    near(state.astronaut.workAt,s.astronaut.workAt,1e-6)
    near(state.astronaut.bulkMass,s.astronaut.bulkMass)
    near(state.astronaut.sampleMass,s.astronaut.sampleMass)
    const shot=render(state)
    assert.equal(shot.count,expected.count)
    near(shot.rock.distanceTo(expected.rock),0,.0001)
  }
  // Test a second seek when the first stones have already struck
  // the film. A restored pose must agree in both reference frames.
  const caught=advance(60,false,1.5),seat=render(caught)
  const seek=archive.seek(caught.time,'easy','us',Infinity).next()
  assert(seek.done&&seat.deflection>0)
  near(seat.deflection,bagStretch(caught.astronaut.workAt))
  for(const state of [advance(30,false,1.5),advance(120,true,1.5),seek.value]){
    const q=render(state)
    near(q.deflection,seat.deflection,.000001)
    near(q.rock.distanceTo(seat.rock),0,.0001)
  }
  // Resiting Eagle moves the mouth and its airborne load with it.
  const alternate=structuredClone(s)
  alternate.descent.x+=1.25;alternate.descent.z-=.43
  const test=render(alternate)
  near(test.rock.x-expected.rock.x,1.25,.0001);near(test.rock.z-expected.rock.z,-.43,.0001)
})


test('the ring, the blade, and each tool’s released grains identify the correct Learn topic',()=>{
  const f=new Frame(new Map()),point:[number,number,number]=[0,0,0]
  const cut={x:0,z:0,yaw:0,meanDepth:-.009,progress:-.57}
  f.tracks={x:0,z:0,marks:[],cuts:[cut]}
  const h={id:'terrain',kind:19,index:0,local:point,position:point,variant:0,u:.5,v:.5}
  assert.equal(topic(h,f),'scoop')
  cut.meanDepth=.012
  assert.equal(topic(h,f),'bulk-scoop')
  for(const id of ['soilCharge','looseGrain']){
    assert.equal(topic({...h,kind:25,id,variant:1},f),'contingency')
    assert.equal(topic({...h,kind:25,id},f),'bulk-scoop')
  }
})

