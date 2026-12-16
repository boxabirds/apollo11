// SI dimensions and height-dependent winds are supplied from
// flight/localWeather.ts to keep the scatter and lighting passes in sync.
const epoch=array<f32,4>(29.,55.,75.,-78.);
const origin=array<vec2f,4>(
  vec2f(.067572,.788884),vec2f(.550993,.654342),vec2f(.243273,.710145),vec2f(.817407,.272693));
fn flow(k:u32,z:f32)->vec2f{
  let h=4.*clamp(z,0.,1.);
  let lo=min(3u,u32(h));
  let i=k*5u+lo;
  return mix(windLevels[i],windLevels[i+1u],h-f32(lo));
}
fn windCoordinate(k:u32,ne:vec2f,z:f32,time:f32)->vec2f{
  return origin[k]+(ne-flow(k,z)*(time-epoch[k]))/domain[k];
}
fn inAtlas(k:u32,p:vec3f)->vec3f{
  return vec3f(p.xy,(f32(k)+clamp(p.z,.016,.984))*.25);
}

