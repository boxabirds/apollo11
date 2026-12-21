import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Frame,V,M,child,type Mesh} from '../src/gpu/geometry.ts'
import type {Matrix4,Vector3} from 'three'
import {pocketDimensions as p} from '../src/data/pocket.ts'
import {guide,folded,sample,flapState,headroom,thighPocket,stowBag,liftSampler} from '../src/world/thighPocket.ts'
import {contingency} from '../src/world/contingency.ts'
import {origin} from '../src/world/fieldKit.ts'
import {Pouch} from '../src/cloth/pouch.ts'
import {Mission} from '../src/flight/mission.ts'
import {job,scoopTime,samplerTime,samplerStops,samplerSeconds} from '../src/flight/fieldwork.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {lead} from '../src/world/moonwalk.ts'
import {migratePocket} from '../src/flight/eva.ts'
import {MOON_G} from '../src/flight/dynamics.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const distance=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-6,`${a} vs ${b}`)
const baked=new Map<string,Vector3[]>()
function mesh(id:string){
  if(!baked.has(id)){
    const bytes=gunzipSync(readFileSync('public/assets/models/'+id+'.mesh'))
    const vertices=[]
    for(let i=0;i<bytes.readUInt32LE(4);i++){
      const j=16+24*i
      vertices.push(V(bytes.readFloatLE(j),bytes.readFloatLE(j+4),bytes.readFloatLE(j+8)))
    }
    baked.set(id,vertices)
  }
  return baked.get(id)!
}
class Kit extends Frame{
  items:{name:string,frame:Matrix4}[]=[]
  draw(name:string|Mesh,frame:Matrix4){
    if(typeof name==='string'&&/^(field(Grip|Ring|Stem)|clevis)$/.test(name))this.items.push({name,frame:frame.clone()})
  }
}
test('closed and part-open cover, off-centre entry, width and floor all limit travel',()=>{
  for(const cargo of [folded,sample]){
    const up=V(cargo===sample?0:.044,2,0)
    for(const angle of [0,.128,.3,.58,1.24]){
      const stop=guide(up,cargo,angle,true)
      const top=headroom(angle,stop.x+cargo.inner)
      assert.ok(stop.y+cargo.high<top&&stop.y+cargo.low>p.floor)
    }
    const open=flapState(1).angle
    assert.ok(open>Math.PI/2)
    distance(guide(up,cargo,open,true).y,2)
    for(const point of [V(.15,-.5,0),V(0,-.5,.22),V(-.092,-.5,-.195)]){
      assert.ok(guide(point,cargo,open,false).y+cargo.low>p.mouth)
      const below=guide(point,cargo,open,true)
      distance(below.y+cargo.low,p.floor+.001)
      assert.ok(below.x+cargo.outer<p.x&&below.x+cargo.inner>-p.x)
      assert.ok(below.z+cargo.front<p.z&&below.z+cargo.rear>-p.z)
    }
    assert.throws(()=>guide(up,{...cargo,outer:.212},open,false),/wider/)
    assert.ok(guide(V(up.x,0,0),cargo,0,false).y+cargo.low>p.hingeY)
  }
})
test('the visible mouth stays clear to the declared cavity, including its seam tape',()=>{
  // A sagging panel at the lip used to leave less than half of the
  // collision aperture. Check the baked fabric as well as the limits.
  const opening=mesh('pocket')
  for(const v of opening){
    if(v.y<p.floor||v.y>p.mouth+.004)continue
    assert(Math.abs(v.x)>=p.x||Math.abs(v.z)>=p.z,'cloth in the slot at '+v.toArray())
  }
  const mouth=opening.filter(v=>v.y>p.mouth-.003)
  assert(mouth.length>100)
  assert(mouth.some(v=>v.x>p.x)&&mouth.some(v=>v.x< -p.x))
  for(const sign of [-1,1])assert(mouth.some(v=>sign*v.z>=p.z&&Math.abs(v.x)<.018))
  for(const v of mesh('pocketSag')){
    if(v.y<p.floor||v.y>.052)continue
    assert(Math.abs(v.x)>=p.x||Math.abs(v.z)>=p.z,'load crushed at '+v.toArray())
  }
  const f=new Frame(new Map())
  for(let t=28.5;t<31.65;t+=1/60){
    const bay=thighPocket(f,M(),t,false)
    assert.equal(bay.depth,1)
    assert.equal(bay.settled,0)
    assert.equal(headroom(bay.angle,-p.x),Infinity)
  }
})
test('the moving empty lid cannot pull a released handle back across the thigh',()=>{
  const f=new Frame(new Map()),local=M()
  let last:Vector3|undefined
  for(let i=0;i<=8*120;i++){
    const t=i/120
    const bay=thighPocket(f,local,scoopTime(t),false)
    const tip=origin(liftSampler(bay,local,t))
    if(t>=5.76)distance(tip.z,.495)
    if(last&&t>5.76)assert.ok(tip.distanceTo(last)<1e-6)
    last=tip
  }
})
test('actual packed pins, tubes and ring clear the walls before rotation',()=>{
  const f=new Kit(new Map()),m=Mission.field('contingency','easy'),s=m.s
  const a=s.astronaut
  a.work=job.contingency;a.staging=false
  let min=Infinity,checked=0,clear=false,exit=Infinity
  const point=V()
  for(let i=0;i<=190;i++){
    let lowest=Infinity
    const t=i/30
    a.workAt=t
    f.items=[]
    const {pocket,flapAngle}=contingency(s,f,lead(s))
    assert.equal(f.items.length,9)
    const inv=pocket.clone().invert()
    for(const {name,frame} of f.items){
      const local=inv.clone().multiply(frame)
      for(const v of mesh(name)){
        point.copy(v).applyMatrix4(local)
        lowest=Math.min(lowest,point.y)
        if(point.y>p.mouth+.0001)continue
        // Once the complete bundle has cleared the rim it turns in
        // front of the operator. Check its separation from the outside
        // of the pocket instead of extending the slot to infinity.
        if(clear){
          const outside=Math.max(Math.abs(point.x)-p.edge,Math.abs(point.z)-p.z-p.wall)
          assert.ok(outside>.0001,`${t} ${name} hit the outside of the pocket`)
          continue
        }
        const lid=headroom(flapAngle,point.x)
        min=Math.min(min,point.y-p.floor,p.x-Math.abs(point.x),p.z-Math.abs(point.z),lid-point.y)
        checked++
      }
    }
    if(!clear&&lowest>p.mouth+.0001){clear=true;exit=t}
  }
  assert.ok(exit>2.14&&exit<3.192)
  assert.ok(checked>200000)
  assert.ok(min>.0001,'clearance in metres '+min)
})
test('loaded cloth seats under lunar gravity before the cover closes, even with skipped frames',()=>{
  // The leg frame is at the thigh. With it at world height zero the pocket
  // sat below the surveyed ground, which pressed on the bag from beneath.
  const thighHeight=.6
  const f=new Frame(new Map()),local=M(0,thighHeight,0)
  const sampleStart=child(local,.18,1.16,.446,-Math.PI/2)
  for(const dt of [1/60,1/12,.202]){
    const film=new Pouch(),point=V()
    let low=Infinity
    for(let t=28;t<35.44;t+=dt){
      const bay=thighPocket(f,local,t,false)
      const bag=stowBag(bay,local,sampleStart,t)
      const matrix=bay.pocket.clone().invert().multiply(bag)
      film.advance(bag,t,1,1,1,t>28.42?bay:undefined)
      if(t>31.251&&t<31.58)distance(matrix.elements[13],.139-.5*MOON_G*(t-31.251)**2)
      if(t>31.61)distance(matrix.elements[13],p.floor+.001-sample.low)
      for(let i=0;i<film.p.length;i+=3){
        point.fromArray(film.p,i).applyMatrix4(matrix)
        if(point.y<=p.mouth)low=Math.min(low,point.y-p.floor,p.x-Math.abs(point.x),p.z-Math.abs(point.z))
        if(t>32.445)assert.ok(point.y<p.hingeY-.005)
      }
    }
    assert.ok(low>.0009,'fabric clearance '+low)
  }
})
test('field starts honour the three commands and preserve the sample checkpoint',()=>{
  const m=Mission.field('contingency','easy'),a=m.s.astronaut
  const stops=[]
  m.act()
  for(let i=0;i<60*(samplerSeconds(samplerTime)+9)&&a.done<job.contingency;i++){
    if(m.s.hold){stops.push(a.workAt);m.act()}
    m.step(1/60)
  }
  assert.deepEqual(stops,samplerStops)
  assert.equal(a.done,job.contingency)
  for(const [name,prior] of [['station',1],['flag',2]] as const){
    const start=Mission.field(name,'medium','jp').s
    assert.equal(start.astronaut.done,prior)
    assert.equal(start.astronaut.work,0)
    assert.equal(start.level,'medium')
    assert.equal(start.flag,'jp')
  }
  a.work=job.contingency;a.pocketVersion=0;a.workAt=17.863
  migratePocket(m.s);migratePocket(m.s)
  distance(a.workAt,samplerStops[1])
})
