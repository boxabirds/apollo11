// Each particle represents a finite 3-D neighbourhood with conserved
// projected grain area. Rasterize the back of its bounding box, then
// integrate the density along the camera ray up to solid geometry.
@group(2) @binding(0) var bedDepth:texture_depth_multisampled_2d;
struct Spray {
  @builtin(position) clip:vec4f,
  @location(0) @interpolate(flat) location:vec4f,
  @location(1) @interpolate(flat) optics:vec4f,
}
const cube=array<u32,36>(
  0,2,1, 2,3,1, 4,5,6, 6,5,7, 0,4,6, 0,6,2,
  1,3,7, 1,7,5, 0,1,5, 0,5,4, 2,6,7, 2,7,3
);
@vertex fn parcel(@builtin(vertex_index) index:u32,@location(0) center:vec4f,@location(1) optics:vec4f)->Spray{
  let corner=cube[index];
  let sides=vec3f(vec3u(corner,corner>>1u,corner>>2u)&vec3u(1u))*2.-1.;
  let distance=dot(center.xyz-g.eye.xyz,g.forward.xyz);
  // A one-pixel lower bound filters subpixel grains. The normalisation
  // below divides by the filtered area, so particles do not gain mass.
  let radius=max(center.w,distance*g.forward.w*2.6/g.screen.y);
  let outline=g.vp*vec4f(center.xyz+radius*sides,1.);
  return Spray(outline,vec4f(center.xyz,radius),optics);
}
@fragment fn scatter(in:Spray)->@location(0) vec4f{
  let view=ray(in.clip.xy/g.screen.xy);
  let r=in.location.w;
  let a=in.location.xyz-g.eye.xyz;
  let focus=dot(view,a);
  let lateral=a-view*focus;
  let chord=1.-dot(lateral,lateral)/(r*r);
  if(chord<=0.){discard;}
  let depth=textureLoad(bedDepth,vec2i(in.clip.xy),0);
  let far=g.effects.w/(max(.0000001,depth)*max(.001,dot(view,g.forward.xyz)));
  let span=sqrt(chord);
  let lo=max(-span,(g.effects.w-focus)/r);
  let hi=min(span,(far-focus)/r);
  if(hi<=lo){discard;}
  // Unit-volume kernel 15/(8 pi R^3) * (1 - |p|^2/R^2).
  // Antiderivative on this chord is u*(chord-u^2/3).
  let column=.596831*(hi-lo)*(chord-(hi*hi+hi*lo+lo*lo)/3.)/(r*r);
  let opacity=1.-exp(-in.optics.x*column);
  let world=g.eye.xyz+view*(focus+.5*(hi+lo)*r);
  let light=(g.lightVP*vec4f(world,1.)).xyz;
  var incident=1.;
  if(siteLight()){incident=siteTap(light);}
  else if(all(abs(light.xy)<vec2f(.999))&&light.z>=0.&&light.z<1.){
    let scoord=light.xy*vec2f(.5,-.5)+.5;
    incident=textureSampleCompareLevel(sunMap,depthS,scoord,light.z-.00004);
  }
  // Low-albedo lunar grains. A single backscattering lobe and weak
  // surface bounce, without atmospheric fill in shadow.
  incident*=grainTransmission(world);
  let mu=dot(view,g.sun.xyz);
  let asym=mix(-.23,-.34,in.optics.y);
  let phase=(1.-asym*asym)*inverseSqrt(pow(1.+asym*asym-2.*asym*mu,3.));
  let color=vec3f(.151,.146,.14)*(.082+phase*incident*g.sun.w);
  return vec4f(color*opacity,opacity);
}
