// The gallery has a calibrated perspective negative. The outbound flight
// has one continuous geographic map, including the cloud patterns on film.
struct Film {
  lens:vec4f,
  rotation:vec4f,
  sun:vec3f,
  opacity:f32,
  slot:f32
}
fn toFilm(q:vec4f,p:vec3f)->vec3f{
  return p+2.*cross(q.xyz,cross(q.xyz,p)+q.w*p);
}
fn negativeSample(f:Film,p:vec3f,lod:f32)->vec3f{
  let k=f.lens.z*sqrt(1.-sqr(f.lens.w))/(1.-f.lens.w*p.z);
  let uv=f.lens.xy+vec2f(k,-k)*p.xy;
  if(f.slot<15.){return textureSampleLevel(padMap,linearS,uv,lod).rgb;}
  return textureSampleLevel(coastMap,linearS,uv,lod).rgb;
}
// The scans already include a photographic tone curve. Undo the final
// display transform so the image passes through the shared HDR pipeline once.
fn negativeLight(rgb:vec3f)->vec3f{
  let y=pow(min(rgb,vec3f(.977)),vec3f(2.2));
  let a=2.51-2.43*y;
  let b=.03-.59*y;
  return (sqrt(b*b+.56*a*y)-b)/(2.*a);
}

struct EarthRay {
  h2:f32, scale:f32,
  stretch:vec3f, rayDir:vec3f, mid:vec3f,
  point:vec3f, normal:vec3f
}
// Intersect a ray with the WGS 84 surface, in units of equatorial
// radius. Restore the spherical Earth smoothly towards parking orbit.
fn earthRay(v:vec3f)->EarthRay{
  let w=filmExposure();
  let stretch=vec3f(1.,1.,1.+.00336409*w);
  let k=select(mix(g.earth.w,g.columns[10].z,w),g.earth.w,g.geo.x==9.);
  let rayDir=normalize(terrestrial(v)*stretch);
  let b=terrestrial(g.earth.xyz)*stretch;
  let toward=dot(rayDir,b);
  let crossTrack=cross(b,rayDir)/k;
  let h2=select(-1.,1.-dot(crossTrack,crossTrack),toward>0.);
  let t=sqrt(max(0.,h2));
  let mid=(rayDir*toward-b)/k;
  let surface=normalize(mid-rayDir*t);
  return EarthRay(h2,toward/k-t,stretch,rayDir,mid,surface/stretch,normalize(surface*stretch));
}

// The live globe and the Learn picker sample the same point. The map
// stores scene light at unit illumination with a vertical line of sight.
// Restore the current incident sunlight and slant path only after lookup.
fn coastGlobe(h:EarthRay,viewCos:f32,sun:vec3f,footprint:f32)->vec4f{
  if(g.columns[10].y!=11.){return vec4f(0.);}
  let lod=max(0.,log2(max(.01,footprint*f32(textureDimensions(padMap).x)/TAU))-.14);
  var color=textureSampleLevel(padMap,linearS,globeUV(h.normal),lod).rgb;
  let high=smoothstep(.36,.80,min(color.r,color.b));
  if(high>0.&&viewCos<.94){
    // A cloud deck 7 km up moves across the surface at oblique angles.
    let direction=normalize((h.mid-h.rayDir*sqrt(max(0.,h.h2+.0021962)))*h.stretch);
    let bank=textureSampleLevel(padMap,linearS,globeUV(direction),lod).rgb;
    color=mix(color,bank,high);
  }
  let mu=dot(h.normal,sun);
  let day=smoothstep(-.04,.12,mu);
  let lit=negativeLight(color)*(.14+max(0.,mu))*day;
  let delta=slantMass(viewCos)-slantMass(1.);
  let tau=(gasTau*delta.x+dustTau*delta.y)*(.79-.56*high);
  let haze=vec3f(.083,.170,.295)*smoothstep(-.06,.31,mu);
  return vec4f(haze+(lit-haze)*exp(-tau),filmExposure());
}

fn registeredFilm(h:EarthRay,viewCos:f32,sun:vec3f,footprint:f32)->vec4f{
  if(g.geo.x!=9.){return coastGlobe(h,viewCos,sun,footprint);}
  let f=Film(g.flight,g.systems,g.sun.xyz,g.regolith.y,g.regolith.x);
  if(f.opacity<=0.){return vec4f(0.);}
  let p=toFilm(f.rotation,h.point);
  let normal=toFilm(f.rotation,h.normal);
  let seen=vec3f(0.,0.,1.)-f.lens.w*p;
  let filmCos=dot(normal,normalize(seen));
  let alignment=-toFilm(f.rotation,terrestrial(g.earth.xyz)).z;
  let blend=smoothstep(.0001,.066,1.-alignment);
  var edge=0.;
  if(blend>0.&&filmCos>0.&&filmCos<.84){edge=.28*(fbm(h.point*13.)-.5);}
  let arch=smoothstep(-.042,.043,filmCos);
  let side=smoothstep(.099,.65,filmCos+edge)*smoothstep(.01,.19,filmCos);
  let mu=dot(h.normal,sun);
  let original=dot(h.normal,f.sun);
  let shift=smoothstep(.00001,.012,1.-dot(sun,f.sun));
  // Allow newly illuminated terrain to appear wherever the film recorded
  // night. Never project a bright photographed cloud onto the dark side.
  let coverage=mix(1.,smoothstep(-.05,.23,original)*smoothstep(-.06,.09,mu),shift);
  let opacity=f.opacity*mix(arch,side,blend)*coverage;
  if(opacity<=0.){return vec4f(0.);}
  let size=select(textureDimensions(coastMap,0).x,textureDimensions(padMap,0).x,f.slot<15.);
  let ratio=sqrt(1.-sqr(f.lens.w))/seen.z;
  let lod=max(0.,log2(max(.01,f32(size)*f.lens.z*footprint*ratio))-.14);
  let land=negativeSample(f,p,lod);
  var color=land;
  // Intersect a second shell 7 km above sea level. The two projections
  // agree at exposure time and develop parallax as the observer moves.
  if(alignment<.999999&&abs(h.normal.z)<.94){
    let cloud=toFilm(f.rotation,(h.mid-h.rayDir*sqrt(max(0.,h.h2+.0021962)))/h.stretch);
    let bank=negativeSample(f,cloud,lod);
    let high=smoothstep(.31,.77,min(bank.r,bank.b))*smoothstep(.09,.26,filmCos);
    color=mix(color,bank,high);
  }
  var captured=negativeLight(color);
  // Correct only the change in incident light and optical depth. The
  // original scan already contains sunlight and atmospheric scattering.
  if(shift>0.){
    let incidence=clamp((.14+max(0.,mu))/(.14+max(0.,original)),.25,2.);
    captured*=mix(1.,incidence,shift);
  }
  if(blend>0.){
    let delta=slantMass(viewCos)-slantMass(filmCos);
    let tau=gasTau*delta.x+dustTau*delta.y;
    let high=smoothstep(.31,.77,min(color.r,color.b));
    let haze=vec3f(.083,.170,.295)*smoothstep(-.06,.31,mu);
    let amount=clamp(tau,-vec3f(.82),vec3f(3.))*blend*(.79-.56*high);
    captured=max(vec3f(0.),haze+(captured-haze)*exp(-amount));
  }
  return vec4f(captured,opacity);
}

fn photographicEarth(v:vec3f,bg:vec3f)->vec3f{
  let h=earthRay(v);
  if(h.h2<-.033){return bg;}
  let sun=terrestrial(g.sun.xyz);
  let normal=toSky(h.normal);
  let viewCos=max(0.,dot(normal,-v));
  let footprint=h.scale*g.forward.w*2./g.screen.y;
  let aa=clamp(footprint*1.14,.00045,.03);
  let mu=dot(h.normal,sun);
  let w=filmExposure();
  var rgb=vec3f(0.);
  if(h.h2> -aa){
    let film=registeredFilm(h,viewCos,sun,footprint);
    if(film.w<1.){
      let lod=clamp(log2(max(.2,footprint*770.)),0.,9.);
      // Preserve the tracking exposure close to the Earth. At transfer
      // distance, expose for white cloud tops and let night go dark.
      let exposure=mix(.006,1.,smoothstep(-.072,.29,mu));
      let tint=mix(vec3f(1.),vec3f(.80,.79,.76)*exposure,w);
      rgb=earthColor(normal,v,h.scale,viewCos,lod)*tint;
    }
    rgb=mix(rgb,film.xyz,film.w);
  }
  if(h.h2<aa){
    let height=(sqrt(1.-min(0.,h.h2))-1.)*6378.;
    let depth=chordAir(height);
    let fade=mix(1.,smoothstep(-.086,.21,mu)*.7,w);
    let air=limb(normal,v,height,depth,1.)*fade;
    let transmitted=bg*exp(-gasTau*depth.x-dustTau*depth.y);
    rgb=mix(air+transmitted,rgb,smoothstep(-aa,aa,h.h2));
  }
  return rgb;
}
