// Detail for the coarse solved grid, appended to cloud.wgsl (it uses its
// uniforms and bindings). Each layer has its own switch:
//   tricubic B-spline sampling of the grid,
//   the game's own erosion detail (src/gpu/launchCloud.wgsl), and
//   a fine noise layer, warped by curl noise and carried with the flow.
// The stored frames are 128 x 48 x 64 cells in boxes hundreds of metres long:
// at T+4.7 s a cell is 7.3 x 3.6 x 4.2 m, and smoke goes from a tenth to a
// third of full density across one of them. Read trilinearly, an edge that
// sharp shows each cell as a step.
@group(0) @binding(26) var noiseMap:texture_2d<f32>;
@group(0) @binding(27) var repeatS:sampler;
@group(0) @binding(29) var flowField:texture_3d<f32>;   // solved velocity now, site axes, m/s

// ---------------------------------------------------------------- tricubic
// Cubic B-spline filtering from eight trilinear taps: Sigg and Hadwiger,
// "Fast Third-Order Texture Filtering", GPU Gems 2, chapter 20.
fn cubicField(q:vec3f)->vec4f{
  let n=vec3f(textureDimensions(field));
  let c=q*n-.5;
  let i=floor(c);
  let f=c-i;
  let f2=f*f;let f3=f2*f;
  let w0=(1.-3.*f+3.*f2-f3)/6.;
  let w1=(4.-6.*f2+3.*f3)/6.;
  let w2=(1.+3.*f+3.*f2-3.*f3)/6.;
  let w3=f3/6.;
  let g0=w0+w1;let g1=w2+w3;
  let h0=(i-.5+w1/g0)/n;
  let h1=(i+1.5+w3/g1)/n;
  let a=mix(textureSampleLevel(field,lin,vec3f(h1.x,h0.y,h0.z),0.),textureSampleLevel(field,lin,vec3f(h0.x,h0.y,h0.z),0.),g0.x);
  let b=mix(textureSampleLevel(field,lin,vec3f(h1.x,h1.y,h0.z),0.),textureSampleLevel(field,lin,vec3f(h0.x,h1.y,h0.z),0.),g0.x);
  let c0=mix(b,a,g0.y);
  let d=mix(textureSampleLevel(field,lin,vec3f(h1.x,h0.y,h1.z),0.),textureSampleLevel(field,lin,vec3f(h0.x,h0.y,h1.z),0.),g0.x);
  let e=mix(textureSampleLevel(field,lin,vec3f(h1.x,h1.y,h1.z),0.),textureSampleLevel(field,lin,vec3f(h0.x,h1.y,h1.z),0.),g0.x);
  let c1=mix(e,d,g0.y);
  return mix(c1,c0,g0.z);
}
fn fieldAt(q:vec3f)->vec4f{
  if(u.detail.x>.5){return cubicField(q);}
  return textureSampleLevel(field,lin,q,0.);
}

// ---------------------------------------------------------------- the game's detail
// noise() is the game's (src/gpu/common.wgsl), on the same 256² pattern
// (src/gpu/textures.ts pattern(), rebuilt in lab/cloud.ts).
fn grain(p:vec2f)->vec4f{return textureSampleLevel(noiseMap,repeatS,p/256.,0.);}
fn noise(p:vec3f)->f32{
  let a=floor(p);
  let x=fract(p);
  let f=x*x*(3.-2.*x);
  let rg=grain(a.xy+vec2f(37.,17.)*a.z+f.xy+.5).rg;
  return mix(rg.x,rg.y,f.z);
}
// From here to eroded(): src/gpu/launchCloud.wgsl, unchanged but for its
// constants, which are sliders here, and its detail level, which is high.
fn creases(q:vec3f)->f32{
  return 1.-abs(2.*noise(q)-1.);
}
const wispBelow=vec2f(.3,.55);
fn detail(q:vec3f,px:f32,profile:f32)->vec3f{
  let mid=1.-smoothstep(.9,2.2,px);
  var billows=.4*creases(q*.024)+.6*creases(q*.061+vec3f(7.3,1.1,2.9));
  let broad=billows;
  if(mid>0.){billows=mix(billows,creases(q*.163+vec3f(-3.1,4.,5.7)),.42*mid);}
  let fineness=1.-smoothstep(.25,.9,px);
  var grainV=.5;
  if(fineness>0.){grainV=mix(.5,.6*noise(q*.5+vec3f(9.4,-7.,-2.2))+.4*noise(q*1.27),fineness);}
  let thin=1.-smoothstep(wispBelow.x,wispBelow.y,profile);
  if(thin<=0.){return vec3f(billows,broad,grainV);}
  let strand=noise(q*vec3f(.05,.021,.05)+vec3f(2.1,9.7,5.3));
  let wisps=.25+.75*abs(2.*noise(q*.043+1.7*strand)-1.);
  return vec3f(mix(vec2f(billows,broad),vec2f(wisps),thin*.5),grainV);
}
const flowPeriod=2.4;     // seconds the detail rides the flow before it is laid down afresh
const flowReach=22.;      // metres it may be carried in that time, either way
fn carried(p:vec3f,v:vec3f,px:f32,profile:f32)->vec3f{
  let phase=u.box.w/flowPeriod;
  let speed=length(v);
  let drift=v*min(1.,flowReach/max(.001,speed*.5*flowPeriod));
  var sum=vec3f(0.);
  var norm=0.;
  for(var k=0;k<2;k++){
    let at=phase+.5*f32(k);
    let f=fract(at);
    let w=1.-abs(2.*f-1.);
    let turn=floor(at)*vec3f(17.31,5.77,11.13)+f32(k)*vec3f(41.7,23.1,67.9);
    sum+=w*detail(p-drift*(f-.5)*flowPeriod+turn,px,profile);
    norm+=w*w;
  }
  return clamp((sum-vec3f(.55,.55,.5))/sqrt(norm)+vec3f(.55,.55,.5),vec3f(0.),vec3f(1.));
}
fn profileOf(grid:f32)->f32{
  return clamp((grid-u.detail2.x)/(1.-u.detail2.x),0.,1.);
}
fn eroded(profile:f32,cut:f32)->f32{
  let least=u.detail.z*cut;
  return clamp((profile-least)/(1.-least),0.,1.);
}

// ---------------------------------------------------------------- fine noise
// Smooth vector noise in -1..1 (as launchCloudBake.wgsl's swirl, on the
// game's noise), and its curl, which has no divergence: a warp by it folds
// the smoke without bunching it.
fn swirlN(p:vec3f)->vec3f{
  return vec3f(noise(p),noise(p+vec3f(31.4,-17.7,9.2)),noise(p+vec3f(-8.3,23.9,41.1)))*2.-1.;
}
fn curl(p:vec3f)->vec3f{
  let e=.35;
  let dx=vec3f(e,0.,0.);let dy=vec3f(0.,e,0.);let dz=vec3f(0.,0.,e);
  let px0=swirlN(p-dx);let px1=swirlN(p+dx);
  let py0=swirlN(p-dy);let py1=swirlN(p+dy);
  let pz0=swirlN(p-dz);let pz1=swirlN(p+dz);
  return vec3f((py1.z-py0.z)-(pz1.y-pz0.y),(pz1.x-pz0.x)-(px1.z-px0.z),(px1.y-px0.y)-(py1.x-py0.x))/(2.*e);
}
// Warp in metres and a density factor about 1, each carried with the flow
// in two copies half a period apart, as carried() does.
fn fineLayer(p:vec3f,v:vec3f)->vec4f{
  let scale=1./u.detail2.z;
  let phase=u.box.w/flowPeriod;
  let drift=v*min(1.,flowReach/max(.001,length(v)*.5*flowPeriod));
  var warp=vec3f(0.);var dens=0.;var norm=0.;
  for(var k=0;k<2;k++){
    let at=phase+.5*f32(k);
    let f=fract(at);
    let w=1.-abs(2.*f-1.);
    let q=(p-drift*(f-.5)*flowPeriod)*scale+floor(at)*vec3f(13.7,7.1,3.9)+f32(k)*vec3f(5.3,11.9,2.7);
    warp+=w*curl(q*.5);
    dens+=w*(.6*noise(q)+.4*noise(q*2.07+vec3f(4.1,-2.3,7.7)));
    norm+=w*w;
  }
  let n=sqrt(norm);
  return vec4f(warp/n*u.detail2.w,(dens/n-.5)*2.);
}

// ---------------------------------------------------------------- baked density
// Tricubic sampling and the game's erosion do not change from pixel to
// pixel or frame to frame, only with the time and their own settings, so
// they are evaluated once into a volume (bakeDetail) at one or two times the
// grid's size, and the march reads that with one trilinear fetch. The
// erosion's octaves finer than a baked cell drop out, as in the game they
// drop out finer than a pixel.
fn bakeDensity(p:vec3f,px:f32)->vec4f{
  let q=toBox(p);
  if(!inBox(q)){return vec4f(0.);}
  let f=fieldAt(q);
  let grid=f.x+f.y;
  var m=grid;
  if(u.detail.y>.5){
    let v=textureSampleLevel(flowField,lin,q,0.).xyz;
    let profile=profileOf(grid);
    let cut=carried(p,v,px,profile);
    m=pow(eroded(profile,cut.x),u.detail.w);
  }
  let share=select(vec2f(.5),f.xy/grid,grid>1e-6);
  return vec4f(m*share,f.z,f.w);
}
@compute @workgroup_size(4,4,4) fn bakeDetail(@builtin(global_invocation_id) id:vec3u){
  let n=textureDimensions(bakedOut);
  if(any(id>=n)){return;}
  let p=u.lo.xyz+((vec3f(id)+.5)/vec3f(n)).xzy*u.box.xyz;
  let cell=(u.box.xyz/vec3f(n.xzy));
  var out=bakeDensity(p,max(cell.x,max(cell.y,cell.z)));
  // Keep the outermost cells empty so clamped filtering fades to nothing.
  if(any(id==vec3u(0u))||id.x+1u==n.x||id.y+1u==n.y||id.z+1u==n.z){out=vec4f(0.,0.,out.zw);}
  textureStore(bakedOut,id,out);
}
// The density the eye and the reference paths see: the baked volume, with
// the fine noise layer (per pixel, when it is on) warping where it is read.
fn densityAt(p:vec3f)->vec4f{
  var at=p;
  var factor=1.;
  if(u.detail2.y>0.){
    let q0=toBox(p);
    if(!inBox(q0)){return vec4f(0.);}
    let layer=fineLayer(p,textureSampleLevel(flowField,lin,q0,0.).xyz);
    at=p+layer.xyz;
    factor=max(0.,1.+u.detail2.y*layer.w);
  }
  let q=toBox(at);
  if(!inBox(q)){return vec4f(0.);}
  let f=textureSampleLevel(baked,lin,q,0.);
  return vec4f(f.xy*factor,f.zw);
}
