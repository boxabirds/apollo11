struct Globals {
  vp:mat4x4f, lightVP:mat4x4f,
  eye:vec4f, sun:vec4f, forward:vec4f, right:vec4f, up:vec4f,
  earth:vec4f, moon:vec4f, geo:vec4f, screen:vec4f, env:vec4f, fire:vec4f, effects:vec4f,
  country:vec4f, lettering:array<vec4f,4>,
  eq0:vec4f, eq90:vec4f, pole:vec4f, mapIds:vec4f, mapWeights:vec4f,
  flight:vec4f, systems:vec4f, beam:vec4f, daylight:vec4f, regolith:vec4f,
  cluster:vec4f, spoke:vec4f, outerFlow:vec4f, wake:vec4f, sic:vec4f,
  columns:array<vec4f,25>,
}
struct ObjectData { world:mat4x4f, props:vec4f, more:vec4f }
struct Particle { p:vec4f, u:vec4f, v:vec4f, rgb:vec4f, params:vec4f }
@group(0) @binding(0) var<uniform> g:Globals;
@group(0) @binding(1) var<storage,read> objects:array<ObjectData>;
@group(0) @binding(2) var<storage,read> sprites:array<Particle>;
@group(0) @binding(3) var<storage,read> fabric:array<f32>;
@group(1) @binding(0) var linearS:sampler;
@group(1) @binding(1) var weatherMap:texture_2d_array<f32>;
@group(1) @binding(2) var earthMap:texture_2d<f32>;
@group(1) @binding(3) var cloudMap:texture_2d<f32>;
@group(1) @binding(4) var moonMap:texture_2d<f32>;
@group(1) @binding(5) var reliefMap:texture_2d<f32>;
@group(1) @binding(6) var markings:texture_2d<f32>;
@group(1) @binding(7) var flags:texture_2d<f32>;
@group(1) @binding(8) var sunMap:texture_depth_2d;
@group(1) @binding(9) var depthS:sampler_comparison;
@group(1) @binding(10) var noiseMap:texture_2d<f32>;
@group(1) @binding(11) var repeatS:sampler;
@group(1) @binding(12) var envMap:texture_cube_array<f32>;
@group(1) @binding(13) var regolithMap:texture_2d<f32>;
@group(1) @binding(14) var<storage,read> marks:array<u32>;
@group(1) @binding(15) var<storage,read> prints:array<vec4f>;
@group(1) @binding(16) var detailMap:texture_2d_array<f32>;
@group(1) @binding(17) var panelMap:texture_2d<f32>;
@group(1) @binding(18) var padMap:texture_2d<f32>;
@group(1) @binding(19) var coastMap:texture_2d<f32>;
@group(1) @binding(20) var selene:texture_2d<f32>;
const PI=3.14159265359;
const TAU=6.28318530718;
fn sat(x:f32)->f32{return clamp(x,0.,1.);}
fn sqr(x:f32)->f32{return x*x;}
fn toLinear(x:vec3f)->vec3f{return x*(x*(x*.305306+.682171)+.012523);}
fn hash12(p:vec2f)->f32{
  var p3=fract(p.xyx*.1031);
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
fn grain(p:vec2f)->vec4f{return textureSampleLevel(noiseMap,repeatS,p/256.,0.);}
fn noise(p:vec3f)->f32{
  let a=floor(p);
  let x=fract(p);
  let f=x*x*(3.-2.*x);
  let rg=grain(a.xy+vec2f(37.,17.)*a.z+f.xy+.5).rg;
  return mix(rg.x,rg.y,f.z);
}
fn fbm(p:vec3f)->f32{
  return noise(p)*.55+noise(p*2.04+12.36)*.268+noise(p*4.13)*.124+noise(p*8.31-14.34)*.058;
}
fn rotate(p:vec2f,a:f32)->vec2f{
  let c=cos(a);let s=sin(a);
  return vec2f(c*p.x-s*p.y,s*p.x+c*p.y);
}
fn ray(uv:vec2f)->vec3f{
  let x=(uv.x*2.-1.-g.up.w)*g.right.w;
  return normalize(g.forward.xyz+g.forward.w*(g.right.xyz*x+g.up.xyz*(1.-2.*uv.y)));
}
@vertex fn fullscreen(@builtin(vertex_index) i:u32)->@builtin(position) vec4f {
  return vec4f(select(-1.,3.,i==1u),select(-1.,3.,i==2u),0.,1.);
}
// Adaptation to the Moon's shadow in open space, from celestial.ts. Elsewhere
// the slot belongs to other passes.
fn moonEclipse()->f32{
  return select(0.,sat(g.regolith.w),(g.geo.x==1.||g.geo.x==7.)&&g.eq0.w>.5);
}
fn earthLight()->f32{return sat(g.env.x);}
fn weatherScreen(uv:vec2f,index:i32)->vec4f{
  let texel=.5/vec2f(textureDimensions(weatherMap));
  let st=select(uv,uv.yx,g.screen.x<g.screen.y);
  return textureSampleLevel(weatherMap,linearS,clamp(st,texel,1.-texel),index,0.);
}
// Reconstruct the optical path only to the point being shaded. Preserve
// the eye's free path in front of distant clouds and inside clear holes.
fn cloudAt(uv:vec2f,metres:f32)->vec4f{
  let total=weatherScreen(uv,0);
  if(total.w<.00005){return vec4f(0.);}
  if(metres>60000.){return total;}
  let near=weatherScreen(uv,1);
  let info=weatherScreen(uv,2);
  var a=0.;
  if(metres<24.){a=near.x*metres/24.;}
  else if(metres<96.){a=mix(near.x,near.y,(metres-24.)/72.);}
  else if(metres<320.){a=mix(near.y,near.z,(metres-96.)/224.);}
  else if(metres<1024.){a=mix(near.z,near.w,(metres-320.)/704.);}
  else{a=mix(near.w,total.w,smoothstep(max(1024.,info.z*.69),max(1300.,info.z*1.17),metres));}
  return total*sat(a/total.w);
}
fn withWeather(c:vec3f,air:vec4f)->vec3f{return air.rgb+c*(1.-air.w);}
fn skyReflection(v:vec3f)->vec4f{
  let uv=vec2f(atan2(v.x,-v.z)/TAU+.5,acos(sat(v.y))*2./PI);
  return textureSampleLevel(weatherMap,linearS,uv,3,0.);
}
fn clearAir(v:vec3f)->vec3f{
  let y=sat(v.y);
  let depth=exp(-3.7*y);
  let forward=pow(sat(dot(v,g.sun.xyz)),10.);
  let air=mix(vec3f(.045,.163,.392),vec3f(.564,.701,.875),depth);
  let dawn=(1.-smoothstep(.06278,.44,g.sun.y))*select(0.,1.,g.geo.x==0.||g.geo.x==5.);
  let scattered=air+vec3f(.216,.195,.165)*forward*(.54+depth);
  return mix(scattered,scattered*vec3f(.62,.51,.46)+vec3f(.34,.104,.038)*depth*forward,dawn);
}
fn localSky(v:vec3f,lod:f32)->vec3f{
  let sky=clearAir(v);
  let cloud=skyReflection(v);
  return mix(withWeather(sky,cloud),sky,.037*lod);
}
// All detail lives in Earth-fixed directions. A view change, time warp or
// date-line crossing cannot slide the clouds, light or terrain in screen space.
fn terrestrial(n:vec3f)->vec3f{
  if(g.eq0.w<.5){
    let a=rotate(n.yz,-g.geo.w);
    return vec3f(rotate(vec2f(a.x,n.x),g.geo.z),-a.y);
  }
  return vec3f(dot(n,g.eq0.xyz),dot(n,g.eq90.xyz),dot(n,g.pole.xyz));
}
fn globeUV(n:vec3f)->vec2f{
  return vec2f(fract(.5+atan2(n.y,n.x)/TAU),.5-asin(clamp(n.z,-1.,1.))/PI);
}
fn bodyUV(n:vec3f,lon:f32,lat:f32)->vec2f{
  let a=rotate(n.yz,-lat);
  return vec2f((atan2(n.x,a.x)+lon)/TAU+.5,.5-asin(clamp(-a.y,-1.,1.))/PI);
}
fn atmospheric(v:vec3f)->vec3f{
  let y=max(v.y,0.);
  return mix(vec3f(.63,.75,.98),vec3f(.022,.136,.37),pow(sat(y*1.28),.37));
}
// In lunar orbit, the atmosphere table carries the horizon under
// each strip of the Sun. Its first vector projects a sky direction
// onto the disc's horizontal coordinate in units of solar radii.
fn lunarAperture(v:vec3f,pixel:f32)->f32{
  let frame=g.columns[0];
  if(g.geo.x!=2.||frame.w==0.){return 1.;}
  let u=dot(v.xz,frame.xy);
  let x=clamp((u+1.)*.5*frame.w-.5,0.,frame.w-1.);
  let i=u32(x);
  let a=g.columns[1u+i/4u][i%4u];
  let b=g.columns[1u+(i+1u)/4u][(i+1u)%4u];
  let y=mix(a,b,fract(x));
  let dy=pixel*frame.z;
  return smoothstep(y-dy,y+dy,v.y);
}
fn sunGlow(v:vec3f)->vec3f{
  let m=max(dot(v,g.sun.xyz),0.);
  let h=1./max(.000062,1.00004-m);
  var solar=vec3f(1.,.866,.65)*(.0016*h+.08*pow(m,25.));
  // No air at the Moon, so no warm aureole: only the lens scatters, a tight
  // white core in a faint blue veil (AS11-40-5872, 5873). Amounts estimated.
  if(g.geo.x==2.||g.geo.x==3.){
    solar=vec3f(1.,.96,.9)*.0007*h+vec3f(.62,.74,1.)*.02*pow(m,14.);
  }
  let radius=g.beam.w;
  let pixel=g.forward.w/g.screen.y;
  let separation=length(v-g.sun.xyz);
  var disk=1.-smoothstep(max(0.,radius-pixel),radius+pixel,separation);
  // Clip the image of the solar disk at the limb. Only the total
  // illuminance and lens glare scale by its integrated visible area.
  if(disk>0.&&g.sun.w<1.){
    let land=dot(v,g.earth.xyz)>sqrt(max(0.,1.-sqr(g.earth.w)));
    let moon=dot(v,g.moon.xyz)>sqrt(max(0.,1.-sqr(g.moon.w)));
    if(land){disk=0.;}
    if(g.geo.x==2.){disk*=lunarAperture(v,pixel);}
    else if(moon){disk=0.;}
  }
  return (solar*(.14+earthLight()*.86)*g.sun.w+vec3f(18.,16.,12.)*disk)*g.beam.xyz*g.daylight.y;
}

// The grain column evaluated along the incoming sun ray. Only material
// between a surface and the Sun casts a shadow. The first depth moment
// is an approximation where several independent layers overlap.
fn grainColumn(at:u32)->vec2f{
  return vec2f(fabric[at],fabric[at+1u]);
}
fn grainTransmission(point:vec3f)->f32{
  let axis=vec3f(g.regolith.z,0.,g.regolith.w);
  let uv=vec2f(dot(axis,point),dot(cross(g.sun.xyz,axis),point));
  var tau=0.;
  for(var id=0u;id<2u;id++){
    if(g.regolith[id]<1.){continue;}
    let start=u32(g.regolith[id])-1u;
    let grid=(uv-grainColumn(start))*fabric[start+2u];
    if(any(grid<vec2f(0.))||any(grid>=vec2f(143.,103.))){continue;}
    let ij=vec2u(grid);
    let k=start+4u+2u*(ij.y*144u+ij.x);
    let f=fract(grid);
    let column=mix(mix(grainColumn(k),grainColumn(k+2u),f.x),
                   mix(grainColumn(k+288u),grainColumn(k+290u),f.x),f.y);
    let distance=column.y/max(column.x,1e-7)-dot(g.sun.xyz,point);
    let edge=max(.004,fabric[start+3u]*1.35);
    tau+=column.x*smoothstep(-edge,edge,distance);
  }
  return exp(-tau);
}

// At the landing site the S-IC fields hold metres per texel, minus
// the depth span and the transforms from the near grid to each strip.
fn siteLight()->bool{return g.geo.x==3.&&g.sic.w<0.;}
fn siteSlice(p:vec2f,i:u32)->vec2f{
  if(i==0u){return p;}
  let t=select(g.spoke,g.outerFlow,i==2u);
  return p*t.xy+t.zw;
}
fn siteUV(p:vec2f,i:u32)->vec2f{
  let uv=p*vec2f(.5,-.5)+.5;
  return vec2f(uv.x,select(uv.y*.5,uv.y*.25+.25*f32(i+1u),i>0u));
}
// A single comparison suffices for reflections and airborne grains.
fn siteTap(p:vec3f)->f32{
  for(var i=0u;i<3u;i++){
    let q=siteSlice(p.xy,i);
    if(all(abs(q)<vec2f(.982))){
      return textureSampleCompareLevel(sunMap,depthS,siteUV(q,i),p.z+g.sic[i]/g.sic.w);
    }
  }
  return 1.;
}
