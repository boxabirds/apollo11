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
// Opacity in front of a surface at distance d, from the near and far
// side of the cloud on that ray. Sky and anything past the cloud take all of it.
fn share(span:vec2f,d:f32)->f32{
  return smoothstep(0.,1.,(d-span.x)/max(.5,span.y-span.x));
}
@fragment fn cloudOutput(@builtin(position) pos:vec4f)->@location(0) vec4f{
  let uv=pos.xy/g.screen.xy;
  let n=vec2f(textureDimensions(coarseLight));
  // Most of the view holds no cloud: one filtered look settles that.
  let soft=textureSampleLevel(coarseLight,linearS,uv,0.);
  let shade=textureSampleLevel(coarseSpan,linearS,uv,0.).z;
  if(soft.a<.002&&shade<.004){discard;}
  let d=sceneDistance(vec2i(pos.xy),ray(uv));
  // The cloud's shadow, from the coarse rays that ended where this pixel is.
  let st=uv*n-.5;
  let ij=vec2i(floor(st));
  let f=st-floor(st);
  let top=vec2i(n)-1;
  var dark=0.;
  var agree=0.;
  for(var k=0;k<4;k++){
    let o=vec2i(k&1,k>>1);
    let end=textureLoad(coarseSpan,clamp(ij+o,vec2i(0),top),0).zw;
    let w=select(1.-f.x,f.x,o.x==1)*select(1.-f.y,f.y,o.y==1)*(1.-smoothstep(.02,.06,abs(d-end.y)/d)+.0001);
    dark+=w*end.x;
    agree+=w;
  }
  dark=dark/agree*smoothstep(.0001,.02,agree);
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
