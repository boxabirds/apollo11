import type {Vector3} from 'three'
import {DEG} from '../flight/math.ts'
import type {Camera} from '../gpu/geometry.ts'
import {app,canvas} from './kit.ts'

const margin=34 // px from the edge of the picture to the arrow's centre
const size=26 // px

/** While the player holds the camera through a key moment, a small arrow
 * at the edge of the picture points to what the director is showing, if
 * that is out of the picture. Letting go brings it back. */
export class SubjectArrow{
  private el?:HTMLElement
  /** Pass no camera to hide the arrow. */
  update(cam:Camera|undefined,subject:Vector3){
    const at=cam&&this.place(cam,subject)
    if(!at){if(this.el)this.el.hidden=true;return}
    const el=this.el??=this.create()
    el.hidden=false
    el.style.transform=`translate(${at.x-size/2}px,${at.y-size/2}px) rotate(${at.turn}rad)`
  }
  private place(cam:Camera,subject:Vector3){
    const d=subject.clone().sub(cam.eye)
    const x=d.dot(cam.right),y=d.dot(cam.up),z=d.dot(cam.forward)
    const tan=Math.tan(cam.fov*DEG/2)
    if(z>0&&Math.abs(x/z)<tan*cam.aspect&&Math.abs(y/z)<tan)return
    // Behind the camera, the shorter turn is still towards its side.
    const dx=x||1e-9,dy=-y
    const box=canvas.getBoundingClientRect()
    const hw=box.width/2-margin,hh=box.height/2-margin
    const k=Math.min(hw/Math.abs(dx),hh/Math.abs(dy||1e-9))
    return {x:box.left+box.width/2+dx*k,y:box.top+box.height/2+dy*k,turn:Math.atan2(dy,dx)}
  }
  private create(){
    const el=document.createElement('div')
    el.className='subject-arrow'
    el.setAttribute('aria-hidden','true')
    Object.assign(el.style,{position:'fixed',left:'0',top:'0',width:size+'px',height:size+'px',pointerEvents:'none',zIndex:'5',
      filter:'drop-shadow(0 0 3px rgba(0,0,0,.8))'})
    el.innerHTML=`<svg viewBox="0 0 24 24" width="${size}" height="${size}"><path d="M5 4l15 8-15 8 4-8z" fill="#fff"/></svg>`
    app.append(el)
    return el
  }
}
