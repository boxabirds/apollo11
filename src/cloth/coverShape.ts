import {Matrix4,Vector3,Quaternion} from 'three'
import patterns from '../data/garments.json' with {type:'json'}
import {body} from '../flight/locomotion.ts'
import {clamp,smooth,interpolate,mix} from '../flight/math.ts'
import {type ArmPattern,thermalPattern,seat,waist,columns,arches,armRows,legRows,hipWidth,azimuth,inseamAngle} from './suitPattern.ts'

export type CoverRig={chest:Matrix4,pelvis:Matrix4,limbs:Array<{arm:Link,leg:Link}>}
type Link={upper:Matrix4,flex:number}

const signed=(v:number,n:number)=>Math.sign(v)*Math.abs(v)**n
const shape=thermalPattern()
const hipJoin=9
const sleeveJoin=9
const armLength=body.humerus+body.forearm
const legLength=body.thigh+body.shin
const xz=(i:number,a:number,t:number)=>{
  const x=Math.sin(a),z=Math.cos(a)
  const crease=Math.sin(38*t+1.36*x+.81*z+.64*Math.sin(2*a+7.3*t)+.45*Math.cos(5*a-7*t)+i)
  const diagonal=Math.cos(74*t+1.72*Math.sin(3*a-18*t)+x*1.4)
  return {x,z,loft:.0072*crease+.0038*diagonal+.0025*Math.cos(8*a-t*37),wave:Math.sin(4*a+t*62+i+2*Math.cos(a*2-3*t))}
}
const woven=(a:number,s:number,r:number,t:number)=>{
  const p=xz(r,a,t)
  return {...p,s,base:r}
}
const source=(arm:boolean)=>{
  const profile=arm?patterns.arm:patterns.leg
  const s=profile.map(p=>p[0]),r=profile.map(p=>p[1])
  return (d:number)=>interpolate(d,s,r)
}
const radiusA=source(true),radiusL=source(false)
const torso=shape.coat.map((ring,j)=>ring.map((_,i)=>{
  const a=azimuth(i,columns),t=j/waist
  const {x,z,loft,wave}=xz(0,a,t)
  const y=j===0?.5945:j===1?.589:j===2?.579:.564-.0212*(j-3)
  const neck=smooth(5,0,j),low=smooth(.291,.109,y)
  const extra=.008*smooth(1,4,j)+loft*(1-neck)
  const width=mix(.237+.005*Math.sin(3.19*t)+extra,.137,neck)
  const depth=mix(.178+extra,.137,neck)
  // Back closure cover and the piping either side of the slider.
  const flap=z<0?smooth(.248,.161,Math.abs(x))*smooth(.6,.41,y):0
  const px=width*signed(x,.74+.18*neck)
  const pz=depth*signed(z,.717+.17*neck)-.009*flap
  return {x,z,y,px,pz,wave,loft,low,c:Math.abs(z)**2.28,
    hipX:.229*signed(x,.72),hipZ:signed(z,.78),
    legAngle:Math.sign(z)*1.015,neck}
}))
const sleeve=shape.limb[0].arm.map((row,j)=>row.map((_,i)=>{
  const a=azimuth(i,row.length)
  const d=j*armLength/armRows
  return woven(a,d,radiusA(d),j/armRows)
}))
const trousers=shape.limb[0].leg.map((row,j)=>row.map((_,i)=>{
  const a=inseamAngle(i)
  const d=j*legLength/legRows
  return woven(a,d,radiusL(d),j/legRows)
}))

type Samples=Float32Array
function set(p:Samples,i:number,x:number,y:number,z:number,m?:Matrix4){
  const n=3*i
  if(!m){p[n]=x;p[n+1]=y;p[n+2]=z;return}
  const e=m.elements
  p[n]=e[0]*x+e[4]*y+e[8]*z+e[12]
  p[n+1]=e[1]*x+e[5]*y+e[9]*z+e[13]
  p[n+2]=e[2]*x+e[6]*y+e[10]*z+e[14]
}
function bend(u:number,d:number,length:number,angle:number){
  // Quadratic fillet through the instantaneous pressure-joint centre.
  const t=clamp(.5+(u-length)/(.5e-9+2*d))
  const arc=u>length+d?u-length:t*t*d
  const c=Math.cos(angle),s=Math.sin(angle)
  const ny=1-t+t*c,nz=t*s
  const inv=1/Math.sqrt(ny*ny+nz*nz)
  return {y:-u+arc*(1-c),z:-arc*s,c:ny*inv,s:nz*inv,stretch:4*t*(1-t)*(1-c)}
}

function trunk(p:Samples,pelvis:Matrix4,turn:number){
  const m=pelvis.elements
  for(let j=0;j<=seat;j++){
    const r=shape.coat[j]
    for(let i=0;i<columns;i++){
      const id=r[i]
      if(id<0)continue
      const {px,pz,y,x,z,low,loft,wave,c,legAngle,hipX,hipZ}=torso[j][i]
      if(j<=waist){
        const y0=y+.002*wave*smooth(2,4,j)
        set(p,id,px+low*(m[0]*px+m[4]*y0+m[8]*pz+m[12]-px),
          y0+low*(m[1]*px+m[5]*y0+m[9]*pz+m[13]-y0),pz+low*(m[2]*px+m[6]*y0+m[10]*pz+m[14]-pz))
      }else{
        // The lower back pays cloth out round the sitting surface. The
        // front gathers above the thighs instead of winding up a sleeve.
        const v=(j-waist)/(seat-waist)
        const ang=mix(2.08*Math.sign(z),legAngle+mix(.42,.715,smooth(.1,-.96,z))*turn,v)
        const round=.192-.022*v+.42*loft
        const h=mix(.0976,-.028,v)*(1-c)-c*round*Math.cos(ang)
        const d=round*Math.sin(ang)*hipZ*Math.sign(z)
        set(p,id,mix(px,hipX,v)+loft*.3*x,h+.0023*wave,d,pelvis)
      }
    }
  }
  // Common arc between the two fork points. Both leg edges use these
  // very same indices, including when one hip is flexed independently.
  for(let i=1;i<arches;i++){
    const angle=mix(-1.015+.715*turn,1.015+.42*turn,i/arches)
    set(p,shape.saddle[i],0,-.17*Math.cos(angle),.17*Math.sin(angle),pelvis)
  }
  // Tailor the rectangular cuts round the pressure bearing. Preserve the
  // same boundary order on both sides so each armhole has one winding.
  for(const {side:k,arm} of shape.limb)for(let i=0;i<arm[0].length;i++){
    const {x,z}=sleeve[0][i]
    set(p,arm[0][i],k*(.228-.026*z*z-.018*Math.max(0,k*x)),.457+k*x*.119,.146*z-.009)
  }
}

function leg(p:Samples,side:ArmPattern,m:Matrix4,flex:number){
  const {leg,side:k}=side
  const end=leg[hipJoin]
  for(let j=hipJoin;j<=legRows;j++){
    const ring=leg[j],src=trousers[j],s=src[0].s
    const axis=bend(s,.136,body.thigh,flex)
    const roll=smooth(.784,.706,s)
    for(let i=0;i<hipWidth;i++){
      const {x,z,base,loft,wave}=src[i]
      const radius=base+.003+roll*(.008+loft)
      const puff=axis.stretch*(.0148+.009*wave)
      const rx=radius+puff*(1-.66*Math.abs(z))
      const rz=radius+puff*z
      set(p,ring[i],k*rx*x,axis.y-rz*z*axis.s,axis.z+rz*z*axis.c,m)
    }
  }
  // A shaped side gore, following waist and thigh tangents. The inseam
  // uses the saddle tangent instead of folding a cap inside the body.
  for(let i=0;i<hipWidth;i++){
    const a=leg[0][i]*3,b=end[i]*3
    const center=i>20
    const q=center?a:shape.coat[seat-1][(20+k*i+columns)%columns]*3
    const v=trousers[0][i]
    const e=m.elements
    for(let j=1;j<hipJoin;j++){
      const t=j/hipJoin,first=(1-t)*(1-t)*t,last=t*t*(t-1)
      const fold=trousers[j][i].loft*4*(1-t)*t
      const slot=leg[j][i]*3
      for(let n=0;n<3;n++){
        const top=center?-.058*e[4+n]:clamp(5.1*(p[a+n]-p[q+n]),-.158,.158)
        const down=-.181*e[4+n]
        const normal=k*v.x*e[n]+v.z*e[8+n]
        p[slot+n]=mix(p[a+n],p[b+n],t*t*(3-2*t))+first*top+last*down+fold*normal
      }
    }
  }
  // The empty sewn left pocket and the right access flap lie on top
  // of the moving thigh. Raise the bound perimeter, then allow the
  // middle of the pocket to stand proud. The full sampler pocket
  // bears against this surface when it is fitted.
  const a=m.elements
  for(let j=4;j<=15;j++)for(let i=0;i<=13;i++){
    const q=i/hipWidth,h=trousers[j][i].s
    const dx=k>0?Math.abs(q-.305)*.769:Math.abs(q-.133)*.751
    const dy=k>0?Math.abs(h-.214):Math.abs(h-.238)
    const seam=k>0?Math.min(.09-dx,.109-dy):.073-Math.max(dx,dy)
    if(seam<-.017)continue
    const {wave,x,z}=trousers[j][i]
    const fill=k>0?.012+.005*wave:.006
    const relief=fill*smooth(-.017,.016,seam)+.003*smooth(.02,0,Math.abs(seam))
    const n=3*leg[j][i]
    for(let axis=0;axis<3;axis++)p[n+axis]+=relief*(x*k*a[axis]+z*a[axis+8])
  }
}

// Compression between the bladders of the two upper legs. A cloth
// particle cannot be inside the opposite thigh's half of the joint.
function split(p:Samples,k:ArmPattern,m:Matrix4,other:Matrix4){
  const a=m.elements,b=other.elements
  for(let row=1;row<=19;row++){
    for(const id of k.leg[row]){
      const i=id*3,x=p[i],y=p[i+1],z=p[i+2]
      const ax=x-a[12],ay=y-a[13],az=z-a[14]
      const bx=x-b[12],by=y-b[13],bz=z-b[14]
      const u=clamp(ax*a[4]+ay*a[5]+az*a[6],-body.thigh,0)
      const v=clamp(bx*b[4]+by*b[5]+bz*b[6],-body.thigh,0)
      const dx=a[12]+u*a[4]-b[12]-v*b[4]
      const dy=a[13]+u*a[5]-b[13]-v*b[5]
      const dz=a[14]+u*a[6]-b[14]-v*b[6]
      const r=dx*dx+dy*dy+dz*dz
      if(r<.0001)continue
      const d=(dx*(bx-v*b[4])+dy*(by-v*b[5])+dz*(bz-v*b[6]))/r-.5
      if(d>.074)continue
      const required=.012+.004*Math.abs(row-1)*.1
      const push=(required-d)*smooth(.16,5.5,row)
      if(push>0){p[i]+=push*dx;p[i+1]+=push*dy;p[i+2]+=push*dz}
    }
  }
}

// Upper-arm textile can turn on the rotary restraint. Transport the
// pattern from the chest to the arm by the shortest swing, independent
// of elbow roll. This keeps the seam stationary as the forearm pronates.
function arm(p:Samples,side:ArmPattern,m:Matrix4,flex:number,eva:boolean,free?:Samples){
  const {arm,side:k}=side
  const e=m.elements
  const dir=new Vector3(-e[4],-e[5],-e[6])
  const q=new Quaternion().setFromUnitVectors(new Vector3(k,0,0),dir)
  const top=new Vector3(0,k,0).applyQuaternion(q)
  const c0=top.x*e[0]+top.y*e[1]+top.z*e[2]
  const s0=top.x*e[8]+top.y*e[9]+top.z*e[10]
  // The armpit follows the jacket's rounded side before it clears the
  // strap. The freedom of the wrist is set by the inside of the gauntlet.
  for(let j=sleeveJoin;j<=armRows;j++){
    const row=arm[j],src=sleeve[j]
    const s=src[0].s
    const axis=bend(s,.107,body.humerus,flex)
    const cap=eva?.0545+.012*smooth(.002,.11,armLength-s)+.052*smooth(.128,.166,armLength-s):1
    for(let i=0;i<row.length;i++){
      const a=src[i],id=row[i]
      const x=a.x*c0-a.z*s0,z=a.z*c0+a.x*s0
      const radius=Math.min(a.base+.011+a.loft,cap)
      const puff=axis.stretch*(.013+.008*a.wave)
      const rx=radius+puff*(1-.63*Math.abs(z))
      const rz=radius-puff*z
      set(p,id,rx*x,axis.y-rz*z*axis.s,axis.z+rz*z*axis.c,m)
      if(free)copy(free,p,id)
      compress(p,id,s)
    }
  }
  // Rounded sleeve head and underarm gusset. Tangent at the seam is
  // lateral. At the biceps the same curve follows the moving arm.
  // Under a hanging arm there is no room to leave sideways: the gusset would come back over
  // itself and show its inside. There it goes down along the arm, and a little in.
  const hangs=smooth(.5,.95,e[5]),tuck=1.3
  const end=arm[sleeveJoin]
  for(let j=1;j<sleeveJoin;j++){
    const t=j/sleeveJoin,r=arm[j],u=t*t*(3-2*t)
    for(let i=0;i<r.length;i++){
      const a=arm[0][i*(36/r.length)]*3
      const b=end[Math.floor(i*18/r.length)]*3
      const next=end[(1+Math.floor(i*18/r.length))%18]*3
      const odd=r.length===36&&i%2
      const push=.258+.085*sleeve[j][i].x*k
      const slot=r[i]*3
      const guide=sleeve[j][i],tucked=tuck*hangs*smooth(1.1,.2,sleeve[0][i*(36/r.length)].x*k)
      const fold=guide.loft*4.44*t*(1-t)
      for(let n=0;n<3;n++){
        const near=push*mix(n===0?k:0,-e[4+n],tucked)
        const far=-.154*e[4+n]
        const dest=odd?.5*(p[b+n]+p[next+n]):p[b+n]
        const nearRad=n===1?k*guide.x:n===2?guide.z:0
        const farRad=(guide.x*c0-guide.z*s0)*e[n]+(guide.z*c0+guide.x*s0)*e[n+8]
        p[slot+n]=mix(p[a+n],dest,u)+t*(1-t)*((1-t)*near-t*far)+fold*mix(nearRad,farRad,t)
      }
      if(free)copy(free,p,r[i])
      compress(p,r[i],t*.151)
    }
  }
}

function copy(dest:Samples,src:Samples,id:number){
  const j=3*id
  dest[j]=src[j];dest[j+1]=src[j+1];dest[j+2]=src[j+2]
}

function compress(p:Samples,id:number,s:number,support?:Samples){
  if(s>.43)return
  const i=3*id,x=p[i],z=p[i+2],y=p[i+1]
  if(Math.abs(x)>.284||Math.abs(z)>.223||y<.043||y>.58)return
  const X=x/.264,Y=Math.sign(y-.33)*Math.max(0,Math.abs(y-.33)-.154)/.127,Z=z/.203
  const a=X*Math.abs(X),b=Y*Math.abs(Y),d=Z*Math.abs(Z)
  const r=a*X+b*Y+d*Z
  if(r>=1.154||r<1e-9)return
  const gx=a/.264,gy=b/.127,gz=d/.203
  const length=Math.sqrt(gx*gx+gy*gy+gz*gz)
  const radius=Math.cbrt(r),margin=(1-radius)*radius*radius/length
  const ease=Math.max(0,.009-Math.abs(margin))
  const normal=Math.max(0,margin)+ease*ease/.036
  const gain=smooth(0,.084,s)*smooth(.431,.382,s)
  let push=normal/Math.sqrt(Math.sqrt(1+(normal/.092)**4))
  if(support){
    // Only remove the inward component of the simulated loft.
    // Moving the restrained edge twice would break the seam.
    const inward=((support[i]-x)*gx+(support[i+1]-y)*gy+(support[i+2]-z)*gz)/length
    if(inward<=0)return
    push=Math.min(push,inward)
  }
  const scale=push*gain/length
  p[i]+=gx*scale;p[i+1]+=gy*scale;p[i+2]+=gz*scale
}

// At the end of a solve the moving sleeve can approach the jacket
// even with a clear restraint, particularly with a bent elbow. Keep
// this unilateral stop separate from the fixed neutral seam lengths.
export function sleeves(p:Samples,support:Samples){
  for(const {arm} of shape.limb){
    for(let row=1;row<=22;row++){
      const s=armLength*row/armRows
      for(const id of arm[row])compress(p,id,s,support)
    }
  }
}

// The two facing layers between the legs share the saddle seam. Its
// sides have a finite folded thickness while the material is compressed.
export function inside(p:Samples,pelvis:Matrix4){
  const a=pelvis.elements
  for(const {side:k,leg} of shape.limb){
    for(let j=1;j<=10;j++)for(let i=19;i<=29;i++){
      const w=i%hipWidth,id=leg[j][w]*3
      const x=p[id]-a[12],y=p[id+1]-a[13],z=p[id+2]-a[14]
      const current=k*(x*a[0]+y*a[1]+z*a[2])
      const crease=Math.abs(i-24)>.3?smooth(1.75,4.85,Math.abs(i-24)):0
      const floor=(.006+.016*crease)*smooth(0,2.6,j)
      const gap=floor-current
      const soft=Math.max(0,.011-Math.abs(gap))
      const push=k*(Math.max(0,gap)+soft*soft/.044)*smooth(11,4,j)
      p[id]+=a[0]*push;p[id+1]+=a[1]*push;p[id+2]+=a[2]*push
    }
  }
}

export function reference(p:Samples,rig:CoverRig,eva:boolean,free?:Samples){
  const local=rig.chest.clone().invert()
  const pelvis=local.clone().multiply(rig.pelvis)
  const joints=rig.limbs.map(l=>({thigh:local.clone().multiply(l.leg.upper),arm:local.clone().multiply(l.arm.upper)}))
  const m=rig.pelvis.clone().invert()
  const mean=new Vector3()
  for(const l of rig.limbs){
    const d=m.clone().multiply(l.leg.upper).elements
    mean.y-=d[5];mean.z-=d[6]
  }
  const turn=clamp(Math.atan2(mean.z,-mean.y),-.43,1.86)
  trunk(p,pelvis,turn)
  for(let j=0;j<2;j++){
    arm(p,shape.limb[j],joints[j].arm,rig.limbs[j].arm.flex,eva,free)
    leg(p,shape.limb[j],joints[j].thigh,rig.limbs[j].leg.flex)
  }
  split(p,shape.limb[0],joints[0].thigh,joints[1].thigh)
  split(p,shape.limb[1],joints[1].thigh,joints[0].thigh)
  inside(p,pelvis)
}
