import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import glove from '../src/data/glove.json' with {type:'json'}
import {Bench,instance} from '../src/world/handling.ts'
import {HandSpace} from '../src/world/handSpace.ts'
import {plaqueWork} from '../src/world/plaque.ts'
import {Mission} from '../src/flight/mission.ts'
import {ground,setTerrain} from '../src/flight/terrain.ts'
import {job} from '../src/flight/fieldwork.ts'
import {DEG} from '../src/flight/math.ts'
import {plaque,plaqueSeconds,plaqueTime,unveiling} from '../src/flight/plaque.ts'
import {Frame,V} from '../src/gpu/geometry.ts'
import {assistant,lead,equipment} from '../src/world/moonwalk.ts'
import {solvePose,type Skeleton} from '../src/world/body.ts'
import {origin} from '../src/world/fieldKit.ts'
import {jointAngles,shoulderLimit,stops} from '../src/world/handPose.ts'
import {ladderLeg,plaqueCoverAt,surfaceFrame} from '../src/world/lander.ts'

// E23: the unveiling and reading of the plaque, 109:52:19 to 109:53:40
// (Lunar Surface Journal), with the cover that AS11-40-5900 shows on the soil.
setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const met=(h:number,m:number,s:number)=>h*3600+m*60+s
const dt=1/30
type Row={u:number,time:number,cover:number[],lead:ReturnType<typeof lead>,rig:Skeleton,anchor:number[]}
function scene(){
  const m=Mission.field('station','easy'),s=m.s,a=s.astronaut
  // A Frame that remembers the cover as it is drawn.
  let cover:number[]=[]
  const f=new Frame(new Proxy(new Map(),{get:(t,k)=>k==='get'?(id:string)=>({id}):Reflect.get(t,k)}) as never)
  const draw=f.draw.bind(f)
  f.draw=((id:string,matrix:{elements:number[]},...rest:never[])=>{if(id==='plaqueCover')cover=[...matrix.elements];return draw(id as never,matrix as never,...rest)}) as typeof f.draw
  m.setAutoPlay(true)
  const rows:Row[]=[]
  const bench=new Bench(),missed=new Bench(),area=new HandSpace()
  let released=0,angle=0,lift=0,fall=0
  const bad:string[]=[]
  let last:Skeleton|undefined,before:number[]|undefined,after:number[]|undefined
  for(let i=0;i<400000&&a.done<job.station;i++){
    if(s.hold)m.proceed()
    m.advance(dt,{x:0,y:0,z:0,jump:false,yaw:0})
    f.reset();f.clock=s.age
    const cdr=lead(s)
    equipment(s,f,cdr,assistant(s))
    if(!unveiling(a)){
      if(a.work===job.station&&!rows.length)before=cover
      if(rows.length&&!after&&a.workAt>4.3)after=cover
      continue
    }
    const rig=last=solvePose(cdr.frame,cdr.pose,s.age,last,dt) as Skeleton
    if(plaqueTime(a)>5.25&&plaqueTime(a)<12.2){
      bench.begin(s);missed.begin(s)
      area.begin(s.age,[rig],[cdr.pose])
      const stopped=plaqueWork(missed,s,f,[],area)!
      assert.equal(stopped.hinge.q,0)
      assert(!stopped.drop)
      const work=plaqueWork(bench,s,f,[rig],area)!
      if(work.drop){
        if(!released)released=plaqueTime(a)
        angle=work.hinge.q
        lift=work.pin
        fall=Math.max(fall,1.6-instance(f,'plaqueCover')!.elements[13])
      }
    }
    const anchor=rig.limbs.map((l,j)=>{
      const target=j?cdr.pose.left:cdr.pose.right,w=target?(j?cdr.pose.reachLeft:cdr.pose.reachRight)??1:0
      const offset=(l as {contactOffset?:ReturnType<typeof V>}).contactOffset
      return target&&w>=.9999?V(...glove.anchor).applyMatrix4(l.glove).distanceTo(offset?target.clone().add(offset):target)*1000:0
    })
    for(const [j,l] of rig.limbs.entries()){
      const q=jointAngles(rig.chest,l)
      let excess=Math.max(q.elevation-Math.acos(shoulderLimit(Math.sin(q.forward))),-47*DEG-q.forward,-35*DEG-q.outward)
      for(const [name,[lo,hi]] of Object.entries(stops))excess=Math.max(excess,q[name as keyof typeof stops]-hi,lo-q[name as keyof typeof stops])
      if(excess>1e-6)bad.push((j?'left':'right')+' arm past its stop at '+plaqueTime(a).toFixed(2))
    }
    rows.push({u:plaqueTime(a),time:s.time,cover,lead:cdr,rig,anchor})
  }
  return {rows,bad,before,after,s,released,angle,lift,fall}
}
const run=scene()
test('the glove swings the plaque cover, clears both pins and releases the sheet to fall',()=>{
  assert(run.released>=8.54&&run.released<8.68)
  assert(run.angle>1.88&&run.lift>=.011)
  assert(run.fall>1)
})

const at=(u:number)=>run.rows.reduce((b,r)=>Math.abs(r.u-u)<Math.abs(b.u-u)?r:b)

test('the equipment job waits while the commander unveils and reads the plaque, on the recorded clock',()=>{
  const {rows}=run
  assert(rows.length>plaqueSeconds/dt*.9,'the unveiling was not played: '+rows.length)
  const opening=rows.filter(r=>r.u>=plaque.open[0]&&r.u<=plaque.open[1])
  assert(opening.some(r=>Math.abs(r.time-met(109,52,19))<20),'not opened at 109:52:19')
  const reading=rows.filter(r=>r.u>=plaque.read[0]&&r.u<=plaque.read[1])
  assert(reading[0].time<=met(109,52,57)&&reading.at(-1)!.time>=met(109,52,57),'the reading tape is not heard while he reads')
})
test('he reads it standing on the front footpad, and comes down again',()=>{
  const {rows,s}=run
  const leg=ladderLeg(surfaceFrame(s.descent.x,s.descent.floor,s.descent.z))
  for(const r of rows.filter(r=>r.u>=plaque.up[1]&&r.u<=plaque.down[0])){
    for(const tread of r.lead.pose.treads!){
      const p=origin(tread)
      assert(p.y-ground(p.x,p.z)>.08,'a boot is not up on the pad at '+r.u.toFixed(2))
    }
  }
  void leg
  const height=(r:Row)=>Math.max(...(r.lead.pose.treads??[]).map(tread=>origin(tread).y-ground(origin(tread).x,origin(tread).z)))
  const up=height(at((plaque.read[0]+plaque.read[1])/2)),down=height(at(plaque.down[1]+.3))
  assert(down<up-.05,'still on the pad: '+down.toFixed(3)+' against '+up.toFixed(3)+' up there')
})
test('his gloves meet the rail and the cover, inside the suit’s limits',()=>{
  assert.deepEqual(run.bad,[])
  const opening=at((plaque.open[0]+plaque.open[1])/2)
  assert(opening.lead.pose.right&&(opening.lead.pose.reachRight??0)>.9999,'no glove on the cover')
  assert(opening.anchor[0]<=1,'right glove '+opening.anchor[0].toFixed(2)+' mm from the cover edge')
  assert(opening.anchor[1]<=1,'left glove '+opening.anchor[1].toFixed(2)+' mm from the rail')
  // The glove holds the cover's free edge as it swings.
  const edge=V(.2,0,.016).applyMatrix4({elements:opening.cover} as never)
  assert(opening.lead.pose.right!.distanceTo(edge)<.01,'the glove is not on the cover edge')
})
test('the cover is closed before, swings open in his hand, and lies on the soil after',()=>{
  const {before,after,s}=run
  const leg=ladderLeg(surfaceFrame(s.descent.x,s.descent.floor,s.descent.z))
  assert(before&&before.every((v,i)=>Math.abs(v-plaqueCoverAt(leg).elements[i])<1e-6),'not closed before')
  assert(after,'not drawn after')
  const p=V(after[12],after[13],after[14])
  const low=Math.min(...[[0,-.1,0],[.205,-.1,0],[0,.1,0],[.205,.1,0]].map(([x,y,z])=>V(x,y,z).applyMatrix4({elements:after} as never).y-ground(p.x,p.z)))
  assert(low>-.02&&low<.03,'the cover is not lying on the soil: '+low.toFixed(3))
})
