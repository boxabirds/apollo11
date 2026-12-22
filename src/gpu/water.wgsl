struct WaterData{
  event:vec4f, wake:vec4f, resolution:vec4f, periods:vec4f,
  inverse:mat4x4f, direction:vec4f, patchUV:vec4f,
  wash:array<vec4f,4>,
  men:array<vec4f,3>   // x, z and splashing of each swimmer
}
@group(2) @binding(0) var displacement:texture_2d_array<f32>;
@group(2) @binding(1) var facets:texture_2d_array<f32>;
@group(2) @binding(2) var oceanFilter:sampler;
@group(2) @binding(3) var<uniform> sea:WaterData;
struct Parcel { at:vec4f, v:vec4f, birth:vec4f }
struct Drops { header:vec4u, parcels:array<Parcel> }
@group(2) @binding(4) var<storage,read> drops:Drops;
@group(2) @binding(5) var collision:texture_2d<f32>;

struct Vertex {
  @builtin(position) clip:vec4f,
  @location(0) param:vec2f,
  @location(1) p:vec3f,
  @location(2) crest:vec2f,
  @location(3) splash:vec3f
}
// +X in the local wind frame points downwind.
const downwind=vec2f(-.98849389,-.15126082);
const crosswind=vec2f(.15126082,-.98849389);
fn windFrame(xz:vec2f)->vec2f{
  return vec2f(dot(xz,downwind),dot(xz,crosswind));
}
// Weight of each layer's breaking in the whitecaps (also in waves.wgsl).
const foamWeight=array<f32,4>(1.,.573,.039,.039);
fn resolved(footprint:f32,texel:f32)->f32{return 1.-smoothstep(.5,2.,footprint/texel);}
// Each wave layer is one repeating FFT patch. Seen from a parachute the
// patch showed as a grid of identical whitecaps. Away from Columbia each cell
// of a triangular grid reads the patch from its own offset, and neighbouring
// cells blend. Near Columbia the patch is read as it is, because the hull
// solver (sea.ts) floats on those same waves.
const cellShare=array<f32,4>(.62,.62,.62,.62);  // Cell width over patch width
const seam=.08;          // Corner weight over which two cells blend
// Where a patch spans few enough pixels at this level, its repeat is finer
// than the eye can follow. Read it once, as it is.
const plainLod=array<f32,4>(5.,5.,4.,-1.);
const calm=array<vec2f,4>(vec2f(150.,330.),vec2f(25.,60.),vec2f(25.,60.),vec2f(25.,60.));
struct Pick{at:vec2f,a:vec2f,b:vec2f,share:f32,own:f32,}
fn hash22(p:vec2f)->vec2f{
  var q=fract(p.xyx*vec3f(.1031,.1030,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.xx+q.yz)*q.zy);
}
// Patch coordinates for two cells, the share of the first, and how much the
// patch itself is used: near the capsule, and where it is too small to notice.
fn pick(param:vec2f,l:i32,lod:f32)->Pick{
  let L=sea.periods[l];
  let at=param/L;
  // The finest chop is under a metre long. Its repeat stays below notice.
  let near=1.-smoothstep(calm[l].x,calm[l].y,length(param-sea.event.zw));
  let own=select(max(near,smoothstep(plainLod[l]-1.,plainLod[l],lod)),1.,l==3);
  var out=Pick(at,at,at,1.,own);
  if(own>=1.){return out;}
  let q=at/cellShare[l];
  let skewed=q+(q.x+q.y)*.36602540;
  let base=floor(skewed);
  let f=skewed-base;
  var w=vec3f(1.-max(f.x,f.y),abs(f.x-f.y),min(f.x,f.y));
  var first=base;
  var second=base+select(vec2f(0.,1.),vec2f(1.,0.),f.x>f.y);
  var third=base+1.;
  if(w.y>w.x){w=w.yxz;let t=first;first=second;second=t;}
  if(w.z>w.x){w=w.zyx;let t=first;first=third;third=t;}
  if(w.z>w.y){w=w.xzy;second=third;}
  let salt=vec2f(f32(l)*17.3);
  out.a=at+hash22(first+salt);
  out.b=at+hash22(second+salt);
  // The second cell has gone before the third takes its place.
  out.share=.5+.5*smoothstep(0.,1.,(w.x-w.y)/max(.0001,min(seam,w.x-w.z)));
  return out;
}
// Blend wave fields of zero mean without losing their spread.
fn blend3(own:vec4f,a:vec4f,b:vec4f,k:Pick)->vec4f{
  var cell=a;
  if(k.share<1.){cell=mix(b,a,k.share)/sqrt(sqr(k.share)+sqr(1.-k.share));}
  if(k.own<=0.){return cell;}
  return mix(cell,own,k.own)/sqrt(sqr(k.own)+sqr(1.-k.own));
}
fn wavesAt(t:texture_2d_array<f32>,param:vec2f,l:i32,lod:f32)->vec4f{
  let k=pick(param,l,lod);
  let half=vec2f(.5/256.);
  var own=vec4f(0.);
  if(k.own>0.){own=textureSampleLevel(t,oceanFilter,k.at+half,l,lod);}
  if(k.own>=1.){return own;}
  let a=textureSampleLevel(t,oceanFilter,k.a+half,l,lod);
  var b=a;
  if(k.share<1.){b=textureSampleLevel(t,oceanFilter,k.b+half,l,lod);}
  return blend3(own,a,b,k);
}
fn wakeAt(offset:vec2f)->vec4f{
  let uv=(offset-sea.patchUV.xy)*sea.patchUV.z+sea.patchUV.w;
  if(sea.patchUV.z==0.||any(abs(uv-.5)>vec2f(.491))){return vec4f(0.);}
  return textureSampleLevel(collision,oceanFilter,uv,0.);
}
fn hullGap(p:vec3f)->f32{
  let radial=length(p.xz);
  // Distance from the conical wall, capped by the heat shield and deck.
  let wall=(radial-(2.136-.553*p.y))*.8751;
  let dish=-.321+.1064*radial*radial-p.y;
  let shell=max(max(wall,radial-1.953),max(p.y-2.278,dish));
  let tube=max(radial-.526,abs(p.y-2.562)-.33);
  return min(shell,tube);
}
@vertex fn polar(@builtin(vertex_index) i:u32)->Vertex{
  let width=u32(sea.resolution.x)+1u;
  let u=f32(i%width)/sea.resolution.x*2.-1.;
  let v=f32(i/width)/sea.resolution.y;
  let horiz=sea.direction.x;
  let a=sea.direction.y+PI*u*mix(1.,.378+.622*u*u*u*u,smoothstep(.486,.941,horiz));
  let height=sea.wake.w;
  let scale=max(2.46,.393*height);
  let outer=pow(sat((v-.604)/.396),2.);
  let r=scale*(exp(v*3.31+outer*max(1.91,4.421-log(scale/2.5)*.433))-1.);
  let flat=r*vec2f(sin(a),cos(a))+g.eye.xz;
  let param=flat+sea.event.zw;
  var delta=vec4f(0.);
  let spacing=(height+r)*.0178;
  for(var l=0;l<i32(sea.wake.z);l++){
    let L=sea.periods[l];
    let fade=1.-smoothstep(1.836,7.53,spacing*256./L);
    if(fade>.001){delta+=wavesAt(displacement,param,l,0.)*fade;}
  }
  let xz=flat+delta.xz;
  let curve=dot(xz,xz)/12742000.;
  var ring=vec3f(0.);
  if(sea.event.y>0.){ring=wakeAt(xz).xyz;}
  let p=vec3f(xz.x,delta.y+ring.x-g.geo.y-curve,xz.y);
  var out:Vertex;
  out.clip=g.vp*vec4f(p,1.);
  out.param=param;
  out.p=p;
  out.crest=delta.yw;
  out.splash=ring;
  return out;
}
// Adapted from the reflected/refracted object paths in threejs-water.
// The near-field scene is the immersed command module. A conservative
// distance to the bevel, aft dish, cone and apex tunnel lets the two
// rays see different hull points. The FFT surface supplies the normal.
fn hullLight(o:vec3f,d:vec3f,far:vec3f,under:bool,rough:f32)->vec3f{
  let rel=o-vec3f(0.,.84,0.);
  let b=dot(rel,d);
  let disc=b*b-dot(rel,rel)+4.64;
  if(disc<=0.||b>2.16){return far;}
  let entry=sqrt(disc);
  var t=max(.001,-b-entry);
  let end=entry-b;
  var p=o+t*d;
  var gap=hullGap(p);
  for(var i=0;i<16;i++){
    if(gap<.006||t>end){break;}
    t+=gap*.936;
    p=o+d*t;
    gap=hullGap(p);
  }
  if(t>end||gap>.082){return far;}
  let v=vec2f(.004,0.);
  let normal=normalize(vec3f(hullGap(p+v.xyy),hullGap(p+v.yxy),hullGap(p+v.yyx))-gap+.00001);
  let grazing=1.-sat(dot(normal,-d));
  let shield=1.-smoothstep(.14,.26,p.y);
  let ring=1.-smoothstep(.05,.13,abs(p.y-.26));
  let tape=grain(vec2f(atan2(p.x,p.z),p.y*.34)*vec2f(4.26,3.4)).x;
  let metal=mix(vec3f(.17,.115,.06),vec3f(.47,.33,.16),tape);
  let cm=mix(mix(metal,vec3f(.066,.086,.098),ring),vec3f(.021,.014,.011),shield);
  let mirror=reflect(d,normal);
  let sky=clamp(.56+.49*mirror.y-.26*mirror.z,.08,1.);
  let color=cm*(.18+sky*.53)+vec3f(.1,.15,.24)*sqr(grazing);
  let mask=1.-smoothstep(.006,.04+rough*.042,gap);
  if(!under){return mix(far,color,mask);}
  // Seawater absorption plus scattering in m^-1, 650/550/450 nm
  // (NASA GMAO Gregg table 3). Include the downwelling path.
  let ext=vec3f(.3521,.0569,.0128);
  let distance=t+max(0.,-d.y*t);
  let transmission=exp(-distance*ext);
  return mix(far,color*.53,transmission*mask);
}
// Foam is a raft of bubbles. As it drains and the bubbles burst, round holes open
// and grow until only a net of thin walls is left, which then breaks up. Distance
// from the nearest wall of a cell pattern, 0 on the wall (after S. Worley, 1996).
fn cellWall(p:vec2f)->f32{
  let base=floor(p);let f=p-base;
  var first=9.;var second=9.;
  for(var i=0;i<9;i++){
    let o=vec2f(f32(i%3)-1.,f32(i/3)-1.);
    let d=o+.12+.76*hash22(base+o)-f;
    let r=dot(d,d);
    if(r<first){second=first;first=r;}else if(r<second){second=r;}
  }
  return sqrt(second)-sqrt(first);
}
// Amount of foam left by breaking, the share of the sea that the net below covers
// for an amount (fitted to 200 000 samples of it, within .06), and how white it is.
// waves.wgsl uses the same three for the sea too far away to show the net.
fn froth(x:f32)->f32{return .93*smoothstep(.02,.62,x);}
fn netCover(amount:f32)->f32{return smoothstep(0.,.6,amount);}
fn foamTone(amount:f32)->f32{return .72+.28*amount;}
const largeCells=vec2f(.62,1.05); // per metre, along and across the wind (estimates)
const touchMesh=400.; // columns
const smallCells=vec2f(2.7,3.9);
// Share of the surface that is white where the foam has this amount, 0 to 1.
// p is in the coordinates of the water itself, so the net rides on the waves.
fn lace(p:vec2f,amount:f32,footprint:f32)->f32{
  if(amount<=.015){return 0.;}
  let mean=netCover(amount);
  let wide=resolved(footprint,.34);
  if(wide<=0.){return mean;}
  let q=windFrame(p);
  let warp=grain(q*vec2f(.9,1.4)+3.).xy-.5;
  let fine=grain(q*vec2f(5.1,7.3)).xy-.5;
  let big=cellWall(q*largeCells+warp*1.1+fine*.16);
  var small=.3;
  let close=resolved(footprint,.085);
  // A touch device draws the coarser mesh (water.ts) and does without the small cells.
  if(close>0.&&sea.resolution.x>touchMesh){small=mix(.3,cellWall(q*smallCells+warp*2.3+fine*.5),close);}
  // Walls thin with age. The small holes open first, then the large ones.
  let edge=.05+.5*footprint;
  let ragged=amount+.34*warp.y*(1.-amount)+.2*fine.x*(1.-amount);
  let net=1.-smoothstep(-edge,edge,big-1.12*ragged);
  let pores=1.-smoothstep(-edge-.05,edge+.05,small-1.75*ragged+.06);
  return mix(mean,net*pores*smoothstep(.015,.2,ragged),wide);
}
// Air driven down by a rotor runs out over the sea. It is fastest just outside
// the disk and raises rings of short steep ripples that travel outwards. Their
// crests tear into broken arcs of foam. Slope in xy, foam in z, extra roughness in w.
const hazeDepth=1300.; // metres, an estimate
const washReach=2.7;
const collarWide=.72; // metres the inflated collar stands out from the hull
fn rotorWash(p:vec2f,time:f32)->vec4f{
  var sum=vec4f(0.);
  for(var i=0;i<4;i++){
    let w=sea.wash[i];
    if(w.w<=.01){continue;}
    let d=p-w.xy;
    let metres=length(d);
    let r=metres/w.z;
    if(r>washReach){continue;}
    let ring=w.w*smoothstep(.18,.95,r)*exp(-1.7*max(0.,r-1.))*(1.-smoothstep(1.7,washReach,r));
    let dir=d/max(metres,.01);
    // Gusts under the disk arrive unevenly, so no ring is complete or round.
    let around=dir*3.1;
    let gust=grain(around+vec2f(time*.31,-metres*.11)+f32(i)*9.);
    let torn=grain(p*.61-dir*time*1.1);
    let phase=metres*2.9-time*11.+(gust.x-.5)*9.+(torn.x-.5)*3.;
    let crest=.5+.5*sin(phase);
    let chop=sin(metres*7.7-time*19.+torn.y*8.);
    let lift=ring*(.45+1.1*gust.y);
    let arc=smoothstep(.62,.97,crest)*smoothstep(.42,.72,.6*gust.z+.4*torn.z);
    sum+=vec4f(dir*lift*(.17*cos(phase)+.05*chop),lift*arc,ring*.026);
  }
  return sum;
}
fn reflectSea(in:Vertex,inspect:bool)->vec4f{
  let p=in.p;
  let sight=p-g.eye.xyz;
  let range=length(sight);
  let v=sight/range;
  let cosV=max(.059,abs(v.y));
  let footprint=max(.0001,2.*g.forward.w*range/g.screen.y)*inverseSqrt(cosV);
  let logStep=log2(footprint*216.);
  var slope=vec2f(0.);
  var white=0.;
  var covered=0.;
  var rough2=.00036;
  for(var l=0;l<i32(sea.wake.z);l++){
    let L=sea.periods[l];
    let lod=logStep-log2(L);
    let s=wavesAt(facets,in.param,l,max(0.,lod));
    let keep=1.-smoothstep(4.361,7.25,lod);
    slope+=s.xy*keep;
    rough2+=max(0.,s.w-dot(s.xy,s.xy)*keep);
    // Below the finest level the foam is resolved. Above it the levels hold
    // the share of the sea that is white (waves.wgsl), which averages cleanly.
    // The two long layers switch a little early, where a whitecap spans a
    // pixel or two, since single bright pixels flicker as the view moves.
    let far=sat(lod+select(0.,.8,l<2));
    white+=foamWeight[l]*s.z*(1.-far);
    covered+=s.z*far;
  }
  let beaten=rotorWash(p.xz,sea.event.x);
  slope+=beaten.xy*(1.-smoothstep(.25,1.1,footprint));
  rough2+=beaten.w;
  let n=normalize(vec3f(slope.x+in.splash.y,1.,slope.y+in.splash.z));
  let scattered=clamp(sqrt(rough2),.018,.43);
  let ndv=sat(dot(-v,n));
  let mirror=reflect(v,n);
  let reflected=normalize(vec3f(mirror.x,max(.013,mirror.y)+.392*scattered,mirror.z));
  let cosI=mix(ndv,max(cosV,.14),sat(scattered*.92));
  // Unpolarised dielectric Fresnel for air to salt water.
  let nt=1.338;
  let cosT=sqrt(1.-(1.-cosI*cosI)/(nt*nt));
  let fresnel=.5*(sqr((cosI-nt*cosT)/(cosI+nt*cosT))+sqr((nt*cosI-cosT)/(nt*cosI+cosT)));
  let geometry=cosV/(cosV+scattered*.39);
  var skyLight=seaSky(reflected,0.);
  let position=(sea.inverse*vec4f(p,1.)).xyz;
  let time=sea.event.x;
  let t=sea.event.y;
  let near=1.-smoothstep(50.,190.,range);
  // Noise finer than a pixel would sparkle as the view moves. Fade it to its mean.
  let ripple=mix(vec4f(.5),grain(in.param*7.36+17.),resolved(footprint,1./7.36));
  let detail=mix(vec4f(.5),grain(in.param*28.37+vec2f(time*.716,0.)),resolved(footprint,1./28.37));
  // Gusts make some stretches whiter than others, over kilometres. The old
  // half-kilometre pattern repeated, so it stays only near Columbia.
  let gust=grain(in.param*.0119);
  let gusty=.62*(gust.x-.5)+.38*(gust.z-.5);
  let calmed=1.-smoothstep(calm[0].x,calm[0].y,length(in.param-sea.event.zw));
  var local=.5;
  if(calmed>0.){local=mix(.5,grain(in.param*.521).x,resolved(footprint,1./.521));}
  let variation=.79+.457*mix(.5+gusty*resolved(footprint,1./.0119),local,calmed);
  let foamBreak=(ripple.y*.461+detail.x*.354+ripple.z*.185);
  // In-scattering in deep blue water, strongest for a thin crest
  // viewed towards the eastern sky.
  let alignment=sat(dot(v,g.sun.xyz));
  let rim=smoothstep(.079,.53,in.crest.x)*(1.-ndv);
  let thru=pow(alignment,4.)*rim;
  var upwell=vec3f(.0042,.0144,.041)*variation*(.94+.234*n.y);
  upwell+=vec3f(.002,.038,.045)*(rim+thru*.9);
  upwell*=.88+.25*smoothstep(-.062,.061,slope.y);
  let ridge=white*(.31+foamBreak*1.34)*variation;
  // Whitecaps, wakes and the splash add up to one amount of foam on the water.
  var amount=max(froth(ridge),.66*beaten.z);
  for(var i=0;i<3;i++){
    let man=sea.men[i];
    if(man.z<=0.){continue;}
    let d=length(p.xz-man.xy);
    amount=max(amount,man.z*(.62*exp(-sqr(d/.62))+.3*exp(-sqr((d-1.05-.2*sin(time*2.6+f32(i)))/.2))));
  }
  if(g.geo.y<8.&&length(p.xz)<14.){
    skyLight=hullLight(position,(sea.inverse*vec4f(reflected,0.)).xyz,skyLight,false,scattered);
    if(sea.event.y>=0.&&length(position)<6.){
      let through=refract(v,n,1./nt);
      upwell=hullLight(position,(sea.inverse*vec4f(through,0.)).xyz,upwell,true,scattered);
    }
  }
  let gap=hullGap(position);
  let hull=windFrame(p.xz);
  let bubble=vec3f(.346,.425,.531);
  let diffuse=marineSky(normalize(vec3f(v.x,.312,v.z)));
  var foamLight=mix(bubble,diffuse,.261);
  var aeration=0.;
  if(t>0.&&range<107.){
    // Once the splash has died down the foam rides to and fro with the swell.
    let water=wakeAt(mix(p.xz,in.param-sea.event.zw,smoothstep(1.,5.,t)));
    // Bubbles are carried by the same finite-volume patch as the displaced
    // water. Foam breakup uses Lagrangian texture coordinates of the swell.
    let turbulence=grain(in.param*2.5+detail.xy*.32).xyz-.5;
    let scalar=.6*turbulence.x+.4*turbulence.y;
    let plate=grain(in.param*.32+turbulence.xy).xy-.5;
    let eddy=grain(in.param*1.07+turbulence.yz).xy-.5;
    let air=water.w;
    // The chop slaps against the hull and the collar and keeps a broken edge of foam.
    let slap=.5+.5*sin(time*2.3+3.*atan2(p.x,p.z)+4.*plate.x);
    let rim=max(0.,gap-sea.direction.w*collarWide);
    let edge=smoothstep(.6,2.5,t)*exp(-rim*mix(5.2,2.3,slap))*(.17+.34*slap+.75*eddy.x);
    // The capsule drifts down the wind and leaves a slick with streaks behind it.
    let behind=-hull.x;
    let trail=smoothstep(1.2,2.8,behind)*exp(-behind*.13)*exp(-sqr(hull.y/(1.5+.12*behind)))*smoothstep(8.,40.,t);
    amount=max(amount,max(sat(air*1.12+.35*scalar*air),max(edge,.27*trail+.2*trail*eddy.y)));
    aeration=max(air,.5*edge);
    let dye=g.flight.w;
    if(dye>0.&&dye<380.&&length(hull)<65.){
      // Fluorescein leaches into the turbulent water. Recovery reported
      // an early streak of dye followed by very little visible colour.
      let rel=hull+windFrame(in.param-sea.event.zw-p.xz)*.63+vec2f(-1.293,-.61);
      let d=vec2f(rel.x,rel.y+sin(rel.x*.56+time*.511)*.291);
      let width=.981+.127*max(0.,d.x);
      let trail=exp(-sqr((d.y+1.262*plate.x+.52*eddy.y)/width)-max(0.,d.x)*.096);
      let plume=trail*smoothstep(-1.67,1.11,d.x)*(1.-smoothstep(.42*dye,.42*dye+2.76,d.x));
      let concentration=smoothstep(0.,6.,dye)*exp(-dye*.0087)*sat(plume*(.931+scalar*2.66));
      if(inspect&&concentration>.14){return vec4f(p,-10.);}
      upwell=mix(upwell,vec3f(.131,.326,.059),concentration);
    }
    foamLight*=.864+.288*sat(.62+scalar*1.642);
  }
  let foam=lace(in.param,amount,footprint)*foamTone(amount)+covered*variation;
  // Diffuse multiple scattering in the submerged bubble cloud.
  upwell=mix(upwell,vec3f(.023,.138,.146),aeration*(.58+.57*foamBreak));
  let foamColor=(.492+.661*foamBreak)*foamLight*(.833+.273*n.y);
  var color=mix(upwell,skyLight,fresnel*geometry);
  color=mix(color,foamColor,sat(foam));
  // Broad sky occlusion and a tighter contact shadow with displaced hull.
  color*=(1.-.48*exp(-dot(position,position)*.148))*(1.-.472*exp(-abs(gap)*3.39));
  // The haze lies low over the water, so a view from high up looks through less of
  // it for the same distance and the sea stays dark and blue nearly to the horizon.
  let lifted=1.+max(0.,g.geo.y)/hazeDepth;
  let haze=1.-exp(-range*(.000132/(1.+g.geo.y*.00038))-.34*sqr(range/(6130.*lifted)));
  let optical=max(haze,smoothstep(9500.,18300.,g.geo.y));
  // Near the clouds, attenuate the sea by the actual path through the
  // deck. At the horizon both sides converge to the same radiance.
  let uv=select(in.clip.xy/g.screen.xy,g.lightVP[3].xy+in.clip.xy*g.lightVP[3].zw,inspect);
  let cloud=cloudAt(uv,range);
  if(inspect){return vec4f(p,select(-9.,-2.,cloud.w>.37));}
  let backing=mix(color,airBelow(v),optical);
  color=backing;
  if(g.geo.y>3700.){color=mix(color,recoverySky(v,range),smoothstep(7200.,14500.,g.geo.y));}
  return vec4f(mix(color,withWeather(color,cloud),earthLight()),min(60000.,dot(sight,g.forward.xyz)));
}

// The simulation hands us parcels in Pacific coordinates. Resolve each
// into four sub-clouds. Positions, shedding times and mass are independent
// of the view. Only the projected area of the drops is integrated here.
// Projected area per volume of drops, 3/(2 d) by geometry with a share for this
// profile. A breaking sheet sheds far more small drops than the one size carried
// here; the factor is an estimate from the opaque crowns of S72-36293, S71-43543.
const sprayFill=.95;
struct Spray {
  @builtin(position) clip:vec4f,
  @location(0) coord:vec2f,
  @location(1) shade:vec4f,
  @location(2) @interpolate(flat) seed:vec2f,
  @location(3) @interpolate(flat) centre:vec3f
}
@vertex fn eject(@builtin(instance_index) j:u32,@builtin(vertex_index) i:u32)->Spray{
  let drop=drops.parcels[j];
  let uv=array<vec2f,6>(vec2f(-1.,-1.),vec2f(1.,-1.),vec2f(-1.,1.),vec2f(-1.,1.),vec2f(1.,-1.),vec2f(1.,1.))[i%6u];
  let seed=drop.birth.yz*47.+vec2f(f32(i/6u),1.);
  let age=max(0.,sea.event.y-drop.birth.x);
  let q=vec3f(hash12(seed),hash12(seed+44.13),hash12(seed*1.337))*2.-1.;
  let velocity=drop.v.xyz;
  let diameter=max(.0001,drop.v.w);
  let volume=drop.at.w/4.;
  let r=pow(volume*(.75/PI),1./3.);
  // Spread of an unresolved ligament broken up by surface tension.
  let spread=age*sqrt(.073/(1025.*diameter));
  let origin=drop.at.xyz-vec3f(sea.event.z,0.,sea.event.w);
  let centre=origin+q*(1.8*r+spread)+velocity*(q.z*.0083);
  let view=centre-g.eye.xyz;
  let pixel=g.forward.w*length(view)*2./g.screen.y;
  // Young water is a torn sheet and long fingers. It opens into a cloud of drops.
  let sheet=exp(-age*2.6);
  // One of the four sub-clouds is the fine mist that hangs between the fingers.
  let fine=select(1.,2.6,i/6u==3u);
  let radius=max(.73*pixel,(1.45+.5*sheet)*r+spread*(.34+.203*q.z))*fine;
  let stretch=velocity*(.0055+.027*sheet)+normalize(velocity+.0001)*spread*.37;
  let along=normalize(vec2f(dot(velocity,g.right.xyz),dot(velocity,g.up.xyz))+.00001);
  let corner=(g.right.xyz*uv.x+g.up.xyz*uv.y)*radius+stretch*dot(along,uv);
  let density=sprayFill*volume/(PI*diameter*radius*(radius+length(stretch)));
  let sun=max(0.,dot(g.sun.xyz,normalize(view)));
  let sky=vec3f(.53,.634,.736)+vec3f(.4,.267,.15)*sun*sun*sun;
  let scattered=sky*(.69+.18*q.y+.14*smoothstep(-1.,2.,centre.y));
  return Spray(g.vp*vec4f(centre+corner,1.),uv,vec4f(scattered,density),seed,centre);
}
fn sprayCloud(in:Spray)->vec4f{
  let rr=dot(in.coord,in.coord);
  if(rr>1.){discard;}
  let base=grain(in.seed+in.coord*.52).xyz;
  let detail=grain(in.seed+in.coord*4.+.36*base.yz).y;
  let drops=grain(in.seed*1.7+in.coord*9.).z;
  let mist=smoothstep(.2,.72,.38*base.x+.4*detail+.22*drops);
  let optical=min(2.35,in.shade.w)*3.*sqr(1.-rr)*mist;
  let alpha=1.-exp(-optical);
  let light=.66+.51*base.z+.32*detail;
  return vec4f(in.shade.rgb*alpha*light,alpha);
}

@fragment fn ocean(in:Vertex)->@location(0) vec4f{
  return reflectSea(in,false);
}
@fragment fn identifyWave(in:Vertex)->@location(0) vec4f{
  return reflectSea(in,true);
}
@fragment fn spindrift(in:Spray)->@location(0) vec4f{
  return sprayCloud(in);
}
@fragment fn identifySpray(in:Spray)->@location(0) vec4f{
  if(sprayCloud(in).a<.061){discard;}
  return vec4f(in.centre,-11.);
}
