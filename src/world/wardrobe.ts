import type {Matrix4,Vector3} from 'three'
import {V,child,type Camera} from '../gpu/geometry.ts'
import {DEG} from '../flight/math.ts'
import type {State} from '../flight/state.ts'
import {columbiaClothes,type Clothing,type Seat} from '../flight/clothing.ts'
import type {CrewMember} from './astronaut.ts'

// What the men in Columbia are seen to wear, and where their helmets are. The flight decides
// when helmets and suits come off (clothing.ts). In the picture that waits until neither the man
// nor the place of his helmet is in view, and then happens at once, so no change ever shows.
export type HelmetPlace='head'|'bag'|'eagle'
interface Dress{clothing:Clothing,helmet:HelmetPlace}

// Each helmet goes into a Beta cloth bag, which is snapped to the left- and right-hand equipment
// bays (Apollo Operations Handbook, Block II, volume 1, page 2.12-18). Whose bag hung where is not
// known. These places are estimates, clear of the men on all their ways about the cabin:
// Armstrong's low on the left bay, Collins's low on the right one, Aldrin's on the wall above that.
// By role: the middle of the bag's flat side on the wall, m, and the way out from the wall.
const hung=[[[-.978,.6,-.5],[1,0,0]],[[.965,1.763,-.322],[-.85,-.447,.28]],[[.978,.6,-.5],[-1,0,0]]] as const
const lengthwise=V(0,0,1) // the helmet's front to back runs along the cabin's wall
/** The bag of a role, in the frame of the cabin. */
export function bagAt(cabin:Matrix4,role:Seat){
  const [[x,y,z],out]=hung[role],up=V(...out).normalize(),ahead=lengthwise.clone().addScaledVector(up,-lengthwise.dot(up)).normalize()
  const at=child(cabin,x,y,z),turned=cabin.clone().makeBasis(up.clone().cross(ahead),up,ahead)
  return at.multiply(turned)
}

// Spheres round what changes, m: with a margin for what a man moves in the time of one picture.
const margin=.06,size={head:.29,ring:.19,hand:.17,trunk:.38,limb:.24,hose:.12,bag:.28}
const crown=.15,ownEye=.25   // m: middle of the helmet over the base of the neck; the eye this near to it is his own
const longestGap=.5          // s, as coastCrew.ts: after this long out of sight all is simply in its place
const away=V(),point=V()
/** Is all of a sphere outside the picture? */
export function outOfPicture(cam:Camera,at:Vector3,radius:number){
  away.copy(at).sub(cam.eye)
  const r=radius+margin,depth=away.dot(cam.forward)
  if(depth<-r)return true
  const high=Math.tan(cam.fov*DEG/2),wide=high*cam.aspect*(1+Math.abs(cam.shift))
  return Math.abs(away.dot(cam.up))-depth*high>r*Math.hypot(1,high)||Math.abs(away.dot(cam.right))-depth*wide>r*Math.hypot(1,wide)
}

export class Wardrobe{
  private clock=-1e3
  private flight?:State
  readonly men:Dress[]=[0,1,2].map(()=>({clothing:'sealed',helmet:'head'}))
  /** `gone`: through the tunnel in Eagle, by role. `lines`: where his hoses come from the wall, by role. */
  update(s:State,clock:number,cam:Camera,cabin:Matrix4,crew:readonly CrewMember[],gone:(role:Seat)=>boolean,lines:(role:Seat)=>Vector3){
    const passed=clock-this.clock,fresh=s!==this.flight||passed<0||passed>longestGap
    this.clock=clock;this.flight=s
    for(const role of [0,1,2] as const){
      const man=this.men[role],clothing=columbiaClothes(s.time,role),left=gone(role)
      // A man in his suit takes the helmet with him into Eagle. In flight clothes he leaves it in its bag.
      const helmet=clothing==='coveralls'||clothing==='open'&&!left?'bag':left?'eagle':'head'
      if(clothing===man.clothing&&helmet===man.helmet)continue
      const bag=helmet!==man.helmet&&(helmet==='bag'||man.helmet==='bag')
      if(!fresh&&bag&&!outOfPicture(cam,point.setFromMatrixPosition(child(bagAt(cabin,role),0,crown,0)),size.bag))continue
      if(!fresh&&!left&&!this.unseen(crew[role],cam,clothing==='coveralls'||man.clothing==='coveralls',lines(role)))continue
      man.clothing=clothing;man.helmet=helmet
      crew[role].neckRing.reset()
    }
  }
  private unseen(man:CrewMember,cam:Camera,whole:boolean,line:Vector3){
    const body=man.skeleton
    if(!body)return true
    const clear=(at:Matrix4,radius:number,up=0)=>outOfPicture(cam,point.set(0,up,0).applyMatrix4(at),radius)
    // Through his own eyes there is no head to see, only the ring under them.
    const own=point.set(0,crown,0).applyMatrix4(body.helmet).distanceTo(cam.eye)<ownEye
    if(!clear(body.helmet,own?size.ring:size.head,own?-size.ring/2:crown))return false
    for(const {glove,arm,hip,ankle,leg} of body.limbs){
      if(!clear(glove,size.hand))return false
      if(whole&&!(clear(arm.lower,size.limb)&&clear(leg.lower,size.limb)&&outOfPicture(cam,hip,size.limb)&&outOfPicture(cam,ankle,size.limb)))return false
    }
    return !whole||clear(body.pelvis,size.trunk)&&clear(body.chest,size.trunk,crown*2)&&outOfPicture(cam,line,size.hose)
  }
}
