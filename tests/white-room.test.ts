import test from 'node:test'
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {rooms,gridSize} from '../src/gpu/rooms.ts'
import {headNames} from '../src/world/headMeshes.ts'
import {M,V} from '../src/gpu/geometry.ts'
import {hatchDistance} from '../src/flight/state.ts'
import {seatingTime} from '../src/flight/mission.ts'
import {hatchClose} from '../src/flight/missionTime.ts'
import {solvePose,type Pose} from '../src/world/body.ts'
import {armLevel} from '../src/world/access.ts'
import {padCabin} from '../src/world/boardingMove.ts'
import {gantryWalk,walker} from '../src/world/gantryWalk.ts'
import {carryPose,gripPoint,heldAt,suitHosePaths,unitFrame,unitTurn} from '../src/world/oxygenUnit.ts'
import {WhiteRoomCrew,backupPose,fists,handover,released,taken,helperPose,leaderPose,passing,passingPoint,waitingPose} from '../src/world/whiteRoomCrew.ts'
import {aboard,allSeated,backupLeaves,climbIn,helping,seated} from '../src/world/ingressOrder.ts'
import {armSkin,trunkGap} from '../src/world/armature.ts'
import {patches,SuitPatches} from '../src/world/suitPatches.ts'
import {PressureCover} from '../src/cloth/cover.ts'
import {hoseLength,unitCase} from '../src/data/oxygenUnit.ts'

const speed=.9,hand=(rig:ReturnType<typeof solvePose>,k:number)=>rig.limbs.find(v=>v.k===k)!
function mesh(id:string){
  const buf=gunzipSync(readFileSync('public/assets/models/'+id+'.mesh'))
  return Array.from({length:buf.readUInt32LE(4)},(_,i)=>V(buf.readFloatLE(16+i*24),buf.readFloatLE(20+i*24),buf.readFloatLE(24+i*24)))
}
const scene=(p:number,t=p)=>{
  const {base,pose}=gantryWalk(p,speed),rig=solvePose(base,WhiteRoomCrew.commander(p,base,pose),t)
  const helper=helperPose(p,V(0,.17,.05).applyMatrix4(rig.helmet),passingPoint(p))
  return {base,pose,rig,helper,other:solvePose(helper.base,helper.pose,t)}
}

test('each man carries his unit in a closed glove beside his thigh, with the arm hanging',()=>{
  for(let p=0;p<11;p+=.07)for(const id of [walker.commander,walker.pilot,walker.technician]){
    const k=id===walker.commander?1:-1,{base,pose}=gantryWalk(p,speed,id),rig=solvePose(base,carryPose(base,pose,k),p)
    const {glove,arm,wrist,shoulder,holding}=hand(rig,k),at=heldAt(rig,k),body=at.clone().applyMatrix4(base.clone().invert())
    assert(holding,'open hand at '+p)
    // The bar lies in the palm, and the case hangs straight down from it.
    assert(at.distanceTo(gripPoint(glove))<1e-9)
    const unit=unitFrame(at,unitTurn('',base))
    assert(V().setFromMatrixPosition(unit).distanceTo(at)<1e-9)
    assert(V(0,1,0).transformDirection(unit).y>.99)
    // Natural: at the side, below the hip joint, never out in front.
    assert(k*body.x>.26&&k*body.x<.48,'side '+body.x+' at '+p)
    assert(Math.abs(body.z)<.17,'ahead '+body.z+' at '+p)
    assert(shoulder.y-at.y>.5&&-arm.flex<.6,'arm '+(shoulder.y-at.y)+' '+arm.flex)
    assert(V().setFromMatrixPosition(wrist).y<shoulder.y-.38)
    const foot=at.y-unitCase.drop-unitCase.height/2-armLevel
    assert(foot>.12,'case foot '+foot)
  }
})

test('the unit passes to the technician without leaving a glove, and he keeps it',()=>{
  let last:ReturnType<typeof V>|undefined
  for(let p=handover[0]-.5;p<=hatchDistance;p+=.01){
    const {rig,other}=scene(p),u=passing(p),place=fists(u),axis=V(-1)
    // Each fist is at its own place on the bar, and both agree on where the bar is.
    const a=heldAt(rig,1).addScaledVector(axis,-place.commander),b=heldAt(other,1).addScaledVector(axis,-place.helper)
    const both=u>=taken&&u<=released
    if(both){
      assert(a.distanceTo(b)<.015,'the fists put the bar '+a.distanceTo(b)+' apart at '+p)
      assert(heldAt(rig,1).distanceTo(heldAt(other,1))>.09,'one hand inside the other at '+p)
    }
    const at=WhiteRoomCrew.bar(p,axis,rig,other)
    if(last)assert(at.distanceTo(last)<.09,'jump at '+p+' '+at.distanceTo(last))
    last=at
    if(u>=1)assert(hand(other,1).holding&&at.y-armLevel>.75)
  }
  // His hands are free again before he reaches for the hatch.
  assert(!hand(scene(15).rig,1).holding)
})

// The owner, 24 December: Armstrong's arm went through his chest as he handed the unit over (25 cm).
// How far a sleeve may sink into a suited trunk, m, from the middle of the upper arm to the
// fingers. A hanging arm presses in by 9, 5 and 4 cm. At the hatch he bends double over his arms.
const pressed=[.115,.07,.045,.02,0,0,0]
const quick=3 // m/s, an elbow past the chest: the technician's arm comes up at 2.6
test('no arm of the men on the access arm goes into a trunk, his own or another man’s, or snaps',()=>{
  const origin=(m:ReturnType<typeof M>)=>V().setFromMatrixPosition(m),before=new Map<string,ReturnType<typeof V>>(),step=.015
  for(let p=0;p<=hatchDistance;p+=step){
    const {rig,other}=scene(p),face=V(0,.17,.05).applyMatrix4(rig.helmet),leader=leaderPose(p,face,p)
    const follows=(id:number)=>{const {base,pose}=gantryWalk(p,speed,id);return solvePose(base,carryPose(base,pose,-1),p)}
    const men={Armstrong:rig,technician:other,leader:solvePose(leader.base,leader.pose,p),Collins:follows(walker.pilot),'suit technician':follows(walker.technician)}
    for(const [name,man] of Object.entries(men))for(const l of man.limbs){
      const elbow=origin(l.arm.lower),wrist=origin(l.wrist)
      for(const [whose,body] of Object.entries(men)){
        const inside=body.chest.clone().invert(),own=(q:ReturnType<typeof V>)=>q.clone().applyMatrix4(inside)
        armSkin(own(l.shoulder),own(elbow),own(wrist),inside.clone().multiply(l.glove)).forEach(({p:q,r},i)=>{
          const depth=r-trunkGap(q)
          assert(depth<(whose===name?pressed[i]:.01),`${name}, arm ${l.k}, part ${i}: ${(100*depth).toFixed(1)} cm into ${whose} at ${p.toFixed(2)}`)
        })
      }
      const key=name+l.k,now=elbow.applyMatrix4(man.chest.clone().invert()),last=before.get(key)
      if(last)assert(now.distanceTo(last)/(step/speed)<quick,`${key}: elbow at ${(now.distanceTo(last)/(step/speed)).toFixed(1)} m/s at ${p.toFixed(2)}`)
      before.set(key,now)
    }
  }
})

test('the hoses join the suit to the unit without cutting a leg or stretching',()=>{
  for(let p=0;p<=hatchDistance;p+=.11){
    const {base,rig,other}=scene(p),at=WhiteRoomCrew.bar(p,V(-1),rig,other)
    const unit=unitFrame(at,unitTurn('',base))
    for(const path of suitHosePaths(rig,unit,armLevel)){
      const length=path.reduce((s,q,i)=>i?s+q.distanceTo(path[i-1]):0,0)
      assert(length<hoseLength*1.22,'hose '+length+' at '+p)
      for(const q of path)assert(q.y>armLevel)
      for(let i=3;i<path.length-1;i++)for(const {hip,ankle,leg} of rig.limbs){
        const knee=V(0,-hip.distanceTo(V().setFromMatrixPosition(leg.lower)),0).applyMatrix4(leg.upper)
        for(const [c,d] of [[hip,knee],[knee,ankle]]){
          const v=d.clone().sub(c),t=Math.min(1,Math.max(0,path[i].clone().sub(c).dot(v)/v.lengthSq()))
          assert(path[i].distanceTo(c.clone().addScaledVector(v,t))>.1,'hose in a leg at '+p)
        }
      }
    }
  }
})

test('the closeout crew stand clear of the steps and of the men boarding, and follow them with their eyes',()=>{
  const shoe=mesh('padShoe')
  for(let p=0;p<=hatchDistance;p+=.1){
    const {rig,helper}=scene(p),face=V(0,.17,.05).applyMatrix4(rig.helmet),leader=leaderPose(p,face,p)
    for(const {base,pose} of [leader,helper]){
      const b=solvePose(base,pose,p)
      for(const {sole,ankle,leg} of b.limbs){
        assert(leg.end.distanceTo(ankle)<1e-5)
        for(const v of shoe){
          const q=v.clone().applyMatrix4(sole)
          assert(q.y>armLevel+.13&&q.z< -.5&&q.z> -1.26,'shoe '+q.z)
        }
      }
      const chest=V().setFromMatrixPosition(b.chest),man=V().setFromMatrixPosition(rig.chest)
      assert(Math.hypot(chest.x-man.x,chest.z-man.z)>.62,'bodies at '+p)
    }
    const look=V(0,0,1).transformDirection(solvePose(leader.base,leader.pose,p).helmet),eye=V(leader.base.elements[12],armLevel+1.8,leader.base.elements[14])
    const want=face.clone().sub(eye).setY(0).normalize()
    assert(look.setY(0).normalize().dot(want)>.6,'gaze at '+p)
  }
})

// The baked light of the room on a point that faces n, from the nearest place of the
// grid, as light.wgsl works it out.
const grid=(()=>{const b=gunzipSync(readFileSync('public/assets/light/whiteRoom.grid'));return new Uint32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength) as ArrayBuffer).subarray(6)})()
const roomFrom={x:18.4,y:97.726} // the place of the room's own frame in the scene (seen in Frame.rooms)
function lightOn(p:ReturnType<typeof V>,n:ReturnType<typeof V>){
  const room=rooms.find(r=>r.id==='whiteRoom')!,size=gridSize(room),q=[p.x-roomFrom.x,p.y-roomFrom.y,p.z]
  const [x,y,z]=q.map((v,i)=>Math.round((v-room.min[i])/room.cell)),at=3*(x+size[0]*(y+size[1]*z)),a=grid[at],b=grid[at+1]
  const dx=(b&255)/127.5-1,dy=(b>>8&255)/127.5-1,dz=1-Math.abs(dx)-Math.abs(dy),t=Math.max(-dz,0)
  const from=V(dx-t*Math.sign(dx),dy-t*Math.sign(dy),dz).normalize()
  return 2**((a&65535)/65535*16-12)*Math.max(.06,1+2*(b>>16&255)/255*from.dot(n))
}
test('the lamps light the faces of both men by the hatch while they look out along the arm',()=>{
  // The helper stood past the ends of the lamps: his cheek had a quarter of the leader's light.
  const least=.37 // of the leader's light: between the .26 of then and the .41 of now, each at its darkest
  const cheek=({base,pose}:{base:ReturnType<typeof M>,pose:Pose},p:number)=>{
    const {helmet}=solvePose(base,pose,p)
    return lightOn(V(.035,.14,.08).applyMatrix4(helmet),V(.35,0,.94).transformDirection(helmet))
  }
  for(let p=0;p<=13;p+=.5){
    const {rig,helper}=scene(p),face=V(0,.17,.05).applyMatrix4(rig.helmet)
    const his=cheek(helper,p),leaders=cheek(leaderPose(p,face,p),p)
    assert(his>least*leaders,'helper '+his.toFixed(2)+' leader '+leaders.toFixed(2)+' at '+p)
  }
})
test('the shade of a brow is worked out only for the men whose skin is not from their own photographs',()=>{
  const own=[...readFileSync('src/gpu/heads.wgsl','utf8').matchAll(/^  Head\(.*,([01])\)\),$/gm)].map(m=>+m[1])
  assert.deepEqual(headNames.filter((_,i)=>own[i]),['commander','pilot','lander'])
  assert.match(readFileSync('src/gpu/skin.wgsl','utf8'),/if\(heads\[place\]\.arch\.w>\.5\|\|share<\.001\)\{return 1\.;\}/)
})

test('Aldrin sits by the lift with both boots down, and Haise is inside below the couches',()=>{
  const {base,pose}=waitingPose(V(10,armLevel+1.6,0)),b=solvePose(base,pose,1)
  assert(base.elements[12]>18.6&&base.elements[12]<22.11)
  for(const {sole,leg,ankle} of b.limbs){
    assert(Math.abs(sole.elements[13]-armLevel)<1e-6)
    assert(leg.end.distanceTo(ankle)<.005,'knee stop')
    assert(leg.flex>1.1&&leg.flex<1.9)
  }
  const inside=backupPose(padCabin,V(1.2,armLevel+1.4,0)),h=solvePose(inside.base,inside.pose,1)
  for(const {leg,ankle} of h.limbs)assert(leg.end.distanceTo(ankle)<.005,'crouch')
  const head=V(0,.17,0).applyMatrix4(h.helmet).applyMatrix4(padCabin.clone().invert())
  assert(head.z< -.6&&head.y>.95&&head.y<1.15,'head '+head.toArray())
})

test('Collins boards second and Aldrin last, and both lie in their couches before the crew report',()=>{
  assert(aboard[0]<aboard[2]&&aboard[2]<aboard[1]&&aboard[1]<backupLeaves&&backupLeaves<hatchClose)
  assert(seatingTime>=allSeated)
  const at=-9284
  assert.equal(seated(0,'hatch',at,0),1)
  for(const role of [1,2] as const){
    assert.equal(seated(role,'hatch',at,0),0)
    assert.equal(seated(role,'hatch',at,allSeated),1)
    assert.equal(seated(role,'hatch',hatchClose-1,0),1)
    assert.equal(seated(role,'ready',at,0),1)
  }
  for(let w=0;w<allSeated;w+=.1)assert(seated(2,'hatch',at,w)>=seated(1,'hatch',at,w))
  assert(helping('arm',at)&&helping('hatch',at)&&!helping('hatch',backupLeaves)&&!helping('ready',at))
  // Over the sill along the centreline, then across, without a jump.
  for(const x of [0,.61]){
    let last=climbIn(M(x,0,0),x,0)
    assert(Math.abs(last.elements[12])<1e-9&&last.elements[14]>1.4)
    for(let u=0;u<=1;u+=.01){
      const m=climbIn(M(x,0,0),x,u)
      assert(V().setFromMatrixPosition(m).distanceTo(V().setFromMatrixPosition(last))<.06)
      last=m
    }
    assert(V().setFromMatrixPosition(climbIn(M(x,0,0),x,1)).distanceTo(V(x,0,0))<1e-9)
  }
})

test('the NASA emblem is on the wearer’s right, the crew patch on his left, and both lie on the cloth',()=>{
  assert(patches.nasa[0]<0&&patches.crew[0]>0&&patches.name[0]===0)
  const pose:Pose={step:0,move:0,eva:false,deck:true},rig=solvePose(M(),pose,0),cover=new PressureCover(),sewn=new SuitPatches()
  for(let i=0;i<60;i++)cover.update(rig,false,1/60,9.8)
  for(const m of sewn.frames(cover)){
    assert(V(1).transformDirection(m).z>.8)
    let near=9
    for(let i=0;i<cover.p.length;i+=3)if(cover.p[i+2]>0)near=Math.min(near,Math.hypot(cover.p[i]-m.elements[12],cover.p[i+1]-m.elements[13],cover.p[i+2]-m.elements[14]))
    assert(near<.03,'off the cloth by '+near)
  }
})
