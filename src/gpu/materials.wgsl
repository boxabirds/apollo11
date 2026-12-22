// Made finishes, codes 110 to 139 of models/kit.mjs. One call from surface.wgsl.
//
// Every dimension is the real one, in metres of the mesh. A pattern is drawn
// only while a pixel covers less than about half its pitch. Past that it
// fades to its mean, and the slopes that went with it widen the highlight
// (Toksvig), so nothing sparkles in motion or turns to noise far away.
//
// Crew equipment has a shader of its own, which leaves out the walls, ducts and
// dials. suitCodes in geometry.ts lists the finishes it keeps.
//
// Light comes back from a rough surface by its reflectance, so the colours in
// kit.mjs are albedos. Roughness, relief and pitch are estimates from handling
// such materials and from the photographs named beside each finish.
const madeFirst=110;
const madeLast=139;
const madeEnamel=110;      // smooth sprayed enamel on sheet metal
const madeWorn=111;        // the same, rubbed to metal on its edges
const madeWrinkle=112;     // wrinkle varnish on instrument cases
const madeAnodised=113;
const madeMachined=114;    // bare milled or drawn metal
const madeSpun=115;        // sheet spun on a lathe about local Y
const madeBlasted=116;     // bead-blasted or cast metal
const madePolished=117;    // plated or buffed, handled
const madeBeta=118;        // Beta cloth, Teflon-coated glass yarn
const madeArmalon=119;     // Teflon-impregnated glass cloth of the couches
const madeWebbing=120;     // woven strap
const madeRubber=121;      // black moulded rubber
const madeSilicone=122;    // blue silicone of the overshoes and fingertips
const madeVinyl=123;       // grained upholstery vinyl
const madePlastic=124;     // moulded phenolic or nylon
const madeGlassCloth=125;  // laminate whose weave shows through the resin
const madePerforated=126;  // the same, drilled in rows
const madeFibreglass=127;  // gel-coated moulding
const madeDuct=128;        // cloth-covered flexible duct
const madeDial=129;        // printed gauge face
const madeTread=130;       // painted floor plate
const madeVelcro=131;
const madeCabinPanel=132;  // enamelled sheets screwed to a frame, spacecraft scale
const madeRoomPanel=133;   // the same, building scale

// m per pixel beyond which no pattern is worked out: paint has only faint smears
// about 9 cm across, while seams, screws, weaves and wear carry further.
const madeDrawn=vec2f(.004,.02);
const madeWave=2.;         // slope of the waviness, for one unit of noise about its mean
const madeSmear=vec2f(11.,43.); // cells per metre of handling marks, 9 and 2 cm
const madeToksvig=2.;      // GGX alpha squared for one unit of slope variance
const madeEdge=vec2f(45.,160.); // 1/m, curvature at which wear starts and is complete
const madeEdgeSeen=.0024;  // m per pixel at which worn edges are no longer drawn
const madeCoil=.027;       // m between turns of the duct's wire, estimate from S69-35316
const madeVelcroTint=vec3f(.75,.73,.67);
// The drilled liner of AS11-36-5390 has its holes in bands of a few rows: pitch
// and radius of the holes, then depth and spacing of the bands. Metres, estimates.
const madeHole=vec4f(.0085,.0011,.076,.36);

// Sheets of a panelled wall. Photographs S75-22747 (command module trainer) and
// S69-25884 (White Room) show the seams and the rows of screws. The pitches
// are estimates from them, not a survey of any wall.
struct Sheets{
  size:vec2f,  // m, one sheet
  pitch:f32,   // m, between screws
  inset:f32,   // m, seam to screw
  head:f32,    // m, radius of a screw
  gap:f32,     // m, half width of the seam
}
const cabinSheets=Sheets(vec2f(.43,.31),.082,.011,.0042,.0007);
const roomSheets=Sheets(vec2f(1.17,.89),.148,.021,.0055,.0011);
const madeCut=.3;    // of a sheet's width, the spread in where it ends
const madeDrill=.005; // m, spread in where a screw sits
const madePatch=vec2f(.026,.0125); // m, half size of a Velcro patch
struct Seams{
  groove:f32,  // coverage of the open seam
  head:f32,    // coverage of screw heads
  slot:f32,
  patchwork:f32, // coverage of Velcro
  tilt:vec2f,  // slope of the sheet's rolled edge and the heads
}
fn madeSeams(uv:vec2f,s:Sheets,foot:f32,patched:bool)->Seams{
  var o:Seams;
  let row=floor(uv.y/s.size.y);
  // Joints are staggered from one row to the next.
  let q=vec2f(uv.x+s.size.x*.5*hash12(vec2f(row,3.7)),uv.y);
  // Sheets were cut to fit, so no two are quite the same width.
  let u=q.x/s.size.x;
  let joint=floor(u+.5);
  let column=joint-select(0.,1.,u<joint+madeCut*(hash12(vec2f(joint,row))-.5));
  let id=vec2f(column,row);
  let ends=vec2f(column,column+1.)+madeCut*(vec2f(hash12(id),hash12(id+vec2f(1.,0.)))-.5);
  let size=vec2f((ends.y-ends.x)*s.size.x,s.size.y);
  let at=vec2f(q.x-.5*(ends.x+ends.y)*s.size.x,q.y-(row+.5)*s.size.y);
  let d=.5*size-abs(at);
  let side=min(d.x,d.y);
  let aa=max(foot,.00015);
  if(patched&&hash12(id+vec2f(11.,5.))<.3){
    let spot=(vec2f(hash12(id+2.1),hash12(id+8.4))-.5)*.5*s.size;
    let e=abs(at-spot)-madePatch;
    o.patchwork=1.-smoothstep(-.5*aa,.5*aa,max(e.x,e.y));
  }
  // Seam and screws keep to a narrow border.
  if(side<s.inset+2.*s.head+aa){
    // A seam narrower than the pixel keeps its share of the pixel's light.
    // Paint and filler close much of it, more on some edges than on others.
    let open=mix(.3,1.,hash12(id*3.1+vec2f(select(0.,1.,d.x<d.y),sign(at.x+at.y))));
    o.groove=(1.-smoothstep(s.gap-.5*aa,s.gap+.5*aa,side))*min(1.,2.*s.gap/aa)*open;
    let rolled=exp(-side/(3.*s.gap))*min(1.,3.*s.gap/aa);
    o.tilt=select(vec2f(0.,sign(at.y)),vec2f(sign(at.x),0.),d.x<d.y)*rolled*.35;
    let seen=1.-smoothstep(.5*s.head,1.6*s.head,foot);
    if(seen>0.){
      // Screws follow all four edges, evenly between the corners.
      let run=select(at.x,at.y,d.x<d.y);
      let span=select(size.x,size.y,d.x<d.y)-2.*s.inset;
      let count=max(1.,round(span/s.pitch));
      let step=span/count;
      let n=clamp(round((run+.5*span)/step),0.,count);
      // Drilled by hand, a few millimetres off the line. Two edges share the
      // screw in their corner, so it has to be the same one from either side.
      let corner=n==0.||n==count;
      let key=select(vec2f(n,sign(at.x-at.y)),vec2f(40.+sign(at.x),sign(at.y)),corner);
      let off=select(madeDrill*(vec2f(hash12(id*5.7+key),hash12(id*2.9-key))-.5),vec2f(0.),corner);
      let rel=vec2f(run+.5*span-n*step,side-s.inset)+off;
      let r=length(rel);
      // The same offset in the sheet's own axes
      let out=select(vec2f(rel.x,-rel.y*sign(at.y)),vec2f(-rel.y*sign(at.x),rel.x),d.x<d.y);
      o.head=(1.-smoothstep(s.head-.5*aa,s.head+.5*aa,r))*seen;
      let turn=hash12(id*7.3+key)*TAU;
      let cut=abs(out.x*cos(turn)+out.y*sin(turn));
      o.slot=(1.-smoothstep(.0006-.5*aa,.0006+.5*aa,cut))*select(0.,1.,r<.86*s.head)*min(1.,.0012/aa);
      let ringed=exp(-sqr((r-s.head)/(.35*s.head)))*seen;
      o.tilt+=out*(-.3*ringed/max(r,.0002));
    }
  }
  return o;
}

struct Made{
  n:vec3f,color:vec3f,rough:f32,metallic:f32,spec:f32,ao:f32
}
// What sets one finish apart from another.
struct Coat{
  rough:f32,
  metallic:f32,
  spec:f32,
  smear:f32,   // change of roughness from handling
  tone:f32,    // change of colour, over the same marks
  wave:f32,    // slope of the slow waviness
  cells:f32,   // per metre, the fine relief
  slope:f32,   // of the fine relief
  weave:vec2f, // yarns per metre, zero where nothing is woven
  yarn:f32,    // slope of the yarns
}
// One row to a finish, in three words: rough, metallic, spec, smear; tone, wave,
// slope, yarn; then cells per metre and half the yarns per metre each way.
// A constant table, not a switch returning the struct: in the fragment stage that
// took the first walk's main pass from 2.5 to 41 ms on an M5 Max.
const madeCoatA=vec4f(1.,1.,20.,4.);
const madeCoatB=vec4f(4.,8.,1.,1.);
// Read by the pixel: a varying to carry the row cost every pixel of the walk on an M2.
const madeRows=array<vec3u,30>( // in the order of the codes, from madeFirst
  vec3u(pack4x8unorm(vec4f(.37,0.,.04,.11)*madeCoatA),pack4x8unorm(vec4f(.035,.007,.032,0.)*madeCoatB),950u), // enamel
  vec3u(pack4x8unorm(vec4f(.4,0.,.04,.12)*madeCoatA),pack4x8unorm(vec4f(.05,.006,.05,0.)*madeCoatB),1100u), // worn
  vec3u(pack4x8unorm(vec4f(.52,0.,.04,.08)*madeCoatA),pack4x8unorm(vec4f(.06,.003,.3,0.)*madeCoatB),1700u), // wrinkle
  vec3u(pack4x8unorm(vec4f(.46,.4,.04,.08)*madeCoatA),pack4x8unorm(vec4f(.05,.003,.06,0.)*madeCoatB),2600u), // anodised
  vec3u(pack4x8unorm(vec4f(.33,.9,.04,.1)*madeCoatA),pack4x8unorm(vec4f(.07,.004,.03,0.)*madeCoatB),2300u), // machined
  vec3u(pack4x8unorm(vec4f(.27,.93,.04,.09)*madeCoatA),pack4x8unorm(vec4f(.06,.01,.03,0.)*madeCoatB),2300u), // spun
  vec3u(pack4x8unorm(vec4f(.53,.72,.04,.09)*madeCoatA),pack4x8unorm(vec4f(.09,.008,.12,0.)*madeCoatB),1900u), // blasted
  vec3u(pack4x8unorm(vec4f(.17,.93,.04,.13)*madeCoatA),pack4x8unorm(vec4f(.05,.003,.012,0.)*madeCoatB),2600u), // polished
  vec3u(pack4x8unorm(vec4f(.7,0.,.036,.07)*madeCoatA),pack4x8unorm(vec4f(.05,.07,.11,.24)*madeCoatB),190u|(825u<<12u)|(825u<<22u)), // beta
  vec3u(pack4x8unorm(vec4f(.5,0.,.034,.13)*madeCoatA),pack4x8unorm(vec4f(.1,.05,.05,.17)*madeCoatB),130u|(360u<<12u)|(360u<<22u)), // armalon
  vec3u(pack4x8unorm(vec4f(.66,0.,.038,.05)*madeCoatA),pack4x8unorm(vec4f(.1,.03,.08,.32)*madeCoatB),260u|(280u<<12u)|(575u<<22u)), // webbing
  vec3u(pack4x8unorm(vec4f(.74,0.,.034,.13)*madeCoatA),pack4x8unorm(vec4f(.2,.012,.09,0.)*madeCoatB),1500u), // rubber
  vec3u(pack4x8unorm(vec4f(.6,0.,.034,.12)*madeCoatA),pack4x8unorm(vec4f(.16,.02,.08,0.)*madeCoatB),1300u), // silicone
  vec3u(pack4x8unorm(vec4f(.47,0.,.04,.12)*madeCoatA),pack4x8unorm(vec4f(.08,.03,.17,0.)*madeCoatB),760u), // vinyl
  vec3u(pack4x8unorm(vec4f(.39,0.,.043,.1)*madeCoatA),pack4x8unorm(vec4f(.05,.002,.05,0.)*madeCoatB),2900u), // plastic
  vec3u(pack4x8unorm(vec4f(.47,0.,.04,.1)*madeCoatA),pack4x8unorm(vec4f(.07,.012,.02,.07)*madeCoatB),240u|(450u<<12u)|(450u<<22u)), // glasscloth
  vec3u(pack4x8unorm(vec4f(.47,0.,.04,.1)*madeCoatA),pack4x8unorm(vec4f(.07,.012,.02,.07)*madeCoatB),240u|(450u<<12u)|(450u<<22u)), // perforated
  vec3u(pack4x8unorm(vec4f(.35,0.,.042,.1)*madeCoatA),pack4x8unorm(vec4f(.05,.012,.025,0.)*madeCoatB),420u), // fibreglass
  vec3u(pack4x8unorm(vec4f(.72,0.,.03,.05)*madeCoatA),pack4x8unorm(vec4f(.09,.1,.08,0.)*madeCoatB),95u), // duct
  vec3u(pack4x8unorm(vec4f(.42,0.,.04,.05)*madeCoatA),pack4x8unorm(vec4f(.03,0.,.02,0.)*madeCoatB),1800u), // dial
  vec3u(pack4x8unorm(vec4f(.58,0.,.034,.15)*madeCoatA),pack4x8unorm(vec4f(.16,.006,.2,0.)*madeCoatB),850u), // tread
  vec3u(pack4x8unorm(vec4f(.9,0.,.02,.02)*madeCoatA),pack4x8unorm(vec4f(.12,.02,.55,0.)*madeCoatB),1100u), // velcro
  vec3u(pack4x8unorm(vec4f(.37,0.,.04,.11)*madeCoatA),pack4x8unorm(vec4f(.035,.007,.032,0.)*madeCoatB),950u), // cabinpanel
  vec3u(pack4x8unorm(vec4f(.37,0.,.04,.11)*madeCoatA),pack4x8unorm(vec4f(.035,.007,.032,0.)*madeCoatB),950u), // roompanel
  vec3u(pack4x8unorm(vec4f(.37,0.,.04,.11)*madeCoatA),pack4x8unorm(vec4f(.035,.007,.032,0.)*madeCoatB),950u), // unused
  vec3u(pack4x8unorm(vec4f(.37,0.,.04,.11)*madeCoatA),pack4x8unorm(vec4f(.035,.007,.032,0.)*madeCoatB),950u), // unused
  vec3u(pack4x8unorm(vec4f(.37,0.,.04,.11)*madeCoatA),pack4x8unorm(vec4f(.035,.007,.032,0.)*madeCoatB),950u), // unused
  vec3u(pack4x8unorm(vec4f(.37,0.,.04,.11)*madeCoatA),pack4x8unorm(vec4f(.035,.007,.032,0.)*madeCoatB),950u), // unused
  vec3u(pack4x8unorm(vec4f(.37,0.,.04,.11)*madeCoatA),pack4x8unorm(vec4f(.035,.007,.032,0.)*madeCoatB),950u), // unused
  vec3u(pack4x8unorm(vec4f(.37,0.,.04,.11)*madeCoatA),pack4x8unorm(vec4f(.035,.007,.032,0.)*madeCoatB),950u), // unused
);
fn madeCoat(c:vec3u)->Coat{
  let a=unpack4x8unorm(c.x)/madeCoatA;
  let b=unpack4x8unorm(c.y)/madeCoatB;
  return Coat(a.x,a.y,a.z,a.w,b.x,b.y,f32(c.z&4095u),b.z,2.*vec2f(f32((c.z>>12u)&1023u),f32(c.z>>22u)),b.w);
}
fn madeWears(k:i32)->bool{return k==madeWorn||k==madeTread||k==madeRubber||k==madeSilicone;}
// How much of a pattern survives, by the cells a pixel covers.
fn madeSeen(cells:f32,foot:f32)->f32{return 1.-smoothstep(.22,.62,cells*foot);}
// Height and its slope from one fetch. Heights at the four corners of a cell
// are joined by the usual smooth step, whose derivative is exact.
fn madeRelief(q:vec2f)->vec3f{
  let cell=floor(q);
  let x=q-cell;
  let t=textureGather(0,noiseMap,repeatS,(cell+1.)/256.);
  let f=x*x*(3.-2.*x);
  let d=6.*x*(1.-x);
  let low=mix(t.w,t.z,f.x);
  let high=mix(t.x,t.y,f.x);
  let across=mix(t.z-t.w,t.y-t.x,f.y);
  return vec3f(mix(low,high,f.y)-.5,across*d.x,(high-low)*d.y);
}
// Marks round a dial with no figures on it: the photographs of the White Room
// show the instruments but nothing legible on their faces.
fn madeDialMarks(p:vec3f,foot:f32)->f32{
  let q=p.zy/.408;                       // models/ingress.mjs, dialFace
  let r=length(q);
  let turn=atan2(q.x,q.y)/TAU;
  let sweep=1.-step(.375,abs(turn));     // 270 degrees, open at the foot
  let aa=max(foot/.408,.004);
  let near=abs(fract(turn*40.+.5)-.5)/40.*TAU*r;
  let fifth=abs(fract(turn*8.+.5)-.5)/8.*TAU*r;
  let fine=(1.-smoothstep(.007-aa,.007+aa,near))*smoothstep(.79-aa,.79+aa,r);
  let bold=(1.-smoothstep(.015-aa,.015+aa,fifth))*smoothstep(.69-aa,.69+aa,r);
  let arc=1.-smoothstep(.006-aa,.006+aa,abs(r-.9));
  return max(max(fine,bold)*(1.-smoothstep(.9-aa,.9+aa,r)),arc)*sweep;
}
// Coverage of the holes in the drilled liner.
fn madeDrilled(uv:vec2f,foot:f32)->f32{
  let q=uv/madeHole.x;
  let r=length(fract(q)-.5)*madeHole.x;
  let aa=max(foot,.0002);
  let area=PI*sqr(madeHole.y/madeHole.x);
  // Whole rows only, so that no band ends in half a hole.
  let row=(floor(q.y)+.5)*madeHole.x;
  let band=select(0.,1.,fract(row/madeHole.w)*madeHole.w<madeHole.z);
  return band*mix(area,1.-smoothstep(madeHole.y-aa,madeHole.y+aa,r),madeSeen(1./madeHole.x,foot));
}
// `bend` is how fast the drawn normal turns along the surface, in 1/m and
// positive on an outside edge. `h` is halfway between the eye and the Sun.
fn madeFinish(k:i32,p:vec3f,instance:u32,n0:vec3f,base:vec3f,foot:f32,bend:f32,h:vec3f)->Made{
  let c=madeCoat(madeRows[k-madeFirst]);
  var o=Made(n0,base,c.rough,c.metallic,c.spec,1.);
  if(plainFinish){return o;}
  if(foot>select(madeDrawn.y,madeDrawn.x,k==madeEnamel||onMoon)){
    if(k!=madeEnamel){o.rough=sqrt(sqrt(sqr(sqr(c.rough))+madeToksvig*(sqr(c.slope)*.12+sqr(c.yarn)*.25)));}
    return o;
  }
  let lean=leanFinish||(inEagle&&k!=madePerforated&&k<madeCabinPanel);
  // Columbia's sheets have no seams for now: they took about 5% of the cockpit's
  // frame on an M2, measured at T-2:30:00.
  if(k==madeEnamel||lean||(inColumbia&&k>=madeCabinPanel)){
    // Most of a cabin is plain paint, and its marks are too faint to need the
    // frame below: one fetch on a skewed plane, faded out by the footprint above.
    let shown=1.-smoothstep(.5*madeDrawn.x,madeDrawn.x,foot);
    let mark=grain((p.xy+vec2f(.37,.61)*p.z)*madeSmear.x).xy-.5;
    o.color=base*(1.+c.tone*.7*shown*mark.y);
    o.rough=c.rough+c.smear*.6*shown*mark.x;
    if(lean){o.rough=sqrt(sqrt(sqr(sqr(o.rough))+madeToksvig*(sqr(c.slope)*.12+sqr(c.yarn)*.25)));}
    return o;
  }
  let fine=madeSeen(c.cells,foot);
  // Lay the pattern on the plane the surface faces most.
  let obj=objects[instance].world;
  let scale=inverseSqrt(dot(obj[0].xyz,obj[0].xyz));
  let ln=(vec4f(n0,0.)*obj).xyz*scale;
  let m=abs(ln);
  var uv=p.xy;var tu=vec3f(1.,0.,0.);var tv=vec3f(0.,1.,0.);
  var level=p.z;
  if(m.x>m.y&&m.x>m.z){uv=p.zy;tu=vec3f(0.,0.,1.);level=p.x;}
  else if(m.y>m.z){uv=p.xz;tv=vec3f(0.,0.,1.);level=p.y;}
  // Two parts at different depths do not carry the same marks.
  let apart=vec2f(.73,.41)*floor(level*23.);
  let mark=grain(uv.yx*madeSmear.x+apart*7.)-.5;
  if(!crewGear&&!onMoon&&k>=madeCabinPanel){
    // Painted sheets screwed to a frame. The orange peel of the paint is too
    // shallow to see, so a sheet costs little away from its edges.
    let cabin=localMoon||inColumbia||k==madeCabinPanel;
    var sheets=roomSheets;
    if(cabin){sheets=cabinSheets;}
    let s=madeSeams(uv,sheets,foot,cabin);
    // Dirt settles beside a seam and round a screw that cloths do not reach.
    o.color=base*(1.+c.tone*.7*mark.y)*(1.-.5*s.groove-.03*min(1.,length(s.tilt)*4.));
    // The screws were painted with the wall, and drivers have since bared some metal.
    o.color=mix(o.color,mix(o.color,vec3f(.62,.61,.59),.4)*(1.-.45*s.slot),s.head);
    o.metallic=.15*s.head*(1.-s.slot);
    o.ao=1.-.25*s.groove;
    o.rough=mix(c.rough+c.smear*.6*mark.x,.4,s.head);
    var lean=mark.zw*(madeWave*c.wave)+s.tilt;
    if(s.patchwork>0.){
      let nap=grain(uv*1500.).xy-.5;
      o.color=mix(o.color,madeVelcroTint*(1.+.35*mark.y),s.patchwork);
      o.rough=mix(o.rough,.92,s.patchwork);
      lean+=nap*(s.patchwork*madeSeen(1500.,foot)*.7);
    }
    let push=(obj*vec4f(tu*lean.x+tv*lean.y,0.)).xyz*scale;
    o.n=normalize(n0-push+n0*dot(push,n0));
    return o;
  }
  if(inEagle){
    let hole=madeDrilled(uv,foot);
    o.color=base*(1.+c.tone*.7*mark.y)*(1.-.93*hole);
    o.rough=c.rough+c.smear*.6*mark.x;
    o.spec*=1.-hole;
    return o;
  }
  var touch=vec2f(0.);
  if(madeSmear.y*foot<.62){touch=grain(vec2f(.8*uv.x-.6*uv.y,.6*uv.x+.8*uv.y)*madeSmear.y+apart*13.).xy-.5;}
  let smear=mark.x*.6+touch.x*(.75*madeSeen(madeSmear.y,foot));
  let tone=mark.y*.7+touch.y*(.6*madeSeen(madeSmear.y,foot));
  // Sheet metal is never quite flat: the other two channels tilt it a little.
  var slope=mark.zw*(madeWave*c.wave);
  var rough=c.rough+c.smear*smear;
  var lost=sqr(c.slope)*.12*(1.-fine);
  o.color=base*(1.+c.tone*tone);
  if(fine>0.){
    var q=vec2f(.94*uv.x+.34*uv.y,.94*uv.y-.34*uv.x)*c.cells;
    let g1=madeRelief(q);
    slope+=g1.yz*(c.slope*fine);
    if(!onMoon&&(k==madeWrinkle||k==madeVinyl||k==madeVelcro||k==madeDuct)){
      // Creases: the sign of the height folds the noise into ridges.
      let g2=madeRelief(q*2.13+7.7);
      let fold=select(-1.,1.,g1.x+.4*g2.x>0.)*smoothstep(0.,select(.05,.3,k==madeDuct),abs(g1.x+.4*g2.x));
      slope+=(g1.yz*(fold-1.)+g2.yz*fold*.6)*(c.slope*fine);
      // Cloth is drawn soft; only varnish, vinyl and pile have a line in the crease.
      if(k!=madeDuct){o.ao*=1.-.22*fine*(1.-smoothstep(0.,.16,abs(g1.x+.4*g2.x)));}
    }
  }
  if(c.weave.x>0.){
    // Plain weave: warp and weft take turns on top.
    let seen=madeSeen(1.6*max(c.weave.x,c.weave.y),foot);
    lost+=sqr(c.yarn)*.25*(1.-seen);
    if(seen>0.){
      let q=uv*c.weave;
      let over=fract((floor(q.x)+floor(q.y))*.5)<.25;
      let x=fract(q)-.5;
      let across=select(x.y,x.x,over);
      let along=select(x.x,x.y,over);
      let round=vec2f(-across*2.2,-along*.9)*c.yarn*seen;
      slope+=select(round.yx,round.xy,over);
      o.ao*=1.-.3*seen*smoothstep(.25,.5,abs(across));
      let thread=grain(floor(select(vec2f(q.y,q.x),q.xy,over))*vec2f(1.,.13)+.5).z-.5;
      o.color*=1.+.09*thread*seen;
    }
  }
  if(k==madeMachined||k==madeSpun||k==madePolished){
    // Tool marks run round a spun part and along the length of a milled one.
    // They are finer than a pixel at almost any distance, and spread the
    // glint across themselves: use the facet, within their spread, that
    // turns nearest to the mirror angle.
    var lay=tu;
    var line=uv.yx;
    if(k==madeSpun){
      lay=normalize(vec3f(ln.z,0.,-ln.x)+vec3f(1.e-5,0.,0.));
      line=vec2f(length(p.xz)+.37*p.y,atan2(p.x,p.z)*.3);
    }
    let across=normalize((obj*vec4f(cross(ln,lay),0.)).xyz);
    let spread=select(select(.13,.22,k==madeSpun),.03,k==madePolished);
    let reach=dot(h,across)/max(.2,dot(h,n0));
    o.n=normalize(o.n+across*clamp(reach,-spread,spread)*.85);
    let lines=grain(vec2f(line.x*2900.,line.y*21.)).xy-.5;
    let wide=grain(vec2f(line.x*370.,line.y*6.)).xy-.5;
    let a=madeSeen(2900.,foot);let b=madeSeen(370.,foot);
    rough+=.1*lines.x*a+.1*wide.x*b;
    o.color*=1.+.07*lines.y*a+.06*wide.y*b;
    o.n=normalize(o.n+across*(lines.y*.09*a+wide.y*.035*b)*spread*5.);
  }
  // Eagle's lining is never at the launch site, nor the White Room on the Moon.
  if(!crewGear&&!launchSite&&!onMoon&&!inColumbia&&(k==madeGlassCloth||k==madePerforated)){
    // Resin pools in the cloth, and the sheet is a little translucent.
    o.color*=mix(vec3f(1.),vec3f(1.,.99,.965),.5+tone);
  }
  if(!crewGear&&!launchSite&&!onMoon&&!inColumbia&&k==madePerforated){
    let hole=madeDrilled(uv,foot);
    o.color*=1.-.93*hole;
    o.spec*=1.-hole;
  }
  if(!localMoon&&!inColumbia&&k==madeDuct){
    // Cloth drawn over a wire helix sags between the turns. The duct hangs along Y.
    let turnAt=p.y/madeCoil+.25*mark.x;
    let b=madeSeen(1.6/madeCoil,foot);
    o.color*=1.-.16*b*smoothstep(.15,-1.,cos(TAU*turnAt));
    let push=(obj*vec4f(0.,sin(TAU*turnAt)*.42*b,0.,0.)).xyz*scale;
    o.n=normalize(o.n+push);
  }
  if(!localMoon&&!inColumbia&&k==madeDial){
    o.color=mix(o.color,vec3f(.1,.1,.11),madeDialMarks(p,foot));
  }
  // Handling. Paint goes from the edges first, and rubber and silicone grow
  // pale there. A pixel wider than the edge cannot show either.
  let edge=smoothstep(madeEdge.x,madeEdge.y,bend)*(1.-smoothstep(.5*madeEdgeSeen,madeEdgeSeen,foot));
  if(k==madeWorn||(!localMoon&&!inColumbia&&k==madeTread)){
    let chip=.5+mark.x+1.1*touch.x+.7*(grain(uv*310.).x-.5)*madeSeen(310.,foot);
    let walked=select(0.,.22,k==madeTread);
    let bare=smoothstep(.72,.86,chip*.62+.55*edge+walked*(.5+tone));
    o.color=mix(o.color,vec3f(.7,.69,.67),bare);
    o.metallic=.8*bare;
    rough=mix(rough,.42,bare);
    slope*=1.-.6*bare;
  }
  if(k==madeRubber||k==madeSilicone){
    let scuffed=sat(.65*edge+1.5*max(0.,tone-.12))*(.55+.9*(.5+touch.x));
    let bloom=select(vec3f(.36,.35,.335),vec3f(.66,.67,.67),k==madeSilicone);
    o.color=mix(o.color,bloom,scuffed*select(.32,.42,k==madeSilicone));
    rough+=.12*scuffed;
  }
  o.rough=clamp(rough,.08,1.);
  if(lost>0.){o.rough=min(1.,sqrt(sqrt(sqr(sqr(o.rough))+madeToksvig*lost)));}
  let push=(obj*vec4f(tu*slope.x+tv*slope.y,0.)).xyz*scale;
  o.n=normalize(o.n-push+n0*dot(push,n0));
  return o;
}
