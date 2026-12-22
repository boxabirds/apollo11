import {digitLimits} from './digitContact.ts'
import type {Solid} from './contactGeometry.ts'
import type {Matrix4,Vector3} from 'three'
import {M,V,X,Y,Z,type Frame} from '../gpu/geometry.ts'
import {clamp,DEG,mix,smooth} from '../flight/math.ts'
import type {Guard} from './armature.ts'
import {cuffChecklist} from './cuffChecklist.ts'
import {body as B} from '../flight/locomotion.ts'
import shape from '../data/glove.json' with {type:'json'}

export const handBones=2+4*shape.fingers.length
const rest=.593
// A thin edge sits between the extended thumb and finger pads. A
// cylindrical handle settles farther into the power grip. The solver,
// skin and force joint must all measure from the same point.
export const pinchSeat=[0,-0.134,0.075] as const
export const gripSeat=(pinch?:boolean)=>pinch?pinchSeat:shape.anchor
export type Shaft=Guard&{section?:(y:number)=>number;contactRange?:number
  /** Radius of the sliding collar separating middle and ring fingers. */
  bridge?:number
  /** Enlarged ferrule under the extension T. */
  collar?:boolean
  /** Parallel grip beneath a folded tube. Both contacts can limit each joint. */
  parallel?:Guard&{weight:number}
}
type Hand={glove:Matrix4,wrist:Matrix4,k:number,curl:number,radius:number,shaft?:Shaft,faces?:Solid[],pinch?:boolean}

export function closeFingers(explicit:number|undefined,handle:boolean,reach:number){
  if(explicit!==undefined)return clamp(explicit)
  // Uncurl in anticipation of the grasp. Index and thumb should pass over
  // the handle before any closure, then peel off in reverse on release.
  return handle?mix(rest,.094,smooth(0,.53,reach))+.906*smooth(.781,.994,reach):rest
}
function pose(open:number,relaxed:number,shut:number,t:number){
  return (t<rest?mix(open,relaxed,t/rest):mix(relaxed,shut,(t-rest)/(1-rest)))*DEG
}
// Transform the finite shaft to the unmirrored glove coordinates used
// by the five digit chains. Keep +X as its transverse direction, even
// when the pilot approaches the opposite end of the tool.
function localShaft(glove:Matrix4,k:number,{a,b,r,section,contactRange=.039}:Shaft){
  const inv=glove.clone().invert(),end=b.clone().applyMatrix4(inv),start=a.clone().applyMatrix4(inv)
  start.x*=-k
  end.x*=-k
  const n=end.clone().sub(start),length=n.length()
  if(length<1e-6)return
  n.multiplyScalar(1/length)
  const reverse=n.x<0
  if(reverse){n.negate();start.copy(end)}
  if(n.x<.69)return
  const nearest=V(...shape.anchor).sub(start)
  nearest.addScaledVector(n,-clamp(n.dot(nearest),0,length))
  // The thumb can remain near the staff long after the four fingers
  // have cleared its far side, especially during a lateral release.
  const proximity=smooth(contactRange+.072,contactRange,nearest.length())
  const blend=smooth(.69,.928,n.x)*proximity
  if(blend)return {start,n,length,r,blend,section,reverse,proximity}
}

// A hinge rotates down −Y towards +Z. Find the plane through it
// tangent to the shaft inflated by one digit pad. Its normal is
// (R d + sqrt(d² − R²) d × n) / d², where n is the shaft direction
// and d the perpendicular from shaft to hinge. Its intersection with
// the digit plane bounds flexion. A pad near a free end can overhang.
function contactLimit(shaft:NonNullable<ReturnType<typeof localShaft>>,
  joint:Vector3,spread:number,r:number,closed:number,previous:number,effort:number,thumb=false){
  const {start,n,blend,length}=shaft
  const d=joint.clone().sub(start),at=n.dot(d)
  // A pad can still bear on a rim after the hinge crosses it.
  const weight=blend*smooth(-.021-r,-r,Math.min(at,length-at))
  if(!weight)return closed
  d.addScaledVector(n,-at)
  const y=shaft.reverse?length-at:at
  const outer=shaft.section?Math.max(shaft.section(y),shaft.section(y-r),shaft.section(y+r)):shaft.r
  const R=outer+r+(thumb?.000036:.00073)
  const h=d.clone().cross(n).multiplyScalar((thumb?-1:1)*Math.sqrt(Math.max(0,d.lengthSq()-R*R))).addScaledVector(d,R)
  // The thumb approaches the opposing tangent. Its metacarpal
  // first swings around +Y, carrying the hinge plane with it.
  if(thumb){
    const stop=Math.atan2(h.y,h.x*Math.sin(spread)+h.z*Math.cos(spread))
    return mix(closed,Math.max(stop,closed-effort*12*DEG),weight)
  }
  let stop=Math.atan2(h.x*Math.sin(spread)-h.y*Math.cos(spread),-h.z)
  if(stop<previous-Math.PI)stop+=2*Math.PI
  return mix(closed,Math.min(stop,closed+effort*12*DEG),weight)
}

/** The wrist follows the radius and ulna. The palm follows the grip. Each
 * digit inherits its previous joint's endpoint, never its translation or
 * scale. In the YZ section, find a tangent to the handle inflated by
 * the glove pad. Turn only as far as the next hinge can flex. */
export function handMatrices({glove,wrist,k,curl,radius,shaft,faces,pinch}:Hand){
  const seat=gripSeat(pinch)
  const stopAt=faces&&digitLimits(glove,k,faces)
  const tool=shaft&&localShaft(glove,k,shaft)
  const adjacent=shaft?.parallel&&localShaft(glove,k,shaft.parallel)
  // A slider bridges two transverse bars on the tongs. The shaft
  // passes between middle and ring. Split both pairs at the knuckle,
  // relative to the depth of the collar, preserving segment lengths.
  const bridge=shaft?.bridge
  // Oblique grip on the extension. The thumb rests on the wide
  // collar, while the last three fingers close on the thinner shaft.
  // Oppose from the metacarpal as the wrist reaches its radial stop.
  const collar=tool&&shaft?.collar
  const thumbTool=collar?{...tool,blend:smooth(.75,.86,tool.n.x)*tool.proximity}:tool
  const thumbMax=collar?112:94
  let splay=0
  if(tool&&bridge){
    const depth=tool.start.z+.5*tool.n.z*tool.length-.028
    const clearance=shape.fingers[1].radius+bridge+.0005+Math.abs(tool.start.x+.5*tool.length*tool.n.x)-.012
    splay=tool.blend*Math.min(12*DEG,Math.atan2(clearance,Math.max(.01,depth)))
  }
  const up=V(0,1,0).transformDirection(wrist).transformDirection(glove.clone().invert())
  up.x*=-k
  const axis=V().crossVectors(V(0,1),up)
  const cuff=axis.lengthSq()<1e-12?M():M().makeRotationAxis(axis.normalize(),Math.acos(clamp(up.y,-1,1)))
  const matrices=[cuff,M()]
  const handle=clamp(radius,.004,.021),effort=smooth(.89,.995,curl)
  const lifts:number[]=[],swings:number[]=[]
  const broad=stopAt&&radius>.021&&!splay
  shape.fingers.forEach(({base,segments,radius:r},i)=>{
    const thumb=i===4,flex=curl+(1-curl)*curl*.042*(i-1.5)
    let u=base[1]-seat[1],v=seat[2]-base[2],previous=0
    const joint=V(...base),bind=joint.clone()
    let last=0
    if(broad)lifts.length=swings.length=0
    matrices.push(M())
    for(let j=0;j<3;j++){
      // Absolute segment angles. The thumb opposes the fingers by rotating
      // its metacarpal and flexing across the top of the handle.
      let m:Matrix4
      if(thumb){
        const delta=(handle-.012)*1000
        let elevation=pose([79,83,81][j],[68,73,79][j],(pinch?[31,45,59]:[61.3+.99*delta,76+.86*delta,90+delta*.61])[j],curl)
        let swing=pose([-58,-24,4][j],[-29,14,33][j],(pinch?[21,46,64]:[-7,48,77])[j],curl)
        if(collar)swing+=12*DEG*tool.blend*effort*smooth(.981,.881,tool.n.x)
        if(thumbTool){
          const welt=collar?.00152:0
          let stop=contactLimit(thumbTool,joint,swing,r+welt,elevation,last,effort,true)
          if(adjacent)stop=mix(stop,Math.max(stop,contactLimit(adjacent,joint,swing,r,elevation,last,effort,true)),shaft!.parallel!.weight)
          elevation=clamp(stop,Math.max(last-17*DEG,elevation-12*DEG),Math.min((thumbMax+j*11)*DEG,last+(j?30:thumbMax)*DEG))
        }
        if(stopAt)elevation=stopAt.stop(joint,segments[j],r+.001,swing,elevation,Math.min(119*DEG,j?last+31*DEG:107*DEG),true)
        if(broad){
          lifts.push(elevation);swings.push(swing)
        }
        last=elevation
        m=Y(swing).multiply(X(-elevation))
      }else{
        const offset=Math.asin(clamp((handle+r+.00052)/Math.hypot(u,v),0,1))
        const tangent=Math.atan2(v,u)-offset
        const closed=clamp(tangent+(tangent<0?2*Math.PI:0),previous,previous+[94,83,63][j]*DEG)
        const spread=(i-1.44)*.061*(1-curl)
        let lift=pose([4,9,14][j],[27,54,77][j]+2*i,closed/DEG,flex)
        if(tool){
          let stop=contactLimit(tool,joint,spread,r,lift,last,effort)
          if(adjacent)stop=mix(stop,Math.min(stop,contactLimit(adjacent,joint,spread,r,lift,last,effort)),shaft!.parallel!.weight)
          lift=clamp(stop,last,last+[94,83,63][j]*DEG)
        }
        if(stopAt)lift=stopAt.stop(joint,segments[j],r+.0017,spread,lift,last)
        if(broad){lifts.push(lift);swings.push(spread)}
        last=lift
        m=Z(spread).multiply(X(-lift))
        if(splay)m.premultiply(Y(i<2?-splay:splay))
        previous=closed
        u-=segments[j]*Math.cos(closed)
        v-=segments[j]*Math.sin(closed)
      }
      m.setPosition(joint).multiply(M(-bind.x,-bind.y,-bind.z))
      matrices.push(m)
      bind.y-=segments[j]
      joint.copy(bind).applyMatrix4(m)
    }
    if(broad&&stopAt&&(thumb?stopAt.thumb(V(...base),segments,r,lifts,swings):stopAt.finger(V(...base),segments,r,lifts,swings[0]))){
      joint.set(...base as [number,number,number])
      bind.copy(joint)
      for(let j=0;j<3;j++){
        const m=(thumb?Y(swings[j]):Z(swings[j])).multiply(X(-lifts[j])).setPosition(joint).multiply(M(-bind.x,-bind.y,-bind.z))
        matrices[matrices.length-3+j]=m
        bind.y-=segments[j]
        joint.copy(bind).applyMatrix4(m)
      }
    }
  })
  return matrices
}

export function drawHand(f:Frame,hand:Hand,pilot:boolean){
  const start=f.texels,matrices=handMatrices(hand)
  const card=hand.k>0?cuffChecklist[Number(pilot)]:undefined
  f.texels+=4*handBones+(card?.length??0)/3
  if(f.texels*3>f.fabrics.length)throw Error('Glove transform capacity exceeded')
  let index=start*3
  for(const m of matrices)for(let j=0;j<16;j+=4){
    f.fabrics[index++]=m.elements[j]
    f.fabrics[index++]=m.elements[j+1]
    f.fabrics[index++]=m.elements[j+2]
  }
  if(card)f.fabrics.set(card,index)
  const near=f.cam.eye.distanceToSquared(V().setFromMatrixPosition(hand.glove))<3.6**2
  const variant=(hand.k<0?104:103)+(pilot?.25:0)
  f.draw(near?'glove':'gripGlove',hand.glove.clone().scale(V(-hand.k,1,1)),1,variant,true,start)
}

// Close the loose thermal sleeve under the gauntlet. Project only its
// uploaded rows onto the inner cuff in wrist coordinates. This leaves
// the moving cloth and its velocity history untouched between frames.
export function fitSleeve(f:Frame,{w,h}:{w:number,h:number},angle:number){
  const c=Math.cos(angle),s=Math.sin(angle),p=f.fabrics
  for(let i=(f.texels-Math.min(9,h)*w)*3;i<f.texels*3;i+=3){
    const x=p[i],a=p[i+1]+B.humerus,b=p[i+2]
    const y=c*a+s*b+B.forearm,z=c*b-s*a
    const free=.0545+.012*smooth(.002,.11,y)+.052*smooth(.128,.166,y)
    if(x*x+z*z<=free*free)continue
    const r=free/Math.hypot(x,z)
    p[i]=r*x
    p[i+1]-=s*(r-1)*z
    p[i+2]+=c*(r-1)*z
  }
}
