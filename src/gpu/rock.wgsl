// The surface of a loose rock, in three dimensions so that nothing smears down
// a steep face. Flat broken scars between creases, smaller chips, the grain,
// and soil lying on whatever faces up (AS11-40-5921). Sizes are estimates.
// Returns a tilt in world axes and a brightness, as lunarSoil does.
const rockScar=7.3;                    // per m
const rockChip=31.;
const rockGrain=460.;
const rockDust=vec2f(.62,.93);         // upward part of the normal where soil starts to lie, and lies thick
fn rockFace(pos:vec3f,n:vec3f,px:f32)->vec4f{
  let near=1.-smoothstep(.006,.03,px);
  let close=1.-smoothstep(.0004,.0022,px);
  let scar=crinkle(pos*rockScar);
  var tilt=scar.xyz*1.5;
  var light=1.+.5*(noise(pos*rockScar*.6+7.)-.5);
  if(near>0.){
    let chip=crinkle(pos*rockChip+scar.w*2.);
    tilt+=chip.xyz*.85*near;
    light+=near*(.22*(noise(pos*rockChip*2.1)-.5)-.3*smoothstep(.09,.0,chip.w)*.35);
  }
  if(close>0.){
    let g1=vec3f(noise(pos*rockGrain),noise(pos*rockGrain+19.),noise(pos*rockGrain+41.))-.5;
    tilt+=g1*.7*close;light+=g1.x*.35*close;
  }
  tilt-=n*dot(tilt,n);
  let dust=smoothstep(rockDust.x,rockDust.y,n.y+.35*(noise(pos*23.)-.5));
  return vec4f(tilt*(1.-.7*dust),mix(light,1.,dust));
}
