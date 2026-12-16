// Heights are metres from R=1737.4 km. High resolution atlas pages are
// surrounded by sixteen texels of continuous survey data, even at longitude 0.
const lunarR=1737400.;
const lunarGrid=vec2f(7712.,6656.);
const metresPerDegree=30323.35176;
const atlasScale=vec2f(360.,-180.);
// Near the landing site the frame is turned about the vertical onto the
// landed cabin. g.env.y is that angle from west-up-north, zero in orbit.
fn siteTurn()->f32{return select(0.,g.env.y,g.geo.x==2.||g.geo.x==3.);}
fn lunarUV(n:vec3f)->vec2f{
  let m=rotate(n.xz,-siteTurn());
  return bodyUV(vec3f(-m.x,n.y,-m.y),g.geo.z,g.geo.w);
}
struct Coverage {
  base:vec2f, belt:vec2f, approach:vec2f, weight:vec2f,
}
fn locate(uv:vec2f)->Coverage{
  let deg=(uv-.5)*atlasScale;
  let edge=min(min(deg.x-22.,42.-deg.x),min(1.5-deg.y,deg.y+.25));
  let a=smoothstep(.016,.182,edge);
  let b=1.-smoothstep(2.14,2.956,abs(deg.y));
  let col=fract(uv.x+.5)*6.;
  let k=(deg.x-22.)*.1;
  let belt=(vec2f(fract(col)*7680.,floor(col)*800.+(3.-deg.y)*128.)+16.)/lunarGrid;
  let approach=(vec2f(fract(k)*5120.,4800.+floor(k)*928.+(1.5-deg.y)*512.)+16.)/lunarGrid;
  return Coverage(uv,belt,approach,vec2f(b,a));
}
fn relief(tile:Coverage,offset:vec2f,lod:f32)->f32{
  var h=0.;
  if(tile.weight.x<1.){
    h=textureSampleLevel(reliefMap,linearS,tile.base+offset/vec2f(360.,180.),lod-3.).r;
  }
  if(tile.weight.x>0.&&tile.weight.y<1.){
    let z=textureSampleLevel(selene,linearS,tile.belt+offset*(128./lunarGrid),lod).r;
    h=mix(h,z,tile.weight.x);
  }
  if(tile.weight.y>0.){
    let z=textureSampleLevel(selene,linearS,tile.approach+offset*(512./lunarGrid),lod+2.).r-1926.;
    h=mix(h,z,tile.weight.y);
  }
  return h;
}
fn lunarVertex(q:vec3f,local:bool)->vec3f{
  var xz=q.xz;
  var blend=1.;
  if(local){
    let r=length(xz);
    if(r<701.){return q;}
    blend=smoothstep(701.,965.,r);
  }else{
    let r=g.flight.y*(exp(q.y*g.flight.z)-1.);
    xz*=r;
  }
  // Compute sag from tangent distance rather than subtracting two
  // planetary radii. This retains small ridges in the landing area.
  let u=xz/lunarR;
  let c=sqrt(max(0.,1.-dot(u,u)));
  let n=vec3f(u.x,c,u.y);
  let survey=locate(lunarUV(n));
  let h=relief(survey,vec2f(0.),-2.);
  let y=h*c-g.flight.x-dot(xz,u)/(1.+c);
  return mix(q,vec3f(xz.x*(1.+h/lunarR),y,xz.y*(1.+h/lunarR)),blend);
}
// A population of small simple impacts below DEM resolution. Use the
// analytic profile gradient for shadows around the rim. Keep the samples
// fixed in selenographic space so nothing slides with the camera.
fn microImpact(p:vec2f)->vec3f {
  let rng=grain(floor(p)+.5);
  let radius=.057+.231*rng.z*rng.z;
  let d=(fract(p)-.5+(rng.xy-.5)*(1.-3.12*radius))/radius;
  let r2=dot(d,d);
  if(r2>2.525){return vec3f(0.);}
  let r=sqrt(max(.00001,r2));
  let rim=exp(-22.*sqr(r-.962));
  let bowl=exp(-2.1*r2);
  let age=(.24+.75*rng.w*rng.w);
  let slope=age*(1.23*r*bowl-2.14*(r-.96)*rim);
  return vec3f(-slope*d/r,age*(rim*.23-bowl*.07));
}
fn impactBand(q:vec2f,size:f32,cs:vec2f,px:f32)->vec3f{
  if(px>size*.166){return vec3f(0.);}
  let b=mat2x2f(cs,vec2f(-cs.y,cs.x));
  let v=microImpact((b*q)/size);
  return vec3f(transpose(b)*v.xy,v.z)*(1.-smoothstep(size*.042,size*.166,px));
}
// LROC WAC 643 nm. Binding 18 is reused for the projected lunar data.
// Resolve brightness at the footprint, avoiding aliased crater rims below
// the screen's sampling rate. Pixel coordinates here are measured from edges.
fn lunarAlbedo(uv:vec2f,foot:f32)->f32{
  let dims=vec2f(6912.,4672.);
  let deg=(uv-.5)*atlasScale;
  let reduction=6912./f32(textureDimensions(padMap).x);
  let lod=log2(max(.001,foot/(399.*reduction)))-.45;
  let close=1.-smoothstep(4.35,6.48,abs(deg.y));
  var result=0.;
  if(close<1.){
    let map=textureSampleLevel(moonMap,linearS,uv,lod-1.737).r;
    result=.028+.357*map*map+.074*map;
  }
  if(close>0.){
    let col=fract(uv.x+.5)*4.;
    let pixels=vec2f(fract(col)*6840.+36.,floor(col)*1024.+512.-deg.y*76.);
    let edge=min(min(deg.x-21.25,43.75-deg.x),min(480./304.-deg.y,deg.y+96./304.));
    let local=smoothstep(.053,.27,edge)*(1.-smoothstep(550.,1740.,foot));
    var tile=pixels/dims;
    var a=textureSampleLevel(padMap,linearS,tile,lod).r;
    if(local>0.){
      let p=vec2f((deg.x-21.25)*304.+36.,4576.-deg.y*304.)/dims;
      a=mix(a,textureSampleLevel(padMap,linearS,p,lod+2.).r,local);
    }
    let broad=textureSampleLevel(padMap,linearS,tile,3.).r;
    a=clamp(a+.44*(a-broad),.058,.92);
    result=mix(result,.12*4.28*a,close);
  }
  return result;
}
fn lunarSurface(pos:vec3f,eye:vec3f,px:f32)->vec3f{
  let radial=normalize(pos+vec3f(0.,lunarR+g.flight.x,0.));
  let light=g.sun.xyz;
  let day=dot(light,radial);
  let uv=lunarUV(radial);
  let survey=locate(uv);
  let pole=rotate(vec2f(0.,cos(g.geo.w)),siteTurn());
  let bearing=normalize(cross(vec3f(pole.x,sin(g.geo.w),pole.y),radial));
  let north=cross(radial,bearing);
  let lat=(.5-uv.y)*PI;
  let span=max(.14,cos(lat));
  let horizontal=dot(bearing,light);
  let vertical=dot(north,light);
  let view=max(.022,dot(radial,eye));
  let footprint=px*inverseSqrt(view);
  let reduction=7712./f32(textureDimensions(selene).x);
  let resolution=mix(mix(16.,128.,survey.weight.x),512.,survey.weight.y);
  let cell=metresPerDegree*reduction/resolution;
  let lod=log2(max(.002,footprint*128./(metresPerDegree*reduction)))-.5;
  let dx=min(8000.,max(.63*cell,.71*footprint));
  let step=dx/metresPerDegree;
  let horizontalStep=vec2f(step/span,0.);
  let verticalStep=vec2f(0.,-step);
  let center=relief(survey,vec2f(0.),lod);
  let e=relief(survey,horizontalStep,lod);
  let w=relief(survey,-horizontalStep,lod);
  let n=relief(survey,verticalStep,lod);
  let s=relief(survey,-verticalStep,lod);
  let gradient=vec2f(w-e,s-n)*(.5/dx);
  var slope=gradient;
  let cavity=sat(((e+w+n+s)*.25-center)/dx);
  var sunlight=smoothstep(-.065,.013,day);
  // Horizon test along the projected Sun direction. Reproject each
  // sample across atlas boundaries and account for the falling curvature.
  if(day<.61&&sunlight>0.){
    let delta=vec2f(horizontal/span,-vertical)/vec2f(TAU*lunarR,PI*lunarR);
    var horizon=-1.;
    var r=max(cell,dx)*1.23;
    for(var i=0;i<7;i++){
      let next=locate(uv+r*delta);
      let z=relief(next,vec2f(0.),max(lod,log2(r*.00029)));
      let slopeToSun=(z-center)/r-.5*r/lunarR;
      horizon=max(horizon,slopeToSun);
      r*=1.975;
    }
    sunlight*=smoothstep(horizon-.014,horizon+.014,day);
  }
  // Physical dimensions are shared across all orbits. Fade only those
  // crater sizes represented in the source at this particular resolution.
  let q=(uv-vec2f(.56520317,.49625467))*vec2f(TAU*lunarR,-PI*lunarR);
  let clast=grain(q/221.);
  let detail=grain(q/39.);
  let warp=(grain(q/971.).rg-.5)*112.+(clast.xy-.5)*16.8;
  var profile=vec3f(0.);
  if(footprint<1280.){
    let p=q+warp;
    profile+=impactBand(p,5988.,vec2f(.96,.28),footprint)*(1.-survey.weight.x)*.72;
    profile+=impactBand(p,2048.,vec2f(.6,-.8),footprint)*(1.-.96*survey.weight.y)*.68;
    profile+=impactBand(q+(detail.xy-.5)*3.,615.,vec2f(.8,.6),footprint)*(.94-.65*survey.weight.y);
    profile+=impactBand(q+(detail.ba-.5)*2.,287.,vec2f(.28,-.96),footprint)*.62;
    profile+=impactBand(q,115.,vec2f(-.8,.6),footprint)*.69;
    profile+=impactBand(q,38.,vec2f(.96,-.28),footprint)*.63;
    profile+=impactBand(q,13.,vec2f(-.6,.8),footprint)*.63;
  }
  slope+=profile.xy*.724;
  let pattern=textureSampleLevel(regolithMap,repeatS,q/2364.,log2(max(.1,footprint*.44))).rgba-.5;
  let fine=1.-smoothstep(12.,112.,footprint);
  let mid=1.-smoothstep(70.,711.,footprint);
  let large=1.-smoothstep(380.,3100.,footprint);
  slope+=pattern.rg*.48*mid+.046*(clast.xy-.5)*mid+.082*(detail.ba-.5)*fine;
  let normal=normalize(radial+slope.x*bearing+slope.y*north);
  let mu0=sat(dot(light,normal));
  let mu=max(.076,dot(eye,normal));
  let map=lunarAlbedo(uv,footprint);
  let trace=grain(q/1526.);
  let detailLight=1.+profile.z*.68+large*.147*(trace.b-.5)+mid*(.15*(clast.z-.5)+pattern.w)+fine*.18*(detail.r-.5);
  let phaseCos=clamp(dot(eye,light),-1.,1.);
  let phase=1.1+.47*phaseCos+.49*phaseCos*phaseCos+.52/(1.+13.*sqrt(1.-phaseCos));
  let disk=mu0/(.75*mu0+mu);
  let exposure=mix(1.05,2.38,1.-smoothstep(2800.,26300.,g.geo.y));
  let albedo=map*detailLight*exposure;
  let direct=(.43*disk+.447*mu0)*phase*sunlight;
  let bounce=.014*sat(day*5.+.1)+.004*smoothstep(-.065,.04,day);
  let value=albedo*(1.-.54*cavity)*(direct+bounce);
  // Low-light exterior camera. Keep the unlit globe distinguishable
  // from empty sky without filling in the shadows on the day side.
  let limbDarkening=.37+.63*sqrt(mu);
  let skyVisibility=clamp(1.-2.95*cavity+.37*slope.x-.21*slope.y,.24,1.31);
  let night=albedo*skyVisibility*limbDarkening*(1.-smoothstep(-.17,.023,day));
  return vec3f(1.04,1.014,.98)*value+vec3f(.017,.023,.038)*night+vec3f(.00021,.00025,.00039);
}
