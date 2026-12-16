// Launch cloud on a site-fixed grid. The first pass sums the parcels from
// src/world/launchCloud.ts. The second marches that field towards the Sun
// and the flame, so the image pass needs no shadow rays of its own.
struct Bake {
  lo:vec4f,      // box corner in site metres, parcel count
  size:vec4f,    // box size, extinction per metre at full density
  sun:vec4f,     // unit vector to the Sun in site axes
  fireA:vec4f,   // top of the luminous column, 1 when lit
  fireB:vec4f,   // its lower end, ground height
  drift:vec4f,   // displacement of the folds with wind and rise, churn seconds
}
struct Parcel { c:vec4f, a:vec4f }
const capacity=192;
@group(0) @binding(0) var<uniform> u:Bake;
@group(0) @binding(1) var<uniform> parcels:array<Parcel,capacity>;
@group(0) @binding(2) var field:texture_storage_3d<rgba16float,write>;
fn hash3(p:vec3f)->vec3f{
  var q=fract(p*vec3f(.1031,.1030,.0973));
  q+=dot(q,q.yxz+33.33);
  return fract((q.xxy+q.yxx)*q.zyx);
}
// Smooth vector noise in -1..1, without a texture.
fn swirl(p:vec3f)->vec3f{
  let i=floor(p);
  let f=fract(p);
  let w=f*f*(3.-2.*f);
  let a=mix(mix(mix(hash3(i),hash3(i+vec3f(1.,0.,0.)),w.x),mix(hash3(i+vec3f(0.,1.,0.)),hash3(i+vec3f(1.,1.,0.)),w.x),w.y),
    mix(mix(hash3(i+vec3f(0.,0.,1.)),hash3(i+vec3f(1.,0.,1.)),w.x),mix(hash3(i+vec3f(0.,1.,1.)),hash3(i+vec3f(1.,1.,1.)),w.x),w.y),w.z);
  return a*2.-1.;
}
// Parcels are round. Smoke is not: fold the space they are summed in, on
// two scales that the grid can hold, so neighbours run together into one
// ragged bank and no outline is a circle. Near the ground the fold only
// moves sideways, which keeps the base of the cloud on the ground.
const foldLong=vec2f(.0075,22.);   // per metre, metres of displacement
const foldShort=vec2f(.021,12.);
fn folded(p:vec3f)->vec3f{
  let q=p-u.drift.xyz;
  let slow=u.drift.w*.009;
  let shift=swirl(q*foldLong.x+vec3f(0.,-slow,slow*.5))*foldLong.y+swirl(q*foldShort.x+vec3f(17.,-slow*2.,3.))*foldShort.y;
  let free=smoothstep(0.,45.,p.y-u.fireB.w);
  return p+shift*vec3f(1.,free,1.);
}
// Ground under the cloud in site metres: the mound with its trench and
// the crawlerway ramp, as in src/world/padFloor.ts without the launcher.
fn earth(x:f32,z:f32)->f32{
  let wide=abs(z);
  if(wide<8.84&&x>-68.6&&x<92.){return -27.11;}
  let mound=-14.31-17.64*max(max((abs(x)-59.5)/32.5,(wide-51.)/27.),0.);
  var ramp=u.fireB.w;
  if(x<-20.&&x>-420.){ramp=-14.427-17.783*clamp(max((-60.-x)/360.,(wide-26.)/45.),0.,1.);}
  return max(u.fireB.w,max(mound,ramp));
}
@compute @workgroup_size(4,4,4) fn gather(@builtin(global_invocation_id) id:vec3u){
  let n=textureDimensions(field);
  if(any(id>=n)){return;}
  let at=u.lo.xyz+(vec3f(id)+.5)/vec3f(n)*u.size.xyz;
  let p=folded(at);
  let soil=earth(at.x,at.z);
  // Shape and strength are kept apart. The shape is close to the largest
  // single kernel, so where many parcels overlap the field still falls off
  // over a good part of a radius and the image pass has room to fold the
  // surface. The strength carries how thin the gas there has become.
  var shape=0.;
  var kernels=0.;
  var sum=0.;
  var steam=0.;
  var heat=0.;
  let count=u32(u.lo.w);
  for(var i=0u;i<count;i++){
    let q=parcels[i];
    var d=p-q.c.xyz;
    if(abs(d.x)>q.c.w||abs(d.z)>q.c.w||d.y>q.c.w){continue;}
    // Below its centre a parcel is drawn out down to the ground under
    // this cell: a stem, a little narrower than the head, that drapes
    // over the berm and the ramp. An old parcel lets go (a.w falls to 0).
    if(d.y<0.){
      let reach=max(q.c.w,mix(q.c.w,q.c.y-soil,q.a.w));
      let down=-d.y/reach;
      d=vec3f(d.x*(1.+stemTaper*down),d.y*q.c.w/reach,d.z*(1.+stemTaper*down));
    }
    let k=1.-dot(d,d)/(q.c.w*q.c.w);
    if(k<=0.){continue;}
    let k2=k*k;
    shape+=k2*k2;
    kernels+=k;
    let w=q.a.x*k;
    sum+=w;
    steam+=w*q.a.y;
    heat+=w*q.a.z;
  }
  // Keep the outermost cells empty so clamped filtering fades to nothing.
  let rim=any(id==vec3u(0u))||id.x+1u==n.x||id.z+1u==n.z||id.y+1u==n.y;
  if(sum<=0.||rim||at.y<soil-.5*u.size.y/f32(n.y)){textureStore(field,id,vec4f(0.));return;}
  textureStore(field,id,vec4f(clamp(sqrt(sqrt(shape)),0.,1.),steam/sum,clamp(heat/sum,0.,1.),clamp(fill*sum/kernels,0.,1.)));
}

@group(0) @binding(3) var solved:texture_3d<f32>;
@group(0) @binding(4) var trilinear:sampler;
@group(0) @binding(5) var lit:texture_storage_3d<rgba16float,write>;
const stemTaper=.35;
// Parcel weights run to about 0.6 when fresh: this takes them to opaque.
const fill=1.9;
const sunSteps=10;
const fireSteps=7;
fn depthTo(p:vec3f,step:vec3f,count:i32)->f32{
  var tau=0.;
  let scale=1./u.size.xyz;
  let ds=length(step);
  for(var i=0;i<count;i++){
    let q=(p+step*(f32(i)+.6)-u.lo.xyz)*scale;
    if(any(q<vec3f(0.))||any(q>vec3f(1.))){break;}
    let cell=textureSampleLevel(solved,trilinear,q,0.);
    tau+=cell.r*cell.a*ds;
  }
  return tau*u.size.w;
}
@compute @workgroup_size(4,4,4) fn illuminate(@builtin(global_invocation_id) id:vec3u){
  let n=textureDimensions(lit);
  if(any(id>=n)){return;}
  let p=u.lo.xyz+(vec3f(id)+.5)/vec3f(n)*u.size.xyz;
  // Eroded edges pass more light than the smooth parcel sum suggests.
  let sunward=exp(-.55*depthTo(p,u.sun.xyz*24.,sunSteps));
  var fire=0.;
  if(u.fireA.w>0.){
    let axis=u.fireB.xyz-u.fireA.xyz;
    let along=clamp(dot(p-u.fireA.xyz,axis)/max(1.,dot(axis,axis)),0.,1.);
    let to=u.fireA.xyz+axis*along-p;
    fire=exp(-.4*depthTo(p,to/f32(fireSteps),fireSteps));
  }
  // Sky light reaches a cell through whatever lies above it.
  let open=exp(-.3*depthTo(p,vec3f(0.,30.,0.),5));
  textureStore(lit,id,vec4f(sunward,fire,open,1.));
}
