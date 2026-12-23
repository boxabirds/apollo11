// The contingency sampler unfolds because gloves move it and because it falls, never by itself.
// Everything here is measured on the parts as they are drawn, with the physics running.
import './cameraTrace.ts'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4,Vector3} from 'three'
import {Mission} from '../src/flight/mission.ts'
import {neutral} from '../src/flight/state.ts'
import {Frame,V} from '../src/gpu/geometry.ts'
import {World} from '../src/world/world.ts'
import {MOON_G} from '../src/flight/dynamics.ts'
import {ground} from '../src/flight/terrain.ts'
import {LooseWorld,ready,step} from '../src/world/looseWorld.ts'
import {folding} from '../src/world/samplerWork.ts'
import {unfolded} from '../src/world/sectionChain.ts'
import glove from '../src/data/glove.json' with {type:'json'}

const degrees=180/Math.PI
const lengths=[.193,.2,.2,.2,.07] // grip, three tubes, ring collar, m
/** A glove whose palm is this near a part's middle line has it, m: the palm on a tube, or on the stack. */
const touching=.08
/** How far the thumb of the hand that has the bundle can push the grip off the stack, deg. */
const thumb=20
/** Opening at which a joint is still clear of its stops, deg. */
const stops={folded:3,open:175}
const holding=5.85 // s, just before the left glove opens
const inGlove=.055 // m, palm to the middle line of the nearest tube, as he takes it: .050
const between={from:4.3,to:9.4} // of the job's clock, s: from the pocket to the first scoop
const firstScoop=8.2 // s, as the ring starts down to the soil

type Shot={at:number,time:number,ends:[Vector3,Vector3][],open:number[],right:number[],left:number[]}
class Buffers extends Map<string,never>{override get(){return {} as never}}
const device={createBuffer:({size}:{size:number})=>({getMappedRange:()=>new ArrayBuffer(size),unmap(){}})} as never

async function film(hz:number,change?:(n:number,mission:Mission)=>void){
  const mission=Mission.field('contingency' as never,'easy')
  mission.setAutoPlay(true)
  const world=new World(device),frame=new Frame(new Buffers() as never)
  world.shake=false
  await (world as unknown as {loose:{prepare():Promise<void>}}).loose.prepare()
  const shots:Shot[]=[]
  let wall=0
  for(let n=0;n<600*hz;n++){
    const a=mission.s.astronaut
    change?.(n,mission)
    mission.advance(1/hz,neutral())
    wall+=1/hz
    if(a.done>=1||a.work===1&&a.workAt>between.to)break
    if(a.work!==1||a.staging)continue
    frame.reset()
    frame.clock=wall
    world.draw(frame,mission.s,1.6,wall,mission.speedFactor)
    if(a.workAt<between.from)continue
    const parts:Matrix4[]=[]
    for(const id of ['fieldGrip','fieldStem','fieldRing'])for(let i=0;i<frame.count;i++){
      if(frame.names[i]===id)parts.push(new Matrix4().fromArray(frame.instances,i*24))
    }
    if(parts.length!==lengths.length)continue
    const down=parts.map(q=>new Vector3().setFromMatrixColumn(q,1).negate().normalize())
    const ends=parts.map((q,i)=>{
      const end=V().setFromMatrixPosition(q)
      return [end.clone().addScaledVector(down[i],-lengths[i]),end] as [Vector3,Vector3]
    })
    const gaps=world.crew[0].skeleton!.limbs.map(l=>{
      const palm=V(...(glove.anchor as [number,number,number])).applyMatrix4(l.glove)
      return ends.map(([a,b])=>{
        const along=b.clone().sub(a),u=Math.min(1,Math.max(0,palm.clone().sub(a).dot(along)/along.lengthSq()))
        return palm.distanceTo(a.clone().addScaledVector(along,u))
      })
    })
    shots.push({at:a.workAt,time:mission.s.age,ends,right:gaps[0],left:gaps[1],
      open:down.slice(1).map((d,i)=>180-down[i].angleTo(d)*degrees)})
  }
  assert.ok(shots.length>2*hz,'the unfolding was filmed')
  return shots
}
const middle=([a,b]:[Vector3,Vector3])=>a.clone().add(b).multiplyScalar(.5)
/** Mean place of the parts below the grip, by length. */
const centre=(s:Shot)=>{
  const c=V(),whole=lengths.slice(1).reduce((n,l)=>n+l,0)
  s.ends.slice(1).forEach((e,i)=>c.addScaledVector(middle(e),lengths[i+1]/whole))
  return c
}
const free=(s:Shot)=>s.left.slice(1).every(d=>d>touching)&&s.right.slice(1).every(d=>d>touching)

const played=film(60)

test('the grip leaves the stack no further than a thumb pushes it, until the other glove has it',async()=>{
  const alone=(await played).filter(s=>s.right[0]>touching&&s.at<6)
  assert.ok(alone.length>10)
  const worst=alone.reduce((a,b)=>b.open[0]>a.open[0]?b:a)
  assert.ok(worst.open[0]<thumb,`${worst.open[0].toFixed(0)} deg at ${worst.at.toFixed(2)}, right glove ${worst.right[0].toFixed(2)} m away`)
})

test('until he lets go the bundle stays in the left glove, also while the grip swings up',async()=>{
  for(const s of (await played).filter(s=>s.at>4.5&&s.at<holding)){
    const nearest=Math.min(...s.left)
    assert.ok(nearest<inGlove,`${(1000*nearest).toFixed(0)} mm at ${s.at.toFixed(2)}`)
  }
})

test('sections that no glove holds fall, and do not wait in the air',async()=>{
  const shots=await played
  const loose=shots.findIndex(free)
  assert.ok(loose>0)
  const hinge=(s:Shot)=>s.ends[0][1].y
  const depth=(s:Shot)=>hinge(s)-centre(s).y
  const last=shots.at(-1)!
  // A folded stack that hangs from its first joint is a pendulum of about 0.2 m. From level, it
  // takes half a second to swing down on the Moon. By then it must be most of the way.
  const later=shots.find(s=>s.time>shots[loose].time+.5)!
  assert.ok(depth(later)>.5*depth(last),`${(1000*depth(later)).toFixed(0)} of ${(1000*depth(last)).toFixed(0)} mm down half a second after the glove left at ${shots[loose].at.toFixed(2)}`)
})

const still=1e-4 // m
const quickest=3.5 // m/s
const lasting=12 // frames
/** The old scripted joints stored 51 mm of lift. Frame by frame measurement alone can show 25. */
const motor=.035 // m

test('free sections gain no energy that gravity and the joint above did not give them',async()=>{
  // Seen from a joint that is off its stops, the parts below it speed up only by falling and by
  // that joint's own acceleration. What is left over is work done by nothing: a motor.
  const shots=await played,mass=lengths.slice(1)
  let height=0,where=''
  for(let j=0;j<mass.length;j++){
    let extra=0,recent:number[]=[]
    const below=mass.map((m,k)=>k<j?0:m),whole=below.reduce((n,m)=>n+m,0)
    for(let i=2;i<shots.length-1;i++){
      const run=shots.slice(i-2,i+2),[p,a,b,c]=run
      if(!free(p)||run.some(s=>s.open[j]>stops.open||s.open[j]<stops.folded)||c.time-p.time>.1){extra=0;recent=[];continue}
      const pivot=(s:Shot)=>s.ends[j][1]
      const rel=(s:Shot,k:number,end:0|1)=>s.ends[k+1][end].clone().sub(pivot(s))
      const h=b.time-a.time
      const speed=(s:Shot,e:Shot,k:number)=>{
        const [u,v]=([0,1] as const).map(q=>rel(e,k,q).sub(rel(s,k,q)).divideScalar(h))
        return (u.lengthSq()+u.dot(v)+v.lengthSq())/6
      }
      const push=pivot(c).clone().sub(pivot(b)).sub(pivot(a)).add(pivot(p)).divideScalar(2*h*h)
      const pull=V(0,-MOON_G,0).sub(push)
      below.forEach((m,k)=>{
        const mid=(s:Shot)=>rel(s,k,0).add(rel(s,k,1)).multiplyScalar(.5)
        extra+=m*(speed(b,c,k)-speed(p,a,k))/2-m*pull.dot(mid(b).sub(mid(a)))
      })
      extra=Math.max(0,extra)
      // As a height: how far the parts would have to be lifted to store it. The quick snap of a
      // joint cannot be followed from frame to frame and shows as a spike that goes again. What
      // a motor puts in stays, so only the least of a fifth of a second counts.
      recent.push(extra/whole/MOON_G)
      if(recent.length>lasting)recent.shift()
      const lift=recent.length<lasting?0:Math.min(...recent)
      if(lift>height){height=lift;where=`joint ${j+1} at ${b.at.toFixed(2)}`}
    }
  }
  assert.ok(height<motor,`worth ${(1000*height).toFixed(0)} mm of lift, ${where}`)
})

test('from a hand that keeps still the parts only fall, and lose energy to the joints',async()=>{
  await ready()
  const d=Mission.field('contingency' as never,'easy').s.descent
  const at=V(d.x+6.5,0,d.z+3.2) // open ground
  at.y=ground(at.x,at.z)+1.4
  const top=new Matrix4().setPosition(at),world=new LooseWorld(d)
  const start=[.6,0,0,0],shots:{ends:Vector3[][],open:readonly number[]}[]=[]
  for(let n=0;n<4/step;n++){
    world.begin(step)
    const state=world.dangle('test',folding,top,()=>({open:start,earlier:{top,open:start,dt:0}}))!
    world.end([])
    const open=state.caught?[1,1,1,1]:state.open
    shots.push({open,ends:unfolded(top,open,folding).map((m,i)=>[V(),V(0,folding.sections[i].ring?0:folding.sections[i].length)].map(p=>p.applyMatrix4(m)))})
  }
  world.free()
  const whole=folding.sections.reduce((n,p)=>n+p.mass,0)
  const energy=(i:number)=>folding.sections.reduce((sum,{mass},k)=>{
    const [u,v]=[0,1].map(e=>shots[i+1].ends[k][e].clone().sub(shots[i-1].ends[k][e]).divideScalar(2*step))
    const y=(shots[i].ends[k][0].y+shots[i].ends[k][1].y)/2-at.y
    return sum+mass*((u.lengthSq()+u.dot(v)+v.lengthSq())/6+MOON_G*y)
  },0)/whole/MOON_G
  let least=Infinity,rise=0,when=0
  for(let i=1;i<shots.length-1;i++){
    const e=energy(i)
    least=Math.min(least,e)
    if(e-least>rise){rise=e-least;when=i}
  }
  assert.ok(rise<.02,`energy worth ${(1000*rise).toFixed(0)} mm of lift appears at ${(when*step).toFixed(2)}`)
})

test('it is straight and locked before the first scoop, and stays so',async()=>{
  for(const s of (await played).filter(s=>s.at>firstScoop))s.open.forEach(q=>assert.ok(q>179.5,`${q} at ${s.at}`))
})

test('it also comes straight at a slow and at a fast screen rate, and moves without a jolt',async()=>{
  for(const hz of [30,144]){
    const shots=await film(hz)
    for(const s of shots.filter(s=>s.at>firstScoop))s.open.forEach(q=>assert.ok(q>179.5,`${hz} Hz: ${q} at ${s.at}`))
    let most=0,when=0
    for(let i=1;i<shots.length;i++){
      const [a,b]=[shots[i-1],shots[i]]
      if(b.at>firstScoop)break
      b.ends.forEach((e,k)=>{
        const moved=e[1].distanceTo(a.ends[k][1])
        // A fast screen shows some steps of the crew's clock twice, and must show the same.
        if(b.time===a.time){assert.ok(moved<still||b.at<holding,`${hz} Hz: ${(1000*moved).toFixed(1)} mm in no time at ${b.at}`);return}
        const v=moved/(b.time-a.time)
        if(v>most){most=v;when=b.at}
      })
    }
    // Falling freely over its whole length of 0.9 m it would reach 1.7 m/s, and the tip of a
    // chain that snaps straight goes about twice as fast as its middle.
    assert.ok(most<quickest,`${hz} Hz: ${most.toFixed(1)} m/s at ${when.toFixed(2)}`)
  }
})
