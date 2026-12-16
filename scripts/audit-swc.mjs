// Solar-wind collector retrieval. Use STEP=1 for every shipped glove
// vertex and HZ=30,60,120 to vary the time step at the contact solve.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Triangle} from 'three'
import {Collector,collectorSlot} from '../src/cloth/collector.ts'
import {Mission} from '../src/flight/mission.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {DEG} from '../src/flight/math.ts'
import {Frame,V} from '../src/gpu/geometry.ts'
import {assistant,lead,equipment} from '../src/world/moonwalk.ts'
import {pos,origin} from '../src/world/fieldKit.ts'
import {solvePose} from '../src/world/body.ts'
import {geometry,skin} from './contact-mesh.mjs'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const hz=Number(process.env.HZ||60),step=Number(process.env.STEP||5),dt=1/hz
assert([30,60,120].includes(hz)&&Number.isInteger(step)&&step>=1)
const m=Mission.field('basalt','easy'),s=m.s,a=s.astronaut,f=new Frame(new Map())
const foil=new Collector(),tri=new Triangle(),nearest=V(),q=V()
const metrics={}
// Bound the full shaft against the convex hull of every shipped
// helmet vertex. Project toward the nearest point on the centreline.
// A positive projected gap separates both solids. Negative would
// be inconclusive because we test just this one plane per frame.
const shell=geometry('helmet')
function helmetGap(m,a,b,r){
  a.applyMatrix4(m);b.applyMatrix4(m)
  const span=b.clone().sub(a),centre=V(0,.168,.018)
  const t=Math.max(0,Math.min(1,span.dot(centre.clone().sub(a))/span.lengthSq()))
  const axis=a.clone().addScaledVector(span,t).sub(centre).normalize()
  let cap=-Infinity
  for(const {p} of shell)cap=Math.max(cap,axis.dot(p))
  return Math.min(axis.dot(a),axis.dot(b))-cap-r
}
// Minimum L-infinity separation from the entire segment to the
// controller housing. Each signed face distance varies affinely in
// t, so their upper envelope can only attain its minimum at an end,
// a flat section or a crossing of two face lines. This margin minus
// the metal radius bounds the Euclidean separation from below.
function housing(a,b,r){
  const delta=b.clone().sub(a)
  const faces=[]
  for(const [axis,c,h] of [['x',-.0116,.1001],['y',.410665,.101335],['z',.249015,.045485]])
    for(const k of [-1,1])faces.push([k*(a[axis]-c)-h,k*delta[axis]])
  let gap=Infinity,near=0
  function check(t){
    if(t<0||t>1)return
    let d=-Infinity
    for(const [c,m] of faces)d=Math.max(d,c+m*t)
    if(d<gap){gap=d;near=t}
  }
  check(0);check(1)
  for(const [i,[u,m]] of faces.entries())for(let j=i+1;j<faces.length;j++){
    const [v,n]=faces[j]
    if(n!==m)check((u-v)/(n-m))
  }
  return {p:a.addScaledVector(delta,near),clearance:gap-r}
}
let prior,frames=0,vertices=0
const readings=[]
function track(name,value,p,min=false){
  const item=metrics[name]
  if(item&&(min?value>=item.value:value<=item.value))return
  metrics[name]={value,t:a.foilTime,p:p?.toArray().map(x=>Math.round(1e3*x)).join(',')}
}
// The bow changes the relation between length paid off the reel and
// height. Search the monotone free leg for each point's true row.
// Wound layers and the last 25 mm at the spindle are tested as a rod.
function foilGap(p){
  if(p.y>-.025||Math.abs(p.z)>.156||p.y<foil.p[192*153+1]-.006)return Infinity
  let lo=0,hi=192
  while(hi>lo+1){
    const mid=lo+hi>>1
    if(foil.p[mid*153+1]<p.y)hi=mid
    else lo=mid
  }
  const u=Math.floor((p.z+.15)/.006)
  let d=Infinity
  for(let j=Math.max(0,lo-1);j<=Math.min(lo+1,191);j++){
    if(Math.abs(p.x-foil.p[j*153])>.019)continue
    for(let i=Math.max(0,u-1);i<=Math.min(49,u+1);i++){
      if(collectorSlot(i,j))continue
      const k=j*153+i*3
      tri.a.fromArray(foil.p,k);tri.b.fromArray(foil.p,k+153);tri.c.fromArray(foil.p,k+3)
      d=Math.min(d,p.distanceToSquared(tri.closestPointToPoint(p,nearest)))
      tri.a.fromArray(foil.p,k+156)
      d=Math.min(d,p.distanceToSquared(tri.closestPointToPoint(p,nearest)))
    }
  }
  return Math.sqrt(d)
}
const poleGuard=(p,top)=>{
  if(p.y<0||p.y>top+.006||Math.abs(p.x)>.029||Math.abs(p.z)>.029)return Infinity
  let r=p.y<.364?.02:0
  for(const y of [.048,.119,.355])if(Math.abs(p.y-y)<.0055)r=.02094
  for(let j=0;j<4;j++){
    const up=.364+(j+1)*(top-.364)/4-p.y
    if(up<0||up>.3395)continue
    const cap=.02022+Math.sqrt(Math.max(0,.00069**2-(up-.00375)**2))
    r=Math.max(r,(1-.04*j)*(up<.0075?cap:.01928))
  }
  return Math.hypot(p.x,p.z)-r
}
const grip=V(0,-.093,.066)
for(let i=0;i<27*hz;i++){
  m.step(dt)
  const t=a.foilTime
  if(t>24.442)break
  if(t<5.151)continue
  const pilot=assistant(s)
  assert(pilot)
  const {frame,pose}=pilot
  f.clock=s.age;f.reset()
  const {wind}=equipment(s,f,lead(s),pilot)
  const rig=solvePose(frame,pose,s.age,prior,dt)
  if(t<6.12){prior=rig;continue}
  frames++
  const pole=wind.pole.clone().invert(),reel=wind.reel.clone().invert()
  const across=reel.clone().multiply(wind.pole),chest=rig.chest.clone().invert()
  const top=origin(wind.head).applyMatrix4(pole).y
  // Include the hard visor and shell. The tilted staff sweeps forward
  // above the supporting hand as the lower wire approaches the glove.
  const helmet=rig.helmet.clone().invert()
  // Bound the rigid remote control with its shipped vertices' AABB.
  for(const [name,part,r] of [['reel',wind.reel,.0144],['mast',wind.pole,.021]]){
    const relative=chest.clone().multiply(part)
    const headLocal=helmet.clone().multiply(part)
    const clearance=name==='reel'?
      helmetGap(headLocal,V(0,0,-.168),V(0,0,.168),r):
      helmetGap(headLocal,V(),V(0,top,0),r)
    track(name+' to helmet (mm)',1e3*clearance,undefined,true)
    const bodyGap=name==='reel'?
      housing(pos(relative,0,0,-.168),pos(relative,0,0,.168),r):
      housing(pos(relative,0,0,0),pos(relative,0,top,0),r)
    track(name+' to RCU (mm)',1e3*bodyGap.clearance,bodyGap.p,true)
  }
  foil.unroll(wind.sheet,wind.bow)
  for(const [j,arm] of rig.limbs.entries()){
    const tag=j?'L':'R'
    const prev=prior.limbs[j],d=arm.glove.clone().invert().multiply(prev.glove).elements
    const turn=Math.acos(Math.max(-1,Math.min(1,(d[0]+d[5]+d[10]-1)*.5)))/DEG
    track(tag+' step (deg)',turn)
    const goal=j?pose.left:pose.right,amount=j?pose.reachLeft:pose.reachRight
    if(goal&&amount>=.9999&&arm.curl>.995&&(!j||t<14.19||t>16.29))
      track(tag+' closed grip (mm)',1e3*q.copy(grip).applyMatrix4(arm.glove).distanceTo(goal))
    vertices+=Math.ceil(geometry('glove').length/step)
    let staff=Infinity,spool=Infinity,wire=Infinity,gap=Infinity
    skin(arm,pole,p=>{
      staff=Math.min(staff,poleGuard(p,top))
      p.applyMatrix4(across)
      if(Math.abs(p.z)<.16){
        spool=Math.min(spool,Math.hypot(p.x,p.y)-.013)
        if(wind.sheet>.02&&p.z>=-.15&&p.z<=-.022)wire=Math.min(wire,Math.hypot(p.x+.014,p.y+wind.sheet*1.30)-.00145)
        if(wind.sheet>.02)gap=Math.min(gap,foilGap(p))
      }
    },step)
    for(const [zone,val] of [['staff',staff],['spool',spool],['wire',wire],['sheet',gap]])
      if(val<.006)track(tag+' to '+zone+' (mm)',val*1e3,undefined,true)
  }
  if(t>=16.291&&t<16.372)readings.push(pose.left.distanceTo(pose.right)*1e3)
  prior=rig
}
assert(readings.length)
console.log({hz,step,frames,vertices,shared:readings.length,separation:readings[0].toFixed(3)+' mm'})
for(const [name,{value,t,p}] of Object.entries(metrics))console.log(name,value.toFixed(3),'at',t.toFixed(3),p||'')
// Guard the metal housing separately from the compressible pads. The
// sheet estimate samples glove vertices against nearby fabric triangles.
for(const [name,{value}] of Object.entries(metrics)){
  if(name.includes('helmet')||name.includes('RCU'))assert(value>0,name)
  if(name.includes('closed grip'))assert(value<.1,name)
  if(name.includes('sheet'))assert(value>.5,name)
  if(/ to (staff|spool|wire) /.test(name))assert(value>=-2,name)
}
for(const name of ['mast to helmet','reel to helmet','mast to RCU','reel to RCU','R closed grip','L closed grip']){
  assert(metrics[name+' (mm)'],'missing '+name)
}
