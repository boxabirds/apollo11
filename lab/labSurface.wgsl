fn inBoxP(p:vec3f)->bool{return inBox(toBox(p));}
// Light on an opaque surface: Sun, sky, fires, each through the cloud.
fn shadeSurface(p:vec3f,n:vec3f,alb:vec3f)->vec3f{
  var tauSun=0.;var tauUp=0.;
  var fire=array<f32,8>(0.,0.,0.,0.,0.,0.,0.,0.);
  let lifted=p+n*.5;
  if(inBoxP(lifted)){let t=taus(lifted);tauSun=t.sun;tauUp=t.up;fire=t.fire;}
  else{tauSun=depthOut(lifted,u.sun.xyz,16);}
  var shadow=1.;
  if(dot(n,u.sun.xyz)>0.){if(trace(lifted,u.sun.xyz,400.).y>0.){shadow=0.;}}
  var e=u.terms.x*sunIrradiance()*max(0.,dot(n,u.sun.xyz))*exp(-tauSun)*shadow;
  e+=u.terms.y*u.ground.w*(.5+.5*n.y)*exp(-tauUp)*u.skyMean.rgb/dot(u.skyMean.rgb,vec3f(.2126,.7152,.0722));
  for(var k=0u;k<lightCount();k++){
    let l=lightPos(k);let to=l.xyz-p;let d2=dot(to,to);
    e+=u.terms.z*lightI(k)*max(0.,dot(n,to*inverseSqrt(d2)))/(d2+l.w*l.w)*exp(-fire[k]);
  }
  return alb/PI*e;
}
