// Positive-exponent, unnormalised inverse FFT. Each lane carries two
// complex fields. The row kernel transposes as it writes, so the same
// in-workgroup butterfly handles the column transform.
const N=256u;
const MASK=255u;
const D=25u;
const TAU=6.28318530718;
fn sqr(x:f32)->f32{return x*x;}
const lengths=vec4f(387.4,45.13,5.719,.7513);
// warm: how many layers carry their foam over from the last frame.
struct Run {time:f32,dt:f32,warm:f32,pad:f32}
@group(0) @binding(0) var<uniform> run:Run;
@group(0) @binding(1) var<storage,read> initial:array<vec4f>;
@group(0) @binding(2) var<storage,read_write> halfway:array<vec4f>;
@group(0) @binding(3) var<storage,read> twiddle:array<vec2f>;
@group(0) @binding(4) var emitDisplacement:texture_storage_2d_array<rgba16float,write>;
@group(0) @binding(5) var field:texture_2d_array<f32>;
@group(0) @binding(6) var<storage,read_write> history:array<f32>;
@group(0) @binding(7) var emitSlope:texture_storage_2d_array<rgba16float,write>;
var<workgroup> line:array<vec4f,256>;
fn mul(a:vec2f,b:vec2f)->vec2f{return a.x*b+a.y*vec2f(-b.y,b.x);}
fn prepare(x:u32,y:u32,l:u32)->vec4f{
  let at=N*N*l;
  let a=initial[at+y*N+x];
  if(a.z<=0.){return vec4f(0.);}
  let b=initial[at+((N-y)&MASK)*N+((N-x)&MASK)];
  let theta=-a.z*run.time;
  let rot=vec2f(cos(theta),sin(theta));
  let pos=mul(a.xy,rot);
  let neg=mul(b.xy,rot)*vec2f(1.,-1.);
  let h=.5*(pos+neg);
  // i times the time derivative of the elevation.
  let ihDot=.5*a.z*(pos-neg);
  let k=normalize(vec2f(vec2i((vec2u(x,y)+128u)&vec2u(MASK))-vec2i(128)))*a.w;
  // Pack horizontal displacements in the first complex field. The
  // second packs height and vertical velocity, both used for whitecaps.
  return vec4f(k.x*vec2f(-h.y,h.x)-k.y*h,h+ihDot);
}
fn transform(i:u32){
  for(var width=1u;width<N;width*=2u){
    workgroupBarrier();
    let j=i&(width-1u);
    let even=2u*i-j;
    let odd=even+width;
    let w=twiddle[(128u/width)*j];
    let a=line[even];
    let b=line[odd];
    let v=vec4f(mul(w,b.xy),mul(w,b.zw));
    line[even]=a+v;
    line[odd]=a-v;
  }
  workgroupBarrier();
}
@compute @workgroup_size(128)
fn rows(@builtin(workgroup_id) group:vec3u,@builtin(local_invocation_index) i:u32){
  let y=group.x;
  let l=group.y;
  let x=reverseBits(i)>>D;
  line[x*2u]=prepare(i,y,l);
  line[x*2u+1u]=prepare(i+128u,y,l);
  transform(i);
  let k=l*N*N+i*N+y;
  halfway[k]=line[i];halfway[k+128u*N]=line[i+128u];
}
@compute @workgroup_size(128)
fn columns(@builtin(workgroup_id) group:vec3u,@builtin(local_invocation_index) i:u32){
  let x=group.x;
  let l=group.y;
  let j=reverseBits(i)>>D;
  let k=(l*N+x)*N+i;
  line[j*2u]=halfway[k];
  line[j*2u+1u]=halfway[k+128u];
  transform(i);
  textureStore(emitDisplacement,vec2u(x,i),l,line[i].xzyw);
  textureStore(emitDisplacement,vec2u(x,i+128u),l,line[i+128u].xzyw);
}
fn samplePoint(p:vec2i,l:i32)->vec4f{
  return textureLoad(field,p&vec2i(255),l,0);
}
@compute @workgroup_size(8,8)
fn slopes(@builtin(global_invocation_id) cell:vec3u){
  let p=vec2i(cell.xy);
  let l=i32(cell.z);
  let inv=128./lengths[l];
  let value=samplePoint(p,l);
  let dx=vec3f(1.,0.,0.)+(samplePoint(p+vec2i(1,0),l).xyz-samplePoint(p-vec2i(1,0),l).xyz)*inv;
  let dz=vec3f(0.,0.,1.)+(samplePoint(p+vec2i(0,1),l).xyz-samplePoint(p-vec2i(0,1),l).xyz)*inv;
  let n=cross(dz,dx);
  let slope=n.xz/max(.127,n.y);
  let index=cell.x+N*(cell.y+N*cell.z);
  // n.y is the Jacobian of the horizontal map. Wind-driven breaking
  // crests inject foam in convergent parts of that map, leaving a
  // decaying wake in the Lagrangian patch after the crest has moved.
  let steep=1.-smoothstep(.635,.811,n.y);
  let fresh=steep*(.72+.28*smoothstep(-.095,.185,value.w));
  let old=history[index]*exp(-run.dt*(.42+f32(l)*.55));
  let foam=max(fresh,select(0.,old,f32(l)<run.warm));
  history[index]=foam;
  textureStore(emitSlope,p,l,vec4f(slope,foam,dot(slope,slope)));
}
const foamWeight=array<f32,4>(1.,.573,.039,.039);
// Breaking leaves a round patch of foam in the wave field, because the short crests
// of a wind sea run many ways. From the air a whitecap is long and thin: white where
// the crest is breaking now, and drawn out along it. +X downwind as in water.wgsl.
const crosswind=vec2f(.15126082,-.98849389);
const reach=5;        // samples to each side along the crest
const spacing=1.4;    // texels between them
fn whitecap(p:vec2i,l:i32)->f32{return smoothstep(.12,.5,foamWeight[l]*samplePoint(p,l).z);}
fn drawnOut(p:vec2i,l:i32)->f32{
  var white=0.;
  var sum=0.;
  for(var k=-reach;k<=reach;k++){
    let along=f32(k)*spacing*crosswind;
    let weight=1.-sqr(f32(k)/f32(reach+1));
    white+=weight*(whitecap(p+vec2i(round(along)),l)+whitecap(p+vec2i(round(along+vec2f(1.))),l));
    sum+=2.*weight;
  }
  return white/sum;
}
@compute @workgroup_size(8,8)
fn level(@builtin(global_invocation_id) cell:vec3u){
  if(any(cell.xy>=textureDimensions(emitSlope))){return;}
  let p=vec2i(cell.xy)*2;
  let l=cell.z;
  var a=textureLoad(field,p,l,0);var b=textureLoad(field,p+vec2i(0,1),l,0);
  var c=textureLoad(field,p+vec2i(1,0),l,0);var d=textureLoad(field,p+vec2i(1,1),l,0);
  // The finest level keeps the foam left by breaking. Every coarser level holds
  // the share of the sea that shows white, so that a far view averages whitecaps
  // instead of thinning them away.
  var mean=(a+b+c+d)*.25;
  if(textureDimensions(emitSlope).x==N/2u){mean.z=drawnOut(p,i32(l));}
  textureStore(emitSlope,cell.xy,l,mean);
}
