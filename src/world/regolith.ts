import {ground} from '../flight/terrain.ts'
import {MOON} from '../flight/dynamics.ts'
import {clamp,TAU,random,mix} from '../flight/math.ts'
import type {Prints} from '../flight/scuffs.ts'
import {Vertices,VERTEX_BYTES} from '../gpu/geometry.ts'

export type Landscape={vertices:Uint8Array<ArrayBuffer>,indices:Uint32Array<ArrayBuffer>}
/**
 * Graded, staggered triangular mesh. Merge neighbouring rings by angle
 * instead of duplicating edge vertices. All triangles meet on shared edges.
 * Near the landing zone spacing approaches the width of a boot. At the
 * horizon the mesh follows lunar curvature to the local tangent.
 */
export function landscape(detail=1,x0=0,z0=0,micro=false):Landscape{
  const rand=random(6291969)
  const rings:{radius:number,count:number,start:number,offset:number,dr:number}[]=[]
  let total=1
  // Concentrate the existing terrain triangulation under the first
  // impression. Widen the rings gradually. There is no overlay or seam.
  const spacing=micro?.00186:.082
  for(let r=spacing*detail,j=0;r<149000;j++){
    const floor=micro?clamp((r-.191)*.129,spacing,.082):.082
    const dr=Math.max(floor,(r-8)*.0135,(r-65)*.023,(r-9200)*.045)*detail
    const count=Math.max(6,Math.min(875,Math.round(TAU*r/dr)))
    rings.push({radius:r,count,start:total,offset:j%2?.46:0,dr})
    total+=count
    r+=dr
  }
  const verts=new Vertices(total)
  const indices=new Uint32Array((2*total-2-rings.at(-1)!.count)*3)
  function vertex(id:number,x:number,z:number,dr:number){
    const y=ground(x,z),p=Math.min(4,.037+dr*.21)
    const mid=y-(x*x+z*z)/(2*MOON.radius)
    const l=ground(x-p,z),r=ground(x+p,z),a=ground(x,z-p),b=ground(x,z+p)
    verts.position(id,x,mid,z)
    verts.normal(id,l-r+2*p*x/MOON.radius,2*p,a-b+2*p*z/MOON.radius)
    const occlusion=clamp((l+r+a+b-4*y)/p,-.15,.68)
    const g=Math.round(152*(1-.26*occlusion))
    verts.paint(id,(g+3)*65536+(g+1)*256+g-3,19)
  }
  vertex(0,x0,z0,spacing)
  let k=0
  for(let j=0;j<rings.length;j++){
    const {start:out,radius,count:n,offset,dr}=rings[j]
    for(let i=0;i<n;i++){
      const theta=(i+offset+(rand()-.5)*.28)/n*TAU
      const r=radius+dr*(rand()-.5)*.21
      vertex(i+out,x0+Math.sin(theta)*r,z0+Math.cos(theta)*r,dr)
    }
    if(!j){
      for(let i=0;i<n;i++){indices[k++]=0;indices[k++]=out+i;indices[k++]=out+(i+1)%n}
      continue
    }
    const {start:inner,count:m,offset:offset0}=rings[j-1]
    for(let i=0,t=0;i<m||t<n;){
      indices[k++]=inner+i%m
      indices[k++]=out+t%n
      if(i<m && (t>=n||(i+.5+offset0)/m<(t+.5+offset)/n))indices[k++]=inner+ ++i%m
      else indices[k++]=out+ ++t%n
    }
  }
  return {vertices:verts.bytes,indices}
}

// Only refine the contact area. The two triangles sharing an edge make
// the same decision at its midpoint and get the very same vertex. Keep
// the original surface plane until the GPU displaces it on touchdown.
export function refinePads(mesh:Landscape,pads:NonNullable<Prints['pads']>,mobile=false):Landscape{
  if(!pads.length)return mesh
  const src=mesh.vertices,p=new Float32Array(src.buffer,src.byteOffset,src.length/4)
  const n=src.length/VERTEX_BYTES,stop=(mobile?.042:.03)**2
  const mid=new Map<number,number>()
  const extra:number[]=[],parents:number[]=[],out:number[]=[]
  const coord=(i:number,k:number)=>i<n?p[6*i+k]:extra[3*(i-n)+k]
  let x=0,z=0
  function edge(a:number,b:number){
    const dx=coord(a,0)-coord(b,0),dz=coord(a,2)-coord(b,2)
    const d=dx*dx+dz*dz
    if(d<=stop)return 0
    const u=coord(a,0)-.5*dx-x,v=coord(a,2)-.5*dz-z
    return u*u+v*v<.68**2?d:0
  }
  function divide(a:number,b:number,c:number){
    const ab=edge(a,b),bc=edge(b,c),ca=edge(c,a)
    if(!ab&&!bc&&!ca){out.push(a,b,c);return}
    if(bc>ab&&bc>=ca)[a,b,c]=[b,c,a]
    else if(ca>ab&&ca>bc)[a,b,c]=[c,a,b]
    const key=Math.min(a,b)*2**26+Math.max(a,b)
    let m=mid.get(key)
    if(m===undefined){
      m=n+mid.size
      mid.set(key,m);parents.push(a,b)
      for(let k=0;k<3;k++)extra.push(.5*(coord(a,k)+coord(b,k)))
    }
    divide(a,m,c);divide(m,b,c)
  }
  const indices=mesh.indices
  let start=0
  for(let i=0;i<indices.length;i+=3){
    const a=indices[i],ax=p[6*a],az=p[6*a+2]
    if(Math.abs(ax-pads[0][0])>10||Math.abs(az-pads[0][1])>10)continue
    for(const pad of pads){
      x=pad[0];z=pad[1]
      if(Math.abs(ax-x)>1.32||Math.abs(az-z)>1.32)continue
      for(let j=start;j<i;j++)out.push(indices[j])
      divide(a,indices[i+1],indices[i+2])
      start=i+3
      break
    }
  }
  if(!mid.size)return mesh
  const v=new Vertices(n+mid.size)
  v.bytes.set(src)
  for(let j=0;j<mid.size;j++){
    const a=parents[2*j]*VERTEX_BYTES,b=parents[2*j+1]*VERTEX_BYTES
    v.position(n+j,extra[3*j],extra[3*j+1],extra[3*j+2])
    v.normal(n+j,v.n[a+12]+v.n[b+12],v.n[a+13]+v.n[b+13],v.n[a+14]+v.n[b+14])
    for(let k=16;k<20;k++)v.bytes[(n+j)*VERTEX_BYTES+k]=Math.round(.5*(v.bytes[a+k]+v.bytes[b+k]))
  }
  const faces=new Uint32Array(out.length+indices.length-start)
  faces.set(out);faces.set(indices.subarray(start),out.length)
  return {vertices:v.bytes,indices:faces}
}

/** A periodic height field with grains, sub-metre impacts and clods.
 * Different bands rotate by integer lattice vectors so that both slopes
 * and values agree at every wrap. Pack signed gradient, height and albedo. */
export function regolith(size:number){
  const rnd=random(201969)
  const height=new Float32Array(size*size)
  const albedo=new Float32Array(size*size)
  const mask=size-1
  const smooth=(v:number)=>v*v*(3-2*v)
  for(const [a,b,magnitude,weight] of [[3,2,1.42,.1],[4,7,1.18,.074],[17,5,.812,.062],[19,29,.53,.05],[69,9,.27,.048],[103,91,.207,.048],[79,244,.143,.041],[482,187,.082,.063]]){
    // Reduce every lattice corner modulo the two period vectors.
    // With coprime a and b the quotient has a²+b² unique values.
    const n=a*a+b*b
    const layers=Float32Array.from({length:n},()=>rnd()-.5)
    for(let z=0,k=0;z<size;z++)for(let x=0;x<size;x++,k++){
      const u=(x*a+z*b)/size,v=(z*a-x*b)/size
      const i=Math.floor(u),j=Math.floor(v)
      const get=(x:number,z:number)=>layers[((x*a-z*b)%n+n)%n]
      const f=smooth(u-i),g=smooth(v-j)
      const noise=mix(mix(get(i,j),get(i+1,j),f),mix(get(i,j+1),get(i+1,j+1),f),g)
      height[k]+=noise*magnitude
      albedo[k]+=noise*weight
    }
  }
  const at=(x:number,z:number)=>(z&mask)*size+(x&mask)
  for(let i=0;i<size*size*.015;i++){
    const x=rnd()*size,z=rnd()*size
    const crater=rnd()<.13
    const radius=(.87+(crater?21:7.8)*rnd()**5)*size/1024,extent=Math.ceil(radius*1.6)
    const amplitude=(.17+.27*rnd())*radius
    const ratio=.7+rnd()*.6,tilt=rnd()-.5,shade=(rnd()-.52)*.32
    for(let j=-extent;j<=extent;j++)for(let p=-extent;p<=extent;p++){
      const h=Math.floor(x)+p,v=Math.floor(z)+j
      const q=(h-x+tilt*(v-z))/radius,b=(v-z)/radius*ratio,t=Math.sqrt(q*q+b*b)
      const k=at(h,v)
      if(crater){
        if(t>1.38)continue
        const rim=Math.max(0,1-Math.abs(t-.77)/.43)
        height[k]+=amplitude*(.135*rim*rim-.48*smooth(clamp(1-t/.73)))
        albedo[k]+=.055*rim-.06*clamp(1-t/.7)
      }else if(t<1){
        const mound=1-t*t
        height[k]+=amplitude*mound*(.83+.27*rnd())
        albedo[k]+=shade*mound
      }
    }
  }
  // One height unit is one texel in the unscaled material. Quantise
  // before differentiating so the normals match the stored heights.
  const result=new Uint8Array(size*size*4)
  const pack=(x:number)=>255*clamp(x+.5)
  for(let i=0;i<height.length;i++){
    result[4*i+2]=pack(height[i]/12)
    height[i]=(result[4*i+2]/255-.5)*12
  }
  for(let z=0,k=0;z<size;z++)for(let x=0;x<size;x++,k++){
    const l=height[at(x-1,z)],r=height[at(x+1,z)],a=height[at(x,z-1)],b=height[at(x,z+1)]
    result[4*k]=pack((l-r)*.46)
    result[4*k+1]=pack((a-b)*.46)
    result[4*k+3]=pack(albedo[k]+.168*(rnd()-.5))
  }
  return result
}

// Nested square grids for the globe seen from orbit. Each vertex carries its
// column and row, and the half width and order of its grid. The shader puts
// it on a fixed longitude and latitude (lunarLattice in lunar.wgsl), and
// fetches the height there from the survey textures.
export const capGrids=8
const strip=12
export const capHalf=(small:boolean)=>small?64:84
export function lunarCap(small:boolean):Landscape{
  const n=capHalf(small),inner=2*n+1,outer=2*n+3
  const v=new Vertices(inner**2+(capGrids-1)*outer**2)
  // Both kinds of cell are cut along the same diagonal. The shader halves
  // a grid along it when one turns into the next.
  const idx=new Uint32Array(6*((2*n)**2+(capGrids-1)*((2*n+2)**2-n*n)))
  let k=0,first=0
  for(let order=0;order<capGrids;order++){
    const w=order?outer:inner,origin=order?0:-n
    const hole=(i:number)=>order>0&&i>n/2&&i<=n*1.5
    for(let j=0;j<w;j++)for(let i=0;i<w;i++){
      const a=first+j*w+i
      v.position(a,i+origin,16*n+order,j+origin)
      v.normal(a,0,1,0);v.paint(a,0xffffff,43)
    }
    // Narrow strips let the graphics processor reuse the row before.
    for(let edge=0;edge<w-1;edge+=strip)for(let j=0;j<w-1;j++)
      for(let i=edge;i<Math.min(w-1,edge+strip);i++){
        if(hole(i)&&hole(j))continue
        const a=first+j*w+i
        idx[k++]=a;idx[k++]=a+1;idx[k++]=a+w+1
        idx[k++]=a;idx[k++]=a+w+1;idx[k++]=a+w
      }
    first+=w*w
  }
  return {vertices:v.bytes,indices:idx}
}
