import {test} from 'node:test'
import assert from 'node:assert/strict'
import {M,type Frame} from '../src/gpu/geometry.ts'
import {clearance,coverage,faces,inPicture,partsOf,seen,type Part} from './faceView.ts'
import {play,type Run} from './cameraTrace.ts'
import {World} from '../src/world/world.ts'
import {boardingSeconds,padCabin,throughHatch} from '../src/world/boardingMove.ts'
import {awayFrom,facingHim,leavesHim,lookIn,pastHim} from '../src/world/armShot.ts'
import {armLevel,armPivot} from '../src/world/access.ts'
import {sight,type Sight} from '../src/world/windowFlight.ts'
import {allSeated} from '../src/world/ingressOrder.ts'
import {seatingTime} from '../src/flight/mission.ts'
import {hatchClose} from '../src/flight/missionTime.ts'
import {dwell} from '../src/flight/checklist.ts'
import type {State} from '../src/flight/state.ts'

// The two places where the Director shows the crew's faces: over the couches as he
// follows Armstrong aboard, and outside Armstrong's window in Eagle. Measured on the
// frames that Present draws, with sleeves, gloves and boots in the way counted.
const hz=60,every=6
const room=.1            // m, from the lens to any wall, seat, panel or man
// One man's trunk and limbs, close to the lens. Measured on the first version of this
// move: two stretches that looked wrong, a boot over the picture at 3 s and a chest at
// 6 to 7 s, had 28 to 60 per cent of it. The portraits that looked right, shoulders and
// all, had at most 19. A quarter of the picture lies between.
const closeBy=.6,mostCloth=.25 // m, and share of the picture
const portrait=.2        // of the picture's height, chin to crown
const mostTurn=150,mostJolt=160 // degrees a second, and a second squared
const identity=M()
const draw=World.prototype.draw
let frame:Frame,world:World,state:State
World.prototype.draw=function(this:World,f,s,...rest){world=this;frame=f;state=s;return draw.call(this,f,s,...rest)}
type Look={t:number,shot:ReturnType<typeof play> extends Generator<infer S>?S:never,view:Sight}
function* watch(run:Run,cabin:(phase:string)=>boolean):Generator<Look>{
  let first:number|undefined
  for(const shot of play({...run,hz})){
    if(!cabin(shot.phase)){if(first!==undefined)return;continue}
    first??=shot.wall
    yield {t:shot.wall-first,shot,view:sight(frame.cam,shot.phase==='hatch'&&!frame.outside?padCabin.clone().invert():undefined)}
  }
}
const add=(sum:Record<string,number>,who:string)=>{sum[who]=(sum[who]??0)+every/hz}
const his=(p:Part)=>p.at.elements[12]<-.3&&/^(head|carrier|pressureHelmet|padTorso|iva|harness|cabinBoot|cloth|suit)/.test(p.name)

test('on the way to his couch the camera passes all three faces, in one move, clear of the cabin and the men',()=>{
  const sum:Record<string,number>={}
  let n=0,last:Sight|undefined,turn=0,sealed=false,behind=false
  assert(allSeated<=seatingTime)
  assert(boardingSeconds<=seatingTime+dwell({phase:'hatch'} as State),'over before the hatch closes')
  for(const {t,view} of watch({start:'arm',until:s=>s.phase==='ready'},p=>p==='hatch')){
    if(last){
      const now=last.orientation.angleTo(view.orientation)*hz*180/Math.PI,go=last.eye.distanceTo(view.eye)*hz
      assert(go<1,'speed '+go+' at '+t)
      assert(now<mostTurn,'turn '+now+' at '+t)
      assert(Math.abs(now-turn)*hz<mostJolt,'jolt '+Math.abs(now-turn)*hz+' at '+t)
      turn=now
    }
    last=view
    const inside=!!frame.outside,head=inside&&partsOf(frame).some(p=>/^headCommander/.test(p.name))
    // Neither the change of scene in the hatch nor the loss of his own head may show.
    if(inside&&!sealed){sealed=true;assert(t>=throughHatch-.1);assert(!partsOf(frame).some(p=>his(p)&&inPicture(p,frame.cam)),'he appears in the picture')}
    if(sealed&&!head&&!behind){
      behind=true
      assert(!partsOf(frame).some(p=>p.at.elements[12]<-.3&&/^(pressureHelmet|padTorso|collarCap)/.test(p.name)&&inPicture(p,frame.cam)),'his head goes while in the picture')
    }
    if(n++%every)continue
    const parts=partsOf(frame),{wall,body}=clearance(view.eye.clone().applyMatrix4(inside?identity:padCabin),parts,.3)
    assert(wall.distance>room,(100*wall.distance).toFixed(1)+' cm from '+wall.name+' at '+t.toFixed(2))
    assert(body.distance>room,(100*body.distance).toFixed(1)+' cm from '+body.name+' at '+t.toFixed(2))
    if(inside)for(const c of coverage(frame.cam,parts,closeBy))
      assert(c.near<mostCloth,c.who+' covers '+(100*c.near).toFixed(0)+'% of the picture with his '+c.part+' at '+t.toFixed(2))
    for(const q of faces(frame,frame.cam,parts))if(seen(q,portrait)){
      add(sum,q.who)
      assert(!q.far,q.who+' is drawn for a distance at '+t)
    }
  }
  assert(sealed&&behind)
  for(const who of ['Armstrong','Aldrin','Collins'])assert(sum[who]>=2.7,JSON.stringify(sum)) // s
})

/** Share of the picture that shows the floor of the access arm, between its handrails. */
function walkwayShare({eye,forward,right,up,fov,aspect}:Frame['cam']){
  const across=48,down=27,rail=.7,root=armPivot,half=Math.tan(fov*Math.PI/360) // rays; m
  let n=0
  for(let i=0;i<across;i++)for(let j=0;j<down;j++){
    const way=forward.clone().addScaledVector(right,(2*(i+.5)/across-1)*half*aspect).addScaledVector(up,(2*(j+.5)/down-1)*half)
    const at=(armLevel-eye.y)/way.y
    if(at>0&&Math.abs(eye.z+at*way.z)<rail&&eye.x+at*way.x<root)n++
  }
  return n/(across*down)
}
test('on the arm the camera goes from his eyes round to his face, and keeps it to the hatch, in one move',()=>{
  const most=3.2,face=.12,facing=5.5 // m/s with him and past him; share of the picture; s
  const clear=14.5 // m walked, to where the lamps still light his face
  let n=0,last:Sight|undefined,turn=0,shown=0,before=0,seconds=0,left=false,ends:Sight|undefined
  for(const {t,shot,view} of watch({start:'arm',until:s=>s.phase==='hatch'},p=>p==='arm'||p==='hatch')){
    const p=state.armPosition
    if(shot.phase==='hatch'){assert(ends);assert(ends.eye.distanceTo(view.eye)<.02&&ends.orientation.angleTo(view.orientation)<.03,'the boarding move jumps');break}
    const pose=sight(frame.cam,padCabin.clone().invert());ends=pose
    if(last&&t>1){
      const now=last.orientation.angleTo(pose.orientation)*hz*180/Math.PI,go=last.eye.distanceTo(pose.eye)*hz
      assert(go<most,'speed '+go.toFixed(2)+' at '+t.toFixed(2))
      assert(now<mostTurn,'turn '+now.toFixed(0)+' at '+t.toFixed(2))
      assert(Math.abs(now-turn)*hz<mostJolt*2,'jolt '+(Math.abs(now-turn)*hz).toFixed(0)+' at '+t.toFixed(2))
      turn=now
    }
    last=pose
    if(p<=leavesHim)continue
    const parts=partsOf(frame),me=parts.filter(q=>q.owner===0)
    if(p<facingHim&&n%every===0){
      const him=coverage(frame.cam,parts,closeBy).find(c=>c.who==='Armstrong')?.share??0
      const share=him+walkwayShare(frame.cam)
      assert(share>.05,`only sky and steelwork at ${t.toFixed(2)}: ${(100*share).toFixed(1)}% walkway and man`)
    }
    // He is drawn without a head while the camera is in it. Neither may show.
    if(p>pastHim&&!left){left=true;assert(!me.some(q=>inPicture(q,frame.cam)),'he is in the picture as his head comes back')}
    if(n++%every)continue
    if(p>pastHim){
      const {wall,body}=clearance(frame.cam.eye,parts,.3)
      assert(wall.distance>room,(100*wall.distance).toFixed(1)+' cm from '+wall.name+' at '+t.toFixed(2)+' p '+p.toFixed(2))
      assert(body.distance>room,(100*body.distance).toFixed(1)+' cm from '+body.name+' at '+t.toFixed(2)+' p '+p.toFixed(2))
    }
    if(p<facingHim)continue
    const q=faces(frame,frame.cam,parts).find(q=>q.who==='Armstrong')
    if(p>awayFrom&&p<awayFrom+.3)assert(!q?.framed,'his face is still in the picture where no lamp lights it, at '+p.toFixed(2))
    if(p>lookIn&&p<clear)assert(q&&seen(q,face)&&Math.abs(q.x)<.5,'the camera leaves his face while it is in the light, at '+p.toFixed(2))
    if(q&&seen(q,face))shown+=every/hz
    if(p>lookIn)continue
    seconds+=every/hz
    if(q&&seen(q,face))before+=every/hz
  }
  assert(left)
  assert(shown>facing&&before>.85*seconds,`his face is seen for ${shown.toFixed(1)} s, and for ${before.toFixed(1)} of the ${seconds.toFixed(1)} s before the camera looks round`)
})

test('outside his window the camera drifts by Armstrong at the controls, never stops, and nothing hides him',()=>{
  for(const start of ['approach','rise'] as const){
    let n=0,big=0,close=0,least=Infinity,reached=false,last:number|undefined
    for(const {t} of watch({start,seconds:16},()=>world?.windows.progress!=null)){
      const u=world.windows.progress!
      if(last!=null)least=Math.min(least,(u-last)*hz)
      last=u;reached=u>.99
      if(n++%every)continue
      const parts=partsOf(frame),him=faces(frame,frame.cam,parts).find(q=>q.who==='Armstrong')
      if(!him||!seen(him,portrait))continue
      big+=every/hz
      if(him.height>.25)close+=every/hz
      assert(clearance(frame.cam.eye,parts,.3).wall.distance>room,'too close at '+t)
      // Past here the camera turns from him into the cabin.
      if(u<.5)assert(Math.abs(him.x)<.3&&Math.abs(him.y)<.3,'off centre at '+t)
    }
    assert(reached,start+' does not arrive')
    assert(least>0,start+' stops')
    assert(big>=4,start+' shows him for '+big.toFixed(1)+' s')
    assert(close>=2,start+' close for '+close.toFixed(1)+' s')
  }
})

test('any input from a player who flies carries the move on, without a jump',()=>{
  const plain=[...watch({start:'arm',until:s=>s.phase==='ready'},p=>p==='hatch')].length/hz
  let calls=0,last:Sight|undefined,seat=0
  for(const {t,view} of watch({start:'arm',until:s=>s.phase==='ready'},p=>p==='hatch')){
    if(t>=4){world.boarding.carryOn();calls++}
    if(last){
      assert(last.eye.distanceTo(view.eye)<.06&&last.orientation.angleTo(view.orientation)<.17,'jump at '+t)
      if(!seat&&t>5&&last.eye.distanceTo(view.eye)<1e-3&&view.eye.x<-.6)seat=t
    }
    last=view
  }
  assert(calls&&plain>boardingSeconds)
  assert(seat&&seat<7.5,'in the seat at '+seat)
})

test('called away to the launch before he is in his couch, the camera leaves from where it is',()=>{
  let last:Sight|undefined,step=0,left=false
  for(const {t,view} of watch({start:'arm',seconds:36},p=>p==='hatch'||p==='ready')){
    // Confirm, as soon as it is offered.
    if(t>=seatingTime+.05&&!left){left=true;state.phase='ready';state.time=hatchClose}
    if(last&&t<seatingTime+1){
      const now=last.orientation.angleTo(view.orientation)
      if(t>1)assert(Math.abs(now-step)<.05,'the turn breaks at '+t)
      assert(last.eye.distanceTo(view.eye)<.06,'jump at '+t)
      step=now
    }
    last=view
  }
  assert(left)
})
