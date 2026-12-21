// The sky, Learn picker and reflective heat shield share the same
// photographic Earth, ray geometry, sunlight and atmosphere.
// Mode 7 can also be a detached observer moving along the transfer.
// The atmospheric table is only repurposed in high vacuum.
fn transferEarth()->bool{
  return (g.geo.x==1.||g.geo.x==2.||g.geo.x==7.)&&g.columns[10].x== -5337.;
}
fn filmExposure()->f32{
  if(g.geo.x==9.){return 1.;}
  return select(0.,1.-smoothstep(.25,.50,g.earth.w),transferEarth());
}

const gasTau=vec3f(.049323,.097275,.221292);
const dustTau=vec3f(.071171,.08,.092065);

// Fast fit to the spherical slant integrals for sea-level view rays.
fn slantMass(c:f32)->vec2f{
  let x=sat(c);
  let x2=x*x;
  let d=vec2f(1.)+vec2f(.33746,1.137)*x/(x+vec2f(.04292,.04460))
    +vec2f(.13204,-.41935)*x2/(x2+vec2f(.002154,.007034));
  return vec2f(2.004458,2.)/(x+sqrt(x2+vec2f(.00323137,.00047957)*(1.-x2)*d));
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

// The map stores scene light at unit illumination with a vertical line of sight.
// Restore the current incident sunlight and slant path only after lookup.
fn coastGlobe(h:EarthRay,viewCos:f32,sun:vec3f,footprint:f32)->vec3f{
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
  return haze+(lit-haze)*exp(-tau);
}
