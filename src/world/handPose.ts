import type {Matrix4} from 'three'
import {V} from '../gpu/geometry.ts'
import {DEG,clamp} from '../flight/math.ts'

// NTRS 19700023285, Volume II, table 4-1 (A-7L with ITMG). Bilateral
// signs here are anatomical, not rotations about a shared world axis.
// Positive roll is pronation, positive flexion folds palmward. The two
// transverse wrist rows have the same label. Use the smaller range both ways.
export const stops={
  medial:[-35*DEG,95*DEG],elbow:[0,137*DEG],roll:[-90*DEG,75*DEG],
  flexion:[-56*DEG,57*DEG],radial:[-30*DEG,30*DEG]
} as const

type Arm={k:number,arm:{upper:Matrix4,lower:Matrix4},glove:Matrix4}
const x=(m:Matrix4)=>V(1).transformDirection(m)
const y=(m:Matrix4)=>V(0,1).transformDirection(m)
const z=(m:Matrix4)=>V(0,0,1).transformDirection(m)
const asin=(v:number)=>Math.asin(clamp(v,-1,1))
/** Remove the shortest rotation from shoulder rest to humerus. Measure
 * elbow flexion in that moving plane, roll about the forearm, then the
 * two independent wrist bends. Uses only transforms, so it also tests
 * poses evaluated after a seek or with no prior animation frame. */
export function jointAngles(chest:Matrix4,{k,glove,arm:{upper,lower}}:Arm){
  const inv=chest.clone().invert(),b=inv.multiply(upper)
  const armY=y(b)
  const radial=armY.z/Math.max(.0000001,1+armY.y)
  const ref=V(-armY.x*radial,-armY.z,1-armY.z*radial)
  const fore=y(lower),normal=z(glove)
  const response=Math.atan2(-k*x(lower).dot(normal),z(lower).dot(normal))
  const roll=(response< -Math.PI*.5?response+Math.PI*2:response)-Math.PI*.5
  return {
    elevation:Math.acos(clamp(armY.y,-1,1)),
    forward:-asin(armY.z),outward:-asin(k*armY.x),
    medial:Math.atan2(k*x(b).dot(ref),z(b).dot(ref)),
    elbow:y(upper).angleTo(fore),roll,flexion:asin(fore.dot(normal)),
    radial:k*Math.atan2(fore.dot(x(glove)),fore.dot(y(glove)))
  }
}

type Axis=ReturnType<typeof V>
// Elevating the arm toward the front contributes flexion. Between
// coronal and sagittal reaches, interpolate the two limiting cosines
// over the forward component of the humeral direction.
const outwardStop=Math.cos(125*DEG),liftStop=Math.cos(170*DEG)
const lip=(outwardStop-liftStop)/Math.sin(170*DEG)
export const shoulderLimit=(forward:number)=>Math.max(liftStop,outwardStop-lip*Math.max(0,forward))
const total=165*DEG
const lateral=Math.tan(35*DEG),medial=Math.tan(5*DEG),straight=Math.cos(stops.elbow[1])

/** Circular inverse kinematics. For a fixed shoulder, elbow, transverse
 * wrist angle and flexion, rotate the forearm AND the hand around the
 * elbow–grip line. Neither endpoint moves. Each anatomical stop becomes
 *
 *      dot(rotate(q, angle, v), u) ≥ limit
 *      a cos(angle) + b sin(angle) + c ≥ 0.
 *
 * The nearest allowed angle is either zero or a boundary of one of the
 * five inequalities. Solve these intersections on the unit circle. Do
 * not project the hand alone since that would break its tool contact. */
export class Bearing{
  private readonly planes=new Float64Array(39)
  c=1
  s=0
  private a0=1
  private b0=0
  private a1=-Math.cos(total)
  private b1=Math.sin(total)
  /** How far the forearm may roll from where it was. */
  reach=total
  limitRoll(center=0,rate=total){
    this.reach=rate
    const lo=Math.max(0,center-rate),hi=Math.min(total,center+rate)
    this.a0=Math.cos(lo);this.b0=-Math.sin(lo)
    this.a1=-Math.cos(hi);this.b1=Math.sin(hi)
  }
  private readonly q=V()
  private readonly t=V()
  private readonly r=V()
  private readonly b=V()
  private readonly a=V()
  private n=0
  private turn(v:Axis,c:number,s:number){
    const q=this.q,t=this.t.crossVectors(q,v)
    const along=(1-c)*q.dot(v)
    v.multiplyScalar(c).addScaledVector(t,s).addScaledVector(q,along)
  }
  private bound(u:Axis,v:Axis,limit=0){
    const q=this.q,t=this.t.crossVectors(q,v)
    const constant=u.dot(q)*v.dot(q)
    const i=this.n
    this.planes[i]=u.dot(v)-constant
    this.planes[i+1]=u.dot(t)
    this.planes[i+2]=constant-limit
    this.n+=3
  }
  private allowed(c:number,s:number){
    const a=this.planes
    for(let i=0;i<this.n;i+=3){
      // The coronal and oblique limits are two alternatives.
      if(i===15){
        if(a[i]*c+a[i+1]*s+a[i+2]>=-1e-10){i+=3;continue}
        i+=3
      }
      if(a[i]*c+a[i+1]*s+a[i+2]<-1e-10)return false
    }
    return true
  }
  project(k:number,q:Axis,upper:Axis,forward:Axis,fore:Axis,gx:Axis,gy:Axis,gz:Axis,fz:number){
    // Remove the shoulder elevation by shortest swing. In this frame
    // the elbow hinge is fore × upper. Compare the humeral rotation
    // and the rotation about the forearm to their own fitted stops.
    const a=this.a.crossVectors(upper,forward).multiplyScalar(k)
    const u=this.b.crossVectors(gz,fore).multiplyScalar(-k)
    const az=a.dot(fore),bz=-forward.dot(fore)
    const sin=u.dot(upper),cos=gz.dot(upper)-fore.dot(upper)*fz
    if(az+lateral*bz>=0&&bz+medial*az>=0&&this.a0*sin+this.b0*cos>=0&&this.a1*sin+this.b1*cos>=0&&fore.dot(upper)>=straight)return true
    this.n=0
    this.q.copy(q).normalize()
    this.bound(upper,fore,straight)
    this.bound(this.r.copy(a).addScaledVector(forward,-lateral),fore)
    this.bound(this.r.copy(a).multiplyScalar(medial).sub(forward),fore)
    this.bound(upper,this.r.copy(gz).addScaledVector(fore,-fz).multiplyScalar(this.b0).addScaledVector(u,this.a0))
    this.bound(upper,this.r.copy(gz).addScaledVector(fore,-fz).multiplyScalar(this.b1).addScaledVector(u,this.a1))
    if(!this.closest())return false
    const {c,s}=this
    this.turn(gx,c,s)
    this.turn(gy,c,s)
    this.turn(gz,c,s)
    this.turn(fore,c,s)
    return true
  }
  private half(a:number,b:number,c:number){
    const p=this.planes,n=this.n
    p[n]=a;p[n+1]=b;p[n+2]=c
    this.n+=3
  }
  /** When the line from elbow to handle passes through the wrist,
   * changing the grip roll leaves both wrist and elbow fixed. First
   * solve the allowed range of elbow swivel about the target line.
   * X = u × N, Z = B u − A N for a point N on the elbow circle.
   * The sine and cosine of axial rotation, scaled by (1+upper.y),
   * are k(X.z−Z.x) and Z.z+X.x. */
  private shoulder(k:number,u:Axis,f:Axis,s:Axis,A:number,B:number,C:number,S:number){
    const mx=s.z+A*f.x,my=A*s.x-f.z,mz=-B*u.x
    const fx=s.x-A*f.z,fy=-f.x-A*s.z,fz=B*u.z
    const m0=k*(C*mx+S*fx),m1=k*(C*my+S*fy),mc=k*(C*mz+S*fz)
    const f0=C*fx-S*mx,f1=C*fy-S*my,fc=C*fz-S*mz
    this.n=0
    this.half(m0+lateral*f0,m1+lateral*f1,mc+lateral*fc-.000001)
    this.half(f0+medial*m0,f1+medial*m1,fc+medial*mc-.000001)
    this.half(B*f.z,B*s.z,Math.sin(47*DEG)+A*u.z-.000001)
    this.half(k*B*f.x,k*B*s.x,Math.sin(35*DEG)+k*A*u.x-.000001)
    this.half(-B*f.y,-B*s.y,-A*u.y-liftStop-.000001)
    this.half(-B*f.y,-B*s.y,-A*u.y-outwardStop-.000001)
    this.half(B*(lip*f.z-f.y),B*(lip*s.z-s.y),A*(lip*u.z-u.y)-outwardStop-.000001)
  }
  /** Instead, fix the complete glove frame and intersect all eleven
   * half-planes on the elbow circle for that wrist. This keeps a hand
   * wrapped around the shaft through a change of elbow pole. */
  grip(k:number,u:Axis,f:Axis,s:Axis,A:number,B:number,Q:number,R:number,
      gx:Axis,gy:Axis,gz:Axis,prevFlex:number,prevDev:number,rate:number){
    this.shoulder(k,u,f,s,A,B,1,0)
    const x0=f.dot(gx),x1=s.dot(gx),xc=u.dot(gx)
    const y0=f.dot(gy),y1=s.dot(gy),yc=u.dot(gy)
    const z0=f.dot(gz),z1=s.dot(gz),zc=u.dot(gz)
    const mid0=-k*z1,mid1=k*z0,cos0=Q*z0,cos1=Q*z1,cos2=-R*zc
    this.half(this.a0*mid0+this.b0*cos0,this.a0*mid1+this.b0*cos1,this.b0*cos2)
    this.half(this.a1*mid0+this.b1*cos0,this.a1*mid1+this.b1*cos1,this.b1*cos2)
    const lo=Math.max(stops.flexion[0],-prevFlex-rate)
    const hi=Math.min(stops.flexion[1],-prevFlex+rate)
    this.half(R*z0,R*z1,Q*zc-Math.sin(lo))
    this.half(-R*z0,-R*z1,Math.sin(hi)-Q*zc)
    const left=Math.tan(Math.max(stops.radial[0],prevDev-rate))
    const right=Math.tan(Math.min(stops.radial[1],prevDev+rate))
    this.half(R*(x0-left*y0),R*(x1-left*y1),Q*(xc-left*yc))
    this.half(R*(right*y0-x0),R*(right*y1-x1),Q*(right*yc-xc))
    if(this.allowed(1,0)){this.c=1;this.s=0;return true}
    return this.closest()
  }
  swivel(k:number,u:Axis,f:Axis,s:Axis,A:number,B:number,C=1,S=0,idealC=1,idealS=0){
    this.shoulder(k,u,f,s,A,B,C,S)
    if(this.allowed(idealC,idealS)){this.c=idealC;this.s=idealS;return true}
    return this.closest(idealC,idealS)
  }
  private closest(idealC=1,idealS=0){
    const p=this.planes
    let co=-2,si=0,best=-2
    for(let i=0;i<this.n;i+=3){
      const x=p[i],y=p[i+1],d=-p[i+2]
      const l=x*x+y*y
      if(l<1e-18||l<d*d){
        if(d>1e-12&&i!==15&&i!==18)return false
        continue
      }
      const center=d/l,r=Math.sqrt(l-d*d)/l
      const c1=x*center-y*r,s1=y*center+x*r
      const dot1=idealC*c1+idealS*s1
      if(dot1>best&&this.allowed(c1,s1)){co=c1;si=s1;best=dot1}
      const c2=x*center+y*r,s2=y*center-x*r
      const dot2=idealC*c2+idealS*s2
      if(dot2>best&&this.allowed(c2,s2)){co=c2;si=s2;best=dot2}
    }
    if(co< -1.5)return false
    this.c=co
    this.s=si
    return true
  }
}
