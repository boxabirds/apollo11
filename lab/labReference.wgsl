// ---------------------------------------------------------------- reference path tracer
struct Rng{s:u32}
fn rand(r:ptr<function,Rng>)->f32{
  (*r).s=(*r).s*747796405u+2891336453u;
  var w=(((*r).s>>(((*r).s>>28u)+4u))^(*r).s)*277803737u;
  w=(w>>22u)^w;
  return f32(w)/4294967296.;
}
fn sampleHG(d:vec3f,g:f32,r:ptr<function,Rng>)->vec3f{
  let a=rand(r);let b=rand(r);
  var c=1.-2.*a;
  if(abs(g)>.001){let s=(1.-g*g)/(1.-g+2.*g*a);c=(1.+g*g-s*s)/(2.*g);}
  // c is the cosine to the direction of travel.
  let sn=sqrt(max(0.,1.-c*c));let phi=2.*PI*b;
  let w=d;
  let t=normalize(select(vec3f(1.,0.,0.),vec3f(0.,1.,0.),abs(w.x)>.9));
  let x=normalize(cross(t,w));let y=cross(w,x);
  return normalize(x*cos(phi)*sn+y*sin(phi)*sn+w*c);
}
// Transmittance by ratio tracking against the majorant.
fn ratio(o:vec3f,d:vec3f,len:f32,r:ptr<function,Rng>)->f32{
  let h=boxHit(o,d,u.lo.xyz,u.lo.xyz+u.box.xyz);
  let end=min(h.y,len);
  var t=h.x;
  var tr=1.;
  let major=u.skyZ.w;
  if(t>=end||major<=0.){return 1.;}
  for(var i=0;i<4096;i++){
    t-=log(1.-rand(r))/major;
    if(t>=end){break;}
    tr*=1.-sigmaT(o+d*t)/major;
    if(tr<.05){if(rand(r)<.5){return 0.;}tr*=2.;}
  }
  return tr;
}
// Light from the Sun and one fire, chosen at random, at a point in the
// medium (phase) or on a surface (cosine).
fn direct(p:vec3f,d:vec3f,n:vec3f,surface:bool,r:ptr<function,Rng>)->vec3f{
  var l=vec3f(0.);
  let cs=dot(n,u.sun.xyz);
  var w=phase(dot(d,u.sun.xyz),1.);
  if(surface){w=max(0.,cs)/PI;}
  if(w>0.&&u.terms.x>0.){
    if(trace(p,u.sun.xyz,600.).y==0.){l+=sunIrradiance()*w*ratio(p,u.sun.xyz,1e9,r);}
  }
  let count=lightCount();
  if(count>0u&&u.terms.z>0.){
    let k=min(count-1u,u32(rand(r)*f32(count)));
    let lp=lightPos(k);let to=lp.xyz-p;let d2=dot(to,to);let dist=sqrt(d2);let dir=to/dist;
    var wl=phase(dot(d,dir),1.);
    if(surface){wl=max(0.,dot(n,dir))/PI;}
    if(wl>0.){l+=f32(count)*lightI(k)/(d2+lp.w*lp.w)*wl*ratio(p,dir,dist,r);}
  }
  return l;
}
fn cosineDir(n:vec3f,r:ptr<function,Rng>)->vec3f{
  let a=rand(r);let b=rand(r);
  let t=normalize(select(vec3f(1.,0.,0.),vec3f(0.,1.,0.),abs(n.x)>.9));
  let x=normalize(cross(t,n));let y=cross(n,x);
  let s=sqrt(a);let phi=2.*PI*b;
  return normalize(x*cos(phi)*s+y*sin(phi)*s+n*sqrt(1.-a));
}
@compute @workgroup_size(8,8) fn refPass(@builtin(global_invocation_id) id:vec3u){
  let rw=vec2u(u.cur.zw);
  if(any(id.xy>=rw)){return;}
  if(u.fwd.w>=0.&&u.fwd.w<=1.&&f32(id.x)<u.fwd.w*u.cur.z-1.){return;}
  var rng=Rng(u32(hash(vec3u(id.xy,u32(u.march2.z)))*4294967295.));
  let scale=u.size.x/u.cur.z;
  var d=cameraRay((vec2f(id.xy)+vec2f(rand(&rng),rand(&rng)))*scale,u.size.xy);
  var o=u.eye.xyz;
  var beta=vec3f(1.);var l=vec3f(0.);
  let major=u.skyZ.w;
  let maxB=i32(u.march2.y);
  var bounce=0;
  for(var step=0;step<100000;step++){
    let hit=trace(o,d,1e9);
    let fl=select(vec2f(1e9,0.),flameHit(o,d),bounce==0);
    let surf=min(hit.x,fl.x);
    // Delta tracking through the cloud up to the surface.
    let h=boxHit(o,d,u.lo.xyz,u.lo.xyz+u.box.xyz);
    var t=h.x;
    let end=min(h.y,surf);
    var scattered=false;
    if(t<end&&major>0.){
      for(var i=0;i<100000;i++){
        t-=log(1.-rand(&rng))/major;
        if(t>=end){break;}
        let p=o+d*t;
        let m=medium(p);
        let st=m.x+m.y;
        if(rand(&rng)*major<st){
          let ss=u.media.x*m.x;let so=u.media.y*m.y;
          let absorb=st-ss-so;
          l+=beta*u.terms.w*u.heat.z*absorb/st*blackbody(m.z*1000.);
          let alb=(ss+so)/st;
          beta*=alb;
          l+=beta*direct(p,d,vec3f(0.),false,&rng);
          // Sky and ground arrive by bounces; the Sun and fires by direct().
          o=p;
          let lobe=select(u.phase.y,u.phase.x,rand(&rng)<u.phase.z);
          d=sampleHG(d,lobe,&rng);
          scattered=true;
          break;
        }
      }
    }
    if(!scattered){
      if(fl.x<=hit.x&&fl.x<1e8){l+=beta*flameRadiance(fl.y);break;}
      if(hit.y==0.){
        // The Sun's disc is counted by direct(): skylight only.
        l+=beta*u.terms.y*sky(d);
        break;
      }
      let p=o+d*hit.x;
      let n=normalAt(p);
      let alb=albedoOf(hit.y,p);
      beta*=alb;
      let q=p+n*.05;
      l+=beta*direct(q,d,n,true,&rng);
      o=q;
      d=cosineDir(n,&rng);
    }
    bounce++;
    if(bounce>=maxB){break;}
    if(bounce>3){
      let keep=clamp(max(beta.r,max(beta.g,beta.b)),.05,1.);
      if(rand(&rng)>keep){break;}
      beta/=keep;
    }
  }
  let i=id.y*rw.x+id.x;
  let n=u.march2.z;
  refImg[i]=select(vec4f(l,1.),(refImg[i]*n+vec4f(l,1.))/(n+1.),n>0.);
}

// ---------------------------------------------------------------- composite
fn fetch4(i:vec2i,w:vec2i,isRef:bool)->vec4f{
  let c=clamp(i,vec2i(0),w-1);
  let k=u32(c.y*w.x+c.x);
  return select(fastIn[k],refIn[k],isRef);
}
fn upsample(px:vec2f,isRef:bool)->vec4f{
  let rw=vec2i(u.disp.zw);
  let st=px*u.disp.zw/u.size.xy-.5;
  let i=vec2i(floor(st));let f=fract(st);
  return mix(mix(fetch4(i,rw,isRef),fetch4(i+vec2i(1,0),rw,isRef),f.x),
    mix(fetch4(i+vec2i(0,1),rw,isRef),fetch4(i+vec2i(1,1),rw,isRef),f.x),f.y);
}
@compute @workgroup_size(8,8) fn composite(@builtin(global_invocation_id) id:vec3u){
  let w=vec2u(u.size.xy);
  if(any(id.xy>=w)){return;}
  let px=vec2f(id.xy)+.5;
  // The scene image may be smaller than the canvas: nearest pixel, so depth stays exact.
  let gw=vec2u(u.disp.xy);
  let gp=min(vec2u(px*u.disp.xy/u.size.xy),gw-1u);
  let g=geoIn[gp.y*gw.x+gp.x];
  var c=vec3f(0.);
  let split=u.fwd.w;
  let useRef=split>1.5||(split>=0.&&px.x>=split*u.size.x);
  if(useRef){c=upsample(px,true).rgb;}
  else{
    var v=upsample(px,false);
    // Unsharp mask after the upscale, c + k(c - mean of four neighbours one
    // render pixel away), as Supercell sharpens its clouds (common.js:164-168, k .34).
    if(u.tricks2.x>0.){
      let e=u.size.x/u.disp.z;
      let around=upsample(px+vec2f(e,0.),false)+upsample(px-vec2f(e,0.),false)+upsample(px+vec2f(0.,e),false)+upsample(px-vec2f(0.,e),false);
      v=v+u.tricks2.x*(v-.25*around);
      v=vec4f(max(v.rgb,vec3f(0.)),clamp(v.a,0.,1.));
    }
    c=g.rgb*v.a+v.rgb;
  }
  textureStore(hdrOut,id.xy,vec4f(min(c*u.post.x,vec3f(60000.)),1.));
}
