// node --import tsx scripts/audit-blue-marble.mjs
// No browser, network or save data. See docs/audit/blue-marble.md for
// historical sources, the independent coastline fit and the error budget.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {Matrix3,Quaternion} from 'three'
import {departurePhoto,departureGeometry} from '../src/data/departurePhoto.ts'
import {earthPhotos} from '../src/data/earthPhotos.ts'
import {EARTH,MOON} from '../src/flight/dynamics.ts'
import {dot,magnitude,moonAt,plus,sunAt,unit} from '../src/flight/ephemeris.ts'
import {earthPhotoAt} from '../src/flight/journey.ts'
import {DEG} from '../src/flight/math.ts'
import {FlightArchive} from '../src/flight/seek.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {earthFix,lunarFix} from '../src/flight/transferFrame.ts'
import {Frame,V} from '../src/gpu/geometry.ts'
import {transferView} from '../src/world/celestial.ts'
import {drawMarble} from '../src/world/marble.ts'

const equator=6378137, flattening=1/298.257223563
const fixed=(...values)=>values.map(n=>n.toFixed(3)).join(' ')
const near=(a,b,tol,label)=>assert(Math.abs(a-b)<=tol,`${label} ${a} vs ${b} ± ${tol}`)
const polar=(lat,lon)=>V(Math.cos(lat)*Math.cos(lon),Math.cos(lat)*Math.sin(lon),Math.sin(lat))
const diameter=k=>2*Math.asin(k)/DEG
const seconds=get=>get.split(':').reduce((s,n)=>60*s+Number(n),0)

// USNO approximate solar coordinates and sidereal time (UT1 ≈ UTC).
// This check does not use the game's ephemeris or Greenwich rotation.
function solarCheck(utc){
  const d=(Date.parse(utc)-Date.UTC(2000,0,1,12))/86400000
  const g=(357.529+.98560028*d)*DEG
  const l=(280.459+.98564736*d+1.915*Math.sin(g)+.020*Math.sin(2*g))*DEG
  const e=(23.439-.00000036*d)*DEG
  const ra=Math.atan2(Math.cos(e)*Math.sin(l),Math.cos(l))
  const gmst=15*(18.697375+24.065709824279*d)*DEG
  return polar(Math.asin(Math.sin(e)*Math.sin(l)),ra-gmst)
}

// Fraction of the apparent circular disk in sunlight. Integrate in equal
// areas on a flat film plane, including the finite observer distance.
function illuminated(k,phase){
  const n=10000
  let fraction=0
  for(let i=0;i<n;i++){
    const theta=Math.atan(Math.sqrt((i+.5)/n)*Math.tan(Math.asin(k)))
    const gamma=Math.asin(Math.sin(theta)/k)-theta
    const edge=-1/(Math.tan(phase)*Math.tan(gamma))
    fraction+=Math.acos(Math.max(-1,Math.min(1,edge)))/(Math.PI*n)
  }
  return 100*fraction
}

// Independent quadratic intersection with WGS84, followed by the packed
// Earth-to-film quaternion and perspective from the game's camera packet.
function checkFilm(id,aspect){
  const photo=earthPhotos[id],f=new Frame(new Map())
  drawMarble(f,aspect,id)
  const c=f.cam
  f.pack(Math.round(1000*aspect),1000,1)
  const u=f.params,q=u[123],size=photo.crop[2]
  near(q,equator/photo.distance,1e-7,'range ratio')
  near(Math.atan2(c.right.z,c.up.z)/DEG,photo.roll,1e-6,'north bearing')
  near(c.forward.angleTo(polar(photo.lat*DEG,photo.lon*DEG).negate())/DEG,0,1e-5,'view')
  assert.equal(u[136],id)
  const half=Math.tan(Math.asin(f.earthSize)),fill=half/(Math.tan(c.fov*DEG/2)*Math.min(1,aspect))
  assert(fill>.3&&fill<.99,'centred, unclipped disk')
  const eye=f.earth.clone().multiplyScalar(-1/f.earthSize),film=new Quaternion().fromArray(u,124)
  const stretch=V(1,1,1/(1-flattening)),o=eye.clone().multiply(stretch)
  let worst=0
  for(let i=-9;i<=9;i++)for(let j=-9;j<=9;j++){
    const x=i/10,y=j/10
    if(Math.hypot(x,y)>.96)continue
    const ray=c.forward.clone().addScaledVector(c.right,x*half).addScaledVector(c.up,y*half)
    const d=ray.clone().multiply(stretch),b=o.dot(d)
    const t=(-b-Math.sqrt(b*b-d.lengthSq()*(o.lengthSq()-1)))/d.lengthSq()
    const p=eye.clone().addScaledVector(ray,t).applyQuaternion(film)
    const k=u[122]*Math.sqrt(1-q*q)/(1-q*p.z)
    const px=size*(u[120]+k*p.x),py=size*(u[121]-k*p.y)
    worst=Math.max(worst,Math.hypot(px-photo.x-x*photo.r,py-photo.y+y*photo.r))
  }
  near(worst,0,.001,'reference pixel round trip')
  const phase=Math.acos(-f.earth.dot(f.sun))
  return {phase,fill,worst,sun:f.sun}
}

const scans={
  11:'21becca0e317316160bcbe5623fedfa41295e02c0b9d56859285ca1ec55f4037',
  17:'cb4c3d2da98ee72130ebfd2ea472fc84ede6726002c2a8c9cabd86e4deea9f0f'
}
for(const id of [11,17]){
  const photo=earthPhotos[id],k=equator/photo.distance
  assert.equal(createHash('sha256').update(readFileSync('public/assets/'+photo.src)).digest('hex'),scans[id])
  const {phase,fill,worst,sun}=checkFilm(id,16/9)
  const portrait=checkFilm(id,9/19.5)
  near(portrait.fill,fill,1e-6,'portrait fill')
  const lit=illuminated(k,phase)
  near(phase/DEG,id===11?50.87:18.35,.10,'phase')
  const utc=id===11?'1969-07-17T12:34:50Z':'1972-12-07T10:39:00Z'
  const difference=sun.angleTo(solarCheck(utc))/DEG
  near(difference,0,id===11?.05:.2,'subsolar angle °')
  if(id===17)near(2*80*Math.tan(Math.asin(k)),29,.15,'image diameter on film mm')
  console.log(photo.id,'diameter°, phase°, lit %',fixed(diameter(k),phase/DEG,lit),
    'solar check °',fixed(difference),'max round trip px',Math.max(worst,portrait.worst).toExponential(2))
}

// This is a separate western-hemisphere plate for the cabin. It must
// remain independent of the two photographs selected in the gallery.
function checkPacific(sightline,range,solar,phase){
  const p=departurePhoto,g=departureGeometry
  assert.equal(createHash('sha256').update(readFileSync('public/assets/'+p.src)).digest('hex'),
    '59601ddf27a32962d7d67f3c8086059149426e28508d50c182422a5e6e5d8502')
  const [left,top,size]=p.crop
  assert(left>=0&&top>=0&&left+size<=4240&&top+size<=4240)
  assert(Math.min(p.x,p.y,size-p.x,size-p.y)>p.r+20,'Pacific atmospheric limb margin')
  const sun=polar(g.sunLat*DEG,g.sunLon*DEG)
  const observer=polar(p.lat*DEG,p.lon*DEG),k=equator/p.distance
  const east=polar(0,(p.lon+90)*DEG),north=observer.clone().cross(east)
  const roll=p.roll*DEG
  const right=east.clone().multiplyScalar(Math.cos(roll)).addScaledVector(north,Math.sin(roll))
  const up=observer.clone().cross(right)
  const filmSun=V(right.dot(sun),up.dot(sun),observer.dot(sun))
  near(filmSun.distanceTo(V(...g.filmSun)),0,1e-6,'Pacific film Sun')
  near(diameter(k),g.diameter,.001,'Pacific diameter °')
  near(observer.angleTo(sun)/DEG,g.phase,.001,'Pacific film phase °')
  const independent=solarCheck('1969-07-16T23:32:12Z')
  near(independent.angleTo(sun)/DEG,0,.05,'Pacific solar angle °')
  near(solar.angleTo(sun)/DEG,0,.005,'Pacific subsolar point °')
  const offset=sightline.angleTo(observer)/DEG
  near(offset,0,.25,'Pacific registration °')
  near(Math.atan2(sightline.y,sightline.x)/DEG,p.lon,.01,'Pacific fitted longitude °')
  near(range/1000,p.distance/1000,2,'Pacific flight range km')
  near(phase/DEG,g.flightPhase,.005,'Pacific flight phase °')
  console.log('  Pacific axis offset °, solar check °, lit %, projected diameter mm',
    fixed(offset,independent.angleTo(sun)/DEG,illuminated(k,g.phase*DEG),500*Math.tan(Math.asin(k))))
}

// AFJ still times and heights are rounded estimates. Retain both because
// range alone can miss a sign error in body rotation. Dashes in the log
// identify boundary frames with no corresponding photograph.
const outward=[
  ['005:06:00'],['006:16:00','PAO',51741],['009:42:19','36-5330…33',87000],
  // Journal height relates to the group. The GET for 5337 comes from
  // longitude fitting, so the discrepancy is recorded separately below.
  ['010:00:12','36-5337',91000],['010:32:24','TV'],['010:41:10','TV'],['010:43:00'],
  ['023:02:50','36-5355',182500],['023:22:00','PAO',183918]
]
const inbound=[
  ['136:15:40','44-6664',4240],['136:17:00'],['136:22:30','44-6665',4840],
  ['136:25:30','44-6666',5160],['136:29:15','44-6667',5500],['136:30:00','38-5654',5500],
  ['136:36:30','38-5662',6200],['136:42:00','38-5664',6700],['136:45:00','38-5668',6950],
  ['137:01:00','38-5676',8550],['137:03:00','38-5677',8650],['137:04:00','38-5679',8800],
  // The cabin shot ends between exposures. Include the subsequent
  // permission for thermal roll and the next group in the same magazine.
  ['137:34:00'],['137:45:45','PTC'],['139:05:00','38-5680…83',19400]
]
// Pixel samples in the two full Flight Journal frames, measured independently
// of flight dynamics. Dark-region centroid approximates the named feature.
const crisium={
  '44-6665':[1938.69,2153.19,1657.54,1643,2384],
  '38-5676':[2140.93,2401.48,962.00,1905,2518]
}
function landmark(id,k,lat,lon){
  const [x,y,r,u,v]=crisium[id]
  const view=polar(lat,lon),spot=polar(16.18*DEG,59.10*DEG)
  const z=view.dot(spot),rho=Math.sqrt((1-z*z)*(1-k*k))/(1-k*z)
  const east=V(-Math.sin(lon),Math.cos(lon),0),north=view.cross(east)
  const bearing=Math.atan2(spot.dot(east),spot.dot(north))
  const roll=Math.atan2(u-x,y-v)-bearing
  const measured=Math.hypot(u-x,v-y)/r
  near(rho,measured,.03,'Mare Crisium in disk radii')
  console.log('  Crisium model, frame, implied north °',fixed(rho,measured,roll/DEG))
}

setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer)
const archive=new FlightArchive(),frame=new Frame(new Map())
for(const rows of [outward,inbound]){
  const moon=rows===inbound
  let last=Infinity
  console.log(moon?'Moon':'Earth','GET, altitude km, centre lat° lon°, diameter°, phase°, source, Δh km')
  for(const [get,id,h0] of rows){
    const t=seconds(get),seek=archive.seek(t,'easy','us')
    let result=seek.next()
    while(!result.done)result=seek.next()
    const s=result.value,p=s.path,m=moonAt(t)
    near(s.time,t,.001,'seek time')
    assert(p,'missing transfer state')
    const fix=moon?lunarFix(p,t):earthFix(p,t)
    const pos=moon?plus(p,m,-1):p,range=magnitude(pos)
    const solar=moon?plus(sunAt(t),m,-1):sunAt(t)
    const phase=Math.acos(dot(unit(pos),unit(solar)))
    const k=(moon?MOON:EARTH).radius/range,h=(moon?range-MOON.radius:fix.h)/1000
    const lat=moon?fix.lat:Math.asin(pos.z/range),lon=fix.lon
    frame.reset()
    transferView(frame,s)
    const ray=(moon?frame.moon:frame.earth).clone().negate()
    const size=moon?frame.moonSize:frame.earthSize
    near(diameter(size),diameter(k),moon?1e-5:.004,'sky diameter °')
    near(Math.acos(ray.dot(frame.sun))/DEG,phase/DEG,.08,'sky phase °')
    if(moon)ray.applyQuaternion(new Quaternion().fromArray(frame.params,124))
    else ray.applyMatrix3(new Matrix3().fromArray(frame.basis).transpose())
    near(ray.angleTo(polar(lat,lon))/DEG,0,.0001,'sky sightline °')
    assert(k<last,'receding limb')
    last=k
    if(h0){
      const bound=moon?Math.max(150,h0*.015):id==='36-5337'?h0*.025:500
      near(h,h0,bound,'AFJ altitude km')
    }
    console.log(get,fixed(h,lat/DEG,lon/DEG,diameter(k),phase/DEG),id??'—',h0?fixed(h-h0):'')
    if(get==='005:06:00')assert(lat>10*DEG&&lat<25*DEG&&lon> -80*DEG&&lon< -60*DEG,'Caribbean')
    if(id==='TV'||id==='36-5330…33'){
      assert(lat>0&&lat<24*DEG&&lon> -150*DEG&&lon< -115*DEG,'eastern Pacific')
      assert(ray.dot(polar(34*DEG,-118*DEG))>k,'southern California in view')
    }
    if(crisium[id])landmark(id,k,lat,lon)
    if(id==='36-5337'){
      assert.equal(t,departureGeometry.get)
      const fixedSun=V(solar.x,solar.y,solar.z).normalize()
      const spin=Math.atan2(pos.y,pos.x)-lon
      fixedSun.applyAxisAngle(V(0,0,1),-spin)
      checkPacific(ray,range,fixedSun,phase)
    }
    if(id==='36-5355'){
      const photo=earthPhotos[11]
      assert.equal(t,earthPhotoAt)
      near(range/1000,photo.distance/1000,2,'photo range km')
      near(ray.angleTo(polar(photo.lat*DEG,photo.lon*DEG))/DEG,0,.015,'photo sightline °')
      // Linearise the crossing of the fitted longitude. The centre's
      // latitude and the much coarser range estimates remain separate.
      const rate=((p.x*p.vy-p.y*p.vx)/(p.x*p.x+p.y*p.y)-EARTH.omega)/DEG
      const dt=(photo.lon-lon/DEG)/rate
      near(dt,0,4,'longitude crossing s')
      console.log('  longitude °/min, fit offset s, s per 1°',fixed(rate*60,dt,1/Math.abs(rate)))
    }
  }
}
