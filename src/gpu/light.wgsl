// Fill light on the Moon. There is no sky: a face turned up sees black space, raised
// ground at the horizon and nearby sunlit hardware, all lit by the Sun and all grey.
// The downward end is the soil's return as set for the photographs in surface.wgsl.
const lunarGroundFill=vec3f(.063,.051,.045);
// Estimate: a tenth of the light of open sunlit ground, in the colour of that ground
// (sunlight of lunarDirect times soilAlbedo, normalised to green).
const lunarUpFill=vec3f(.0131,.0125,.0113);
// Full Earth seen from the Moon against the Sun's irradiance: geometric albedo .434
// (remembered value, source not opened) times (6371 km / 384400 km)^2. The tint is an
// estimate for sea and cloud.
const earthshineShare=1.19e-4;
const earthshineTint=vec3f(1.05,1.45,1.95);
fn lunarFill(n:vec3f)->vec3f{
  let phase=.5-.5*dot(g.earth.xyz,g.sun.xyz);
  return mix(lunarGroundFill,lunarUpFill,n.y*.5+.5)+
    earthshineTint*(earthshineShare*phase*g.sun.w*sat(dot(n,g.earth.xyz)));
}
