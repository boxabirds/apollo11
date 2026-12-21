// The gallery has a calibrated perspective negative. The outbound flight
// has one continuous geographic map, including the cloud patterns on film.
struct Film {
  lens:vec4f,
  rotation:vec4f,
  sun:vec3f,
  opacity:f32
}
fn toFilm(q:vec4f,p:vec3f)->vec3f{
  return p+2.*cross(q.xyz,cross(q.xyz,p)+q.w*p);
}
fn negativeSample(f:Film,p:vec3f,lod:f32)->vec3f{
  let k=f.lens.z*sqrt(1.-sqr(f.lens.w))/(1.-f.lens.w*p.z);
  let uv=f.lens.xy+vec2f(k,-k)*p.xy;
  return textureSampleLevel(coastMap,linearS,uv,lod).rgb;
}

fn registeredFilm(h:EarthRay,viewCos:f32,sun:vec3f,footprint:f32)->vec4f{
  let f=Film(g.flight,g.systems,g.sun.xyz,g.regolith.y);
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
  let size=textureDimensions(coastMap,0).x;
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
    var film=vec4f(0.);
    let gallery=g.geo.x==9.;
    if(gallery){film=registeredFilm(h,viewCos,sun,footprint);}
    // Behind the original photograph, including the whole far side
    // when the player turns it, keep the same Earth as in the flight.
    if(film.w<1.&&select(g.columns[10].y,g.regolith.x,gallery)==11.){
      let globe=coastGlobe(h,viewCos,sun,footprint);
      film=vec4f(mix(globe,film.rgb,film.w),w);
    }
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
