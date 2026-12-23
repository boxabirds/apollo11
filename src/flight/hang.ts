import {DEG,G0,TAU,clamp,smooth} from './math.ts'
import {cg} from '../data/cmHull.ts'
import {LB} from './transfer.ts'
import {lee} from './sea.ts'
import {canopy,drogueArea,mainsArea,recoveryAir,surfaceWind,trimCoefficients,type LocalMotion} from './entryMotion.ts'
import {cloth,drogueLines,drogueRadius,drogueRiser,mainLines,mainRadius,mainRiser,riserHeight,riserOffset,poleLength,fullSpan,spring,damper} from './cluster.ts'

// The command module as a weight on its lines. The hull turns freely and swings
// sideways, and every canopy moves in three directions, by gravity, drag, line
// tension and the wind. The hull's height and mean path stay with entryMotion.ts,
// which has the same drag area and mass: all is measured from that slowing frame.
// Plain numbers, so that checkpoints, replays and flotation.ts can take them over.

// Moments of inertia at landing and at drogue deployment, mission report table A-I,
// slug ft^2. Our X, Y, Z are its Y, X and -Z.
const slugFt2=1.355818
const inertiaLanding=[4670,5866,4336].map(x=>x*slugFt2)
const inertiaDrogue=[5133,6066,4690].map(x=>x*slugFt2)
const hullArea=Math.PI*(154*.0254/2)**2 // m^2, as in entryMotion.ts
const hullSize=154*.0254 // m
/** From the centre of mass to the fitting that carries all risers. A capsule that
 * hangs still leans by atan(z/y)=26.8 degrees. The mains "held the command module at
 * 27.5 degrees" (Smithsonian, Parachute, Main, Apollo 11, A19700201000). */
export const fitting={y:riserHeight-cg.y,z:riserOffset-cg.z} as const
export const hangAngle=Math.atan2(fitting.z,fitting.y)

// Side force of a canopy whose lines stand at an angle to the air. NASA CFD of the
// Apollo mains (Roithmayr et al., NTRS 20200002641, fig. 1): about none within 10
// degrees, then restoring. Table 3 there takes slopes of 0.3 to 0.85 per radian at an
// axial coefficient of 0.85. Here it is a share of the axial force. A reefed canopy is a
// narrow bag that does not glide: its free angle is taken as smaller in the same measure.
const freeAngle=[3*DEG,10*DEG] // drogue (an estimate), main
const sideSlope=.7 // per radian
const sideMost=.6
const sideNear=.06 // per radian, inside the free angle (estimate)
const cable=60000,cableDamp=900 // N/m, N s/m, the drogue risers and lines (estimate)
/** One drogue with its lines and riser, kg: half of both, table A-I, from vehicleMass(). */
export const drogueMass=.5*(90.4*LB)
// Share of the steel riser and its cut end, which trail below a released drogue (estimate).
const riserShare=.4
// A canopy that is pushed in resists with its own pressure over its half circumference.
const pressDamp=.35 // of critical (estimate)
// Close canopies also drive each other away before they touch: the proximity force
// that Orion's flights needed to explain their "flyout" (NTRS 20170003948, p. 13-14).
// It gives no figures. These estimates let the mains rest just clear of each other.
const nearPush=.06 // share of one canopy's drag, at contact
const nearReach=.2 // of a diameter, where the push has fallen to 1/e
// The hull turns in air: a trim moment and the losses of the harness (estimates).
const trimMoment=.05 // per radian of angle, on area and diameter
const swingLoss=[.36,.2] // share of critical damping under drogues and mains
// The pilot parachutes, 7.2 ft across, pull each main out of its bag and stay on its
// crown. Drag coefficient .55 as for the ribbon drogue in NTRS 19670023693. Part of
// the pull reaches the hull through the lines that are being stripped (estimate).
const pilotArea=.55*Math.PI*(7.2*.3048/2)**2 // m^2
const stripped=.5
const twistArm=[.12,.36] // m, how strongly the two harness legs resist a twist
const twistLoss=.45

// The air: the trade wind is not smooth. A frozen field of eddies through which the
// canopies fall (Taylor's hypothesis). Each eddy blows across its own direction, so
// that the air neither piles up nor thins out. Strengths are estimates: a tenth of
// the 18 knots at the surface, less above the clouds.
const gustLow=.92,gustHigh=.45 // m/s rms
const eddies=[[160,.9],[97,1],[63,1],[41,.9],[29,.75],[19,.6],[13,.45]] as const // length in m, weight
const gusts=(()=>{
  const norm=Math.sqrt(2/eddies.reduce((s,e)=>s+e[1]**2,0))
  return eddies.map(([length,weight],i)=>{
    const up=2*((i*.618034+.31)%1)-1,a=i*2.39996,flat=Math.sqrt(1-up*up),k=TAU/length
    const x=flat*Math.cos(a),y=up,z=flat*Math.sin(a),b=i*1.7+.4
    // Two directions across the way of the eddy, mixed.
    const ux=-Math.sin(a),uz=Math.cos(a),vx=y*uz,vy=z*ux-x*uz,vz=-y*ux
    const c=Math.cos(b)*weight*norm,s=Math.sin(b)*weight*norm
    return [k*x,k*y,k*z,ux*c+vx*s,vy*s,uz*c+vz*s,i*4.1+.7]
  })
})()
const gust=[0,0,0]
function blow(x:number,y:number,z:number,strength:number){
  gust[0]=gust[1]=gust[2]=0
  for(const e of gusts){
    const w=strength*Math.sin(e[0]*x+e[1]*y+e[2]*z+e[6])
    gust[0]+=w*e[3];gust[1]+=w*e[4];gust[2]+=w*e[5]
  }
}

/** A canopy: the middle of its skirt from the centre of mass, and its velocity in the falling frame. */
export interface Hung{x:number,y:number,z:number,vx:number,vy:number,vz:number,tension:number}
/** A released drogue: its canopy and the cut end of its riser, from the centre of mass, with their speeds. */
export interface Cut{top:number[],topV:number[],end:number[],endV:number[]}
export interface Hang{
  main:boolean
  /** Attitude, body to world, x y z w. */
  q:number[]
  /** Turning, rad/s, world. */
  w:number[]
  /** Swing of the centre of mass across the mean path: metres and m/s. */
  x:number,z:number,vx:number,vz:number
  chutes:Hung[]
  /** The drogues since they were cut. */
  cut:Cut[]
  /** Metres fallen through the eddies. How far the cluster has turned. */
  fallen:number,turned:number
  /** Air velocity of the mean path at the last step. */
  air:number[]
}

const paidOut=[.58,1.39],stagger=[.043,.083] // s, line stretch and the gap between two canopies
const bearing=(main:boolean,i:number)=>TAU*i/(main?3:2)+(main?-1.33:.52)
const fan=.12 // rad, how far the bags leave the axis as they are pulled out (estimate)
/** Time since canopy i was fired. */
const since=(main:boolean,i:number,t:number)=>t-i*stagger[+main]
export const openness=(main:boolean,t:number)=>Math.sqrt(canopy(t,main))
/** From the fitting to the middle of the skirt, with lines of a fixed length. */
export function reachOf(main:boolean,open:number){
  const lines=main?mainLines:drogueLines,r=(main?mainRadius:drogueRadius)*open
  return (main?mainRiser:drogueRiser)+Math.sqrt(lines*lines-r*r)
}

/** Side force as a share of the axial force, for lines at an angle to the air. */
const sideShare=(main:boolean,angle:number,open:number)=>
  Math.min(sideMost,sideNear*angle+sideSlope*Math.max(0,angle-freeAngle[+main]*open))
/** Upward share of a canopy's force when full canopies stand side by side. The drag area
 * in entryMotion.ts is that of the cluster, straight up: along the lines it is more. */
function upright(main:boolean,open:number){
  const lean=Math.asin((main?2/Math.sqrt(3)*mainRadius:drogueRadius)*open/reachOf(main,open))
  return Math.cos(lean)+sideShare(main,lean,open)*Math.sin(lean)
}

/** Air velocity along our axes. x runs along the final ground track. */
export function airVelocity(p:LocalMotion,track:number,out:number[]=[0,0,0]){
  const wind=surfaceWind(p.h),n=p.n-wind.n,e=p.e-wind.e
  const c=Math.cos(track),s=Math.sin(track)
  out[0]=c*n+s*e;out[1]=p.u;out[2]=c*e-s*n
  return out
}
export function turned(q:readonly number[],x:number,y:number,z:number,out:number[]){
  const [a,b,c,w]=q
  const tx=2*(b*z-c*y),ty=2*(c*x-a*z),tz=2*(a*y-b*x)
  out[0]=x+w*tx+b*tz-c*ty;out[1]=y+w*ty+c*tx-a*tz;out[2]=z+w*tz+a*ty-b*tx
  return out
}
/** The quaternion of three axes given as columns. */
function fromAxes(x:readonly number[],y:readonly number[],z:readonly number[]){
  const t=x[0]+y[1]+z[2]
  const q=t>0?[y[2]-z[1],z[0]-x[2],x[1]-y[0],1+t]:
    x[0]>y[1]&&x[0]>z[2]?[1+x[0]-y[1]-z[2],y[0]+x[1],z[0]+x[2],y[2]-z[1]]:
    y[1]>z[2]?[y[0]+x[1],1+y[1]-x[0]-z[2],z[1]+y[2],z[0]-x[2]]:
    [z[0]+x[2],z[1]+y[2],1+z[2]-x[0]-y[1],x[1]-y[0]]
  const l=Math.hypot(...q)
  return q.map(v=>v/l)
}
// Attitude in the terms of flotation.ts: Y(yaw) X(roll) Z(pitch) Y(90 degrees).
const ax=[0,0,0],ay=[0,0,0],az=[0,0,0]
export function attitudeOf(h:Pick<Hang,'q'|'w'>){
  turned(h.q,1,0,0,ax);turned(h.q,0,1,0,ay);turned(h.q,0,0,1,az)
  const roll=Math.asin(clamp(ax[1],-1,1)),yaw=Math.atan2(-ax[0],-ax[2]),pitch=Math.atan2(az[1],ay[1])
  const c=Math.cos(yaw),s=Math.sin(yaw),[wx,wy,wz]=h.w
  const spin=(s*wx+c*wz)/Math.max(.05,Math.cos(roll))
  return {pitch,roll,yaw,spin,rollRate:c*wx-s*wz,yawRate:wy+Math.sin(roll)*spin}
}
export function attitude(yaw:number,roll:number,pitch:number){
  const cy=Math.cos(yaw),sy=Math.sin(yaw),s=Math.sin(pitch),c=Math.cos(pitch),ct=Math.cos(roll),st=Math.sin(roll)
  return fromAxes([-sy*ct,st,-cy*ct],[-cy*s+sy*st*c,ct*c,sy*s+cy*st*c],[cy*c+sy*st*s,ct*s,-sy*c+cy*st*s])
}
/** The hatch faces the wind and the toe points downwind. How Columbia faced was not recorded,
 * but this is the attitude "most sensitive to overturning" (NASA TN D-7081, p. 5): in its
 * figure 5, 18 knots overturns her when the toe is within about 75 degrees of it. She did. */
const facing=Math.atan2(-lee.x,-lee.z)

function spread(h:Hang,i:number,up:readonly number[],t:number){
  // Before the lines are taut the bag flies straight behind, a little to its own side.
  turned(h.q,0,fitting.y,fitting.z,arm)
  const a=bearing(h.main,i),l=reachOf(h.main,openness(h.main,t))
  const x=up[0]+fan*Math.sin(a),y=up[1],z=up[2]+fan*Math.cos(a),k=l/Math.hypot(x,y,z)
  const c=h.chutes[i]
  c.x=arm[0]+k*x;c.y=arm[1]+k*y;c.z=arm[2]+k*z
  c.vx=h.vx+h.w[1]*arm[2]-h.w[2]*arm[1];c.vy=h.w[2]*arm[0]-h.w[0]*arm[2];c.vz=h.vz+h.w[0]*arm[1]-h.w[1]*arm[0]
  c.tension=0
}
const blank=():Hung=>({x:0,y:0,z:0,vx:0,vy:0,vz:0,tension:0})
export interface Falling{nav:LocalMotion,track:number,heading:number,alpha:number,bank:number,gamma:number,mass:number,drogue:number,mains:number,mach:number,hang?:Hang}
/** The trimmed attitude that the capsule has when the drogues are fired. */
function trimmed(s:Falling){
  const course=s.heading-s.track,a=(180-s.alpha)*DEG,bank=s.bank*DEG
  const cc=Math.cos(course),sc=Math.sin(course),level=Math.cos(s.gamma)
  const v=[cc*level,Math.sin(s.gamma),sc*level],left=[sc,0,-cc]
  const up=[v[1]*left[2]-v[2]*left[1],v[2]*left[0]-v[0]*left[2],v[0]*left[1]-v[1]*left[0]]
  const lift=up.map((u,i)=>u*Math.cos(bank)+left[i]*Math.sin(bank))
  const y=v.map((u,i)=>-u*Math.cos(a)+lift[i]*Math.sin(a))
  const z=v.map((u,i)=>u*Math.sin(a)+lift[i]*Math.cos(a))
  return fromAxes([y[1]*z[2]-y[2]*z[1],y[2]*z[0]-y[0]*z[2],y[0]*z[1]-y[1]*z[0]],y,z)
}
function begin(s:Falling):Hang{
  const main=s.mains>=0,air=airVelocity(s.nav,s.track),h:Hang={main,q:[0,0,0,1],w:[0,0,0],x:0,z:0,vx:0,vz:0,
    chutes:Array.from({length:main?3:2},blank),cut:[],fallen:0,turned:0,air}
  const t=main?s.mains:s.drogue
  // A flight that starts, or was saved, below the first line stretch hangs still.
  const still=t>paidOut[+main]||main
  h.q=still?attitude(Math.atan2(lee.z,-lee.x),0,hangAngle):trimmed(s)
  const v=Math.max(.01,Math.hypot(...air)),up=air.map(u=>-u/v)
  const open=openness(main,t),r=main?1.02*mainRadius*open/Math.cos(30*DEG):drogueRadius*open
  h.chutes.forEach((c,i)=>{
    if(!still){spread(h,i,up,t);return}
    turned(h.q,0,fitting.y,fitting.z,arm)
    const l=reachOf(main,open),a=bearing(main,i),y=Math.sqrt(l*l-r*r)
    c.x=arm[0]+r*Math.sin(a);c.y=arm[1]+y;c.z=arm[2]+r*Math.cos(a)
  })
  return h
}

const arm=[0,0,0],trim=[0,0,0],hatch=[0,0,0],force=[0,0,0],moment=[0,0,0],speed=[0,0,0],flow=[0,0,0]
const push:number[][]=[[0,0,0],[0,0,0],[0,0,0]]
const finest=1/240 // s. The drogue lines ring at about 8 Hz.
const steepest=.35 // how upright the fall must be for the harness to have a twist

function micro(s:Falling,h:Hang,dt:number,t:number,rho:number,slowing:readonly number[],strength:number){
  const {main,chutes,q,w,air}=h,k=main?spring:cable,loss=main?damper:cableDamp
  const n=chutes.length,area=(main?mainsArea:drogueArea)/n,dry=main?cloth:drogueMass
  const radius=main?mainRadius:drogueRadius
  turned(q,0,fitting.y,fitting.z,arm)
  const fx=h.vx+w[1]*arm[2]-w[2]*arm[1],fy=w[2]*arm[0]-w[0]*arm[2],fz=h.vz+w[0]*arm[1]-w[1]*arm[0]
  force[0]=force[1]=force[2]=moment[0]=moment[1]=moment[2]=0
  for(const p of push)p[0]=p[1]=p[2]=0
  // Neighbours press on each other as two inflated domes.
  for(let i=0;i<n;i++)for(let j=0;j<i;j++){
    const a=chutes[i],b=chutes[j],ta=since(main,i,t),tb=since(main,j,t)
    if(tb<paidOut[+main]||ta<paidOut[+main])continue
    const dx=a.x-b.x,dy=a.y-b.y,dz=a.z-b.z,d=Math.max(.01,Math.hypot(dx,dy,dz))
    const oa=openness(main,ta),ob=openness(main,tb),deep=radius*(oa+ob)-d
    const pressure=.5*rho*(air[0]**2+air[1]**2+air[2]**2)
    const stiff=pressure*Math.PI*radius,part=((a.vx-b.vx)*dx+(a.vy-b.vy)*dy+(a.vz-b.vz)*dz)/d
    const drive=nearPush*pressure*area*oa*ob*Math.exp(Math.min(0,deep)/(nearReach*radius*(oa+ob)+.01))
    const f=(drive+(deep>0?Math.max(0,stiff*deep-2*pressDamp*Math.sqrt(stiff*dry)*part):0))/d
    const pi=push[i],pj=push[j]
    pi[0]+=f*dx;pi[1]+=f*dy;pi[2]+=f*dz;pj[0]-=f*dx;pj[1]-=f*dy;pj[2]-=f*dz
  }
  // The flight's mass is that of everything that falls: the cloth in the air is not in the hull.
  let twist=0,taut=0,hull=s.mass
  for(let i=0;i<n;i++){
    const c=chutes[i],age=since(main,i,t)
    if(age<paidOut[+main]){
      const v=Math.max(.01,Math.hypot(...air))
      flow[0]=-air[0]/v;flow[1]=-air[1]/v;flow[2]=-air[2]/v
      spread(h,i,flow,age)
      if(main){
        const pull=stripped*smooth(.36,.8,age)*.5*rho*v*v*pilotArea
        c.tension=pull;taut+=pull
        for(let j=0;j<3;j++)force[j]+=pull*flow[j]
      }
      continue
    }
    const open=openness(main,age),part=open*open
    hull-=dry
    let x=c.x-arm[0],y=c.y-arm[1],z=c.z-arm[2]
    const length=Math.max(.01,Math.hypot(x,y,z));x/=length;y/=length;z/=length
    const stretch=length-reachOf(main,open)+(main?fullSpan-poleLength:0)
    const rise=(c.vx-fx)*x+(c.vy-fy)*y+(c.vz-fz)*z
    const tension=stretch>0?Math.max(0,k*stretch+loss*rise):0
    c.tension=tension;taut+=tension
    force[0]+=tension*x;force[1]+=tension*y;force[2]+=tension*z
    blow(h.x+c.x,c.y-h.fallen,h.z+c.z,strength)
    speed[0]=air[0]+c.vx-gust[0];speed[1]=air[1]+c.vy-gust[1];speed[2]=air[2]+c.vz-gust[2]
    const v=Math.max(.01,Math.hypot(...speed)),lift=.5*rho*v*v*(area*part/upright(main,open)+(main?pilotArea*(1-part):0))
    const ux=-speed[0]/v,uy=-speed[1]/v,uz=-speed[2]/v
    // The lines hold the canopy at an angle to the air. Drag pulls along the lines.
    const along=ux*x+uy*y+uz*z,ex=ux-along*x,ey=uy-along*y,ez=uz-along*z,e=Math.hypot(ex,ey,ez)
    const angle=Math.atan2(e,along)
    const side=lift*sideShare(main,angle,open)/Math.max(1e-6,e)
    const air0=.52*rho*(2*Math.PI/3)*radius**3*part*open,mass=dry+air0
    // Air that the opening canopy takes in is at rest in the wind.
    const more=openness(main,age+dt)**3/Math.max(1e-6,part*open)-1,take=clamp(air0*more/(mass+air0*more),0,.5)
    c.vx+=dt*((lift*x+side*ex-tension*x+push[i][0])/mass-slowing[0])-take*speed[0]
    c.vy+=dt*((lift*y+side*ey-tension*y+push[i][1]-dry*G0)/mass-slowing[1])-take*speed[1]
    c.vz+=dt*((lift*z+side*ez-tension*z+push[i][2])/mass-slowing[2])-take*speed[2]
    const flat=c.x*c.x+c.z*c.z
    if(flat>1)twist+=(c.z*(c.vx-h.vx)-c.x*(c.vz-h.vz))/flat/n
  }
  h.turned+=twist*dt
  // The hull's own air load, its trim moment, and the pull at the fitting.
  const vx=air[0]+h.vx,vz=air[2]+h.vz,v=Math.max(.01,Math.hypot(vx,air[1],vz)),pressure=.5*rho*v*v
  const ux=-vx/v,uy=-air[1]/v,uz=-vz/v,co=trimCoefficients(s.mach),drag=pressure*hullArea*co.cd
  force[0]+=drag*ux;force[2]+=drag*uz
  const a=(180-co.alpha)*DEG,m=pressure*hullArea*hullSize*trimMoment
  turned(q,0,Math.cos(a),-Math.sin(a),trim)
  moment[0]=m*(trim[1]*uz-trim[2]*uy)+arm[1]*force[2]-arm[2]*force[1]
  moment[1]=m*(trim[2]*ux-trim[0]*uz)+arm[2]*force[0]-arm[0]*force[2]
  moment[2]=m*(trim[0]*uy-trim[1]*ux)+arm[0]*force[1]-arm[1]*force[0]
  // drag acts at the centre of mass, not at the fitting.
  moment[0]-=arm[1]*drag*uz;moment[1]-=arm[2]*drag*ux-arm[0]*drag*uz;moment[2]+=arm[1]*drag*ux
  const I=main?inertiaLanding:inertiaDrogue,reach=Math.hypot(fitting.y,fitting.z)
  const damp=2*swingLoss[+main]*Math.sqrt(taut*reach*I[0])
  turned(q,0,0,1,hatch)
  const up=hatch[0]**2+hatch[2]**2
  if(uy>steepest&&up>.1){
    // Twice the harness legs' leverage at large angles would be a guess: hold it.
    const stiff=taut*twistArm[+main],off=wrap(facing+h.turned-Math.atan2(hatch[0],hatch[2]))
    moment[1]+=stiff*clamp(off,-.7,.7)-2*twistLoss*Math.sqrt(stiff*I[1])*w[1]
  }
  // Turn in the hull's own axes, where the inertia stands still.
  inverse[0]=-q[0];inverse[1]=-q[1];inverse[2]=-q[2];inverse[3]=q[3]
  turned(inverse,moment[0]-damp*w[0],moment[1],moment[2]-damp*w[2],turn);turned(inverse,w[0],w[1],w[2],spin)
  const [a1,a2,a3]=spin
  spin[0]+=dt*(turn[0]-(I[2]-I[1])*a2*a3)/I[0]
  spin[1]+=dt*(turn[1]-(I[0]-I[2])*a3*a1)/I[1]
  spin[2]+=dt*(turn[2]-(I[1]-I[0])*a1*a2)/I[2]
  turned(q,spin[0],spin[1],spin[2],w)
  const [i0,i1,i2,i3]=q,g=.5*dt
  q[0]+=g*(w[0]*i3+w[1]*i2-w[2]*i1);q[1]+=g*(w[1]*i3+w[2]*i0-w[0]*i2)
  q[2]+=g*(w[2]*i3+w[0]*i1-w[1]*i0);q[3]-=g*(w[0]*i0+w[1]*i1+w[2]*i2)
  const l=Math.hypot(q[0],q[1],q[2],q[3]);for(let i=0;i<4;i++)q[i]/=l
  h.vx+=dt*(force[0]/hull-slowing[0]);h.vz+=dt*(force[2]/hull-slowing[2])
  h.x+=dt*h.vx;h.z+=dt*h.vz;h.fallen-=dt*air[1]
  for(const c of chutes){c.x+=dt*(c.vx-h.vx);c.y+=dt*c.vy;c.z+=dt*(c.vz-h.vz)}
}
const inverse=[0,0,0,1],turn=[0,0,0],spin=[0,0,0]
const wrap=(a:number)=>a-TAU*Math.round(a/TAU)
const now=[0,0,0],slowing=[0,0,0]
/** The hull and its canopies now. The mains take over from the drogues here. An old
 * save without a swing hangs still. */
export function rig(s:Falling){
  const h=s.hang??=begin(s)
  if(s.mains<0||h.main)return h
  turned(h.q,0,fitting.y,fitting.z,arm)
  const [wx,wy,wz]=h.w,[ax,ay,az]=arm
  h.cut=h.chutes.map(c=>({top:[c.x,c.y,c.z],topV:[c.vx,c.vy,c.vz],
    end:[ax,ay,az],endV:[h.vx+wy*az-wz*ay,wz*ax-wx*az,h.vz+wx*ay-wy*ax]}))
  h.main=true;h.turned=0;h.chutes=Array.from({length:3},blank)
  const v=Math.max(.01,Math.hypot(...h.air)),up=h.air.map(u=>-u/v)
  for(let i=0;i<3;i++)spread(h,i,up,since(true,i,s.mains))
  return h
}
/** The fitting that carries the risers, from the centre of mass. */
export const fittingAt=(h:Hang)=>turned(h.q,0,fitting.y,fitting.z,[0,0,0])
/** From the fitting to the skirt of canopy i, as its lines run now. */
export function lineTo(h:Hang,i:number){
  const c=h.chutes[i]
  turned(h.q,0,fitting.y,fitting.z,arm)
  return {x:c.x-arm[0],y:c.y-arm[1],z:c.z-arm[2]}
}

/** A released drogue. Its drag stops it in the air while its riser still falls and pulls
 * the lines tight. Then it sinks upright under its own weight and goes with the wind. */
function adrift(h:Hang,d:Cut,dt:number,rho:number,slowing:readonly number[],strength:number){
  const {top,topV,end,endV}=d,x=top[0]-end[0],y=top[1]-end[1],z=top[2]-end[2],l=Math.max(.01,Math.hypot(x,y,z))
  const stretch=l-reachOf(false,1),rise=((topV[0]-endV[0])*x+(topV[1]-endV[1])*y+(topV[2]-endV[2])*z)/l
  const pull=stretch>0?Math.max(0,cable*stretch+cableDamp*rise)/l:0
  blow(h.x+top[0],top[1]-h.fallen,h.z+top[2],strength)
  const air0=.52*rho*(2*Math.PI/3)*drogueRadius**3,riser=riserShare*drogueMass,canopy=drogueMass-riser+air0
  const u=h.air[0]+topV[0]-gust[0],v=h.air[1]+topV[1]-gust[1],w=h.air[2]+topV[2]-gust[2]
  // Implicit in its own speed: at the cut the drag is 60 times the weight.
  const drag=.5*rho*drogueArea/2*Math.hypot(u,v,w)/canopy,ease=dt/(1+dt*drag)
  topV[0]-=ease*(drag*u+pull*x/canopy+slowing[0])
  topV[1]-=ease*(drag*v+pull*y/canopy+slowing[1]+G0*(canopy-air0)/canopy)
  topV[2]-=ease*(drag*w+pull*z/canopy+slowing[2])
  endV[0]+=dt*(pull*x/riser-slowing[0]);endV[1]+=dt*(pull*y/riser-slowing[1]-G0);endV[2]+=dt*(pull*z/riser-slowing[2])
  top[0]+=dt*(topV[0]-h.vx);top[1]+=dt*topV[1];top[2]+=dt*(topV[2]-h.vz)
  end[0]+=dt*(endV[0]-h.vx);end[1]+=dt*endV[1];end[2]+=dt*(endV[2]-h.vz)
}

/** Advance the swing by one step of the flight. pace is how much faster than life the
 * flight is played: the long descent runs at up to 65 times, and a capsule that nods
 * every two seconds would only flicker. The swing then keeps to the viewer's time. */
export function hangStep(s:Falling,dt:number,pace=1){
  if(s.drogue<0||dt<=0)return
  const h=rig(s),main=h.main
  airVelocity(s.nav,s.track,now)
  for(let i=0;i<3;i++)slowing[i]=(now[i]-h.air[i])/dt
  const steps=Math.ceil(dt/finest-1e-6),part=dt/steps,t=main?s.mains:s.drogue
  const {rho}=recoveryAir(s.nav.h),strength=gustLow+(gustHigh-gustLow)*smooth(400,1600,s.nav.h)
  const own=part/Math.max(1,pace)
  for(let i=1;i<=steps;i++){
    for(let j=0;j<3;j++)h.air[j]+=slowing[j]*part
    micro(s,h,own,t-dt+i*part,rho,slowing,strength)
    for(const d of h.cut)adrift(h,d,own,rho,slowing,strength)
  }
  for(let j=0;j<3;j++)h.air[j]=now[j]
}
