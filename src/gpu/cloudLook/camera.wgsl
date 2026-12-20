fn cameraRay(px:vec2f,w:vec2f)->vec3f{
  let ndc=vec2f(px.x/w.x*2.-1.,1.-px.y/w.y*2.);
  return normalize(u.fwd.xyz+u.right.xyz*ndc.x*u.eye.w*u.right.w+u.up.xyz*ndc.y*u.eye.w);
}

// ---------------------------------------------------------------- full-size scene
// Drawn at u.cur.xy, which may be smaller than the canvas while the view moves,
// in bands of rows (u.band) so that no submit is long.
fn inBand(row:u32)->bool{return f32(row)>=u.band.x&&f32(row)<u.band.x+u.band.y;}
