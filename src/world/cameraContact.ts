import {smooth} from '../flight/math.ts'
import {V,M,X,child} from '../gpu/geometry.ts'
import {grasp,type Actor} from './fieldKit.ts'
import {chestOf} from './carried.ts'
import {cameraGrip,leftGrip,cameraFrame} from './dataCamera.ts'
import {panel,rodPanel} from './gloveContact.ts'
import type {Matrix4} from 'three'

import {block,drum,locate,proximity} from './contactGeometry.ts'
import type {PressureCover} from '../cloth/cover.ts'

/** In the camera frame, in metres. Keep the gap under the lens and
 * between the magazine and the trigger, where the gloved hand fits. */
export const cameraHulls=[
  block(.047,.065,.054,M(0,-.019,.006)),block(.045,.044,.034,M(0,-.006,-.085)),
  drum(.041,.042,M(0,0,.094).multiply(X(Math.PI*.5))),
  block(.022,.011,.068,M(0,-.096,-.019)),block(.0165,.067,.024,M(0,-.17,.018)),
  block(.018,.035,.006,M(-.005,-.127,-.086))
]

/** The soft outer sleeves take the last few millimetres of contact
 * against the housing after the articulated arm solver clears the bone.
 * Project in chest coordinates, just like the hatch compression pass. */
export function pressSleeves(cloth:PressureCover,chest:Matrix4,cameras:Matrix4[]){
  if(!cameras.length)return
  const inverse=chest.clone().invert(),point=V(),n=V()
  for(const camera of cameras){
    const local=inverse.clone().multiply(camera)
    const volumes=cameraHulls.map(part=>locate(part,local))
    const center=V().setFromMatrixPosition(local)
    for(const {arm} of cloth.pattern.limb)for(const ring of arm)for(const index of ring){
      point.fromArray(cloth.p,3*index)
      if(point.distanceToSquared(center)>.29**2)continue
      for(let j=0;j<3;j++){
        let moved=false
        for(const v of volumes){
          if(point.distanceToSquared(v.center)>(v.reach+.009)**2)continue
          const gap=proximity(point,v,n)
          if(gap<.005){
            point.addScaledVector(n,.005-gap)
            moved=true
          }
        }
        if(!moved)break
      }
      point.toArray(cloth.p,3*index)
    }
  }
}

// Do not lean away from the trigger as the hand approaches. It is
// attached to the chest and moves with it, unlike a fixed work surface.
export function braceCamera(actor:Actor,reach:number){
  if(reach>0)actor.pose.poise={weight:smooth(.03,.44,reach),da:0,dz:0}
}

/** The forefinger reaches the trigger from below the motor. The
 * supporting hand cups the side of the case at the left-hand tab.
 * Keep the trigger cylindrical for the independent finger pad limits. */
export function cameraHand(actor:Actor,path:Matrix4,weight:number,right=true){
  if(weight<=0)return
  const p=actor.pose
  p.cameraGrips=(p.cameraGrips??0)|(right?1:2)
  p[right?'facesRight':'facesLeft']=cameraHulls.map(h=>locate(h,path))
  if(right){
    grasp(actor,true,path,[...cameraGrip],V(0,-1),weight,.022)
    p.shaftRight={a:V(0,-.229,.017).applyMatrix4(path),b:V(0,-.111,.017).applyMatrix4(path),r:.021}
    p.palmRight=V(1,0,.203).normalize().transformDirection(actor.frame)
    p.signedRight=true
    p.axisWeightRight=26
  }else{
    grasp(actor,false,path,[...leftGrip],V(0,1),weight,.031)
    p.palmLeft=V(-1,0,-.147).normalize().transformDirection(path)
    p.signedLeft=true
    p.gripLeft=.757*smooth(.945,.999,weight)+.09
    p.axisWeightLeft=10
  }
}

/** In the camera frame. The front of the lens projects 136 mm past the
 * optical centre. The trigger and the shoe occupy quite different spaces.
 * Keep the recess behind the grip open for the fingers. */
export function cameraParts(camera:Matrix4){
  return {
    box:panel(child(camera,0,-.019,.006),.047,.065,.054),
    back:panel(child(camera,0,-.006,-.085),.045,.044,.034),
    lens:rodPanel(child(camera,0,0,.094,Math.PI*.5),.041,.042),
    shoe:panel(child(camera,0,-.096,-.019),.022,.011,.068),
    trigger:panel(child(camera,0,-.17,.018),.0165,.067,.024)
  }
}

// Test the moving arm and the articulated glove. The trigger is an
// intentional contact when taking a picture. Keep both sleeves off the
// case even while the camera is being taken off the slide.
export function protectCamera(actor:Actor,other?:Actor){
  const pose=actor.pose,c=pose.camera
  if(!c)return
  const frame=cameraFrame(c,chestOf(actor),[]),parts=cameraParts(frame)
  // The final suit pose includes the other arm's work, idle motion and
  // the slope under the feet. Close on the slide on that pose.
  if(c.mount>.001&&!pose.handArc&&(c.held||!c.other)){
    if((pose.cameraGrips??0)&1&&pose.right){
      pose.right=V(...cameraGrip).applyMatrix4(frame)
      pose.rightAxis=V(0,-1).transformDirection(frame)
      pose.shaftRight={a:V(0,-.229,.017).applyMatrix4(frame),b:V(0,-.111,.017).applyMatrix4(frame),r:.021}
      pose.facesRight=cameraHulls.map(h=>locate(h,frame))
    }
    if((pose.cameraGrips??0)&2&&pose.left){
      pose.left=V(...leftGrip).applyMatrix4(frame)
      pose.leftAxis=V(0,1).transformDirection(frame)
      pose.facesLeft=cameraHulls.map(h=>locate(h,frame))
    }
  }
  if(other){
    const center=V().setFromMatrixPosition(frame)
    const hip=V(0,1.11).applyMatrix4(other.frame)
    if(center.distanceToSquared(hip)<1.12**2)(other.pose.nearCameras??=[]).push(frame)
  }
  const line=(x:number,y:number,z:number,Z:number,r:number,solid=true)=>({
    a:V(x,y,z).applyMatrix4(frame),b:V(x,y,Z).applyMatrix4(frame),r,solid,rigid:true
  })
  // Both partners must find elbow room around a worn camera. Keep
  // the rail clear for the receiving glove during a transfer.
  if(other&&c.mount>.99&&!c.held&&other.pose.nearCameras?.includes(frame)){
    const guards=other.pose.guards??=[]
    guards.push(line(0,-.014,-.083,.017,.067),line(0,0,.038,.098,.049),
      line(0,-.071,-.036,.037,.044),{
        a:V(0,-.103,.012).applyMatrix4(frame),b:V(0,-.218,.018).applyMatrix4(frame),r:.032,solid:true,rigid:true
      })
  }
  const guards=pose.guards??=[]
  const clear=!c.held&&!c.other
  guards.push(line(0,-.014,-.083,.017,.067,clear),line(0,0,.038,.098,.049,clear),
    line(0,-.071,-.036,.037,.044,clear),{
      a:V(0,-.103,.012).applyMatrix4(frame),b:V(0,-.218,.018).applyMatrix4(frame),r:.032,solid:clear,rigid:true
    })
  if(c.mount<.999)return
  for(const left of [false,true]){
    const goal=left?pose.left:pose.right
    if(!goal||V().setFromMatrixPosition(frame).distanceToSquared(goal)>.52**2)continue
    const p=goal.clone().applyMatrix4(frame.clone().invert())
    const handle=!left&&Math.abs(p.x)<.027&&Math.abs(p.y+.174)<.05&&Math.abs(p.z-.017)<.041
    const support=left&&p.distanceToSquared(V(...leftGrip))<.044**2
    const barriers=left?(pose.panels??=[]):(pose.rightPanels??=[])
    barriers.push(parts.lens)
    if(!support)barriers.push(parts.back)
    if(!handle)barriers.push(parts.trigger,parts.shoe)
    if(!handle&&!support)barriers.push(parts.box)
  }
}
