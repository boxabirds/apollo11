struct Billboard{
  @builtin(position) pos:vec4f,
  @location(0) coords:vec2f,
  @location(1) @interpolate(flat) color:vec4f,
  @location(2) @interpolate(flat) prop:vec4f,
}
@vertex fn sprite(@builtin(instance_index) id:u32,@builtin(vertex_index) i:u32)->Billboard{
  let e=sprites[id];
  let uv=array<vec2f,6>(vec2f(-1.,-1.),vec2f(1.,-1.),vec2f(-1.,1.),vec2f(-1.,1.),vec2f(1.,-1.),vec2f(1.,1.))[i];
  if(e.u.w==kindThread){return thread(e,uv);}
  let pos=e.p.xyz+uv.x*e.u.xyz+uv.y*e.v.xyz;
  return Billboard(g.vp*vec4f(pos,1.),uv,vec4f(e.rgb.xyz,e.p.w),vec4f(e.u.w,e.v.w,e.rgb.w,e.params.x));
}
// A suspension line, from p-u to p+u with radius |v|. It is drawn at least a
// pixel or so wide and as faint as the share of that width it really covers.
const kindThread=10.;
fn thread(e:Particle,uv:vec2f)->Billboard{
  let end=e.p.xyz+uv.x*e.u.xyz;
  let view=g.eye.xyz-end;
  let radius=length(e.v.xyz);
  let half=max(radius,2.6*g.forward.w*length(view)/g.screen.y);
  let pos=end+normalize(cross(e.u.xyz,view)+vec3f(0.,.0000001,0.))*half*uv.y;
  return Billboard(g.vp*vec4f(pos,1.),vec2f(radius/half,uv.y),vec4f(e.rgb.xyz,e.p.w),vec4f(kindThread,0.,0.,0.));
}
// Five blades of a turning rotor, smeared over one exposure. The sprite lies in
// the plane of the rotor. Each blade covers a radius for its chord's share of the sweep.
const blades=5.;
fn rotorDisk(p:vec2f,color:vec3f,alpha:f32,smear:f32,turn:f32,chord:f32)->vec4f{
  let r=length(p);
  let pitch=TAU/blades;
  let x=(fract((atan2(p.y,p.x)-turn)/pitch+.5)-.5)*pitch;
  let blade=.5*chord/max(r,.02);
  let sweep=.5*min(smear,pitch);
  let edge=sat((blade+sweep-abs(x))/(2.*min(blade,sweep)))*min(1.,blade/sweep);
  // The eye keeps some of the mean shade of the whole disk.
  let mean=blades*2.*blade/TAU;
  let cover=alpha*sat(.72*edge+.4*mean)*smoothstep(.05,.09,r)*(1.-smoothstep(.985,1.,r));
  return vec4f(color*cover,cover);
}
fn particle(in:Billboard)->vec4f{
  let p=in.coords;
  let k=i32(in.prop.x);
  let seed=in.prop.y;
  let a=in.prop.z;
  let b=in.prop.w;
  let color=in.color.rgb;
  let alpha=in.color.a;
  let rad=dot(p,p);
  if(in.prop.x==kindThread){
    // The centre of a pixel can lie beyond the edge that touches it.
    let cover=min(1.,1.5*p.x*max(0.,1.-p.y*p.y))*alpha;
    return vec4f(color*cover,cover);
  }
  if(rad>1.){discard;}
  if(k==9){return rotorDisk(p,color,alpha,seed,a,b);}
  if(k==1||k==5||k==6){
    // Advected optical depth. Offsets on each octave avoid the repeating
    // puff silhouette when the cryogenic vents intersect.
    let q=p*2.39+seed*41.72;
    let clock=g.eye.w*.29+seed;
    let low=grain(q+clock).g;
    let mid=grain(q*2.73-clock).r;
    var f=low*.52+mid*.28+grain(q*6.43+clock).b*.14;
    if(g.screen.z>.57){f+=grain(q*16.8-clock*.6).b*.06;}
    let edge=sat((1.-rad)*.93+f*1.39-.895);
    let depth=alpha*edge*edge;
    let weight=1.-exp(-2.41*depth);
    let shade=.44+f*.777+p.y*.36;
    var col=color*shade;
    if(k==5){col+=vec3f(2.6,.88,.232)*a*max(0.,1.-rad+mid-.45);}
    return vec4f(col*weight,weight);
  }
  let edge=max(0.,1.-rad);
  if(k==8){
    let cover=select(edge*edge*edge,smoothstep(0.,.77,edge),seed>.16)*alpha;
    return vec4f(color*cover,cover);
  }
  if(k==7){
    let falloff=edge*edge/(1.+81.*rad);
    return vec4f(color*alpha*falloff,0.);
  }
  return vec4f(color*alpha*pow(edge,3.),0.);
}
fn weathered(in:Billboard)->vec4f{
  let rgba=particle(in);
  if(earthLight()<=.0001){return rgba;}
  let cover=cloudAt(in.pos.xy/g.screen.xy,1./max(.000001,in.pos.w));
  return vec4f(rgba.rgb*(1.-cover.w)+cover.rgb*rgba.a,rgba.a);
}
// The same sprites after the volume passes, which have no depth buffer
// bound. Compare against the stored scene depth by hand (reverse Z).
@group(2) @binding(0) var opaqueDepth:texture_depth_multisampled_2d;
// The launch cloud is already in the picture, so a sprite inside or beyond
// it must lose what the smoke before it takes: the opacity of this ray and
// the near and far side of it, from the coarse pass (launchCloud.wgsl).
@group(3) @binding(4) var cloudLight:texture_2d<f32>;
@group(3) @binding(5) var cloudSpan:texture_2d<f32>;
fn smokeBefore(pos:vec4f)->f32{
  let uv=pos.xy/g.screen.xy;
  let a=textureSampleLevel(cloudLight,linearS,uv,0.).a;
  if(a<.002){return 0.;}
  let span=textureSampleLevel(cloudSpan,linearS,uv,0.).xy/a;
  let d=g.effects.w/(max(pos.z,.0000001)*max(.001,dot(ray(uv),g.forward.xyz)));
  return a*smoothstep(0.,1.,(d-span.x)/max(.5,span.y-span.x));
}
@fragment fn fxAfter(in:Billboard)->@location(0) vec4f{
  if(textureLoad(opaqueDepth,vec2i(in.pos.xy),0)>in.pos.z){discard;}
  return weathered(in)*(1.-smokeBefore(in.pos));
}
@fragment fn fx(in:Billboard)->@location(0) vec4f{return weathered(in);}
@fragment fn identifyParticle(in:Billboard)->@location(0) vec4f{
  // The wide lens glow in flameGlow is additive light. Let the
  // player select the object behind it. The separate volume pass
  // identifies the actual exhaust stream.
  if(i32(in.prop.x)==4||in.prop.x==kindThread){discard;}
  let rgba=particle(in);
  if(rgba.a<.125&&dot(rgba.rgb,vec3f(.269,.628,.103))<.217){discard;}
  return vec4f(0.,0.,0.,-200.-in.prop.x);
}
