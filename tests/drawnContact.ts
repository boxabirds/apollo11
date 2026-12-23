import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {gridIndices,VERTEX_BYTES} from '../src/gpu/geometry.ts'

// Do two drawn things touch? Exactly, on the triangles that go to WebGPU: a thin rod can pass
// between the corners of a plate, so corners alone will not do.

const leafSize=4 // triangles
const nodeSize=6 // a box: middle and half size
type Numbers=Float64Array

/** Triangles with a tree of boxes round them, in the frame the thing is drawn in. */
export class Surface{
  /** Corners of the triangles in the order of the tree, nine numbers each. */
  readonly faces:Numbers
  readonly boxes:Numbers
  /** For each box: its second child (the first follows it), or minus its first triangle less one. */
  private next:Int32Array
  private size:Int32Array
  private order:Uint32Array
  private nodes=0
  constructor(public points:ArrayLike<number>,private indices:ArrayLike<number>){
    const n=indices.length/3,most=Math.max(1,4*Math.ceil(n/leafSize)+1)
    this.order=Uint32Array.from({length:n},(_,i)=>i)
    this.faces=new Float64Array(9*n);this.boxes=new Float64Array(nodeSize*most)
    this.next=new Int32Array(most);this.size=new Int32Array(most)
    const middles=new Float64Array(3*n)
    for(let i=0;i<n;i++)for(let j=0;j<3;j++)for(let k=0;k<3;k++)middles[3*i+k]+=points[3*indices[3*i+j]+k]/3
    if(n)this.divide(0,n,middles)
    this.refit(points)
  }
  /** Another with the same triangles, to bend by itself. */
  copy(){return new Surface(this.points,this.indices)}
  private divide(from:number,to:number,middles:Numbers){
    const node=this.nodes++
    if(to-from<=leafSize){this.next[node]=-from-1;this.size[node]=to-from;return}
    let axis=0,widest=-1
    for(let k=0;k<3;k++){
      let lo=Infinity,hi=-Infinity
      for(let i=from;i<to;i++){const m=middles[3*this.order[i]+k];if(m<lo)lo=m;if(m>hi)hi=m}
      if(hi-lo>widest){widest=hi-lo;axis=k}
    }
    this.order.subarray(from,to).sort((a,b)=>middles[3*a+axis]-middles[3*b+axis])
    const half=from+to>>1
    this.divide(from,half,middles)
    this.next[node]=this.nodes
    this.divide(half,to,middles)
  }
  /** The same triangles with their corners elsewhere: a bent glove or a cloth. */
  refit(points:ArrayLike<number>){
    this.points=points
    const {faces,order,indices,boxes,next,size}=this
    for(let i=0,o=0;i<order.length;i++)for(let j=0;j<3;j++){
      const p=3*indices[3*order[i]+j]
      faces[o++]=points[p];faces[o++]=points[p+1];faces[o++]=points[p+2]
    }
    for(let node=this.nodes-1;node>=0;node--)for(let k=0;k<3;k++){
      let lo=Infinity,hi=-Infinity
      if(next[node]<0){
        const first=-next[node]-1
        for(let i=9*first+k;i<9*(first+size[node]);i+=3){if(faces[i]<lo)lo=faces[i];if(faces[i]>hi)hi=faces[i]}
      }else for(const child of [node+1,next[node]]){
        const o=nodeSize*child,m=boxes[o+k],h=boxes[o+k+3]
        if(m-h<lo)lo=m-h
        if(m+h>hi)hi=m+h
      }
      boxes[nodeSize*node+k]=(lo+hi)/2;boxes[nodeSize*node+k+3]=(hi-lo)/2
    }
  }
  /** Is any face of `other`, drawn at `b`, within `most` metres of a face of this, drawn at `a`? */
  meets(a:ArrayLike<number>,other:Surface,b:ArrayLike<number>,most:number,where?:Where){
    if(!this.nodes||!other.nodes)return false
    // Two things in touch mostly go on touching at the same place.
    if(where&&where.i>=0&&this.leaves(where.i,a,other,where.j,b,most))return true
    const yes=this.walk(0,a,other,0,b,most)
    if(where){where.i=yes?hitA:-1;where.j=hitB}
    return yes
  }
  private walk(i:number,a:ArrayLike<number>,other:Surface,j:number,b:ArrayLike<number>,most:number):boolean{
    if(apart(this.boxes,nodeSize*i,a,other.boxes,nodeSize*j,b,most))return false
    const p=this.next[i],q=other.next[j]
    if(p<0&&q<0)return this.leaves(i,a,other,j,b,most)
    if(q<0||p>=0&&spread(this.boxes,nodeSize*i,a)>=spread(other.boxes,nodeSize*j,b))
      return this.walk(i+1,a,other,j,b,most)||this.walk(p,a,other,j,b,most)
    return this.walk(i,a,other,j+1,b,most)||this.walk(i,a,other,q,b,most)
  }
  private leaves(i:number,a:ArrayLike<number>,other:Surface,j:number,b:ArrayLike<number>,most:number){
    const first=-this.next[i]-1,second=-other.next[j]-1
    for(let m=0;m<other.size[j];m++)place(other.faces,9*(second+m),b,setB,9*m)
    for(let n=0;n<this.size[i];n++){
      place(this.faces,9*(first+n),a,setA,0)
      for(let m=0;m<other.size[j];m++)if(trianglesNear(setA,0,setB,9*m,most)){hitA=i;hitB=j;return true}
    }
    return false
  }
}
/** The boxes round the faces that touched. */
export type Where={i:number,j:number}
let hitA=-1,hitB=-1
const setA=new Float64Array(9),setB=new Float64Array(9*leafSize)
function place(from:ArrayLike<number>,o:number,m:ArrayLike<number>,to:Numbers,at:number){
  for(let i=0;i<9;i+=3){
    const x=from[o+i],y=from[o+i+1],z=from[o+i+2]
    to[at+i]=m[0]*x+m[4]*y+m[8]*z+m[12]
    to[at+i+1]=m[1]*x+m[5]*y+m[9]*z+m[13]
    to[at+i+2]=m[2]*x+m[6]*y+m[10]*z+m[14]
  }
}
function apart(p:Numbers,i:number,a:ArrayLike<number>,q:Numbers,j:number,b:ArrayLike<number>,most:number){
  for(let k=0;k<3;k++){
    const d=a[k]*p[i]+a[k+4]*p[i+1]+a[k+8]*p[i+2]+a[k+12]-b[k]*q[j]-b[k+4]*q[j+1]-b[k+8]*q[j+2]-b[k+12]
    const reach=Math.abs(a[k])*p[i+3]+Math.abs(a[k+4])*p[i+4]+Math.abs(a[k+8])*p[i+5]+
      Math.abs(b[k])*q[j+3]+Math.abs(b[k+4])*q[j+4]+Math.abs(b[k+8])*q[j+5]
    if(Math.abs(d)>reach+most)return true
  }
  return false
}
const spread=(p:Numbers,i:number,m:ArrayLike<number>)=>
  p[i+3]*Math.hypot(m[0],m[1],m[2])+p[i+4]*Math.hypot(m[4],m[5],m[6])+p[i+5]*Math.hypot(m[8],m[9],m[10])

/** Squared distance between two edges (Ericson, Real-Time Collision Detection, 5.1.9). */
function edges(a:Numbers,i:number,j:number,b:Numbers,k:number,l:number){
  const ux=a[j]-a[i],uy=a[j+1]-a[i+1],uz=a[j+2]-a[i+2],vx=b[l]-b[k],vy=b[l+1]-b[k+1],vz=b[l+2]-b[k+2]
  const wx=a[i]-b[k],wy=a[i+1]-b[k+1],wz=a[i+2]-b[k+2]
  const uu=ux*ux+uy*uy+uz*uz,vv=vx*vx+vy*vy+vz*vz,uv=ux*vx+uy*vy+uz*vz,uw=ux*wx+uy*wy+uz*wz,vw=vx*wx+vy*wy+vz*wz
  const D=uu*vv-uv*uv
  let s=D>1e-20?clamp((uv*vw-uw*vv)/D):0,t=vv>1e-20?(uv*s+vw)/vv:0
  if(t<0||t>1){t=clamp(t);s=uu>1e-20?clamp((uv*t-uw)/uu):0}
  const x=wx+s*ux-t*vx,y=wy+s*uy-t*vy,z=wz+s*uz-t*vz
  return x*x+y*y+z*z
}
const clamp=(x:number)=>x<0?0:x>1?1:x
/** Is the corner `p` within reach above or below the inside of the face? Its edges are done above. */
function above(p:Numbers,i:number,f:Numbers,o:number,most:number){
  const ux=f[o+3]-f[o],uy=f[o+4]-f[o+1],uz=f[o+5]-f[o+2],vx=f[o+6]-f[o],vy=f[o+7]-f[o+1],vz=f[o+8]-f[o+2]
  const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx,nn=nx*nx+ny*ny+nz*nz
  if(nn<1e-24)return false
  const wx=p[i]-f[o],wy=p[i+1]-f[o+1],wz=p[i+2]-f[o+2],h=wx*nx+wy*ny+wz*nz
  if(h*h>most*most*nn)return false
  const s=((wy*vz-wz*vy)*nx+(wz*vx-wx*vz)*ny+(wx*vy-wy*vx)*nz)/nn,t=((uy*wz-uz*wy)*nx+(uz*wx-ux*wz)*ny+(ux*wy-uy*wx)*nz)/nn
  return s>=0&&t>=0&&s+t<=1
}
/** Does the edge go through the face? */
function pierces(p:Numbers,i:number,j:number,f:Numbers,o:number){
  const ux=f[o+3]-f[o],uy=f[o+4]-f[o+1],uz=f[o+5]-f[o+2],vx=f[o+6]-f[o],vy=f[o+7]-f[o+1],vz=f[o+8]-f[o+2]
  const dx=p[j]-p[i],dy=p[j+1]-p[i+1],dz=p[j+2]-p[i+2]
  const px=dy*vz-dz*vy,py=dz*vx-dx*vz,pz=dx*vy-dy*vx,det=ux*px+uy*py+uz*pz
  if(Math.abs(det)<1e-18)return false
  const wx=p[i]-f[o],wy=p[i+1]-f[o+1],wz=p[i+2]-f[o+2],s=(wx*px+wy*py+wz*pz)/det
  if(s<0||s>1)return false
  const qx=wy*uz-wz*uy,qy=wz*ux-wx*uz,qz=wx*uy-wy*ux,t=(dx*qx+dy*qy+dz*qz)/det
  if(t<0||s+t>1)return false
  const u=(vx*qx+vy*qy+vz*qz)/det
  return u>=0&&u<=1
}
/** Is the first face wholly on one side of the plane of the second, out of reach? */
function beside(p:Numbers,i:number,f:Numbers,o:number,most:number){
  const ux=f[o+3]-f[o],uy=f[o+4]-f[o+1],uz=f[o+5]-f[o+2],vx=f[o+6]-f[o],vy=f[o+7]-f[o+1],vz=f[o+8]-f[o+2]
  const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx,reach=most*Math.sqrt(nx*nx+ny*ny+nz*nz)
  if(reach<1e-15)return false
  const d=nx*f[o]+ny*f[o+1]+nz*f[o+2]
  const p0=nx*p[i]+ny*p[i+1]+nz*p[i+2]-d,p1=nx*p[i+3]+ny*p[i+4]+nz*p[i+5]-d,p2=nx*p[i+6]+ny*p[i+7]+nz*p[i+8]-d
  return p0>reach&&p1>reach&&p2>reach||p0<-reach&&p1<-reach&&p2<-reach
}
export function trianglesNear(a:Numbers,i:number,b:Numbers,j:number,most:number){
  for(let k=0;k<3;k++){
    let lo=Infinity,hi=-Infinity,least=Infinity,top=-Infinity
    for(let n=k;n<9;n+=3){
      const p=a[i+n],q=b[j+n]
      if(p<lo)lo=p
      if(p>hi)hi=p
      if(q<least)least=q
      if(q>top)top=q
    }
    if(lo-top>most||least-hi>most)return false
  }
  if(beside(a,i,b,j,most)||beside(b,j,a,i,most))return false
  const near=most*most
  for(let m=0;m<9;m+=3)for(let n=0;n<9;n+=3)
    if(edges(a,i+m,i+(m+3)%9,b,j+n,j+(n+3)%9)<=near)return true
  for(let m=0;m<9;m+=3)if(above(a,i+m,b,j,most)||above(b,j+m,a,i,most)||
    pierces(a,i+m,i+(m+3)%9,b,j)||pierces(b,j+m,j+(m+3)%9,a,i))return true
  return false
}

export type Shape={surface:Surface,box:{lo:number[],hi:number[]},skin?:{bone:Uint8Array,blend:Float64Array}}
const shapes=new Map<string,Shape|undefined>()
const bounds=(points:ArrayLike<number>)=>{
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity]
  for(let i=0;i<points.length;i++){const k=i%3;lo[k]=Math.min(lo[k],points[i]);hi[k]=Math.max(hi[k],points[i])}
  return {lo,hi}
}
/** A shipped mesh, or nothing if the game makes it at run time. */
export function shipped(name:string){
  if(!shapes.has(name)){
    let bytes:Buffer|undefined
    try{bytes=gunzipSync(readFileSync('public/assets/models/'+name+'.mesh'))}catch{/* made at run time */}
    if(!bytes)shapes.set(name,undefined)
    else{
      const count=bytes.readUInt32LE(4),size=bytes.readUInt32LE(8),head=16
      const points=new Float64Array(3*count),bone=new Uint8Array(count),blend=new Float64Array(count)
      for(let i=0;i<count;i++){
        const o=head+VERTEX_BYTES*i,code=bytes.readUInt16LE(o+20)
        for(let k=0;k<3;k++)points[3*i+k]=bytes.readFloatLE(o+4*k)
        bone[i]=code>>11;blend[i]=(code&2047)/2048
      }
      const indices=Uint32Array.from({length:size},(_,i)=>bytes.readUInt32LE(head+VERTEX_BYTES*count+4*i))
      shapes.set(name,{surface:new Surface(points,indices),box:bounds(points),skin:{bone,blend}})
    }
  }
  return shapes.get(name)
}
/** The glove as the shader bends it: each corner follows its bone and, near a joint, the next. */
export function bend(points:ArrayLike<number>,{bone,blend}:NonNullable<Shape['skin']>,bones:ArrayLike<number>,out:Numbers){
  const row=12
  for(let i=0;i<bone.length;i++){
    const x=points[3*i],y=points[3*i+1],z=points[3*i+2],b=blend[i]
    const o=row*bone[i],n=o+row
    for(let k=0;k<3;k++){
      const p=bones[o+k]*x+bones[o+3+k]*y+bones[o+6+k]*z+bones[o+9+k]
      out[3*i+k]=b?p+(bones[n+k]*x+bones[n+3+k]*y+bones[n+6+k]*z+bones[n+9+k]-p)*b:p
    }
  }
}
export const clothIndices=(w:number,h:number)=>gridIndices(w,h)
export const extent=bounds
