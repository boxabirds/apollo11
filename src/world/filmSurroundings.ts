import type {Matrix4} from 'three'
import type {Frame} from '../gpu/geometry.ts'

// Where eagle.wgsl finds what the film mirrors. These uniforms hold the
// Earth's map tiles in flight and the first-stage engines at launch, and
// are free on the lunar surface.
const eagleAt=112,stack=116,men=[[118,142],[140,143]] // x and z, then y
const stackTop=6.6,deckTop=3.15 // m, both stages standing, and the lower one left behind
const nobody=-1e4               // m, out of every ray's way
/** craft: the frame of the descent stage. floor: height of the ground under it. */
export function filmSurroundings(f:Frame,craft:Matrix4,floor:number,whole:boolean,crew:(Matrix4|undefined)[]){
  const p=f.params,e=craft.elements
  p[eagleAt]=e[12];p[eagleAt+1]=e[13];p[eagleAt+2]=e[14];p[eagleAt+3]=Math.atan2(-e[2],e[0])
  p[stack]=floor;p[stack+1]=whole?stackTop:deckTop
  men.forEach(([at,up],i)=>{
    const m=crew[i]?.elements
    p[at]=m?m[12]:0;p[at+1]=m?m[14]:0;p[up]=m?m[13]:nobody
  })
}
