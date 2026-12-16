import {DEG,angle,mix,clamp} from './math.ts'
import {e2} from './earthFigure.ts'
import ephemeris from '../data/horizons.json' with {type:'json'}
import moonMotion from '../data/moonMotion.json' with {type:'json'}
import sunMotion from '../data/sunMotion.json' with {type:'json'}

// NASA/JPL Horizons UT 1969-07-16 12:00, every three hours. The Moon
// moves in libration relative to the landing site. Earth turns underneath
// its own sublunar point. Interpolate longitude across the prime meridian.
export function skyPositions(time:number){
  // Extend the first interval by 63 min for preflight. Clamping it
  // to noon UTC leaves the Moon fixed for most of crew access.
  const sample=clamp((time+5520)/10800,-.35,ephemeris.length-1)
  const i=clamp(Math.floor(sample),0,ephemeris.length-2),t=sample-i
  const a=ephemeris[i],b=ephemeris[i+1]
  const point=(j:number)=>({
    lon:angle(a[j]*DEG+angle((b[j]-a[j])*DEG)*t),
    lat:mix(a[j+1],b[j+1],t)*DEG
  })
  // Horizons cartographic subpoints on Earth report planetodetic
  // latitude. Their geocentric radial directions use tan δ=(1−e²)tan φ.
  // Horizons' reference sphere for the Moon needs no correction.
  const earthPoint=(j:number)=>{
    const {lon,lat}=point(j)
    return {lon,lat:Math.atan((1-e2)*Math.tan(lat))}
  }
  return {earth:point(0),sun:point(2),distance:1000*mix(a[4],b[4],t),moon:earthPoint(5),terrestrialSun:earthPoint(7)}
}
export interface XYZ {x:number,y:number,z:number}
export interface Motion extends XYZ {vx:number,vy:number,vz:number}
export const magnitude=(p:XYZ)=>Math.hypot(p.x,p.y,p.z)
export const dot=(p:XYZ,q:XYZ)=>p.x*q.x+p.y*q.y+p.z*q.z
export const cross=(p:XYZ,q:XYZ)=>({x:p.y*q.z-p.z*q.y,y:p.z*q.x-p.x*q.z,z:p.x*q.y-p.y*q.x})
export const plus=(p:XYZ,q:XYZ,k=1)=>({x:p.x+k*q.x,y:p.y+k*q.y,z:p.z+k*q.z})
export const times=(p:XYZ,k:number)=>({x:p.x*k,y:p.y*k,z:p.z*k})
export const unit=(p:XYZ)=>times(p,1/magnitude(p))
export const velocity=(p:Motion)=>({x:p.vx,y:p.vy,z:p.vz})
export const vector=(lon:number,lat:number)=>({x:Math.cos(lon)*Math.cos(lat),y:Math.sin(lon)*Math.cos(lat),z:Math.sin(lat)})

// Geometric JPL DE441 vectors, not sky positions. Hermite interpolation
// preserves both derivatives and endpoint positions across sample times.
function motionAt(data:number[][],time:number):Motion{
  const step=10800
  const sample=clamp((time+5520)/step,0,data.length-1)
  const i=Math.min(data.length-2,Math.floor(sample)),t=sample-i
  const a=data[i],b=data[i+1]
  const k=t*t*(3-2*t),p=step*t*(t-1)*(t-1),q=step*t*t*(t-1)
  const slope=6*t*(1-t)/step,dp=(3*t-1)*(t-1),dq=t*(3*t-2)
  return {
    x:a[0]+(b[0]-a[0])*k+a[3]*p+b[3]*q,
    y:a[1]+(b[1]-a[1])*k+a[4]*p+b[4]*q,
    z:a[2]+(b[2]-a[2])*k+a[5]*p+b[5]*q,
    vx:(b[0]-a[0])*slope+a[3]*dp+b[3]*dq,
    vy:(b[1]-a[1])*slope+a[4]*dp+b[4]*dq,
    vz:(b[2]-a[2])*slope+a[5]*dp+b[5]*dq,
  }
}
export const moonAt=(time:number)=>motionAt(moonMotion,time)
export const sunAt=(time:number)=>motionAt(sunMotion,time)

type Axes=[XYZ,XYZ,XYZ]
function triad(a:XYZ,b:XYZ):Axes{
  const x=unit(a),z=unit(cross(a,b))
  return [x,cross(z,x),z]
}
export const components=(p:XYZ,[a,b,c]:Axes)=>({x:dot(p,a),y:dot(p,b),z:dot(p,c)})
export const resolve=(p:XYZ,[a,b,c]:Axes)=>plus(plus(times(a,p.x),b,p.y),c,p.z)
// Reconstruct the lunar body axes from two independently known sky
// directions. Columns are prime meridian, 90° east, north in ECI.
export function lunarAxes(t:number):Axes{
  const m=moonAt(t),sun=plus(sunAt(t),m,-1)
  const frame=triad(times(m,-1),sun)
  const {earth:a,sun:b}=skyPositions(t)
  const body=triad(vector(a.lon,a.lat),vector(b.lon,b.lat))
  const column=(x:number,y:number,z:number)=>resolve(components({x,y,z},body),frame)
  return [column(1,0,0),column(0,1,0),column(0,0,1)]
}
