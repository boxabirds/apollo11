import {facets,type Collider,type Horizontal,type StaticSurface} from './staticSurface.ts'

type Edge=Horizontal&{nx:number,nz:number,length:number}
const silhouettes=new WeakMap<Collider,Edge[]>()
const turn=(a:Horizontal,b:Horizontal,c:Horizontal)=>(b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x)

// Projected convex silhouette of a fixed object, counterclockwise in
// (x,z). Use its edge normals for straight faces and round each vertex
// with the moving disc. A concave mesh is conservative at a recess.
function silhouette(s:Collider){
  const stored=silhouettes.get(s)
  if(stored)return stored
  const vertices=facets(s).vertices.slice().sort((a,b)=>a.x-b.x||a.z-b.z)
    .filter((p,i,a)=>!i||p.x!==a[i-1].x||p.z!==a[i-1].z)
  const chain=(points:Horizontal[])=>{
    const hull:Horizontal[]=[]
    for(const p of points){
      while(hull.length>1&&turn(hull[hull.length-2],hull[hull.length-1],p)<=0)hull.pop()
      hull.push(p)
    }
    hull.pop()
    return hull
  }
  const hull=vertices.length>2?chain(vertices).concat(chain(vertices.reverse())):vertices
  const edges=hull.map(({x,z},i)=>{
    const p=hull[(i+1)%hull.length],dx=p.x-x,dz=p.z-z,length=Math.hypot(dx,dz)
    return {x,z,nx:length?dz/length:1,nz:length?-dx/length:0,length}
  })
  silhouettes.set(s,edges)
  return edges
}

type Contact={gap:number,nx:number,nz:number}
/** Signed separation from the conservative solid outline in metres. */
export function discContact(s:Collider,x:number,z:number,radius:number):Contact{
  const edges=silhouette(s)
  let inside=edges.length>=3,face=-Infinity,fx=0,fz=0
  let closest=Infinity,nx=0,nz=0
  for(const e of edges){
    const u=x-e.x,v=z-e.z
    const f=e.nx*u+e.nz*v
    if(f>0)inside=false
    if(f>face){face=f;fx=e.nx;fz=e.nz}
    const q=Math.min(e.length,Math.max(0,e.nx*v-e.nz*u))
    const a=u+e.nz*q,b=v-e.nx*q
    const d2=a*a+b*b
    if(d2<closest){closest=d2;nx=a;nz=b}
  }
  if(inside||closest<1e-20)return {gap:face-radius,nx:fx,nz:fz}
  const d=Math.sqrt(closest)
  return {gap:d-radius,nx:nx/d,nz:nz/d}
}

type Hit={u:number,nx:number,nz:number}
function firstHit(solid:Collider,x:number,z:number,dx:number,dz:number,r:number,q:number,hit:Hit){
  const initial=discContact(solid,x,z,r)
  if(initial.gap<=1e-9){
    // A restored pose may already overlap. Respect separating and
    // tangent motion without snapping the walker out of an old save.
    const {nx,nz}=initial
    if(dx*nx+dz*nz< -1e-11){hit.u=0;hit.nx=nx;hit.nz=nz}
    return
  }
  for(const e of silhouette(solid)){
    const a=x-e.x,b=z-e.z
    const speed=e.nx*dx+e.nz*dz
    if(e.length&&speed< -1e-13){
      const t=(r-e.nx*a-e.nz*b)/speed
      const p=e.nx*(b+t*dz)-e.nz*(a+t*dx)
      if(t>=0&&t<hit.u&&p>=0&&p<=e.length){
        hit.u=t;hit.nx=e.nx;hit.nz=e.nz
      }
    }
    // Entry root for the round end of this edge. Use the stable
    // quadratic form for a nearly touching start.
    const dot=dx*a+dz*b,c=a*a+b*b-r*r
    const discriminant=dot*dot-q*c
    if(dot>=0||discriminant<=0)continue
    const t=c/(-dot+Math.sqrt(discriminant))
    if(t<0||t>=hit.u)continue
    hit.u=t;hit.nx=(a+t*dx)/r;hit.nz=(b+t*dz)/r
  }
}

/** Sweep a disc through a displacement and return its accepted
 * displacement. Only inward normal motion is arrested. Pass slide=false
 * for a geometric reach limit along a ray. The caller decides which
 * vertical intervals obstruct travel, including any walkable steps. */
export function sweepDisc(surface:StaticSurface,x:number,z:number,dx:number,dz:number,radius:number,
    blocks:(s:Collider)=>boolean,slide=true){
  if(!(radius>0))throw RangeError('Disc radius must be positive')
  let u=0,v=0,blocked=false
  const hit={u:1,nx:0,nz:0}
  for(let bounce=0;bounce<4;bounce++){
    const q=dx*dx+dz*dz
    if(q<1e-24)break
    const distance=Math.sqrt(q)
    const a=x+u,b=z+v
    hit.u=1
    for(const s of surface.nearby(a+.5*dx,b+.5*dz,radius+.5*distance)){
      const sx=s.x-a,sz=s.z-b
      const t=Math.min(1,Math.max(0,(sx*dx+sz*dz)/q))
      if((sx-t*dx)**2+(sz-t*dz)**2>(s.radius+radius)**2||!blocks(s))continue
      firstHit(s,a,b,dx,dz,radius,q,hit)
    }
    if(hit.u===1){u+=dx;v+=dz;break}
    blocked=true
    const f=Math.max(0,hit.u-.000001/distance)
    u+=f*dx;v+=f*dz
    if(!slide)break
    const into=dx*hit.nx+dz*hit.nz
    dx=(1-f)*(dx-into*hit.nx)
    dz=(1-f)*(dz-into*hit.nz)
  }
  return {x:u,z:v,blocked}
}
