fn flameRadiance(along:f32)->vec3f{
  let len=u.flame.y-u.flame2.x;
  return select(u.flameCore.rgb,u.flameSheath.rgb,along*len<u.flame2.y);
}
// CIE standard general sky type 13 (lab/light.ts), with its colour.
fn sky(d:vec3f)->vec3f{
  let cz=max(d.y,0.);
  let gradation=1.-exp(-.32/max(cz,.01));
  let chi=acos(clamp(dot(d,u.sun.xyz),-1.,1.));
  let zs=acos(u.skyZ.y);
  let ind=1.+16.*(exp(-3.*chi)-exp(-3.*PI*.5))+.3*cos(chi)*cos(chi);
  let indZ=1.+16.*(exp(-3.*zs)-exp(-3.*PI*.5))+.3*cos(zs)*cos(zs);
  let l=u.skyZ.x*ind*gradation/(indZ*(1.-exp(-.32)));
  let blue=u.sunE.w;
  let zenith=vec3f(mix(1.,.55,blue),mix(1.,.72,blue),1.);
  let col=mix(vec3f(.93,.95,1.),zenith,sqrt(cz));
  return l*col/dot(col,vec3f(.2126,.7152,.0722));
}
