// Launch Complex 39A and the Cape around it. The sky pass draws the ground
// from here out to the horizon. The meshes near the pad (capeGround.wgsl)
// use the same functions, so the edge between them does not show.
// Ground photographed in December 1969 (USDA frame CYS-1KK-113), set on USGS
// National Map imagery: scripts/cape1969.py. That script codes water by hue,
// so blue over green means water and nothing else does.
const capeTurn=.00331;                // grid north of UTM zone 17 from true north, radians
const capeDatum=vec2f(-9.9,16.95);    // metres east and south of the map's middle to the vehicle
const padMapWidth=6144.;              // metres
const coastMapWidth=81920.;
const padMapEdge=vec2f(2270.,3020.);  // metres over which the wider map takes over
const coastMapEdge=vec2f(31800.,40920.);
const padClear=vec2f(430.,520.);      // metres from the vehicle: mown grass inside, scrub outside
const padBase=31.95;                  // metres from the launcher deck down to the ground
fn capeMap(ne:vec2f)->vec2f{
  let en=rotate(vec2f(ne.y,ne.x),capeTurn);
  return vec2f(en.x,-en.y)+capeDatum;
}
// Atlantic shoreline in km east of the map's middle, by km south of it. Near
// the pad it is a fit to the photograph, within about 40 m.
fn shore(y:f32)->f32{
  if(abs(y)<3.){return .989+y*(.8535+y*(-.0115-.0153*y));}
  if(y<1.9){return .621*y+1.152+.123*clamp(y,-3.,1.9);}
  if(y<3.7){return mix(2.566,3.302,(y-1.9)/1.8);}
  if(y<9.3){return mix(3.302,4.50,(y-3.7)/5.6);}
  if(y<13.){return mix(4.50,6.355,(y-9.3)/3.7);}
  if(y<16.1){return mix(6.355,7.91,(y-13.)/3.1);}
  if(y<19.2){return mix(7.91,3.731,(y-16.1)/3.1);}
  if(y<23.){return mix(3.731,.783,(y-19.2)/3.8);}
  if(y<27.){return mix(.783,-.036,(y-23.)/4.);}
  return -.045+.006*(y-27.);
}
// Sunlight and skylight on level ground of unit reflectance, and the share
// of it that is the direct beam.
struct CapeLight{level:vec3f,direct:f32}
fn capeLight()->CapeLight{
  let beam=sat(g.sun.y)*g.beam.y;
  let share=beam/max(.00001,beam+g.daylight.x);
  let exposure=min((beam+g.daylight.x)*g.daylight.y/.758,1.2);
  let climb=smoothstep(20.,1600.,g.geo.y);
  return CapeLight(vec3f(1.26,1.227,1.08)*(.56+.53*sqrt(sat(g.sun.y)))*mix(exposure,1.,climb),
    mix(share,.454,smoothstep(0.,1600.,g.geo.y)));
}
// Light on a face. `facing` is its cosine to the Sun over that of level ground.
fn capeLit(l:CapeLight,facing:f32,sunlit:f32,open:f32)->vec3f{
  return l.level*(l.direct*facing*sunlit+(1.-l.direct)*open);
}
// Height of scrub in metres, from noise a few metres across. `amount` is how
// much of the ground it covers.
const compact=false;  // phones: renderer.ts sets it, and the scrub loses its shade
const thicket=3.1;   // metres a noise texel
const shrub=1.05;
fn scrubHeight(p:vec2f,amount:f32,fine:f32)->f32{
  let broad=grain(p/thicket).g;
  let small=grain(rotate(p,.9)/shrub).r;
  return amount*(3.*smoothstep(.75-.55*amount,1.02,broad)+fine*.9*small);
}
// Rough grass, m: tussocks standing over a shorter, drier turf.
const tussock=1.7;
const wisp=.52;
fn meadowHeight(p:vec2f,fine:f32)->f32{
  return .42*smoothstep(.38,.8,grain(rotate(p,.35)/tussock).g)+fine*.24*smoothstep(.3,.85,grain(rotate(p,1.7)/wisp).r);
}
struct CapeGround{albedo:vec3f,water:f32,photo:vec3f,facing:f32,open:f32}
fn capePhoto(d:vec2f,metres:f32)->vec3f{
  let k=max(abs(d.x),abs(d.y));
  let near=1.-smoothstep(padMapEdge.x,padMapEdge.y,k);
  let lod=log2(max(.0001,metres));
  var photo=vec3f(0.);
  if(near<1.){
    photo=textureSampleLevel(coastMap,linearS,d/coastMapWidth+.5,lod+log2(f32(textureDimensions(coastMap).x)/coastMapWidth)).rgb;
  }
  if(near>0.){
    let t=textureSampleLevel(padMap,linearS,d/padMapWidth+.5,lod+log2(f32(textureDimensions(padMap).x)/padMapWidth)).rgb;
    photo=mix(photo,t,near);
  }
  return photo;
}
// Land cover. The photograph gives tone and pattern down to about 2 m. Below
// that the ground gains invented cover that follows the photograph's own tone:
// scrub with height and shade where it is dark, mown grass by the pad, sand
// where it is bright. Each scale fades where a pixel can no longer hold it.
// `toSun` points along the ground to the Sun, in map axes, and `climb` is the
// tangent of its elevation.
const tuftSize=.73;
const bladeSize=.17;
const stemSize=.041;
fn capeLand(d:vec2f,metres:f32,across:f32,toSun:vec2f,climb:f32)->CapeGround{
  let grainSize=sqrt(metres*across);
  let near=1.-smoothstep(1.2,4.,grainSize);
  // Break the soft edges of an enlarged photograph into ragged ones.
  var at=d;
  if(near>0.){at+=near*((grain(d/2.3).xy-.5)*2.2+(grain(d/.61).xy-.5)*.7);}
  let photo=capePhoto(at,metres);
  let water=max(smoothstep(.0,.05,photo.b-photo.g),smoothstep(500.,900.,d.x-shore(d.y*.001)*1000.));
  var rgb=toLinear(photo);
  let tone=dot(rgb,vec3f(.2126,.7152,.0722));
  // The film's shadows are crushed and its sand burnt out.
  rgb=mix(vec3f(tone),rgb,.86)*mix(1.45,1.,smoothstep(.02,.16,tone))*mix(1.,.74,smoothstep(.3,.72,tone));
  let bare=smoothstep(.2,.42,tone);
  // Between grass and sand lies thin grass on sand, not yellow ground.
  rgb=mix(rgb,tone*vec3f(1.12,1.,.8),.6*smoothstep(.1,.26,tone)*(1.-water));
  // Broad drifts of drier and greener growth. The photograph is black and
  // white, so its colour cannot show them.
  let drift=(grain(d/61.).r+.6*grain(rotate(d,1.2)/23.).g)/1.6-.5;
  let fade=1.-smoothstep(12.,60.,grainSize);
  rgb*=mix(vec3f(1.),vec3f(1.+.2*drift,1.+.06*drift,1.-.06*drift),fade*(1.-bare));
  // July is the wet season: greener than the December tone of the map.
  rgb*=mix(vec3f(.95,1.05,.98),vec3f(1.),max(bare,water));
  var facing=1.;
  var open=1.;
  if(near>0.&&water<1.){
    let wild=smoothstep(padClear.x,padClear.y,length(d-capeDatum));
    let amount=wild*(1.-smoothstep(.055,.17,tone));
    if(!compact&&amount>.01){
      let fine=1.-smoothstep(.5,1.4,grainSize/shrub);
      let here=scrubHeight(d,amount,fine);
      let next=scrubHeight(d+toSun*1.3,amount,fine);
      let far=scrubHeight(d+toSun*3.4,amount,fine);
      let shade=max(next-here-1.3*climb,far-here-3.4*climb);
      let dark=1.-.78*smoothstep(0.,.8,shade);
      let lean=clamp(1.-.5*(next-here),.35,1.5);
      facing=mix(1.,1.16*lean*dark,near*amount);
      open=mix(1.,.62+.24*here,near*amount);
    }
    let grass=(1.-amount)*(1.-bare)*(1.-smoothstep(.55,1.5,grainSize/tussock));
    if(!compact&&grass>.01){
      let fine=1.-smoothstep(.5,1.4,grainSize/wisp);
      let here=meadowHeight(d,fine);
      let next=meadowHeight(d+toSun*.38,fine);
      let far=meadowHeight(d+toSun*.95,fine);
      let shade=max(next-here-.38*climb,far-here-.95*climb);
      let dark=1.-.6*smoothstep(-.1,.2,shade);
      facing*=mix(1.,1.1*clamp(1.-1.5*(next-here),.4,1.5)*dark,grass);
      open*=mix(1.,.66+.8*here,grass);
      // The tall growth is the green one, the turf between it is straw.
      rgb*=mix(vec3f(1.),mix(vec3f(1.2,1.08,.92),vec3f(.78,.9,.72),smoothstep(.05,.45,here)),grass);
    }
    let tufts=1.-smoothstep(.6,1.6,grainSize/tuftSize);
    let blades=1.-smoothstep(.6,1.6,grainSize/bladeSize);
    let tuft=grain(rotate(d,.9)/tuftSize).r;
    var cover=(grain(d/2.1).g-.5)*.34*near+(tuft-.5)*.6*tufts;
    if(blades>0.){
      cover+=(grain(d*vec2f(1.15,1.)/bladeSize).b-.5)*.8*blades;
      let stems=1.-smoothstep(.6,1.6,grainSize/stemSize);
      cover+=(grain(rotate(d,2.1)/stemSize).g-.5)*.5*stems;
    }
    let dry=smoothstep(.3,.8,grain(d/7.7).b+.4*(tuft-.5)*tufts);
    let tint=mix(mix(vec3f(.93,1.,.9),vec3f(1.07,1.02,.93),dry),vec3f(1.),bare);
    rgb*=mix(vec3f(1.),tint,near)*max(.2,1.+cover*mix(1.,.3,bare));
  }
  return CapeGround(max(rgb,vec3f(0.)),water,photo,facing,open);
}
// Water of the Atlantic, the lagoons and the canals: a body colour from depth
// and stain, the sky in it, and the Sun's glitter from the spread of slopes
// that a light wind raises (Cox and Munk, 1954).
const lightWind=3.5;       // m/s. An estimate for that morning, not a record.
const waterF0=.02;
// Sky that low water mirrors, with its cloud. High up the drawn sky is not
// the one over the water.
fn capeSky(r:vec3f)->vec3f{
  return mix(localSky(r,2.),clearAir(r),smoothstep(2000.,9000.,g.geo.y));
}
fn capeWater(d:vec2f,ne:vec2f,v:vec3f,metres:f32,photo:vec3f,l:CapeLight,cloud:f32)->vec3f{
  let offshore=d.x-shore(d.y*.001)*1000.;
  let sea=smoothstep(-90.,60.,offshore);
  let tone=dot(photo,vec3f(.3,.59,.11));
  // Depth from distance off the beach, and pale shoals from the photograph.
  let deep=smoothstep(40.,2600.,offshore);
  let shoal=smoothstep(.36,.62,tone);
  let salt=mix(vec3f(.026,.066,.068),vec3f(.007,.026,.046),deep);
  let stained=mix(vec3f(.017,.023,.018),vec3f(.052,.061,.042),shoal);
  var body=mix(stained,salt*mix(1.,1.5,shoal*(1.-deep)),sea);
  let clock=g.eye.w;
  let chop=mix(.45,1.,sea);
  let fine=1.-smoothstep(.4,2.2,metres);
  let broad=1.-smoothstep(3.,14.,metres);
  var slope=vec2f(0.);
  if(broad>0.){
    slope=(grain(ne/6.7+vec2f(.21,.07)*clock).xy+grain(rotate(ne,.7)/9.1-vec2f(.06,.17)*clock).yx-1.)*.05*broad;
    if(fine>0.){slope+=(grain(ne/1.9+vec2f(-.32,.43)*clock).xy-.5)*.09*fine;}
  }
  slope*=chop;
  let n=normalize(vec3f(slope.x,1.,slope.y));
  let face=max(.02,-dot(v,n));
  // Slopes too small to draw still lift the reflection toward brighter sky.
  let spread=(.003+.00512*lightWind*chop)*mix(1.,.55,broad);
  var r=reflect(v,n);
  r=normalize(vec3f(r.x,abs(r.y)+.9*sqrt(spread),r.z));
  let fresnel=waterF0+(1.-waterF0)*pow(1.-max(face,.7*sqrt(spread)),5.)*.82;
  let h=normalize(g.sun.xyz-v);
  let tilt=max(.05,dot(h,n));
  let steep=(1.-tilt*tilt)/(tilt*tilt);
  let glitter=exp(-steep/spread)/(spread*pow(tilt,4.)*4.*max(.12,-v.y));
  let hf=waterF0+(1.-waterF0)*pow(1.-sat(dot(h,g.sun.xyz)),5.);
  let sun=l.level*l.direct/max(.1,g.sun.y);
  // Surf: three lines of breakers that run in along the beach. Blurred, the
  // map's own waterline gives the distance to it.
  var foam=0.;
  let reach=max(abs(d.x),abs(d.y));
  if(sea>.5&&reach<padMapEdge.x&&offshore<260.){
    let px=f32(textureDimensions(padMap).x);
    let soft=textureSampleLevel(padMap,linearS,d/padMapWidth+.5,log2(48.*px/padMapWidth)).rgb;
    let off=smoothstep(-.09,.11,soft.b-soft.g)*96.-40.;
    let along=grain(vec2f(d.y+.6*d.x,d.x*.2)/37.).r+.5*grain(vec2f(d.y,clock)/11.).g;
    for(var i=0;i<3;i++){
      let life=fract(clock/9.+f32(i)/3.+.12*along);
      let line=mix(44.,-3.,life)+9.*(along-.7);
      let width=mix(1.2,5.5,life)+metres;
      foam=max(foam,(1.-smoothstep(.4*width,width,abs(off-line)))*smoothstep(0.,.25,life)*smoothstep(.42,.95,along+.35*life)*min(1.,3./metres));
    }
    foam=max(foam,.6*(1.-smoothstep(0.,7.+metres,abs(off)))*(.5+.5*along));
    body=mix(body,vec3f(.12,.15,.115),.6*(1.-smoothstep(0.,60.,off)));
  }
  let lit=l.level*(1.-l.direct+l.direct*cloud);
  var color=body*lit*(1.-fresnel)+capeSky(r)*fresnel+min(sun*hf*glitter*cloud,vec3f(4.));
  return mix(color,vec3f(.68,.7,.7)*lit,sat(foam)*.85);
}
fn localHorizon(upper:f32)->vec3f{
  let dawn=(1.-smoothstep(.063,.42,g.sun.y))*select(0.,1.,g.geo.x==0.||g.geo.x==5.);
  let base=mix(vec3f(.549,.662,.805),vec3f(.384,.331,.37),dawn);
  return mix(base,vec3f(.172,.386,.711),upper);
}
// The air between the ground and the eye: visibility 16 km at the surface
// (AS-506 flight evaluation, table A-1), from the column's gas and dust.
// Haze throws light forward, so it is brighter toward the Sun and thinner
// looking down with the Sun behind.
const capeGas=vec3f(.233,.28,.349);
fn capeAir(color:vec3f,v:vec3f,dist:f32,h:f32,cosine:f32,horizon:vec3f)->vec3f{
  let mass=slantMass(cosine);
  let along=dist/h*(1.-exp(-h/vec2f(8420.,1200.)));
  let path=min(mass,along);
  let fog=1.-exp(-gasTau*path.x-capeGas*path.y);
  let toSun=dot(v,g.sun.xyz);
  let down=smoothstep(.04,.6,-v.y);
  return mix(color,horizon*mix(1.,.62+.3*max(0.,toSun),down),fog);
}
// Width of a pixel on the ground: the short side of its footprint, and the
// mean of both sides.
fn capeFootprint(dist:f32,down:f32)->vec2f{
  let across=dist*2.*g.forward.w/g.screen.y;
  return vec2f(across,across*inverseSqrt(max(.025,down)));
}
// The cloud image is a jittered estimate at about half the screen's size:
// each texel takes its samples at its own offset along the ray. Reconstruct
// it with a tent over the neighbouring texels, so the jitter averages out
// instead of showing as speckle at thin cloud edges.
fn resolvedWeather(uv:vec2f)->vec4f{
  let size=vec2f(textureDimensions(weatherMap).xy);
  let d=select(.75/size,.75/size.yx,g.screen.x<g.screen.y);
  return .25*(weatherScreen(uv+d,0)+weatherScreen(uv-d,0)+weatherScreen(uv+vec2f(d.x,-d.y),0)+weatherScreen(uv+vec2f(-d.x,d.y),0));
}
