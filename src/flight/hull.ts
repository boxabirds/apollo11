import {cg,openHull} from '../data/cmHull.ts'
import {TAU,clamp} from './math.ts'
import {lee} from './sea.ts'

export const seaDensity=1025
type Point={x:number,y:number,z:number}
export type Swell={h:number,sx:number,sz:number,vx:number,vy:number,vz:number}
type Body=Point&{pitch:number,yaw:number,roll:number,rollRate:number,spin:number,surge:number,sink:number,sway:number,elapsed:number}
export interface Crossing{
  t:number,x:number,y:number,z:number,
  pitch:number,roll:number,yaw:number,spin:number,rollRate:number,yawRate:number,
  surge:number,sway:number,sink:number,h:number,sx:number,sz:number,vx:number,vy:number,vz:number,
  loss:number
}
export function passage(b:Body,w:Swell,yawRate:number,work:number):Crossing{
  return {t:b.elapsed,x:b.x,y:b.y,z:b.z,pitch:b.pitch,roll:b.roll,yaw:b.yaw,
    spin:b.spin,rollRate:b.rollRate,yawRate,surge:b.surge,sway:b.sway,sink:b.sink,
    h:w.h,sx:w.sx,sz:w.sz,vx:w.vx,vy:w.vy,vz:w.vz,loss:work}
}

// Same basis as the rendered capsule Y(yaw) X(roll) Z(pitch) Y(pi/2).
// The shell is a solid of revolution around A. B points to the hatch.
const dot=(v:Point,w:Point)=>v.x*w.x+v.y*w.y+v.z*w.z
export function immersion(p:Crossing){
  const cy=Math.cos(p.yaw),sy=Math.sin(p.yaw),s=Math.sin(p.pitch),c=Math.cos(p.pitch)
  const ct=Math.cos(p.roll),st=Math.sin(p.roll)
  const A={x:-cy*s+sy*st*c,y:ct*c,z:sy*s+cy*st*c}
  const B={x:cy*c+sy*st*s,y:ct*s,z:-sy*c+cy*st*s}
  const X={x:-sy*ct,y:st,z:-cy*ct}
  const N={x:-p.sx,y:1,z:-p.sz}
  const V={x:p.surge*lee.x+p.sway*lee.z-p.vx,y:p.sink-p.vy,z:p.surge*lee.z-p.sway*lee.x-p.vz}
  const W={x:cy*p.rollRate+sy*ct*p.spin,y:p.yawRate-st*p.spin,z:cy*ct*p.spin-sy*p.rollRate}
  return {A,B,X,level:p.h-p.y,an:dot(A,N),bn:dot(B,N),xn:dot(X,N),
    va:dot(A,V),vb:dot(B,V),vx:dot(X,V),wa:dot(A,W),wb:dot(B,W),wx:dot(X,W)}
}
export type Cut=ReturnType<typeof immersion>
export function firstContact(c:Pick<Cut,'an'|'bn'|'xn'>){
  // Support function along the normal to the wave tangent plane.
  const radial=Math.hypot(c.bn,c.xn)
  let y=-Infinity
  for(const [r,h] of openHull)y=Math.max(y,r*radial+cg.z*c.bn-(h-cg.y)*c.an)
  return y
}
export function approachSupport(pitch:number,sea?:Pick<Swell,'sx'|'sz'>){
  const s=Math.sin(pitch),c=Math.cos(pitch)
  const along=sea?sea.sx*lee.x+sea.sz*lee.z:0
  const across=sea?sea.sx*lee.z-sea.sz*lee.x:0
  return firstContact({an:c-s*along,bn:s+c*along,xn:across})
}

function quadrature(angular:number,ds:number){
  const result:number[]=[]
  for(let k=1;k<openHull.length;k++){
    const [r0,y0]=openHull[k-1], [r1,y1]=openHull[k]
    const arc=Math.hypot(r1-r0,y1-y0),count=Math.ceil(arc/ds)
    const nr=(y1-y0)/arc,na=(r0-r1)/arc
    for(let j=0;j<count;j++){
      const u=(j+.5)/count,r=r0+(r1-r0)*u,h=y0+(y1-y0)*u
      for(let i=0;i<angular;i++){
        const phi=(i+.5)*TAU/angular,cs=Math.cos(phi),sn=Math.sin(phi)
        result.push(r*sn,h-cg.y,r*cs-cg.z,nr*sn,na,nr*cs,
          TAU*r/ angular*arc/count,(y1-y0)/count,(r1-r0)/count,TAU*r/angular,cs,sn)
      }
    }
  }
  return Float64Array.from(result)
}
let panels:Float64Array|undefined
/** Momentum of the volume swept into the sea in one second, integrated
 * over the instantaneous wetted surface. Each patch sees V + omega × r
 * relative to the moving swell. Normal momentum is removed only on the
 * entering side. There is no suction on the ventilated, departing face.
 * The returned force and moment act on the CM. The water receives the
 * equal and opposite impulse at those same positions. */
export function waterReaction(c:Cut,q=panels??=quadrature(48,.175)){
  let fX=0,fA=0,fB=0,torque=0,power=0,volumeRate=0,area=0,massFlux=0
  const {an,bn,xn,level,vx,va,vb,wx,wa,wb}=c
  const count=level+firstContact(c)>1e-8?q.length:0
  for(let i=0;i<count;i+=12){
    const x=q[i],a=q[i+1],b=q[i+2]
    const depth=level-(a*an+b*bn+x*xn)
    if(depth<-.226)continue
    const cs=q[i+10],sn=q[i+11]
    const span=Math.abs(q[i+7]*an+q[i+8]*(cs*bn+sn*xn))+Math.abs(q[i+9]*(cs*xn-sn*bn))
    if(depth<=-.5*span)continue
    const wet=q[i+6]*(depth>=.5*span?1:clamp(.5+depth/span))
    const nx=q[i+3],na=q[i+4],nb=q[i+5]
    const v=nx*(vx+wa*b-wb*a)+na*(va+wb*x-wx*b)+nb*(vb+wx*a-wa*x)
    area+=wet
    volumeRate+=v*wet
    if(v<=0)continue
    const flux=seaDensity*v*wet
    const f=-flux*v
    fX+=f*nx;fA+=f*na;fB+=f*nb
    torque+=f*(b*na-a*nb)
    power-=f*v
    massFlux+=flux
  }
  const {A,B,X}=c
  const fx=fA*A.x+fB*B.x+fX*X.x,fy=fA*A.y+fB*B.y+fX*X.y,fz=fA*A.z+fB*B.z+fX*X.z
  return {fx,fy,fz,torque,power,volumeRate,area,massFlux}
}

