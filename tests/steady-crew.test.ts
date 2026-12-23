import test from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4,Quaternion,Vector3} from 'three'
import {Mission} from '../src/flight/mission.ts'
import {neutral} from '../src/flight/state.ts'
import {Frame} from '../src/gpu/geometry.ts'
import {CrewMember,type Pose} from '../src/world/astronaut.ts'
import {pointsOf,watch,joints,type Joint} from './jointTrace.ts'
import {shake,type Track} from './shake.ts'

// "The solver for arms and movement is consistently quite jittery": the
// owner, 22 December 2026. Shake is what a smooth curve through a quarter
// of a second leaves over (shake.ts).
const dt=1/60,mm=1000
const mostShake=145 // mm·s: half of what the elbows shook before the cure
const seen=.0015 // m of shake a viewer notices
const at=(j:Joint)=>joints.indexOf(j)

/** Total shake (mm·s) and the worst single frame (mm) of one joint. */
function measure(track:Track){
  let sum=0,peak=0
  for(const {shake:size} of shake(track)){
    if(size>seen)sum+=size*dt*mm
    peak=Math.max(peak,size*mm)
  }
  return {sum,peak}
}

test('a man takes hold with both hands, and lets go, without a jolt of the hips or the head',()=>{
  const man=new CrewMember({} as GPUDevice),f=new Frame(new Map()),base=new Matrix4()
  let last:Vector3[]|undefined,most=0
  for(let i=0;i<180;i++){
    const pose:Pose={eva:true,step:0,move:0,work:true}
    if(i>=60&&i<120)Object.assign(pose,{left:new Vector3(.2,1.2,.45),right:new Vector3(-.2,1.2,.45),
      leftAxis:new Vector3(1,0,0),rightAxis:new Vector3(1,0,0),crouch:.3,reach:.3})
    const now=pointsOf(man.prepare(f,base,pose,i*dt).skeleton)
    if(last)for(const j of ['pelvis','helmet'] as const)most=Math.max(most,now[at(j)].distanceTo(last[at(j)]))
    last=now
  }
  // 40 mm in a frame is 2.4 m/s, a fall rather than a shift of weight.
  assert(most*mm<40,'moved '+(most*mm).toFixed(0)+' mm in one frame')
})

test('unpacking the television, both men move without shaking',{timeout:900_000},async()=>{
  const from=225,to=300 // s: the commander on the pad, the pilot on the cable
  const m=Mission.start('eva','easy')
  m.setAutoPlay(true)
  while(m.s.age<from)m.advance(dt,neutral())
  const tracks=[0,1].map(()=>joints.map(():Track=>({wall:[],p:[]})))
  let held=0,off=0
  for await(const s of watch({from:m.s,until:s=>s.age>=to})){
    if(s.age<from+1)continue
    s.men.forEach((man,i)=>{
      if(!man)return
      const turn=man.chest.clone().invert(),chest=man.points[at('chest')]
      joints.forEach((j,n)=>{
        const p=man.points[n].clone()
        if(/^(elbow|wrist|hand)/.test(j))p.sub(chest).applyQuaternion(turn)
        tracks[i][n].wall.push(s.wall);tracks[i][n].p.push(p)
      })
      const {right,left,reachRight,reachLeft,gestureRight,gestureLeft}=man.pose
      for(const [side,goal,reach,gesture] of [['handR',right,reachRight,gestureRight],['handL',left,reachLeft,gestureLeft]] as const){
        // A hand at his own visor has let go of its work (visor.ts).
        if(!goal||gesture||(reach??1)<.999)continue
        held++
        if(man.points[at(side)].distanceTo(goal)>.002)off++
      }
    })
  }
  const all=(j:Joint)=>tracks.map(t=>measure(t[at(j)]))
  const elbows=[...all('elbowR'),...all('elbowL')].reduce((a,b)=>a+b.sum,0)
  const jolt=Math.max(...[...all('pelvis'),...all('helmet')].map(x=>x.peak))
  assert(elbows<mostShake,'elbows shake '+elbows.toFixed(0)+' mm·s')
  assert(jolt<30,'trunk jolts '+jolt.toFixed(0)+' mm')
  assert(held>1000&&off<held*.01,off+' of '+held+' frames with a hand off what it holds')
})

test('a hand whose job ends in one frame still travels back to his side',()=>{
  const man=new CrewMember({} as GPUDevice),f=new Frame(new Map()),base=new Matrix4()
  let last:Vector3|undefined,most=0
  for(let i=0;i<120;i++){
    const pose:Pose={eva:true,step:0,move:0,work:true}
    if(i<60)Object.assign(pose,{right:new Vector3(-.2,1.3,.5),rightAxis:new Vector3(1,0,0)})
    const hand=pointsOf(man.prepare(f,base,pose,i*dt).skeleton)[at('handR')]
    if(last)most=Math.max(most,hand.distanceTo(last))
    last=hand
  }
  const quick=4 // m/s, with what the trunk adds
  assert(most<quick*dt,'the glove moved '+(most*mm).toFixed(0)+' mm in one frame')
})

// Its back used to catch on his forearm, or not, by a few millimetres of
// elbow. Caught, it stayed a quarter turn out and fell to the soil.
for(const [name,before,offer,taken] of [['first',1187,1195,1197.2],['last',1296,1302.5,1304.1]] as const){ // s
  test('the camera turns past the pilot’s sleeve and into the commander’s glove at the '+name+' exchange',async()=>{
    const m=Mission.start('eva','easy');m.setAutoPlay(true)
    while(m.s.age<before)m.advance(dt,neutral())
    const turn=(x:Matrix4)=>new Quaternion().setFromRotationMatrix(x)
    const straight=55 // degrees
    let worst=0,held=false
    for await(const still of watch({from:m.s,until:s=>s.age>=taken})){
      const camera=still.world.equipment.items.get('camera')
      const wanted=still.men[1]?.pose.camera?.other
      if(!camera)continue
      if(wanted&&still.age>offer)worst=Math.max(worst,turn(wanted).angleTo(turn(camera.frame))*180/Math.PI)
      held=camera.joints[1].holding
    }
    assert(worst<straight,'the camera is '+worst.toFixed(0)+' degrees out of line')
    assert(held,'the commander has the camera in his left glove')
  })
}
