import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {Ray} from 'three'
import {SightMesh} from './sight-line.ts'
import {carrier as c,staff,lowerBands,upperBand} from '../src/data/flagKit.ts'
import {flagPivot,flagStart,flagStep,FLAG_WIDTH,FLAG_HEIGHT} from '../src/cloth/flag.ts'
import {flagHolds,flagSeconds,kitGate,tableEnd,upgradeFlag,penetrometer,barTravel,flagDepth,flagTilt} from '../src/flight/flagProgram.ts'
import {Mission} from '../src/flight/mission.ts'
import {job} from '../src/flight/fieldwork.ts'
import {ground,setTerrain} from '../src/flight/terrain.ts'
import {Frame,M,V,Y} from '../src/gpu/geometry.ts'
import {place,pos,poseAt} from '../src/world/fieldKit.ts'
import {extraction,pastRail,pinStop,springAngle,thermalCover,upperLoad,lowerLoad} from '../src/world/flagCarrier.ts'
import {flagAssembly,insertion,telescoping} from '../src/world/flagKit.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const near=(a:number,b:number,tol=1e-10)=>assert.ok(Math.abs(a-b)<tol,`${a} ≠ ${b}`)

test('both captive pins must leave the guide before the shroud or masts can travel',()=>{
  assert.equal(pinStop(.1,c.pinTravel,c.clearPin-1e-6),0)
  assert.equal(pinStop(.1,c.clearPin-1e-6,c.pinTravel),0)
  assert.equal(pinStop(.1,c.clearPin,c.pinTravel),.1)
  assert.ok(extraction(.117,0,.04)<.011)
  near(extraction(.117,c.guide,.04),.117)
  for(const r of [staff.radius,staff.sleeve]){
    const [x,z]=c.leaf[c.leaf.length-1]
    let peak=0
    for(let i=0;i<120;i++){
      const t=i*.001,yaw=springAngle(t,r)
      const contact=V(x,0,z).applyMatrix4(Y(yaw)).add(V(c.springBase,0,-.032-t))
      assert.ok(contact.length()>=r+.0022-1e-8)
      peak=Math.max(peak,yaw)
    }
    assert.ok(peak>.075&&peak<.231)
    near(springAngle(.117,r),0)
  }
  const axis=M(.039,0,.022)
  assert.ok(pos(pastRail(axis,M(),.0146),0,0,0).z>=.0676)
  const out=M(.124,0,.022)
  assert.equal(pastRail(out,M(),.0146),out)
})

test('a misaligned staff stops at the bore, and a hard stop keeps the slide telescoped',()=>{
  near(insertion(.16,0,0),staff.seat)
  near(insertion(.16,.0007,0),0)
  near(insertion(.16,0,.19),0)
  assert.ok(insertion(.16,0,.008)<.03)
  near(telescoping(0),staff.reach)
  near(telescoping(2),staff.reach+staff.rodLength-staff.overlap)
})

test('the accelerating XPBD frame and the in-game flag pivot agree through deployment, seating and planting',()=>{
  const s=Mission.field('flag','easy').s,a=s.astronaut
  const f=new Frame(new Map())
  Object.assign(a,{work:job.flag,done:job.station,staging:false,flagX:3.4,flagZ:4,flagYaw:-.8,flag:false})
  const site=poseAt(place(s.descent,{x:a.flagX,z:a.flagZ})).multiply(Y(a.flagYaw))
  for(let i=0;i<=Math.ceil((flagSeconds-flagStart)/flagStep);i++){
    a.workAt=flagStart+i*flagStep
    f.reset()
    const g=flagAssembly(s,f)
    const goal=site.clone().multiply(flagPivot(a.workAt))
    for(const [j,v] of g.pivot.elements.entries())near(v,goal.elements[j],2e-8)
    if(a.workAt>15.91)near(g.seat,staff.seat)
    if(a.workAt>=14.726)near(g.offset,0)
    if(a.workAt>=20.18){
      const p=pos(g.lower,0,0,0)
      assert.ok(Math.abs(p.y-ground(p.x,p.z)+.1778)<.003)
    }
  }
})

test('the discarded rigid cover falls under lunar gravity, settles and rewinds independently of display rate',()=>{
  const bed=M(1,0,1),base=M(1,0,1)
  const point=(age:number)=>pos(thermalCover(bed,base,4.163+age,c.pinTravel),0,c.height/2,.039)
  const initial=point(0),p=point(.2),q=point(.4)
  near((q.y-2*p.y+initial.y)/.04,-1.62,.03)
  assert.ok(q.x>p.x)
  const rest=point(12)
  assert.ok(rest.y<ground(rest.x,rest.z)+.25)
  near(rest.distanceTo(point(24)),0,.001)
  near(p.distanceTo(point(.2)),0,1e-7)
})

test('old field saves cross the longer flag sequence once and preserve player holds',()=>{
  const s=Mission.field('station','easy').s,a=s.astronaut
  Object.assign(a,{work:job.station,workAt:kitGate+(38.71-31.378),flagVersion:0})
  upgradeFlag(s)
  near(a.workAt,tableEnd)
  upgradeFlag(s)
  near(a.workAt,tableEnd)
  for(const [i,t] of [1.716,3.681,10.35].entries()){
    Object.assign(a,{work:job.flag,workAt:t,flagVersion:0})
    upgradeFlag(s)
    assert.equal(a.workAt,flagHolds[i])
  }
  Object.assign(a,{work:0,flag:true,flagT:17.34,flagVersion:0})
  upgradeFlag(s)
  near(a.flagT,flagSeconds+2)
})

// SP-214 p. 92 fig. 4-8. Test actual Sculta surfaces in the flight
// coordinate system. The upper plug is inside the lower tube at seat.
test('the assembled meshes reproduce the drawing and leave a clear bore for the plug',()=>{
  const lower=SightMesh.read('flagpole'),upper=SightMesh.read('flagTop')
  const bar=SightMesh.read('flagHinge'),nose=SightMesh.read('flagSlide')
  const height=Math.max(...lower.points.map(p=>p.y))
  const r=lower.points.map(p=>Math.hypot(p.x,p.z))
  near(height,46.87*.0254,.000002)
  near(Math.min(...lower.points.map(p=>p.y)),0,.000002)
  near(2*Math.max(...r),.875*.0254,.000003)
  near(Math.max(...r)-Math.min(...r),.035*.0254,.000002)
  const top=height+Math.max(...upper.points.map(p=>p.y))-staff.seat
  near(top,92.625*.0254,.000003)
  const horizontal=c.bar+Math.max(...bar.points.map(p=>p.x))+Math.max(...nose.points.map(p=>p.x))
  near(horizontal,47*.0254,.000003)
  near(upperLoad.mass+lowerLoad.mass,30.125*.028349523125)
  // A coaxial ray at every plug vertex should clear every bore facet.
  const base=upper.points.filter(p=>p.y<staff.seat-.000002)
  const limit=Math.max(...base.map(p=>Math.hypot(p.x,p.z)))
  near(limit,staff.bearing,.000002)
  for(let i=0;i<144;i++){
    const yaw=Math.PI*i/72
    const p=V(limit*Math.sin(yaw),-.005,limit*Math.cos(yaw))
    assert.equal(lower.firstHit(new Ray(p,V(0,1,0))),undefined)
  }
  const radial=staff.socket*Math.cos(Math.PI/staff.facets)-limit
  assert.ok(radial>0&&radial<.00013)
  near(insertion(staff.seat,radial-.000003,0),staff.seat)
  near(insertion(staff.seat,radial+.000003,0),0)
})

test('deployed bands, bar, depth and exposed height agree with the ALSJ photographic comparison',()=>{
  const top=staff.total
  const [bottom,above,long]=lowerBands
  const positions=[top-staff.lower+staff.seat-upperBand[0],top-long[1],top-long[0],
    top-(above[0]+above[1])*.5,top-(bottom[0]+bottom[1])*.5]
  const observed=[1.10,1.22,1.51,2.05,2.12]
  positions.forEach((m,i)=>near(m,observed[i],.02))
  near(top,2.35,.02)
  near(top-flagDepth,2.17,.02)
  near(flagTilt,Math.PI/90)
  near(flagDepth,.18,.02)
  near(staff.cross,1.18,.02)
  near(FLAG_WIDTH,61*.0254)
  near(FLAG_HEIGHT,.83)
  near(penetrometer(18.5)*flagDepth,4.5*.0254)
  near(penetrometer(21)*flagDepth,7*.0254)
  assert.ok(barTravel(7)>barTravel(8.97)&&barTravel(8.97)>.8)
  near(barTravel(5.65)+barTravel(7.89)+barTravel(10.03),0)
})
