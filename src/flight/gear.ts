import g from '../data/spacecraft.json'
import {clamp,smooth} from './math.ts'

const [py,pz]=g.knee,[hy,hz]=g.trussRoot,[ty,tz]=g.trussJoint,[cy,cz]=g.clevis
const rockerLength=Math.hypot(ty-hy,tz-hz)
const linkLength=Math.hypot(cy-ty,cz-tz)
const trussZero=Math.atan2(tz-hz,ty-hy)
const linkZero=Math.atan2(cz-tz,cy-ty)
export const fullStroke=.8128
export const probeReach=g.probeDrop-.115
export const gearTime=1.46

/** The primary strut, deployment truss and pair of secondary struts
 * form a closed linkage. Solve the inboard intersection of the two
 * fixed-length links. The secondary struts share a transverse pin. */
export function linkage(spread:number) {
  const theta=g.fold*(1-clamp(spread))
  const c=Math.cos(theta),s=Math.sin(theta)
  const y=py+(cy-py)*c-(cz-pz)*s,z=pz+(cy-py)*s+(cz-pz)*c
  const u=y-hy,v=z-hz,h=Math.hypot(u,v)
  const delta=(rockerLength**2-linkLength**2+h*h)/(2*h)
  const reach=Math.sqrt(Math.max(0,rockerLength**2-delta**2))
  const jointY=hy+(u*delta-v*reach)/h,jointZ=hz+(v*delta+u*reach)/h
  const rocker=Math.atan2(jointZ-hz,jointY-hy)-trussZero
  const brace=Math.atan2(z-jointZ,y-jointY)-linkZero
  return {theta,rocker,brace,jointY,jointZ,y,z}
}

export function extension(seconds:number,k=0){
  return smooth(.04+.013*k,gearTime-.009*(3-k),seconds)
}
