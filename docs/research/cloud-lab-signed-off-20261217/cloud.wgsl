// Cloud lab: step M0 of docs/research/"Real-Time Fire-Lit Smoke ...".md.
// Site axes: +X north, +Y up from the launcher deck, +Z east, metres.
// Volumes are stored north, east, up, so a site point reads them as .xzy,
// as in src/gpu/launchCloudBake.wgsl. Radiance is in kcd/m², irradiance in klux.
const PI=3.14159265;
const MAX_LIGHTS=8u;
struct U {
  eye:vec4f,        // xyz, tan of half the vertical field of view
  right:vec4f,      // xyz, aspect
  up:vec4f,         // xyz, frame number
  fwd:vec4f,        // xyz, split: -1 fast only, 0 to 1 share of width drawn fast, 2 reference only
  size:vec4f,       // full width, height, render width, render height
  lo:vec4f,         // working box corner, share of the later frame
  box:vec4f,        // working box size, mission time
  aLo:vec4f,        // earlier frame: corner, seconds since it
  aSize:vec4f,      // its size, fastest flow
  bLo:vec4f,        // later frame: corner, seconds until it
  bSize:vec4f,      // its size, fastest flow
  sun:vec4f,        // unit vector to the Sun, advect (1) or crossfade (0)
  sunE:vec4f,       // direct normal irradiance, rgb klux, sky blueness
  skyZ:vec4f,       // zenith luminance, kcd/m², sun zenith cos, ground albedo, majorant
  skyMean:vec4f,    // mean radiance of the upper sky, rgb
  ground:vec4f,     // radiance of the lit ground, rgb, horizontal diffuse illuminance klux
  media:vec4f,      // steam albedo, soot albedo, steam extinction, soot extinction
  media2:vec4f,     // least share, density power, steam gain, soot from heat
  phase:vec4f,      // g forward, g back, forward share, octaves
  ms:vec4f,         // a, b, c, powder
  heat:vec4f,       // gas temperature, heat power, emission scale, ambient temperature
  march:vec4f,      // step, growth, max steps, jitter
  march2:vec4f,     // light steps, bounces, reference samples so far, fast samples so far
  terms:vec4f,      // sun, sky, fire, glow switches
  flame:vec4f,      // top of the column (engine exit), radius
  flame2:vec4f,     // lower end height, sheath length, vehicle base height, light count
  flameCore:vec4f,  // radiance of the bright column, rgb
  flameSheath:vec4f,// radiance of the sheath, rgb
  post:vec4f,       // exposure, 0, 0, 0
  tricks:vec4f,     // Supercell: fire taps (0 march, 1 taps), lit-side strength, its reach in metres, its slope
  tricks2:vec4f,    // Supercell: unsharp strength, scattering model (0 octaves, 1 three-term), empty-space skip, 0
  detail:vec4f,     // detail.wgsl: tricubic on, game erosion on, erosion share, sharpen power
  detail2:vec4f,    // detail.wgsl: profile floor, fine noise strength, its scale in metres, its warp in metres
  cur:vec4f,        // image being drawn: scene width and height, cloud width and height
  disp:vec4f,       // image being shown: scene width and height, cloud width and height
  band:vec4f,       // rows drawn this submit: first row, count (of the pass being drawn); slow-GPU repeat
  lights:array<vec4f,16>, // per light: position, radius; intensity rgb (kcd), 0
}
@group(0) @binding(0) var<uniform> u:U;
@group(0) @binding(1) var lin:sampler;
@group(0) @binding(2) var smokeA:texture_3d<f32>;
@group(0) @binding(3) var smokeB:texture_3d<f32>;
@group(0) @binding(4) var flowA:texture_3d<f32>;
@group(0) @binding(5) var flowB:texture_3d<f32>;
@group(0) @binding(6) var fieldOut:texture_storage_3d<rgba16float,write>;
@group(0) @binding(7) var field:texture_3d<f32>;
@group(0) @binding(8) var lightOut0:texture_storage_3d<rgba16float,write>;
@group(0) @binding(9) var lightOut1:texture_storage_3d<rgba16float,write>;
@group(0) @binding(10) var lightOut2:texture_storage_3d<rgba16float,write>;
@group(0) @binding(11) var light0:texture_3d<f32>;
@group(0) @binding(12) var light1:texture_3d<f32>;
@group(0) @binding(13) var light2:texture_3d<f32>;
@group(0) @binding(14) var<storage,read> planck:array<vec4f>;
@group(0) @binding(15) var<storage,read_write> geo:array<vec4f>;      // full size: colour, distance
@group(0) @binding(16) var<storage,read_write> fast:array<vec4f>;     // render size: in-scatter, transmittance
@group(0) @binding(17) var<storage,read_write> refImg:array<vec4f>;   // render size: whole radiance
@group(0) @binding(18) var hdrOut:texture_storage_2d<rgba16float,write>;
@group(0) @binding(19) var<storage,read> geoIn:array<vec4f>;
@group(0) @binding(20) var<storage,read> fastIn:array<vec4f>;
@group(0) @binding(21) var<storage,read> refIn:array<vec4f>;
@group(0) @binding(22) var coarseOut0:texture_storage_3d<rgba16float,write>;
@group(0) @binding(23) var coarseIn0:texture_3d<f32>;
@group(0) @binding(24) var coarseOut1:texture_storage_3d<rgba16float,write>;
@group(0) @binding(25) var coarseIn1:texture_3d<f32>;
@group(0) @binding(28) var flowOut:texture_storage_3d<rgba16float,write>;
@group(0) @binding(30) var bakedOut:texture_storage_3d<rgba16float,write>;
@group(0) @binding(31) var baked:texture_3d<f32>;   // density with the tricubic and erosion layers baked in (detail.wgsl)

// Five tricks from Supercell, a WebGL tornado demo by Blendi, under the MIT
// licence: "Copyright (c) 2026 Blendi (@blendi)". Permission is granted to use,
// copy and modify it provided this notice is kept; the software is provided
// "as is", without warranty of any kind. Their constants are quoted where used.
// 1. Fire taps: a few density taps towards a lamp instead of a march (sky/clouds.js:657-661).
// 2. Lit side from the change of density towards the light (sky/clouds.js:670).
// 3. Unsharp mask after the upscale (sky/common.js:164-168).
// 4. Three-term multiple-scattering fake (sky/upper.js:155-158).
// 5. Empty-space steps from a distance estimate (sky/clouds.js:640).
const tapShare=array<f32,3>(1./6.,.5,5./6.);
const threeExt=vec3f(1.62,.76,.24);   // upper.js:155-158
// Weights of their three terms: luminance of their day colours for direct,
// indirect and diffuse light (upper.js:165-167), about 1, .36 and .12.
const threeWeight=vec3f(1.,.36,.12);
const emptyBelow=1e-6;                 // extinction per metre counted as clear air

// ---------------------------------------------------------------- helpers
const TABLE_STEP=10.;   // kelvin per entry of the Planck table (lab/light.ts)
fn blackbody(kelvin:f32)->vec3f{
  let x=clamp(kelvin/TABLE_STEP,0.,f32(arrayLength(&planck)-2u));
  let i=u32(floor(x));
  return mix(planck[i].rgb,planck[i+1u].rgb,fract(x));
}
fn hg(c:f32,g:f32)->f32{
  let d=1.+g*g-2.*g*c;
  return (1.-g*g)/(4.*PI*d*sqrt(d));
}
// Dual-lobe Henyey-Greenstein, both lobes scaled by k for an octave.
fn phase(c:f32,k:f32)->f32{
  return mix(hg(c,u.phase.y*k),hg(c,u.phase.x*k),u.phase.z);
}
// Wrenninge octaves: sum of a^n p(c^n g) exp(-b^n tau).
fn octaves(c:f32,tau:f32)->f32{
  var sum=0.;var a=1.;var b=1.;var k=1.;
  let n=i32(u.phase.w);
  for(var i=0;i<n;i++){
    sum+=a*phase(c,k)*exp(-b*tau);
    a*=u.ms.x;b*=u.ms.y;k*=u.ms.z;
  }
  return sum;
}
// Supercell's three terms on the same optical depth: the first with the
// phase, the others spread evenly over the sphere.
fn threeTerm(c:f32,tau:f32)->f32{
  let e=exp(-threeExt*tau);
  return threeWeight.x*phase(c,1.)*e.x+(threeWeight.y*e.y+threeWeight.z*e.z)/(4.*PI);
}
fn scatterLight(c:f32,tau:f32)->f32{
  if(u.tricks2.y>.5){return threeTerm(c,tau);}
  return octaves(c,tau);
}
fn scatterFlat(tau:f32)->f32{
  if(u.tricks2.y>.5){return dot(threeWeight,exp(-threeExt*tau));}
  return octavesFlat(tau);
}
// The same for light that arrives from all over a hemisphere: no phase.
fn octavesFlat(tau:f32)->f32{
  var sum=0.;var a=1.;var b=1.;
  let n=i32(u.phase.w);
  for(var i=0;i<n;i++){sum+=a*exp(-b*tau);a*=u.ms.x;b*=u.ms.y;}
  return sum;
}
fn boxHit(o:vec3f,d:vec3f,lo:vec3f,hi:vec3f)->vec2f{
  let inv=1./d;
  let a=(lo-o)*inv;let b=(hi-o)*inv;
  let n=min(a,b);let f=max(a,b);
  return vec2f(max(max(n.x,n.y),max(n.z,0.)),min(f.x,min(f.y,f.z)));
}
fn toBox(p:vec3f)->vec3f{return ((p-u.lo.xyz)/u.box.xyz).xzy;}
fn inBox(q:vec3f)->bool{return all(q>=vec3f(0.))&&all(q<=vec3f(1.));}
// Steam and soot extinction, temperature in kK, heat, with the detail
// layers that are switched on (detail.wgsl): what the eye and the
// reference paths see.
fn medium(p:vec3f)->vec4f{
  let f=densityAt(p);
  return vec4f(f.x*u.media.z,f.y*u.media.w,f.z,f.w);
}
fn sigmaT(p:vec3f)->f32{let m=medium(p);return m.x+m.y;}
// The grid alone, trilinear: what the lighting volumes are built from, as
// the game builds its light grid from the coarse field.
fn sigmaCoarse(p:vec3f)->f32{
  let q=toBox(p);
  if(!inBox(q)){return 0.;}
  let f=textureSampleLevel(field,lin,q,0.);
  return f.x*u.media.z+f.y*u.media.w;
}

// ---------------------------------------------------------------- data
// The game's blend of two solved frames (launchCloudBake.wgsl, without the
// folds that add detail): each frame carried along its own flow to now.
const rim=.06;
fn inside(q:vec3f)->f32{
  let side=min(min(q.x,1.-q.x),min(q.z,1.-q.z));
  return smoothstep(0.,rim,min(side,1.-q.y))*step(-.02,q.y);
}
fn velocity(tex:texture_3d<f32>,lo:vec3f,size:vec4f,p:vec3f)->vec3f{
  let q=(p-lo)/size.xyz;
  let e=textureSampleLevel(tex,lin,q.xzy,0.).xyz*2.-1.;
  return sign(e)*e*e*size.w*inside(q);
}
fn smoke(tex:texture_3d<f32>,lo:vec3f,size:vec3f,p:vec3f)->vec2f{
  let q=(p-lo)/size;
  let s=textureSampleLevel(tex,lin,q.xzy,0.).rg;
  return s*s*inside(q);
}
@compute @workgroup_size(4,4,4) fn blend(@builtin(global_invocation_id) id:vec3u){
  let n=textureDimensions(fieldOut);
  if(any(id>=n)){return;}
  let p=u.lo.xyz+((vec3f(id)+.5)/vec3f(n)).xzy*u.box.xyz;
  let s=u.lo.w;
  var back=p;var ahead=p;
  let va=velocity(flowA,u.aLo.xyz,u.aSize,p);
  let vb=velocity(flowB,u.bLo.xyz,u.bSize,p);
  textureStore(flowOut,id,vec4f(mix(va,vb,s),0.));
  if(u.sun.w>.5){
    back=p-u.aLo.w*velocity(flowA,u.aLo.xyz,u.aSize,p-.5*u.aLo.w*va);
    ahead=p+u.bLo.w*velocity(flowB,u.bLo.xyz,u.bSize,p+.5*u.bLo.w*vb);
  }
  let now=mix(smoke(smokeA,u.aLo.xyz,u.aSize.xyz,back),smoke(smokeB,u.bLo.xyz,u.bSize.xyz,ahead),s);
  let steam=mix(textureSampleLevel(flowA,lin,((back-u.aLo.xyz)/u.aSize.xyz).xzy,0.).a,
    textureSampleLevel(flowB,lin,((ahead-u.bLo.xyz)/u.bSize.xyz).xzy,0.).a,s);
  // Density rises with the logarithm of the share of exhaust, from 0 at the
  // least share to 1 in pure exhaust, as the game's grid does.
  let floorShare=u.media2.x;
  var m=clamp(1.-log(max(now.x,floorShare))/log(floorShare),0.,1.);
  m=pow(m,u.media2.y);
  let edge=any(id==vec3u(0u))||id.x+1u==n.x||id.y+1u==n.y||id.z+1u==n.z;
  if(edge){m=0.;}
  let heat=clamp(now.y,0.,1.);
  let f=clamp(steam*u.media2.z,0.,1.)*(1.-u.media2.w*heat);
  let kelvin=u.heat.w+(u.heat.x-u.heat.w)*pow(heat,u.heat.y);
  textureStore(fieldOut,id,vec4f(m*f,m*(1.-f),kelvin*.001,heat));
}

// ---------------------------------------------------------------- lighting volumes
// Optical depth from a point to where a ray leaves the box, or to a point.
fn depthAlong(p:vec3f,d:vec3f,len:f32,steps:i32)->f32{
  var tau=0.;
  let ds=len/f32(steps);
  for(var i=0;i<steps;i++){tau+=sigmaCoarse(p+d*(f32(i)+.5)*ds);}
  return tau*ds;
}
fn depthOut(p:vec3f,d:vec3f,steps:i32)->f32{
  let h=boxHit(p,d,u.lo.xyz,u.lo.xyz+u.box.xyz);
  return depthAlong(p,d,max(0.,h.y),steps);
}
fn depthTo(p:vec3f,s:vec3f,steps:i32)->f32{
  let to=s-p;
  let len=length(to);
  if(len<.01){return 0.;}
  let d=to/len;
  let h=boxHit(p,d,u.lo.xyz,u.lo.xyz+u.box.xyz);
  return depthAlong(p,d,clamp(h.y,0.,len),steps);
}
fn lightPos(k:u32)->vec4f{return u.lights[2u*k];}
fn lightI(k:u32)->vec3f{return u.lights[2u*k+1u].rgb;}
fn lightCount()->u32{return u32(u.flame2.w);}
@compute @workgroup_size(4,4,4) fn illuminate(@builtin(global_invocation_id) id:vec3u){
  let n=textureDimensions(lightOut0);
  if(any(id>=n)){return;}
  let p=u.lo.xyz+((vec3f(id)+.5)/vec3f(n)).xzy*u.box.xyz;
  let steps=i32(u.march2.x);
  var t=array<f32,8>(0.,0.,0.,0.,0.,0.,0.,0.);
  for(var k=0u;k<lightCount();k++){t[k]=depthTo(p,lightPos(k).xyz,max(4,steps/2));}
  let sun=depthOut(p,u.sun.xyz,steps);
  let up=depthOut(p,vec3f(0.,1.,0.),steps);
  let down=depthOut(p,vec3f(0.,-1.,0.),max(4,steps/2));
  textureStore(lightOut0,id,vec4f(sun,up,t[0],t[1]));
  textureStore(lightOut1,id,vec4f(t[2],t[3],t[4],t[5]));
  textureStore(lightOut2,id,vec4f(t[6],t[7],down,0.));
}
struct Taus{sun:f32,up:f32,down:f32,fire:array<f32,8>}
fn taus(p:vec3f)->Taus{
  let q=toBox(p);
  let a=textureSampleLevel(light0,lin,q,0.);
  let b=textureSampleLevel(light1,lin,q,0.);
  let c=textureSampleLevel(light2,lin,q,0.);
  return Taus(a.x,a.y,c.z,array<f32,8>(a.z,a.w,b.x,b.y,b.z,b.w,c.x,c.y));
}

// ---------------------------------------------------------------- scene stand-ins
const padGround=-31.95;   // src/world/launchCloud.ts
const towerX=24.38;       // src/world/launcher.ts
const towerHalf=6.1;      // 40 ft square
const towerTop=115.8;     // 19 bays of 20 ft
const bay=6.096;
const deflector=-20.;     // where the column is cut while over the trench (estimate)
// Ground under the cloud: the mound with its trench, the crawlerway ramp and
// the launcher base, as in launchCloudBake.wgsl and src/world/padFloor.ts,
// with the 45 ft opening in the launcher deck.
fn earth(x:f32,z:f32)->f32{
  let wide=abs(z);
  let hole=abs(x)<6.86&&wide<6.86;
  if(!hole&&wide<21.4&&x>-15.&&x<37.1){return .2;}
  if(wide<8.84&&x>-68.6&&x<92.){return -27.11;}
  let mound=-14.31-17.64*max(max((abs(x)-59.5)/32.5,(wide-51.)/27.),0.);
  var ramp=padGround;
  if(x<-20.&&x>-420.){ramp=-14.427-17.783*clamp(max((-60.-x)/360.,(wide-26.)/45.),0.,1.);}
  return max(padGround,max(mound,ramp));
}
fn sdBox(p:vec3f,b:vec3f)->f32{
  let q=abs(p)-b;
  return length(max(q,vec3f(0.)))+min(max(q.x,max(q.y,q.z)),0.);
}
fn sdTower(p:vec3f)->f32{
  let q=p-vec3f(towerX,0.,0.);
  let outer=sdBox(q-vec3f(0.,.5*towerTop+2.,0.),vec3f(towerHalf+.5,.5*towerTop+2.5,towerHalf+.5));
  // Hammerhead crane on top, turned 51° (src/world/launcher.ts).
  let cr=q-vec3f(0.,towerTop+1.5,0.);
  let ca=cos(.89);let sa=sin(.89);
  let crane=sdBox(vec3f(ca*cr.x-sa*cr.z,cr.y,sa*cr.x+ca*cr.z)-vec3f(6.,0.,0.),vec3f(15.,1.2,1.));
  if(outer>1.){return min(outer,crane);}
  let e=towerHalf-.5;
  let a=abs(q.xz);
  let corner=length(a-vec2f(e))-.45;
  let yy=q.y-bay*round(q.y/bay);
  let beamX=length(vec2f(yy,a.y-e))-.3;
  let beamZ=length(vec2f(yy,a.x-e))-.3;
  // One diagonal brace in each bay of each face.
  let v=q.y-bay*floor(q.y/bay)-.5*bay;
  let l=1./sqrt(e*e+.25*bay*bay);
  let braceX=length(vec2f((q.z*.5*bay-v*e)*l,a.x-e))-.22;
  let braceZ=length(vec2f((q.x*.5*bay-v*e)*l,a.y-e))-.22;
  var d=min(min(corner,min(beamX,beamZ)),min(braceX,braceZ));
  d=max(d,sdBox(q-vec3f(0.,.5*towerTop,0.),vec3f(towerHalf,.5*towerTop,towerHalf)));
  return min(d,crane);
}
// Saturn V radius by height above the engine exits (approximate profile).
fn stackRadius(y:f32)->f32{
  if(y<3.){return 4.4;}
  if(y<67.){return 5.05;}
  if(y<72.){return mix(5.05,3.3,(y-67.)/5.);}
  if(y<91.){return 3.3;}
  if(y<99.5){return mix(3.3,1.96,(y-91.)/8.5);}
  if(y<103.){return 1.96;}
  if(y<106.5){return mix(1.96,.35,(y-103.)/3.5);}
  return .35;
}
const stackHeight=110.6;
fn sdVehicle(p:vec3f)->f32{
  let q=p-vec3f(0.,u.flame2.z,0.);
  let side=length(q.xz)-stackRadius(clamp(q.y,0.,stackHeight));
  return max(side*.9,max(-q.y,q.y-stackHeight));
}
// Distance and material: 1 ground, 2 concrete, 3 launcher, 4 tower, 5 vehicle.
fn scene(p:vec3f)->vec2f{
  var d=vec2f((p.y-earth(p.x,p.z))*.5,1.);
  if(p.y>-14.4&&abs(p.x)<92.&&abs(p.z)<78.){d.y=2.;}
  if(abs(p.z)<21.4&&p.x>-15.&&p.x<37.1&&p.y>-1.){d.y=3.;}
  let t=sdTower(p);
  if(t<d.x){d=vec2f(t,4.);}
  let v=sdVehicle(p);
  if(v<d.x){d=vec2f(v,5.);}
  return d;
}
const sceneLo=vec3f(-430.,-32.,-90.);
const sceneHiXZ=vec2f(150.,90.);
// First surface along a ray: distance and material, or 1e9 and 0 for sky.
// The ground plane is exact; the pad complex is sphere traced in its box.
fn trace(o:vec3f,d:vec3f,limit:f32)->vec2f{
  // Hit when nearer than about half a full-size pixel at that distance.
  let slope=u.eye.w/u.size.y;
  var best=vec2f(1e9,0.);
  if(d.y<0.){let t=(padGround-o.y)/d.y;if(t>0.){best=vec2f(t,1.);}}
  let hi=vec3f(sceneHiXZ.x,max(140.,u.flame2.z+stackHeight+2.),sceneHiXZ.y);
  let h=boxHit(o,d,sceneLo,hi);
  if(h.x<h.y){
    var t=h.x;
    let end=min(min(h.y,best.x),limit);
    for(var i=0;i<220;i++){
      if(t>end){break;}
      let s=scene(o+d*t);
      if(s.x<slope*t+.01){best=vec2f(t,s.y);break;}
      t+=max(s.x,.01);
    }
  }
  if(best.x>limit){return vec2f(1e9,0.);}
  return best;
}
fn normalAt(p:vec3f)->vec3f{
  let e=vec2f(.03,0.);
  return normalize(vec3f(scene(p+e.xyy).x-scene(p-e.xyy).x,scene(p+e.yxy).x-scene(p-e.yxy).x,scene(p+e.yyx).x-scene(p-e.yyx).x));
}
fn albedoOf(m:f32,p:vec3f)->vec3f{
  let g=u.skyZ.z;
  if(m<1.5){return g*vec3f(.95,1.,.72);}
  if(m<2.5){return min(vec3f(.9),1.6*g*vec3f(1.,.98,.94));}
  if(m<3.5){return vec3f(.33,.33,.34);}
  if(m<4.5){return vec3f(.5,.1,.05);}
  // Black roll pattern on the S-IC's lower half and above, white elsewhere.
  return vec3f(.78);
}
// The flame column: an emitting capsule from the engine exits down.
fn flameHit(o:vec3f,d:vec3f)->vec2f{
  if(u.flame.w<=0.||u.flameCore.a<=0.){return vec2f(1e9,0.);}
  let a=u.flame.xyz;let b=vec3f(a.x,u.flame2.x,a.z);
  let ba=b-a;let oa=o-a;let r=u.flame.w;
  let baba=dot(ba,ba);let bard=dot(ba,d);let baoa=dot(ba,oa);let rdoa=dot(d,oa);let oaoa=dot(oa,oa);
  let A=baba-bard*bard;let B=baba*rdoa-baoa*bard;let C=baba*oaoa-baoa*baoa-r*r*baba;
  let h=B*B-A*C;
  if(h<0.){return vec2f(1e9,0.);}
  let t=(-B-sqrt(h))/A;
  let y=baoa+t*bard;
  if(y>0.&&y<baba&&t>0.){return vec2f(t,y/baba);}
  let oc=select(o-b,oa,y<=0.);
  let bb=dot(d,oc);let cc=dot(oc,oc)-r*r;let hh=bb*bb-cc;
  if(hh>0.){let tt=-bb-sqrt(hh);if(tt>0.){return vec2f(tt,select(1.,0.,y<=0.));}}
  return vec2f(1e9,0.);
}
fn flameRadiance(along:f32)->vec3f{
  let len=u.flame.y-u.flame2.x;
  return select(u.flameCore.rgb,u.flameSheath.rgb,along*len<u.flame2.y);
}
// CIE standard general sky type 13 (lab/light.ts), with its colour.
fn sky(d:vec3f)->vec3f{
  let cz=max(d.y,0.);
  let gradation=1.-exp(-.32/max(cz,.01));
  let chi=acos(clamp(dot(d,u.sun.xyz),-1.,1.));
  let zs=acos(u.skyZ.y);
  let ind=1.+16.*(exp(-3.*chi)-exp(-3.*PI*.5))+.3*cos(chi)*cos(chi);
  let indZ=1.+16.*(exp(-3.*zs)-exp(-3.*PI*.5))+.3*cos(zs)*cos(zs);
  let l=u.skyZ.x*ind*gradation/(indZ*(1.-exp(-.32)));
  let blue=u.sunE.w;
  let zenith=vec3f(mix(1.,.55,blue),mix(1.,.72,blue),1.);
  let col=mix(vec3f(.93,.95,1.),zenith,sqrt(cz));
  return l*col/dot(col,vec3f(.2126,.7152,.0722));
}
fn sunIrradiance()->vec3f{return u.sunE.rgb;}
fn inBoxP(p:vec3f)->bool{return inBox(toBox(p));}
// Light on an opaque surface: Sun, sky, fires, each through the cloud.
fn shadeSurface(p:vec3f,n:vec3f,alb:vec3f)->vec3f{
  var tauSun=0.;var tauUp=0.;
  var fire=array<f32,8>(0.,0.,0.,0.,0.,0.,0.,0.);
  let lifted=p+n*.5;
  if(inBoxP(lifted)){let t=taus(lifted);tauSun=t.sun;tauUp=t.up;fire=t.fire;}
  else{tauSun=depthOut(lifted,u.sun.xyz,16);}
  var shadow=1.;
  if(dot(n,u.sun.xyz)>0.){if(trace(lifted,u.sun.xyz,400.).y>0.){shadow=0.;}}
  var e=u.terms.x*sunIrradiance()*max(0.,dot(n,u.sun.xyz))*exp(-tauSun)*shadow;
  e+=u.terms.y*u.ground.w*(.5+.5*n.y)*exp(-tauUp)*u.skyMean.rgb/dot(u.skyMean.rgb,vec3f(.2126,.7152,.0722));
  for(var k=0u;k<lightCount();k++){
    let l=lightPos(k);let to=l.xyz-p;let d2=dot(to,to);
    e+=u.terms.z*lightI(k)*max(0.,dot(n,to*inverseSqrt(d2)))/(d2+l.w*l.w)*exp(-fire[k]);
  }
  return alb/PI*e;
}
fn cameraRay(px:vec2f,w:vec2f)->vec3f{
  let ndc=vec2f(px.x/w.x*2.-1.,1.-px.y/w.y*2.);
  return normalize(u.fwd.xyz+u.right.xyz*ndc.x*u.eye.w*u.right.w+u.up.xyz*ndc.y*u.eye.w);
}

// ---------------------------------------------------------------- full-size scene
// Drawn at u.cur.xy, which may be smaller than the canvas while the view moves,
// in bands of rows (u.band) so that no submit is long.
fn inBand(row:u32)->bool{return f32(row)>=u.band.x&&f32(row)<u.band.x+u.band.y;}
@compute @workgroup_size(8,8) fn scenePass(@builtin(global_invocation_id) gid:vec3u){
  let w=vec2u(u.cur.xy);
  let id=vec3u(gid.x,gid.y+u32(u.band.x),0u);
  if(any(id.xy>=w)||!inBand(id.y)){return;}
  let d=cameraRay((vec2f(id.xy)+.5)*u.size.xy/u.cur.xy,u.size.xy);
  let o=u.eye.xyz;
  let hit=trace(o,d,3e4);
  let fl=flameHit(o,d);
  var c=vec3f(0.);var dist=hit.x;
  if(fl.x<hit.x){c=flameRadiance(fl.y);dist=fl.x;}
  else if(hit.y>0.){
    let p=o+d*hit.x;
    c=shadeSurface(p,normalAt(p),albedoOf(hit.y,p));
  }else{c=sky(d);}
  geo[id.y*w.x+id.x]=vec4f(c,dist);
}

// ---------------------------------------------------------------- fast renderer
fn hash(p:vec3u)->f32{
  var x=p.x*1664525u+p.y*1013904223u+p.z*2654435761u;
  x^=x>>16u;x*=0x7feb352du;x^=x>>15u;x*=0x846ca68bu;x^=x>>16u;
  return f32(x)/4294967296.;
}
// Radiance added per metre at p (in-scatter and emission), seen along d.
// Optical depth towards a lamp from three taps of density, lit by
// exp(-shade) as Supercell lights its cloud from the Sun (clouds.js:657-661).
fn fireTaps(p:vec3f,dir:vec3f,dist:f32)->f32{
  let h=boxHit(p,dir,u.lo.xyz,u.lo.xyz+u.box.xyz);
  let len=clamp(h.y,0.,dist);
  var tau=0.;
  for(var i=0;i<3;i++){tau+=sigmaT(p+dir*len*tapShare[i]);}
  return tau*len/3.;
}
// Brighter where the smoke thins towards the light, darker where it
// thickens: Supercell's sat(.49+(sd-front)*.0055) (clouds.js:670), with
// density for their distance. Averages to about 1, so strength 0 is physics.
fn litSide(p:vec3f,dir:vec3f,here:f32,dist:f32)->f32{
  if(u.tricks.y<=0.){return 1.;}
  let there=sigmaT(p+dir*min(u.tricks.z,.5*dist));
  let facing=clamp(.5+(here-there)/max(u.skyZ.w,1e-6)*u.tricks.w,0.,1.);
  return mix(1.,2.*facing,u.tricks.y);
}
fn sources(p:vec3f,d:vec3f,m:vec4f)->vec3f{
  let t=taus(p);
  let ss=u.media.x*m.x;let so=u.media.y*m.y;   // scattering coefficients
  let sc=ss+so;
  var s=vec3f(0.);
  // Sun: octaves, Beer-powder on the steam share only.
  let cs=dot(d,u.sun.xyz);
  let oct=scatterLight(cs,t.sun);
  let powder=mix(1.,1.-exp(-2.*t.sun),u.ms.w);
  let here=m.x+m.y;
  s+=u.terms.x*sunIrradiance()*oct*(ss*powder+so)*litSide(p,u.sun.xyz,here,1e9);
  // Sky from above and the lit ground from below: half a sphere each.
  s+=u.terms.y*sc*.5*(u.skyMean.rgb*scatterFlat(t.up)+u.ground.rgb*scatterFlat(t.down));
  // Fires. Their falloff I/(d²+r²) is Supercell's lamp 1/(1+(k d)²) (clouds.js:773)
  // with k = 1/r and the intensity over r².
  for(var k=0u;k<lightCount();k++){
    let l=lightPos(k);let to=l.xyz-p;let d2=dot(to,to);let dist=sqrt(d2);let dir=to/dist;
    var tau=t.fire[k];
    if(u.tricks.x>.5){tau=fireTaps(p,dir,dist);}
    s+=u.terms.z*sc*lightI(k)/(d2+l.w*l.w)*scatterLight(dot(d,dir),tau)*litSide(p,dir,here,dist);
  }
  // Emission of the hot gas: absorption times the Planck radiance.
  let absorb=(1.-u.media.x)*m.x+(1.-u.media.y)*m.y;
  s+=u.terms.w*u.heat.z*absorb*blackbody(m.z*1000.);
  return s;
}
@compute @workgroup_size(8,8) fn fastPass(@builtin(global_invocation_id) gid:vec3u){
  let rw=vec2u(u.cur.zw);
  let id=vec3u(gid.x,gid.y+u32(u.band.x),0u);
  if(any(id.xy>=rw)||!inBand(id.y)){return;}
  if(u.fwd.w>=0.&&f32(id.x)>=u.fwd.w*u.cur.z+1.){return;}
  let scale=u.size.x/u.cur.z;
  // Depth of the scene under this pixel, from the scene image of the same set.
  let gw=vec2u(u.cur.xy);
  let gp=min(vec2u((vec2f(id.xy)+.5)*vec2f(gw)/u.cur.zw),gw-1u);
  let limit=geoIn[gp.y*gw.x+gp.x].w;
  let d=cameraRay((vec2f(id.xy)+.5)*scale,u.size.xy);
  let o=u.eye.xyz;
  let h=boxHit(o,d,u.lo.xyz,u.lo.xyz+u.box.xyz);
  var light=vec3f(0.);var trans=1.;
  let t1=min(h.y,limit);
  if(h.x<t1){
    // Interleaved gradient noise, moved on by the golden ratio each frame.
    let ign=fract(52.9829189*fract(dot(vec2f(id.xy),vec2f(.06711056,.00583715))));
    let jit=fract(ign+.618034*u.up.w)*u.march.w;
    var t=h.x;
    let steps=i32(u.march.z);
    // A fixed budget of steps always reaches the far side: no step is
    // shorter than the span over the budget.
    let least=(t1-h.x)/f32(steps);
    var ds=max(max(u.march.x,t*u.march.y),least);
    t+=ds*jit;
    for(var i=0;i<steps;i++){
      if(t>=t1){break;}
      let p=o+d*t;
      // Empty-space skip: the coarse grid gives a distance below which there
      // is no smoke; step by it, as Supercell sphere traces its cloud
      // (clouds.js:640), and land on a fresh jitter of the next step.
      if(u.tricks2.z>.5){
        let gap=coarseGap(p);
        if(gap>ds){t+=gap;continue;}
      }
      let m=medium(p);
      let st=m.x+m.y;
      ds=max(max(u.march.x,t*u.march.y),least);
      if(st>1e-6){
        let seg=min(ds,t1-t+ds*jit);
        let tr=exp(-st*seg);
        light+=trans*sources(p,d,m)*(1.-tr)/st;
        trans*=tr;
        if(trans<.001){trans=0.;break;}
      }else{
        // Clear air: a longer step.
        ds*=2.;
      }
      t+=ds;
    }
  }
  let i=id.y*rw.x+id.x;
  let n=u.march2.w;
  let now=vec4f(light,trans);
  fast[i]=select(now,(fast[i]*n+now)/(n+1.),n>0.);
}

// ---------------------------------------------------------------- coarse grid for skipping
const coarseCell=8;      // fine cells per coarse cell along each axis
// Largest extinction in each block of 8³ cells and a border of two (the
// cubic filter reaches two cells out).
const coarseBorder=2;
@compute @workgroup_size(4,4,2) fn coarseMax(@builtin(global_invocation_id) id:vec3u){
  let n=textureDimensions(coarseOut0);
  if(any(id>=n)){return;}
  // Read from the baked density, which may be finer than the grid.
  let f=vec3i(textureDimensions(baked));
  let cell=f/vec3i(n);
  let lo=vec3i(id)*cell-coarseBorder;
  var top=0.;
  let span=cell+2*coarseBorder;
  for(var z=0;z<span.z;z++){for(var y=0;y<span.y;y++){for(var x=0;x<span.x;x++){
    let c=clamp(lo+vec3i(x,y,z),vec3i(0),f-1);
    let v=textureLoad(baked,c,0);
    top=max(top,v.x*u.media.z+v.y*u.media.w);
  }}}
  textureStore(coarseOut0,id,vec4f(top,0.,0.,0.));
}
// Distance in metres from anywhere in this block to the nearest block that
// holds smoke: the gaps between the blocks along each axis.
@compute @workgroup_size(4,4,2) fn coarseDist(@builtin(global_invocation_id) id:vec3u){
  let n=textureDimensions(coarseOut1);
  if(any(id>=n)){return;}
  let cell=(u.box.xyz/vec3f(n.xzy)).xzy;   // metres per block, stored order
  var best=1e9;
  for(var z=0u;z<n.z;z++){for(var y=0u;y<n.y;y++){for(var x=0u;x<n.x;x++){
    if(textureLoad(coarseIn0,vec3u(x,y,z),0).x<=emptyBelow){continue;}
    let gap=max(abs(vec3f(vec3i(vec3u(x,y,z))-vec3i(id)))-1.,vec3f(0.))*cell;
    best=min(best,length(gap));
  }}}
  textureStore(coarseOut1,id,vec4f(best,0.,0.,0.));
}
fn coarseGap(p:vec3f)->f32{
  let q=toBox(p);
  if(!inBox(q)){return 0.;}
  let n=vec3f(textureDimensions(coarseIn1));
  // The fine layer's warp has no tight bound: do not skip while it is on.
  if(u.detail2.y>0.){return 0.;}
  return textureLoad(coarseIn1,vec3u(min(q*n,n-1.)),0).x;
}

// ---------------------------------------------------------------- reference path tracer
struct Rng{s:u32}
fn rand(r:ptr<function,Rng>)->f32{
  (*r).s=(*r).s*747796405u+2891336453u;
  var w=(((*r).s>>(((*r).s>>28u)+4u))^(*r).s)*277803737u;
  w=(w>>22u)^w;
  return f32(w)/4294967296.;
}
fn sampleHG(d:vec3f,g:f32,r:ptr<function,Rng>)->vec3f{
  let a=rand(r);let b=rand(r);
  var c=1.-2.*a;
  if(abs(g)>.001){let s=(1.-g*g)/(1.-g+2.*g*a);c=(1.+g*g-s*s)/(2.*g);}
  // c is the cosine to the direction of travel.
  let sn=sqrt(max(0.,1.-c*c));let phi=2.*PI*b;
  let w=d;
  let t=normalize(select(vec3f(1.,0.,0.),vec3f(0.,1.,0.),abs(w.x)>.9));
  let x=normalize(cross(t,w));let y=cross(w,x);
  return normalize(x*cos(phi)*sn+y*sin(phi)*sn+w*c);
}
// Transmittance by ratio tracking against the majorant.
fn ratio(o:vec3f,d:vec3f,len:f32,r:ptr<function,Rng>)->f32{
  let h=boxHit(o,d,u.lo.xyz,u.lo.xyz+u.box.xyz);
  let end=min(h.y,len);
  var t=h.x;
  var tr=1.;
  let major=u.skyZ.w;
  if(t>=end||major<=0.){return 1.;}
  for(var i=0;i<4096;i++){
    t-=log(1.-rand(r))/major;
    if(t>=end){break;}
    tr*=1.-sigmaT(o+d*t)/major;
    if(tr<.05){if(rand(r)<.5){return 0.;}tr*=2.;}
  }
  return tr;
}
// Light from the Sun and one fire, chosen at random, at a point in the
// medium (phase) or on a surface (cosine).
fn direct(p:vec3f,d:vec3f,n:vec3f,surface:bool,r:ptr<function,Rng>)->vec3f{
  var l=vec3f(0.);
  let cs=dot(n,u.sun.xyz);
  var w=phase(dot(d,u.sun.xyz),1.);
  if(surface){w=max(0.,cs)/PI;}
  if(w>0.&&u.terms.x>0.){
    if(trace(p,u.sun.xyz,600.).y==0.){l+=sunIrradiance()*w*ratio(p,u.sun.xyz,1e9,r);}
  }
  let count=lightCount();
  if(count>0u&&u.terms.z>0.){
    let k=min(count-1u,u32(rand(r)*f32(count)));
    let lp=lightPos(k);let to=lp.xyz-p;let d2=dot(to,to);let dist=sqrt(d2);let dir=to/dist;
    var wl=phase(dot(d,dir),1.);
    if(surface){wl=max(0.,dot(n,dir))/PI;}
    if(wl>0.){l+=f32(count)*lightI(k)/(d2+lp.w*lp.w)*wl*ratio(p,dir,dist,r);}
  }
  return l;
}
fn cosineDir(n:vec3f,r:ptr<function,Rng>)->vec3f{
  let a=rand(r);let b=rand(r);
  let t=normalize(select(vec3f(1.,0.,0.),vec3f(0.,1.,0.),abs(n.x)>.9));
  let x=normalize(cross(t,n));let y=cross(n,x);
  let s=sqrt(a);let phi=2.*PI*b;
  return normalize(x*cos(phi)*s+y*sin(phi)*s+n*sqrt(1.-a));
}
@compute @workgroup_size(8,8) fn refPass(@builtin(global_invocation_id) id:vec3u){
  let rw=vec2u(u.cur.zw);
  if(any(id.xy>=rw)){return;}
  if(u.fwd.w>=0.&&u.fwd.w<=1.&&f32(id.x)<u.fwd.w*u.cur.z-1.){return;}
  var rng=Rng(u32(hash(vec3u(id.xy,u32(u.march2.z)))*4294967295.));
  let scale=u.size.x/u.cur.z;
  var d=cameraRay((vec2f(id.xy)+vec2f(rand(&rng),rand(&rng)))*scale,u.size.xy);
  var o=u.eye.xyz;
  var beta=vec3f(1.);var l=vec3f(0.);
  let major=u.skyZ.w;
  let maxB=i32(u.march2.y);
  var bounce=0;
  for(var step=0;step<100000;step++){
    let hit=trace(o,d,1e9);
    let fl=select(vec2f(1e9,0.),flameHit(o,d),bounce==0);
    let surf=min(hit.x,fl.x);
    // Delta tracking through the cloud up to the surface.
    let h=boxHit(o,d,u.lo.xyz,u.lo.xyz+u.box.xyz);
    var t=h.x;
    let end=min(h.y,surf);
    var scattered=false;
    if(t<end&&major>0.){
      for(var i=0;i<100000;i++){
        t-=log(1.-rand(&rng))/major;
        if(t>=end){break;}
        let p=o+d*t;
        let m=medium(p);
        let st=m.x+m.y;
        if(rand(&rng)*major<st){
          let ss=u.media.x*m.x;let so=u.media.y*m.y;
          let absorb=st-ss-so;
          l+=beta*u.terms.w*u.heat.z*absorb/st*blackbody(m.z*1000.);
          let alb=(ss+so)/st;
          beta*=alb;
          l+=beta*direct(p,d,vec3f(0.),false,&rng);
          // Sky and ground arrive by bounces; the Sun and fires by direct().
          o=p;
          let lobe=select(u.phase.y,u.phase.x,rand(&rng)<u.phase.z);
          d=sampleHG(d,lobe,&rng);
          scattered=true;
          break;
        }
      }
    }
    if(!scattered){
      if(fl.x<=hit.x&&fl.x<1e8){l+=beta*flameRadiance(fl.y);break;}
      if(hit.y==0.){
        // The Sun's disc is counted by direct(): skylight only.
        l+=beta*u.terms.y*sky(d);
        break;
      }
      let p=o+d*hit.x;
      let n=normalAt(p);
      let alb=albedoOf(hit.y,p);
      beta*=alb;
      let q=p+n*.05;
      l+=beta*direct(q,d,n,true,&rng);
      o=q;
      d=cosineDir(n,&rng);
    }
    bounce++;
    if(bounce>=maxB){break;}
    if(bounce>3){
      let keep=clamp(max(beta.r,max(beta.g,beta.b)),.05,1.);
      if(rand(&rng)>keep){break;}
      beta/=keep;
    }
  }
  let i=id.y*rw.x+id.x;
  let n=u.march2.z;
  refImg[i]=select(vec4f(l,1.),(refImg[i]*n+vec4f(l,1.))/(n+1.),n>0.);
}

// ---------------------------------------------------------------- composite
fn fetch4(i:vec2i,w:vec2i,isRef:bool)->vec4f{
  let c=clamp(i,vec2i(0),w-1);
  let k=u32(c.y*w.x+c.x);
  return select(fastIn[k],refIn[k],isRef);
}
fn upsample(px:vec2f,isRef:bool)->vec4f{
  let rw=vec2i(u.disp.zw);
  let st=px*u.disp.zw/u.size.xy-.5;
  let i=vec2i(floor(st));let f=fract(st);
  return mix(mix(fetch4(i,rw,isRef),fetch4(i+vec2i(1,0),rw,isRef),f.x),
    mix(fetch4(i+vec2i(0,1),rw,isRef),fetch4(i+vec2i(1,1),rw,isRef),f.x),f.y);
}
@compute @workgroup_size(8,8) fn composite(@builtin(global_invocation_id) id:vec3u){
  let w=vec2u(u.size.xy);
  if(any(id.xy>=w)){return;}
  let px=vec2f(id.xy)+.5;
  // The scene image may be smaller than the canvas: nearest pixel, so depth stays exact.
  let gw=vec2u(u.disp.xy);
  let gp=min(vec2u(px*u.disp.xy/u.size.xy),gw-1u);
  let g=geoIn[gp.y*gw.x+gp.x];
  var c=vec3f(0.);
  let split=u.fwd.w;
  let useRef=split>1.5||(split>=0.&&px.x>=split*u.size.x);
  if(useRef){c=upsample(px,true).rgb;}
  else{
    var v=upsample(px,false);
    // Unsharp mask after the upscale, c + k(c - mean of four neighbours one
    // render pixel away), as Supercell sharpens its clouds (common.js:164-168, k .34).
    if(u.tricks2.x>0.){
      let e=u.size.x/u.disp.z;
      let around=upsample(px+vec2f(e,0.),false)+upsample(px-vec2f(e,0.),false)+upsample(px+vec2f(0.,e),false)+upsample(px-vec2f(0.,e),false);
      v=v+u.tricks2.x*(v-.25*around);
      v=vec4f(max(v.rgb,vec3f(0.)),clamp(v.a,0.,1.));
    }
    c=g.rgb*v.a+v.rgb;
  }
  textureStore(hdrOut,id.xy,vec4f(min(c*u.post.x,vec3f(60000.)),1.));
}
