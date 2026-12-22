// What Eagle's film and black blankets mirror on the lunar surface: the lit
// ground, Eagle's own shadow on it, the stage and its legs wrapped in the
// same film, and both men in white. They are simple solids, tested along the
// ray, each blurred by the width of the mirror's lobe where the ray meets
// it. Nothing here reads a texture that could sparkle, and a slow pan is as
// steady as the normal it is given. filmSurroundings.ts sets the places.
// Dimensions in metres in Eagle's frame, from models/lmHardware.mjs (hung
// sheets at 2.26 to 2.29 m) and models/landingGear.mjs. The solids are a
// little smaller, so that no sheet starts a ray inside them.
const stageFoot=1.36;                // underside of the descent stage
const stageDeck=3.15;                // its top, where the ascent stage begins
const stageReach=2.22;               // from the axis to each of eight faces
const cabinReach=1.8;                // the ascent stage, as another eight-sided solid
const shadowReach=2.05;              // both stages together, for the shadow on the ground
const solidsRange=vec2f(6.,8.);      // m from the eye: facets further off are too small to show what stands about
const legTop=vec2f(2.35,2.95);       // axis distance and height where a strut leaves the stage
const legFoot=4.256;                  // axis distance of the pad's socket, spacecraft.json
const legKnee=.42;                   // height at which it meets the pad
const legWidth=.085;                 // radius of the wrapped strut
const suitWidth=.31;                 // radius of a pressure suit with its arms
const suitFeet=-1.03;const suitCrown=.62; // from the hips, where a suit has its frame
const suitWhite=vec3f(.66,.65,.62);  // cloth with some dust on it, estimate
const stageFilm=vec3f(.86,.4,.155);  // gold and copper film seen together, off mirror angle
const cabinSkin=vec3f(.2,.2,.205);   // dark and pale panels together, estimate
const foldSpread=.75;                // half width over which tilted folds of a far sheet share sky and ground
const shadeSide=.38;                 // share of lit ground a sheet sees on the side of Eagle's shadow, estimate
const glintShare=.07;                // mean return of the Sun from a crumpled sheet facing it, estimate
const suitFill=clothFill;             // as the suits themselves are drawn
const suitHaze=.3;                   // share of the haze lobe a man fills, estimate
const nearestSolid=.3;               // a strut does not mirror itself

// Into Eagle's own frame. Its heading is in g.mapIds.w.
fn eagleTurn(v:vec3f)->vec3f{
  let c=cos(g.mapIds.w);let s=sin(g.mapIds.w);
  return vec3f(c*v.x-s*v.z,v.y,s*v.x+c*v.z);
}
struct Hit{near:f32,far:f32,inside:f32,normal:vec3f}
// An upright eight-sided solid. inside is how far within its outline the ray
// passes, in metres across the ray, negative beside it: its size sets how
// much a blurred ray sees. The length of the overlap along the ray will not
// do. Beside a face nearly parallel to the ray it goes from nothing to metres
// in a hair's breadth, and the edge of the mirrored shadow then flickers.
fn octagon(o:vec3f,d:vec3f,reach:f32,low:f32,high:f32)->Hit{
  let k=.70710678;
  let a=vec4f(o.x,o.z,k*(o.x+o.z),k*(o.x-o.z));
  var b=vec4f(d.x,d.z,k*(d.x+d.z),k*(d.x-d.z));
  b=select(b,vec4f(1.e-5),abs(b)<vec4f(1.e-5));
  let mid=-a/b;let half=abs(reach/b);
  let start=mid-half;let end=mid+half;
  let dy=select(d.y,1.e-5,abs(d.y)<1.e-5);
  let my=(.5*(low+high)-o.y)/dy;let hy=abs(.5*(high-low)/dy);
  let side=max(max(start.x,start.y),max(start.z,start.w));
  let back=min(min(end.x,end.y),min(end.z,end.w));
  // The face it enters by and the one it leaves by, each over its slope
  // along the ray. Their difference is how fast the overlap grows sideways.
  let first=select(facing8(vec4f(side)==start,b),vec3f(0.,1./dy,0.),side<my-hy);
  let last=select(facing8(vec4f(back)==end,b),vec3f(0.,1./dy,0.),back>my+hy);
  let near=max(side,my-hy);let far=min(back,my+hy);
  return Hit(near,far,(far-near)/max(length(last-first),1.e-3),-normalize(first));
}
// The upright face whose slab is marked, over its slope b along the ray.
fn facing8(at:vec4<bool>,b:vec4f)->vec3f{
  let k=.70710678;
  if(at.x){return vec3f(1./b.x,0.,0.);}
  if(at.y){return vec3f(0.,0.,1./b.y);}
  if(at.z){return vec3f(k,0.,k)/b.z;}
  return vec3f(k,0.,-k)/b.w;
}
fn seenShare(h:Hit,blur:f32)->f32{
  return smoothstep(-blur,blur,h.inside)*smoothstep(-blur,blur,h.far);
}
// A round limb from a to b. Returns the share of the lobe it fills and the
// distance along the ray.
fn limb(o:vec3f,d:vec3f,a:vec3f,b:vec3f,radius:f32,w:f32)->vec2f{
  let u=b-a;let v=o-a;
  // Most rays pass well clear of the ball round the limb, or lead away.
  let m=.5*u-v;let along=dot(m,d);let ball=.5*length(u)+radius;
  let halo=ball+w*(abs(along)+ball)+.004;
  if(along< -ball||dot(m,m)-along*along>halo*halo){return vec2f(0.);}
  let ud=dot(u,d);let uu=dot(u,u);
  let den=max(1.e-4,uu-ud*ud);
  let s=sat((dot(u,v)-ud*dot(v,d))/den);
  let t=dot(a+s*u-o,d);
  let miss=length(o+max(t,0.)*d-a-s*u);
  let blur=w*max(t,0.)+.004;
  // A limb thinner than the lobe never fills it.
  let fill=min(1.,radius/blur);
  return vec2f(fill*(1.-smoothstep(max(0.,radius-blur),radius+blur,miss))*smoothstep(nearestSolid*.7,nearestSolid,t),t);
}
// A sheet of film some way off, its folds tilted every way: part of them
// show the ground and part the sky.
fn farSheet(tint:vec3f,ray:vec3f,n:vec3f,lit:vec3f,sun:vec3f)->vec3f{
  let away=ray-2.*dot(ray,n)*n;
  let below=smoothstep(-foldSpread,foldSpread,-away.y);
  let open=mix(shadeSide,1.,smoothstep(-.5,.3,dot(n,sun)));
  return tint*(lit*below*open+vec3f(1.53,1.455,1.372)*(g.sun.w*glintShare*sat(dot(n,sun))));
}
// Squared distance between the ray and a point given from its start. Points
// behind the start count as far off.
fn offRay(m:vec3f,d:vec3f)->f32{
  let t=dot(m,d);
  return dot(m,m)-t*max(t,0.);
}
// solids: also the stage, the legs and the men, not only the ground.
fn eagleSurroundings(pos:vec3f,r:vec3f,w:f32,solids:bool)->FilmView{
  let space=vec3f(.0025,.0027,.0033);
  let bed=g.mapWeights.x;
  let o=eagleTurn(pos-g.mapIds.xyz);
  let d=eagleTurn(r);
  let sun=eagleTurn(g.sun.xyz);
  let floorY=bed-g.mapIds.y;
  // Ground, with the share of the lobe that falls in Eagle's shadow.
  let fall=max(-r.y,.012+.5*w);
  let reach=max(o.y-floorY,.04)/fall;
  let hit=vec3f(o.x+d.x*reach,floorY,o.z+d.z*reach);
  var lit=1.;var litWide=1.;var tone=1.;
  // A ray well above the horizon meets no ground in either lobe.
  // A visor's small picture (env.w is negative) goes without the shadow.
  if(-r.y>-filmHazeWidth&&g.env.w>=0.){
    let stage=octagon(hit,sun,shadowReach,stageFoot,g.mapWeights.y);
    // The lobe meets the ground at a slant, in a long ellipse that points away
    // from the eye. Take its length as seen from the Sun.
    let along=normalize(d.xz+vec2f(1.e-5,0.));
    let across=vec2f(along.x*sun.z-along.y*sun.x,dot(along,sun.xz)*sun.y);
    let blur=w*reach*max(1.,length(across)/fall)+.03;
    let broad=filmHazeWidth*reach+.2;
    lit=1.-seenShare(stage,blur);
    litWide=1.-seenShare(stage,broad);
    let patches=grain((pos.xz+r.xz*reach)*2.7).x-.5;
    tone=1.+.8*patches*(1.-smoothstep(.06,.5,w*reach+.004*reach));
  }
  let direct=lunarDirect(soilAlbedo,sat(g.sun.y),max(.02,-r.y),-r,g.sun.xyz,1.);
  let shade=soilAlbedo*lunarBounce(.3,1.);
  var sharp=mix(space,(direct*lit+shade)*tone,smoothstep(-w,w,-r.y));
  var wide=mix(space,direct*litWide+shade,smoothstep(-filmHazeWidth,filmHazeWidth,-r.y));
  let clear=1.-smoothstep(solidsRange.x,solidsRange.y,distance(pos,g.eye.xyz));
  // Nor would a visor's picture show it.
  if(!solids||clear<=0.||g.env.w<0.){return FilmView(sharp,wide);}
  // The stage itself, for the legs, pads, doors and the equipment bay.
  let mare=direct+shade;
  // A ray that starts outside and leads away from the axis meets neither.
  if(dot(o.xz,d.xz)<0.||dot(o.xz,o.xz)<stageReach*stageReach){
    let body=octagon(o,d,stageReach,stageFoot,stageDeck);
    let share=select(0.,seenShare(body,w*max(0.,body.near)+.01),body.near>0.);
    if(share>0.){sharp=mix(sharp,farSheet(stageFilm,d,body.normal,mare,sun),share*clear);}
    let top=octagon(o,d,cabinReach,stageDeck,g.mapWeights.y);
    let above=select(0.,seenShare(top,w*max(0.,top.near)+.01),top.near>0.);
    if(above>0.){
      let n=top.normal;
      sharp=mix(sharp,farSheet(cabinSkin,d,n,mare,sun)+cabinSkin*mare*sat(dot(n,sun))*2.,above*clear);
    }
  }
  // A leg stands on each side, and a ray only comes to the two it leads toward.
  // Of those and both men, trace the one whose middle the ray passes closest.
  let toward=select(vec2f(-1.),vec2f(1.),d.xz>=vec2f(0.));
  let high=.5*(legTop.y+legKnee);let out=.5*(legTop.x+legFoot);
  let one=eagleTurn(vec3f(g.mapWeights.z,g.cluster.z,g.mapWeights.w)-g.mapIds.xyz);
  let two=eagleTurn(vec3f(g.cluster.x,g.cluster.w,g.cluster.y)-g.mapIds.xyz);
  let legA=vec3f(toward.x*out,high,0.)-o;
  let legB=vec3f(0.,high,toward.y*out)-o;
  let miss=vec4f(offRay(legA,d),offRay(legB,d),offRay(one-o,d),offRay(two-o,d));
  let least=min(min(miss.x,miss.y),min(miss.z,miss.w));
  let man=least==miss.z||least==miss.w;
  let at=select(two,one,least==miss.z);
  let side=select(vec2f(0.,toward.y),vec2f(toward.x,0.),least==miss.x);
  let head=select(vec3f(side.x*legTop.x,legTop.y,side.y*legTop.x),at+vec3f(0.,suitCrown,0.),man);
  let foot=select(vec3f(side.x*legFoot,legKnee,side.y*legFoot),at+vec3f(0.,suitFeet,0.),man);
  let seen=limb(o,d,head,foot,select(legWidth,suitWidth,man),w);
  if(seen.x>0.){
    let q=o+d*seen.y;
    if(man){
      let n=normalize(vec3f(q.x-at.x,0.,q.z-at.z)-.6*d);
      let open=1.-seenShare(octagon(at,sun,shadowReach,stageFoot,g.mapWeights.y),suitWidth);
      let suit=suitWhite*(vec3f(1.53,1.455,1.372)*g.sun.w*sat(dot(n,sun))*open+suitFill*lunarBounce(.7,0.));
      sharp=mix(sharp,suit,seen.x*clear);
      wide=mix(wide,suit,seen.x*suitHaze*clear);
    }else{
      let n=normalize(mix(normalize(q-vec3f(0.,2.,0.)),-d,.5));
      sharp=mix(sharp,farSheet(stageFilm,d,n,mare,sun),seen.x*clear);
    }
  }
  return FilmView(sharp,wide);
}
// The black blankets are coated film as well: a dark sheet with a gloss, so
// their folds carry a dim, broad picture of the ground and its shadow. A
// rough sheet does not turn into a mirror at a grazing angle.
fn blackSheet(pos:vec3f,v:vec3f,n:vec3f,nv:f32,rough:f32,spec:f32)->vec3f{
  let ray=reflect(-v,n);
  let seen=eagleSurroundings(pos,ray,.02+1.1*rough*rough,false);
  return mix(seen.sharp,seen.wide,filmHaze)*(spec+max(0.,1.-rough-spec)*pow5(1.-nv));
}
