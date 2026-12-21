// The code is an index on the digit's face. 10 is minus, 11 is plus.
fn segment(p:vec2f,aa:f32)->f32 {
  let d=abs(p);
  let line=max(d.x+.62*d.y-.62,d.y-.097);
  return 1.-smoothstep(-aa,aa,line);
}
fn electrodes(p:vec2f,code:u32,px:f32)->f32{
  let aa=clamp(px/.01,.032,.26);
  if(code==12u){return 1.-smoothstep(.48-aa,.48+aa,length(p*vec2f(1.,1.333)));} // EMS decimal point
  let bits=array<u32,12>(63u,6u,91u,79u,102u,109u,125u,7u,127u,111u,64u,64u)[min(11u,code)];
  let a=segment(vec2f(p.x,p.y-.866),aa);
  let b=segment(vec2f((p.y-.436)*1.6,p.x-.66),aa);
  let c=segment(vec2f((p.y+.436)*1.6,p.x-.66),aa);
  let d=segment(vec2f(p.x,p.y+.866),aa);
  let e=segment(vec2f((p.y+.436)*1.6,p.x+.66),aa);
  let f=segment(vec2f((p.y-.436)*1.6,p.x+.66),aa);
  let g1=segment(p,aa);
  let vertical=segment(p.yx,aa);
  let lights=vec4u(bits)>>vec4u(0u,1u,2u,3u);
  let upper=dot(vec4f(lights&vec4u(1u)),vec4f(a,b,c,d));
  let lower=dot(vec3f((vec3u(bits)>>vec3u(4u,5u,6u))&vec3u(1u)),vec3f(e,f,g1));
  return sat(upper+lower+select(0.,vertical,code==11u));
}
// Columbia's ball (shade above 1) adds yaw about the middle axis, light above the horizon
// and dark below it, as drawn in the handbook.
fn fdai(p:vec3f,pitch:f32,roll:f32,shade:f32,px:f32)->vec3f{
  let face=normalize(vec3f(p.x/.087,p.y/.087,(p.z-.018)/.056));
  let columbia=shade>1.2;
  let turned=vec3f(rotate(face.xy,roll),face.z);
  let yawed=rotate(turned.zx,select(0.,shade-3.,columbia));
  let q=vec3f(yawed.y,turned.y,yawed.x);
  let r=rotate(q.yz,pitch);
  let phi=atan2(r.x,r.y)/TAU;
  let beta=asin(clamp(q.x,-1.,1.))/TAU;
  let bright=vec3f(.905,.889,.801);
  let dark=vec3f(.058,.068,.079);
  let light=(r.x<0.)!=columbia;
  let base=select(dark,bright,light);
  let ink=select(bright,dark,light);
  let aa=clamp(px/.087,.003,.034);
  let h=abs(fract(36.*phi+.5)-.5)*.174533;
  let u=abs(fract(12.*beta+.5)-.5)*.523599;
  let v=abs(fract(12.*phi+.5)-.5)*.523599;
  let ticks=max(h-.005,u-.042);
  let grid=min(min(u,v)-.005,ticks);
  let trace=1.-smoothstep(-aa,aa,grid);
  let line=1.-smoothstep(.013,.013+aa,abs(r.x));
  // The roll index rides round the edge of Columbia's ball.
  let index=max(abs(turned.x)-.62*(.93-turned.y),.79-turned.y);
  let bug=select(0.,1.-smoothstep(-aa,aa,index),columbia&&face.z>0.);
  return mix(mix(mix(base,ink,trace),vec3f(.89,.514,.125),line),vec3f(.86,.2,.07),bug);
}
// A lit lamp. Its words stay dark, read from the panel picture at the same spot.
fn litLens(p:vec2f,size:f32,spot:f32,colour:f32,px:f32,face:ptr<function,vec3f>)->vec3f{
  let dims=vec2f(floor(size/64.),size%64.)*.001;
  let at=vec2f(floor(spot/1024.)-1060.,spot%1024.-460.)*.001+p*dims;
  *face=textureSampleLevel(panelMap,linearS,vec2f(.5+at.x/2.12,.5-at.y/.92),max(0.,log2(px*2700.))).rgb;
  let word=smoothstep(.2,.42,(*face).g);
  let glow=select(select(vec3f(2.3,2.2,2.),vec3f(3.1,1.75,.13),colour<2.5),vec3f(3.4,.19,.1),colour<1.5);
  if(colour==4.){return vec3f(.23,1.81,.79)*word;}
  let round=dims.x==dims.y&&dims.x<.016;
  let inside=select(1.,1.-smoothstep(.46,.5,length(p)),round);
  return glow*inside*(1.-.94*word)*(1.-.35*dot(p,p));
}
fn workLamp(pos:vec3f,n:vec3f,v:vec3f,light:vec3f,extent:vec3f,rough:f32)->vec2f {
  let rel=pos-light;
  let a=clamp(dot(rel,extent)/dot(extent,extent),-1.,1.)*extent-rel;
  let d2=dot(a,a);
  let l=a*inverseSqrt(max(d2,.0001));
  let nh=sat(dot(n,normalize(l+v)));
  let lobe=pow(nh,mix(200.,8.,rough));
  let irradiance=sat(dot(n,l))/(.19+d2);
  return irradiance*vec2f(1.,lobe*mix(4.,1.,rough));
}
// Directional illumination through the actual shell apertures. Each
// clearance is measured on the pane in metres. The penumbra grows
// with distance from the opening and with the apparent solar radius.
fn rvClear(p:vec2f)->f32{
  let left= -.108+.278*(p.y-.004);
  let right=min(.095-.213*(p.y-.129),.005+.539*(p.y+.038));
  return min(min(p.x-left,right-p.x),min(p.y+.038,.292-p.y));
}
fn sideClear(p:vec2f)->f32{
  let edge=abs(p)-.1211;
  return .044-length(max(edge,vec2f(0.)))-min(max(edge.x,edge.y),0.);
}
fn cmSun(p:vec3f,s:vec3f)->f32{
  var strength=0.;
  let open=smoothstep(197.91,198.19,g.flight.w);
  if(s.y>.012&&p.y<1.242){
    let t=(1.242-p.y)/s.y;
    let hit=p.xz+s.xz*t;
    let side=-sign(hit.x);
    let q=vec2f((hit.x+.61*side)*side,hit.y-.713);
    let dir=vec2f(s.x*side,s.z)/s.y;
    let margin=min(rvClear(q),rvClear((q+dir*.064)/1.153));
    let bpc=select(-1.,.1016-length(q+dir*.113-vec2f(0.,.144)),side>0.);
    let w=.00086+.00465*t;
    strength=max(strength,smoothstep(-w,w,min(margin,mix(bpc,1.,open))));
  }
  if(open>.001&&abs(s.x)>.012&&abs(p.x)<.966){
    let t=(sign(s.x)*.966-p.x)/s.x;
    let q=p.yz+s.yz*t-vec2f(.924,.675);
    let margin=min(sideClear(q),sideClear(q+s.yz*.091/abs(s.x)));
    let w=.00086+.00465*t;
    strength=max(strength,open*smoothstep(-w,w,margin));
  }
  let axis=vec3f(0.,.48175367,.87630668);
  let a=dot(axis,s);
  if(a>.012){
    let r=p-vec3f(0.,1.1889704,1.4858319);
    let t=-dot(r,axis)/a;
    let q=r+t*s;
    let d=(s/a-axis)*.094;
    let margin=.1143-max(length(q-d),length(q+d));
    let w=.00086+.00465*max(0.,t);
    strength=max(strength,select(0.,smoothstep(-w,w,margin),t>0.));
  }
  return strength;
}
fn cabinLight(pos:vec3f,n:vec3f,v:vec3f,albedo:vec3f,spec:vec3f,rough:f32)->vec3f{
  let a=workLamp(pos,n,v,vec3f(-.762,1.46,.61),vec3f(.194,.277,0.),rough);
  let b=workLamp(pos,n,v,vec3f(.762,1.46,.61),vec3f(.194,-.277,0.),rough);
  let c=workLamp(pos,n,v,vec3f(0.,.883,.982),vec3f(.71,0.,0.),rough);
  let console=workLamp(pos,n,v,vec3f(-.169,1.61,.436),vec3f(.363,0.,0.),rough);
  let white=vec3f(.96,.937,.86);
  let amber=vec3f(1.,.651,.345);
  let blue=vec3f(.537,.765,.965);
  let tints=vec3f(.103,.124,.139)*(.77+.23*n.z);
  let lights=select(g.systems.y,1.,g.geo.x==5.);
  let lamps=white*.284*((a.x+b.x)*albedo+(a.y+b.y)*spec);
  let ceiling=amber*.307*(c.x*albedo+c.y*spec);
  let panel=blue*.073*(console.x*albedo+console.y*spec)*g.systems.x;
  let indirect=mix(vec3f(.013,.017,.024),tints,lights)*(albedo+.76*spec);
  let sheen=pow5(1.-sat(abs(dot(n,v))))*.052;
  var local=indirect+lights*(lamps+ceiling+sheen)+panel;
  if(g.geo.x==6.&&g.sun.w>.001){
    let sun=g.sun.xyz;
    let direct=cmSun(pos,sun)*sat(dot(n,sun));
    let gloss=pow(sat(dot(reflect(-v,n),sun)),mix(280.,6.,rough*rough));
    let onAxis=max(0.,sun.y)*.003+max(0.,dot(sun,vec3f(0.,.482,.876)))*.006;
    let scatter=onAxis+smoothstep(197.95,198.17,g.flight.w)*abs(sun.x)*.013;
    let lit=direct*(albedo+4.*gloss*spec)+scatter*(albedo+spec);
    var throughCloud=1.;
    if(g.pole.w>.0001){throughCloud=mix(1.,weatherScreen(vec2f(.5),2).g,g.pole.w);}
    local+=vec3f(1.38,1.323,1.244)*g.sun.w*g.beam.xyz*lit*throughCloud;
  }
  return local;
}

// Moving tapes, feet and feet per second. Keep the white index triangle
// fixed to the bezel as the printed scale travels past it. Three scale
// pitches approximate the compressed spacing at the ends of the tapes.
fn lmTape(p:vec2f,value:f32,rate:f32,px:f32)->vec3f{
  let step=select(
    select(10.,select(100.,1000.,value>=3000.),value>=300.),
    select(5.,select(20.,100.,abs(value)>180.),abs(value)>30.),rate>.5);
  let travel=select(.028,.024,rate>.5);
  let u=value/step+p.y/travel;
  let index=round(u);
  let n=min(99999.,abs(index)*step);
  let onWhite=rate>.5&&u<0.;
  let white=vec3f(.892,.864,.765);
  let black=vec3f(.082,.086,.08);
  let aa=clamp(px/.0024,.046,.37);
  let x=p.x+.0024;
  let y=(u-index)*travel;
  var glyph=0.;
  let digits=select(5.,select(4.,select(3.,select(2.,1.,n<10.),n<100.),n<1000.),n<10000.);
  let number=x/.00307+(digits-1.)*.5;
  let j=round(number);
  if(j>=0.&&j<digits){
    let k=u32(floor(n/pow(10.,digits-1.-j)))%10u;
    glyph=electrodes(vec2f((number-j)*2.,y/.00246),k,px*2.);
  }
  let minor=abs(fract(5.*u+.5)-.5)*travel*.2;
  let mark=min(max(abs(y)-.00047,.0047-p.x),max(minor-.00023,.0074-p.x));
  let ticks=1.-smoothstep(-px,px,mark);
  let shown=select(max(glyph,ticks),0.,u<-.01&&rate<.5);
  return mix(select(black,white,onWhite),select(white,black,onWhite),shown);
}
