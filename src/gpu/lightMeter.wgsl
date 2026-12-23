// Counts how bright the drawn scene is, before any exposure (lightMeter.ts).
@group(0) @binding(0) var scene:texture_2d<f32>;
@group(0) @binding(1) var<storage,read_write> tally:array<atomic<u32>,BINS>;
@compute @workgroup_size(8,8) fn count(@builtin(global_invocation_id) id:vec3u){
  let st=(vec2f(id.xy)+.5)/vec2f(COLUMNS,ROWS);
  let c=textureLoad(scene,vec2i(st*vec2f(textureDimensions(scene))),0).rgb;
  // The darkest channel: a colour is only burnt to white when all three are. The lens falls off
  // towards the corners as in post.wgsl.
  let off=st-.5;
  let light=min(c.r,min(c.g,c.b))*mix(1.052,.708,smoothstep(.006,.52,dot(off,off)));
  let bin=clamp((log2(max(light,1.e-6))-DARKEST)*PER_STOP,0.,BINS-1.);
  atomicAdd(&tally[u32(bin)],1u);
}
