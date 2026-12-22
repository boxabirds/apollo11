// Descent engine ejecta in the landing site's metre frame. No billboards.
// The radial profile contains normal optical depth, mean and upper knot
// and flight time. Density has finite extent ABOVE the sampled terrain.
struct Erosion {
  centre:vec4f, // impact x,y,z and annular source radius
  slope:vec4f,  // terrain gradient and horizontal thrust direction
  bed:vec4f,    // map centre and inverse spans of bed and radial profile
  clock:vec4f,  // mission seconds, time since cutoff, stand-off, mass rate
}
@group(1) @binding(21) var relief:texture_2d<f32>;
@group(1) @binding(22) var column:texture_2d<f32>;
@group(1) @binding(23) var<uniform> jet:Erosion;
@group(2) @binding(0) var solids:texture_depth_multisampled_2d;

fn ejecta(r:f32)->vec4f{
  return textureSampleLevel(column,linearS,vec2f(r*jet.bed.w,.5),0.);
}
fn plane(point:vec2f)->f32{
  return jet.centre.y+dot(point-jet.centre.xz,jet.slope.xy);
}
fn bedHeight(point:vec2f)->f32{
  let uv=(point-jet.bed.xy)*jet.bed.z+.5;
  return textureSampleLevel(relief,linearS,uv,0.).r;
}
// Integral of the compact 3/4 (1-u²) vertical kernel, including
// truncation by the near plane, terrain, a footpad or the cabin.
fn primitive(u:vec2f)->vec2f{
  let t=clamp(u,vec2f(-1.),vec2f(1.));
  return .5+t*(.75-.25*t*t);
}
// Uneven, short-lived streaks. Material passing a radius now left the bed
// 'age' ago, so what changed at the source then streams outward with the
// grains. Two families of filaments, few near the engine and many far out:
// new ones begin between the old as the sheet spreads, and none can be
// followed back to the centre like a drawn ray. Amounts are estimates.
const streakTurns=vec3f(9.,31.,120.);  // filaments per radian over two pi: near, far, and fine ones between them
const streakRate=vec3f(8.,14.,20.);    // changes at the source per second
const streakSpread=vec2f(2.,14.);      // m, over which the far ones take over
const streakGain=vec3f(2.6,2.,1.4);    // broad, fine, and whole sectors that come and go
const fineNear=.25;                    // share of the fine ones at the engine
const streakLevel=.21;                 // half the variance of the sum: keeps the mean optical depth
const streakWidth=vec2f(.5,.15);       // m, broad and fine
fn strand(at:vec2f,i:i32,born:f32)->f32{
  return noise(vec3f(at*streakTurns[i]+17.3*f32(i)+jet.centre.xz*.31,born*streakRate[i]))-.5;
}
const streakSector=vec2f(1.6,4.3);     // whole sectors: turns, and changes per second
// across: metres of the line of sight that run across the streaks. A low view
// looks through many at once, and what it sees is their mean.
fn streaks(at:vec2f,r:f32,age:f32,across:f32)->f32{
  let seen=vec3f(1./(1.+.4*across/streakWidth),1.);
  let born=jet.clock.x+jet.clock.y-age;
  let m=smoothstep(streakSpread.x,streakSpread.y,r);
  // Only where one family hands over to the other are both looked up.
  var broad=0.;
  if(m<1.){broad=strand(at,0,born)*(1.-m);}
  if(m>0.){broad+=strand(at,1,born)*m;}
  let fine=strand(at,2,born);
  let sector=noise(vec3f(at*streakSector.x+31.,born*streakSector.y))-.5;
  let angled=1.+dot(at,jet.slope.zw)*.83;
  // Close in, the fine ones would crowd into a fan of thin, even rays.
  return exp(dot(vec3f(broad,fine*mix(fineNear,1.,m),sector),streakGain*seen)-streakLevel*dot(seen*seen,vec3f(1./3.)))*angled;
}
const thinnest=.0002;                  // optical depth: twenty such intervals change a white pixel by one level in 255
fn visibleSun(position:vec3f)->f32{
  let p=(g.lightVP*vec4f(position,1.)).xyz;
  if(any(abs(p.xy)>=vec2f(.999))||p.z<0.||p.z>1.){return 1.;}
  let uv=p.xy*vec2f(.5,-.5)+.5;
  return textureSampleCompareLevel(sunMap,depthS,uv,p.z-.00004);
}
// Integrate over one interval. Its curvature and angular density are
// evaluated at the local crossing. For grazing rays use several short
// intervals. A vertical integral over the whole layer recovers tau.
fn interval(v:vec3f,gradient:f32,start:f32,end:f32,mid:f32)->vec3f{
  let p=g.eye.xyz+v*mid;
  let offset=p.xz-jet.centre.xz;
  let r=length(offset);
  let c=ejecta(r);
  if(c.x<.00001){return vec3f(0.);}
  let base=bedHeight(p.xz);
  // Two positive kernels. Both start at ground and integrate to
  // unity. Their weighted centre is c.y even as the layer collapses.
  let lower=.5*c.y;
  let upper=max(c.z,c.y);
  let extent=(vec2f(start,end)-mid)*gradient+p.y-base;
  if(max(extent.x,extent.y)<=0.||min(extent.x,extent.y)>=2.*upper){return vec3f(0.);}
  let height=max(vec2f(.00001),vec2f(lower,upper));
  let weight=lower/max(.00001,upper-lower);
  let a=primitive(extent.x/height-1.);
  let b=primitive(extent.y/height-1.);
  var distance=abs(a-b)/max(.000001,abs(gradient));
  if(abs(gradient)<.00001){
    let h=(p.y-base)/height-1.;
    distance=.75*max(vec2f(0.),1.-h*h)*(end-start)/height;
  }
  let path=mix(distance.x,distance.y,weight);
  if(c.x*path<thinnest){return vec3f(0.);}
  let at=offset/max(.01,r);
  let within=min(end-start,2.*upper/max(.0001,abs(gradient)));
  let tau=c.x*streaks(at,r,c.w,within*abs(v.x*at.y-v.z*at.x));
  let clear=visibleSun(vec3f(p.x,base+c.y,p.z));
  return vec3f(tau*path,tau*path*clear,tau*path*c.x);
}
// The guide uses this same path at its off-axis sample coordinates.
// Return optical depth and the light integrals before converting to RGB.
fn pathThroughSoil(clip:vec4f,v:vec3f)->vec3f{
  let rel=g.eye.xyz-jet.centre.xyz;
  let reach=1./jet.bed.w;
  let depth=textureLoad(solids,vec2i(clip.xy),0);
  let near=g.effects.w/max(.001,dot(v,g.forward.xyz));
  let far=near/max(depth,1.e-7);
  // Finite support of the cylindrical field, clipped by scene depth.
  let a=max(.00000001,dot(v.xz,v.xz));
  let b=dot(rel.xz,v.xz);
  let delta=b*b-a*(dot(rel.xz,rel.xz)-reach*reach);
  if(delta<=0.){return vec3f(0.);}
  let span=sqrt(delta);
  var lo=max(near,(-b-span)/a);
  var hi=min(far,(-b+span)/a);
  if(hi<=lo){return vec3f(0.);}
  let gradient=v.y-dot(v.xz,jet.slope.xy);
  var total=vec3f(0.);
  // Blend the two integration orders as a ray approaches the bed.
  // A hard switch here produces a travelling line when tilting.
  let steep=smoothstep(.188,.285,abs(gradient));
  if(steep>0.){
    let floorY=g.eye.y-plane(g.eye.xz);
    let t=clamp(-floorY/gradient,lo,hi);
    let test=g.eye.xyz+t*v;
    let c=ejecta(length(test.xz-jet.centre.xz));
    let mid=clamp(t+(bedHeight(test.xz)+c.y-test.y)/gradient,lo,hi);
    total=interval(v,gradient,lo,hi,mid)*steep;
  }
  if(steep<1.){
    // At shallow incidence the eye can pass through the annulus twice,
    // or even be inside it. Integrate each vertical crossing separately.
    let height=g.eye.y-plane(g.eye.xz);
    if(abs(gradient)>.0001){
      let ends=(vec2f(-2.,4.8)-height)/gradient;
      lo=max(lo,min(ends.x,ends.y));
      hi=min(hi,max(ends.x,ends.y));
    }
    if(hi>lo){
      let step=clamp(2.4,(hi-lo)/20.,(hi-lo)/3.);
      let n=min(20,i32(ceil((hi-lo)/step)));
      for(var i=0;i<n;i++){
        let start=lo+step*f32(i);
        let end=min(hi,start+step);
        total+=(1.-steep)*interval(v,gradient,start,end,.5*(start+end));
      }
    }
  }
  return total;
}
@fragment fn sheet(@builtin(position) clip:vec4f)->@location(0) vec4f{
  let v=ray(clip.xy/g.screen.xy);
  let total=pathThroughSoil(clip,v);
  if(total.x<.00001){return vec4f(0.);}
  let direct=total.y/total.x;
  let sunlight=max(.08,g.sun.y-dot(g.sun.xz,jet.slope.xy));
  let tauLight=total.z/(total.x*sunlight);
  // Direct sunlight is attenuated on the way to the bed. Diffuse mare
  // bounce remains in geometric shadow. Single scattering uses a weak
  // backscatter lobe for dark lunar grains and a finite diffuse term.
  let mu=dot(v,g.sun.xyz);
  // Dual Henyey-Greenstein lobes for irregular exposed grains.
  let b1=vec2f(-.28,.556);
  let lobes=(1.-b1*b1)*inverseSqrt(pow(1.+b1*b1-2.*b1*mu,vec2f(3.)));
  let phase=.59*lobes.x+.41*lobes.y;
  let directPath=.47+.53*exp(-.26*tauLight);
  let camera=exp(-total.x);
  let glow=vec3f(.348,.339,.318)*g.daylight.z;
  let light=.116+.884*directPath*phase*direct*g.sun.w;
  let dust=glow*light*(1.-camera);
  let bed=camera*(1.-direct*.47*(1.-exp(-.38*tauLight)));
  return vec4f(dust,1.-bed);
}
