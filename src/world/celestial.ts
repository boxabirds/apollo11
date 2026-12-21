import {M,V,type Frame} from '../gpu/geometry.ts'
import {between,type State} from '../flight/state.ts'
import {DEG,clamp,mix,smooth} from '../flight/math.ts'
import {EARTH,MOON,PAD_LAT} from '../flight/dynamics.ts'
import {daylight} from '../flight/daylight.ts'
import {earthAxes,groundTrack,subsolar,sunlight,illumination,type Track} from '../flight/geography.ts'
import {moonAt,relative,toOrbit,GET} from '../flight/transfer.ts'
import {Quaternion,type Vector3} from 'three'
import {lunarTrack,lunarDirection,skyPositions,lunarHeight} from '../flight/lunar.ts'
import {sunAt,lunarAxes,magnitude,plus,type XYZ} from '../flight/ephemeris.ts'
import {greenwich} from '../flight/transferFrame.ts'
import {solarFraction,solarAngle,au} from '../flight/solar.ts'
import {lightDeparture} from './marble.ts'
import {lunarLight} from './lunarHorizon.ts'
import {SITE,SITE_YAW} from '../flight/terrain.ts'

export const sunlitStarLimit=.5 // fraction of the Sun's disk visible above which the exterior view hides stars

// Lambert phase integral from a distant observer. Close to Earth,
// weight the local cap more strongly than the hemisphere behind it.
// A small fill floor keeps the dark side readable at finite contrast.
export function earthshine(cosine:number,size:number){
  const c=clamp(cosine,-1,1),a=Math.acos(c)
  const phase=(Math.sin(a)+(Math.PI-a)*c)/Math.PI
  const local=Math.max(0,c)
  return mix(.073,1,mix(phase,local,smooth(.72,1,size)))
}
function spaceLight(f:Frame,distance:number){
  const radius=solarAngle(distance)
  const flux=(au/distance)**2
  f.irradiance([flux,flux,flux],radius,0,1,flux)
  return radius
}

// How far an observer has gone into the Moon's shadow, as seen from the frame's
// own position. The eye needs the Sun well behind the limb before it adapts.
const adaptation=2.6 // solar radii
export function moonShadow(f:Frame){
  if(f.moonSize<=0||f.moonSize>=1)return 0
  const radius=f.params[131]||solarAngle(au)
  const hidden=Math.asin(f.moonSize)-f.moon.angleTo(f.sun)
  return smooth(0,adaptation*radius,hidden)
}
/** Open the exposure in the Moon's shadow. Earthlight, the corona and the stars
 * come up together, in sky.wgsl, as the sunlit exposure is given up. */
export function eclipseLight(f:Frame){
  const dark=f.params[139]=moonShadow(f)
  if(dark>0)f.params[138]=1-dark
}

export function earthView(f:Frame,s:State){
  earthSky(f,groundTrack(s),s.time,s.orbit.r,s.path?magnitude(s.path):s.orbit.r)
}
export function padSky(f:Frame,time=0){
  earthSky(f,{lat:PAD_LAT,lon:-80.604*DEG,hdg:0},time,EARTH.radius,EARTH.radius)
}
/** Columbia alone, between leaving the S-IVB at 003:15:23 and docking with
 * Eagle at 003:24:04 (SP-4029 timeline). Its place at 003:20:00 in the flight
 * (tests/star-sky.test.ts): over the Gulf coast, 8,550 km up. */
export const separationPlace={time:12000,lat:30.694*DEG,lon:-85.160*DEG,hdg:97.161*DEG,r:14925928}
export function separationSky(f:Frame){
  const p=separationPlace
  earthSky(f,p,p.time,p.r,p.r)
}
function earthSky(f:Frame,track:Track,time:number,r:number,geocentre:number){
  f.earth.set(0,-1,0)
  f.earthSize=clamp(EARTH.radius/r)
  f.mode=1;f.air=0;f.altitude=r-EARTH.radius
  f.longitude=track.lon/DEG;f.latitude=track.lat/DEG
  const basis=earthAxes(track)
  f.basis=basis
  f.weatherTime=time
  const solar=subsolar(time)
  f.sun.fromArray(sunlight(basis,time,solar))
  f.light=illumination(f.altitude,f.sun.y,solarAngle(solar.distance))
  const d=daylight(solar.distance,f.altitude,f.sun.y,f.light,time,time<400&&f.altitude<80e3)
  f.irradiance(d.direct,d.radius,d.diffuse,d.gain,d.flux)
  f.params[135]=earthshine(f.sun.y,f.earthSize)
  // Project the Horizons sublunar point into the flight frame. Use the
  // geocentric distance for parallax even with a geodetic altimeter.
  const sky=skyPositions(time)
  const geocentric=vector(sky.moon).applyQuaternion(axes(basis))
  f.moon.copy(geocentric).multiplyScalar(sky.distance)
  f.moon.y-=geocentre
  f.moonSize=MOON.radius/f.moon.length()
  f.moon.normalize()
  // A Moon-fixed normal map has a different pole from the Earth. The
  // sub-Earth and subsolar points fix its libration without a roll jump.
  const toMoon=triad(vector(sky.earth),vector(sky.sun))
    .multiply(triad(geocentric.negate(),f.sun).transpose())
  f.params.set(new Quaternion().setFromRotationMatrix(toMoon).toArray(),124)
}


const surfaceSite={lat:SITE.lat*DEG,lon:SITE.lon*DEG}
function vector(q:typeof surfaceSite){
  return V(Math.cos(q.lon)*Math.cos(q.lat),Math.sin(q.lon)*Math.cos(q.lat),Math.sin(q.lat))
}
function triad(axis:Vector3,light:Vector3){
  const pole=axis.clone().cross(light).normalize()
  return M().makeBasis(axis,pole.clone().cross(axis),pole)
}
function lunarSky(f:Frame,s?:State,siteMix=1){
  const h=s?Math.max(0,lunarHeight(s)):0
  const q=!s||siteMix===1?surfaceSite:lunarTrack(s)
  const track={lon:mix(q.lon,surfaceSite.lon,siteMix),lat:mix(q.lat,surfaceSite.lat,siteMix)}
  f.weatherTime=s?.time??GET.eva
  const sky=skyPositions(f.weatherTime)
  // Near the site the tangent frame turns from west-up-north onto the
  // landed cabin (terrain.ts). The Sun, the Earth and with them the stars
  // turn the other way. In orbit the frame stays on the compass.
  const turn=SITE_YAW*siteMix,vertical=V(0,1,0)
  const compassSun=V(...lunarDirection(track,sky.sun))
  f.sun.copy(compassSun).applyAxisAngle(vertical,-turn)
  f.skyYaw=turn
  const toEarth=V(...lunarDirection(track,sky.earth)).applyAxisAngle(vertical,-turn)
  f.earth.copy(toEarth).multiplyScalar(sky.distance)
  f.earth.y-=MOON.radius+h
  f.earthSize=EARTH.radius/f.earth.length()
  f.earth.normalize()
  // The sublunar point fixes Earth's facing, and the subsolar point fixes
  // the direction of its pole. Keep the terminator aligned with the same Sun.
  const rotation=triad(toEarth.negate(),f.sun)
    .multiply(triad(vector(sky.moon),vector(sky.terrestrialSun)).transpose())
  const a=rotation.elements
  f.basis=[...a.slice(0,3),...a.slice(4,7),...a.slice(8,11)]
  f.longitude=track.lon/DEG;f.latitude=track.lat/DEG
  f.altitude=h;f.mode=2;f.air=0
  f.moon.set(0,-1,0)
  f.moonSize=MOON.radius/(MOON.radius+h)
  const distance=magnitude(plus(sunAt(f.weatherTime),moonAt(f.weatherTime),-1))
  f.light=lunarLight(track.lon,track.lat,h,compassSun,spaceLight(f,distance),f.params)
  f.shadowAt.set(0,2,0);f.shadowWidth=42;f.shadowDepth=110
  return {h,track}
}
const reliefDetail=.5 // half width of the finest grid at least, in heights above the ground
export function lunarView(f:Frame,s?:State,local=true,siteMix=Number(local)){
  const {h}=lunarSky(f,s,siteMix)
  if(local)f.mode=3
  // Local relief is measured from the modern mapped site elevation.
  // The descent altimeter uses its own historical origin in lunarHeight.
  const zero=-1927.5*(1-smooth(20e3,85e3,h))
  // The grid spacing follows the height, and the grids reach past the
  // highest peaks beyond the horizon. Both are in degrees on the surface.
  const reach=Math.min(1500000,Math.sqrt(2*MOON.radius*h)+196000)
  const span=Math.asin(Math.min(1,reach/MOON.radius/Math.cos(f.latitude*DEG)))
  f.params.set([zero+h*(1-siteMix),reliefDetail*h/MOON.radius/DEG,span/DEG,0],120)
  if(!local)f.draw('lunarRelief',M(),1,0,false)
}
function axes(b:number[]){
  return new Quaternion().setFromRotationMatrix(M().makeBasis(V().fromArray(b),V().fromArray(b,3),V().fromArray(b,6)))
}
function rotateBasis(q:Quaternion){
  const a=M().makeRotationFromQuaternion(q).elements
  return [...a.slice(0,3),...a.slice(4,7),...a.slice(8,11)]
}

function fromECI(p:XYZ){return V(p.x,p.y,p.z)}

// A single inertial-to-render rotation for the sky and spacecraft.
// The Earth tangent frame is held fixed across attitude derivatives.
export function transferOrientation(s:State,basis=earthAxes(groundTrack(s)),lunarDistance?:number){
  const p=s.path!,t=s.time,m=moonAt(t)
  lunarDistance??=magnitude(relative(p,m))
  const green=new Quaternion().setFromAxisAngle(V(0,0,1),greenwich(t))
  const from=axes(basis).multiply(green.clone().invert())
  const lunar=new Quaternion().setFromRotationMatrix(M().makeBasis(...lunarAxes(t).map(fromECI) as [Vector3,Vector3,Vector3]))
  const up=fromECI(p).sub(fromECI(m)).normalize()
  const west=up.clone().cross(V(0,0,1).applyQuaternion(lunar)).normalize()
  const pole=west.clone().cross(up)
  const to=new Quaternion().setFromRotationMatrix(M().makeBasis(west,up,pole)).invert()
  const k=smooth(59e6,6e6,lunarDistance)
  const local=from.slerp(to,k)
  return {local,green,lunar,up}
}

// Rotate one inertial sky from the terrestrial tangent frame to the
// westbound lunar frame. All three sight lines use the same spacecraft
// position, including out-of-plane motion at high inclination.
export function transferView(f:Frame,s:State){
  const p=s.path!,t=s.time,m=moonAt(t)
  const orbit=toOrbit(relative(p,m),-1)
  // Begin the full relief pass before the camera reaches the vehicle.
  // At 1,250 km the apparent limb is 1,413 km from the subpoint in
  // tangent projection, inside the 1,500 km radial mesh.
  if(orbit.r<MOON.radius+(s.phase==='outward'?1.25e6:750e3)){
    lunarView(f,{...s,orbit},false)
    if(f.light>sunlitStarLimit)f.params[138]=1
    lightDeparture(f,s)
    return
  }
  earthView(f,s)
  const {local,green,lunar,up}=transferOrientation(s,f.basis!,orbit.r)
  const geocentric=fromECI(p).negate()
  f.moon.copy(up).negate().applyQuaternion(local)
  f.moonSize=MOON.radius/orbit.r
  f.earth.copy(geocentric).normalize().applyQuaternion(local)
  f.sun.lerp(fromECI(sunAt(t)).add(geocentric).normalize().applyQuaternion(local),smooth(39e6,76e6,s.orbit.r)).normalize()
  f.basis=rotateBasis(local.clone().multiply(green))
  f.params.set(lunar.invert().multiply(local.invert()).toArray(),124)
  const d=magnitude(plus(sunAt(t),p,-1))
  const radius=solarAngle(d)
  f.light=solarFraction(f.earthSize,f.earth.dot(f.sun),radius)*solarFraction(f.moonSize,f.moon.dot(f.sun),radius)
  // Retain near-Earth limb reddening even as the vehicle leaves
  // parking orbit. Elsewhere use inverse-square irradiance.
  if(geocentric.length()>39e6)spaceLight(f,d)
  f.params[135]=earthshine(-f.earth.dot(f.sun),f.earthSize)
  lightDeparture(f,s)
  eclipseLight(f)
}
export function sitePosition(s:State){
  const q=lunarTrack(s)
  const dir=lunarDirection(surfaceSite,q)
  const r=s.orbit.r
  // Preserve metre precision on the last few hundred metres where collision
  // and the DTM use a common horizontal frame centred at Tranquility Base.
  if(between(s.phase,'pdi','return')){
    const x=s.descent.x,z=s.descent.z
    return V(x,lunarHeight(s)-(x*x+z*z)/(2*r),z)
  }
  return V(dir[0]*r,dir[1]*r-MOON.radius,dir[2]*r)
}
