// Height of a marine cloud's top as a share of the bank, from the amount of
// cloud in the recovery map. Small clouds are shallow, and edges slope down.
fn bankTop(x:f32)->f32{return select(0.,.1+.9*smoothstep(-.04,.72,x),x>0.);}
