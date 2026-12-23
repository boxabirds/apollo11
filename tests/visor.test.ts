import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Quaternion,Ray,Vector3} from 'three'
import glove from '../src/data/glove.json' with {type:'json'}
import {Mission} from '../src/flight/mission.ts'
import {job} from '../src/flight/fieldwork.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {deployingTv,tv,tvTime} from '../src/flight/tvDeploy.ts'
import {visorTimes} from '../src/flight/tvTimes.ts'
import {Frame,M,V} from '../src/gpu/geometry.ts'
import {opticWords,writeVisor} from '../src/gpu/visorOptics.ts'
import {assistant,equipment,lead} from '../src/world/moonwalk.ts'
import {solvePose,type Skeleton} from '../src/world/body.ts'
import {goldVisorAt,visorLip,visorMoves,visorUp} from '../src/world/visor.ts'
import {estimateNote} from '../src/ui/estimates.ts'
import {CrewMember} from '../src/world/astronaut.ts'
import {Bench} from '../src/world/handling.ts'
import {HandSpace} from '../src/world/handSpace.ts'
import {ready,rigidContact} from '../src/world/looseWorld.ts'
import {televisionWork} from '../src/world/tvWork.ts'
import {origin} from '../src/world/fieldKit.ts'
import {DEG} from '../src/flight/math.ts'
import {SightMesh} from './sight-line.ts'

// The commander's gold visor: up on the 16 mm film (109:35:08 to 109:35:43),
// lowered by his own hand as he carries the television camera into the sunlight.
// How fast his arm may go in a pressure suit: the elbow on his chest, m/s, the forearm and the
// glove, degrees a second. The arm solver on its own swung the elbow round at 4 m/s in a tenth
// of a second, with the hand hardly moving.
const quick={elbow:1,forearm:240,glove:260}
type ArmAt={elbow:Vector3,along:Vector3,glove:Quaternion}
function armAt(rig:Skeleton,right:boolean):ArmAt{
  const inv=rig.chest.clone().invert(),l=rig.limbs.find(l=>(l.k<0)===right)!
  const elbow=V().setFromMatrixPosition(l.arm.lower).applyMatrix4(inv),wrist=V().setFromMatrixPosition(l.glove).applyMatrix4(inv)
  return {elbow,along:wrist.sub(elbow).normalize(),glove:new Quaternion().setFromRotationMatrix(inv.multiply(l.glove))}
}
function unhurried(a:ArmAt,b:ArmAt,seconds:number,at:string){
  const elbow=a.elbow.distanceTo(b.elbow)/seconds,forearm=a.along.angleTo(b.along)/DEG/seconds,glove=a.glove.angleTo(b.glove)/DEG/seconds
  assert(elbow<quick.elbow,`the elbow flies round at ${elbow.toFixed(2)} m/s at ${at}`)
  assert(forearm<quick.forearm,`the forearm swings round at ${forearm.toFixed(0)} degrees a second at ${at}`)
  assert(glove<quick.glove,`the glove turns at ${glove.toFixed(0)} degrees a second at ${at}`)
}
setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const met=(h:number,m:number,s:number)=>h*3600+m*60+s
const dt=1/60,meshes=new Proxy(new Map(),{get:(t,k)=>k==='get'?(id:string)=>({id}):Reflect.get(t,k)})
const palm=V(...glove.anchor as [number,number,number])
function scene(){
  const m=Mission.field('station','easy'),s=m.s,a=s.astronaut,f=new Frame(meshes as never)
  m.setAutoPlay(true)
  const rows:{u:number,time:number,up:number,gap:number,reach:number,left:number,hand:Vector3,arm:ArmAt,note:string,camera:number}[]=[]
  let rig:Skeleton|undefined
  for(let i=0;i<400000&&a.done<job.station&&tvTime(a)<visorTimes.back[1]+3;i++){
    if(s.hold)m.proceed()
    m.advance(dt,{x:0,y:0,z:0,jump:false,yaw:0})
    if(!deployingTv(a)||tvTime(a)<tv.pickUp[0])continue
    f.reset();f.clock=s.age
    const cdr=lead(s);equipment(s,f,cdr,assistant(s))
    rig=solvePose(cdr.frame,cdr.pose,s.age,rig,dt) as Skeleton
    const right=rig.limbs.find(l=>l.k<0)!,hand=palm.clone().applyMatrix4(right.glove)
    const lip=visorLip(true).applyMatrix4(goldVisorAt(rig.helmet,visorUp(s)))
    rows.push({u:tvTime(a),time:s.time,up:cdr.pose.visor??0,gap:hand.distanceTo(lip),reach:cdr.pose.reachRight??0,left:cdr.pose.reachLeft??0,
      hand:hand.clone().applyMatrix4(rig.chest.clone().invert()),arm:armAt(rig,true),note:estimateNote(s),camera:0})
  }
  return rows
}
const rows=scene()

test('his gold visor is up until his own hand brings it down',()=>{
  assert(rows.length>200)
  assert(rows.filter(r=>r.u<visorTimes.lower[0]).every(r=>r.up===1),'up before')
  assert(rows.filter(r=>r.u>visorTimes.lower[1]).every(r=>r.up===0),'down after')
  let last=1
  for(const r of rows){
    assert(r.up<=last+1e-9,'it only goes down');last=r.up
    if(r.up>0&&r.up<1)assert(r.gap<.03,`the visor moves with his glove ${(r.gap*100).toFixed(1)} cm away at ${r.u.toFixed(2)}`)
  }
  const down=rows.find(r=>r.up<.5)!
  assert(Math.abs(down.time-met(109,55,38))<4,'at '+(down.time-met(109,55,0)).toFixed(1)+' s after 109:55')
})
test('the left hand has the television camera all the while, and the right one comes back',()=>{
  for(const r of rows)if(r.u>tv.carry[0])assert(r.left>.99,'left hand off the mast at '+r.u.toFixed(2))
  assert(rows.at(-1)!.reach>.99)
  // No jerk: the glove never moves faster on his chest than a person reaching.
  for(let i=1;i<rows.length;i++){
    const speed=rows[i].hand.distanceTo(rows[i-1].hand)/(rows[i].u-rows[i-1].u||dt)
    assert(speed<2.2,`${speed.toFixed(2)} m/s at ${rows[i].u.toFixed(2)}`)
    if(rows[i].u>visorTimes.reach[0])unhurried(rows[i-1].arm,rows[i].arm,rows[i].u-rows[i-1].u||dt,rows[i].u.toFixed(2))
  }
})
test('the picture says that the time is an estimate, only then',()=>{
  const said=rows.filter(r=>r.note)
  assert(said.length>0&&said.every(r=>/estimate/.test(r.note)))
  assert(said[0].u<visorTimes.lower[0]&&said.at(-1)!.u>visorTimes.lower[1])
  assert(said.at(-1)!.u-said[0].u>=3,'long enough to read')
  assert.equal(rows[0].note,'')
})
test('raised, it is out of sight of his face',()=>{
  const hood=SightMesh.read('openHelmet'),gold=SightMesh.read('goldVisor')
  const face=V(0,.17,.10)
  for(const [x,y] of [[0,0],[.35,0],[-.35,0],[0,-.3],[.2,.2]]){
    const ray=new Ray(face.clone(),V(x,y,1).normalize())
    const inv=goldVisorAt(M(),1).invert()
    assert.equal(gold.firstHit(ray.clone().applyMatrix4(inv)),undefined,'the raised visor covers his face')
    assert.notEqual(gold.firstHit(ray),undefined,'the lowered one does')
    assert.equal(hood.firstHit(ray),undefined,'the opening is open')
  }
})
test('it slides under the cloth of the hood and never through it',()=>{
  const cloth:Vector3[]=[],middle=V(0,.162,.021)
  SightMesh.read('openHelmet').forEachFace((a,b,c)=>cloth.push(a.clone(),b.clone(),c.clone()))
  const outside=(ray:Ray)=>{
    let far=0;const p=V()
    for(let i=0;i<cloth.length;i+=3)if(ray.intersectTriangle(cloth[i],cloth[i+1],cloth[i+2],false,p))far=Math.max(far,p.distanceTo(ray.origin))
    return far
  }
  const gold=SightMesh.read('goldVisor').points.filter((_,i)=>i%7===0)
  for(const up of [.2,.4,.6,.8,1]){
    const at=goldVisorAt(M(),up)
    for(const q of gold){
      const p=q.clone().applyMatrix4(at).sub(middle),r=p.length(),hood=outside(new Ray(middle.clone(),p.normalize()))
      if(hood)assert(r<hood+.001,`${((r-hood)*1000).toFixed(1)} mm outside the hood, turned ${up}`)
    }
  }
})
test('with it up the wearer looks through clear layers',()=>{
  const f=new Frame(new Map()),p=new Float32Array(opticWords)
  f.visor=M();f.cam.eye.set(0,.179,.034);f.cam.target.set(0,.179,1);f.cam.build(1.5)
  writeVisor(f,p);assert.equal(p[15],1)
  f.visorUp=1;writeVisor(f,p);assert.equal(p[15],0)
  f.reset();assert.equal(f.visorUp,0)
})
test('a face in shade on the Moon gets the same light from the ground as the cloth around it',()=>{
  const wgsl=readFileSync('src/gpu/surface.wgsl','utf8')
  const fill=wgsl.split('\n').filter(l=>l.includes('hemi*=clothFill'))
  assert.equal(fill.length,1);assert.match(fill[0],/faces&&isHead\(k\)/)
})
test('one hand keeps the television camera upright and in its grip meanwhile',async()=>{
  await ready()
  const m=Mission.field('station','easy'),s=m.s,a=s.astronaut,f=new Frame(meshes as never)
  m.setAutoPlay(true)
  const bench=new Bench(),space=new HandSpace(),models=[new CrewMember(null as never),new CrewMember(null as never)]
  let seen=0
  for(let i=0;i<400000&&a.done<job.station&&tvTime(a)<visorTimes.back[1]+1;i++){
    if(s.hold)m.proceed()
    m.advance(dt,{x:0,y:0,z:0,jump:false,yaw:0})
    if(!deployingTv(a)||tvTime(a)<=0)continue
    f.reset();f.clock=s.age
    const crew=[lead(s),assistant(s)];equipment(s,f,crew[0],crew[1])
    const hands=crew.map((c,j)=>c&&models[j].prepare(f,c.frame,c.pose).skeleton)
    bench.begin(s);space.begin(s.age,hands,crew.map(c=>c?.pose),rigidContact)
    const {post,mast}=televisionWork(bench,s,hands,space)!,u=tvTime(a)
    if(u<tv.pickUp[1])continue
    seen++
    const up=V(0,1).transformDirection(post.frame),off=origin(post.frame).distanceTo(origin(mast))
    assert(post.active.some(g=>g.id===1),'left grip lost at '+u.toFixed(2))
    assert(up.y>.94,`it leans ${(Math.acos(up.y)/DEG).toFixed(0)} degrees at ${u.toFixed(2)}`)
    assert(off<.12,`${(off*100).toFixed(0)} cm from where he holds it at ${u.toFixed(2)}`)
  }
  assert(seen>100)
})

// AS11-40-5894, about 110:34, has him at the table with his face bare.
test('his free hand has raised the visor again by the photograph at the table, and lowers it before he goes into the sun',()=>{
  const m=Mission.field('bulk','easy'),s=m.s,a=s.astronaut,f=new Frame(meshes as never),photograph=met(110,34,13)
  const [,raise,lower]=visorMoves
  m.setAutoPlay(true)
  let rig:Skeleton|undefined,last=0,seen=-1,notes=new Set<string>(),fastest=0,before:Vector3|undefined,then=0,moving=0,photo=false,arm:ArmAt|undefined
  for(let i=0;i<900000&&!(a.work===job.inspection&&!a.staging&&a.workAt>lower.back[1]+1);i++){
    if(s.hold)m.proceed()
    m.advance(dt,{x:0,y:0,z:0,jump:false,yaw:0})
    const move=[raise,lower].find(q=>q.at(s)>=q.reach[0]&&q.at(s)<=q.back[1])
    const up=visorUp(s)
    if(!photo&&s.time>photograph){photo=true;assert.equal(up,1,'down in AS11-40-5894')}
    if(estimateNote(s))notes.add(estimateNote(s))
    if(!move){assert(Math.abs(up-last)<1e-9,'the visor moved by itself at '+a.workAt);before=undefined;rig=undefined;continue}
    f.reset();f.clock=s.age
    const cdr=lead(s);equipment(s,f,cdr,assistant(s))
    // The Director runs the scoops up to 41 times as fast. Let the arm come to rest in each
    // picture, to see where it is sent and not how far it lags.
    for(let k=move===raise||!rig?60:1;k>0;k--)rig=solvePose(cdr.frame,cdr.pose,s.age-(k-1)*dt,rig,dt) as Skeleton
    const limb=rig!.limbs.find(l=>(l.k<0)===move.right)!,hand=palm.clone().applyMatrix4(limb.glove)
    const lip=visorLip(move.right).applyMatrix4(goldVisorAt(rig!.helmet,up)),t=move.at(s)
    if(up>0&&up<1){moving++;assert(hand.distanceTo(lip)<.03,`the glove is ${(hand.distanceTo(lip)*100).toFixed(1)} cm from the visor at ${t.toFixed(2)}`)}
    if(move===raise)assert((cdr.pose.reachRight??0)>.99,'the right hand leaves the scoop')
    const own=hand.applyMatrix4(rig!.chest.clone().invert())
    if(before&&t>then)fastest=Math.max(fastest,own.distanceTo(before)/(t-then))
    const now=armAt(rig!,move.right)
    if(arm&&before&&t>then)unhurried(arm,now,t-then,t.toFixed(2))
    before=own;arm=now;then=t;last=up;seen=Math.max(seen,up)
  }
  assert(photo&&moving>40&&seen===1&&last===0)
  assert(fastest<2.2,fastest.toFixed(2)+' m/s')
  assert.deepEqual([...notes].map(n=>/raises|lowers/.exec(n)?.[0]),['raises','lowers'])
})
