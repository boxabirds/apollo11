import type {Matrix4} from 'three'
import {facets,type Collider,type StaticSurface} from './staticSurface.ts'

type Location={side:number,along:number}
type Band=readonly [low:number,high:number,start:number,end:number,radius:number]
const facetsPerBand=16
const sides=Array.from({length:facetsPerBand},(_,i)=>{
  const a=i*2*Math.PI/facetsPerBand
  return {u:Math.cos(a),v:Math.sin(a)}
})
// A triangle clipped by N half planes has at most N+3 corners. Reuse
// scratch space per JS thread. No per-face allocations in the walk loop.
const cuts=new Float64Array(facetsPerBand),slope=cuts.slice(),edge=cuts.slice()
const nx=cuts.slice(),nz=cuts.slice()
const clipA=new Float64Array((3+facetsPerBand)*3),clipB=clipA.slice()
let projected=new Float64Array(3*64)

function clip(i0:number,i1:number,i2:number,countPlanes:number,highest:number,contact:Location|undefined,face:number,ny:number){
  let src=clipA,dst=clipB,count=9
  for(let j=0;j<9;j++){
    const k=j<3?i0:j<6?i1:i2
    src[j]=projected[3*k+j%3]
  }
  for(let i=0;i<countPlanes;i++){
    const u=nx[i],v=nz[i],bound=cuts[i]
    let next=0,k=count-3
    let last=u*src[k]+v*src[k+1]-bound
    for(let j=0;j<count;j+=3){
      const d=u*src[j]+v*src[j+1]-bound
      if((last>0)!==(d>0)){
        const w=last/(last-d)
        for(let a=0;a<3;a++)dst[next++]=src[k+a]+w*(src[j+a]-src[k+a])
      }
      if(d<=0){
        dst[next++]=src[j];dst[next++]=src[j+1];dst[next++]=src[j+2]
      }
      k=j;last=d
    }
    if(!next)return highest
    const tmp=src;src=dst;dst=tmp;count=next
  }
  for(let j=0;j<count;j+=3){
    const above=face<0?0:(src[j]*nx[0]+src[j+1]*nz[0]-edge[face])/(slope[face]*ny)
    if(src[j+2]-above<=highest)continue
    highest=src[j+2]-above
    if(contact){contact.side=src[j];contact.along=src[j+1]}
  }
  return highest
}

// In the plane of the rotated sole project *parallel to gravity*.
// Projected x and z stay fixed when the whole boot moves vertically.
// The third coordinate is the reference plane's elevation at which
// that vertex would touch the base. Clip whole triangles, including
// facets with all three vertices outside opposite edges of the boot.
function required(solid:Collider,m:Matrix4,bands:readonly Band[],min:number,point?:Location){
  const a=m.elements
  const ny=a[5]
  if(ny<=1e-5)throw Error('Support surface is not upright')
  const {vertices,index}=facets(solid)
  if(vertices.length*3>projected.length)projected=new Float64Array(vertices.length*3)
  let j=0,max=-Infinity
  for(const p of vertices){
    const x=p.x-a[12],z=p.z-a[14]
    const q=(a[4]*x+a[6]*z)/ny
    projected[j++]=a[0]*x+a[2]*z-a[1]*q
    projected[j++]=a[8]*x+a[10]*z-a[9]*q
    projected[j++]=p.y+q
    max=Math.max(max,p.y+q)
  }
  for(const [low,high,heel,toe,r]of bands){
    const dh=low/ny
    if(max<=min+dh)continue
    for(let i=0;i<facetsPerBand;i++){
      const {u,v}=sides[i]
      nx[i]=u;nz[i]=v
      slope[i]=-(u*a[1]+v*a[9])/ny
      cuts[i]=edge[i]=r+(v>0?toe:heel)*v+slope[i]*low
    }
    // The lower cap is a polygon in the projection plane. The side
    // faces that point downward also contribute, each at its own
    // elevation. Treating the entire outline as the bottom face would
    // make a pitched object float even above a level plinth.
    for(let face=-1;face<facetsPerBand;face++){
      if(face>=0){
        const speed=slope[face]
        if(speed<1e-9)continue
        const {u,v}=sides[face]
        nx[0]=u;nz[0]=v;cuts[0]=edge[face]+speed*(high-low)
        nx[1]=-u;nz[1]=-v;cuts[1]=-edge[face]
        for(let i=2;i<4;i++){
          const adj=(face+facetsPerBand+(i===2?-1:1))%facetsPerBand
          const ratio=slope[adj]/speed
          nx[i]=sides[adj].u-u*ratio;nz[i]=sides[adj].v-v*ratio
          cuts[i]=edge[adj]-edge[face]*ratio
        }
      }
      for(let k=0;k<index.length;k+=3){
        const b=index[k],c=index[k+1],d=index[k+2],limit=min+dh
        if(projected[3*b+2]<=limit&&projected[3*c+2]<=limit&&projected[3*d+2]<=limit)continue
        const highest=clip(b,c,d,face<0?facetsPerBand:4,limit,point,face,ny)
        if(highest>limit)min=highest-dh
      }
    }
  }
  return min
}

/** A compound support contour, made of rounded-end prisms in an
 * object's local frame. The limit is an absolute world elevation,
 * independent of the requested translation or the object identity. */
export class SupportVolume{
  private bound=0
  constructor(private bands:readonly Band[]){
    for(const [low,high,a,b,r]of bands){
      const length=Math.max(Math.abs(a),Math.abs(b))+r/Math.cos(Math.PI/facetsPerBand)
      this.bound=Math.max(this.bound,Math.hypot(length,Math.max(Math.abs(low),Math.abs(high))))
    }
  }
  limit(surface:StaticSurface,m:Matrix4,min=-Infinity,point?:Location){
    const a=m.elements,x=a[12],z=a[14]
    for(const solid of surface.nearby(x,z,this.bound)){
      if(solid.top+this.bound<=min)continue
      if((x-solid.x)**2+(z-solid.z)**2>(solid.radius+this.bound)**2)continue
      min=required(solid,m,this.bands,min,point)
    }
    return min
  }
}
