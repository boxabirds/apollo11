// Sample the same world-space soles and hinge chains used by the renderer.
// Run with node --import tsx scripts/audit-gait.mjs
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {neutral} from '../src/flight/state.ts'
import {setTerrain,ground} from '../src/flight/terrain.ts'
import {clamp} from '../src/flight/math.ts'
import {stance} from '../src/flight/steps.ts'
import {lead} from '../src/world/moonwalk.ts'
import {solvePose} from '../src/world/body.ts'
import {V} from '../src/gpu/geometry.ts'
setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const m=Mission.field('science','hard'),initial=structuredClone(m.s)
const tests={
  stationary:t=>({}),
  left:t=>({x:-1}),
  right:t=>({x:1}),
  back:t=>({z:1}),
  forward:t=>({z:-1}),
  diagonal:t=>({x:1,z:-1}),
  lope:t=>({z:-1,run:true}),
  turn:t=>({z:-1,run:true,yaw:Math.PI+2.32*t}),
  reverse:t=>({x:Math.floor(t/.363)%2===0?1:-1}),
  weave:t=>({x:Math.cos(2*t),z:Math.sin(2*t),run:true,yaw:Math.PI+1.67*Math.sin(2*t)}),
  hop:t=>({z:t<2.2?-1:1,x:t>=2.2&&t<4.1?1:0,run:true,jump:t>1.95&&t<2.03||t>5.3&&t<5.39}),
}
const soleMarks=[]
for(let row=-5;row<=5;row++){
  const z=row*.0292,width=Math.sqrt(.0718**2-Math.max(0,Math.abs(z)-.0889)**2)
  for(const x of [-width,0,width])soleMarks.push(V(x,0,.05+z))
}
const ends=[V(0,0,.05-.0889),V(0,0,.05+.0889)]
// Distance between the actual 177.8 mm centre segments of the two
// capsule-shaped soles. Ankle positions alone miss toe collisions.
function separation([left,right]){
  const [a,b]=ends.map(p=>p.clone().applyMatrix4(left.sole))
  const [c,d]=ends.map(p=>p.clone().applyMatrix4(right.sole))
  const u=b.sub(a),v=d.sub(c),w=a.sub(c)
  const A=u.dot(u),B=u.dot(v),C=v.dot(v),D=u.dot(w),E=v.dot(w)
  const den=A*C-B*B
  let i=den<1e-12?0:clamp((B*E-C*D)/den)
  const j=clamp((B*i+E)/C)
  i=clamp((B*j-D)/A)
  return w.addScaledVector(u,i).addScaledVector(v,-j).length()
}
const position=matrix=>V().setFromMatrixPosition(matrix)
const fixed=n=>+n.toFixed(5)
function describe(values){
  values.sort((a,b)=>a-b)
  return {p99:fixed(values[Math.floor(.99*values.length)]),peak:fixed(values.at(-1))}
}
function measure(key,hz){
  const s=m.s=structuredClone(initial),a=s.astronaut
  Object.assign(a,{x:14,z:13,dx:0,dz:0,heading:0,partnerX:11.78,partnerZ:11.75,partnerAngle:0,partnerSpeed:0,
    feet:stance({x:14,z:13,yaw:0}),partnerFeet:stance({x:11.78,z:11.75,yaw:0}),step:0,partnerStep:0})
  const dt=1/hz
  let previous,last,lastStep,slip=0,drift=0,peakSpeed=0,contact=0,reach=0,stepAt=0
  let nearest=1,nearAt=0,terrainLow=0,terrainHigh=0,terrainN=0,squared=0
  const second={pelvis:[],ankle:[],knee:[],chest:[]}
  const marks=[null,null]
  let filtered=0
  for(let n=0;n<hz*10;n++){
    const t=n/hz
    m.step(dt,{...neutral(),yaw:Math.PI,...(t<7.5?tests[key](t):{})})
    const {frame,pose}=lead(s)
    filtered+=(pose.move-filtered)*(1-Math.exp(-19*dt))
    const rig=solvePose(frame,{...pose,move:filtered},s.age,previous,dt)
    const sep=separation(rig.limbs)
    if(sep<nearest){nearest=sep;nearAt=t}
    const sample={pelvis:position(rig.pelvis),chest:position(rig.chest)}
    for(const [index,limb] of rig.limbs.entries()){
      const {leg,ankle,sole}=limb,pad=a.feet?.pads[index]
      sample['ankle'+index]=ankle
      sample['knee'+index]=position(leg.lower)
      reach=Math.max(reach,leg.end.distanceTo(ankle))
      if(previous){
        const speed=ankle.distanceTo(previous.limbs[index].ankle)/dt
        if(speed>peakSpeed){peakSpeed=speed;stepAt=t}
      }
      const was=marks[index]
      if(!pad||pad.moving){marks[index]=null;continue}
      if(!was){
        marks[index]=sole
        for(const p of soleMarks){
          const b=p.clone().applyMatrix4(sole)
          const gap=b.y-ground(b.x,b.z)
          terrainLow=Math.min(terrainLow,gap)
          terrainHigh=Math.max(terrainHigh,gap)
          squared+=gap**2;terrainN++
        }
      }else{
        ++contact
        for(const p of [soleMarks[0],soleMarks[15],soleMarks[32]]){
          const at=p.clone().applyMatrix4(sole)
          slip=Math.max(slip,at.distanceTo(p.clone().applyMatrix4(previous.limbs[index].sole)))
          drift=Math.max(drift,at.distanceTo(p.clone().applyMatrix4(was)))
        }
      }
    }
    const step={}
    if(last)for(const [joint,p] of Object.entries(sample)){
      const delta=step[joint]=p.clone().sub(last[joint])
      if(lastStep?.[joint])second[joint.replace(/[01]$/,'')].push(1000*delta.distanceTo(lastStep[joint]))
    }
    last=sample;lastStep=step;previous=rig
  }
  return {hz,key,contact,slipMM:fixed(1000*slip),driftMM:fixed(1000*drift),ankleErrorMM:fixed(1000*reach),
    nearestMM:fixed(1000*nearest),nearAt:fixed(nearAt),peakSpeed:fixed(peakSpeed),stepAt:fixed(stepAt),
    terrainMM:{count:terrainN,low:fixed(1000*terrainLow),high:fixed(1000*terrainHigh),rms:fixed(Math.sqrt(squared/terrainN)*1000)},
    secondDifferenceMM:Object.fromEntries(Object.entries(second).map(([joint,values])=>[joint,describe(values)]))}
}
function run(key,hz){
  const row=measure(key,hz)
  console.log(JSON.stringify(row))
  assert(row.contact>0&&row.slipMM===0&&row.driftMM===0)
  assert(row.ankleErrorMM<.01)
  assert(row.nearestMM>152.4)
  assert(row.peakSpeed<7.5)
  if(hz===60){
    assert(row.secondDifferenceMM.ankle.peak<80)
    assert(row.secondDifferenceMM.knee.peak<70)
  }
}
for(const hz of [30,60,120])for(const key of Object.keys(tests))run(key,hz)
// A separate seeded stress set reverses direction every 253 ms.
// Half of the trials can also request jumps at those changes.
for(let j=0;j<40;j++){
  let seed=j*3061+313
  const uniform=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  const plan=Array.from({length:32},()=>({x:Math.sign(uniform()-.5),z:Math.sign(uniform()-.8),
    run:uniform()>.14,yaw:Math.PI*2*uniform(),jump:j%2===1&&uniform()>.74}))
  const key='stress'+j
  tests[key]=t=>plan[Math.floor(t/.253)]
  run(key,60)
}
