@compute @workgroup_size(8,8) fn scenePass(@builtin(global_invocation_id) gid:vec3u){
  let w=vec2u(u.cur.xy);
  let id=vec3u(gid.x,gid.y+u32(u.band.x),0u);
  if(any(id.xy>=w)||!inBand(id.y)){return;}
  let d=cameraRay((vec2f(id.xy)+.5)*u.size.xy/u.cur.xy,u.size.xy);
  let o=u.eye.xyz;
  let hit=trace(o,d,3e4);
  let fl=flameHit(o,d);
  var c=vec3f(0.);var dist=hit.x;
  if(fl.x<hit.x){c=flameRadiance(fl.y);dist=fl.x;}
  else if(hit.y>0.){
    let p=o+d*hit.x;
    c=shadeSurface(p,normalAt(p),albedoOf(hit.y,p));
  }else{c=sky(d);}
  geo[id.y*w.x+id.x]=vec4f(c,dist);
}

