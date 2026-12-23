// Heads: skin, eyes and hair. The meshes come from scripts/heads.py, which
// keeps data in the vertex colour (red: turn of a blink, green: open sky,
// blue: place in the table heads.wgsl) and says in the finish code what a
// point is. The maps are three layers of detailMap, for want of a free
// texture slot. Nothing here knows about a scene: it hands surface.wgsl a
// colour, a normal and a gloss, and adds what light does inside skin.
const headSkin=140;const headEye=141;const headFine=142;const headHair=143;
const skinDetailLayer=6;const skinColourLayer=7;const skinLinesLayer=8; // of detailMap, see earth.ts
// Light spreads under the skin, so the matte light shows little of a pore, blue the most: the share of
// its slope that is left, for a pore 0.2 mm in radius, by the six Gaussians of d'Eon and Luebke's
// three-layer skin (GPU Gems 3, ch. 14, fig. 14-13; each keeps (s/(s+v))^1.5, s the pore's own variance).
const poreShows=vec3f(0.17,0.36,0.48);
// In folds, at the nostrils and at the tip of the nose the map is squeezed together. Drawn with it, the
// relief would be a crack there: 95% of a face has less than this. Map units per metre.
const skinDense=4.;
const skinSlope=.35;       // m of height per unit of the map at full red or green (heads_maps.py)
const skinHeadroom=3.;     // brightest colour in the map, over the cheek
const skinMapSpan=.40;     // m of skin across the face's part of the map
const irisHalf=.0057;       // m, the cornea and iris: 11.4 mm across in every man
const corneaCurve=.0078;   // m, radius of the front of the cornea
const pupilRadius=.33;     // of the iris: a pupil of 3.8 mm, in a lit room
const scleraWarm=vec3f(.44,.37,.31); // the white of a living eye, over its blood vessels
const lidShade=vec2f(.30,.84);         // open sky on the ball, as baked: from the edge of the upper lid to clear of it
const lidRides=vec2f(1.16,1.35);        // of the ball's radius: skin this near it lies on the cornea, and farther off does not
const irisRim=.42;                     // how much darker the edge of the iris is (estimate, from the portraits)
const limbusWide=vec2f(.80,1.05);      // of the cornea's radius: 1.4 mm in which the white thins over the coloured rim
const lidFolds=vec2f(.07,.17);         // radians a point turns in a blink: from where to where it is folded away while open
const lidRound=.85;                    // share of the ball's own roundness in the shading of a shut lid (estimate)
const lidAround=.012;                  // m of skin over which its colour is that of the skin around it
const lidLeast=.94;                    // and never darker than this share of the cheek: a fold's painted shade goes when it opens (estimate)
const lidEdge=vec3f(.50,.40,.36);      // of the skin's colour, at the roots of dark lashes (estimate)
const lidEdgeWide=.0065;               // m off the ball at which that has faded
const lashSolid=.5;                    // share of a lash that hides the skin behind it (estimate)
const cornerNears=vec2f(.35,.55);      // of the ball's radius to the side: where its white takes the light of the corner, before the lining begins
const cornerSky=.72;                   // share of the sky seen from the corner of an eye (estimate)
// The white, redder toward the corners, and pink flesh in them. Ball and lining both have it, so no edge shows.
fn eyeWhite(aside:f32,skin:vec3f,vessels:f32)->vec3f{
  let red=smoothstep(.35,.95,aside)*.5+vessels;
  let white=scleraWarm*mix(vec3f(1.),vec3f(.86,.52,.45),red);
  return mix(white,skin*vec3f(1.05,.74,.68),.85*smoothstep(.62,.97,aside));
}
const cornerFlesh=.0025;               // m off the ball at which the corner of an eye is all pink
const wetRim=vec2f(.0004,.0009);       // m off the ball: the edge of a lid is wet, its skin is not
const lidDims=.55;                      // light left under the upper lid (from the portraits)
const lidFollows=vec2f(.25,.62);       // share of the eye's turn up or down: lower lid, and upper lid going up (estimates)
const lidRests=.1;                      // share an upper lid is shut in an open eye (estimate): quite open, its folds cross
const lidTravel=.62;                    // radians the edge of an upper lid turns in a blink: 0.5 to 0.75 in the six heads
const glintSize=.19;                   // width of the lamp's picture in the tear film
const eyeWater=1./1.336;   // refractive index of the aqueous humour
const gazeSpan=vec2f(.6,.45); // radians either way that the instance can hold
// An eye of radius r in units of itself: the cornea's radius, its centre, the
// cosine of the angle from the pupil to the edge of the iris, and the iris.
fn corneaOf(r:f32)->vec4f{
  let iris=irisHalf/r;let curve=corneaCurve/r;let edge=sqrt(1.-iris*iris);
  return vec4f(curve,edge-sqrt(curve*curve-iris*iris),edge,iris);
}
fn isHead(k:i32)->bool{return k>=headSkin&&k<=headHair;}
fn headPlace(base:vec4f)->i32{return clamp(i32(round(base.b*255.)),0,headCount-1);}
// Blink, then the turn of the eyes to the left and up, from src/world/heads.ts.
// On something near the two eyes turn in, each towards the nose, until they meet on it.
const meetStep=.0115; // radians for each eye, per step of three bits
fn headSight(code:f32,x:f32)->vec3f{
  if(code<=0.){return vec3f(0.);}
  let c=u32(code);
  var sight=vec3f(f32(c&63u)/63.,(vec2f(f32((c>>6u)&127u)/63.5,f32((c>>13u)&255u)/127.5)-1.)*gazeSpan);
  sight.y-=sign(x)*f32((c>>21u)&7u)*meetStep;
  return sight;
}
fn gazeAxis(sight:vec3f)->vec3f{
  let c=cos(sight.z);
  return vec3f(sin(sight.y)*c,sin(sight.z),cos(sight.y)*c);
}
fn headEyeAt(place:i32,x:f32)->vec4f{
  let h=heads[place];
  return select(h.right,h.left,x>0.);
}
// How far the upper lid is shut. As the eye looks down the lid goes with it, on the way it goes in a blink:
// any other way, its folded inner side comes through the outer one.
fn lidShut(sight:vec3f)->f32{return max(max(sight.x,lidRests),sat(-sight.z/lidTravel));}
// Lids turn about the eye. The cornea stands out of the ball where it looks,
// so the ball's own shading by the lids stays put as the eye turns.
fn headSkinning(pos:vec3f,packed:vec4f,base:vec4f,kind:i32,code:f32)->mat2x3f{
  let nor=packed.xyz;let lift=packed.w*headLiftRange;
  let turn=(base.r*255.-128.)/127.*headLidRange;
  if(kind==headHair){return mat2x3f(pos,nor);}
  let eye=headEyeAt(headPlace(base),pos.x);
  // Skin that no lid turns stays, but for what lies on the eye: as he looks down, the cornea lifts the lower lid.
  let still=kind!=headEye&&abs(turn)<.006&&abs(packed.w)<.012;
  if(still&&distance(pos,eye.xyz)>lidRides.y*eye.w){return mat2x3f(pos,nor);}
  let sight=headSight(code,pos.x);
  let r=pos-eye.xyz;
  if(kind==headEye){
    let d=normalize(r);
    let c=dot(d,gazeAxis(sight));
    let k=corneaOf(eye.w);
    var reach=1.;
    if(c>k.z){reach=k.y*c+sqrt(k.x*k.x-k.y*k.y*(1.-c*c));}
    return mat2x3f(eye.xyz+d*(eye.w*reach),d);
  }
  // The upper lid also rides on the cornea as the eye looks up or down.
  let upper=turn<0.;
  let shut=select(sight.x,lidShut(sight),upper);
  let follow=select(lidFollows.x*sight.z,lidFollows.y*max(sight.z,0.),upper)*smoothstep(.0,.35,abs(turn));
  let a=turn*shut+follow*(1.-shut);
  let s=sin(a);let q=cos(a);
  // Shut, each point stands off the eye as Head.unroll in scripts/heads.py has it. Half shut, the lid clears the cornea.
  let off=1.+lift*shut+.05*shut*(1.-shut)*smoothstep(0.,.35,abs(turn));
  var w=vec3f(r.x,off*vec2f(r.y*q+r.z*s,r.z*q-r.y*s));
  // A lid rides over the bulge of the cornea.
  let far=length(w);let c=dot(w/far,gazeAxis(sight));let k=corneaOf(eye.w);
  if(c>k.z){w*=mix(1.,k.y*c+sqrt(k.x*k.x-k.y*k.y*(1.-c*c)),smoothstep(lidRides.y,lidRides.x,far/eye.w));}
  // A shut lid is stretched over the ball and faces as the ball does.
  let turned=vec3f(nor.x,nor.y*q+nor.z*s,nor.z*q-nor.y*s);
  // So does the lining where it leaves the ball, or the light would break there.
  let round_=select(lidRound*shut*smoothstep(lidFolds.x,lidFolds.y,-turn),1.-smoothstep(0.,cornerFlesh,length(w)-eye.w),base.g>.9985);
  return mat2x3f(eye.xyz+w,mix(turned,normalize(w),round_));
}
struct HeadFinish{albedo:vec3f,normal:vec3f,soft:vec3f,broad:vec3f,strand:vec3f,rough:f32,gloss:f32,sheen:f32,spec:f32,ao:f32,through:f32}
// The crew have a quarter of the map each, from their own photographs. The
// last quarter is split again between four skins that the other men share.
const ownSkins=3.;
fn quarter(uv:vec2f,k:f32)->vec2f{return (uv+vec2f(k%2.,floor(k*.5)))*.5;}
fn skinCell(uv:vec2f,k:f32)->vec2f{
  if(k<ownSkins){return quarter(uv,k);}
  return quarter(quarter(uv,k-ownSkins),ownSkins);
}
fn headLevel(size:f32,foot:f32,part:f32)->f32{return clamp(log2(max(foot*size*part/skinMapSpan,.01)),0.,6.);}
// How much hair stands on the scalp at a place, as Scalp.cover and Scalp.dense
// of scripts/heads.py have it. Heights by bearing round the head, metres and radians.
const hairBearings=array<f32,13>(0.,.3,.6,.9,1.1,1.24,1.36,1.5,1.9,2.12,2.35,2.7,3.15);
const hairLows=array<f32,8>(.158,.152,.192,.192,.150,.118,.106,.104); // from the sideburn to the nape
const hairFoot=.088;const hairFront=.005; // m, the lowest root, and how far forward the hair of the nape can reach
const hairSoft=vec2f(.007,.013); // m below and above the line in which the hair thickens
fn hairLow(h:Head,k:i32)->f32{
  if(k<4){return h.line[k];}
  if(k==4){return h.crown.x;}
  return hairLows[k-5];
}
const thinHair=vec3f(.6,.57,.54);
fn scalpHair(local:vec3f,n:vec3f,h:Head,broken:f32)->f32{
  // No hair grows under the nape, nor lower than the sideburns in front of the ears.
  if(local.y<hairFoot||(local.z>hairFront&&local.y+hairSoft.x*2.<min(hairLows[1],h.crown.x))){return 0.;}
  let b=atan2(abs(local.x),local.z+.004);
  var k=0;
  while(k<11&&b>hairBearings[k+1]){k++;}
  let low=mix(hairLow(h,k),hairLow(h,k+1),sat((b-hairBearings[k])/(hairBearings[k+1]-hairBearings[k])));
  let ear=length(vec2f((local.z+.006)/.021,(local.y-.166)/.033));
  let ragged=(broken-.5)*.012;
  let side=smoothstep(-.004,.006,abs(local.x)-h.arch.z-.008*smoothstep(.215,.17,local.y)+ragged*.5)*smoothstep(-.006,.006,local.y-.166+ragged)*smoothstep(-.02,0.,local.z);
  let grown=max(smoothstep(-hairSoft.x,hairSoft.y,local.y-low+ragged),side)*select(1.,smoothstep(.95,1.25,ear),abs(local.x)>.055);
  let top=max(smoothstep(.55,.85,n.y)*smoothstep(-.05,.03,local.z),smoothstep(.03,.055,local.z-.35*abs(local.x)));
  return grown*(1.-h.crown.y*top);
}
// The skin under a brow, darkened by the roots and the finest hairs, along the
// arch that face_hair of scripts/heads.py plants. Metres.
const browAt=.0335; // from the middle to an eye whose brow is browLong
const browLong=.0395;
fn browHair(ax:f32,y:f32,z:f32,h:Head)->f32{
  let t=(ax/abs(h.left.x)-1.)*browAt/browLong+.0175/browLong;
  if(t<-.15||t>1.15||z<.03){return 0.;}
  let arch=.0205+h.arch.x+.0036*sin(sat(.28+t*.97)*1.948)-.0035*smoothstep(.6,1.,t)-.002*smoothstep(.35,0.,t);
  let thick=(.0044*(1.-smoothstep(.5,1.1,t))+.0016)*min(1.15,sqrt(h.arch.y));
  let parted=1.-.55*smoothstep(.45,.05,t)*(.5+.5*sin(t*107.+y*900.)); // skin shows between the tufts by the nose
  return parted*exp(-sqr((y-h.left.y-arch)/thick))*smoothstep(-.1,.12,t)*smoothstep(1.12,.75,t);
}
@diagnostic(off,derivative_uniformity)
fn skinFinish(local:vec3f,n:vec3f,pos:vec3f,uv:vec2f,base:vec4f,facing:f32,px:f32,place:i32,blink:f32,inner:bool)->HeadFinish{
  let h=heads[place];
  let size=f32(textureDimensions(detailMap).x);
  // World gradient of the map's own axes, so a height in metres tilts the
  // normal by its true slope however the skin is unwrapped.
  let dx=dpdx(pos);let dy=dpdy(pos);
  let du=dpdx(uv);let dv=dpdy(uv);
  let r1=cross(dy,n);let r2=cross(n,dx);
  let det=dot(dx,r1);
  let inv=sign(det)/max(abs(det),1.e-14);
  let across=(r1*du.x+r2*dv.x)*inv;
  let along=(r1*du.y+r2*dv.y)*inv;
  let dense=max(vec2f(1.),vec2f(length(across),length(along))/skinDense);
  let foot=px/sqrt(max(.12,facing))*max(dense.x,dense.y);
  let q=skinCell(uv,h.iris.w);let part=select(.25,.5,h.iris.w<ownSkins);
  let fine=textureSampleLevel(detailMap,linearS,uv,skinDetailLayer,headLevel(size,foot,1.));
  let photo=textureSampleLevel(detailMap,linearS,q,skinColourLayer,headLevel(size,foot,part)).rgb;
  let line=textureSampleLevel(detailMap,linearS,q,skinLinesLayer,headLevel(size,foot,part));
  let loaded=step(.004,photo.g); // the layers are empty until the files arrive
  let pores=(fine.rg-.502)*2.*skinSlope*loaded/dense;
  let lines=(line.rg-.502)*2.*h.brow.w*skinSlope*loaded/dense;
  var tilt=across*(pores.x+lines.x)+along*(pores.y+lines.y);
  tilt*=min(1.,.7/max(length(tilt),.0001));
  var folds=across*lines.x+along*lines.y;
  folds*=min(1.,.7/max(length(folds),.0001));
  let ax=abs(local.x);
  let y=local.y;
  var f:HeadFinish;
  f.soft=n;
  f.normal=normalize(n-tilt);
  f.broad=normalize(n-folds);
  // Colour from the photographs, about the tone of this man's cheek.
  let own=h.arch.w; // 1 where the map is this man's own photographs
  var c=h.skin.rgb*mix(vec3f(1.),pow(skinHeadroom*photo*photo,vec3f(mix(min(1.15,.4+.65*h.brow.w),1.,own))),loaded);
  let lips=exp(-pow(ax/.025,4.)-pow((y-.1105)/.0085,4.))*smoothstep(.06,.08,local.z);
  c=mix(c,h.skin.rgb*vec3f(.88,.7,.69),lips*.5*(1.-own)); // a man's lips, whatever the photograph wore
  // Blood near the surface: cheeks, nose and ears.
  let mottle=grain(vec2f(local.x*560.+local.z*210.,y*600.+local.z*180.)).x-.5; // uneven blood, patches of about a centimetre
  let flush=.5*mottle+.8*exp(-sqr((ax-.04)/.02)-sqr((y-.142)/.02))+.3*exp(-sqr(ax/.017)-sqr((y-.137)/.014))+.75*(1.-own)*smoothstep(.071,.08,ax)*smoothstep(.13,.145,y);
  c*=exp(vec3f(.07,-.2,-.18)*flush*(1.-.6*own)); // blood absorbs green and blue
  let beard=line.b*loaded*h.skin.w*(1.-own);
  c*=mix(vec3f(1.),vec3f(.44,.48,.6),beard*.8);
  let speck=(fine.b-.5)*2.;
  c*=1.+speck*mix(.32,1.2*h.skin.w,smoothstep(.05,.3,line.b)*(1.-own))*loaded;
  let brows=browHair(ax,y,local.z,h)*(1.-own);
  if(brows>.004){
    let hairs=grain(vec2f(local.x*900.+y*500.,y*2600.-ax*500.));
    c=mix(c,h.brow.rgb*(.8+.5*hairs.y),sat(brows*h.arch.y*(.4+.7*hairs.x)));
  }
  // An open eye folds most of its upper lid away, where no photograph sees it.
  // It takes the colour of the skin around it, and keeps the map's own where that is not a fold's shade.
  let unfolds=smoothstep(0.,lidFolds.y,(128.-base.r*255.)/127.*headLidRange)*smoothstep(0.,.35,blink);
  if(unfolds>0.){
    let around=textureSampleLevel(detailMap,linearS,q,skinColourLayer,max(headLevel(size,foot,part),log2(lidAround*size*part/skinMapSpan))).rgb;
    let tone=mix(vec3f(1.),skinHeadroom*around*around,loaded);
    let even=h.skin.rgb*tone*max(1.,lidLeast/max(dot(tone,vec3f(.3333)),.01));
    let short=smoothstep(1.,.85,dot(c,vec3f(.3333))/dot(even,vec3f(.3333)));
    c=mix(c,even*(1.+.32*speck*loaded),unfolds*short);
  }
  f.albedo=c;
  // Oil: more on the forehead and the nose than on the cheeks.
  let oil=.8*exp(-sqr(ax/.03)-sqr((y-.222)/.022))+.9*exp(-sqr(ax/.012)-sqr((y-.146)/.024));
  // Shine is uneven, or skin looks like wax: pores hold none, oil lies in
  // patches of a few millimetres between dry ones, and a beard scatters it.
  let patchy=grain(vec2f(local.x*1300.+local.z*500.,y*1250.-local.z*400.)).y-.5;
  let pore=max(0.,-speck);
  let film=sat(oil+.55*patchy+.35*mottle-.9*pore);
  f.rough=mix(.66,.44,film)-.1*lips+.1*beard;
  f.gloss=.3;
  f.sheen=(.04+.17*film)*(1.-.7*pore)*(1.-.5*beard)+.12*lips;
  // Cropped hair and the roots at a hairline: too fine to draw, so they colour the scalp.
  let objN=normalize(local-vec3f(0.,.19,-.01));
  let roots=grain(vec2f(local.x*420.+local.z*160.,local.y*150.+local.z*310.));
  let hair=mix(scalpHair(local,objN,h,roots.w)*h.crown.z,line.b*loaded,own);
  if(hair>0.){
    let speckled=(1.-own)*sat(hair*(.55+.9*mix(.5,roots.x,1.-smoothstep(.0004,.0016,px))));
    let strand=mix(h.hair.rgb,vec3f(.34,.31,.275),h.hair.w*(.4+.8*roots.y))*(.7+.5*roots.z);
    // Where few hairs stand they darken the skin and leave it its colour. Only a full growth hides it.
    f.albedo=mix(f.albedo,mix(f.albedo*thinHair,strand,hair*hair),speckled);
    f.rough=mix(f.rough,.62,hair);f.sheen*=1.-.8*hair;
    f.normal=normalize(f.normal+(roots.xyz-.5)*.5*hair*hair*(1.-smoothstep(.0004,.0016,px)));
    f.broad=normalize(mix(f.broad,f.normal,hair));
    f.soft=normalize(mix(f.soft,f.normal,hair)); // hair does not scatter as skin does
  }
  // The edge of the lid and the corner of the eye are wet.
  let eye=headEyeAt(place,local.x);
  let wet=(1.-smoothstep(wetRim.x,wetRim.y,length(local-eye.xyz)-eye.w))*smoothstep(.004,-.001,local.y-eye.y); // tears stand along the lower lid
  f.sheen=mix(f.sheen,.75,wet);f.gloss=mix(f.gloss,.2,wet);
  f.albedo=mix(f.albedo,f.albedo*vec3f(1.05,.8,.76),wet);
  // The roots of the upper lashes and the shade under them: one soft brown edge, most of it in the outer half.
  let rim_=1.-smoothstep(0.,lidEdgeWide,length(local-eye.xyz)-eye.w);
  let outer=smoothstep(-.009,.007,abs(local.x)-abs(eye.x));
  let dark=mix(.8,1.,smoothstep(.10,.02,dot(h.brow.rgb,vec3f(.3333)))); // fair men have fair lashes
  f.albedo=mix(f.albedo,min(f.albedo,h.skin.rgb*lidEdge),rim_*smoothstep(-.001,.0025,local.y-eye.y)*mix(.5,1.,outer)*dark);
  f.spec=.028;
  // The strip behind the lid's edge (lining in scripts/heads.py, the only
  // skin packed with full sky) carries the white on, and turns pink at
  // the inner corner. Metres from the middle of the eye toward the nose.
  if(base.g>.9985||inner){
    let off=length(local-eye.xyz)-eye.w;
    // Where it leaves the ball it is lit and coloured as the ball is.
    let flesh=select(smoothstep(0.,cornerFlesh,off),1.,inner);
    let d=(local-eye.xyz)/length(local-eye.xyz);
    f.albedo=mix(eyeWhite(abs(d.x),h.skin.rgb,0.),h.skin.rgb*vec3f(1.05,.74,.68),flesh);
    f.normal=n;f.soft=n;f.broad=n;
    f.rough=mix(.34,.25,flesh);f.sheen=mix(.3,.8,flesh);f.gloss=mix(.34,.2,flesh);f.ao=cornerSky;f.through=0.;
    return f;
  }
  // What the head hides from the sky, less in red: light also arrives through the skin.
  f.ao=base.g;
  f.through=smoothstep(.0735,.084,ax-.007*own)*smoothstep(.135,.15,y)*mix(1.,smoothstep(-.03,-.018,local.z),own); // ears, not the skull behind them
  return f;
}
fn eyeFinish(local:vec3f,world:mat3x3f,v:vec3f,base:vec4f,code:f32,px:f32,place:i32)->HeadFinish{
  let h=heads[place];
  let eye=headEyeAt(place,local.x);
  let g0=gazeAxis(headSight(code,local.x));
  let d=normalize(local-eye.xyz);
  let c=dot(d,g0);
  let lens=corneaOf(eye.w);
  let bulge=lens.y*c+sqrt(max(0.,lens.x*lens.x-lens.y*lens.y*(1.-c*c)));
  let side=normalize(cross(vec3f(0.,1.,0.),g0));
  let up=cross(g0,side);
  let aa=clamp(px/eye.w,.004,.4);
  let out=acos(clamp(c,-1.,1.))/acos(lens.z);     // 1 at the edge of the cornea
  let round_=normalize(d*bulge-g0*lens.y);
  let clear=1.-smoothstep(.93,1.05,out);
  let nl=normalize(mix(d,round_,clear));
  var f:HeadFinish;
  f.normal=normalize(world*nl);
  f.soft=f.normal;
  let vl=normalize(v*world);                      // world is a rotation, so this is its inverse
  // Follow the sight line through the cornea to the flat iris behind it.
  let start=d*bulge;
  let bent=refract(-vl,nl,eyeWater);
  let depth=(dot(start,g0)-lens.z+.01)/max(.2,-dot(bent,g0));
  let hit=start+bent*max(depth,0.);
  let p=vec2f(dot(hit,side),dot(hit,up))/lens.w;
  let r=length(p);
  let a=atan2(p.y,p.x);
  let fibre=grain(vec2f(a*20.4+f32(place)*31.,r*5.+f32(place)*7.)).x*.6+grain(vec2f(a*40.8,r*9.)).y*.4;
  let detail=1.-smoothstep(.02,.09,aa);
  var iris=h.iris.rgb*(.62+mix(.38,.95*fibre,detail));
  iris=mix(iris*vec3f(1.35,1.12,.72),iris,smoothstep(.42,.62,r+.12*(fibre-.5))); // warmer round the pupil
  iris*=1.-irisRim*smoothstep(.58,1.05,r); // dark rim
  iris*=smoothstep(pupilRadius-aa-.05,pupilRadius+.10+aa,r);
  let vein=grain(d.xy*vec2f(61.,37.)+f32(place)*11.).x;
  let corner=smoothstep(cornerNears.x,cornerNears.y,abs(d.x));
  let white=eyeWhite(abs(d.x),h.skin.rgb,.1*smoothstep(.62,.8,vein)*detail*(1.-corner));
  let edge=smoothstep(limbusWide.x-aa,limbusWide.y+aa,out);
  f.albedo=mix(iris,white,edge);
  // The upper lid stands before the light. The lower lid hides little.
  let lid=smoothstep(lidShade.x,lidShade.y,base.g);
  let above=smoothstep(-.12,.12,d.y);
  // In the portraits the upper third of an iris is about a stop darker than the lower.
  f.albedo*=mix(mix(1.,.35,above),1.,max(lid,corner*edge))*mix(mix(1.12,lidDims,smoothstep(-.2,.28,d.y)),1.,corner*edge);
  f.rough=mix(.24,.34,edge);f.gloss=mix(glintSize,.34,edge);f.sheen=mix(1.,.3,edge);f.spec=.024;
  f.ao=mix(base.g,cornerSky,corner);
  f.through=edge;                      // for eyeScatter: how much of this is white
  f.strand=world*(side*p.x+up*p.y)*(1.-edge); // and where on the iris it lies
  return f;
}
const strandPixels=vec2f(.12,.45); // share of a strand's width that one pixel covers, from drawn round to flat
@diagnostic(off,derivative_uniformity)
fn hairFinish(local:vec3f,n:vec3f,pos:vec3f,uv:vec2f,v:vec3f,base:vec4f,k:i32,place:i32,px:f32)->HeadFinish{
  let h=heads[place];
  let dx=dpdx(pos);let dy=dpdy(pos);
  let r1=cross(dy,n);let r2=cross(n,dx);
  let det=dot(dx,r1);
  let inv=sign(det)/max(abs(det),1.e-14);
  let along=normalize((r1*dpdx(uv.y)+r2*dpdy(uv.y))*inv+n*1.e-6);
  let across=cross(n,along);
  // A strand has one of 32 patterns. The scalp under them is one ring of many locks.
  let scalp=step(.9,base.r);
  let locks=uv.x*mix(32.,220.,scalp);
  let id=fract(locks);
  let lock=mix(grain(vec2f(floor(locks)*7.+3.,17.)+floor(uv.y*2.)).xyz,vec3f(.5),scalp*.7);
  let strand=grain(vec2f(locks*mix(23.,5.,scalp)+lock.x*60.,uv.y*3.+lock.y*50.));
  let near=1.-smoothstep(.00025,.0012,px);
  // A strand is round. One that is only a pixel or two wide would show a chance point of that
  // round in each pixel, bright or dark, so there it is flat and its shine is spread instead.
  let drawn=1.-smoothstep(strandPixels.x,strandPixels.y,fwidth(locks));
  var f:HeadFinish;
  f.normal=normalize(n+across*((id-.5)*1.1*drawn+(strand.x-.5)*.9*near*drawn)+along*((strand.y-.5)*.3*drawn+(lock.z-.5)*.35));
  f.soft=n;f.strand=normalize(along+across*((lock.x-.5)*.35+(strand.w-.5)*.2*near));
  let brow=k==headFine;
  let lash=brow&&base.g<.5;                       // lashes are packed with little sky, and are darker
  var c=select(h.hair.rgb,h.brow.rgb,brow);
  let grey=select(h.hair.w,h.hair.w*.5,brow);
  let whiten=step(1.-grey*(.7+.6*smoothstep(.06,.08,abs(local.x))),strand.z*.6+lock.x*.4);
  c=mix(c,vec3f(.34,.31,.275),mix(whiten*.85,grey*.4,scalp));
  c=select(c,mix(h.skin.rgb*lidEdge,c,lashSolid),lash);
  c*=mix(1.,.62,scalp)*mix(1.,.55+.9*strand.w,near)*(.8+.4*lock.y);
  f.albedo=c;
  f.rough=mix(.62,.38,drawn);f.gloss=mix(.5,.3,drawn);f.sheen=.22;f.spec=.04;
  if(brow){f.rough=.6;f.sheen=.05;f.spec=.02;f.strand=vec3f(0.);} // brows are dry
  else{f.strand*=select(1.,.45,h.crown.w>.5);}       // combed hair is dressed and shines, a crop less
  f.ao=select(base.g,.8,lash);f.through=0.;
  return f;
}
fn headFinish(local:vec3f,n:vec3f,pos:vec3f,uv:vec2f,world:mat4x4f,v:vec3f,base:vec4f,k:i32,code:f32,px:f32,front:bool)->HeadFinish{
  let place=headPlace(base);
  if(k==headEye){return eyeFinish(local,mat3x3f(normalize(world[0].xyz),normalize(world[1].xyz),normalize(world[2].xyz)),v,base,code,px,place);}
  if(k==headSkin){
    // The inner side of a lid shows only at the corner of an eye, and there it is wet flesh as the lining is.
    let inner=!front&&base.r*255.<127.5;
    return skinFinish(local,n,pos,uv,base,abs(dot(n,v)),px,place,lidShut(headSight(code,local.x)),inner);
  }
  return hairFinish(local,select(-n,n,dot(n,v)>0.),pos,uv,v,base,k,place,px);
}
// A strand throws two highlights across its length: white off its surface,
// moved toward the root by the tilt of its scales, and a broader one in its
// own colour from inside, moved toward the tip. After Kajiya and Kay (1989)
// and Marschner and others (2003); widths and strengths are estimates.
const strandWhite=vec3f(-.07,90.,.055); // shift along the strand, sharpness, strength
const strandOwn=vec3f(.12,22.,.42);
fn strandLight(f:HeadFinish,l:vec3f,v:vec3f,sunlit:f32)->vec3f{
  let dressed=length(f.strand);
  if(dressed<.01){return vec3f(0.);}
  let h=normalize(l+v);
  let lobe=vec2f(dot(normalize(f.strand/dressed+f.soft*strandWhite.x),h),dot(normalize(f.strand/dressed+f.soft*strandOwn.x),h));
  let across=pow(max(vec2f(0.),1.-lobe*lobe),.5*vec2f(strandWhite.y,strandOwn.y));
  let reach=smoothstep(-.3,.6,dot(f.soft,l))*sunlit*dressed*f.ao;
  return (vec3f(across.x*strandWhite.z)+sqrt(max(f.albedo,vec3f(0.)))*across.y*strandOwn.z*.35)*reach;
}
fn headScatter(f:HeadFinish,k:i32,l:vec3f,v:vec3f,nl:f32,sunlit:f32,around:f32)->vec3f{
  if(k==headSkin){return skinScatter(f,l,nl,sunlit,around);}
  if(k==headHair){return strandLight(f,l,v,sunlit);}
  if(k==headEye){return eyeScatter(f,l,nl,sunlit);}
  return vec3f(0.);
}
// The white lets light in and gives it back a few millimetres on, warmer. The
// cornea is a lens: it gathers the lamp on the far side of the iris.
const eyeWrap=vec3f(.45,.30,.22);
const irisGather=.35; // brightening of the far side of the iris (estimate)
fn eyeScatter(f:HeadFinish,l:vec3f,nl:f32,sunlit:f32)->vec3f{
  let s=dot(f.soft,l);
  let round_=sat3((vec3f(s)+eyeWrap)/(1.+eyeWrap));
  let white=(round_*mix(sunlit,sqrt(sunlit),.5)-vec3f(nl*sunlit))*f.through*.7;
  return f.albedo*(white+irisGather*sat(-dot(f.strand,l))*sunlit);
}
// The brow keeps light from above off the lids. The baked sky of the skin (head.ao)
// knows no direction, and the light of a room comes as one direction for the whole head.
// Where the brow's edge is, from the middle of the eye, measured on the three heads that
// use this: metres up, metres forward, and how it falls back toward the temple.
const browUp=.018;const browOut=.0255;const browBack=.3;
const browSoft=.34;                    // tangent of the half width of a lamp, as lampSpread in light.wgsl
const browLeast=.0015;                 // m, the roundness of the edge itself
const browSky=.5;                      // of the light from all round: a level surface under the edge sees half of what is above it
const browHalf=vec2f(.016,.026);       // m to either side of the eye, over which the shade fades
// The share of room light that is left. The crew's own maps are photographs, which hold
// the shade of their brows already: they are left as they are.
fn browShade(p:vec3f,n:vec3f,toward:vec3f,world:mat4x4f,base:vec4f)->f32{
  let place=headPlace(base);
  let share=length(toward);
  if(heads[place].arch.w>.5||share<.001){return 1.;}
  let l=normalize(vec3f(dot(world[0].xyz,toward),dot(world[1].xyz,toward),dot(world[2].xyz,toward)));
  let eye=headEyeAt(place,p.x);
  let r=p-eye.xyz;
  let side=(abs(p.x)-abs(eye.x));
  let rise=browUp-r.y;
  if(l.y<=.05||rise<=0.||abs(side)>browHalf.y){return 1.;}
  let edge=browOut-browBack*side;
  let soft=max(browLeast,rise*browSoft);
  let hidden=smoothstep(soft,-soft,r.z+rise*l.z/l.y-edge)*smoothstep(browHalf.y,browHalf.x,abs(side));
  // Of the light on this point, the part that comes from the lamps (roomLight in light.wgsl).
  let up=max(0.,dot(n,normalize(toward)));
  let lamps=2.*share*up;
  return (1.-hidden*lamps/(1.+lamps))*(1.-hidden*browSky*up);
}
// Light that enters skin leaves a few millimetres on, red the farthest. It
// carries past the edge of a shadow and of the lit side, and through an ear.
const skinWrap=vec3f(.17,.065,.04);
// The sun's map cannot say whether skin that faces away from the sun is in shade: it is always in
// its own. So ask a little way off the skin, which only something else can shade: a helmet, a cap.
const skinClear=vec2f(.012,.02);  // m off the skin, and m toward the sun, which is past an ear
const skinTurns=.12;              // cosine to the sun, below which that point answers instead of the skin
fn skinOpen(s:f32,sunlit:f32,around:f32)->f32{return mix(around,sunlit,smoothstep(0.,skinTurns,s));}
fn skinScatter(f:HeadFinish,l:vec3f,nl:f32,sunlit:f32,around:f32)->vec3f{
  let s=dot(f.soft,l);
  let round_=sat3((vec3f(s)+skinWrap)/(1.+skinWrap));
  let eased=round_*mix(sat3(round_/(2.*skinWrap)),vec3f(1.),.35); // the light dies away, it does not stop
  let near=mix(vec3f(sat(dot(f.broad,l))),vec3f(nl),poreShows);
  let flat_=mix(eased,near,vec3f(.6,.82,.9)); // share that leaves where it entered, and so shows lines, and pores a little
  let open=skinOpen(s,sunlit,around);
  let shade=vec3f(mix(open,sqrt(open),.15),open,open);
  let glow=vec3f(.42,.075,.03)*f.through*sat(-s)*.6*around;
  return f.albedo*(flat_*shade-vec3f(nl*sunlit)+glow);
}
fn sat3(x:vec3f)->vec3f{return clamp(x,vec3f(0.),vec3f(1.));}
// Shade in a fold of skin is red, because the light there came through it.
fn skinShade(ao:f32,albedo:vec3f)->vec3f{return pow(vec3f(ao),mix(vec3f(1.),vec3f(.74,.94,1.),step(.05,albedo.r)));}
