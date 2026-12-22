// Ground, paving and plants of Pad 39A as meshes: finishes 165 to 172 in
// models/kit.mjs. Site axes: +X north, +Y up from the launcher deck, +Z east,
// in metres. The light, water and air are those of cape.wgsl.
const capeFinish=vec2i(165,172);
const kindLand=165;const kindConcrete=166;const kindRock=167;const kindRoad=168;
const kindBank=169;const kindRefractory=170;const kindPlant=171;
const panelSize=6.096;        // metres, 20 ft. The joint spacing is an estimate.
const jointWidth=.035;
const crawlerShoe=2.29;       // metres, 7.5 ft
const trenchEdge=8.84;        // half width of the flame trench
const trenchEnd=68.6;
// Share of a pixel that a line of this width takes, on a grid of this pitch.
fn joint(x:f32,pitch:f32,width:f32,px:f32)->f32{
  let off=abs(fract(x/pitch+.5)-.5)*pitch;
  let w=max(width,px);
  return (1.-smoothstep(.5*w,.5*w+.7*px,off))*width/w;
}
struct Paving{albedo:vec3f,slope:vec3f,rough:f32}
// Cast concrete: panels poured on different days, joints, rust and water
// stains, a few newer patches, and soot from earlier launches by the trench
// mouths. The photograph adds the traffic marks it can hold.
fn padConcrete(p:vec3f,n:vec3f,px:f32,tint:vec3f)->Paving{
  let axis=abs(n);
  let wall=axis.y<.35;
  let end=axis.x>axis.z;
  var q=p.xz;
  if(wall){q=select(p.xy,p.zy,end);}
  let cell=floor(q/panelSize+.5);
  let one=hash12(cell+7.3);
  let coarse=1.-smoothstep(1.5,6.,px);
  let close=1.-smoothstep(.03,.2,px);
  var tone=1.+(one-.5)*.1*coarse;
  let patched=step(.94,hash12(cell+41.7))*coarse;
  tone*=1.+patched*.1;
  let mottled=fbm(vec3f(q*.13,3.1));
  let drift=fbm(vec3f(q*.031,9.7));
  tone*=.72+.34*mottled+.24*drift;
  let line=max(joint(q.x+.5*panelSize,panelSize,jointWidth,px),joint(q.y+.5*panelSize,panelSize,jointWidth,px));
  tone*=1.-.6*line;
  tone*=1.+close*((grain(q*7.3).r-.5)*.16+(grain(q*31.).g-.5)*.2);
  var rgb=tint*tone;
  // Rain carries dirt down a face, and rust under steelwork.
  if(axis.y<.9){
    let along=select(p.x,p.z,end);
    let run=grain(vec2f(along*.9,p.y*.045)).r*.6+grain(vec2f(along*3.7,p.y*.11)).g*.4;
    rgb*=mix(vec3f(1.),vec3f(.66,.6,.52),smoothstep(.52,.95,run)*.75);
  }else{
    let spill=smoothstep(.55,.9,fbm(vec3f(q*.21,31.)));
    rgb*=mix(vec3f(1.),vec3f(.62,.56,.49),spill*.6);
    if(textureDimensions(padMap).x>1u){
      let d=capeMap(p.xz);
      let seen=textureSampleLevel(padMap,linearS,d/padMapWidth+.5,log2(max(1.,px*f32(textureDimensions(padMap).x)/padMapWidth))).g;
      rgb*=mix(.74,1.05,smoothstep(.42,.84,seen));
    }
  }
  // Soot along the trench and fanned out past each mouth.
  let beyond=max(0.,abs(p.x)-trenchEnd);
  let reach=6.+.62*beyond;
  let soot=exp(-max(0.,abs(p.z)-trenchEdge-.35*beyond)/reach)*(1.-smoothstep(40.,95.,beyond))*smoothstep(15.,60.,abs(p.x));
  rgb*=mix(vec3f(1.),vec3f(.3,.27,.25),sat(soot*(.45+.8*mottled))*.85);
  let relief=close*(grain(q*13.).zw-.5)*.12;
  let up=select(vec3f(relief.x,0.,relief.y),select(vec3f(relief.x,relief.y,0.),vec3f(0.,relief.y,relief.x),end),wall);
  return Paving(rgb,up,.9);
}
// Alabama river rock on the crawlerway: rounded gravel, crushed pale where
// the crawler's shoes ran. Shoe width and lane positions are estimates.
fn riverRock(p:vec3f,uv:vec2f,px:f32,tint:vec3f)->Paving{
  let q=p.xz;
  let a=1.-smoothstep(.1,.45,px);
  let b=1.-smoothstep(.03,.12,px);
  let stones=(grain(q*9.).r-.5)*a+(grain(q*23.).g-.5)*b;
  let wide=fbm(vec3f(q.x*.02,q.y*.3,5.));
  // Out on the plain the lanes bend, and carry their own cross direction.
  let lane=select(abs(abs(q.y)-15.1),abs(uv.x-.5)*12.2,uv.y>.5);
  let track=1.-smoothstep(.42*crawlerShoe,.62*crawlerShoe,abs(lane-2.7));
  let shoe=.5+.5*sin(q.x*TAU/2.15)*(1.-smoothstep(.3,1.,px));
  var rgb=tint*(.74+.5*wide+.55*stones);
  rgb*=mix(vec3f(1.),vec3f(1.2,1.19,1.17)*(.93+.12*shoe),track*.8);
  let slope=(grain(q*9.).zw-.5)*.5*a;
  return Paving(rgb,vec3f(slope.x,0.,slope.y),.95);
}
// Roads round the pad: worn asphalt with sand and shell blown over the edges.
fn padRoad(p:vec3f,uv:vec2f,px:f32,tint:vec3f)->vec4f{
  let side=abs(uv.x-.5)*2.;
  let q=p.xz;
  let ragged=(grain(q/1.7).r-.5)*.3+(grain(q/.43).g-.5)*.14*(1.-smoothstep(.2,.8,px));
  let worn=.8+.42*fbm(vec3f(q*.11,2.))+.16*(grain(q*5.).r-.5)*(1.-smoothstep(.1,.4,px));
  let wheel=1.-.13*(1.-smoothstep(.06,.17,abs(side-.45)));
  let sandy=smoothstep(.55,.95,side+ragged);
  let rgb=mix(tint*worn*wheel,vec3f(.42,.385,.31)*worn,sandy*.75);
  return vec4f(rgb,1.-smoothstep(.86,1.06,side+ragged*.8));
}
// Heat-resistant concrete of the trench and deflector: courses, spalls, and
// soot, burnt pale where the jets struck.
fn refractory(p:vec3f,n:vec3f,px:f32,tint:vec3f)->Paving{
  let side=abs(n.z)>.6;
  let q=select(p.zx,p.xy,side);
  let course=max(joint(q.y,1.22,.03,px),.6*joint(q.x+floor(q.y/1.22)*1.4,2.8,.03,px));
  let burnt=fbm(vec3f(q*vec2f(.33,.12),7.));
  let spall=smoothstep(.62,.72,fbm(vec3f(q*.9,17.)))*(1.-smoothstep(.2,1.,px));
  let struck=exp(-sqr(p.x/9.));
  var rgb=tint*(.55+.7*burnt)*(1.-.5*course);
  rgb*=mix(vec3f(.5,.48,.47),vec3f(1.04,.95,.84),sat(struck+.3*burnt));
  rgb=mix(rgb,tint*vec3f(.8,.72,.62),spall*.3);
  let relief=(grain(q*6.).zw-.5)*.25*(1.-smoothstep(.05,.3,px));
  return Paving(rgb,select(vec3f(relief.x,0.,relief.y),vec3f(relief.x,relief.y,0.),side),.92);
}
fn capeSurface(in:Varyings,k:i32)->vec4f{
  let view=g.eye.xyz-in.pos;
  let dist=length(view);
  let v=view/dist;
  let p=in.local;
  let m=objects[in.instance].world;
  let basis=mat3x3f(m[0].xyz,m[1].xyz,m[2].xyz);
  var n=normalize(in.nor);
  let size=capeFootprint(dist,v.y);
  let px=dist*g.forward.w*2./g.screen.y*inverseSqrt(max(.04,abs(dot(n,v))));
  let uv=in.clip.xy/g.screen.xy;
  let cloud=weatherScreen(uv,2).r;
  let l=capeLight();
  let tint=toLinear(in.base.rgb);
  // The map's axes and the Sun, seen from the site.
  let sun=transpose(basis)*g.sun.xyz;
  let level=max(.02,length(sun.xz));
  let sunlit=shadow(in.light,sat(dot(n,g.sun.xyz)))*cloud;
  var albedo=tint;
  var radiance=vec3f(0.);
  if(k==kindLand||k==kindBank||k==kindRoad||k==kindPlant){
    let d=capeMap(p.xz);
    let toSun=rotate(vec2f(sun.z,sun.x),capeTurn)*vec2f(1.,-1.)/level;
    if(k==kindPlant){
      // Leaves take the tone of the ground they were read from, lighter at
      // the crown, with the shade of the plant itself lower down.
      let leaf=grain(p.xz*2.7+p.y*1.9).r*.6+grain(p.xz*7.1-p.y*5.3).g*.4;
      let fine=1.-smoothstep(.15,.7,px);
      albedo=tint*(1.+(leaf-.5)*1.1*fine);
      n=normalize(n+basis*vec3f(leaf-.5,.2,grain(p.xz*3.3).b-.5)*.9*fine);
      let through=.22*sat(dot(-n,g.sun.xyz));   // light through the leaf
      radiance=albedo*capeLit(l,(sat(dot(n,g.sun.xyz))+through)/max(.1,g.sun.y),sunlit,(.35+.65*in.uv.y)*(.55+.45*n.y));
    }else{
      let land=capeLand(d,size.y,size.x,toSun,sun.y/level);
      albedo=land.albedo;
      var facing=land.facing;
      var open=land.open;
      if(k==kindRoad){
        let road=padRoad(p,in.uv,px,tint);
        albedo=mix(albedo,road.rgb,road.a);
        facing=mix(facing,1.,road.a);open=mix(open,1.,road.a);
      }
      facing*=sat(dot(n,g.sun.xyz))/max(.05,g.sun.y);
      radiance=albedo*capeLit(l,facing,sunlit,open);
      if(land.water>0.&&k==kindLand){
        radiance=mix(radiance,capeWater(d,p.xz,-v,size.y,land.photo,l,sunlit),land.water);
        albedo*=1.-land.water;
      }
    }
  }else if(k==kindConcrete||k==kindRock||k==kindRefractory){
    var stone:Paving;
    let local=transpose(basis)*n;
    if(k==kindRock){stone=riverRock(p,in.uv,px,tint);}
    else if(k==kindRefractory){stone=refractory(p,local,px,tint);}
    else{stone=padConcrete(p,local,px,tint);}
    albedo=max(stone.albedo,vec3f(.004));
    n=normalize(n+basis*stone.slope);
    // In the trench the sky is a slot.
    let below=sat((-14.4-p.y)/12.8)*(1.-smoothstep(trenchEdge-.4,trenchEdge+.6,abs(p.z)))*(1.-smoothstep(60.,84.,abs(p.x)));
    radiance=albedo*capeLit(l,sat(dot(n,g.sun.xyz))/max(.05,g.sun.y),sunlit,(.62+.38*n.y)*mix(1.,.3,below));
    radiance+=albedo*l.level*.09*(1.-abs(n.y));   // light off the ground onto walls
  }else{
    radiance=albedo*capeLit(l,sat(dot(n,g.sun.xyz))/max(.05,g.sun.y),sunlit,.6+.4*n.y);
    radiance+=albedo*l.level*.09*(1.-abs(n.y));
  }
  if(g.fire.w!=0.){radiance+=exhaustGlow(in.pos,n,albedo,albedo);}
  // The same air and weather as the ground the sky pass draws beyond.
  let ground=max(.04,g.eye.y-(m*vec4f(p.x,-padBase,p.z,1.)).y);
  radiance=capeAir(radiance,-v,dist,max(ground,1.),max(.0,v.y),localHorizon(smoothstep(1263.,21600.,ground)));
  if(earthLight()>.0001){
    // Level ground ends its ray where the weather pass ended it. Anything
    // higher stops short of clouds that the same ray may meet later.
    var air=vec4f(0.);
    if(k==kindLand||k==kindRoad){air=resolvedWeather(uv);}else{air=cloudAt(uv,dist);}
    radiance=mix(radiance,withWeather(radiance,air),earthLight());
  }
  // The post pass darkens creases out to 310 m by this depth. On open ground
  // that drew a line across the plain, so the ground keeps the sky's value.
  let plain=k==kindLand||k==kindRoad||k==kindPlant||k==kindRock;
  return vec4f(radiance,select(min(60000.,dot(-view,g.forward.xyz)),60000.,plain));
}
