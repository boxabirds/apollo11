// Thin nylon parachutes of the Earth landing system, lit through the cloth.
// Mains: 68 gores in alternate orange and white, twelve bands from the vent to
// the skirt, three quarters of the fifth left out as one wide slot. Counted and
// placed from S72-36293, S71-41999, S71-18753 and S72-55834. Drogues: conical
// ribbon canopies of 20 gores (CSM News Reference, p. 42). Tape widths, slot
// heights, reflectance and transmittance are estimates, checked by eye against
// those four photographs.
const mainGores=68.;
const drogueGores=20.;
const pilotGores=12.;
const mainBands=12.;
const pilotBands=8.;
const drogueRibbons=30.;
const wideSlot=vec2f(4.,4.75);   // bands from the vent
const ringSlot=.045;             // share of a band, rings above the wide slot
const sailSlot=.06;              // the same in the middle of a sail, closed at its lines
const ribbonSlot=.27;            // share of a ribbon's pitch
const radialTape=.02;            // half width in metres
const hemTape=.03;               // share of a band
const whiteNylon=vec3f(.70,.70,.69);
const orangeNylon=vec3f(.70,.118,.022);
const whiteThrough=vec3f(.33,.325,.31);
const orangeThrough=vec3f(.41,.052,.007);
const tapeNylon=vec3f(.66,.655,.64);
// Share of a pixel d wide, centred on x, that lies between a and b.
fn within(x:f32,d:f32,a:f32,b:f32)->f32{
  let w=max(d,.0001);
  return sat((min(x+.5*w,b)-max(x-.5*w,a))/w);
}
struct Weave{
  gores:f32,
  across:f32,   // -.5 to .5 from line to line
  seam:f32,     // distance to the nearer line, 0 to .5
  band:f32,
  ring:f32,     // 0 at the upper edge of a band, 1 at the lower
  du:f32,       // pixel size, in gores and in bands
  dv:f32,
}
fn weaveAt(k:i32,pilot:bool,uv:vec2f,step:vec2f)->Weave{
  let main=k==11;
  let gores=select(select(drogueGores,pilotGores,pilot),mainGores,main);
  let bands=select(select(drogueRibbons,pilotBands,pilot),mainBands,main);
  let x=uv.x*gores;let band=uv.y*bands;
  let across=fract(x)-.5;
  return Weave(gores,across,.5-abs(across),band,fract(band),step.x*gores,step.y*bands);
}
// Share of the pixel that is open air between rings, sails or ribbons.
fn canopyGap(k:i32,pilot:bool,w:Weave,tape:f32)->f32{
  var gap=0.;
  if(k==11){
    let bow=1.-sqr(2.*w.across);
    let depth=select(ringSlot,sailSlot*bow,w.band>5.);
    // A pixel can reach across the edge into the band above.
    let near=min(w.ring,1.);
    if(w.band>1.){gap=within(near,w.dv,0.,depth)+within(near-1.,w.dv,0.,depth);}
    gap=max(gap,within(w.band,w.dv,wideSlot.x,wideSlot.y));
  }else{
    let depth=select(ribbonSlot,.11,pilot);
    gap=within(w.ring,w.dv,0.,depth)+within(w.ring-1.,w.dv,0.,depth);
    // Two vertical tapes hold the ribbons between each pair of lines.
    if(!pilot){gap*=1.-within(abs(w.across)-.17,w.du,-.018,.018);}
  }
  return sat(gap)*(1.-tape);
}
fn seamTape(w:Weave,radius:f32)->f32{
  let half=radialTape*w.gores/max(.05,TAU*radius);
  return within(-w.seam,w.du,-half,half);
}
fn canopyOpen(k:i32,pilot:bool,uv:vec2f,radius:f32)->bool{
  let w=weaveAt(k,pilot,uv,vec2f(.0001));
  return canopyGap(k,pilot,w,seamTape(w,radius))>.5;
}
// Light of the sky and the sea on a surface under the dawn, as in surface.wgsl.
fn dawnLight(n:vec3f)->vec3f{
  let twilight=mix(vec3f(.066,.078,.112),vec3f(.285,.335,.425),smoothstep(-.75,.95,n.y));
  let low=normalize(vec3f(g.sun.x,.37,g.sun.z));
  return twilight+vec3f(.44,.255,.175)*sqr(max(0.,.25+.75*dot(n,low)));
}
// All four pixels of a quad on a canopy take this same path.
@diagnostic(off,derivative_uniformity)
fn canopyCloth(in:Varyings,k:i32,v:vec3f,dist:f32)->vec4f{
  let pilot=k==18&&in.prop.y==1.;
  let w=weaveAt(k,pilot,in.uv,fwidth(in.uv));
  let main=k==11;
  let radius=length(in.local.xz);
  let tape=seamTape(w,radius);
  let gap=canopyGap(k,pilot,w,tape);
  if(gap>.9){discard;}
  let obj=objects[in.instance];
  let axis=normalize(obj.world[1].xyz);
  var out=normalize(in.nor);
  if(dot(out,in.pos-obj.world[3].xyz)<0.){out=-out;}
  let around=normalize(cross(axis,out)+vec3f(.00001,0.,0.));
  let down=cross(around,out);
  // Shape that the mesh is too coarse to hold: each gore swells between its
  // lines, each sail between its hems, and the lines pucker the cloth.
  let resolved=1.-smoothstep(.2,.7,w.du);
  let level=1.-smoothstep(.2,.7,w.dv);
  let slack=grain(vec2f(floor(in.uv.x*w.gores)*7.3+w.across*5.,w.band*3.7)).xyz-.5;
  let fold=grain(vec2f(in.uv.x*w.gores*3.1,w.band*1.3)+5.).xy-.5;
  var tilt=around*(resolved*(.95*w.across+.30*fold.x));
  if(main){
    let sail=select(.35,1.,w.band>5.)*(1.-sqr(sqr(2.*w.across)));
    let pucker=sin(w.band*50.+slack.x*9.)*exp(-w.seam*9.)*(1.-smoothstep(.02,.07,w.dv));
    tilt+=down*(level*(sail*1.05*(w.ring-.42)+.30*slack.y+.22*pucker));
  }else{
    let shake=sin(g.eye.w*31.+w.band*1.7+in.uv.x*41.);
    tilt+=down*level*(.8*(w.ring-.6)+.16*shake+.2*slack.y);
  }
  let n=normalize(out+tilt);
  let outside=dot(in.nor,v)*dot(in.nor,out)>0.;
  // Share of orange in the pixel, from this gore and the one beyond its line.
  // Gores much narrower than a pixel average out.
  let own=select(0.,1.,(u32(in.uv.x*w.gores)&1u)==1u);
  let beyond=sat(.5-w.seam/max(w.du,.0001));
  let hue=select(0.,mix(mix(own,1.-own,beyond),.5,smoothstep(.6,1.6,w.du)),main);
  var cloth=mix(whiteNylon,orangeNylon,hue);
  var through=mix(whiteThrough,orangeThrough,hue);
  let hem=max(within(w.ring,w.dv,1.-hemTape,1.),within(w.ring,w.dv,0.,hemTape));
  let sewn=max(tape,.6*hem);
  cloth=mix(cloth,select(cloth,tapeNylon,tape>0.),tape*.85);
  // Handling, packing under pressure and the reefing leave the cloth uneven.
  cloth*=1.+.13*fold.y+.10*slack.z*resolved;
  through*=(1.-.62*sewn)*(1.+.22*slack.z*resolved);
  // Inside, the light is what has come through the cloth all round, warm from
  // the orange gores, and what enters by the mouth from the sea and horizon.
  let depth=sat(in.uv.y);
  let lining=select(vec3f(.36,.36,.34),vec3f(.40,.225,.18),main);
  let up=dawnLight(axis)*lining*1.35+vec3f(.075,.088,.118)*smoothstep(.1,1.,depth);
  // The other canopies of the cluster stand across its middle and hide the sky.
  let across=in.pos.xz/max(1.,length(in.pos.xz));
  let hidden=select(0.,.55*smoothstep(.1,.95,-dot(n.xz,across)),main);
  var outer=dawnLight(n)*(1.-hidden);
  // The lip of the sail above shades the top of the next one.
  if(main&&w.band>1.){outer*=1.-.34*level*(1.-smoothstep(0.,.26,w.ring));}
  let lit=select(cloth*up+through*outer,cloth*outer+through*up,outside);
  let facing=select(-n,n,outside);
  let grazing=1.-sat(dot(facing,v));
  let sheen=(.02+.16*sqr(sqr(grazing)))*select(up,marineSky(reflect(-v,facing)),outside);
  var radiance=lit+sheen*(1.-.5*sewn);
  if(gap>0.){
    // What stands behind a slot too fine to cut out: sea below, sky above.
    let look=-v;
    let sea=mix(vec3f(.018,.040,.092),marineSky(look),smoothstep(-.35,0.,look.y));
    let behind=select(sea,up*lining*1.6,outside&&dot(-v,axis)>-.45&&main);
    radiance=mix(radiance,behind,gap);
  }
  let beta=.0000114*exp(-max(g.geo.y,0.)/8420.);
  radiance=mix(radiance,marineSky(-v),1.-exp(-dist*beta));
  if(g.env.w>=0.){radiance=mix(radiance,withWeather(radiance,cloudAt(in.clip.xy/g.screen.xy,dist)),earthLight());}
  return vec4f(radiance,min(60000.,dot(in.pos-g.eye.xyz,g.forward.xyz)));
}
