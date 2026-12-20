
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

