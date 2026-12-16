// Earth-fixed geocentric coordinates, equatorial radii. The camera
// calibration lives in flight (centre, radius and R/D) and systems
// (Earth-fixed to film rotation). Never extrapolate around the far side.
fn toFilm(p:vec3f)->vec3f{
  let q=g.systems;
  return p+2.*cross(q.xyz,cross(q.xyz,p)+q.w*p);
}
fn negativeSample(p:vec3f,lod:f32)->vec3f{
  let k=g.flight.z*sqrt(1.-sqr(g.flight.w))/(1.-g.flight.w*p.z);
  let uv=g.flight.xy+vec2f(k,-k)*p.xy;
  if(g.regolith.x<15.){return textureSampleLevel(padMap,linearS,uv,lod).rgb;}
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
fn blueMarble(v:vec3f)->vec3f{
  // Ray versus the WGS84 ellipsoid. Stretch the polar axis for a
  // sphere intersection, then transform the normal by inverse transpose.
  let stretch=vec3f(1.,1.,1.00336409);
  let rayDir=normalize(v*stretch);
  let b=g.earth.xyz*stretch;
  let toward=dot(rayDir,b);
  let crossTrack=cross(b,rayDir)/g.earth.w;
  let h2=1.-dot(crossTrack,crossTrack);
  if(h2<-.033||toward<=0.){return vec3f(0.);}
  let t=sqrt(max(0.,h2));
  let mid=(rayDir*toward-b)/g.earth.w;
  let surface=normalize(mid-rayDir*t);
  let p=surface/stretch;
  let normal=normalize(surface*stretch);
  let viewCos=max(0.,dot(normal,-v));
  let scale=toward/g.earth.w-t;
  let footprint=scale*g.forward.w*2./g.screen.y;
  let aa=max(.00045,footprint*1.14);
  let filmPoint=toFilm(p);
  let mu=dot(normal,g.sun.xyz);
  let filmCos=(toFilm(normal).z-g.flight.w*dot(normal,p))/length(vec3f(0.,0.,1.)-g.flight.w*filmPoint);
  // Weight approaches zero near the original limb as a camera orbits.
  // With the lens on axis keep the actual photographed horizon.
  let alignment=-toFilm(g.earth.xyz).z;
  let blend=smoothstep(.0001,.066,1.-alignment);
  // The film resolves far fewer km per sample near the centre.
  // Taper its contribution in the oblique annulus. A soft boundary in
  // fixed Earth coordinates avoids a moving stripe across the cloud decks.
  var edge=0.;
  if(blend>0.&&filmCos>0.&&filmCos<.84){edge=.28*(fbm(p*13.)-.5);}
  let arch=smoothstep(-.042,.043,filmCos);
  let side=smoothstep(.099,.65,filmCos+edge)*smoothstep(.01,.19,filmCos);
  let opacity=g.regolith.y*mix(arch,side,blend);
  var rgb=vec3f(0.);
  if(h2> -aa&&opacity<1.){
    let lod=clamp(log2(max(.2,footprint*770.)),0.,9.);
    // Keep the same exposure across the day/night boundary. The normal
    // tracking view lifts shadows for navigation. Film leaves them dark.
    let exposure=mix(.006,1.,smoothstep(-.072,.29,mu));
    rgb=earthColor(normal,v,scale,viewCos,lod)*exposure*vec3f(.83,.78,.64);
  }
  if(h2> -aa&&opacity>0.){
    let size=select(textureDimensions(coastMap,0).x,textureDimensions(padMap,0).x,g.regolith.x<15.);
    let ratio=sqrt(1.-sqr(g.flight.w))/(1.-g.flight.w*filmPoint.z);
    let lod=max(0.,log2(max(.01,f32(size)*g.flight.z*footprint*ratio))-.14);
    let land=negativeSample(filmPoint,lod);
    var color=land;
    // Separate the bright cloud tops from the surface by an estimated
    // 7 km. At the original viewpoint the two projections coincide.
    if(alignment<.999999&&abs(normal.z)<.94){
      let cloud=toFilm((mid-rayDir*sqrt(max(0.,h2+.0021962)))/stretch);
      let bank=negativeSample(cloud,lod);
      let high=smoothstep(.31,.77,min(bank.r,bank.b))*smoothstep(.09,.26,filmCos);
      color=mix(color,bank,high);
    }
    var captured=negativeLight(color);
    if(blend>0.){
      // Correct for the change in optical depth along the viewing ray.
      // Negatives include atmospheric scattering already. Only apply
      // the differential column, allowing for the higher cloud albedo.
      let delta=slantMass(viewCos)-slantMass(filmCos);
      let tau=gasTau*delta.x+dustTau*delta.y;
      let high=smoothstep(.31,.77,min(color.r,color.b));
      let haze=vec3f(.083,.170,.295)*smoothstep(-.06,.31,mu);
      let amount=clamp(tau,-vec3f(.82),vec3f(3.))*blend*(.79-.56*high);
      captured=max(vec3f(0.),haze+(captured-haze)*exp(-amount));
    }
    rgb=mix(rgb,captured,opacity);
  }
  if(h2<aa){
    let h=(sqrt(1.-min(0.,h2))-1.)*6378.;
    let air=limb(normal,v,h,chordAir(h),1.)*smoothstep(-.086,.21,mu)*.7;
    rgb=mix(air,rgb,smoothstep(-aa,aa,h2));
  }
  return rgb;
}
