// The Sun compass, the Earth and the view at the moment the player lines up
// the laser reflector (111:03:57). Both packages were deployed against the
// Sun compass: the gnomon's shadow on the index mark (EASEP Crew Handbook
// §3.2.4 and table 4.2-2) with the array facing the Earth.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Ray,type Matrix4,type Vector3} from 'three'
import {Mission} from '../src/flight/mission.ts'
import {aligning} from '../src/flight/fieldwork.ts'
import {DEG} from '../src/flight/math.ts'
import {neutral,type State} from '../src/flight/state.ts'
import {deployGuide as guide,leveled,levelAt,setLaser,tolerance} from '../src/flight/science.ts'
import {SITE,fromCompass,setTerrain} from '../src/flight/terrain.ts'
import {V,Frame} from '../src/gpu/geometry.ts'
import {lunarView} from '../src/world/celestial.ts'
import {fieldCamera,SurveyLens} from '../src/world/fieldCamera.ts'
import {World} from '../src/world/world.ts'
import {origin,pos} from '../src/world/fieldKit.ts'
import {lead,assistant,equipment,seismicStation} from '../src/world/moonwalk.ts'
import {solvePose} from '../src/world/body.ts'
import {SightMesh} from './sight-line.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)

// Pallet coordinates read from the meshes (models/instruments.mjs). The
// reflector's pin stands at the root of its red line, which runs along +z.
// The seismometer's compass is turned a quarter: its line runs along −x.
const reflectorPin=V(-.305,.184,-.104),reflectorLine=V(0,0,1)
const seismicPin=V(.037,.491,-.048),seismicLine=V(-1,0,0)
const bubble=V(-.305,.197,.073)
const pinHeight=.021
// After the seismometer's tipping stroke (instruments.ts, 18.68 to 20.77 s).
const seismicSet=22
// Seconds of work the pause after a confirmation stretches (science.ts).
const settleWork=1.3

// Hard leaves every walk to the player. Walk there as in Medium.
function hold(level:State['level']){
  const m=Mission.field('science',level==='hard'?'medium':level),s=m.s,a=s.astronaut
  for(let i=0;i<40000&&!aligning(s);i++){
    if(s.hold||i%30===0&&a.ladder>=1&&!a.move&&!a.work)m.act()
    m.step(1/60)
  }
  assert(aligning(s),'never reached the alignment, work '+a.work+' at '+a.workAt)
  if(level==='hard'){s.level=level;setLaser(s)}
  return m
}
const hard=hold('hard')
function scene(s:State){
  const parts=new Map<string,Matrix4[]>(),f=new Frame(new Map())
  f.draw=(id,m)=>{const list=parts.get(String(id))??[];list.push(m.clone());parts.set(String(id),list)}
  const actor=lead(s),pilot=assistant(s)
  const field=equipment(s,f,actor,pilot)
  seismicStation(s,f,pilot)
  const only=(id:string)=>{const m=parts.get(id)?.[0];assert(m,id+' missing');return m}
  return {f,parts,only,actor,pilot,field}
}
function zero(s:State){
  const c=structuredClone(s)
  c.astronaut.reflectorYaw=0;c.astronaut.laserSlope=0
  return c
}
// The horizontal shadow direction in a pallet's own frame.
function shadowIn(pallet:Matrix4,sun:Vector3){
  const local=sun.clone().transformDirection(pallet.clone().invert())
  return V(-local.x,0,-local.z).normalize()
}
const between=(a:Vector3,b:Vector3)=>Math.acos(Math.min(1,a.dot(b)))/DEG

test('the commander lines it up from the Earth side, his right glove on the long handle (AS11-40-5952)',()=>{
  // The array faces the Earth (+z on the pallet). The handle lies on that
  // side in the photograph, so that is where he held it.
  const {only,actor}=scene(hard.s),pallet=only('reflector'),grip=only('scienceLever')
  const body=origin(actor.frame).applyMatrix4(pallet.clone().invert())
  assert(body.z>.5,'he stands '+body.z.toFixed(2)+' m along the Earth axis from the pallet centre')
  assert(actor.pose.right&&(actor.pose.reachRight??1)>.9999,'his right glove is not on anything')
  const d=actor.pose.right.distanceTo(pos(grip,.083,0,0))
  assert(d<.01,'right glove '+(d*1000).toFixed(0)+' mm from the T')
})
test('at zero error the gnomon shadows lie on the red index lines of both packages',()=>{
  const s=zero(hard.s),{only}=scene(s),f=new Frame(new Map())
  lunarView(f,s)
  // 111:03:57 within the clock's tolerance for this scene.
  const clock=111*3600+3*60+57
  assert(Math.abs(s.time-clock)<120,'clock '+s.time)
  // The seismometer is still on end at this moment. Read it once it is
  // tipped onto its feet and the pilot has turned it to the Sun.
  const later=structuredClone(s)
  later.astronaut.workAt=seismicSet;later.hold=false
  const reflector=shadowIn(only('reflector'),f.sun),seismic=shadowIn(scene(later).only('seismic'),f.sun)
  const off=[between(reflector,reflectorLine),between(seismic,seismicLine)]
  // The Sun moves about half a degree an hour. One degree is a fifth of
  // the 5° mark spacing and invisible at the pin.
  assert(off[0]<1,'reflector shadow '+off[0].toFixed(2)+'° from the red line')
  assert(off[1]<1,'seismometer shadow '+off[1].toFixed(2)+'° from the red line')
})

test('at zero error the array faces the mean Earth, and the Earth of the day within the ±5° azimuth limit',()=>{
  const s=zero(hard.s),{only}=scene(s),f=new Frame(new Map())
  lunarView(f,s)
  // The array was set for the Earth's mean place in the sky, which is the
  // centre of the Moon's near side: 23.5° from the zenith at Tranquility
  // Base, a little south of west. Libration moves the real Earth a few
  // degrees around it.
  const lat=SITE.lat*DEG,lon=SITE.lon*DEG
  const west=Math.sin(lon),north=-Math.sin(lat)*Math.cos(lon),up=Math.cos(lat)*Math.cos(lon)
  const flat=fromCompass(west,north),mean=V(flat.x,up,flat.z).normalize()
  const normal=V(0,1,0).transformDirection(only('laserPanel'))
  const toMean=between(normal,mean)
  assert(toMean<1,'array normal '+toMean.toFixed(2)+'° from the mean Earth')
  const earth=f.earth.clone().normalize()
  const azimuth=Math.abs(Math.atan2(earth.z,earth.x)-Math.atan2(normal.z,normal.x))/DEG
  // Handbook table 4.1-2: azimuth known within ±5° of the LRRR centreline.
  assert(azimuth<5,'array azimuth '+azimuth.toFixed(2)+'° from the Earth of the day')
})

// Measured in Chrome on 17 December with the card as it was then: the
// bottom of the top bar and title, the right edge of the error readouts
// and the top of the radio line above the instruction card, in pixels.
// Landscape phones have no free middle: the radio line, the card and the
// buttons fill it from top to bottom, so the space right of the card counts.
const screens=[
  {w:1440,h:900,top:130,left:196,right:1428,bottom:528},
  {w:1024,h:700,top:130,left:182,right:1012,bottom:374},
  {w:390,h:844,top:216,left:12,right:378,bottom:404},
  {w:844,h:390,top:82,left:592,right:830,bottom:284},
]
test('the alignment view shows the dial and the bubble above the instruction card',()=>{
  const s=hard.s,{f,only,actor,field}=scene(s)
  const lens=new SurveyLens()
  const w:World=Object.assign(Object.create(World.prototype),{lens,mode:0,yaw:0,pitch:0,zoom:1,panX:0,panY:0,subject:V()})
  const pallet=only('reflector')
  const points={dial:pos(pallet,reflectorPin.x,reflectorPin.y,reflectorPin.z+.04),pin:pos(pallet,reflectorPin.x,reflectorPin.y+pinHeight,reflectorPin.z),
    mark:pos(pallet,reflectorPin.x,reflectorPin.y,reflectorPin.z+.08),bubble:pos(pallet,bubble.x,bubble.y,bubble.z)}
  for(const screen of screens){
    const aspect=screen.w/screen.h
    const view={at:origin(actor.frame),eye:origin(actor.frame).add(V(-2,1,4)),fov:55}
    lens.work.track(s,0)
    fieldCamera(f,s,view,aspect,actor,field,lens)
    w.aspect=aspect;w.look(f,view.at,view.eye,view.fov);w.frameCamera(f,s)
    for(const [name,p] of Object.entries(points)){
      const q=f.cam.ndc(p),x=(q.x+1)/2*screen.w,y=(1-q.y)/2*screen.h
      const where=name+' at '+x.toFixed(0)+','+y.toFixed(0)+' on '+screen.w+'×'+screen.h
      if(process.env.ALIGN_DEBUG)console.log(where)
      assert(q.z>0&&q.z<1,where+' behind the camera')
      assert(x>screen.left&&x<screen.right,where+' outside the free width')
      assert(y>screen.top&&y<screen.bottom,where+' outside the free height')
    }
  }
})

test('the error starts clearly outside the limit at every level',()=>{
  for(const level of ['easy','medium','hard'] as const){
    const s=Mission.field('science',level).s
    setLaser(s)
    const a=s.astronaut,worst=Math.max(Math.abs(a.reflectorYaw),Math.abs(a.laserSlope))
    assert(!leveled(a),level+' starts lined up')
    assert(worst>=tolerance+3*DEG,level+' starts '+(worst/DEG).toFixed(1)+'° off')
  }
})

test('nothing shades the dial between the pin and the end of its shadow',()=>{
  const s=zero(hard.s),{only,actor,parts}=scene(s),f=new Frame(new Map())
  lunarView(f,s)
  const pallet=only('reflector'),sun=f.sun.clone().normalize()
  // The commander's body, approximated by spheres and capsules on the
  // solved skeleton, and the actual meshes of the nearby hardware.
  const rig=solvePose(actor.frame,actor.pose,0)
  const solids:{a:Vector3,b:Vector3,r:number,name:string}[]=[
    {a:origin(rig.pelvis),b:origin(rig.chest),r:.34,name:'trunk and pack'},{a:origin(rig.helmet),b:origin(rig.helmet),r:.2,name:'helmet'}]
  for(const limb of rig.limbs){
    const leg=[limb.hip,origin(limb.leg.lower),limb.ankle]
    const arm=[limb.shoulder,origin(limb.arm.lower),origin(limb.wrist),origin(limb.glove)]
    for(const [list,r,name] of [[leg,.11,'leg'],[arm,.09,'arm']] as const)
      for(let i=1;i<list.length;i++)solids.push({a:list[i-1],b:list[i],r,name})
  }
  const meshes=['laserPanel','scienceLever','scienceTube','laserCrank','laserTrigger'].flatMap(id=>
    (parts.get(id)??[]).map(m=>({mesh:SightMesh.read(id),pose:m,id})))
  const length=pinHeight/Math.tan(Math.asin(sun.y))
  for(let k=0;k<=4;k++){
    const along=V(0,0,1).multiplyScalar(length*k/4)
    const shadowDirection=shadowIn(pallet,f.sun)
    const local=reflectorPin.clone().addScaledVector(shadowDirection,along.z).add(V(0,.0015,0))
    const p=local.applyMatrix4(pallet),far=p.clone().addScaledVector(sun,30)
    const ray=new Ray(p,sun)
    for(const q of solids){
      const d=ray.distanceSqToSegment(q.a,q.b)
      assert(d>q.r*q.r,'the commander\'s '+q.name+' shades the dial '+(k/4).toFixed(2)+' along the shadow')
    }
    for(const {mesh,pose,id} of meshes){
      const hit=mesh.obstruction(pose,p,far)
      assert(!hit,id+' shades the dial: '+hit)
    }
  }
})

test('D turns the reflector clockwise seen from above at once, A the other way',()=>{
  const m=hold('hard'),s=m.s
  const yawOf=()=>{const z=V(0,0,1).transformDirection(scene(s).only('reflector'));return Math.atan2(z.x,z.z)}
  for(const [key,sense] of [[1,-1],[-1,1]] as const){
    const before=yawOf()
    m.advance(1/20,{...neutral(),x:key})
    const turned=(yawOf()-before)/DEG
    // A heading about +y grows anticlockwise seen from above.
    assert(turned*sense>.2,(key>0?'D':'A')+' turned it by '+turned.toFixed(2)+'°')
  }
})

test('the crew lines it up when asked, visibly, and the player confirms only once it is lined up',()=>{
  for(const level of ['easy','medium'] as const){
    const m=hold(level),s=m.s,a=s.astronaut
    assert(!leveled(a))
    const [label,,disabled]=guide(s)
    assert.match(label,/crew/i,level+' offers '+label)
    assert(!disabled)
    m.act()
    assert(s.hold,level+': asking the crew must not release the hold before it is lined up')
    let last=Math.max(Math.abs(a.reflectorYaw),Math.abs(a.laserSlope)),steps=0
    while(!leveled(a)&&steps<400){
      m.advance(1/60,neutral())
      const now=Math.max(Math.abs(a.reflectorYaw),Math.abs(a.laserSlope))
      assert(now<=last+1e-9&&last-now<1*DEG,'the crew turns it smoothly')
      last=now;steps++
    }
    assert(leveled(a)&&steps>20,level+' lined up after '+steps+' frames')
    for(let i=0;i<240&&s.hold;i++)m.advance(1/60,neutral())
    assert(!s.hold,level+': the crew carries on once it is lined up')
    // The lined-up reflector stays in view for about 4 s, as after a confirmation.
    let shown=0
    while(a.workAt<levelAt+settleWork&&shown<10){m.advance(1/60,neutral());shown+=1/60}
    assert(shown>3.9,level+': lined up for '+shown.toFixed(2)+' s')
  }
  const m=hold('hard'),s=m.s
  const [label,,disabled]=guide(s)
  assert(disabled,'hard: nothing to confirm before it is lined up, '+label)
  m.advance(.5,{...neutral(),x:-1,z:-1})
  for(let i=0;i<200&&!leveled(s.astronaut);i++){
    const a=s.astronaut
    m.advance(1/30,{...neutral(),x:-Math.sign(a.reflectorYaw)*(Math.abs(a.reflectorYaw)>DEG?1:0),z:-Math.sign(a.laserSlope)*(Math.abs(a.laserSlope)>DEG?1:0)})
  }
  assert(leveled(s.astronaut))
  const [done,,off]=guide(s)
  assert(!off&&!/crew/i.test(done),'once lined up the player confirms: '+done)
  m.act()
  assert(!s.hold)
})
