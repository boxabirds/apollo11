import {test} from 'node:test'
import assert from 'node:assert/strict'
import {play} from './cameraTrace.ts'
import {Frame,V} from '../src/gpu/geometry.ts'
import {DEG} from '../src/flight/math.ts'
import {helmetRoom,solvePose} from '../src/world/body.ts'
import {helperPose,leaderPose,passingPoint,backupPose,waitingPose} from '../src/world/whiteRoomCrew.ts'
import {padCabin} from '../src/world/boardingMove.ts'
import type {State} from '../src/flight/state.ts'

// How far a man turns his eyes before he turns his head. Stahl, "Amplitude of human head movements
// associated with horizontal saccades", Experimental Brain Research 126 (1999), 41-54: people moved the
// eyes alone over 35.8 degrees, and ended a look with them within 44.0 degrees, both counted from side to side.
const alone=35.8/2,most=44/2 // degrees to one side
const packed=.3              // degrees, half a step of the seven bits that carry the angle
const across=.6/DEG,few=.05  // degrees at full scale, as gazeSpan in skin.wgsl; share of the time beyond the first limit
const met=(h:number,m:number,s=0)=>h*3600+m*60+s
const men=/^head(Commander|Pilot|Lander|Leader|Helper|Technician)(Far)?$/

test('in no scene does a man look at anything out of the corners of his eyes: his head turns to it',()=>{
  const seen=new Map<string,number[]>(),draw=Frame.prototype.draw
  let where=''
  Frame.prototype.draw=function(this:Frame,...a:Parameters<typeof draw>){
    const who=typeof a[0]==='string'&&a[0].match(men)?.[1]
    if(who){
      const key=where+' '+who,yaw=Math.abs(((a[5] as number)>>6&127)/63.5-1)*across
      if(!seen.has(key))seen.set(key,[])
      seen.get(key)!.push(yaw)
    }
    return draw.apply(this,a)
  }
  try{
    for(const [start,until] of [['arm',(s:State)=>s.phase==='ready'],['return',(s:State)=>s.time>met(112,33)]] as const)
      for(const shot of play({start,hz:20,until}))where=shot.phase
  }finally{Frame.prototype.draw=draw}
  assert(seen.size>=8,'only '+[...seen.keys()])
  for(const [who,all] of seen){
    assert(Math.max(...all)<most+packed,`${who}: ${Math.max(...all).toFixed(1)} degrees`)
    const far=all.filter(x=>x>alone+packed+1).length/all.length
    assert(all.length<20||far<few,`${who}: beyond ${alone} degrees for ${(100*far).toFixed(0)} per cent of the time`)
  }
})
test('a man of the closeout team turns his head smoothly to whatever he attends to',()=>{
  const poses={leader:(p:ReturnType<typeof V>)=>leaderPose(12,p),helper:(p:ReturnType<typeof V>)=>helperPose(12,p,passingPoint(12)),
    backup:(p:ReturnType<typeof V>)=>backupPose(padCabin,p),lander:(p:ReturnType<typeof V>)=>waitingPose(p)}
  const comfort=75,step=1 // degrees either way that a neck and a trunk turn in comfort, an estimate
  // In the pressure helmet the glass stops the head: further round than this, a seated man must turn his trunk.
  // The stop is soft (headInHelmet): when he would turn by the whole of the room, he has used tanh(1) of it.
  const reaches:Record<string,number>={lander:Math.floor(helmetRoom.turn/DEG*Math.tanh(1)+alone)}
  for(const [who,pose] of Object.entries(poses)){
    let last:number|undefined
    const reach=reaches[who]??comfort
    const {base}=pose(V())
    for(let a=-reach;a<=reach;a+=step){
      const target=V(4*Math.sin(a*DEG),1.5,4*Math.cos(a*DEG)).applyMatrix4(base),{pose:p}=pose(target)
      const head=solvePose(base,p,1).helmet,q=target.clone().applyMatrix4(head.clone().invert()),eyes=Math.atan2(q.x,q.z)/DEG
      assert(Math.abs(eyes)<most,`${who}: something ${a} degrees round is ${eyes.toFixed(1)} degrees off for his eyes`)
      if(last!==undefined)assert(Math.abs(eyes-last)<step,who+' jerks at '+a)
      last=eyes
    }
  }
})
