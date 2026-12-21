import {random,TAU} from '../flight/math.ts'
import {VERTEX_BYTES,Vertices} from '../gpu/geometry.ts'
import type {Landscape} from './regolith.ts'

// Decorative, centimetre-scale fragments. A site-space cell keeps the
// same clast when the terrain worker changes its centre or mesh spacing.
// Anchor it on the actual triangle, including the local slope, to avoid
// a sliver of daylight between a stone and its shadow.
const edge=.31,reach=27,sides=6
const count=2*sides+1,faces=3*sides

export type Bed=Landscape&{rings:Uint32Array,high:number}
export function pebbleLimit(rings:Uint32Array,radius:number){
  return rings[Math.max(0,Math.min(rings.length-1,Math.ceil(radius)))]
}

export function withPebbles(ground:Landscape,x0:number,z0:number,small:boolean):Bed{
  const left=Math.floor((x0-reach)/edge),bottom=Math.floor((z0-reach)/edge)
  const across=Math.ceil(2*reach/edge)+1
  const field=new Float64Array(across*across*4)
  // The terrain indices visit rings from the centre outwards. Keep
  // the last index needed for each metre of radius (and none at 0).
  const rings=new Uint32Array(reach+1)
  rings[0]=ground.indices.length
  let high=-Infinity
  const present=new Uint8Array(across*across)
  let slots=0
  for(let j=0;j<across;j++)for(let i=0;i<across;i++){
    const ax=left+i,az=bottom+j
    const seed=Math.imul(ax,73856093)^Math.imul(az,19349663)^0x11e5a
    const r=random(seed)
    const x=(ax+.12+.76*r())*edge,z=(az+.12+.76*r())*edge
    const radius=.006+.026*r()**2
    if((x-x0)**2+(z-z0)**2>reach**2||small&&radius<.013)continue
    const n=i+j*across
    field[4*n]=x;field[4*n+1]=z;field[4*n+2]=radius;field[4*n+3]=seed
    present[n]=1;slots++
  }
  const old=ground.vertices.length/VERTEX_BYTES
  const mesh=new Vertices(old+slots*count)
  mesh.bytes.set(ground.vertices)
  const idx=new Uint32Array(ground.indices.length+slots*faces*3)
  idx.set(ground.indices)
  let used=old,end=ground.indices.length

  function stone(n:number,y:number,sx:number,sz:number){
    const x=field[4*n],z=field[4*n+1],radius=field[4*n+2]
    const r=random(field[4*n+3])
    r();r();r()
    const angle=TAU*r(),ca=Math.cos(angle),sa=Math.sin(angle)
    const breadth=.52+.47*r(),rise=radius*(.37+.64*r())
    const grey=Math.round(143+57*r()),colour=(grey+2)*65536+(grey+1)*256+grey-2
    const start=used
    const point=(a:number,b:number,dy:number,nx:number,ny:number,nz:number)=>{
      const dx=radius*(a*ca-b*sa*breadth),dz=radius*(a*sa+b*ca*breadth)
      mesh.position(used,x+dx,y+dy+sx*dx+sz*dz,z+dz)
      mesh.normal(used,nx*ca-nz*sa/breadth-sx*ny,ny,nx*sa+nz*ca/breadth-sz*ny)
      mesh.paint(used++,colour,19,rise,dy>0?dy/rise:0)
    }
    const taper=.48+.33*r()
    for(let j=0;j<sides;j++){
      const theta=(j+.29*(r()-.5))*TAU/sides
      const c=Math.cos(theta),s=Math.sin(theta),k=.79+.26*r()
      point(c*k,s*k,-.4*radius,c,.17,s)
      point(c*k*taper,s*k*taper,rise*(.48+.32*r()),c,.73+.44*r(),s)
      const a=start+j*2,b=start+(j+1)%sides*2
      idx[end++]=a;idx[end++]=a+1;idx[end++]=b
      idx[end++]=b;idx[end++]=a+1;idx[end++]=b+1
      idx[end++]=a+1;idx[end++]=start+2*sides;idx[end++]=b+1
    }
    point(.5*r()-.25,.5*r()-.25,rise,0,1,0)
    high=Math.max(high,y+rise)
    rings[Math.max(1,Math.ceil(Math.hypot(x-x0,z-z0)))]=end
  }
  const p=new Float32Array(ground.vertices.buffer,ground.vertices.byteOffset,old*6)
  for(let t=0;t<ground.indices.length;t+=3){
    const a=idx[t]*6,b=idx[t+1]*6,c=idx[t+2]*6
    const x=p[a],z=p[a+2]
    if(Math.abs(x-x0)>reach+2||Math.abs(z-z0)>reach+2)continue
    const bx=p[b]-x,bz=p[b+2]-z,cx=p[c]-x,cz=p[c+2]-z
    const det=bx*cz-cx*bz
    if(!det)continue
    const loX=Math.max(0,Math.floor(Math.min(x,p[b],p[c])/edge)-left)
    const hiX=Math.min(across-1,Math.floor(Math.max(x,p[b],p[c])/edge)-left)
    const loZ=Math.max(0,Math.floor(Math.min(z,p[b+2],p[c+2])/edge)-bottom)
    const hiZ=Math.min(across-1,Math.floor(Math.max(z,p[b+2],p[c+2])/edge)-bottom)
    for(let j=loZ;j<=hiZ;j++)for(let i=loX;i<=hiX;i++){
      const n=j*across+i
      if(!present[n])continue
      const dx=field[4*n]-x,dz=field[4*n+1]-z
      const u=(dx*cz-dz*cx)/det,v=(dz*bx-dx*bz)/det
      if(u<0||v<0||u+v>1)continue
      present[n]=0
      const by=p[b+1]-p[a+1],cy=p[c+1]-p[a+1]
      stone(n,p[a+1]+u*by+v*cy,(by*cz-cy*bz)/det,(cy*bx-by*cx)/det)
    }
  }
  for(let i=1;i<rings.length;i++)rings[i]=Math.max(rings[i],rings[i-1])
  return {rings,high,vertices:mesh.bytes.subarray(0,used*VERTEX_BYTES),indices:idx.subarray(0,end)}
}
