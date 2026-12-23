import test from 'node:test'
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {DEG,clamp} from '../src/flight/math.ts'
import {armPhase,walkArm,liftAt,landAt} from '../src/flight/gantry.ts'
import {hatchDistance} from '../src/flight/state.ts'
import {limits} from '../src/flight/locomotion.ts'
import {gantryWalk,walker} from '../src/world/gantryWalk.ts'
import {armLevel} from '../src/world/access.ts'
import {glass} from '../src/world/neckRing.ts'
import {solvePose} from '../src/world/body.ts'
import {M,V} from '../src/gpu/geometry.ts'

function mesh(id:string){
  const buf=gunzipSync(readFileSync('public/assets/models/'+id+'.mesh'))
  return Array.from({length:buf.readUInt32LE(4)},(_,i)=>V(buf.readFloatLE(16+i*24),buf.readFloatLE(20+i*24),buf.readFloatLE(24+i*24)))
}

// Independent upper envelope in the centre lane of models/ingress.mjs
// and models/whiteRoom.mjs. Include the steel trim and tread nosings.
function floor(x:number){
  if(x>5.668)return .001
  if(x>5.287)return .074+.012/Math.cos(16.3*DEG)+(5.43-x)*Math.tan(16.3*DEG)
  if(x>2.9805)return Math.abs(x-5.168)<.0565 ? .163 : Math.abs(x-4.853)<.0205 ? .161 : .1575
  const j=clamp(Math.ceil((x-2.2425)/.246),0,3),c=2.079+.246*j
  return 1.2275-.256*j-(x>c+.1125 ? .001 : 0)
}

test('both directions and old stopped games finish weight transfer on a two-boot support',()=>{
  for(const hz of [30,60,120])for(const sign of [-1,0,1]){
    const dt=1/hz
    for(let j=0;j<=251;j++){
      // Missing field exercises old checkpoints prior to the new controller.
      const s={armPosition:hatchDistance*j/251,armSpeed:j%2 ? .19*sign : 0}
      if(sign)for(let k=0;k<hz/3;k++)walkArm(s,sign,dt)
      for(let k=0;k<2*hz;k++)walkArm(s,0,dt)
      assert.equal(s.armSpeed,0)
      const {u}=armPhase(s.armPosition)
      assert.ok(u<=liftAt+1e-9||u>=landAt-1e-9)
      const p=s.armPosition
      for(let k=0;k<8;k++)walkArm(s,0,dt)
      assert.equal(s.armPosition,p)
    }
  }
})

test('three walkers negotiate the ramp and the 256 mm stairs with grounded soles, within leg limits',()=>{
  const feet=mesh('cabinBoot')
  const s={armPosition:0,armSpeed:0,armSettle:-1}
  const touched=new Set<number>()
  let slow=0,last=0,min=1,worstGap=0,maxDorsi=0
  for(let j=0;j<2600;j++){
    const p=s.armPosition
    for(let id=0;id<3;id++){
      const {base,pose}=gantryWalk(p,s.armSpeed,id)
      const b=solvePose(base,pose,j/120)
      let gap=2
      for(const {sole,ankle,leg} of b.limbs){
        assert(leg.end.distanceTo(ankle)<1e-5)
        assert(leg.flex<=limits.knee_angle[1])
        const foot=leg.lower.clone().invert().multiply(sole).elements
        const pitch=Math.atan2(foot[6],foot[5])
        maxDorsi=Math.max(maxDorsi,-pitch)
        assert(pitch<=limits.ankle_angle[1])
        const m=sole.elements
        for(const v of feet){
          const x=m[12]+m[0]*v.x+m[4]*v.y+m[8]*v.z
          const y=m[13]+m[1]*v.x+m[5]*v.y+m[9]*v.z
          gap=Math.min(gap,y-armLevel-floor(x))
        }
        if(id===0&&p>=14.42&&m[13]-armLevel>.455){
          const j=Math.round((m[13]-armLevel-.4595)/.256)
          if(Math.abs(m[13]-armLevel-.4595-.256*j)<1e-5)touched.add(2*j+Number(sole.elements[14]>0))
        }
      }
      min=Math.min(min,gap)
      worstGap=Math.max(worstGap,gap)
    }
    if(p>14.424)slow+=1/120
    last=j/120
    if(p===hatchDistance)break
    walkArm(s,1,1/120)
  }
  assert.equal(s.armPosition,hatchDistance)
  assert.equal(touched.size,8)
  assert(slow>6&&last<21)
  assert(min>=-.0001,'lowest boot '+min)
  assert(worstGap<.0031,'sole separation '+worstGap)
  assert(maxDorsi<=-limits.ankle_angle[0],'peak dorsiflexion '+maxDorsi/DEG)
})

test('only the commander and the command module pilot cross, with a suit technician, and nobody else reaches the hatch',()=>{
  // Flight Journal T−2:40 and KSC-69PC-399: Armstrong, then Collins, then the
  // technician at his side. Aldrin stayed by the lift until he was called.
  assert.deepEqual(Object.keys(walker),['commander','pilot','technician'])
  let last=[Infinity,Infinity,Infinity]
  for(let p=0;p<=hatchDistance;p+=.05){
    const [a,b,c]=[0,1,2].map(id=>gantryWalk(p,1,id))
    if(p<11)assert(b.x-a.x>3&&b.x-a.x<4.5,'gap '+(b.x-a.x))
    assert(b.x-a.x>1.8&&c.x>b.x+.2,'order at '+p)
    assert(Math.abs(b.base.elements[14]-c.base.elements[14])>.4||c.x-b.x>.9,'abreast at '+p)
    const now=[a,b,c].map(w=>w.x)
    now.forEach((x,i)=>assert(x<=last[i]+1e-9))
    last=now
  }
  // The pilot waits inside the door, and the technician outside it.
  assert(last[1]>4&&last[1]<5&&last[2]>6)
})

test('the helmet clears the CSM placard as the crew member bows, and each head with its cap stays inside the bubble',()=>{
  const shell=mesh('bubble').concat(mesh('pressureHelmet'))
  const cap=['carrier','headCommander','headLander','headPilot'].flatMap(mesh).filter(v=>v.y>.069)
  let min=1,max=0
  const point=V()
  for(let j=0;j<=128;j++){
    const {base,pose}=gantryWalk(14.24+j*.0125,.206)
    const b=solvePose(base,pose,17+j*.06)
    const ring=b.chest.clone().multiply(M(0,.624,0))
    for(const v of shell){
      const p=point.copy(v).applyMatrix4(ring)
      min=Math.min(min,Math.hypot(Math.max(0,Math.abs(p.x-2.351)-.004),
        Math.max(0,Math.abs(p.y-armLevel-2.695)-.125),Math.max(0,Math.abs(p.z)-.263)))
    }
    const m=ring.invert().multiply(b.helmet)
    for(const v of cap){
      const p=point.copy(v).applyMatrix4(m)
      max=Math.max(max,[p.x,p.y,p.z].reduce((sum,x,i)=>sum+((x-glass.middle[i])/glass.half[i])**2,0))
    }
  }
  assert(min>.02,'placard clearance '+min)
  assert(max<1,'head envelope '+Math.sqrt(max))
})
