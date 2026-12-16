import type {Matrix4} from 'three'
import {M,V} from './geometry.ts'

export const channels=4
/** A positive code packs an instance and a material. Negative codes
 * identify the sky, ocean or a translucent effect, including its type. */
export interface Hit {
  id:string
  kind:number
  index:number
  variant:number
  local:[number,number,number]
  position:[number,number,number]
  u:number
  v:number
  /** Seen through the cabin glass. Its position belongs to frame.outside. */
  outside?:boolean
}
const ground=[19,43]
/** Part identities read back from one exposure. Every later question about
 * the same view, such as what lies under the mouse, needs no GPU work. */
export class SceneMap{
  private poses=new Map<number,Matrix4>()
  constructor(readonly cols:number,readonly rows:number,private left:number,private top:number,
    private du:number,private dv:number,private pixels:Float32Array,private names:string[],
    private instances:Float32Array,private outer:(index:number)=>boolean){}
  /** Equal for two cells on the same instance and material. */
  code(x:number,y:number){return this.pixels[(y*this.cols+x)*channels+3]}
  ground(x:number,y:number){const code=this.code(x,y);return code>0&&ground.includes(code&255)}
  column(u:number){return Math.max(0,Math.min(this.cols-1,Math.floor((u-this.left)/this.du)))}
  row(v:number){return Math.max(0,Math.min(this.rows-1,Math.floor((v-this.top)/this.dv)))}
  hit(x:number,y:number):Hit{
    const k=(y*this.cols+x)*channels,code=Math.round(this.pixels[k+3])
    const index=code>0?(code>>>8)-1:-1
    const p=V().fromArray(this.pixels,k),local=p.toArray()
    if(index>=0){
      let pose=this.poses.get(index)
      if(!pose)this.poses.set(index,pose=M().fromArray(this.instances,index*24))
      p.applyMatrix4(pose)
    }
    return {id:this.names[index]??'',kind:code>0?code&255:code,index,local,position:p.toArray(),
      variant:index<0?0:this.instances[index*24+17],u:this.left+(x+.5)*this.du,v:this.top+(y+.5)*this.dv,
      outside:index>=0&&this.outer(index)}
  }
  /** Keep precise selections on the solid surface. Snap only background
   * hits to a narrow strut, rope or tool inside the circle of cells. */
  near(u:number,v:number,reach:number){
    const cx=this.column(u),cy=this.row(v)
    let x=cx,y=cy,best=Infinity
    for(let j=Math.max(0,cy-reach);j<=Math.min(this.rows-1,cy+reach);j++)for(let i=Math.max(0,cx-reach);i<=Math.min(this.cols-1,cx+reach);i++){
      const code=this.code(i,j),d2=(i-cx)**2+(j-cy)**2
      const score=d2+(code<=0||ground.includes(code&255)?reach*reach+.01:0)
      if(score<best){best=score;x=i;y=j}
    }
    return this.hit(x,y)
  }
}
