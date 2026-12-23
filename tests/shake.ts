import {Vector3} from 'three'

// Motion that a man in a pressure suit cannot make. A quadratic fitted to a
// quarter of a second either side follows any real reach, step or stop.
// What is left over is shake (m).
export type Track={wall:number[],p:Vector3[]}
export type Measure={shake:number,
  /** Turned back within a frame, after and before a visible move. */
  reversal:boolean,
  /** Changed speed in one frame by more than a man's muscles could. */
  jump:boolean,speed:number,change:number}
const half=.085 // s either side of the frame
const seen=.001 // m in one frame: about a pixel in a close shot
const kick=60 // m/s²: a hammer blow is about this, a reach is a tenth of it
export function shake({wall,p}:Track):Measure[]{
  const out:Measure[]=[],a=new Vector3(),b=new Vector3(),fit=new Vector3()
  for(let i=0;i<p.length;i++){
    let lo=i,hi=i
    while(lo>0&&wall[i]-wall[lo-1]<half)lo--
    while(hi<p.length-1&&wall[hi+1]-wall[i]<half)hi++
    // Value at the centre of a least-squares parabola.
    let s0=0,s1=0,s2=0,s3=0,s4=0
    for(let j=lo;j<=hi;j++){const x=wall[j]-wall[i],q=x*x;s0++;s1+=x;s2+=q;s3+=q*x;s4+=q*q}
    const c0=s2*s4-s3*s3,c1=s2*s3-s1*s4,c2=s1*s3-s2*s2,det=s0*c0+s1*c1+s2*c2
    let left=0
    if(hi-lo>=5&&lo<i&&hi>i&&Math.abs(det)>1e-24){
      fit.setScalar(0)
      for(let j=lo;j<=hi;j++){const x=wall[j]-wall[i];fit.addScaledVector(p[j],(c0+c1*x+c2*x*x)/det)}
      left=fit.distanceTo(p[i])
    }
    let reversal=false,jump=false,speed=0,change=0
    if(i>0&&i<p.length-1){
      a.subVectors(p[i],p[i-1]);b.subVectors(p[i+1],p[i])
      const before=wall[i]-wall[i-1],after=wall[i+1]-wall[i]
      reversal=a.length()>seen&&b.length()>seen&&a.dot(b)<-.3*a.length()*b.length()
      a.divideScalar(before);b.divideScalar(after)
      speed=b.length()
      change=b.sub(a).length()
      jump=change/Math.max(before,after)>kick
    }
    out.push({shake:left,reversal,jump,speed,change})
  }
  return out
}
