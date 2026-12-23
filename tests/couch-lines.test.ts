import './cameraTrace.ts'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4,Vector3} from 'three'
import {Mission} from '../src/flight/mission.ts'
import type {Phase} from '../src/flight/state.ts'
import {Frame} from '../src/gpu/geometry.ts'
import {World} from '../src/world/world.ts'
import {couchLines} from '../src/world/cabin.ts'
import {cushion} from '../src/world/couchLines.ts'

// The hoses and the undone straps of the couches in Columbia (couchLines.ts).
class Buffers extends Map<string,never>{override get(){return {} as never}}
const device={createBuffer:({size}:{size:number})=>({getMappedRange:()=>new ArrayBuffer(size),unmap(){}})} as never
const cabinView=2,hour=3600,start=10 // s on the crew's clock
type Lines=Map<string,{cord:{p:Vector3[]}}>
/** The cabin at one moment of the mission, under a load that can change, in g. */
function cabin(phase:Phase,hz:number,time?:number){
  const m=Mission.start(phase,'easy'),w=new World(device),f=new Frame(new Buffers() as never)
  w.shake=false;w.mode=cabinView
  if(time!==undefined)m.s.time=time
  let clock=start
  return (load:number,seconds:number,each?:(lines:Map<string,Vector3[]>)=>void)=>{
    for(let n=0;n<seconds*hz;n++){
      clock+=1/hz
      m.s.telemetry.g=load
      f.reset();f.clock=clock
      w.draw(f,m.s,1.6,clock,1)
      each?.(new Map([...(couchLines as unknown as {lines:Lines}).lines].map(([k,l])=>[k,l.cord.p.map(p=>p.clone())])))
    }
    return f
  }
}
/** The greatest height of a strap over the cushion under it, m. The seats are this far apart. */
const pitch=.61
const over=(p:Vector3[])=>Math.max(...p.map(v=>v.y-cushion(v.x-pitch*Math.round(v.x/pitch),v.z)))
const middle=(p:Vector3[])=>p.slice(3,-3).reduce((sum,v)=>sum+v.y,0)/(p.length-6)
/** Notes the greatest speed, and how often a point trembles: it turns back, by more than can be missed, twice in
 * a tenth of a second. One rebound is no trembling. */
function watcher(hz:number){
  let was:Map<string,Vector3[]>|undefined,before:typeof was
  const seen={speed:0,turns:0},turned=new Map<string,number>()
  let picture=0
  return {seen,look(now:Map<string,Vector3[]>){
    picture++
    for(const [key,p] of now)p.forEach((v,i)=>{
      const a=was?.get(key)?.[i],b=before?.get(key)?.[i]
      if(!a)return
      const step=v.clone().sub(a);seen.speed=Math.max(seen.speed,step.length()*hz)
      if(b&&step.dot(a.clone().sub(b))<0&&Math.min(step.length(),a.distanceTo(b))>noticed){
        if(picture-(turned.get(key+i)??-Infinity)<hz/10)seen.turns++
        turned.set(key+i,picture)
      }
    })
    before=was;was=now
  }}
}
const noticed=.0003 // m from one picture to the next
for(const hz of [60,144]){
  test(`the suit hoses sag under load, rise and float without it, and do not shake, at ${hz} Hz`,()=>{
    const run=cabin('ready',hz),calm=watcher(hz),free=watcher(hz)
    run(1,5) // they slip into place first
    let sagged=new Map<string,Vector3[]>(),floating=sagged
    run(1,2,l=>{calm.look(l);sagged=l})
    assert.equal([...sagged.keys()].filter(k=>k.startsWith('hose')).length,9)
    assert(calm.seen.speed<.2,'nothing but a slow slip on the pad: '+calm.seen.speed)
    assert.equal(calm.seen.turns,0)
    run(0,6,l=>{free.look(l);floating=l})
    assert.equal(free.seen.turns,0)
    assert(free.seen.speed>.1&&free.seen.speed<1.5,'they spring up: '+free.seen.speed)
    const rise=[...sagged].filter(([k])=>k.startsWith('hose')).map(([key,p])=>middle(floating.get(key)!)-middle(p))
    assert(Math.min(...rise)>-.01&&rise.reduce((a,b)=>a+b,0)/rise.length>.03,'they rise: '+rise.map(v=>v.toFixed(3)))
    let still=0
    const drift=watcher(hz);run(0,2,l=>{drift.look(l);still++})
    assert(still&&drift.seen.speed>.005&&drift.seen.speed<.1,'they float gently: '+drift.seen.speed)
  })
  test(`undone straps lie on the couch under load and drift without it, at ${hz} Hz`,()=>{
    const run=cabin('outward',hz,56.5*hour),look=watcher(hz) // two men are in Eagle
    let lines=new Map<string,Vector3[]>()
    const f=run(1,1,l=>{lines=l})
    const straps=[...lines].filter(([k])=>k.startsWith('strap'))
    assert(straps.length>=8,'two empty couches have eight straps')
    const flat=straps.filter(([,p])=>over(p)<.05)
    assert(flat.length>=8,'they lie on the empty couches: '+straps.map(([k,p])=>k+' '+over(p).toFixed(2)))
    const names=f.names.slice(0,f.count)
    assert.equal(names.filter(n=>n==='strapRelease').length,straps.length/4)
    assert.equal(names.filter(n=>n==='harness').length,3-straps.length/4,'no fastened harness where the straps are undone')
    run(0,12,l=>{look.look(l);lines=l})
    assert.equal(look.seen.turns,0)
    assert(look.seen.speed>.005&&look.seen.speed<.2,'they drift gently: '+look.seen.speed)
    assert([...lines].some(([k,p])=>k.startsWith('strap')&&over(p)>.05),'some float up from the couch')
  })
}
// The pieces of a strap are flat boxes: x across the webbing, y along it, z out of its face.
const face=(m:Matrix4,k:number)=>new Vector3().setFromMatrixColumn(m,k).normalize()
const level=.5 // the steepest piece that counts as lying, as the sine of its slope
const resting=.025 // m, of its middle over the cushion
const degrees=180/Math.PI,crease=.5 // the cosine of the bend
const mostTwist=45 // degrees: a quarter turn takes two pieces or more
test('undone straps lie on their face under load, and never twist in steps',()=>{
  const run=cabin('outward',60,56.5*hour)
  const f=run(1,1/60),draw=f.draw.bind(f)
  let pieces:Matrix4[]=[],releases:Matrix4[]=[]
  f.draw=((id:string,m:Matrix4,...rest:never[])=>{
    if(id==='strapPiece')pieces.push(m.clone())
    if(id==='strapRelease')releases.push(m.clone())
    return (draw as (...all:unknown[])=>void)(id,m,...rest)
  }) as never
  /** The greatest angle between the faces of two pieces that follow each other, degrees. */
  const twist=()=>Math.max(...pieces.slice(1).map((m,i)=>{
    const was=pieces[i],end=new Vector3(0,.5,0).applyMatrix4(was).distanceTo(new Vector3(0,-.5,0).applyMatrix4(m))
    if(end>.02)return 0 // the next strap
    // Only the turn about the strap itself: a crease, where it doubles back, is no twist.
    if(face(was,1).dot(face(m,1))<crease)return 0
    const along=face(was,1).add(face(m,1)).normalize(),a=face(was,2).projectOnPlane(along),b=face(m,2).projectOnPlane(along)
    return a.length()<.3||b.length()<.3?0:Math.acos(Math.min(1,Math.abs(a.normalize().dot(b.normalize()))))*degrees
  }))
  const picture=(load:number,seconds:number,each:()=>void)=>{
    for(let k=0;k<seconds*60;k++){pieces=[];releases=[];run(load,1/60);each()}
  }
  picture(1,3,()=>{})
  assert(pieces.length>100,'the pieces are seen')
  const lying=pieces.filter(m=>{
    const at=new Vector3().setFromMatrixPosition(m)
    return Math.abs(face(m,1).y)<level&&over([at])<resting
  }),up=lying.map(m=>Math.abs(face(m,2).y))
  assert(lying.length>pieces.length/3,'most of them rest: '+lying.length+' of '+pieces.length)
  // The rest is where it turns over from its fitting, on which it stands.
  assert(up.filter(v=>v>.8).length/up.length>.75,'they lie flat: '+(up.filter(v=>v>.8).length/up.length).toFixed(2)+': '+up.map(v=>v.toFixed(1)).join(' '))
  assert(releases.every(m=>face(m,2).y>.7),'the release shows its face: '+releases.map(m=>face(m,2).y.toFixed(2)))
  assert(twist()<mostTwist,'under load: '+twist())
  let worst=0,turned=0,before:Vector3[]=[]
  picture(0,12,()=>{
    worst=Math.max(worst,twist())
    const now=pieces.map(m=>face(m,2))
    now.forEach((n,i)=>{if(before[i])turned=Math.max(turned,n.angleTo(before[i])*degrees)})
    before=now
  })
  assert(worst<mostTwist,'without load: '+worst)
  assert(turned<6,'no piece flips over from one picture to the next: '+turned)
})
test('a hose is not longer or shorter from one picture to the next',()=>{
  const run=cabin('ready',60),lengths=new Map<string,number[]>()
  const long=(p:Vector3[])=>p.reduce((sum,v,i)=>i?sum+v.distanceTo(p[i-1]):0,0)
  run(1,1);run(0,3,l=>{for(const [k,p] of l)(lengths.get(k)??lengths.set(k,[]).get(k)!).push(long(p))})
  for(const [key,all] of lengths)assert(Math.max(...all)/Math.min(...all)<1.06,key+' '+Math.min(...all).toFixed(3)+' '+Math.max(...all).toFixed(3))
})
test('after a pause the lines hang as before under the same load, and settle anew under another',()=>{
  const m=Mission.start('ready','easy'),w=new World(device),f=new Frame(new Buffers() as never)
  w.shake=false;w.mode=cabinView
  const look=(clock:number,load:number)=>{
    m.s.telemetry.g=load;f.reset();f.clock=clock;w.draw(f,m.s,1.6,clock,1)
    return new Map([...(couchLines as unknown as {lines:Lines}).lines].map(([k,l])=>[k,l.cord.p.map(p=>p.clone())]))
  }
  const far=(a:Map<string,Vector3[]>,b:Map<string,Vector3[]>)=>Math.max(...[...a].map(([k,p])=>Math.max(...p.map((v,i)=>v.distanceTo(b.get(k)![i])))))
  let rest=look(start,1)
  for(let n=1;n<5*60;n++)rest=look(start+n/60,1)
  const later=look(start+60,1),light=look(start+120,0)
  assert(far(rest,later)<.01,'as before: '+far(rest,later))
  assert(far(rest,light)>.05,'without load they hang otherwise: '+far(rest,light))
})
