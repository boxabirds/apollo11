import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4,Vector3} from 'three'
import {play} from './cameraTrace.ts'
import {eyeLevel,Onset} from '../src/world/eyeLevel.ts'
import {DEG} from '../src/flight/math.ts'

// A shot of a man from the waist or wider holds the whole of his helmet. For a long
// moment of the contingency sample his head was cut off at the neck, with the visor up.
const radius=.17,chestBelow=.45,waistBelow=.75 // m, about the middle of the helmet
const waistTall=1.15 // m of the scene where he stands
const cutBy=.02 // half heights
const passing=.7 // s: the lens closes in on his hands, or comes back from them
const gap=.3 // s
const hz=20

test('in the first job no shot of the man is held with his helmet cut off',()=>{
  let cut=false,since=-1,last=-1,worst=0,where='',frames=0
  const p=new Vector3(),m=new Matrix4()
  for(const q of play({start:'eva',hz,seconds:400,until:s=>s.astronaut.done>=1,look:(f,s)=>{
    cut=false
    const i=f.names.findIndex(n=>n==='helmet'||n==='openHelmet')
    if(s.phase!=='eva'||s.astronaut.ladder<1||i<0)return
    m.fromArray(f.instances,24*i)
    const head=new Vector3(0,.16,.02).applyMatrix4(m),half=Math.tan(f.cam.fov*DEG/2),away=head.distanceTo(f.cam.eye)
    const see=(below:number)=>f.cam.ndc(p.copy(head).setY(head.y-below)).clone()
    const top=see(0),r=radius/(away*half)
    if(top.z<=0||2*away*half<waistTall)return
    frames++
    if(![see(chestBelow),see(waistBelow)].some(v=>v.z>0&&Math.abs(v.x)<1&&Math.abs(v.y)<1))return
    cut=Math.max(Math.abs(top.y)+r,Math.abs(top.x)+r/f.cam.aspect)-1>cutBy
  }})){
    if(!cut||q.inside||q.map)continue
    if(last<0||q.wall-last>gap)since=q.wall
    last=q.wall
    if(last-since>worst){worst=last-since;where=q.label}
  }
  assert(frames>30*hz)
  assert(worst<passing,'his helmet is cut for '+worst.toFixed(1)+' s up to '+where)
})

const fov=46,shot=(tall:number,x=0)=>{
  const distance=tall/2/Math.tan(fov*DEG/2),at=new Vector3(x,.8,0)
  return {at,fov,distance,eye:at.clone().add(new Vector3(0,.3,distance))}
}
const helmetAt=1.65 // m
const reach=(v:ReturnType<typeof shot>,x:number)=>{
  const angle=Math.atan2(helmetAt+radius-v.eye.y,Math.hypot(x-v.eye.x,v.eye.z))-Math.atan2(v.at.y-v.eye.y,Math.hypot(v.at.x-v.eye.x,v.at.z-v.eye.z))
  return Math.tan(angle)/Math.tan(fov*DEG/2)
}
test('a shot from the waist holds the whole helmet with room above it, and a shot of his hands stays',()=>{
  const men=[{at:new Vector3(),helmet:new Vector3(0,helmetAt,0)}]
  for(const tall of [1.5,1.8,2.2,3]){
    const v=shot(tall)
    eyeLevel(v,men)
    assert(reach(v,0)<.95,tall+' m: the helmet reaches '+reach(v,0).toFixed(2))
  }
  const hands=shot(.6),eye=hands.eye.clone(),at=hands.at.clone()
  eyeLevel(hands,men)
  assert(hands.eye.equals(eye)&&hands.at.equals(at))
})
test('from one man to the other the rule passes without a jerk',()=>{
  const men=[{at:new Vector3(),helmet:new Vector3(0,helmetAt,0)},{at:new Vector3(1.4,0,0),helmet:new Vector3(1.4,1.2,0)}]
  const ease=new Onset(),rate=60,most=.02 // m from one picture to the next
  let last:Vector3|undefined
  for(let i=0;i<=6*rate;i++){
    const v=shot(2,1.4*Math.min(1,i/(5*rate)))
    eyeLevel(v,men,1,undefined,undefined,1+i/rate,ease)
    const now=new Vector3(v.eye.y,v.eye.z,v.at.y)
    if(last)assert(now.distanceTo(last)<most,'moves '+now.distanceTo(last).toFixed(3)+' m at '+(i/rate).toFixed(2)+' s')
    last=now
  }
})
