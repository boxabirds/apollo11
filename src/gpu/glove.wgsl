// 22 rigid transforms in the XYZ cloth stream. Each vertex can belong
// to two adjacent segments. Depth, colour, picking and visor reflections
// all use the same articulated hand.
fn handBone(i:u32)->mat4x3f {
  return mat4x3f(
    vec3f(fabric[i],fabric[i+1],fabric[i+2]),
    vec3f(fabric[i+3],fabric[i+4],fabric[i+5]),
    vec3f(fabric[i+6],fabric[i+7],fabric[i+8]),
    vec3f(fabric[i+9],fabric[i+10],fabric[i+11]));
}
fn gloveSkin(offset:f32,packed:f32)->mat4x3f{
  let code=u32(round(packed*65535.));
  let a=u32(offset)*3u+(code>>11u)*12u;
  let u=f32(code&2047u)/2048.;
  let m=handBone(a);
  if(u==0.){return m;}
  return m*(1.-u)+handBone(a+12u)*u;
}
fn cuffPrint(p:vec3f,px:f32,start:u32)->f32{
  let st=vec2f(1.-((p.y+.018)/.148-.105)/.784,(atan2(p.x,p.z)+2.23)/1.33);
  let q=(st-vec2f(.045,.074))*vec2f(32./.91,12./.852);
  if(any(q<vec2f(0.))||any(q>=vec2f(32.,12.))){return 0.;}
  let glyph=u32(fabric[start*3u+264u+u32(q.y)*32u+u32(q.x)]);
  let cell=fract(q)*vec2f(5.8,10.);
  let index=vec2u(cell);
  if(index.x>=4u||index.y>=6u){return 0.;}
  let bit=23u-(index.y*4u+index.x);
  return f32((glyph>>bit)&1u)*(1.-smoothstep(.00031,.00086,px));
}
// Dry lunar soil rubbed thin over the fingertips, an estimate: soil near .12
// reflectance, with the silicone showing between the grains.
const gloveSoil=vec3f(.31,.295,.275);
struct GloveMaterial {
  normal:vec3f, color:vec3f, roughness:f32, metal:f32
}
fn gloveFinish(kind:i32,p:vec3f,px:f32,n:vec3f,base:vec3f,prop:vec3f,shade:f32)->GloveMaterial {
  let rubber=kind==64;
  let chromel=kind==63;
  var color=base*shade;
  var roughness=select(.788,select(.51,.62,rubber),chromel||rubber);
  var metal=select(0.,.487,chromel);
  var normal=n;
  if(px<.003){
    let warp=vec2f(p.x+.77*p.z,p.y-.39*p.x+.096*p.z);
    let grainSize=1.-smoothstep(.00029,.0012,px);
    let blot=grain(warp*258.).rgb-.5;
    let fine=grain(warp*1876.).rgb-.5;
    let weave=sin(warp*vec2f(8740.,7650.)+.73*blot.xy);
    let bump=(fine+.29*vec3f(weave,weave.x*weave.y))*grainSize;
    normal=normalize(n+(bump+.41*blot)*select(.21,.059,rubber));
    color*=1.+select(.101,.032,rubber)*(.54*blot.r+bump.g);
    if(rubber){
      // Soil works into blue silicone in patches, and handling dulls it there.
      let soiled=smoothstep(-.18,.3,blot.g+.6*(grain(warp*71.).r-.5));
      color=mix(color,gloveSoil,.5*soiled);
      roughness+=.16*soiled;
    }
    if(chromel){
      // Silicone dispersion covers the gripping face, with more exposed
      // metallic weave on the back and thumb web.
      let coating=smoothstep(.008,.037,p.z);
      roughness=.552+.167*coating+.062*bump.r;
      metal*=1.-coating*.74;
      color*=1.-coating*.118;
    }
    if(kind==66&&prop.y<104.&&px<.00086){
      let ink=cuffPrint(p,px,u32(prop.z));
      let tint=select(vec3f(.18,.16,.14),vec3f(.54,.093,.081),prop.y>103.);
      color=mix(color,tint,ink);
    }
  }
  return GloveMaterial(normal,color,roughness,metal);
}

