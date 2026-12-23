import type {Matrix4} from 'three'
import {M,V,X,Z,child,type Frame} from '../gpu/geometry.ts'
import {carry as stereoGrip} from './stereoWork.ts'
import {Unload} from './unload.ts'
import {Transfer} from './filmHandoff.ts'
import {mix,smooth} from '../flight/math.ts'
import {MOON_G} from '../flight/dynamics.ts'
import type {State} from '../flight/state.ts'
import {withBody} from './carried.ts'
import {between,grasp,type Actor} from './fieldKit.ts'
import {solvePose} from './body.ts'
import {drawStereo,seated,utility} from './stereoParts.ts'

const during=(t:number,a:number,b:number,c:number,d:number)=>smooth(a,b,t)*(1-smooth(c,d,t))
const ledge=V(1,0,0)
const handle:[number,number,number]=[0,.725,-.045]
const pivot=M(0,-.725,.045)
// The pilot braces with the left hand and reaches under the edge
// with the right (ALSJ note following 111:23:19). The handle has to
// clear the front rail before the instrument can come up.
function collect(p:Actor,table:Matrix4,under:Matrix4,t:number){
  const brace=during(t,7.26,8.41,12.09,13.34)
  const bend=during(t,7.76,9.43,11.29,12.68)
  const present=during(t,20.82,22.57,29.13,30.05)
  const put=during(t,29.38,30.53,30.82,31.69)
  const pose=p.pose
  pose.leanForward=Math.max(bend,present,put)
  pose.reach=.438*bend+.089*present+.472*put
  pose.crouch=.49*bend+.046*present+.423*put
  pose.neckPitch=.373*brace+.316*present+.31*put
  pose.shift=-.052*bend-.034*put
  // With the mass hanging below the right glove, balance it like
  // a walking load. Do not let the free arm react as if the glove
  // were reaching for a fixed point across the pilot’s torso.
  const walking=during(t,12.04,13.34,21.56,22.47)
  if(walking)pose.poise={weight:walking,dz:0,da:0}
  pose.sharedLoad=0
  const carry=withBody(p,child(p.frame,-.345,.351,.341),-1)
  const clear=child(under,0,0,-.264)
  const out=between(under,clear,smooth(10.11,11.22,t),.011)
  const camera=between(out,carry,smooth(11.22,12.677,t))
  if(brace)grasp(p,false,table,[.868,.015,-.338],ledge.clone(),brace,.014)
  if(t>20.82){
    // Roll the top of the casing towards the free glove, keeping the
    // pistol grip in the other hand as the pilot exposes the cassette.
    const read=child(p.frame,-0.243,1.292,0.313)
    const turn=Z(0.878).multiply(X(-0.365))
    camera.copy(between(child(camera,...handle),read,present).multiply(
      between(M(),turn,present)).multiply(pivot))
  }
  return camera
}

// The journal records who opened the pocket, who filled it and when
// it closed. We infer the finger holds and the side of the pass. The
// pilot keeps the case upright until the commander has the small loop.
function pass(c:Actor|undefined,p:Actor,slot:Matrix4,t:number){
  if(t<28.16&&!c?.control)return slot
  if(t>=47.82)return slot
  // The interpolated poses below initialize a seek or a thumbnail.
  // Live playback takes the cassette frame from the carried body.
  const draw=smooth(28.77,29.26,t)
  const raised=child(slot,0,.116*draw,0)
  const held=withBody(p,child(p.frame,.361,1.057,.361),1)
  const share=child(p.frame,-0.077,1.259,0.426)
  const offer=between(held,share,smooth(31.91,33.54,t))
  const clear=between(raised,offer,smooth(29.26,29.89,t),.032)
  const forward=c?.control?clear:between(clear,child(p.frame,-0.14,1.146,0.457),smooth(39.87,40.53,t))
  const strip=c?.control?.bench.get<Unload>('unload')
  if(strip&&c?.control){
    const grip=c.control.bench.items.get('stereo film')?.joints[3]
    if(t<39.42||grip?.holding)strip.offer(c.control,p,forward,offer)
  }else if(t<40){
    grasp(p,false,forward,[0,-.012,0],V(0,1,0),during(t,28.16,28.74,39.45,40),.024)
  }
  if(!c?.control&&t>39.38&&t<40)p.pose.gripLeft=1-.91*smooth(39.4,39.53,t)
  if(t<33.32)return forward
  const lift=during(t,36.64,38.496,44.32,46.51)
  p.pose.utility=lift
  const stance=during(t,34.43,36.47,46.02,47.78)
  p.pose.leanForward=stance
  p.pose.poise={weight:stance,dz:0,da:0}
  p.pose.neckPitch=.28*stance
  const rig=solvePose(p.frame,p.pose,p.clock??0)
  const at=(q:number)=>utility(rig.limbs[1].leg.upper,q,rig.chest)
  const kit=at(lift),pocket=kit.mouth
  if(c){
    // Set the stance and the knee bend, leaving both arms free.
    const bend=during(t,33.32,35.27,46.45,47.82)
    const over=c.control?c.control.bench.keep('film handoff',()=>new Transfer(t)).lean:smooth(40.72,41.56,t)*(1-smooth(43.46,44.26,t))
    c.pose.poise={weight:bend,dz:-.044,da:mix(-.254,-.138,over)}
    c.pose.leanForward=bend
    c.pose.trunkRoll=mix(-.127,-.058,over)*bend
    c.pose.trunkYaw=mix(.285,-.06,over)*bend
    c.pose.shift=mix(.08,.05,over)*bend
    c.pose.reach=mix(.334,.313,over)*bend
    c.pose.crouch=1.107*bend
    c.pose.neckPitch=.24*bend
  }
  const entry=child(pocket,.021,.099,.043)
  const place=between(forward,entry,smooth(40.77,41.69,t))
  // Guide the spool through the mouth, release it below the lip,
  // then let it settle at the bottom of the sewn pouch.
  const drop=Math.max(0,t-42.87)
  const height=Math.max(-.073,.021-.5*MOON_G*drop*drop)
  const depth=mix(-.018,-.111,smooth(0,.47,drop))
  const cassette=between(place,child(pocket,height,depth,.043),smooth(41.69,42.84,t))
  if(c?.control){
    const task=c.control.bench.keep('film handoff',()=>new Transfer(t))
    return task.command(c.control,c,p,t,at,offer,cassette)
  }
  const support=during(t,40,40.55,43.55,44.38)
  grasp(p,false,kit.pocket,[-.043,-.003,.088],ledge.clone(),support,.006)
  if(c){
    const grab=during(t,35.46,36.61,40.6,41.23)+during(t,43.7,44.3,46.55,47.25)
    grasp(c,true,kit.apron,[0,-.066,.018],ledge.clone(),grab,.005)
    grasp(c,false,child(cassette,.021-height,-depth-.018,0),[0,.063,0],ledge.clone(),during(t,38.58,39.41,42.87,43.62),.004)
  }
  return cassette
}

const bow=.2 // of the deepest lean of the trunk (body.ts), an estimate
export function recoverStereo(f:Frame,s:State,table:Matrix4,under:Matrix4,rest:Matrix4,spot:Matrix4,c?:Actor,p?:Actor){
  const t=s.astronaut.filmAt!
  let camera=under
  if(t>=30.59)camera=rest
  else if(p&&t>7.26)camera=between(collect(p,table,under,t),rest,smooth(29.52,30.59,t))
  if(p&&t>=30.59&&t<31.69)collect(p,table,under,t)
  // He bends over the film as he cuts it, and straightens as the cassette comes out.
  if(p)p.pose.reach=(p.pose.reach??0)+bow*during(t,24.42,26.02,27.265,28.77)
  if(p)stereoGrip(c,p,camera,[[2,0,during(t,8.62,9.93,30.59,31.49)]])
  const control=c?.control
  const task=control&&t>=20.42?control.bench.keep('unload',()=>new Unload(t,spot,s.age)):undefined
  if(task&&p)task.request(control!,p,t,camera)
  const parts=control||t<20.42?seated(camera):new Unload(t,spot).snapshot(camera,t)
  const packed=t>=43.35&&(!task||task.offered)
  if(p){
    if(!task||task.offered)parts.cassette=pass(c,p,parts.cassette,t)
    p.pose.stereoFilm=packed&&!task
    // He holds the camera while the commander opens it, and takes his weight to the other boot meanwhile.
    p.pose.shift=(p.pose.shift??0)+.07*during(t,22.6,24.2,26,27.8)
  }
  drawStereo(f,camera,parts,packed)
  return camera
}
