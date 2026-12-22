// Launch cloud, composed into the game's picture. The cloud is the cloud
// lab's (src/gpu/cloudLook/), drawn at reduced size by launchCloudHost.wgsl
// into light and opacity, with the near and far side of the cloud on each
// ray. This pass cuts that at the depth of every full-size pixel, so a strut
// nearer than the cloud stays clear, and darkens what the cloud shades.
// Prefixed with common.wgsl.
@group(2) @binding(0) var opaqueDepth:texture_depth_multisampled_2d;
fn sceneDistance(pixel:vec2i,view:vec3f)->f32{
  let z=textureLoad(opaqueDepth,pixel,0);
  return g.effects.w/(max(z,.0000001)*max(.001,dot(view,g.forward.xyz)));
}
@group(3) @binding(4) var coarseLight:texture_2d<f32>;
@group(3) @binding(5) var coarseSpan:texture_2d<f32>;
// What the shadow needs, in the site's axes (launchCloud.ts host).
struct Shade {
  scale:vec4f,                       // z: share of daylight that is the direct beam
  eye:vec4f,                         // the eye, m
  north:vec4f,up:vec4f,east:vec4f,   // the site's axes in the game's
  lo:vec4f,box:vec4f,                // the cloud's box, m
  sun:vec4f,                         // unit vector to the Sun
}
@group(3) @binding(6) var<uniform> shade:Shade;
@group(3) @binding(7) var sunDepth:texture_3d<f32>;   // the lab's light0: x is the optical depth to the Sun
const shadeReach=20000.;   // m: past any ground the cloud can shade; the open sky is farther
// Share of daylight the cloud takes from a point: its ray to the Sun is
// followed to where it enters the cloud's box, or starts there if it is inside.
fn cloudShade(d:f32,view:vec3f)->f32{
  if(d>shadeReach){return 0.;}
  let p=shade.eye.xyz+d*vec3f(dot(view,shade.north.xyz),dot(view,shade.up.xyz),dot(view,shade.east.xyz));
  let a=(shade.lo.xyz-p)/shade.sun.xyz;
  let b=(shade.lo.xyz+shade.box.xyz-p)/shade.sun.xyz;
  let near=min(a,b);let far=max(a,b);
  let enter=max(max(near.x,near.y),max(near.z,0.));
  if(enter>=min(far.x,min(far.y,far.z))){return 0.;}
  let inner=.5/vec3f(textureDimensions(sunDepth));
  let q=clamp(((p+enter*shade.sun.xyz-shade.lo.xyz)/shade.box.xyz).xzy,inner,1.-inner);
  return (1.-exp(-textureSampleLevel(sunDepth,linearS,q,0.).x))*shade.scale.z;
}
// Opacity in front of a surface at distance d, from the near and far
// side of the cloud on that ray. Sky and anything past the cloud take all of it.
fn share(span:vec2f,d:f32)->f32{
  return smoothstep(0.,1.,(d-span.x)/max(.5,span.y-span.x));
}
@fragment fn cloudOutput(@builtin(position) pos:vec4f)->@location(0) vec4f{
  let uv=pos.xy/g.screen.xy;
  let n=vec2f(textureDimensions(coarseLight));
  let soft=textureSampleLevel(coarseLight,linearS,uv,0.);
  let view=ray(uv);
  let d=sceneDistance(vec2i(pos.xy),view);
  // At every full-size pixel: from the coarse image it had steps at its edge.
  let dark=cloudShade(d,view);
  // Most of the view holds no cloud and no shadow of it.
  if(soft.a<.002&&dark<.004){discard;}
  // A tent three coarse pixels wide takes out the step dither. Each of
  // its four filtered looks is cut at this pixel's own depth, so a strut
  // in or before the cloud keeps its edge and thin smoke stays smooth across it.
  let e=.5/n;
  var sum=vec4f(0.);
  var mean=0.;
  for(var k=0;k<4;k++){
    let at=uv+e*vec2f(select(-1.,1.,(k&1)==1),select(-1.,1.,k>1));
    let rgba=textureSampleLevel(coarseLight,linearS,at,0.);
    // Spans are stored times opacity, so clear rays do not pull them.
    let span=textureSampleLevel(coarseSpan,linearS,at,0.).xy/max(.0001,rgba.a);
    let part=rgba*share(span,d)*.25;
    sum+=part;
    mean+=part.a*span.x;
  }
  if(sum.a<.002&&dark<.004){discard;}
  let dist=mean/max(.0001,sum.a);
  // Shadow darkens what is behind the cloud, and adds no light.
  sum.a=1.-(1.-sum.a)*(1.-dark);
  if(earthLight()<=.0001){return sum;}
  let cover=cloudAt(uv,min(d,dist));
  return vec4f(sum.rgb*(1.-cover.w)+cover.rgb*sum.a,sum.a);
}
