import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {play} from './cameraTrace.ts'
import {eyeLevel} from '../src/world/eyeLevel.ts'
import {DEG} from '../src/flight/math.ts'

const shot=(tall:number,down:number,aside=0)=>{
  const fov=46,distance=tall/2/Math.tan(fov*DEG/2),at=new Vector3(aside,.95,0)
  return {at,fov,distance,eye:at.clone().add(new Vector3(0,Math.sin(down),Math.cos(down)).multiplyScalar(distance))}
}
const down=(v:ReturnType<typeof shot>)=>Math.asin((v.eye.y-v.at.y)/v.distance)
test('a shot of a man comes down to head height at its own distance, and a shot of a tool or of the ground stays',()=>{
  const men=[{at:new Vector3()}]
  const man=shot(2.6,65*DEG),aim=man.at.clone()
  eyeLevel(man,men)
  assert(down(man)<man.fov*DEG/2*.6,'the horizon is in the picture')
  assert(man.eye.y>1.5&&man.eye.y<2.1,'at head height: '+man.eye.y)
  // The aim itself may rise a little, for the whole of his helmet.
  assert(Math.abs(man.eye.distanceTo(aim)-man.distance)<1e-9)
  for(const other of [shot(.6,65*DEG),shot(2.6,65*DEG,9),shot(2.6,5*DEG)]){
    const eye=other.eye.clone()
    eyeLevel(other,men)
    assert(other.eye.distanceTo(eye)<1e-9)
  }
})
test('the lens does not come down into the man beside it',()=>{
  // The way over his shoulder once became a way through him.
  const other=new Vector3(0,0,2.9),v=shot(2.6,65*DEG)
  other.z=v.distance*.97
  eyeLevel(v,[{at:new Vector3()},{at:other}])
  assert(v.eye.distanceTo(other.clone().setY(1.3))>.55,'clear of his suit')
})
test('between a man and a tool, and between beside him and away, the lens comes down gradually',()=>{
  let last:number|undefined
  for(let i=0;i<=200;i++){
    const v=shot(1+i/200,60*DEG)
    eyeLevel(v,[{at:new Vector3()}])
    if(last!==undefined)assert(Math.abs(down(v)-last)<1.5*DEG)
    last=down(v)
  }
})
test('through the bulk sample the horizon stays in the shots of a man, except to see him past the flag',()=>{
  // The overview of the nine trips once looked down on both men at 73 degrees.
  const hz=6
  // Two places in the job where, from head height, the flag stands in front of
  // a man (clear-sight.test.ts): as they arrive, and in the overview.
  const pastFlag=(label:string)=>{
    const at=+(/^job 4 at (.*)/.exec(label)?.[1]??NaN)
    return at===0||at>27&&at<410 // s into the job
  }
  const elsewhere=2,inAll=16 // s; it was 33 s in all
  let without=0,past=0,frames=0
  for(const s of play({start:'bulk',hz,seconds:300,until:s=>s.astronaut.done>=4})){
    const m=s.turn,pitch=Math.asin(2*(m.y*m.z-m.w*m.x)),half=Math.atan(s.tangent),a=s.asked
    if(!a||s.inside||s.map)continue
    const tall=2*a.from.distanceTo(a.at)*s.tangent
    if(tall<1.9||!s.people.some(p=>p.distanceTo(a.at)<.7*tall))continue
    frames++
    if(pitch>half){if(pastFlag(s.label))past++;else without++}
  }
  assert(frames>30*hz)
  const said=(without/hz).toFixed(1)+' s, and '+(past/hz).toFixed(1)+' s to see past the flag, of '+(frames/hz).toFixed(0)+' s have no horizon'
  assert(without/hz<elsewhere,said)
  assert((without+past)/hz<inAll,said)
})
