import test from 'node:test'
import assert from 'node:assert/strict'
import {M,V} from '../src/gpu/geometry.ts'
import {MOON_G} from '../src/flight/dynamics.ts'
import {film} from '../src/flight/specimen.ts'
import {loads,bagStretch,supportDrop,startBulk,cycle,returnAt,packDelay} from '../src/flight/bulk.ts'
import {SampleBag,depth} from '../src/cloth/sampleBag.ts'
import {Clod,bag,PriorLoad} from '../src/sampling/granular.ts'
import {BagSupport,staticDrop,tension} from '../src/sampling/bagSupport.ts'

const near=(a:number,b:number,e=1e-10)=>assert(Math.abs(a-b)<=e,[a,b,e].join(' '))

test('the weigh bag exchanges vertical momentum with each impact before settling',()=>{
  for(const preload of [0,.58,7,14]){
    const s=new BagSupport(preload),q=new Clod(.021,.163)
    near(s.mass,preload+film.mass)
    near(tension(s.drop),preload*MOON_G)
    for(let i=0;i<240;i++)s.step(1/240)
    near(s.speed,0)
    q.p.y=-depth-s.drop+q.r-.0003
    q.v.y=-1.12
    const momentum=q.v.y*q.mass
    bag(q,-depth,s)
    near(q.p.y+s.drop,-depth+q.r)
    near(q.v.y+s.speed,.084*1.12)
    near(q.v.y*q.mass-s.mass*s.speed,momentum)
    assert(s.speed>0)
    s.settle(q)
    near(-s.mass*s.speed,momentum)
    near(q.p.y,-depth+q.r)
    for(let i=0;i<2400;i++)s.step(1/240)
    near(s.drop,staticDrop(preload+q.mass),1e-8)
    near(s.speed,0,1e-7)
  }
})

test('a moving layer exchanges momentum on sloping contacts and dissipates energy',()=>{
  const bed=new PriorLoad()
  const stone=new Clod(.021,.06)
  stone.p.set(.022,-depth+stone.r,.013)
  bed.add([stone])
  for(const v of [-.013,0,.02])for(const slope of [-.77,-.36,.22,.84]){
    const p=new Clod(.008,.015),s=new BagSupport(stone.mass)
    s.speed=v
    p.p.copy(stone.p).addScaledVector(V(slope,1,.017).normalize(),p.r+stone.r-.002)
    p.p.y-=s.drop
    p.v.set(.07,-.42,.087)
    p.spin.set(4,21,0)
    const momentum=()=>p.mass*p.v.y-s.mass*s.speed
    const kinetic=()=>p.mass*(p.v.lengthSq()+.4*p.r*p.r*p.spin.lengthSq())+s.mass*s.speed*s.speed
    const start=momentum(),energy=kinetic()
    bed.collide(p,s)
    near(momentum(),start)
    near(p.p.clone().add(V(0,s.drop,0)).distanceTo(stone.p),p.r+stone.r)
    assert(kinetic()<energy)
    assert(s.speed>v)
  }
})

test('all 22 replayed floor responses settle to the retained weight and continue across walks',()=>{
  let load=0
  for(const [i,row] of loads.entries()){
    const start=startBulk+i*cycle
    near(bagStretch(start-.00001),bagStretch(start+.00001),.000005)
    near(supportDrop(i,17),staticDrop(load),.00000051)
    const knots=row.response
    let peak=0,last=-Infinity
    assert(knots.length>4)
    for(const [t,y] of knots){
      assert(t>last&&y>=0&&y<.014)
      last=t;peak=Math.max(peak,y)
      near(bagStretch(start+t),y)
    }
    load+=row.received
    near(supportDrop(i,26),staticDrop(load),.00000051)
    assert(peak>staticDrop(load)+.00002)
  }
  near(bagStretch(returnAt+packDelay+7.078),0)
})

test('the lower hoop and film retain the same displacement through jumps and a pause',()=>{
  const times=[0,1,10,21].flatMap(i=>loads[i].response.map(([t])=>startBulk+i*cycle+t))
  for(const t of times){
    const bag=new SampleBag(),drop=bagStretch(t)
    const place=(at:number)=>bag.advance(M(),at,true,0,-1,{height:.11,packed:0,compression:drop})
    place(8)
    near(bag.base.y,-depth-drop)
    const mesh=bag.p.slice()
    place(8)
    assert.deepEqual(bag.p,mesh)
    place(1)
    near(bag.base.y,-depth-drop)
    for(let j=0;j<bag.w;j++)near(bag.p[(18*bag.w+j)*3+1],bag.base.y,.000001)
  }
})

test('the deep-pile broad phase agrees with an exhaustive sweep after position corrections',()=>{
  const load=new PriorLoad()
  const layers:Clod[]=[]
  for(let i=0;i<1000;i++){
    const p=new Clod(i%83===0?.022:.003,.001)
    p.p.set(.105*Math.sin(i*3.93),-.34+.02*Math.sin(i*2.62),.073*Math.cos(i*5.34))
    layers.push(p)
  }
  load.add(layers)
  const support={mass:Infinity,speed:0,drop:0}
  let contacts=0
  for(let i=0;i<1024;i++){
    const a=new Clod(.001+.0105*(i%13)/12,.0015),b=new Clod(a.r,a.mass)
    a.p.set(.118*Math.sin(i*.095),-.34+.03*Math.sin(i*4.11),.076*Math.cos(i*6.17))
    b.p.copy(a.p)
    a.v.set(.22,-.23,.01);b.v.copy(a.v)
    load.collide(a);load.collide(b,support)
    contacts+=a.touches
    near(a.p.distanceTo(b.p),0)
    near(a.v.distanceTo(b.v),0)
    near(a.spin.distanceTo(b.spin),0)
    assert.equal(a.touches,b.touches)
  }
  assert(contacts>500)
})
