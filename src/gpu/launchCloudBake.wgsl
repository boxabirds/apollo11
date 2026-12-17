// Launch cloud on a site-fixed grid. The first pass reads the two solved
// frames either side of this mission time (src/world/launchCloud.ts) and
// carries each along its own flow to now, so a front moves between frames
// and does not fade from one place to the next. The second marches that
// field towards the Sun, the flame and the sky, so the image pass needs no
// shadow rays of its own.
// Volumes are stored north, east, up: a site point reads them as .xzy.
struct Bake {
  lo:vec4f,      // box corner in site metres, share of the later frame
  size:vec4f,    // box size, extinction per metre at full density
  sun:vec4f,     // unit vector to the Sun in site axes, thinning of the last frame
  fireA:vec4f,   // top of the luminous column, its strength
  fireB:vec4f,   // its lower end, ground height
  aLo:vec4f,     // earlier frame: box corner, seconds since it
  aSize:vec4f,   // its box size, fastest flow in it, m/s
  bLo:vec4f,     // later frame: box corner, seconds until it
  bSize:vec4f,   // its box size, fastest flow in it
  blaze:vec4f,   // fire in the trench: its south and north ends, its height, mission seconds
  more:vec4f,    // strength of that fire
}
@group(0) @binding(0) var<uniform> u:Bake;
@group(0) @binding(1) var smokeA:texture_3d<f32>;
@group(0) @binding(2) var smokeB:texture_3d<f32>;
@group(0) @binding(3) var flowA:texture_3d<f32>;
@group(0) @binding(4) var flowB:texture_3d<f32>;
@group(0) @binding(5) var trilinear:sampler;
@group(0) @binding(6) var field:texture_storage_3d<rgba16float,write>;
@group(0) @binding(7) var warmth:texture_storage_3d<rgba16float,write>;
// The grid holds the share of exhaust on a logarithmic scale, 0 at
// leastShare and 1 at pure exhaust. Away from a front the share falls off
// roughly exponentially, so this is close to a distance from the surface,
// which the image pass needs in order to fold it.
const leastShare=.001;
// Optical density that the image pass will give this cell, on average:
// about half of what is above the floor survives the detail.
const profileFloor=.2;
fn opacity(d:f32)->f32{
  return .7*sqrt(clamp((d-profileFloor)/(1.-profileFloor),0.,1.));
}
const rim=.06;           // share of the box over which a frame fades at its sides and top
// 1 inside a frame's box, 0 outside. The bottom is the ground and stays.
fn inside(q:vec3f)->f32{
  let side=min(min(q.x,1.-q.x),min(q.z,1.-q.z));
  return smoothstep(0.,rim,min(side,1.-q.y))*step(-.02,q.y);
}
// Velocity is stored as a signed square root of its share of the fastest.
fn velocity(tex:texture_3d<f32>,lo:vec3f,size:vec4f,p:vec3f)->vec3f{
  let q=(p-lo)/size.xyz;
  let e=textureSampleLevel(tex,trilinear,q.xzy,0.).xyz*2.-1.;
  return sign(e)*e*e*size.w*inside(q);
}
// Share of exhaust and heat, both stored as square roots.
fn smoke(tex:texture_3d<f32>,lo:vec3f,size:vec3f,p:vec3f)->vec2f{
  let q=(p-lo)/size;
  let s=textureSampleLevel(tex,trilinear,q.xzy,0.).rg;
  return s*s*inside(q);
}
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
// Ground under the cloud in site metres: the mound with its trench, the
// crawlerway ramp and the launcher base, as in src/world/padFloor.ts.
fn earth(x:f32,z:f32)->f32{
  let wide=abs(z);
  if(wide<21.4&&x>-15.&&x<37.1){return .2;}
  if(wide<8.84&&x>-68.6&&x<92.){return -27.11;}
  let mound=-14.31-17.64*max(max((abs(x)-59.5)/32.5,(wide-51.)/27.),0.);
  var ramp=u.fireB.w;
  if(x<-20.&&x>-420.){ramp=-14.427-17.783*clamp(max((-60.-x)/360.,(wide-26.)/45.),0.,1.);}
  return max(u.fireB.w,max(mound,ramp));
}
// The solver's cells are 4 m: its thermals come out as smooth caps where
// the real ones are broken by eddies it cannot hold. Fold the space the
// frames are read in, on two scales that this grid can hold, and carry the
// folds along the solved flow so that they roll with it. Near the ground a
// fold only moves sideways, which keeps the foot of the cloud on the ground.
const foldLong=vec2f(.019,12.);    // per metre, metres of displacement
const foldShort=vec2f(.045,7.);
const foldPeriod=5.;               // seconds a fold rides the flow before it is laid down afresh
const foldReach=30.;               // metres it may be carried in that time, either way
fn folded(p:vec3f,v:vec3f,time:f32)->vec3f{
  let phase=time/foldPeriod;
  let drift=v*min(1.,foldReach/max(.001,length(v)*.5*foldPeriod));
  var shift=vec3f(0.);
  var norm=0.;
  for(var k=0;k<2;k++){
    let at=phase+.5*f32(k);
    let f=fract(at);
    let w=1.-abs(2.*f-1.);
    let q=p-drift*(f-.5)*foldPeriod+floor(at)*vec3f(31.7,13.3,57.1)+f32(k)*vec3f(71.3,19.9,43.7);
    shift+=w*(swirl(q*foldLong.x)*foldLong.y+swirl(q*foldShort.x+vec3f(17.,5.,3.))*foldShort.y);
    norm+=w*w;
  }
  shift/=sqrt(norm);
  let free=smoothstep(0.,30.,p.y-earth(p.x,p.z));
  return p+shift*vec3f(1.,free,1.);
}
@compute @workgroup_size(4,4,4) fn blend(@builtin(global_invocation_id) id:vec3u){
  let n=textureDimensions(field);
  if(any(id>=n)){return;}
  let p=u.lo.xyz+((vec3f(id)+.5)/vec3f(n)).xzy*u.size.xyz;
  let s=u.lo.w;
  // Where this air was at the earlier frame and will be at the later one:
  // one midpoint step along each frame's own flow.
  let va=velocity(flowA,u.aLo.xyz,u.aSize,p);
  let vb=velocity(flowB,u.bLo.xyz,u.bSize,p);
  let v=mix(va,vb,s);
  let w=folded(p,v,u.blaze.w);
  let back=w-u.aLo.w*velocity(flowA,u.aLo.xyz,u.aSize,p-.5*u.aLo.w*va);
  let ahead=w+u.bLo.w*velocity(flowB,u.bLo.xyz,u.bSize,p+.5*u.bLo.w*vb);
  let now=mix(smoke(smokeA,u.aLo.xyz,u.aSize.xyz,back),smoke(smokeB,u.bLo.xyz,u.bSize.xyz,ahead),s)*u.sun.w;
  // Keep the outermost cells empty so clamped filtering fades to nothing.
  let edge=any(id==vec3u(0u))||id.x+1u==n.x||id.y+1u==n.y||id.z+1u==n.z;
  let dense=select(clamp(1.-log(max(now.x,leastShare))/log(leastShare),0.,1.),0.,edge);
  textureStore(field,id,vec4f(dense,v));
  let steam=mix(textureSampleLevel(flowA,trilinear,((back-u.aLo.xyz)/u.aSize.xyz).xzy,0.).a,textureSampleLevel(flowB,trilinear,((ahead-u.bLo.xyz)/u.bSize.xyz).xzy,0.).a,s);
  textureStore(warmth,id,vec4f(now.y,steam,0.,0.));
}

@group(0) @binding(8) var solved:texture_3d<f32>;
@group(0) @binding(10) var lit:texture_storage_3d<rgba16float,write>;
const sunSteps=8; 
const fireSteps=5;
// Two fires light the smoke: the engine column, which climbs with the
// vehicle, and the burning gas at each end of the trench. Their light falls
// off with the square of the distance outside fireSize, and with the smoke
// in between: near billows blaze and put the ones behind them in shade.
const fireSize=28.;      // metres
const fireThick=.24;     // share of the extinction that counts: the rest is thrown forward
const columnAt=array<f32,2>(.12,.6);   // shares of its length at which the column is sampled
const mouthOut=22.;      // metres beyond the end of the trench at which the fire there is centred
fn depthTo(p:vec3f,step:vec3f,count:i32)->f32{
  var tau=0.;
  let scale=1./u.size.xyz;
  let ds=length(step);
  for(var i=0;i<count;i++){
    let q=(p+step*(f32(i)+.6)-u.lo.xyz)*scale;
    if(any(q<vec3f(0.))||any(q>vec3f(1.))){break;}
    tau+=opacity(textureSampleLevel(solved,trilinear,q.xzy,0.).r)*ds;
  }
  return tau*u.size.w;
}
// Light of a fire at s that reaches p. The steps grow with distance, so a
// billow next to p still casts its shadow.
fn fireAt(p:vec3f,s:vec3f)->f32{
  let to=s-p;
  let d=length(to);
  var tau=0.;
  for(var i=0;i<fireSteps;i++){
    let a=f32(i)/f32(fireSteps);let b=f32(i+1)/f32(fireSteps);
    let m=.5*(a*a+b*b);
    let q=(p+to*m-u.lo.xyz)/u.size.xyz;
    if(any(q<vec3f(0.))||any(q>vec3f(1.))){continue;}
    tau+=opacity(textureSampleLevel(solved,trilinear,q.xzy,0.).r)*(b*b-a*a)*d;
  }
  return exp(-fireThick*tau*u.size.w)/(1.+d*d/(fireSize*fireSize));
}
@compute @workgroup_size(4,4,4) fn illuminate(@builtin(global_invocation_id) id:vec3u){
  let n=textureDimensions(lit);
  if(any(id>=n)){return;}
  let p=u.lo.xyz+((vec3f(id)+.5)/vec3f(n)).xzy*u.size.xyz;
  // Thin edges pass more light than a straight line through the mean suggests.
  let sunward=exp(-.32*depthTo(p,u.sun.xyz*26.,sunSteps));
  var column=0.;
  if(u.fireA.w>0.){
    for(var k=0;k<2;k++){column+=fireAt(p,mix(u.fireA.xyz,u.fireB.xyz,columnAt[k]));}
    column*=u.fireA.w/2.;
  }
  var mouths=0.;
  if(u.more.x>0.){
    // The nearer of the two: the other is 200 m off and behind the launcher.
    mouths=u.more.x*fireAt(p,vec3f(select(u.blaze.x-mouthOut,u.blaze.y+mouthOut,p.x>.5*(u.blaze.x+u.blaze.y)),u.blaze.z,0.));
  }
  // Sky light reaches a cell through whatever lies above it.
  let open=exp(-.3*depthTo(p,vec3f(0.,26.,0.),5));
  textureStore(lit,id,vec4f(sunward,column,mouths,open));
}
