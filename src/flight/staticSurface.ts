import {Vector3,type Matrix4} from 'three'

export type Horizontal={x:number,z:number}
export type Facets={vertices:Vector3[],index:number[]}
export type Collider=Horizontal&{
  matrix:Matrix4,source:Facets,bed:number,top:number,radius:number
}
const posed=new WeakMap<Collider,Facets>()

/** Preserve the mesh's actual triangulation, including overhangs.
 * Transform vertices once, when a narrow-phase query first needs them. */
export function facets(solid:Collider){
  let shape=posed.get(solid)
  if(!shape){
    const {vertices,index}=solid.source
    shape={vertices:vertices.map(v=>v.clone().applyMatrix4(solid.matrix)),index}
    posed.set(solid,shape)
  }
  return shape
}

const cells=(v:number)=>Math.floor(v/1.6)
const key=(i:number,j:number)=>i*65536+j
// A little extra space in each bin turns the common case of a short
// boot or suit sweep into a single lookup, even at the edge of a cell.
const apron=.89
const empty:readonly Collider[]=[]

/** A continuous height field plus arbitrary indexed rigid solids.
 * Coordinates are world metres, Y up. The spatial index and contact
 * routines are independent of the renderer and instance names. */
export class StaticSurface{
  private bins=new Map<number,Collider[]>()
  constructor(readonly ground:(x:number,z:number)=>number){}
  add<T extends {matrix:Matrix4}>(instance:T,source:Facets,bed?:number):T&Collider{
    const {matrix}=instance
    const x=matrix.elements[12],z=matrix.elements[14]
    const p=new Vector3()
    let top=-Infinity,span=0
    for(const v of source.vertices){
      p.copy(v).applyMatrix4(matrix)
      top=Math.max(top,p.y)
      span=Math.max(span,(p.x-x)**2+(p.z-z)**2)
    }
    const radius=Math.sqrt(span),d=radius+apron
    const solid={...instance,x,z,source,top,radius,bed:bed??this.ground(x,z)}
    for(let i=cells(x-d);i<=cells(x+d);i++)for(let j=cells(z-d);j<=cells(z+d);j++){
      const k=key(i,j),group=this.bins.get(k)
      if(group)group.push(solid)
      else this.bins.set(k,[solid])
    }
    return solid
  }

  /** Candidate solids only. Longer sweeps collect each neighbour once. */
  nearby(x:number,z:number,reach=0):readonly Collider[]{
    if(reach<=apron)return this.bins.get(key(cells(x),cells(z)))??empty
    const d=reach-apron
    const out=new Set<Collider>()
    for(let i=cells(x-d);i<=cells(x+d);i++)for(let j=cells(z-d);j<=cells(z+d);j++){
      const bin=this.bins.get(key(i,j))
      if(bin)for(const solid of bin)out.add(solid)
    }
    return Array.from(out)
  }

  /** Vertical ray against the bed and all nearby triangles. A covered
   * or downward-facing facet cannot override the highest intersection. */
  height(x:number,z:number){
    let h=this.ground(x,z)
    for(const s of this.nearby(x,z)){
      if(s.top<=h||(s.x-x)**2+(s.z-z)**2>s.radius*s.radius+1e-12)continue
      const {vertices,index}=facets(s)
      for(let j=0;j<index.length;j+=3){
        const a=vertices[index[j]],b=vertices[index[j+1]],c=vertices[index[j+2]]
        const ux=b.x-a.x,uz=b.z-a.z,vx=c.x-a.x,vz=c.z-a.z
        const det=ux*vz-uz*vx
        if(Math.abs(det)<1e-14)continue
        const dx=x-a.x,dz=z-a.z
        const u=(dx*vz-dz*vx)/det,v=(dz*ux-dx*uz)/det
        if(u>=-1e-8&&v>=-1e-8&&u+v<=1+1e-8)h=Math.max(h,a.y+u*(b.y-a.y)+v*(c.y-a.y))
      }
    }
    return h
  }
}
