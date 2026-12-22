// Ray tracer and light gathering for scripts/bake-light.mjs. Runs in its worker threads.
import {parentPort,workerData} from 'node:worker_threads'

const LEAF=4,BINS=12
/** Bounding volume tree over a triangle soup: positions[9*i], split by surface area. */
export function buildTree(tri){
  const n=tri.length/9
  const lo=new Float32Array(3*n),hi=new Float32Array(3*n)
  for(let i=0;i<n;i++)for(let k=0;k<3;k++){
    const a=tri[9*i+k],b=tri[9*i+3+k],c=tri[9*i+6+k]
    lo[3*i+k]=Math.min(a,b,c);hi[3*i+k]=Math.max(a,b,c)
  }
  const order=new Uint32Array(n).map((_,i)=>i)
  const box=new Float32Array(new SharedArrayBuffer(2*n*6*4+48)),info=new Int32Array(new SharedArrayBuffer(2*n*2*4+16))
  let nodes=1
  const work=[[0,0,n]]
  const area=(b)=>{const x=b[3]-b[0],y=b[4]-b[1],z=b[5]-b[2];return x<0?0:x*y+y*z+z*x}
  while(work.length){
    const [at,a,b]=work.pop()
    const q=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity],c=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity]
    for(let j=a;j<b;j++){const i=order[j];for(let k=0;k<3;k++){
      q[k]=Math.min(q[k],lo[3*i+k]);q[k+3]=Math.max(q[k+3],hi[3*i+k])
      const m=(lo[3*i+k]+hi[3*i+k])/2;c[k]=Math.min(c[k],m);c[k+3]=Math.max(c[k+3],m)}}
    box.set(q,6*at)
    let best=Infinity,axis=-1,cut=0
    if(b-a>LEAF)for(let k=0;k<3;k++){
      const span=c[k+3]-c[k];if(span<1e-7)continue
      const boxes=Array.from({length:BINS},()=>[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity]),counts=new Array(BINS).fill(0)
      for(let j=a;j<b;j++){const i=order[j],s=Math.min(BINS-1,Math.floor(((lo[3*i+k]+hi[3*i+k])/2-c[k])/span*BINS));counts[s]++
        const x=boxes[s];for(let m=0;m<3;m++){x[m]=Math.min(x[m],lo[3*i+m]);x[m+3]=Math.max(x[m+3],hi[3*i+m])}}
      const right=[];let r=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity],m=0
      for(let s=BINS-1;s>0;s--){const x=boxes[s];r=r.map((v,e)=>e<3?Math.min(v,x[e]):Math.max(v,x[e]));m+=counts[s];right[s]=[area(r),m]}
      let l=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];m=0
      for(let s=0;s<BINS-1;s++){const x=boxes[s];l=l.map((v,e)=>e<3?Math.min(v,x[e]):Math.max(v,x[e]));m+=counts[s]
        const cost=area(l)*m+right[s+1][0]*right[s+1][1];if(m&&right[s+1][1]&&cost<best){best=cost;axis=k;cut=s}}
    }
    if(axis<0||best>=area(q)*(b-a)&&b-a<=16){info[2*at]=-a-1;info[2*at+1]=b-a;continue}
    const span=c[axis+3]-c[axis]
    let i=a,j=b-1
    while(i<=j){const t=order[i],s=Math.min(BINS-1,Math.floor(((lo[3*t+axis]+hi[3*t+axis])/2-c[axis])/span*BINS));if(s<=cut)i++;else{order[i]=order[j];order[j--]=t}}
    info[2*at]=nodes;work.push([nodes,a,i],[nodes+1,i,b]);nodes+=2
  }
  const edge=new Float32Array(new SharedArrayBuffer(9*n*4)),ids=new Uint32Array(new SharedArrayBuffer(4*n))
  for(let j=0;j<n;j++){const i=order[j];ids[j]=i
    for(let k=0;k<3;k++){edge[9*j+k]=tri[9*i+k];edge[9*j+3+k]=tri[9*i+3+k]-tri[9*i+k];edge[9*j+6+k]=tri[9*i+6+k]-tri[9*i+k]}}
  return {box,info,edge,ids}
}

const stack=new Int32Array(128)
const hit={t:0,id:-1,u:0,v:0,back:false,pane:false}
/** Nearest hit, or any hit nearer than `far`. Glass lets light through and is remembered. */
function trace(tree,glass,ox,oy,oz,dx,dy,dz,far,any){
  const {box,info,edge,ids}=tree
  const ix=1/(dx||1e-20),iy=1/(dy||1e-20),iz=1/(dz||1e-20)
  let top=0,t=far;hit.id=-1;hit.pane=false
  stack[top++]=0
  while(top){
    const at=stack[--top],b=6*at
    let a0=(box[b]-ox)*ix,a1=(box[b+3]-ox)*ix,near=Math.min(a0,a1),out=Math.max(a0,a1)
    a0=(box[b+1]-oy)*iy;a1=(box[b+4]-oy)*iy;near=Math.max(near,Math.min(a0,a1));out=Math.min(out,Math.max(a0,a1))
    a0=(box[b+2]-oz)*iz;a1=(box[b+5]-oz)*iz;near=Math.max(near,Math.min(a0,a1));out=Math.min(out,Math.max(a0,a1))
    if(near>out*1.000001||out<0||near>t)continue
    const child=info[2*at]
    if(child>0){
      // Visit the nearer child first: compare their box centres along the ray.
      const p=6*child,q=p+6
      const side=(box[q]+box[q+3]-box[p]-box[p+3])*dx+(box[q+1]+box[q+4]-box[p+1]-box[p+4])*dy+(box[q+2]+box[q+5]-box[p+2]-box[p+5])*dz
      if(side>0){stack[top++]=child+1;stack[top++]=child}else{stack[top++]=child;stack[top++]=child+1}
      continue
    }
    for(let j=-child-1,end=j+info[2*at+1];j<end;j++){
      const e=9*j,ax=edge[e+3],ay=edge[e+4],az=edge[e+5],bx=edge[e+6],by=edge[e+7],bz=edge[e+8]
      const px=dy*bz-dz*by,py=dz*bx-dx*bz,pz=dx*by-dy*bx,det=ax*px+ay*py+az*pz
      if(Math.abs(det)<1e-14)continue
      const inv=1/det,sx=ox-edge[e],sy=oy-edge[e+1],sz=oz-edge[e+2]
      const u=(sx*px+sy*py+sz*pz)*inv;if(u<0||u>1)continue
      const qx=sy*az-sz*ay,qy=sz*ax-sx*az,qz=sx*ay-sy*ax,v=(dx*qx+dy*qy+dz*qz)*inv;if(v<0||u+v>1)continue
      const s=(bx*qx+by*qy+bz*qz)*inv;if(s<=1e-5||s>=t)continue
      if(glass[ids[j]]){hit.pane=true;continue}
      t=s;hit.id=ids[j];hit.u=u;hit.v=v;hit.back=det<0
      if(any)return true
    }
  }
  hit.t=t
  return hit.id>=0
}

const fixed=(n)=>Array.from({length:n},(_,i)=>[(i+.5)/n,(i*.6180339887)%1])
/** Cosine-weighted directions about +Z, the same for every point so that what is left of
 * the sampling error varies smoothly over a wall instead of showing as noise. */
const hemisphere=n=>fixed(n).map(([u,v])=>{const r=Math.sqrt(u),a=2*Math.PI*v;return [r*Math.cos(a),r*Math.sin(a),Math.sqrt(1-u)]})
const sphere=n=>fixed(n).map(([u,v])=>{const z=1-2*u,r=Math.sqrt(1-z*z),a=2*Math.PI*v;return [r*Math.cos(a),r*Math.sin(a),z]})
const LIFT=.0012 // m, start of a ray above its own surface
const SKY_BELOW=.35 // the ground against the sky, estimate

function direct(scene,x,y,z,nx,ny,nz,flat,out){
  // out: rgb, summed vector xyz, summed length
  out.fill(0)
  const {tree,glass,lamps,softness}=scene
  for(const l of lamps){
    const each=l.power/l.points.length
    let sum=0
    for(const [px,py,pz] of l.points){
      let dx=px-x,dy=py-y,dz=pz-z
      const d2=dx*dx+dy*dy+dz*dz,d=Math.sqrt(d2);dx/=d;dy/=d;dz/=d
      let e=flat?dx*nx+dy*ny+dz*nz:1
      if(e<=0)continue
      if(l.facing){const c=-(dx*l.facing[0]+dy*l.facing[1]+dz*l.facing[2]);if(c<=0)continue;e*=c}
      e*=each/(softness+d2)
      if(trace(tree,glass,x,y,z,dx,dy,dz,d-.012,true))continue
      sum+=e;out[3]+=e*dx;out[4]+=e*dy;out[5]+=e*dz;out[6]+=e
    }
    out[0]+=sum*l.colour[0];out[1]+=sum*l.colour[1];out[2]+=sum*l.colour[2]
  }
}

/** Light at a hit: what the last pass left at the triangle's corners, times its colour. */
function shine(scene,light,out){
  const {corners,albedo,glow}=scene,i=hit.id
  const a=corners[3*i],b=corners[3*i+1],c=corners[3*i+2],w=1-hit.u-hit.v
  for(let k=0;k<5;k++){
    const e=w*light[5*a+k]+hit.u*light[5*b+k]+hit.v*light[5*c+k]
    out[k]=e*(k<3?albedo[3*i+k]:albedo[3*i+1])
  }
  if(glow[i])out[3]+=1
}

const jobs={
  /** Direct light and an estimate of openness, for deciding where to cut. */
  quick({scene,points,from,to}){
    const out=new Float32Array((to-from)*2),d=new Float64Array(7),rays=hemisphere(24)
    for(let i=from;i<to;i++){
      const p=6*i,nx=points[p+3],ny=points[p+4],nz=points[p+5]
      const x=points[p]+nx*LIFT,y=points[p+1]+ny*LIFT,z=points[p+2]+nz*LIFT
      direct(scene,x,y,z,nx,ny,nz,true,d)
      const [t,b]=frame(nx,ny,nz)
      let open=0,back=0
      for(const [u,v,w] of rays){
        const found=trace(scene.tree,scene.glass,x,y,z,t[0]*u+b[0]*v+nx*w,t[1]*u+b[1]*v+ny*w,t[2]*u+b[2]*v+nz*w,1,false)
        if(!found)open++;else if(hit.back)back++;else open+=hit.t**.5*.8
      }
      out[2*(i-from)]=back>rays.length*.3?-1:.3*d[0]+.6*d[1]+.1*d[2]
      out[2*(i-from)+1]=open/rays.length
    }
    return out
  },
  /** out per point: rgb, panel, sky, direction xyz, directed, buried */
  gather({scene,points,light,from,to,count,flat}){
    const out=new Float32Array((to-from)*10),d=new Float64Array(7),L=new Float64Array(5),rays=flat?hemisphere(count):sphere(count)
    for(let i=from;i<to;i++){
      const p=6*i,o=10*(i-from),nx=points[p+3],ny=points[p+4],nz=points[p+5],lift=flat?LIFT:0
      const x=points[p]+nx*lift,y=points[p+1]+ny*lift,z=points[p+2]+nz*lift
      direct(scene,x,y,z,nx,ny,nz,flat,d)
      const sum=[0,0,0,0,0],way=[0,0,0]
      let back=0
      if(light){
        const [t,b]=flat?frame(nx,ny,nz):[[1,0,0],[0,1,0]],n=flat?[nx,ny,nz]:[0,0,1]
        for(const [u,v,w] of rays){
          const dx=t[0]*u+b[0]*v+n[0]*w,dy=t[1]*u+b[1]*v+n[1]*w,dz=t[2]*u+b[2]*v+n[2]*w
          L.fill(0)
          if(trace(scene.tree,scene.glass,x,y,z,dx,dy,dz,60,false)){if(hit.back){back++;continue}shine(scene,light,L)}
          else if(scene.open||hit.pane)L[4]=scene.open&&dy<0?SKY_BELOW:1
          else if(!flat){back++;continue} // free space beyond the hull is not part of a closed room
          for(let k=0;k<5;k++)sum[k]+=L[k]
          const e=.3*L[0]+.6*L[1]+.1*L[2];way[0]+=e*dx;way[1]+=e*dy;way[2]+=e*dz
        }
        const m=1/Math.max(1,rays.length-back)
        for(let k=0;k<5;k++)sum[k]*=m
        for(let k=0;k<3;k++)way[k]*=m
      }
      const luma=.3*sum[0]+.6*sum[1]+.1*sum[2],lamps=.3*d[0]+.6*d[1]+.1*d[2]
      const share=d[6]>0?lamps/d[6]:0
      if(flat){
        for(let k=0;k<3;k++)out[o+k]=sum[k]+d[k]
        const v=[0,1,2].map(k=>d[3+k]*share),len=Math.hypot(...v)
        out[o+5]=v[0];out[o+6]=v[1];out[o+7]=v[2]
        out[o+8]=len/Math.max(1e-9,luma+lamps)
      }else{
        // A cosine lobe in its first two spherical harmonic terms (openGrid in rooms.ts).
        for(let k=0;k<3;k++)out[o+k]=sum[k]+.25*d[k]
        const v=[0,1,2].map(k=>.5*d[3+k]*share+2*way[k]),len=Math.hypot(...v)
        out[o+5]=v[0];out[o+6]=v[1];out[o+7]=v[2]
        out[o+8]=Math.min(1,len/Math.max(1e-9,2*(luma+.25*lamps)))
      }
      out[o+3]=sum[3];out[o+4]=sum[4]
      out[o+9]=back/rays.length
    }
    return out
  }
}
function frame(x,y,z){
  const s=z>=0?1:-1,a=-1/(s+z),b=x*y*a
  return [[1+s*x*x*a,s*b,-s*x],[b,s+y*y*a,-y]]
}
if(workerData?.tracer)parentPort.on('message',({id,job,data})=>{const out=jobs[job](data);parentPort.postMessage({id,out},[out.buffer])})
