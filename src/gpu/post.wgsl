@group(0) @binding(0) var image:texture_2d<f32>;
@group(0) @binding(1) var glow:texture_2d<f32>;
@group(0) @binding(2) var clampS:sampler;
@group(0) @binding(3) var<uniform> params:vec4f;
@group(0) @binding(4) var<uniform> optic:array<vec4f,7>;
@group(0) @binding(5) var contactMap:texture_2d<f32>;
@vertex fn vs(@builtin(vertex_index) i:u32)->@builtin(position) vec4f{
  return vec4f(select(-1.,3.,i==1u),select(-1.,3.,i==2u),0.,1.);
}
fn img(st:vec2f)->vec3f{return textureSampleLevel(image,clampS,st,0.).rgb;}
fn tap(st:vec2f)->vec3f{return textureSampleLevel(glow,clampS,st,0.).rgb;}
fn bright(c:vec3f)->vec3f{
  let v=max(max(c.r,c.g),c.b);
  return c*smoothstep(.82,2.46,v)*min(1.,5./max(v,.1));
}
// Contact shading, on every second pixel, or every third of a high picture (params.x). Paired horizons in view space: opposite directions
// cancel on a flat inclined panel. The search is bounded in metres, so a silhouette in front
// of a distant wall leaves no ring on it. Each pixel of a 4 x 4 tile looks along its own
// directions, and smooth() averages the tile over pixels at the same depth.
const contactLimit=.055;     // of the picture height, the widest search
const contactSteps=2;
const leastRadius=3.;         // pixels of the picture; below it the crease is lost in the smoothing
const contactGain=.97;       // a square corner loses a little over half of its indirect light
const depthStep=.00098;       // depth sits in a half float: one part in 1024
const contactFloor=.5;      // light that still gets round a thing held in front of a wall
const clearance=6.;
const nearest=.02;           // m, blank depth and the sky are left alone
const farthest=310.;
fn gap(p:vec2i,q:vec2i,z:f32,pixel:f32,limit:vec2i)->f32{
  let signed=textureLoad(image,clamp(p+q,vec2i(0),limit),0).w;
  let depth=abs(signed);
  let dz=z-depth-z*depthStep;
  let u=vec2f(q)*pixel;
  let r2=dz*dz+dot(u,u);
  let radius=optic[0].z;
  // A thing held clear of the surface blocks much less than the horizon it draws.
  let falloff=1.-smoothstep(.04,1.,(r2+clearance*dz*dz)/(radius*radius));
  return dz*inverseSqrt(max(r2,1.e-9))*falloff;
}
@fragment fn occlude(@builtin(position) pos:vec4f)->@location(0) vec4f{
  let size=vec2i(textureDimensions(image));
  let p=min(vec2i(pos.xy)*i32(params.x),size-1);
  let signed=textureLoad(image,p,0).a;
  let z=abs(signed);
  // A positive depth is lit by the Sun or a lamp of its own (light.wgsl).
  if(signed>0.||z>farthest||z<=nearest||optic[0].w<.55){return vec4f(1.,z,0.,0.);}
  let pixel=max(1.e-6,z*2.*optic[0].y/f32(size.y));
  let radius=min(f32(size.y)*contactLimit,optic[0].z*.8/pixel);
  if(radius<leastRadius){return vec4f(1.,z,0.,0.);}
  let cell=vec2u(pos.xy)%4u;
  // Ordered 4 x 4 pattern: every tile holds 16 directions and 16 step offsets.
  let order=array<u32,16>(0u,8u,2u,10u,12u,4u,14u,6u,3u,11u,1u,9u,15u,7u,13u,5u);
  let turn=f32(order[cell.x+4u*cell.y])/16.;
  let start=f32(order[cell.y+4u*(3u-cell.x)])/16.;
  var sum=0.;
  for(var k=0;k<2;k++){
    let a=1.5707963*(turn+f32(k));
    let dir=vec2f(cos(a),sin(a));
    var ahead=-1.;
    var behind=-1.;
    for(var j=0;j<contactSteps;j++){
      let t=(f32(j)+.35+.65*start)/f32(contactSteps);
      let q=vec2i(round(dir*(1.+radius*t*t)));
      ahead=max(ahead,gap(p,q,z,pixel,size-1));
      behind=max(behind,gap(p,-q,z,pixel,size-1));
    }
    sum+=max(0.,ahead+behind)*.5;
  }
  return vec4f(mix(contactFloor,1.,exp(-sum*contactGain/(1.-contactFloor))),z,0.,0.);
}
// Weight of a neighbour's shading: none across a step in depth. The tolerance follows the
// slope a surface can have over the tile.
const contactSlope=.02;
fn same(z:vec4f,here:f32)->vec4f{return max(vec4f(.0001),1.-abs(z-here)/(contactSlope*here+.002));}
@fragment fn smoothing(@builtin(position) pos:vec4f)->@location(0) vec4f{
  let texel=1./vec2f(textureDimensions(image));
  let z=textureLoad(image,vec2i(pos.xy),0).g;
  var sum=0.;
  var total=0.;
  for(var k=0u;k<4u;k++){
    let uv=(floor(pos.xy)+vec2f(f32(k&1u),f32(k>>1u))*2.)*texel;
    let w=same(textureGather(1,image,clampS,uv),z);
    sum+=dot(textureGather(0,image,clampS,uv),w);
    total+=dot(w,vec4f(1.));
  }
  return vec4f(sum/total,z,0.,0.);
}
fn contact(st:vec2f,z:f32)->f32{
  // One filtered read is enough where the four pixels round this one lie on its own surface.
  let near=textureSampleLevel(contactMap,clampS,st,0.).rg;
  if(abs(near.y-z)<contactSlope*.5*z){return near.x;}
  let size=vec2f(textureDimensions(contactMap));
  let f=fract(st*size-.5);
  // Gather order: lower left, lower right, upper right, upper left.
  let bilinear=vec4f((1.-f.x)*f.y,f.x*f.y,f.x*(1.-f.y),(1.-f.x)*(1.-f.y));
  let w=bilinear*same(textureGather(1,contactMap,clampS,st),z)+.00001;
  return dot(textureGather(0,contactMap,clampS,st),w)/dot(w,vec4f(1.));
}
@fragment fn down(@builtin(position) pos:vec4f)->@location(0) vec4f{
  let st=pos.xy/params.xy;
  let e=.24/params.xy;
  let a=vec2f(e.x,-e.y);
  let b=vec2f(-e.x,e.y);
  return vec4f((bright(img(st+a))+bright(img(st+b))+bright(img(st+e))+bright(img(st-e)))*.25,1.);
}
@fragment fn blur(@builtin(position) pos:vec4f)->@location(0) vec4f{
  let st=pos.xy/params.xy;
  let d=params.zw/params.xy;
  let g=img(st)*.147+
     (img(st+d*1.457)+img(st-d*1.457))*.248+
     (img(st+d*3.407)+img(st-d*3.407))*.132+
     (img(st+d*5.398)+img(st-d*5.398))*.0465;
  return vec4f(g,1.);
}
fn film(color:vec3f)->vec3f{
  let x=max(vec3f(0.),color);
  let c=clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),vec3f(0.),vec3f(1.));
  return pow(c,vec3f(.454545));
}
fn luma(c:vec3f)->f32{return dot(c,vec3f(.299,.587,.114));}
fn antialias(st:vec2f,pixel:vec2f)->vec3f{
  let core=img(st);
  let e=pixel*.53;
  let a=vec2f(e.x,-e.y);
  let ul=luma(img(st-e));let ur=luma(img(st+a));
  let ll=luma(img(st-a));let lr=luma(img(st+e));let c=luma(core);
  let low=min(c,min(min(ll,ur),min(ul,lr)));
  let high=max(c,max(max(ll,ur),max(ul,lr)));
  if(high-low<max(.021,.099*high)){return core;}
  let dir=vec2f(-ul-ur+ll+lr,ul-ur+ll-lr);
  let inv=1./(min(abs(dir.x),abs(dir.y))+max(.01,(ul+ur+ll+lr)*.044));
  let axis=clamp(dir*inv,vec2f(-4.),vec2f(4.))*pixel;
  let p=.5*(img(st-axis/6.)+img(st+axis/6.));
  let q=.5*p+.25*(img(st-axis*.5)+img(st+axis*.5));
  let x=luma(q);
  return mix(core,select(q,p,x<low||x>high),.825);
}
// The 1969 broadcast: a 4:3 slow-scan picture of 320 lines, black and
// white, re-photographed off a monitor for television. optic[2] holds
// the share of this look, upside down (1), line count and picture aspect.
fn fill()->vec2f{
  let aspect=params.x/params.y;
  return vec2f(min(1.,optic[2].w/aspect),min(1.,aspect/optic[2].w));
}
fn scan(screen:vec2f)->vec3f{
  let tv=optic[2];
  let area=fill();
  var q=(screen-.5)/area+.5;
  if(any(q<vec2f(0.))||any(q>vec2f(1.))){return vec3f(-1.);}
  if(tv.y>.5){q=1.-q;}
  let row=(floor(q.y*tv.z)+.5)/tv.z;
  return vec3f((vec2f(q.x,row)-.5)*area+.5,fract(q.y*tv.z));
}
// First-person LEVA. Follow a ray from the eye to the gold visor, back
// to the protective visor and out again. Use the same ellipsoid and seam
// as models/leva.mjs. The separation is an estimate. In the absence of
// an off-screen image, let the secondary ray fade at the image edge.
fn visor(st:vec2f,scene:vec3f,bloom:vec3f)->vec3f{
  let o=optic[3].xyz;
  let basis=mat3x3f(optic[4].xyz,optic[5].xyz,optic[6].xyz);
  let scale=vec2f(params.x/params.y,-1.)*optic[0].y;
  let centre=vec2f(1.+optic[4].w,1.);
  let ray=normalize(basis*vec3f((2.*st-centre)*scale,1.));
  let inv=1./vec3f(.153,.162,.175);
  let r=ray*inv;
  let a=dot(r,r);
  let b=dot(o*inv,r);
  let t=(sqrt(max(0.,b*b+a*(1.-dot(o*inv,o*inv))))-b)/a;
  let outer=o+t*ray;
  let q=outer*inv;
  let normal=normalize(q*inv);
  let incidence=clamp(dot(ray,normal),0.,1.);
  let back=reflect(ray,normal);
  let clear=1./vec3f(.148,.158,.168);
  let d=back*clear;
  let p=outer*clear;
  let h=dot(d,p);
  let det=h*h-dot(d,d)*(dot(p,p)-1.);
  let inner=outer-back*(h+sqrt(max(0.,det)))/dot(d,d);
  let bounced=reflect(back,normalize(inner*clear*clear));
  let local=transpose(basis)*bounced;
  let uv=.5*(centre+local.xy/(scale*max(.001,local.z)));
  let edge=min(uv,1.-uv);
  let valid=smoothstep(0.,.028,min(edge.x,edge.y))*smoothstep(0.,.2,local.z)*step(0.,det);

  // NASA TN D-8093, table V. Approximate the later LEVA's inside Sun
  // and outside protective reflectances. The eye adapts to the common
  // .92 * .63 * .19 transmission. The residual colour is an estimate.
  let grazing=pow(1.-incidence,5.);
  let echo=mix(.04,1.,grazing)*mix(.11,1.,grazing);
  let seam=abs(q.xy)/vec2f(.866,select(.824,.837,q.y>0.));
  let rim=dot(pow(seam,vec2f(2.35)),vec2f(1.));
  // A soft falloff at the seal keeps manual looking and close work
  // usable when the player's gaze extends past the physical opening.
  let edgeLight=smoothstep(.69,1.13,rim);
  let visible=smoothstep(-.2,.48,q.z);
  let through=(1.-.19*edgeLight*visible)*(1.-.32*grazing);
  let ghost=valid*visible*echo*min(img(uv),vec3f(24.));
  let scatter=(.015+.042*edgeLight)*bloom;
  let adapted=(through*scene+ghost+scatter)*vec3f(.984,1.004,1.025);
  return mix(scene,adapted,optic[3].w);
}
// Weights of the monitor spot at 0, 1/2, 1, 3/2 and 2 elements: a normal curve
// of 1.1 elements, adding up to one over both sides.
const tvSpot=array<f32,5>(.1887,.1702,.1248,.0745,.0361);
const tvLagTaps=8;
const tvLagSum=.2558; // one over the sum of the trail's weights
const tvLag=.34;      // share of the trail that shows, matched to the earlier picture
@fragment fn present(@builtin(position) pos:vec4f)->@location(0) vec4f{
  var st=pos.xy/params.xy;
  let e=1./vec2f(textureDimensions(image));
  let tv=optic[2].x;
  var line=.5;
  if(tv>0.){
    let s=scan(st);
    if(s.z<0.){return vec4f(vec3f(0.),1.);}
    st=s.xy;line=s.z;
  }
  // Sky points already carry the lens response. Running a directional
  // edge filter across them makes isolated stars flash during a slow pan.
  // Screen-space grain also changes their brightness as they move.
  var sample=textureSampleLevel(image,clampS,st,0.);
  let shaded=sample.w<0.;
  sample.w=abs(sample.w);
  let point=sample.w>60000.;
  var c=sample.rgb;
  if(tv>0.){
    // The camera's narrow bandwidth and the soft monitor spot of the
    // scan converter: picture elements span about two lines across and
    // half a line down. Bright parts trail to the right, the lag seen in
    // the frames at ALSJ 109:25:30.
    let size=fill()/optic[2].z;
    let w=vec2f(size.x,0.);
    let h=vec2f(0.,.5*size.y);
    // Taps a whole element apart print a narrow bright edge once for each tap,
    // which showed as vertical stripes. Set them half an element apart and slide
    // the comb by a different part of that at every pixel: what is left is grain.
    let u=st+.5*w*(fract(52.982*fract(dot(pos.xy,vec2f(.06711056,.00583715))))-.5);
    c=.13*(img(u-h)+img(u+h));
    var trail=vec3f(0.);
    for(var i=-4;i<=4;i++){c+=.74*tvSpot[abs(i)]*img(u+.5*f32(i)*w);}
    for(var i=0;i<tvLagTaps;i++){trail+=img(u-(2.5+.5*f32(i))*w)*exp(-.25*f32(i));}
    c+=tvLag*max(vec3f(0.),trail*tvLagSum-c);
  }else if(params.z>.5&&!point){c=antialias(st,e);}
  // Aperture sampling is restricted to close work. Reject samples from
  // nearer surfaces so the tool silhouette and the rock remain distinct.
  if(optic[1].x>.001){
    let z=sample.w;
    let relative=abs(z-optic[1].y)/max(.001,optic[1].y);
    let far=smoothstep(.24,1.12,relative)*optic[1].x;
    if(far>.01){
      let radius=far*.012*vec2f(params.y/params.x,1.);
      var dv=vec2f(.924,.381);
      var accum=c;
      var total=1.;
      for(var i=1;i<=13;i++){
        let p=textureSampleLevel(image,clampS,st+dv*radius*sqrt(f32(i)/13.),0.);
        let allow=smoothstep(.13,.45,abs(abs(p.a)-optic[1].y)/max(.001,optic[1].y));
        accum+=allow*p.rgb;
        total+=allow;
        dv=mat2x2f(-.73737,.67549,-.67549,-.73737)*dv;
      }
      c=mix(c,accum/total,far)*(1.-.714*far*optic[1].z);
    }
  }
  let bloom=tap(st);
  // Only the light from all round is blocked in a corner. Sunlight has its own shadow.
  if(shaded&&optic[0].z>0.){c*=contact(st,sample.w);}
  let rad=dot(st-.5,st-.5);
  let exposure=params.w*mix(1.052,.708,smoothstep(.006,.52,rad));
  var scene=c+.254*bloom;
  if(optic[3].w>0.){scene=visor(st,scene,bloom);}
  var mapped=film(scene*exposure);
  let noise=fract(52.982*fract(dot(pos.xy,vec2f(.06711056,.00583715))))-.5;
  if(tv>0.){
    // Hard whites, a faint gap between scan lines and grain.
    // The converted picture never reaches black: shadow reads dark grey.
    let y=smoothstep(.04,.9,luma(mapped));
    let grey=(.13+.8*y)*(.88+.12*sin(3.14159*line))+noise*.06;
    mapped=mix(mapped,vec3f(grey),tv);
  }
  return vec4f(mapped+select(noise*.0086,0.,point&&tv==0.),1.);
}

struct AirSample {
  @builtin(position) pos:vec4f,
  @location(0) uv:vec2f,
}
@vertex fn grid(@builtin(vertex_index) i:u32)->AirSample{
  let p=vec2f(select(-1.,3.,i==1u),select(-1.,3.,i==2u));
  return AirSample(vec4f(p,0.,1.),p*vec2f(.5,-.5)+.5);
}
@fragment fn atmosphere(sample:AirSample)->@location(0) vec4f{
  return vec4f(img(sample.uv),60000.);
}
