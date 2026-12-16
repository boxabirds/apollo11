// Negative values identify layers with no object instance. For hits on
// Earth, keep the Earth-fixed surface normal so the reader can show the
// coordinates of the point directly under a cloud, even along the limb.
fn identifyGlobe(v:vec3f)->vec4f{
  let b=g.earth;
  let ds=dot(v,b.xyz);
  let q=cross(v,b.xyz);
  let h2=1.-dot(q,q)/max(1e-14,b.w*b.w);
  let earth=ds>0.&&b.w>.0001&&h2>=-.033;
  let nearer=earth&&b.w>3.667*g.moon.w;
  let w=cross(g.moon.xyz,v);
  if(!nearer&&g.geo.x!=2.&&g.geo.x!=3.&&dot(v,g.moon.xyz)>0.&&g.moon.w>.0001&&dot(w,w)<sqr(g.moon.w)){
    return vec4f(v,-4.);
  }
  if(!earth){return vec4f(v,-6.);}
  if(h2<.023){return vec4f(v,-3.);}
  let d=sqrt(h2);
  let range=abs(ds/b.w-d);
  let n=normalize(terrestrial((v*ds-b.xyz)/b.w-v*d));
  let s=terrestrial(g.sun.xyz);
  let dir=terrestrial(v);
  let t0=shellOffset(d,lowCloudRadius);
  let t1=shellOffset(d,highCloudRadius);
  let low=cloudLayer((n-dir*t0)/(1.+lowCloudRadius),s,dir,range-t0,(d+t0)/(1.+lowCloudRadius),false);
  let high=cloudLayer((n-dir*t1)/(1.+highCloudRadius),s,dir,range-t1,(d+t1)/(1.+highCloudRadius),true);
  if(abs(dot(n,s))<.037){return vec4f(n,-8.);}
  return vec4f(n,select(-1.,-2.,1.-(1.-low.x)*(1.-high.x)>.42));
}
@fragment fn identifySky(@builtin(position) p:vec4f)->@location(0) vec4f{
  let uv=g.lightVP[3].xy+p.xy*g.lightVP[3].zw;
  let v=ray(uv);
  if(earthLight()>.45&&weatherScreen(uv,0).a>.31){return vec4f(v,-2.);}
  if(dot(v,g.sun.xyz)>.99978&&g.sun.w>.001&&lunarAperture(v,g.forward.w/g.screen.y)>.5){return vec4f(v,-5.);}
  if(earthLight()<.5){return identifyGlobe(v);}
  if(g.geo.x==4.){
    let h=g.eye.y+g.geo.y;
    let horizon=-sqrt(max(0.,2.*h/6371000.));
    if(v.y<horizon){return vec4f(v,-7.);}
    return vec4f(v,-3.);
  }
  let h=max(.04,g.eye.y+g.geo.y+31.95);
  if(v.y< -sqrt(2.*h/6371000.)){
    if(g.geo.x==5.||h<900.){return vec4f(v,-12.);}
    return vec4f(v,-1.);
  }
  return vec4f(v,-3.);
}
