// Launch cloud image. A coarse pass integrates the site grid along each
// ray and records where the opacity builds up. The output pass then cuts
// that result at the depth of every full-size pixel, so the tower lattice
// in front of the cloud stays sharp without marching it again.
// The grid holds the solved flow at this mission time (launchCloudBake.wgsl).
// It is coarse, 5 to 9 m a cell, so the pass adds detail finer than that
// and carries it along the same flow.
@group(2) @binding(0) var opaqueDepth:texture_depth_multisampled_2d;
struct CloudView {
  toSite:mat4x4f,
  lo:vec4f,      // box corner in site metres, mission seconds
  size:vec4f,    // box size, extinction per metre at full density
  fireA:vec4f,   // top of the luminous column, its strength
  fireB:vec4f,   // lower end, radius that hides the cloud behind
  sun:vec4f,     // unit vector to the Sun in site axes, coarse pixel size
  misc:vec4f,    // ground height, step budget, overall strength, detail level
  mouths:vec4f,  // fires at the trench ends: south and north, their height
  show:vec4f,    // share of daylight and of firelight to draw, 1 and 1 in play
}
@group(3) @binding(0) var<uniform> c:CloudView;
@group(3) @binding(1) var solved:texture_3d<f32>;   // share of exhaust on a logarithmic scale, velocity
@group(3) @binding(2) var lit:texture_3d<f32>;      // sunlight, light of the engine column, of the trench fires, skylight
@group(3) @binding(3) var trilinear:sampler;
@group(3) @binding(6) var warmth:texture_3d<f32>;   // fire, share of steam

struct March {
  @location(0) light:vec4f,   // premultiplied radiance and opacity
  @location(1) span:vec4f,    // distances at 10% and 90% of that opacity
}
// The smoke has no colour of its own (KSC-69PC-387 shows it plain grey from
// afar). It is grey, a little browner where fuel-rich exhaust is fresh from
// the fire, and white where it is steam from the deck water. All other
// colour is light.
const greySmoke=vec3f(.60,.60,.605);
const freshSoot=vec3f(.50,.445,.39);
const whiteSteam=vec3f(.88,.885,.89);
const jetClear=17.;                      // radius the jet keeps free of cloud
const groundShadow=.6;                   // share of daylight that is the direct beam
fn sceneDistance(pixel:vec2i,view:vec3f)->f32{
  let z=textureLoad(opaqueDepth,pixel,0);
  return g.effects.w/(max(z,.0000001)*max(.001,dot(view,g.forward.xyz)));
}
// The method is that of Schneider, "Nubis Cubed" (SIGGRAPH Advances 2023):
// the grid value is a soft profile, 0 at the edge of the cloud and 1 in its
// heart, and detail is taken out of it by value, wispy where the profile is
// low and billowy where it is high. Nothing is a hard surface.
// Rounded lobes with creases between them, 1 in a crease.
fn creases(q:vec3f)->f32{
  return 1.-abs(2.*noise(q)-1.);
}
// x: what to erode by, 0 to 1. y: the same without its finest part.
// z: grain 2 m and 0.8 m across, for shading only: as shape a step would hit or miss it.
// px is the footprint of a coarse pixel in metres: an octave joins in only
// once a pixel can resolve it, and none is finer than a march step can find.
fn detail(q:vec3f,px:f32,profile:f32)->vec3f{
  let mid=select(1.-smoothstep(.9,2.2,px),0.,c.misc.w<.5);
  // Billows: round crowns, 40 m and 16 m across, then 6 m.
  var billows=.4*creases(q*.024)+.6*creases(q*.061+vec3f(7.3,1.1,2.9));
  let broad=billows;
  if(mid>0.){billows=mix(billows,creases(q*.163+vec3f(-3.1,4.,5.7)),.42*mid);}
  // Wisps: strands, where the smoke has thinned.
  let fineness=1.-smoothstep(.25,.9,px);
  var grain=.5;
  if(fineness>0.){grain=mix(.5,.6*noise(q*.5+vec3f(9.4,-7.,-2.2))+.4*noise(q*1.27),fineness);}
  let thin=1.-smoothstep(wispBelow.x,wispBelow.y,profile);
  if(thin<=0.){return vec3f(billows,broad,grain);}
  let strand=noise(q*vec3f(.05,.021,.05)+vec3f(2.1,9.7,5.3));
  let wisps=.25+.75*abs(2.*noise(q*.043+1.7*strand)-1.);
  return vec3f(mix(vec2f(billows,broad),vec2f(wisps),thin*.5),grain);
}
const wispBelow=vec2f(.3,.55);
const flowPeriod=2.4;     // seconds the detail rides the flow before it is laid down afresh
const flowReach=22.;      // metres it may be carried in that time, either way
// Detail travels with the solved flow, as in gridless advection of cached
// fields (Tessendorf): two copies, half a period apart, each ride for one
// period and fade out as the other fades in. It rolls and does not swim.
fn carried(p:vec3f,v:vec3f,px:f32,profile:f32)->vec3f{
  let phase=c.lo.w/flowPeriod;
  let speed=length(v);
  let drift=v*min(1.,flowReach/max(.001,speed*.5*flowPeriod));
  var sum=vec3f(0.);
  var norm=0.;
  for(var k=0;k<2;k++){
    let at=phase+.5*f32(k);
    let f=fract(at);
    let w=1.-abs(2.*f-1.);
    let turn=floor(at)*vec3f(17.31,5.77,11.13)+f32(k)*vec3f(41.7,23.1,67.9);
    sum+=w*detail(p-drift*(f-.5)*flowPeriod+turn,px,profile);
    norm+=w*w;
  }
  // The mean of two is flatter than either: restore its contrast.
  return clamp((sum-vec3f(.55,.55,.5))/sqrt(norm)+vec3f(.55,.55,.5),vec3f(0.),vec3f(1.));
}
const profileFloor=.2;    // grid value below which there is no cloud to see
const erosion=.6;         // share of the profile the detail may take away
const sharpen=.36;        // power that steepens what is left into a body with a soft fringe
const shellStride=12.;    // metres the body can be away per unit of profile still to gain
fn profileOf(grid:f32)->f32{
  return clamp((grid-profileFloor)/(1.-profileFloor),0.,1.);
}
// What is left of the profile once the detail has been taken out.
fn eroded(profile:f32,cut:f32)->f32{
  let least=erosion*cut;
  return clamp((profile-least)/(1.-least),0.,1.);
}
// Black-body colour, linear and of unit red, for a temperature in kelvin
// (a fit to the Planckian locus below 6600 K), and its radiance on a scale
// where 3000 K is 1.
fn glowing(kelvin:f32)->vec3f{
  let k=kelvin*.01;
  let green=clamp(.39008*log(k)-.63184,0.,1.);
  let blue=clamp(.54321*log(max(k-10.,1.))-1.19625,0.,1.);
  let power=pow(kelvin/3000.,4.);
  return vec3f(1.,pow(green,2.2),pow(blue,2.2))*power;
}
// The solver's fire is 1 where the gas leaves the engines and dies away in
// a second or two. As a temperature that is from white heat down to the
// dull red at which soot stops showing in daylight.
const fireKelvin=vec2f(1550.,3800.);
const fireRadiance=36.;   // times the scene's white: the base of the cloud clips, as on the film
const fireLeast=vec2f(.05,.3);
fn shine(fire:f32)->vec3f{
  return glowing(mix(fireKelvin.x,fireKelvin.y,pow(clamp(fire,0.,1.),.7)))*fireRadiance*smoothstep(fireLeast.x,fireLeast.y,fire);
}
const fireLeastSeen=.004;
// Colour of firelight by its strength: what has crossed much smoke or come
// far is redder, for soot takes the blue first.
fn firelight(strength:f32)->vec3f{
  return strength*mix(vec3f(1.,.37,.085),vec3f(1.,.63,.22),strength/(strength+6.));
}
// 1 in open smoke, more on the side of a billow towards the light, little
// on the far side: whether the smoke thickens or thins that way.
fn facing(p:vec3f,to:vec3f,here:f32,scale:vec3f)->f32{
  let there=profileOf(textureSampleLevel(solved,trilinear,((p+to*facingReach-c.lo.xyz)*scale).xzy,0.).r);
  return mix(1.7,.16,smoothstep(-facingSlope,facingSlope,there-here));
}
const facingUntil=.25;    // share of light still to be lost below which a billow's side is not looked at again
const facingReach=9.;     // metres
const facingSlope=.16;
// Smoke throws most light onwards: thin smoke before a fire glows.
fn thrown(dir:vec3f,to:vec3f)->f32{
  let x=max(0.,dot(normalize(dir),to));
  return .75+2.*x*x*x*x;
}
const flameThin=.92;      // share of its opacity that gas loses where it is hot enough to shine
// The cameras stand where no film camera survived. Smoke thins towards
// the eye over these distances, so a view from inside the cloud is a veil
// and not a wall.
const eyeClear=vec2f(5.,48.);
const groundLook=.4;      // metres above where a ray lands at which it looks a last time
const raySeen=5.;
const spendFreely=.5;     // share of the step budget spent before the rest of the ray is rationed
const clearStride=16.;    // metres
const spanSpread=1.5;     // standard deviations of depth taken as the cloud's near and far side
@fragment fn cloudMarch(@builtin(position) pos:vec4f)->March{
  let coarse=c.sun.w;
  let uv=pos.xy*coarse/g.screen.xy;
  let view=ray(uv);
  let dir=(c.toSite*vec4f(view,0.)).xyz;
  let eye=(c.toSite*vec4f(g.eye.xyz,1.)).xyz;
  // Farthest surface under this coarse pixel. Nearer struts are cut out
  // at full size from the recorded span.
  let centre=vec2i(pos.xy*coarse);
  let reach=i32(coarse)/2;
  let limit=vec2i(g.screen.xy)-1;
  var far=sceneDistance(clamp(centre,vec2i(0),limit),view);
  if(reach>0){
    for(var k=0;k<4;k++){
      let o=vec2i(select(-reach,reach,(k&1)==1),select(-reach,reach,k>1));
      far=max(far,sceneDistance(clamp(centre+o,vec2i(0),limit),view));
    }
  }
  let inv=1./dir;
  let a=(c.lo.xyz-eye)*inv;
  let b=(c.lo.xyz+c.size.xyz-eye)*inv;
  let near3=min(a,b);
  let far3=max(a,b);
  var t0=max(0.,max(near3.x,max(near3.y,near3.z)));
  var t1=min(far,min(far3.x,min(far3.y,far3.z)));
  let leave=min(far3.x,min(far3.y,far3.z));
  if(dir.y<0.){t1=min(t1,(c.misc.x-eye.y)*inv.y);}
  // True when the ray ends on the ground or the scene, not in open air.
  let landed=t1<leave-.01;
  var out:March;
  out.light=vec4f(0.);
  out.span=vec4f(0.);
  if(t1<=t0){return out;}
  // The flame is opaque near its axis. Fade whatever lies behind it.
  let axis=c.fireB.xyz-c.fireA.xyz;
  var hide=1e9;
  var core=0.;
  if(c.fireA.w>0.){
    let w0=eye-c.fireA.xyz;
    let aa=dot(dir,dir);let bb=dot(dir,axis);let cc=dot(axis,axis);
    let dd=dot(dir,w0);let ee=dot(axis,w0);
    let den=max(.0001,aa*cc-bb*bb);
    let s=clamp((bb*dd-aa*ee)/den,0.,1.);
    let t=(bb*s-dd)/aa;
    let miss=length(w0+dir*t-axis*s);
    core=1.-smoothstep(.45*c.fireB.w,c.fireB.w,miss);
    hide=max(0.,t);
  }
  let scale=1./c.size.xyz;
  let budget=i32(c.misc.y);
  let pixel=g.forward.w*2./g.screen.y*coarse;
  // Interleaved gradient noise: neighbours differ evenly, so the output
  // filter averages the offsets out.
  let jitter=fract(52.9829189*fract(dot(floor(pos.xy),vec2f(.06711056,.00583715))));
  // Through clear air: no wisp is thinner than a cell, and a stride that
  // lands inside one goes back to its start.
  let stride=max((t1-t0)/f32(budget)*1.6,clearStride);
  var t=t0+jitter*min(stride,5.+t0*pixel*2.);
  var transmission=1.;
  var light=vec3f(0.);
  var weight=0.;
  var first=0.;
  var second=0.;
  var back=0.;
  var clear=1.;
  var before=t0;
  var closing=false;
  var side=1.;
  let sunDot=dot(normalize(dir),c.sun.xyz);
  // Smoke throws light forward: brighter towards the Sun, a little back at it.
  let phase=1.+.6*pow(max(0.,sunDot),6.)+.12*max(0.,-sunDot);
  let direct=g.beam.xyz*g.daylight.y*1.5*phase;
  let sky=vec3f(.6,.64,.76)*g.daylight.x*g.daylight.y+g.beam.xyz*g.daylight.y*.07;
  for(var i=0;i<budget;i++){
    if(t>=t1){
      // Smoke lies on the ground. A ray that ends there looks once more
      // just above it, or a low layer is caught by some rays and missed by
      // their neighbours.
      if(closing||!landed||t1-before<1.){break;}
      closing=true;
      t=t1-groundLook;
    }
    let p=eye+dir*t;
    let q=(p-c.lo.xyz)*scale;
    let base=textureSampleLevel(solved,trilinear,q.xzy,0.);
    // Fine steps inside, long strides through clear air.
    let fine=max(2.4,t*pixel*1.7);
    if(base.r<=profileFloor){
      let skip=max(fine,stride*clear);
      before=t;
      t+=skip;
      back=skip-fine;
      clear=min(1.,clear+.34);
      continue;
    }
    // A long stride can land well inside. Return to its start once and
    // approach in fine steps.
    if(back>0.){t-=back;back=0.;clear=0.;continue;}
    clear=0.;
    let profile=profileOf(base.r);
    let cut=carried(p,base.gba,t*pixel,profile);
    let left=eroded(profile,cut.x);
    let stepped=t-before;
    before=t;
    // Never run out of steps before the far side. Each step is a little
    // longer or shorter than the last by its own dither, or the rays would
    // gather at the same depths and draw them as bands.
    let uneven=.72+.56*fract(jitter+f32(i)*.618034);
    var ds=min(uneven*max(fine*(1.+3.*f32(i)/f32(budget)),(t1-t)/f32(budget-i)),t1-t);
    if(left<=0.){
      // Nothing here, and the profile says how far off the body can be.
      // As the budget runs down the rest of the ray is rationed instead.
      let reserve=(t1-t)/f32(budget-i)*smoothstep(spendFreely,1.,f32(i)/f32(budget));
      t+=min(ds,uneven*max(max(.6*fine,reserve),(erosion*cut.x-profile)*shellStride));
      continue;
    }
    let shade=textureSampleLevel(lit,trilinear,q.xzy,0.);
    let warm=textureSampleLevel(warmth,trilinear,q.xzy,0.);
    // Fire is brightest in the crowns of the detail and thin to look through.
    let fire=warm.r*(1.3-.6*cut.y);
    var k=c.size.w*pow(left,sharpen)*c.misc.z*(1.-flameThin*smoothstep(.04,.22,fire))*smoothstep(eyeClear.x,eyeClear.y,t);
    if(t>hide){k*=1.-core;}
    // Nearest point of the column. The jet itself carries no cloud.
    let along=clamp(dot(p-c.fireA.xyz,axis)/max(1.,dot(axis,axis)),0.,1.);
    let gap=p-c.fireA.xyz-axis*along;
    if(c.fireA.w>0.){k*=smoothstep(.5*jetClear*jetClear,jetClear*jetClear,dot(gap,gap));}
    // Light = direct + ambient + secondary. The grid holds the summed
    // density towards the Sun, the fire and the sky. The profile says how
    // deep this point lies in its billow: a crown stands out in the open,
    // a crease is shut in by its neighbours.
    let deep=profile*(.45+.55*cut.y);
    let open=sqrt(1.-deep);
    let albedo=mix(mix(greySmoke,freshSoot,smoothstep(.01,.12,warm.r)),whiteSteam,warm.g);
    let beam=max(shade.r,.12)*exp(-creaseShade*deep);
    // Light scattered many times inside a sunlit billow.
    let inner=multiple*profile*sqrt(shade.r);
    let rough=1.+grainShade*(cut.z-.5);
    // Each fire lights the side of a billow that faces it. The look towards
    // the light costs a sample, so it is taken for the stronger one, and not
    // at all where little light is left to reach the eye.
    var flames=vec3f(0.);
    let warmest=max(shade.g,shade.b);
    if(warmest>fireLeastSeen){
      let toColumn=normalize(c.fireA.xyz+axis*along-p);
      let toMouth=normalize(vec3f(select(c.mouths.x,c.mouths.y,p.x>.5*(c.mouths.x+c.mouths.y)),c.mouths.z,0.)-p);
      let to=select(toMouth,toColumn,shade.g>shade.b);
      if(transmission>facingUntil){side=facing(p,to,profile,scale);}
      flames=firelight(shade.g*side*thrown(dir,toColumn))+firelight(shade.b*side*thrown(dir,toMouth));
    }
    let rgb=c.show.x*(albedo*direct*(beam*rough+inner*albedo)+albedo*sky*(.35+.65*shade.a)*open)
      +c.show.y*(albedo*flames*rough*(.3+.7*open)+shine(fire));
    let absorb=1.-exp(-k*select(ds,max(ds,.5*stepped),closing));
    light+=transmission*absorb*rgb;
    let seen=transmission*absorb;
    transmission*=1.-absorb;
    let at=t+.5*ds-t0;
    weight+=seen;
    first+=seen*at;
    second+=seen*at*at;
    if(transmission<.03){transmission=0.;break;}
    t+=ds;
  }
  // Shadow of the cloud on whatever the ray ends on, from the same
  // solved transmission towards the Sun.
  // It is kept apart from the cloud's own opacity, with the distance it
  // falls at: the output pass gives it only to pixels at that distance, or
  // a strut in front of far ground would take the ground's shadow in blots.
  var shadow=0.;
  if(transmission>.02&&landed){
    let q=(eye+dir*t1-c.lo.xyz)*scale;
    if(all(q>vec3f(0.))&&all(q<vec3f(1.))){
      shadow=(1.-textureSampleLevel(lit,trilinear,q.xzy,0.).r)*groundShadow*c.misc.z;
    }
  }
  // A ray that just catches the fire must not outshine its neighbours in the
  // output filter: this is well past white, and stops them showing as sparks.
  out.light=vec4f(light*min(1.,raySeen/max(.0001,max(light.r,max(light.g,light.b)))),1.-transmission);
  // Where the opacity lies along the ray: its mean distance and spread.
  // Unlike the first and last crossing of a threshold, both vary smoothly
  // from ray to ray through thin smoke, so they can be filtered.
  if(weight>.0005){
    let mean=first/weight;
    let spread=spanSpread*sqrt(max(0.,second/weight-mean*mean))+max(1.,t0*pixel+mean*pixel);
    out.span=vec4f(vec2f(t0+mean-spread,t0+mean+spread)*(1.-transmission),shadow,t1);
  }else{out.span=vec4f(0.,0.,shadow,t1);}
  return out;
}
const grainShade=.9;       // light and dark of the grain on the skin
const creaseShade=1.6;    // how much of the beam a point deep in a crease loses to its neighbours
const multiple=.6;       // light scattered many times, beside the beam

@group(3) @binding(4) var coarseLight:texture_2d<f32>;
@group(3) @binding(5) var coarseSpan:texture_2d<f32>;
// Opacity in front of a surface at distance d, from the near and far
// side of the cloud on that ray. Sky and anything past the cloud take all of it.
fn share(span:vec2f,d:f32)->f32{
  return smoothstep(0.,1.,(d-span.x)/max(.5,span.y-span.x));
}
@fragment fn cloudOutput(@builtin(position) pos:vec4f)->@location(0) vec4f{
  let uv=pos.xy/g.screen.xy;
  let n=vec2f(textureDimensions(coarseLight));
  // Most of the view holds no cloud: one filtered look settles that.
  let soft=textureSampleLevel(coarseLight,linearS,uv,0.);
  let shade=textureSampleLevel(coarseSpan,linearS,uv,0.).z;
  if(soft.a<.002&&shade<.004){discard;}
  let d=sceneDistance(vec2i(pos.xy),ray(uv));
  // The cloud's shadow, from the coarse rays that ended where this pixel is.
  let st=uv*n-.5;
  let ij=vec2i(floor(st));
  let f=st-floor(st);
  let top=vec2i(n)-1;
  var dark=0.;
  var agree=0.;
  for(var k=0;k<4;k++){
    let o=vec2i(k&1,k>>1);
    let end=textureLoad(coarseSpan,clamp(ij+o,vec2i(0),top),0).zw;
    let w=select(1.-f.x,f.x,o.x==1)*select(1.-f.y,f.y,o.y==1)*(1.-smoothstep(.02,.06,abs(d-end.y)/d)+.0001);
    dark+=w*end.x;
    agree+=w;
  }
  dark=dark/agree*smoothstep(.0001,.02,agree);
  // A tent three coarse pixels wide takes out the step dither. Each of
  // its four filtered looks is cut at this pixel's own depth, so a strut
  // in or before the cloud keeps its edge and thin smoke stays smooth across it.
  let e=.5/n;
  var sum=vec4f(0.);
  var mean=0.;
  for(var k=0;k<4;k++){
    let at=uv+e*vec2f(select(-1.,1.,(k&1)==1),select(-1.,1.,k>1));
    let rgba=textureSampleLevel(coarseLight,linearS,at,0.);
    // Spans are stored times opacity, so clear rays do not pull them.
    let span=textureSampleLevel(coarseSpan,linearS,at,0.).xy/max(.0001,rgba.a);
    let part=rgba*share(span,d)*.25;
    sum+=part;
    mean+=part.a*span.x;
  }
  if(sum.a<.002&&dark<.004){discard;}
  let dist=mean/max(.0001,sum.a);
  // Shadow darkens what is behind the cloud, and adds no light.
  sum.a=1.-(1.-sum.a)*(1.-dark);
  if(earthLight()<=.0001){return sum;}
  let cover=cloudAt(uv,min(d,dist));
  return vec4f(sum.rgb*(1.-cover.w)+cover.rgb*sum.a,sum.a);
}
