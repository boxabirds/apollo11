// Launch cloud image. A coarse pass integrates the baked site grid along
// each ray and records where the opacity builds up. The output pass then
// cuts that result at the depth of every full-size pixel, so the tower
// lattice in front of the cloud stays sharp without marching it again.
@group(2) @binding(0) var opaqueDepth:texture_depth_multisampled_2d;
struct CloudView {
  toSite:mat4x4f,
  lo:vec4f,      // box corner in site metres, mission seconds
  size:vec4f,    // box size, extinction per metre at full density
  fireA:vec4f,   // top of the luminous column, its strength
  fireB:vec4f,   // lower end, radius that hides the cloud behind
  drift:vec4f,   // displacement of fine structure, churn seconds
  sun:vec4f,     // unit vector to the Sun in site axes, coarse pixel size
  misc:vec4f,    // ground height, step budget, overall strength, detail level
  mouth:vec4f,   // trench mouths at +-x, their height, strength of the fire there, its reach
}
@group(3) @binding(0) var<uniform> c:CloudView;
@group(3) @binding(1) var solved:texture_3d<f32>;
@group(3) @binding(2) var lit:texture_3d<f32>;
@group(3) @binding(3) var trilinear:sampler;

struct March {
  @location(0) light:vec4f,   // premultiplied radiance and opacity
  @location(1) span:vec4f,    // distances at 10% and 90% of that opacity
}
const sunlitSmoke=vec3f(.8,.63,.56);    // tan kerosene smoke, S69-39526
const sunlitSteam=vec3f(.98,.95,.91);
const flameLight=vec3f(2.7,1.38,.3);      // KSC-69PC-442, cloud beside the flame
const flameRange=150.;                  // metres to half of that light
const ember=vec3f(2.4,.95,.15);
const jetClear=17.;
const groundShadow=.6;                  // share of daylight that is the direct beam                     // radius the jet keeps free of cloud
fn sceneDistance(pixel:vec2i,view:vec3f)->f32{
  let z=textureLoad(opaqueDepth,pixel,0);
  return g.effects.w/(max(z,.0000001)*max(.001,dot(view,g.forward.xyz)));
}
// Rounded lobes from folded noise. The domain rides with the wind and the
// mean rise, so structure travels with the smoke instead of through it.
fn folds(q:vec3f,slow:f32)->f32{
  return abs(2.*noise(q*.019+vec3f(0.,-slow,slow*.6))-1.);
}
// x: lobes that decide where the surface is. y: the same, smoothed a
// little, for shading. px is the footprint of a coarse pixel in metres:
// an octave joins in only once a pixel can resolve it, so the surface
// gains cauliflower detail towards the eye and never turns to specks.
// spare is how far the shape stands above the least a surface needs. If
// even the best the finer octaves could add would not bring the surface
// here, they are not read: most steps are in that outer shell.
fn billow(p:vec3f,px:f32,spare:f32)->vec2f{
  let q=(p-c.drift.xyz)*vec3f(1.,1.2,1.);
  let slow=c.drift.w*.011;
  let mid=select(1.-smoothstep(.9,2.,px),0.,c.misc.w<.5);
  let small=1.-smoothstep(.3,.75,px);
  let broad=.56*folds(q,slow);
  // With every finer octave at its best, could the surface be here?
  let best=((broad+.44)*(1.-.3*mid)+.3*mid)*(1.-.15*small)+.15*small;
  if(spare<relief*(1.-best)-.01){return vec2f(best,broad+.22);}
  let b=abs(2.*noise(q*.053+vec3f(7.3,-slow*2.2,2.9))-1.);
  let shape=broad+.44*b;
  if(mid<=0.){return vec2f(shape,shape);}
  let most=(shape*(1.-.3*mid)+.3*mid)*(1.-.15*small)+.15*small;
  if(spare<relief*(1.-most)-.01){return vec2f(most,shape);}
  let detail=abs(2.*noise(q*.149+vec3f(-3.1,-slow*4.,5.7))-1.);
  var x=shape*(1.-.3*mid)+.3*mid*detail;
  if(small>0.){x=x*(1.-.15*small)+.15*small*abs(2.*noise(q*.41+vec3f(9.4,-slow*7.,-2.2))-1.);}
  return vec2f(x,mix(shape,x,.7));
}
// The solved shape falls from 1 inside to 0 at the reach of the outermost
// parcel. The lobes move the surface between about 0.4 and 0.96 of that
// reach, so half the radius is cauliflower and the core stays solid.
const relief=.75;
const floorLevel=.07;   // shape below which there is never a surface
const edge=.08;         // shape over which the surface goes from clear to full
const edgeSteps=1.6;    // march steps the edge must span, or thin smoke is hit or missed ray by ray
const edgeMost=.26;
const shellStride=14.;  // metres the surface can be away per unit of shape
// Half of what the edge is widened by, so that a step cannot straddle it.
fn skirt(fine:f32)->f32{
  return .5*(clamp(fine*edgeSteps/shellStride,edge,edgeMost)-edge);
}
fn carve(base:f32,lobes:f32,skirt:f32)->f32{
  return smoothstep(-skirt,edge+skirt,base-floorLevel-relief*(1.-lobes));
}
// How much cloud a neighbouring point puts in the way of a light. Wide,
// so rays that meet the surface a little apart still agree.
fn shadowed(base:f32,lobes:f32)->f32{
  return smoothstep(-.12,.4,base-floorLevel-relief*(1.-lobes));
}
const surfaceLevel=.05;
const spendFreely=.45;     // share of the step budget spent before the rest of the ray is rationed
const clearStride=16.;  // metres
const spanSpread=1.5;   // standard deviations of depth taken as the cloud's near and far side
const surfaces=3;   // surfaces along one ray that are found exactly
const solid=.93;   // shape above which no lobe can open the cloud
fn solidAt(p:vec3f,scale:vec3f,px:f32,skirt:f32)->f32{
  let base=textureSampleLevel(solved,trilinear,(p-c.lo.xyz)*scale,0.);
  if(base.r<floorLevel-skirt){return 0.;}
  if(base.r>=solid){return base.a;}
  return carve(base.r,billow(p,px,base.r-floorLevel+skirt).x,skirt)*base.a;
}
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
  // Through clear air: no parcel is thinner than this, and a stride that
  // lands inside one goes back to its start.
  let stride=max((t1-t0)/f32(budget)*1.6,clearStride);
  var t=t0+jitter*min(stride,6.+t0*pixel*2.);
  var transmission=1.;
  var light=vec3f(0.);
  var weight=0.;
  var first=0.;
  var second=0.;
  var back=0.;
  var clear=1.;
  var before=t0;
  var thin=true;
  var places=0;
  var settled=false;
  var lighted=false;
  var held=vec3f(0.);
  let sunDot=dot(normalize(dir),c.sun.xyz);
  let forward=1.+.55*pow(max(0.,sunDot),6.);
  let direct=g.beam.xyz*g.daylight.y*1.45*forward;
  let sky=vec3f(.6,.64,.76)*g.daylight.x*g.daylight.y*1.+g.beam.xyz*g.daylight.y*.07;
  for(var i=0;i<budget;i++){
    if(t>=t1){break;}
    let p=eye+dir*t;
    let q=(p-c.lo.xyz)*scale;
    let base=textureSampleLevel(solved,trilinear,q,0.);
    // Fine steps inside, long strides through clear air.
    let fine=max(2.6,t*pixel*1.7);
    if(base.r<.012){
      lighted=false;
      let skip=max(fine,stride*clear);
      before=t;
      thin=true;
      t+=skip;
      back=skip-fine;
      clear=min(1.,clear+.34);
      continue;
    }
    // A long stride can land well inside. Return to its start once and
    // approach the surface in fine steps.
    if(back>0.){t-=back;back=0.;clear=0.;continue;}
    clear=0.;
    var density=base.a;
    var lobes=vec2f(1.);
    let soft=skirt(fine);
    if(base.r<floorLevel-soft){
      // Too little shape for any lobe to reach: no noise is read here.
      lobes=vec2f(1.);
      density=0.;
    }else if(base.r<solid){
      lobes=billow(p,t*pixel,base.r-floorLevel+soft);
      density*=carve(base.r,lobes.x,soft);
    }
    // Find where the first surface starts between this sample and the
    // last, so neighbouring rays shade the same skin and not random depths.
    if(places<surfaces&&!settled&&thin&&density>surfaceLevel){
      var near=before;
      var far2=t;
      var low=0.;
      var high=density;
      for(var j=0;j<4;j++){
        let mid=.5*(near+far2);
        let m=solidAt(eye+dir*mid,scale,mid*pixel,soft);
        if(m>surfaceLevel){far2=mid;high=m;}else{near=mid;low=m;}
      }
      // Finish on the chord, so the depth is not left on sixteen levels
      // that would show as contour lines.
      far2=mix(near,far2,clamp((surfaceLevel-low)/max(.0001,high-low),0.,1.));
      places++;
      settled=true;
      t=far2;
      continue;
    }
    settled=false;
    thin=density<=surfaceLevel;
    before=t;
    // Never run out of steps before the far side.
    var ds=min(max(fine*(1.+3.*f32(i)/f32(budget)),(t1-t)/f32(budget-i)),t1-t);
    // Between the reach of the parcels and the folded surface the shape
    // says how far off the surface can be. Step no further than that, or
    // neighbouring rays would pick different lobes and the cloud would
    // come out stippled. As the budget runs down the rest of the ray is
    // rationed instead: it must still reach the far side.
    if(density<=.002&&base.r<solid){
      let reserve=(t1-t)/f32(budget-i)*smoothstep(spendFreely,1.,f32(i)/f32(budget));
      ds=min(ds,max(max(fine,reserve),(floorLevel-soft+relief*(1.-lobes.x)-base.r)*shellStride));
    }
    if(density<=.002){lighted=false;}
    if(density>.002){
      var k=c.size.w*density*c.misc.z;
      if(t>hide){k*=1.-core;}
      // Nearest point of the column. The jet itself carries no cloud.
      let along=clamp(dot(p-c.fireA.xyz,axis)/max(1.,dot(axis,axis)),0.,1.);
      let gap=p-c.fireA.xyz-axis*along;
      let off=dot(gap,gap);
      if(c.fireA.w>0.){k*=smoothstep(.5*jetClear*jetClear,jetClear*jetClear,off);}
      // Light each surface once, where the ray meets it, and keep that
      // for the few steps it takes to become opaque. Shading every step
      // would draw the steps themselves as contour lines on the lit side.
      if(!lighted){
        // Wisps in front of a surface are lit where they are and do not fix its colour.
        lighted=density>=surfaceLevel*.9;
        let shade=textureSampleLevel(lit,trilinear,q,0.);
        // One more sample towards the Sun shades each lobe by its neighbour.
        let ahead=p+c.sun.xyz*11.;
        let beyond=textureSampleLevel(solved,trilinear,(ahead-c.lo.xyz)*scale,0.).r;
        let slow=c.drift.w*.011;
        let cover=shadowed(beyond,.56*folds((ahead-c.drift.xyz)*vec3f(1.,1.2,1.),slow)+.44*lobes.x);
        let own=max(shade.r,.07)*(1.-.55*cover)*(.78+.22*smoothstep(.1,.7,lobes.y));
        let albedo=mix(sunlitSmoke,sunlitSteam,base.g);
        let reach=c.fireA.w*shade.g/(1.+off/(flameRange*flameRange));
        // Lobes facing away from the column fall off as they do in sunlight.
        // A sample towards the column shades each lobe on its far side, as
        // the one towards the Sun does.
        var facing=1.;
        if(reach>.04){
          let toward=p-normalize(gap)*10.;
          facing=1.-.8*shadowed(textureSampleLevel(solved,trilinear,(toward-c.lo.xyz)*scale,0.).r,lobes.x);
        }
        let glow=reach*(.35+.65*smoothstep(.05,.75,lobes.y))*facing;
        // Fire at the two trench mouths, which the solved grid does not shadow.
        let toMouth=vec3f(abs(p.x)-c.mouth.x,p.y-c.mouth.y,p.z);
        let blaze=c.mouth.z/(1.+dot(toMouth,toMouth)/(c.mouth.w*c.mouth.w))*(.35+.65*shade.b);
        held=albedo*(direct*own+sky*(.28+.72*shade.b)*(.75+.25*lobes.y))+albedo*flameLight*(glow+blaze)+ember*base.b*base.b*(.3+.7*lobes.y)*facing;
      }
      let rgb=held;
      let absorb=1.-exp(-k*ds);
      light+=transmission*absorb*rgb;
      transmission*=1.-absorb;
      let seen=transmission*absorb;
      let at=t+.5*ds-t0;
      weight+=seen;
      first+=seen*at;
      second+=seen*at*at;
      if(transmission<.015){transmission=0.;break;}
    }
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
      shadow=(1.-textureSampleLevel(lit,trilinear,q,0.).r)*groundShadow*c.misc.z;
    }
  }
  out.light=vec4f(light,1.-transmission);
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
