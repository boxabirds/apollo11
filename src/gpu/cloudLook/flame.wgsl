// The flame column: an emitting capsule from the engine exits down.
fn flameHit(o:vec3f,d:vec3f)->vec2f{
  if(u.flame.w<=0.||u.flameCore.a<=0.){return vec2f(1e9,0.);}
  let a=u.flame.xyz;let b=vec3f(a.x,u.flame2.x,a.z);
  let ba=b-a;let oa=o-a;let r=u.flame.w;
  let baba=dot(ba,ba);let bard=dot(ba,d);let baoa=dot(ba,oa);let rdoa=dot(d,oa);let oaoa=dot(oa,oa);
  let A=baba-bard*bard;let B=baba*rdoa-baoa*bard;let C=baba*oaoa-baoa*baoa-r*r*baba;
  let h=B*B-A*C;
  if(h<0.){return vec2f(1e9,0.);}
  let t=(-B-sqrt(h))/A;
  let y=baoa+t*bard;
  if(y>0.&&y<baba&&t>0.){return vec2f(t,y/baba);}
  let oc=select(o-b,oa,y<=0.);
  let bb=dot(d,oc);let cc=dot(oc,oc)-r*r;let hh=bb*bb-cc;
  if(hh>0.){let tt=-bb-sqrt(hh);if(tt>0.){return vec2f(tt,select(1.,0.,y<=0.));}}
  return vec2f(1e9,0.);
}
