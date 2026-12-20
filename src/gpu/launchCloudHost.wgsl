// The game's side of the launch cloud, after the cloud lab's shader
// (src/gpu/cloudLook/, which this follows in the same module). The lab
// stops each cloud ray at its own stand-in scene; the game stops it at its
// own scene (the depth buffer) and at the flame, as the lab does. Then the
// lab's cloud image, in kcd/m², becomes the game's two coarse images: light
// in the game's unit with opacity, and where along the ray that opacity
// lies, for the output pass (launchCloud.wgsl) and for the sprites drawn
// after it.
struct Host {
  scale:vec4f,   // game units per kcd/m², the game's depth constant (g.effects.w), share of daylight that is the direct beam, 0
}
@group(1) @binding(0) var<uniform> host:Host;
@group(1) @binding(1) var opaqueDepth:texture_depth_multisampled_2d;
@group(1) @binding(2) var veilLight:texture_storage_2d<rgba16float,write>;
@group(1) @binding(3) var veilSpan:texture_storage_2d<rgba16float,write>;
// Distance to the scene under each cloud pixel: the full-size pixel at its
// centre, as the lab takes its scene image's, or to the flame if nearer.
@compute @workgroup_size(8,8) fn sceneDistance(@builtin(global_invocation_id) id:vec3u){
  let rw=vec2u(u.cur.zw);
  if(any(id.xy>=rw)){return;}
  let px=(vec2f(id.xy)+.5)*u.size.x/u.cur.z;
  let pixel=min(vec2i(px),vec2i(u.size.xy)-1);
  let d=cameraRay(vec2f(pixel)+.5,u.size.xy);
  let z=textureLoad(opaqueDepth,pixel,0);
  var dist=host.scale.y/(max(z,.0000001)*max(.001,dot(d,u.fwd.xyz)));
  let fl=flameHit(u.eye.xyz,d);
  dist=min(dist,fl.x);
  geo[id.y*rw.x+id.x]=vec4f(0.,0.,0.,dist);
}
@compute @workgroup_size(8,8) fn veil(@builtin(global_invocation_id) id:vec3u){
  let rw=vec2u(u.cur.zw);
  if(any(id.xy>=rw)){return;}
  let i=id.y*rw.x+id.x;
  let c=fastIn[i];
  let a=1.-c.a;
  let d=cameraRay((vec2f(id.xy)+.5)*u.size.x/u.cur.z,u.size.xy);
  let h=boxHit(u.eye.xyz,d,u.lo.xyz,u.lo.xyz+u.box.xyz);
  let end=geoIn[i].w;
  // The cloud lies between where the ray enters its box and where it stops.
  let far=min(end,h.y);
  var shadow=0.;
  if(end<h.y&&c.a>.02){
    let q=toBox(u.eye.xyz+d*end);
    if(inBox(q)){shadow=(1.-exp(-textureSampleLevel(light0,lin,q,0.).x))*host.scale.z;}
  }
  textureStore(veilLight,id.xy,vec4f(c.rgb*host.scale.x,a));
  textureStore(veilSpan,id.xy,vec4f(vec2f(h.x,max(h.x,far))*a,shadow,end));
}
