// Compare the rendered segment centres after arm IK with the planned
// support motion on level ground. HZ=30,60,120. Exclude six seconds
// of settling. Ground reaction is inferred from the rendered pose and
// contains arm and numerical residuals even when both boots are aloft.
import assert from 'node:assert/strict'
import {advanceStep,stance} from '../src/flight/steps.ts'
import {solvePose} from '../src/world/body.ts'
import {mass} from '../src/flight/locomotion.ts'
import {MOON_G} from '../src/flight/dynamics.ts'
import {M,V,X,Y,Z} from '../src/gpu/geometry.ts'
import {DEG} from '../src/flight/math.ts'

const mean=values=>values.reduce((a,b)=>a+b,0)/values.length
const rounded=x=>+x.toFixed(5)
const hz=Number(process.env.HZ||60)
const dt=1/hz
const metrics=values=>{
  const data=values.slice().sort((a,b)=>a-b)
  const q=p=>data[Math.floor(p*(data.length-1))]
  return [q(0),q(.05),mean(data),q(.95),q(1),q(1)-q(0)].map(rounded)
}

function height({pelvis,chest,limbs}){
  let total=0,massY=0
  function part(frame,m,y=0,z=0){
    total+=m
    massY+=m*V(0,y,z).applyMatrix4(frame).y
  }
  part(pelvis,mass.pelvis+3)
  part(chest,mass.torso+11,.375)
  part(chest,38.1,.431,-.281)
  for(const {arm,leg,sole,glove} of limbs){
    part(leg.upper,mass.femur+.75,-.19)
    part(leg.lower,mass.tibia+.65,-.183)
    part(sole,mass.calcn+mass.talus+mass.toes+.55,.071)
    part(arm.upper,mass.humerus+.51,-.139)
    part(arm.lower,mass.radius+mass.ulna+.65,-.12)
    part(glove,mass.hand+.24,-.065)
  }
  return massY/total
}

// Table 2 measured angles on the side view at the instant the two
// ankles line up. Project the segment axes into that same sagittal
// plane, then interpolate to the crossing between physics ticks.
function profile({chest,limbs:[right,left]}){
  const pitch=m=>Math.atan2(m.elements[6],m.elements[5])/DEG
  const thigh=pitch(right.leg.upper),shin=pitch(right.leg.lower)
  return {
    lean:pitch(chest),ankle:shin-pitch(right.sole),hip:pitch(chest)-thigh,
    knee:shin-thigh,width:left.ankle.x-right.ankle.x,pass:left.ankle.z-right.ankle.z
  }
}
function survey(speed){
  const g=stance({x:0,z:0,yaw:0}),samples=[],profiles=[]
  let prev,lastHeight=0,lastV=0
  for(let j=1;j<=hz*16;j++){
    const t=j*dt,z=t*speed
    advanceStep(g,{x:0,z,yaw:0},dt,t,0,()=>{})
    const treads=g.pads.map(({sole:p})=>M(p.x,p.clearance,p.z)
      .multiply(Y(p.yaw)).multiply(X(p.pitch)).multiply(Z(p.bank)))
    const pose={step:g.phase,move:speed,eva:true,stride:g,treads}
    const rig=solvePose(M(0,0,z),pose,t,prev,dt)
    const {chest,limbs}=rig,b=limbs[0]
    const com=height(rig),v=(com-lastHeight)*hz
    const reaction=(v-lastV)*hz+MOON_G
    if(t>6){
      const lower=b.leg.lower.clone().invert().multiply(b.sole).elements
      const upper=chest.clone().invert().multiply(b.leg.upper).elements
      const r={
        com,lean:Math.atan2(chest.elements[6],chest.elements[5])/DEG,
        glove:V(0,-.09,.066).applyMatrix4(b.glove).z-z,
        reaction,flight:+g.pads.every(p=>p.moving)
      }
      // Working-side angles in single support or quiet standing only.
      if(!speed||!g.pads[0].moving&&g.pads[1].moving){
        r.knee=b.leg.flex/DEG
        r.ankle=-Math.atan2(lower[6],lower[5])/DEG
        r.hip=-Math.atan2(upper[6],upper[5])/DEG
        r.width=treads[1].elements[12]-treads[0].elements[12]
      }
      if(!speed)profiles.push(profile(rig))
      else if(!g.pads[0].moving&&g.pads[1].moving){
        const a=profile(prev),b=profile(rig)
        if(a.pass<0&&b.pass>=0){
          const t=-a.pass/(b.pass-a.pass)
          profiles.push(Object.fromEntries(Object.keys(a).map(k=>[k,a[k]+(b[k]-a[k])*t])))
        }
      }
      samples.push(r)
    }
    lastHeight=com
    lastV=v
    prev=rig
  }
  const info={}
  for(const name of ['com','lean','glove','reaction','knee','ankle','hip','width']){
    info[name]=metrics(samples.filter(s=>name in s).map(s=>s[name]))
  }
  const air=samples.filter(s=>s.flight)
  const airborneError=air.length?rounded(mean(air.map(s=>Math.abs(s.reaction)))):null
  const negative=rounded(samples.filter(s=>s.reaction<0).length/samples.length)
  const midstance=profiles.length?Object.fromEntries(['lean','ankle','hip','knee','width']
    .map(name=>[name,rounded(mean(profiles.map(p=>p[name])))])):null
  console.log(JSON.stringify({hz,speed,frames:samples.length,air:air.length,negative,airborneError,
    midstance,profileCount:profiles.length,
    fields:['min','p05','mean','p95','max','span'],info}))
  if(speed===.42){
    // Bounds from the film analysis. The torso-relative hip estimate
    // and the ankle segment measure differ from 2D visual landmarks.
    for(const [name,value,spread] of [['knee',44.4,12.7],['hip',35.3,18.7],
      ['ankle',27.4,12.7],['lean',20.1,16.4]]){
      assert(Math.abs(midstance[name]-value)<spread,[name,midstance[name]])
    }
    assert(info.glove[5]<.15)
  }
  if(speed===.42||speed===.9144)assert.equal(negative,0)
  if(speed===1.52)assert(air.length>0&&airborneError<.08)
}
const speeds=process.argv.slice(2).map(Number)
for(const speed of speeds.length?speeds:[0,.42,.56,.9144,1.32,1.52])survey(speed)
