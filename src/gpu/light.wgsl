// Fill light on the Moon. There is no sky: a face turned up sees black space, raised
// ground at the horizon and nearby sunlit hardware, all lit by the Sun and all grey.
// The downward end is the soil's return as set for the photographs in surface.wgsl.
const lunarGroundFill=vec3f(.063,.051,.045);
// Estimate: a tenth of the light of open sunlit ground, in the colour of that ground
// (sunlight of lunarDirect times soilAlbedo, normalised to green).
const lunarUpFill=vec3f(.0131,.0125,.0113);
// Full Earth seen from the Moon against the Sun's irradiance: geometric albedo .434
// (remembered value, source not opened) times (6371 km / 384400 km)^2. The tint is an
// estimate for sea and cloud.
const earthshineShare=1.19e-4;
const earthshineTint=vec3f(1.05,1.45,1.95);
fn lunarFill(n:vec3f)->vec3f{
  let phase=.5-.5*dot(g.earth.xyz,g.sun.xyz);
  return mix(lunarGroundFill,lunarUpFill,n.y*.5+.5)+
    earthshineTint*(earthshineShare*phase*g.sun.w*sat(dot(n,g.earth.xyz)));
}

// Contact shading may only darken light that arrives from all round. Every shader adds that
// part to veil. Where it is most of the colour the depth in alpha turns negative, which costs
// no second attachment: on a tiled GPU a wider 4x pixel means smaller tiles for every mesh.
var<private> veil:vec3f;
const reflectionShade=.5; // a mirror image is blocked over a narrower cone than diffuse light
fn lit(color:vec4f)->vec4f{
  let weights=vec3f(.299,.587,.114);
  let shaded=dot(veil,weights)>.5*dot(color.rgb,weights);
  return vec4f(color.rgb,select(color.a,-color.a,shaded));
}

// Light inside Columbia, Eagle and the White Room, baked by scripts/bake-light.mjs and
// packed by rooms.ts. Everything is read in the vertex stage. An assembly fixed in its room
// has light of its own at every vertex, with more vertices where a shadow edge falls. The
// crew, their hands and all that moves take theirs from the room's grid. The people's own
// shadow is worked out here from the capsules of their limbs.
@group(1) @binding(23) var<storage,read> baked:array<u32>;
const roomWords=44u;       // per room, see roomLight.ts
const roomStart=4u;
const bodyStart=92u;       // two rooms, then the limbs, eight words each
const bakedMark=-7.;       // in more.y of an instance that has light of its own
const lumaRange=16./65535.;
const lumaFloor=-12.;
const chromaScale=2.5/255.;
fn bakedF(i:u32)->f32{return bitcast<f32>(baked[i]);}
fn bakedV(i:u32)->vec3f{return vec3f(bakedF(i),bakedF(i+1u),bakedF(i+2u));}
struct RoomSample{flood:vec3f,directed:f32,dir:vec3f,panel:f32,sky:f32,valid:f32}
fn unpackLight(i:u32)->RoomSample{
  let a=baked[i];let b=baked[i+1u];let c=baked[i+2u];
  let level=a&65535u;
  let luma=select(0.,exp2(f32(level)*lumaRange+lumaFloor),level>0u);
  let r=f32((a>>16u)&255u)*chromaScale;let bl=f32(a>>24u)*chromaScale;
  let rgb=luma*vec3f(r,max(0.,(1.-.299*r-.114*bl)/.587),bl);
  let q=vec2f(f32(b&255u),f32((b>>8u)&255u))/127.5-1.;
  var d=vec3f(q,1.-abs(q.x)-abs(q.y));
  let t=max(-d.z,0.);
  d=vec3f(d.xy-t*sign(d.xy),d.z);
  return RoomSample(rgb,f32((b>>16u)&255u)/255.,normalize(d),sqr(f32(b>>24u)/255.),sqr(f32(c&255u)/255.),f32((c>>8u)&255u)/255.);
}
struct Indoor{light:vec3f,weight:f32,toward:vec3f}
const lumaWeights=vec3f(.299,.587,.114);
// None of this is needed out of view. The margin is longer than any edge that the bake left
// and than those of the crew and their equipment.
const viewMargin=.4;       // m
fn outOfView(p:vec3f)->bool{
  let clip=g.vp*vec4f(p,1.);
  let focal=1./g.forward.w;
  let room=max(clip.w,0.)+viewMargin*(1.+vec2f(focal/g.right.w,focal));
  return clip.w<-viewMargin||any(abs(clip.xy)>room);
}
// How much of the light at p from around `dir` the crew's limbs keep out. The lamps are
// long tubes, so the shadow of a limb softens quickly with distance.
const limbReach=9.5;       // radii of a limb, beyond which it hides under one part in a hundred
const lampSpread=.34;      // tangent of the half width of a lamp seen from a couch
fn crewShade(p:vec3f,n:vec3f,dir:vec3f)->vec2f{
  let count=baked[2];
  var lamp=1.;
  var open=1.;
  // The far side of a part is not seen. The margin leaves room for rounded edges.
  let eye=g.eye.xyz-p;
  if(dot(n,eye)<-.35*length(eye)){return vec2f(1.);}
  for(var i=0u;i<count;i++){
    let at=bodyStart+8u*i;
    // First the ball round the limb: most limbs are too far away to matter.
    let c=bakedV(at)-p;let ball=bakedF(at+3u);let r=bakedF(at+7u);
    let c2=dot(c,c);
    let reach=ball+limbReach*r;
    if(c2>reach*reach){continue;}
    let half=bakedV(at+4u);let a=c-half;let ab=2.*half;
    // Nearest point of the limb to p, for the light from all round.
    let s=clamp(-dot(a,ab)/max(1.e-5,dot(ab,ab)),0.,1.);
    let near=a+s*ab;
    let d2=max(dot(near,near),r*r);
    if(d2>r*r*limbReach*limbReach){continue;}
    let d=sqrt(d2);
    open*=1.-sat(.3+.7*dot(near,n)/d)*(r*r/d2)*.85;
    // The ray towards the lamp may pass clear of that ball.
    let ahead=dot(c,dir);
    let wide=ball+max(.01,(ahead+ball)*lampSpread);
    if(ahead<-ball||c2-ahead*ahead>wide*wide){continue;}
    // Nearest approach of the ray to the limb's axis.
    let along=dot(ab,dir);
    let across=max(1.e-5,dot(ab,ab)-along*along);
    let u=clamp((along*dot(a,dir)-dot(a,ab))/across,0.,1.);
    let q=a+u*ab;
    let t=dot(q,dir);
    if(t<=0.){continue;}
    let miss=length(q-t*dir);
    let soft=max(.01,t*lampSpread);
    lamp*=1.-smoothstep(r+soft,max(0.,r-soft),miss)*min(1.,r/soft*1.2)*smoothstep(0.,r*.6,t);
  }
  return vec2f(lamp,open);
}
fn roomLight(room:u32,s:RoomSample,nr:vec3f)->vec3f{
  let q=roomStart+roomWords*room;
  let panel=s.panel*(.55+.45*dot(nr,bakedV(q+28u)));
  let sky=s.sky*(.6+.4*dot(nr,bakedV(q+36u)));
  return s.flood*bakedV(q+20u)+panel*bakedV(q+24u)+sky*bakedV(q+32u);
}
fn indoors(id:u32,vid:u32,p:vec3f,n:vec3f)->Indoor{
  var res=Indoor(vec3f(0.),0.,vec3f(0.,1.,0.));
  let count=baked[0];
  if(count==0u||f32(baked[1])!=g.geo.x){return res;}
  if(outOfView(p)){return Indoor(vec3f(0.),1.,vec3f(0.));}
  let more=objects[id].more;
  if(more.y==bakedMark){
    let room=u32(more.z);
    let s=unpackLight(u32(more.w)+3u*vid);
    let m=objects[id].world;
    let dir=mat3x3f(m[0].xyz,m[1].xyz,m[2].xyz)*s.dir;
    let q=roomStart+roomWords*room;
    let nr=vec3f(dot(bakedV(q),n),dot(bakedV(q+4u),n),dot(bakedV(q+8u),n));
    let flood=dot(s.flood*bakedV(q+20u),lumaWeights);
    var total=roomLight(room,s,nr);
    let shade=crewShade(p,n,dir);
    let lamps=s.directed*sat(flood/max(1.e-6,dot(total,lumaWeights)));
    total*=mix(shade.y,shade.x,lamps);
    return Indoor(total+bakedV(q+40u)*shade.y,1.,dir*lamps);
  }
  for(var k=0u;k<count;k++){
    let room=(k+baked[3])%count; // a cabin inside another room's box comes first
    let q=roomStart+roomWords*room;
    let w=vec4f(p,1.);
    let r=vec3f(dot(vec4f(bakedV(q),bakedF(q+3u)),w),dot(vec4f(bakedV(q+4u),bakedF(q+7u)),w),dot(vec4f(bakedV(q+8u),bakedF(q+11u)),w));
    let size=vec3f(f32(baked[q+16u]),f32(baked[q+17u]),f32(baked[q+18u]));
    let grid=(r-bakedV(q+12u))/bakedF(q+15u);
    let edge=min(grid,size-1.-grid)*bakedF(q+15u);
    let inside=smoothstep(0.,bakedF(q+23u),min(edge.x,min(edge.y,edge.z)));
    if(inside<=0.){continue;}
    let nr=vec3f(dot(bakedV(q),n),dot(bakedV(q+4u),n),dot(bakedV(q+8u),n));
    let base=min(floor(max(grid,vec3f(0.))),size-2.);
    let f=clamp(grid-base,vec3f(0.),vec3f(1.));
    let start=baked[q+19u];
    var light=vec3f(0.);var toward=vec3f(0.);var valid=0.;
    for(var k=0u;k<8u;k++){
      let o=vec3u(k&1u,(k>>1u)&1u,k>>2u);
      let c=vec3u(base)+o;
      let pick=mix(1.-f,f,vec3f(o));
      let share=pick.x*pick.y*pick.z;
      if(share<=.0005){continue;}
      let s=unpackLight(start+3u*(c.x+u32(size.x)*(c.y+u32(size.y)*c.z)));
      let v=2.*s.directed*s.dir;
      var lit=s;
      lit.flood*=max(.06,1.+dot(v,nr));
      light+=share*roomLight(room,lit,nr);
      toward+=share*dot(s.flood*bakedV(q+20u),lumaWeights)*v;
      valid+=share*s.valid;
    }
    // Back to the frame of the scene.
    let world=toward.x*bakedV(q)+toward.y*bakedV(q+4u)+toward.z*bakedV(q+8u);
    let weight=(1.-res.weight)*inside*smoothstep(0.,.35,valid);
    res.light+=weight*(light+bakedV(q+40u));
    res.toward+=weight*.5*world/max(1.e-6,dot(light,lumaWeights));
    res.weight+=weight;
  }
  let l=length(res.toward);
  if(l>.95){res.toward*=.95/l;}
  return res;
}

// How a finish turns matte light: by `broad`, and by its finest grain only as far as each colour keeps it.
struct Matte{broad:vec3f,keeps:vec3f}
// Shade a surface from the room's light. n0 is the surface as it was baked, n the same
// with the grain of its finish: the part that comes from the lamps follows n.
fn indoorShade(light:vec3f,toward:vec3f,n:vec3f,n0:vec3f,matte:Matte,v:vec3f,diffuse:vec3f,f0:vec3f,rough:f32,ray:vec3f)->vec3f{
  let share=length(toward);
  let l=toward/max(.0001,share);
  // The baked light already holds the angle of the smooth surface. Add only what the grain
  // changes, which stays small where the surface is edge-on to the lamps or turned away.
  let facing=max(.35,dot(n0,l));
  let grain=mix(vec3f(dot(matte.broad,l)),vec3f(dot(n,l)),matte.keeps);
  let lobe=clamp(1.+share*(grain-dot(n0,l))/facing,vec3f(0.),vec3f(1.8));
  let nv=max(.02,abs(dot(n,v)));
  let nl=sat(dot(n,l));
  // A lamp is a long tube close by: its image is never sharper than this.
  let a=max(.16,rough*rough);
  let h=normalize(v+l);
  let nh=sat(dot(n,h));
  let D=a*a/max(.00001,sqr(nh*nh*(a*a-1.)+1.));
  let kG=sqr(rough+1.)/8.;
  let vis=.25/max(.002,mix(nl,1.,kG)*mix(nv,1.,kG));
  let glint=(f0+(1.-f0)*pow5(1.-sat(dot(v,h))))*D*vis*nl*share/facing;
  let mirror=f0+(max(vec3f(1.-rough),f0)-f0)*pow5(1.-nv);
  return light*(diffuse*lobe+min(glint,vec3f(4.)))+ray*mirror;
}

// What a room shows in its shiny surfaces: roomCube.ts takes the picture from the middle of
// the room, and the ray is carried to the walls first so that the image sits where they are.
// Without a picture the light at the point itself stands in for it.
const roomLayer=2;        // third cube of the array
const roomLevels=5.;
fn roomMirror(pos:vec3f,ray:vec3f,rough:f32,light:vec3f)->vec3f{
  if(g.env.w<0.||f32(baked[1])!=g.geo.x){return light;} // no picture within a picture
  for(var room=0u;room<baked[0];room++){
    let q=roomStart+roomWords*room;
    if(bakedF(q+27u)<.5){continue;}
    let w=vec4f(pos,1.);
    let p=vec3f(dot(vec4f(bakedV(q),bakedF(q+3u)),w),dot(vec4f(bakedV(q+4u),bakedF(q+7u)),w),dot(vec4f(bakedV(q+8u),bakedF(q+11u)),w));
    let d=vec3f(dot(bakedV(q),ray),dot(bakedV(q+4u),ray),dot(bakedV(q+8u),ray));
    let half=.5*bakedF(q+15u)*(vec3f(f32(baked[q+16u]),f32(baked[q+17u]),f32(baked[q+18u]))-1.);
    let origin=p-bakedV(q+12u)-half;
    if(any(abs(origin)>half)){continue;}
    let safe=select(d,vec3f(1.e-5),abs(d)<vec3f(1.e-5));
    let far=max((half-origin)/safe,(-half-origin)/safe);
    let seen=origin+d*min(far.x,min(far.y,far.z));
    let image=textureSampleLevel(envMap,linearS,seen*vec3f(1.,1.,-1.),roomLayer,sqrt(rough)*roomLevels).rgb;
    return mix(image,light,smoothstep(.6,.95,rough));
  }
  return light;
}

// Light from the room, then direct sunlight through Columbia's windows.
fn roomShade(in:Varyings,n:vec3f,matte:Matte,v:vec3f,k:i32,scene:f32,diffuse:vec3f,f0:vec3f,rough:f32)->mat2x3f{
  let weight=max(.01,in.indoor.w);
  let light=in.indoor.rgb/weight;
  let room=indoorShade(light,in.toward/weight,n,normalize(in.nor),matte,v,diffuse,f0,rough,roomMirror(in.pos,reflect(-v,n),rough,light));
  if(scene!=6.){return mat2x3f(room,vec3f(0.));}
  var sun=cabinSun(in.pos,n,v,diffuse,f0,rough);
  if(k==72){sun+=vec3f(.58,.37,.064)*(.21+.58*g.systems.y+.21*g.sun.w);} // the lit edge of the sight
  return mat2x3f(room,sun);
}
