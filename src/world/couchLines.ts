import {type Matrix4,type Vector3} from 'three'
import {M,V,type Frame} from '../gpu/geometry.ts'
import {clamp,G0,smooth} from '../flight/math.ts'
import {hoseRadius} from '../data/oxygenUnit.ts'
import {Cord,type Surface} from './cord.ts'
import {capsules,chestLine,drawHose,type Capsule} from './oxygenUnit.ts'
import {fist,type Skeleton} from './body.ts'

// The suit hoses, the communication cable and the undone straps of the couches in Columbia. They sag
// under the load of the flight, swing when it changes, and float while there is none.
/** Height of a couch in its own axes, m: the cushion slopes down to the head, has a roll along either side and
 * rises to the knees. Measured on the mesh `couch`. */
export function cushion(x:number,z:number){
  const out=Math.abs(x)
  const roll=.055*smooth(.145,.165,out)*(1-smooth(.2,.225,out))*smooth(.075,.1,z)*(1-smooth(.64,.68,z))
  return .567-.095*Math.max(0,z)+roll+.39*(1-smooth(-.2,-.05,z))
}
// Length over the distance it spans: the hoses go round the arm, and hang beyond it. Estimates.
const gasSlack=1.5,cableSlack=1.3
const links=22
// A hose wants to be straight, but its weight can bend it (cord.ts). Then how fast its swing dies, 1/s. Estimates.
const hoseBend=.995,hoseSpring=.012,hoseLoss=1.6
const armSize=.075,headSize=.17 // m, a sleeve and a helmet. Estimates.
const longest=.25 // s: a longer pause between two pictures is a jump in time
const otherLoad=.2 // g, a change over a pause
const jumped=.4 // m, of an end between two pictures
const settling=.7,settleStep=1/60 // s
// The cabin fans stir the air. It pushes light things about by this much, m/s2, and turns round in so
// many seconds. Estimates.
const draught=.022,turning=[7.3,5.9,8.7]

// Centrelines of the harness mesh (models/cabin.mjs), from the couch to the release, for the wearer's left.
type Strap={points:number[][],links:number,width:number,wide:'x'|'z',adjuster?:number}
const shoulder:Strap={points:[[.145,.528,.594],[.161,.611,.602],[.189,.733,.588],[.18,.836,.525],[.179,.89,.456],[.186,.927,.332],
  [.179,.964,.232],[.111,.979,.161],[.037,.963,.089]],links:20,width:.044,wide:'x',adjuster:7}
const lap:Strap={points:[[.239,.567,.019],[.267,.696,.024],[.236,.865,.053],[.192,.921,.066],[.132,.943,.073],[.032,.961,.076]],
  links:12,width:.054,wide:'z'}
const thick=.005,strapRadius=.009,lapOver=1.06 // m, m, and how much longer each piece is than its share
const rounding=4 // rounds, of the line that is drawn
const shortest=1e-4 // m, a piece worth drawing
const rubbing=.3 // speed kept in a step of 1/90 s in which a line rubs on the man. Estimate.
const strapBend=.72,strapLoss=1.3 // estimates, as for the hoses
/** Where the release sits on the end of the left lap strap. The others come out of it. */
const releaseUp=.012 // m

// How a strap lies: webbing wants to be as little twisted as it can, and what rests on the couch lies on its
// face. The shares of its neighbours and of the couch, how near it must be, and how fast it turns. Estimates.
const evens=60,flattens=6,rests=[.012,.05] // m
const turns=.12,eachTurn=4 // s, and in how many rounds each picture
const firstTurns=200 // rounds, for a strap that was not there before
type Line={cord:Cord,seen:number,
  /** The way out of the face of each piece of a strap. */
  faces?:Vector3[]}
const up=V(0,1,0)
const body=(list:Capsule[],thinner=0):Surface=>({project(p,radius){
  let touched=false
  for(const {a,b,r} of list){
    const u=b.clone().sub(a),t=clamp(p.clone().sub(a).dot(u)/u.lengthSq()),d=p.clone().sub(a).addScaledVector(u,-t)
    const n=d.length(),least=r-thinner+radius
    if(n<least&&n>1e-6){p.addScaledVector(d,least/n-1);touched=true}
  }
  return touched
}})
const nothing:Surface={project(){}}
const elbowOf=(l:Skeleton['limbs'][number])=>V().setFromMatrixPosition(l.arm.lower)
/** The man as a hose meets him. `capsules` already has the thickness of a hose in it. */
const wearer=(rig:Skeleton)=>[...capsules(rig).map(c=>({...c,r:c.r-(c.r===trunkSize?0:hoseRadius)})),
  ...rig.limbs.flatMap(l=>[{a:l.shoulder,b:elbowOf(l),r:armSize},{a:elbowOf(l),b:fist.clone().applyMatrix4(l.glove),r:armSize}]),
  {a:V(0,.13,0).applyMatrix4(rig.helmet),b:V(0,.2,.02).applyMatrix4(rig.helmet),r:headSize}]
const trunkSize=.2

/** A line without its corners. The ends stay. */
function rounded(p:readonly Vector3[],times:number){
  let out=p.map(v=>v.clone())
  for(let k=0;k<times;k++)out=out.map((v,i)=>i&&i<out.length-1?v.clone().multiplyScalar(2).add(out[i-1]).add(out[i+1]).multiplyScalar(.25):v)
  return out
}
/** A line with a point halfway between each two. */
const halved=(p:readonly Vector3[])=>p.flatMap((v,i)=>i?[p[i-1].clone().lerp(v,.5),v]:[v])
/** The points of a line, spaced evenly. */
function spaced(points:Vector3[],n:number){
  const at=[0]
  for(let i=1;i<points.length;i++)at.push(at[i-1]+points[i].distanceTo(points[i-1]))
  const length=at.at(-1)!
  let i=1
  return {length,line:Array.from({length:n+1},(_,k)=>{
    const s=length*k/n
    while(i<points.length-1&&at[i]<s)i++
    return points[i-1].clone().lerp(points[i],clamp((s-at[i-1])/(at[i]-at[i-1])))
  })}
}

export class CouchLines{
  private lines=new Map<string,Line>()
  private clock=NaN
  private dt=0
  private pull=0
  private frame=0
  /** `clock` is the crew's, s. `load` is what they feel, in g, towards the couch. */
  begin(clock:number,load:number){
    const dt=clock-this.clock
    const eased=Math.abs(load*G0-this.pull)>otherLoad*G0
    this.clock=clock;this.pull=load*G0
    if(dt===0){this.dt=0;return}
    // Over a pause a line keeps its shape, unless it hangs under another load now. It goes on from there.
    if(!(dt>0)||dt>=longest&&eased)this.lines.clear()
    this.dt=dt>=longest?settleStep:Math.max(0,dt)||0
    for(const [key,l] of this.lines)if(l.seen<this.frame)this.lines.delete(key)
    this.frame++
  }
  private step(cord:Cord,key:string,dt:number,a:Vector3,b:Vector3|undefined,solid:Surface,floor:(x:number,z:number)=>number,first?:Vector3){
    cord.pull=this.pull;cord.slides=rubbing
    // Only what weighs nothing is moved by the air.
    const air=draught*clamp(1-this.pull)*dt,phase=[...key].reduce((sum,c,i)=>sum+c.charCodeAt(0)*(i+1),0)
    if(air>0)cord.v.forEach((v,i)=>v.add(V(...turning.map((s,k)=>air*Math.sin(2*Math.PI*this.clock/s+phase*(k+1)+.13*i)) as [number,number,number])))
    cord.step(dt,a,b,solid,first&&{index:1,where:first},floor)
  }
  private follow(key:string,start:()=>Cord,a:Vector3,b:Vector3|undefined,solid:Surface,floor:(x:number,z:number)=>number,first?:Vector3){
    let l=this.lines.get(key)
    if(l&&(l.cord.p[0].distanceTo(a)>jumped||b&&l.cord.p[l.cord.last].distanceTo(b)>jumped))l=undefined
    if(!l){
      this.lines.set(key,l={cord:start(),seen:this.frame})
      for(let t=0;t<settling;t+=settleStep)this.step(l.cord,key,settleStep,a,b,solid,floor,first)
    }else if(this.dt)this.step(l.cord,key,this.dt,a,b,solid,floor,first)
    l.seen=this.frame
    return l.cord
  }
  /** A slack line from a fitting on the chest of a man in his couch to a fixed place in the cabin. */
  hose(f:Frame,key:string,rig:Skeleton,port:readonly number[],anchor:Vector3,floor:number,radius=hoseRadius){
    const slack=radius<hoseRadius?cableSlack:gasSlack
    const [x,y,z]=port,ahead=V(0,0,1).transformDirection(rig.chest),from=V(x,y,z+.045).applyMatrix4(rig.chest)
    const length=from.distanceTo(anchor)*slack
    const cord=this.follow('hose '+key,()=>{
      const cord=new Cord(from,anchor,links,radius,length,hoseBend,hoseLoss)
      cord.spring=hoseSpring
      chestLine(rig,port,anchor,slack,floor).forEach((p,i)=>cord.p[i].copy(p))
      return cord
    },from,anchor,body(wearer(rig)),()=>floor,from.clone().addScaledVector(ahead,length/links))
    drawHose(f,rounded(cord.p,rounding),radius)
  }
  /** Turns the pieces of a strap about its line. It goes on from the picture before, so no piece flips over.
   * `worn` is the way each faces on the man. The first piece stays as it is sewn on. */
  private faces(l:Line,p:readonly Vector3[],worn:Vector3[],floor:(x:number,z:number)=>number){
    const along=worn.map((_,i)=>p[i+1].clone().sub(p[i]).normalize())
    const near=worn.map((_,i)=>{
      const x=(p[i].x+p[i+1].x)/2,y=(p[i].y+p[i+1].y)/2,z=(p[i].z+p[i+1].z)/2
      return flattens*(1-smooth(rests[0],rests[1],y-strapRadius-floor(x,z)))*clamp(this.pull)
    })
    const rounds=l.faces?eachTurn:firstTurns,share=l.faces?1-Math.exp(-this.dt/turns/eachTurn):1
    const faces=l.faces??=worn.map(n=>n.clone()),aim=V()
    for(let k=0;k<rounds;k++)faces.forEach((n,i)=>{
      aim.copy(i?n:worn[0])
      // Webbing is the same on both sides: it takes the shorter way.
      const toward=(way:Vector3,share:number)=>aim.addScaledVector(way,way.dot(n)<0?-share:share)
      if(i){
        toward(faces[i-1],evens)
        if(i<faces.length-1)toward(faces[i+1],evens)
        toward(up,near[i])
      }
      aim.projectOnPlane(along[i])
      if(aim.lengthSq()>1e-6)n.lerp(aim.normalize(),i?share:1)
      n.projectOnPlane(along[i])
      if(n.lengthSq()<1e-6)n.copy(along[i].y**2<.5?up:worn[i]).projectOnPlane(along[i])
      n.normalize()
    })
    return faces
  }
  /** The four straps of a couch that are not fastened. `couch` is where it stands, `belt` where the fastened
   * harness is drawn, and `held` how far they are fastened, 0..1. */
  straps(f:Frame,seat:number,couch:Matrix4,belt:Matrix4,held:number,rig?:Skeleton){
    const solid=rig?body(capsules(rig),hoseRadius):nothing
    const [cx,cy,cz]=couch.elements.slice(12,15),floor=(x:number,z:number)=>cy+cushion(x-cx,z-cz)
    const fast=smooth(.4,1,held)
    for(const [name,strap] of [['shoulder',shoulder],['lap',lap]] as const)for(const k of [-1,1]){
      const {length,line}=spaced(strap.points.map(([x,y,z])=>V(k*x,y,z).applyMatrix4(belt)),strap.links),key=`strap ${name} ${seat} ${k}`
      const cord=this.follow(key,()=>{
        const cord=new Cord(line[0],line[0],strap.links,strapRadius,length,strapBend,strapLoss)
        line.forEach((p,i)=>cord.p[i].copy(p))
        return cord
        // It comes out of the couch in the way it was fitted.
      },line[0],undefined,solid,floor,line[1])
      // Drawn in halves of the links, round the corners. Fastened, it is exactly where the harness is.
      const fitted=halved(line),shown=rounded(halved(rounded(cord.p,rounding)),1).map((p,i)=>p.lerp(fitted[i],fast))
      const across=V(Number(strap.wide==='x'),0,Number(strap.wide==='z')).transformDirection(belt),out=up.clone().transformDirection(belt)
      const worn=fitted.slice(1).map((q,i)=>{
        const n=across.clone().cross(q.clone().sub(fitted[i])).normalize()
        return n.dot(out)<0?n.negate():n
      })
      const faces=this.faces(this.lines.get(key)!,shown,worn,floor)
      // Half piece i, from point i to point i+1: x across the webbing, y along it, z out of its face.
      const piece=(i:number)=>{
        const y=shown[i+1].clone().sub(shown[i]),length=y.length()
        y.normalize()
        const n=faces[i].clone().lerp(worn[i],fast).projectOnPlane(y).normalize()
        return {length,n,basis:M().makeBasis(y.clone().cross(n),y,n)}
      }
      for(let i=0;i<2*strap.links;i++){
        const {length,basis}=piece(i)
        if(length>shortest)f.draw('strapPiece',basis.setPosition(shown[i].clone().lerp(shown[i+1],.5)).scale(V(strap.width,length*lapOver,thick)))
      }
      const on=(id:string,i:number,above=0)=>{
        const {n,basis}=piece(i-1)
        f.draw(id,basis.setPosition(shown[i].clone().addScaledVector(n,above)))
      }
      if(strap.adjuster)on('strapAdjuster',2*strap.adjuster)
      if(name==='lap'&&k>0)on('strapRelease',2*strap.links,releaseUp)
    }
  }
}
