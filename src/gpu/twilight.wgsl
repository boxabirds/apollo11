// Pacific civil twilight in the local tangent frame. The luminous
// horizon faces the computed solar azimuth even when the disc is hidden.
// Radiances include the slow adaptation of the recovery camera.
fn dawnHorizon(v:vec3f)->vec3f{
  // Looking steeply down there is no horizon, so no side of it is warm.
  let az=dot(v.xz,g.sun.xz)*inverseSqrt(max(select(.0001,.5,v.y<0.),dot(v.xz,v.xz)));
  let t=smoothstep(-.117,.006,g.sun.y);
  let warm=exp((az-1.)*2.71);
  let flare=exp((az-1.)*13.25);
  let haze=mix(vec3f(.093,.115,.209),vec3f(.297,.365,.514),t);
  return haze+vec3f(.577,.218,.067)*warm*(.41+.59*t)+vec3f(.677,.238,.066)*flare*t;
}
fn marineSky(dir:vec3f)->vec3f{
  let h=max(0.,dir.y);
  let az=dot(dir.xz,g.sun.xz);
  let t=smoothstep(-.116,.004,g.sun.y);
  let north=vec3f(.023,.058,.124)*(.56+.44*t);
  let horizon=dawnHorizon(dir);
  let rayleigh=vec3f(.076,.129,.212)*exp(-h*3.01);
  let purple=vec3f(.106,.061,.089)*exp(-sqr((h-.087)*12.));
  let afterglow=vec3f(1.275,.47,.13)*t*exp(-sqr((h-.032)*18.)+12.*(az-1.));
  let sky=mix(north+rayleigh,horizon,exp(-h*12.1));
  return sky+purple+afterglow;
}
// Air between the eye and something below the horizon. Away from the horizon it is
// thinner and bluer than the bright band where every path through the haze ends.
fn airBelow(dir:vec3f)->vec3f{
  let dip=sqrt(2.*max(.2,g.geo.y+g.eye.y)/6371000.);
  return marineSky(dir)*mix(vec3f(.4,.5,.68),vec3f(1.),exp(min(0.,dir.y+dip)*9.));
}
fn seaSky(v:vec3f,detail:f32)->vec3f{
  return withWeather(marineSky(v),skyReflection(v));
}

fn recoverySky(dir:vec3f,range:f32)->vec3f{
  let h=max(.2,g.geo.y+g.eye.y);
  let depression=sqrt(2.*h/6371000.);
  let nadir=sat(-dir.y);
  let upper=smoothstep(3700.,33400.,h);
  let band=exp(-abs(dir.y+depression)*mix(8.,18.,upper));
  let twilight=select(marineSky(dir),airBelow(dir),dir.y+depression<0.);
  let scatter=mix(vec3f(.011,.021,.053),vec3f(.073,.104,.171),exp(-h/11920.));
  let polar=mix(scatter*.186,twilight*(.407+.128*band),band);
  let tint=vec3f(.213,.059,.023)*exp(-sqr((dir.y+depression)*28.))*exp((dot(dir,g.sun.xyz)-1.)*5.2);
  let air=mix(twilight,polar+tint,upper);
  return air;
}
