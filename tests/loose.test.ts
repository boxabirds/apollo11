import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {Matrix4,Vector3} from 'three'
import {setTerrain,ground} from '../src/flight/terrain.ts'
import {Mission} from '../src/flight/mission.ts'
import {LooseScene,loose,retain,release,type LooseSpec,type Scripted} from '../src/world/loose.ts'
import {LooseWorld,ready,step} from '../src/world/looseWorld.ts'
import {M,X,Y} from '../src/gpu/geometry.ts'
import {MOON_G} from '../src/flight/dynamics.ts'
import {HandSpace} from '../src/world/handSpace.ts'
import {Workpiece} from '../src/world/workpiece.ts'
import {block as box} from '../src/world/contactGeometry.ts'
import {boxMass} from '../src/world/handLoad.ts'
import {bagSpec} from '../src/world/jettison.ts'
import {ringSpec,contingency} from '../src/world/contingency.ts'
import {lead} from '../src/world/moonwalk.ts'
import {Frame} from '../src/gpu/geometry.ts'
import {job} from '../src/flight/fieldwork.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
await ready()
const frameTime=1/60
const s=Mission.field('contingency','easy').s,d=s.descent
// Open ground beside the ladder, clear of the legs.
const spot={x:d.x+6.5,z:d.z+3.2}
const half=.05
const block:LooseSpec={mass:1,friction:.6,restitution:0,
  hull:[-1,1].flatMap(x=>[-1,1].flatMap(y=>[-1,1].flatMap(z=>[x*half,y*half+half,z*half]))),ccd:true}
const ring=ringSpec
const position=(m:Matrix4)=>new Vector3().setFromMatrixPosition(m)
const lowest=(m:Matrix4,spec:LooseSpec)=>{
  let y=Infinity
  const h=spec.hull!
  for(let i=0;i<h.length;i+=3){
    const v=new Vector3(h[i],h[i+1],h[i+2]).applyMatrix4(m)
    y=Math.min(y,v.y-ground(v.x,v.z))
  }
  return y
}
// One frame: draw (place), then step with the boots as drawn.
function frame(w:LooseWorld,items:Scripted[],soles:(Matrix4|undefined)[]=[]){
  w.begin(frameTime)
  const out=items.map(i=>w.place(i))
  w.end(soles)
  return out
}
const resting=(key:string,spec:LooseSpec,at:Matrix4):Scripted=>({key,spec,age:0,frame:()=>at.clone()})
const onGround=(x:number,z:number,lift=0)=>M(x,ground(x,z)+lift,z)
// A boot sweeping along +x through a point, at this speed in m/s.
const sweep=(x:number,z:number,speed:number,t:number)=>{
  const bx=x-.6+speed*t
  return M(bx,ground(bx,z)-.02,z).multiply(Y(Math.PI/2))
}

test('a dropped block settles on the sloped ground without sinking', ()=>{
  const w=new LooseWorld(d)
  const drops:Scripted[]=[[0,0],[.7,-.4],[-.5,.6]].map(([dx,dz])=>{
    const x=spot.x+dx,z=spot.z+dz
    return {key:'b'+dx,spec:block,age:0,frame:()=>onGround(x,z,.3)}
  })
  frame(w,drops)
  for(const {key} of drops)w.release(key)
  let last:Matrix4[]=[]
  for(let i=0;i<240;i++)last=frame(w,drops)
  const keys=drops
  for(const m of last){
    const gap=lowest(m,block)
    assert.ok(gap>-.006&&gap<.01,`block rests ${(gap*1000).toFixed(1)} mm from the ground`)
  }
  assert.equal(w.stats().asleep,keys.length,'all bodies asleep at rest')
  w.free()
})

test('ten things that lie far apart all keep the ground under them', ()=>{
  const w=new LooseWorld(d),apart=4 // m, more than one piece of ground
  const things:Scripted[]=Array.from({length:10},(_,i)=>{
    const x=spot.x+apart*(i%5),z=spot.z+apart*Math.floor(i/5)
    return {key:'far'+i,spec:block,age:0,frame:()=>onGround(x,z,.3)}
  })
  // One comes after another, as on the walk. Each comes to rest before the next.
  let last:Matrix4[]=[]
  for(let n=1;n<=things.length;n++){
    frame(w,things.slice(0,n))
    w.release(things[n-1].key)
    for(let i=0;i<240;i++)last=frame(w,things.slice(0,n))
    assert.equal(w.stats().asleep,n,`asleep once ${n} lie there`)
  }
  for(const [i,m] of last.entries()){
    const gap=lowest(m,block)
    assert.ok(gap>-.006&&gap<.01,`thing ${i} is ${(gap*1000).toFixed(1)} mm from the ground`)
  }
  w.free()
})

test('a thing that slides far in a time lapse always has ground, and stops', ()=>{
  const w=new LooseWorld(d),pictures=1/7.5 // s, the most the solver follows in one picture
  const at=onGround(spot.x,spot.z,.01)
  const item:Scripted={key:'slider',spec:block,age:0,frame:()=>at.clone(),
    initial:{center:new Vector3(),velocity:new Vector3(3,0,3),angular:new Vector3()}}
  let m=at
  for(let i=0;i<120;i++){
    w.begin(pictures);m=w.place(item);w.end([])
    const gap=lowest(m,block)
    assert.ok(gap>-.012,`picture ${i}: ${(gap*1000).toFixed(1)} mm from the ground`)
  }
  assert.equal(w.stats().asleep,1,'it has come to rest')
  const far=position(m).distanceTo(position(at))
  // At this friction it slides v²/2μg, and the slope and the bumps add to it.
  assert.ok(far<2*18/(2*.6*MOON_G),`it went ${far.toFixed(1)} m`)
  w.free()
})

test('in a time lapse a boot hits no harder than at its own speed', ()=>{
  // He strolls through the block. The clock runs 26 times as fast, and the solver follows only a part of it.
  const speed=1.2,lapse=26,at=onGround(spot.x,spot.z)
  const kicked=(dt:number)=>{
    const w=new LooseWorld(d),item=resting('block',block,at)
    let high=0,fastest=0
    for(let t=0;t<30;t+=dt){
      w.begin(dt)
      const p=position(w.place(item))
      w.end([sweep(spot.x,spot.z,speed,t)])
      high=Math.max(high,p.y-ground(p.x,p.z))
      const v=w.items.get('block')!.body.linvel()
      fastest=Math.max(fastest,Math.hypot(v.x,v.y,v.z))
    }
    const far=position(w.pose('block')!).distanceTo(position(at))
    w.free()
    return {high,far,fastest}
  }
  const plain=kicked(frameTime),lapsed=kicked(frameTime*lapse)
  assert.ok(plain.fastest>=speed*.9,'the boot meets it')
  assert.ok(lapsed.fastest<=speed*2,`${lapsed.fastest.toFixed(1)} m/s, and ${plain.fastest.toFixed(1)} without the time lapse`)
  assert.ok(lapsed.high<.5,`${lapsed.high.toFixed(1)} m up`)
})

test('an object at rest stays exactly put until a boot touches it, then a kick moves it', ()=>{
  const w=new LooseWorld(d)
  // Lying flat, as the script leaves it: the tube is 3.5 mm thick.
  const at=onGround(spot.x,spot.z,.004).multiply(X(Math.PI/2))
  const item=resting('ring',ring,at)
  // A boot walks past half a metre to the side: nothing moves.
  for(let i=0;i<60;i++){
    const [m]=frame(w,[item],[sweep(spot.x,spot.z+.5,1.2,i*frameTime)])
    assert.deepEqual(m.elements,at.elements)
  }
  assert.equal(w.stats().live,0)
  // The boot kicks through it at 2 m/s.
  let m=at
  for(let i=0;i<60;i++)[m]=frame(w,[item],[sweep(spot.x,spot.z,2,i*frameTime)])
  for(let i=0;i<300;i++)[m]=frame(w,[item])
  const moved=position(m).distanceTo(position(at))
  assert.ok(moved>.3,`the kicked ring moved ${moved.toFixed(2)} m`)
  const p=position(m)
  assert.ok(p.y>ground(p.x,p.z)-.01,'the ring lies on the soil, not in it')
  w.free()
})

test('a scripted flight hands over without a jump when a boot meets it', ()=>{
  const w=new LooseWorld(d)
  // The script throws the block along +x at 1.5 m/s from 0.4 m up.
  const v=1.5,x0=spot.x-1,z=spot.z
  const throwFrame=(t:number)=>{
    const x=x0+v*t,y=ground(x0,z)+.4-.5*MOON_G*t*t
    return M(x,Math.max(y,ground(x,z)),z)
  }
  let age=0
  const item=()=>({key:'thrown',spec:block,age,frame:throwFrame})
  // A boot stands still where the block will pass.
  const boot=M(x0+.75,ground(x0+.75,z)-.02,z).multiply(Y(Math.PI/2))
  let prev=throwFrame(0),handed=-1,largest=0
  for(let i=0;i<90;i++){
    const [m]=frame(w,[item()],[boot])
    const live=w.items.get('thrown')!.live
    if(!live)assert.deepEqual(m.elements,throwFrame(age).elements,'scripted until touched')
    if(live&&handed<0)handed=age
    largest=Math.max(largest,position(m).distanceTo(position(prev)))
    prev=m
    age+=frameTime
  }
  assert.ok(handed>0,'the boot took it over')
  // It clears the boot's toe and comes down on it about 0.55 s out.
  assert.ok(handed<.65,`handover at ${handed.toFixed(2)} s, when the block reached the boot`)
  assert.ok(largest<v*frameTime*1.6+.005,`largest move in one frame ${(largest*1000).toFixed(0)} mm`)
  w.free()
})

test('the bag slumps when kicked rather than bouncing', ()=>{
  const w=new LooseWorld(d)
  const at=onGround(spot.x,spot.z,.002)
  const item=resting('bag',bagSpec,at)
  // A toe 3 cm off the soil swings 0.55 m into the bag at 2 m/s.
  const toe=(t:number)=>{
    const bx=spot.x-.6+2*t
    return bx<spot.x-.05?M(bx,ground(bx,spot.z)+.03,spot.z).multiply(Y(Math.PI/2)):undefined
  }
  const body=()=>w.items.get('bag')!.body
  let fastest=0,rebound=0,falling=false
  for(let i=0;i<300;i++){
    frame(w,[item],[toe(i*frameTime)])
    if(!w.items.get('bag')!.live)continue
    const v=body().linvel()
    fastest=Math.max(fastest,Math.hypot(v.x,v.z))
    // Once it has started down, it must not come back up: no bounce.
    if(v.y<-.05)falling=true
    if(falling)rebound=Math.max(rebound,v.y)
  }
  assert.ok(w.items.get('bag')!.live,'the boot took it over')
  assert.ok(fastest<=bagSpec.soft!+1e-3,`the kick gave it ${fastest.toFixed(2)} m/s`)
  assert.ok(rebound<.05,`rebounded at ${rebound.toFixed(3)} m/s`)
  const p=body().worldCom()
  assert.ok(Math.hypot(p.x-spot.x,p.z-spot.z)>.1,'it moved')
  assert.ok(w.stats().asleep===1,'the bag comes to rest')
  w.free()
})

test('the physics step is fixed whatever the frame rate, and idle frames skip it', ()=>{
  const w=new LooseWorld(d)
  const drop:Scripted={key:'b',spec:block,age:0,frame:()=>onGround(spot.x,spot.z,.5)}
  frame(w,[drop])
  assert.equal(w.stats().steps,0,'nothing awake and no boot near: no solver step')
  w.release('b')
  const before=w.stats().steps
  w.begin(1/30);w.place(drop);w.end([])
  w.begin(1/144);w.place(drop);w.end([])
  // 1/30 s is four steps of 1/120 s; the 1/144 s left over waits.
  assert.equal(w.stats().steps-before,Math.floor((1/30+1/144)/step+1e-9))
  w.free()
})

test('Rapier is fetched only once the moonwalk starts', async ()=>{
  let loads=0
  const scene=new LooseScene(async ()=>{loads++;return {ready:async()=>{},LooseWorld} as never})
  for(const phase of ['arm','landed','pdi','final'] as const){
    scene.begin({...s,phase} as never);scene.end([])
  }
  assert.equal(loads,0)
  scene.begin(s);scene.end([])
  assert.equal(s.phase,'eva')
  assert.equal(loads,1)
  // Only the scene names the Rapier module, and only as a dynamic import. The chain of
  // sections is a part of that module: nothing else may import it either.
  const files=readdirSync('src',{recursive:true}).map(String).filter(f=>/\.ts$/.test(f))
  for(const file of files){
    const text=readFileSync('src/'+file,'utf8')
    if(file.endsWith('looseWorld.ts'))continue
    assert.ok(!/^import(?!\s+type)[^\n]*(sectionChain|hoseChain)/m.test(text),file+' imports a chain statically')
    if(/(section|hose)Chain\.ts$/.test(file))continue
    assert.ok(!/@dimforge/.test(text),file+' imports Rapier')
    assert.ok(!/^import(?!\s+type)[^\n]*looseWorld/m.test(text),file+' imports looseWorld statically')
  }
})

test('a seek or a load sets loose objects back where the script has them', async ()=>{
  const scene=new LooseScene(async ()=>({ready,LooseWorld}) as never)
  const a=structuredClone(s)
  scene.begin(a);scene.end([])
  await scene.loading
  const at=onGround(spot.x,spot.z,.004).multiply(X(Math.PI/2))
  const item=resting('ring',ring,at)
  const kick=(t:number)=>[sweep(spot.x,spot.z,2,t)]
  let m=at
  for(let i=0;i<120;i++){
    a.time+=frameTime;a.age+=frameTime
    scene.begin(a);m=loose(item);scene.end(kick(i*frameTime))
  }
  assert.ok(position(m).distanceTo(position(at))>.1,'kicked away')
  // A new phase restarts the crew clock in the same state: no seek.
  const kicked=m.clone()
  a.age=0;a.time+=frameTime
  scene.begin(a);m=loose(item);scene.end([])
  assert.ok(position(m).distanceTo(position(kicked))<.01,'a phase change keeps it where it was kicked')
  // Load: a new state object at the same time.
  const b=structuredClone(a)
  scene.begin(b);m=loose(item);scene.end([])
  assert.deepEqual(m.elements,at.elements)
  // Outside a scene, the script's frame.
  assert.deepEqual(loose(item).elements,at.elements)
})

test('the thrown sample ring follows its script exactly until kicked, then rolls on from there', async ()=>{
  const m=Mission.field('contingency','easy'),s=m.s,a=s.astronaut
  a.work=job.contingency;a.staging=false
  const f=new Frame(new Map())
  f.draw=(()=>{}) as never
  const scene=new LooseScene(async ()=>({ready,LooseWorld}) as never)
  scene.begin(s);scene.end([])
  await scene.loading
  const ringAt=(t:number)=>{a.workAt=t;return contingency(s,f,lead(s)).ring}
  const drawnAt=(t:number,soles:(Matrix4|undefined)[]=[])=>{
    s.time+=frameTime;s.age+=frameTime
    scene.begin(s);const r=ringAt(t);scene.end(soles)
    return r
  }
  // Released at 21.47 s of the sampler's own clock; landed and still
  // well within ten seconds.
  const release=25.47,settle=release+10
  let last=new Matrix4()
  for(let t=release-.5;t<settle;t+=frameTime){
    last=drawnAt(t)
    assert.deepEqual(last.elements,ringAt(t).elements,'scripted at '+t.toFixed(2))
  }
  assert.ok(scene.world!.items.has('samplerRing'))
  const rest=position(last)
  assert.ok(rest.y-ground(rest.x,rest.z)<.06,'the script set it down')
  let moved=rest
  for(let i=0;i<240;i++)moved=position(drawnAt(settle,[sweep(rest.x,rest.z,2,i*frameTime)]))
  assert.ok(moved.distanceTo(rest)>.2,`kicked ${moved.distanceTo(rest).toFixed(2)} m`)
  assert.ok(moved.y>ground(moved.x,moved.z)-.01,'on the soil')
})

test('a boot cannot take an object the script still holds fast', ()=>{
  const w=new LooseWorld(d)
  const at=onGround(spot.x,spot.z,.004).multiply(X(Math.PI/2))
  let age=0
  // The sampler handle is planted in the soil until the script lets it fall.
  const item=()=>({key:'held',spec:ring,age,frame:()=>at.clone(),from:1})
  const boot=M(spot.x-.1,ground(spot.x-.1,spot.z)-.02,spot.z).multiply(Y(Math.PI/2))
  for(;age<.9;age+=frameTime){
    const [m]=frame(w,[item()],[boot])
    assert.deepEqual(m.elements,at.elements)
  }
  assert.equal(w.stats().live,0,'held until its script lets go')
  for(;age<1.2;age+=frameTime)frame(w,[item()],[boot])
  assert.equal(w.stats().live,1,'then the boot takes it')
})

test('a failed pull cannot create a ghost in the loose world, then the real release enters Rapier immediately',async()=>{
  const scene=new LooseScene(),state=structuredClone(s)
  scene.begin(state)
  scene.end([])
  await scene.loading
  const start=onGround(spot.x,spot.z,1.25),item=resting('cover',block,start)
  const next=()=>{
    state.time+=1/12
    state.age+=1/12
    scene.begin(state)
  }
  next()
  retain(item.key)
  scene.end([])
  next()
  loose(item)
  assert.equal(scene.world!.stats().items,0)
  const initial={center:new Vector3(),velocity:new Vector3(.7,0,0),angular:new Vector3(0,.5,0)}
  const frame=release({...item,initial})
  const body=scene.world!.items.get(item.key)!
  assert.ok(body.live)
  assert.ok(position(frame).distanceTo(position(start))<1e-5)
  assert.ok(Math.abs(body.body.linvel().x-.7)<1e-5)
  assert.ok(Math.abs(body.body.angvel().y-.5)<1e-5)
  scene.end([])
  for(let i=0;i<6;i++){
    next()
    // A motionless preview pose must never take the released body back.
    const at=position(loose(item)),time=(i+1)/12
    assert.ok(Math.abs(at.x-spot.x-.7*time)<.009)
    assert.ok(Math.abs(at.y-position(start).y+.5*MOON_G*time*time)<.013)
    scene.end([])
  }
  scene.world!.free()
})

test('a released load can land on equipment, then fall when that support moves away',async()=>{
  const scene=new LooseScene(),area=new HandSpace(),a=structuredClone(s)
  await scene.prepare()
  const {x,z}=spot,y=ground(x,z)
  const part=box(.033,.036,.03,M()),mass=boxMass(.35,.066,.072,.06)
  const spec={name:'sample',mass,parts:[part],free:{mass:mass.mass,parts:[part],friction:.7,restitution:.08,ccd:true}}
  const start=M(x,y+.92,z)
  const item=new Workpiece(spec,start)
  let parked=0
  const step=()=>{
    a.age+=frameTime
    scene.begin(a)
    area.begin(a.age,[],[],scene.contact)
    if(parked<240)area.add({name:'tray',parts:[box(.24,.02,.21,M())],base:M(x,y+.49,z)})
    item.advance(frameTime,{aim:start,hands:[]},area)
    // The rendered copy is present in HandSpace. It must never act as a
    // second collider pinning the real payload in mid-air.
    area.add({name:spec.name,parts:spec.parts,base:item.frame})
    scene.end([])
    parked++
  }
  try{
    while(parked<240)step()
    assert.ok(Math.abs(item.body.center.y-y-.546)<.003,'missed the tray')
    while(parked<252)step()
    assert.ok(item.body.velocity.y<-.23,'suspended after losing support')
    while(parked<420)step()
    const p=item.body.center
    const clearance=p.y-ground(p.x,p.z)
    assert.ok(clearance<.067&&clearance>.021)
  }finally{scene.world?.free()}
})

test('a released bag feels lunar gravity and keeps lateral speed in free flight',()=>{
  const w=new LooseWorld(d)
  const {x,z}=spot
  const item:Scripted={key:'bag',spec:bagSpec,frame:()=>M(x,ground(x,z)+2,z),age:0,
    initial:{center:new Vector3(),velocity:new Vector3(1.23,-.42,0),angular:new Vector3()}}
  try{
    for(let i=0;i<30;i++)frame(w,[item])
    const v=w.items.get('bag')!.body.linvel()
    assert.ok(Math.abs(v.x-1.23)<.0001&&Math.abs(v.y+.42+.5*MOON_G)<.0001)
  }finally{w.free()}
})
