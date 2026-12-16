import type {Vector3} from 'three'
import {V,type Camera} from '../gpu/geometry.ts'

/** The study specimen has its original scale in metres. Keep the surface
 * points in 3D so that zooming or orbiting cannot change their distance. */
export class Caliper{
  private a?:Vector3
  private b?:Vector3
  get length(){return this.a&&this.b?1000*this.a.distanceTo(this.b):undefined}
  get hint(){
    const value=this.length
    if(value!==undefined)return value.toFixed(1)+' mm · Select again to start over'
    return this.a?'Mark the second point':'Mark two points on the rock'
  }
  mark(p:[number,number,number]){
    if(this.a&&!this.b)this.b=V(...p)
    else {this.a=V(...p);this.b=undefined}
  }
  project(cam:Camera){
    if(!this.a)return
    const point=(v:Vector3)=>{
      const p=cam.ndc(v)
      return {x:(50+50*p.x).toFixed(4)+'%',y:(50-50*p.y).toFixed(4)+'%'}
    }
    return {a:point(this.a),b:this.b?point(this.b):undefined}
  }
}

export const marks='<svg class="caliper" aria-hidden="true" width="100%" height="100%" style="display:none">'+
  '<line/><circle r="5"/><circle r="5"/></svg>'

export function projectMarks(svg:SVGSVGElement,caliper:Caliper,cam:Camera){
  const pair=caliper.project(cam)
  if(!pair)return
  const {a,b}=pair
  const [line,start,end]=svg.children
  if(start.getAttribute('cx')===a.x&&start.getAttribute('cy')===a.y&&
     end.getAttribute('cx')===(b?.x??'0%')&&end.getAttribute('cy')===(b?.y??'0%')&&svg.style.display==='block')return
  svg.style.display='block'
  start.setAttribute('cx',a.x);start.setAttribute('cy',a.y)
  line.setAttribute('visibility',b?'visible':'hidden')
  end.setAttribute('visibility',b?'visible':'hidden')
  end.setAttribute('cx',b?.x??'0%');end.setAttribute('cy',b?.y??'0%')
  if(b){
    line.setAttribute('x1',a.x);line.setAttribute('y1',a.y)
    line.setAttribute('x2',b.x);line.setAttribute('y2',b.y)
  }
}
