// All detail lives in Earth-fixed directions. A view change, time warp or
// date-line crossing cannot slide the clouds, light or terrain in screen space.
fn terrestrial(n:vec3f)->vec3f{
  if(g.eq0.w<.5){
    let a=rotate(n.yz,-g.geo.w);
    return vec3f(rotate(vec2f(a.x,n.x),g.geo.z),-a.y);
  }
  return vec3f(dot(n,g.eq0.xyz),dot(n,g.eq90.xyz),dot(n,g.pole.xyz));
}
fn toSky(n:vec3f)->vec3f{
  return n.x*g.eq0.xyz+n.y*g.eq90.xyz+n.z*g.pole.xyz;
}
// Mode 7 can also be a detached observer moving along the transfer.
// The atmospheric table is only repurposed in high vacuum.
fn transferEarth()->bool{
  return (g.geo.x==1.||g.geo.x==7.)&&g.columns[10].x== -5337.;
}
fn filmExposure()->f32{
  if(g.geo.x==9.){return 1.;}
  return select(0.,1.-smoothstep(.25,.50,g.earth.w),transferEarth());
}
fn globeUV(n:vec3f)->vec2f{
  return vec2f(fract(.5+atan2(n.y,n.x)/TAU),.5-asin(clamp(n.z,-1.,1.))/PI);
}
fn mapColor(st:vec2f,lod:f32)->vec3f{
  let base=textureSampleLevel(earthMap,linearS,st,lod).rgb;
  if(g.earth.w<.68||g.eq0.w<.5||lod>-.05){return base;}
  let t=st*vec2f(12.,6.);
  let cell=vec2i(floor(t));
  let key=(cell.x&1)+2*(cell.y&1);
  if(i32(g.mapIds[key])!=cell.x+12*cell.y){return base;}
  let rel=fract(t);
  let band=textureSampleLevel(detailMap,linearS,(rel*1800.+3.)/1806.,key,0.).rgb;
  let q=vec2f(abs(fract(st.x-.5-g.geo.z/TAU+.5)-.5)*TAU,abs(.5-st.y-g.geo.w/PI)*PI);
  let a=1.-smoothstep(.185,.2618,max(q.x,q.y));
  return mix(base,band,a*g.mapWeights[key]*(1.-smoothstep(-2.37,-.07,lod)));
}
// Column-centre radii in units of the Earth radius. The two banks
// have finite geometric depth, with liquid water below and ice above.
const lowCloudRadius=2.4/6371.;
const highCloudRadius=10.5/6371.;
const lowThickness=1.4/6371.;
const highThickness=2.1/6371.;
// Fully condensed transport depth (1-g) 3W/(2ρr_eff), W in kg/m².
// Liquid 0.168, 12 µm, g=.85. Ice-equivalent 0.084, 35 µm, g=.77.
const liquidTau=3.15;
const iceTau=.828;
fn advect(p:vec3f,high:bool)->vec3f{
  let angle=g.eq90.w*select(5./6373400.,-22./6381500.,high);
  return vec3f(rotate(p.xy,angle),p.z);
}
fn shellOffset(cosine:f32,h:f32)->f32{
  let d=(2.+h)*h;
  return d/(sqrt(max(0.,cosine*cosine+d))+cosine);
}
// cos is the local incidence at the centre. Negative offsets reach the
// bottom of the layer. Clip the top at the eye when crossing a cloud.
fn chord(c:f32,r:f32,depth:f32,range:f32)->vec2f{
  let h=.5*depth/r;
  return vec2f(r*shellOffset(c,-h),min(range,r*shellOffset(c,h)));
}
const gasTau=vec3f(.049323,.097275,.221292);
const dustTau=vec3f(.071171,.08,.092065);
// Both earlier users of the global map alone: distant film exposures.
fn regionalCloud(n:vec3f,foot:f32,high:bool)->f32{
  let base=globalCloud(n,foot,0.);
  if(base<.017){return 0.;}
  let p=select(n,n+vec3f(.051,.099,.051),high);
  let broad=noise(p*227.)-.5;
  var shape=.57*broad;
  if(!high){shape=.503*broad+.28*(noise(p*897.43+12.11)-.5);}
  return base*.963+(.84+.8*base)*shape*(1.-smoothstep(4.,25.,foot))*smoothstep(.017,.128,base);
}
fn globalCloud(n:vec3f,foot:f32,bias:f32)->f32{
  let lod=log2(max(.001,foot*f32(textureDimensions(cloudMap).x)/(TAU*6371.)));
  return textureSampleLevel(cloudMap,linearS,globeUV(n),max(lod,0.)+bias).r;
}
// Real cloud at 250 m a pixel fills in what the 5 km global map cannot
// hold. Four repeating patches (scripts/cloud-tiles.py) store the rank of
// each pixel, so clouds fill the fraction c of a patch where rank > 1-c.
// The patches are fixed to the moving air.
const cloudPatches=4;
const patchKm=451.5;
const finePatch=6.37;  // The same patches again, 71 km across
struct Chart{first:vec2f,second:vec2f,share:f32,}
// A plain repeat showed as one pattern stamped over the ocean. The air is cut
// into tetrahedral cells instead. Each cell lays a patch flat on its own tangent
// plane with its own turn, place and size, and the two nearest cells blend.
const patchCell=19.;   // Lattice steps per Earth radius: 335 km, under one patch
const fineCell=118.;   // 54 km, under one repeat of the fine patch
const seam=.1;         // Corner weight over which two cells blend, about 30 km
struct Cells{a:mat2x4f,b:mat2x4f,share:f32,}
fn hash33(p:vec3f)->vec3f{
  var q=fract(p*vec3f(.1031,.1030,.0973));
  q+=dot(q,q.yxz+33.33);
  return fract((q.xxy+q.yxx)*q.zyx);
}
// Rows of a patch's axes in cell id. Ice fibres keep to within about 30
// degrees of the parallels, where the winds aloft blow. Low cloud turns freely.
fn cellAxes(id:vec3f,scale:f32,ice:bool)->mat2x4f{
  let h=hash33(id+71.);
  let centre=normalize(id-dot(id,vec3f(1./6.)));
  let axis=select(h-.5,vec3f(0.,0.,1.)+.9*(h-.5),ice);
  let east=normalize(cross(axis,centre));
  let size=scale*(.86+.3*h.z);
  return mat2x4f(vec4f(east*size,h.x*7.),vec4f(cross(centre,east)*size,h.y*7.));
}
fn cloudCells(n:vec3f,rate:f32,scale:f32,ice:bool)->Cells{
  let p=n*rate;
  let skewed=p+dot(p,vec3f(1./3.));
  let base=floor(skewed);
  let f=skewed-base;
  let g=step(f.yzx,f);
  let l=1.-g;
  let one=min(g,l.zxy);
  let two=max(g,l.zxy);
  let hi=max(f.x,max(f.y,f.z));
  let lo=min(f.x,min(f.y,f.z));
  let mid=f.x+f.y+f.z-hi-lo;
  // Weights of the four corners of the tetrahedron. Keep the best two and the
  // weight of the third.
  var corner=base;var other=base+one;
  var w=vec3f(1.-hi,hi-mid,0.);
  if(w.y>w.x){w=w.yxz;other=base;corner=base+one;}
  let c2=mid-lo;
  if(c2>w.x){w=vec3f(c2,w.xy);other=corner;corner=base+two;}
  else if(c2>w.y){w=vec3f(w.x,c2,w.y);other=base+two;}
  else{w.z=c2;}
  if(lo>w.x){w=vec3f(lo,w.xy);other=corner;corner=base+1.;}
  else if(lo>w.y){w=vec3f(w.x,lo,w.y);other=base+1.;}
  else{w.z=max(w.z,lo);}
  // The second cell has gone before a third takes its place.
  var c:Cells;
  c.share=.5+.5*smoothstep(0.,1.,(w.x-w.y)/max(.00001,min(seam,w.x-w.z)));
  c.a=cellAxes(corner,scale,ice);
  if(c.share<1.){c.b=cellAxes(other,scale,ice);}
  return c;
}
fn patchCells(n:vec3f,ice:bool)->Cells{return cloudCells(n,patchCell,6371./patchKm,ice);}
fn fineCells(n:vec3f)->Cells{return cloudCells(n,fineCell,finePatch*6371./patchKm,false);}
fn chartAt(n:vec3f,c:Cells)->Chart{
  let p=vec4f(n,1.);
  var at=Chart(p*c.a,vec2f(0.),c.share);
  if(c.share<1.){at.second=p*c.b;}
  return at;
}
fn between2(a:Chart,b:Chart,t:f32)->Chart{
  return Chart(mix(a.first,b.first,t),mix(a.second,b.second,t),a.share);
}
fn patchLod(km:f32)->f32{
  return log2(max(.001,km*f32(textureDimensions(detailMap).x)/patchKm));
}
// Blending ranks narrows their spread. Restore it about the median.
fn cloudRank(c:Chart,kind:vec4f,lod:f32)->f32{
  var r=dot(textureSampleLevel(detailMap,repeatS,c.first,cloudPatches,lod),kind)-.5;
  if(c.share<1.){
    let other=dot(textureSampleLevel(detailMap,repeatS,c.second,cloudPatches,lod),kind)-.5;
    r=mix(other,r,c.share)/sqrt(sqr(c.share)+sqr(1.-c.share));
  }
  return r;
}
fn fineRank(c:Chart,kind:vec4f,lod:f32)->f32{
  let turn=mat2x2f(.8,.6,-.6,.8)*finePatch;
  return cloudRank(Chart(turn*c.first,turn*c.second,c.share),kind,lod);
}
// Scattered cumulus, broken banks and closed cells by regional cover.
fn cloudKind(broad:f32)->vec4f{
  let sparse=1.-smoothstep(.07,.19,broad);
  let full=smoothstep(.27,.46,broad);
  let w=vec3f(sparse,max(0.,1.-sparse-full),full);
  return vec4f(w/length(w),0.);
}
// The recovery force reported six tenths of cloud over the splash point of
// 24 July 1969. The modern map is nearly clear there, so write broken trade-wind
// cloud over it, in clusters and lanes tens of kilometres wide. The place is
// 13.3 N, 169.15 W in the moving air at splashdown (recoverySite in weather.ts).
const recoverySite=vec3f(-.718026,-.656899,.230050);
const recoveryReach=vec2f(.055,.125);  // Earth radii: full to 350 km, none at 800
const brokenCloud=.29;                 // Map brightness that leaves six tenths covered
fn lowMap(n:vec3f,foot:f32,bias:f32)->f32{
  let map=globalCloud(n,foot,bias);
  let away=distance(n,recoverySite);
  if(away>=recoveryReach.y){return map;}
  let clusters=noise(n*211.)-.5+.6*(noise(n*493.+9.7)-.5);
  return mix(brokenCloud+.23*clusters,map,smoothstep(recoveryReach.x,recoveryReach.y,away));
}
// Fraction of the sky covered by a bank, from the brightness of the map.
fn lowCover(b:f32)->f32{return smoothstep(.015,.56,b);}
fn highCover(b:f32)->f32{return .66*smoothstep(.12,.66,b);}
// Vertical transport depth. A complete deck at its median rank holds the
// reference column, its domes twice as much and its lanes almost none. The
// last factor thins the margins, so that sea shows through a cloud's edge.
fn cloudColumn(x:f32,k:f32)->f32{return 2.*k*max(0.,x)*sat(.25+2.*x);}
// Mean opacity when every rank from 0 to 1 falls inside one pixel. Within
// 0.02 of the integral of the column above for depths between 1.6 and 17.
fn meanOpacity(cover:f32,tau:f32)->f32{
  let solid=cover-.05*(1.-exp(-20.*cover));
  return solid-(1.-exp(-tau*solid))/tau;
}
// Top of the cloud as a fraction of the bank. Small clouds are shallow.
fn cloudTop(x:f32)->f32{return sqrt(sat(x));}
fn condensed(cover:f32,high:bool)->f32{
  let density=select(smoothstep(.137,.713,cover),smoothstep(.221,1.,cover),high);
  return density*density;
}
// At tens of km per pixel the brightness map averages clear and cloudy
// patches. Average transmission over area instead of filling the whole
// pixel with the mean water path. Use the same closure for cast shadows.
fn cloudArea(base:f32,high:bool)->f32{
  let coverage=sat((base-.018)/.943);
  return coverage*coverage*select(.95,.92,high);
}
fn unresolved(foot:f32)->f32{
  return filmExposure()*smoothstep(1.6,9.,foot);
}
// Opacity, direct sunlight and skylight leaving the cloud toward the eye.
fn photographicCloud(pos:vec3f,s:vec3f,foot:f32,path:f32,high:bool)->vec2f{
  let base=regionalCloud(advect(pos,high),foot,high);
  if(base<select(.018,.11,high)){return vec2f(0.);}
  let k=select(liquidTau,iceTau,high);
  let half=exp(-.5*k*path);
  let alpha=cloudArea(base,high)*(1.-half*half);
  let mu=max(.08,dot(pos,s));
  let shade=exp(-k*vec2f(.121,.59)*condensed(base,high)/mu);
  let lit=select(.498,.647,high)+select(.533,.38,high)*mix(shade.y,shade.x,1./(1.+half));
  return vec2f(alpha,lit);
}
// The ground shadow reuses the cloud type and cells of the bank above the pixel.
var<private> regionalBrightness:f32;
var<private> lowCells:Cells;
var<private> lowCellsReady=false;
fn lowCloud(pos:vec3f,s:vec3f,view:vec3f,range:f32,cosine:f32,foot:f32)->vec3f{
  let r=1.+lowCloudRadius;
  let span=chord(cosine,r,lowThickness,range);
  let lengthRay=span.y-span.x;
  if(lengthRay<=0.){return vec3f(0.);}
  let n=advect(pos,false);
  let broad=lowMap(n,foot,3.4);
  regionalBrightness=broad;
  if(broad<.004){return vec3f(0.);}
  let v=advect(view,false);
  let top=normalize(n*r-v*span.y);
  let floor_=normalize(n*r-v*span.x);
  let cells=patchCells(n,false);
  lowCells=cells;
  lowCellsReady=true;
  let a=chartAt(top,cells);
  let b=chartAt(floor_,cells);
  let kind=cloudKind(broad);
  // The pixel is long on a slanting deck. Filter most of that length, and
  // a little beyond it, since the threshold sharpens what the filter blurs.
  let lod=patchLod(foot*pow(max(cosine,.03),.2))+.75;
  // Bend the 5 km grid of the global map so that no edge runs along it.
  let bend=.00052*sin(n.zxy*940.+2.1*sin(n.yzx*2270.))*(1.-smoothstep(1.,4.,foot));
  // Written cloud over the recovery area has no such grid. Read it once.
  var b0=broad;
  var b1=broad;
  if(distance(n,recoverySite)>recoveryReach.x){
    b0=lowMap(top+bend,foot,0.);
    b1=lowMap(floor_+bend,foot,0.);
  }
  let cover0=lowCover(b0);
  let cover1=lowCover(b1);
  if(max(cover0,cover1)<=.001){return vec3f(0.);}
  let blur=smoothstep(2.6,5.6,lod);
  let quality=smoothstep(.49,.87,g.screen.z);
  // Find where the ray meets the relief of the cloud tops.
  // Below the horizon the Sun casts no light on relief, only on the air.
  let sunlit=dot(pos,s)>-.02;
  let wanted=mix(1.,mix(2.,mix(4.6,1.,smoothstep(.2,.8,cosine)),quality),1.-blur);
  let steps=select(1,i32(round(wanted)),sunlit);
  var t0=0.;
  var d0=-.6;
  var t=1.;
  var x=0.;
  for(var i=1;i<=steps;i++){
    let t1=f32(i)/f32(steps);
    x=cloudRank(between2(a,b,t1),kind,lod)-.5+mix(cover0,cover1,t1);
    let d1=cloudTop(x)-(1.-t1);
    if(d1>0.){
      t=mix(t0,t1,clamp(-d0/(d1-d0),0.,1.));
      break;
    }
    t0=t1;d0=d1;
  }
  let hit=between2(a,b,t);
  let cover=mix(cover0,cover1,t);
  let fineLod=lod+log2(finePatch)-.35;
  let fine=select(0.,1.-smoothstep(2.2,5.,fineLod),sunlit);
  let coarse=cloudRank(hit,kind,lod);
  var rank=coarse;
  let point=mix(top,floor_,t);
  var small:Cells;
  if(fine>0.){
    small=fineCells(point);
    rank+=.36*fine*cloudRank(chartAt(point,small),kind,fineLod)*smoothstep(-.1,.25,coarse+cover-.2);
  }
  let there=rank-.5+cover;
  x=mix(there,max(there,x*.5),.7);
  let raised=.36*fine*smoothstep(-.1,.25,coarse+cover-.2);
  let tau=2.*liquidTau;
  let path=min(lengthRay/lowThickness,2.6);
  let alpha=mix(1.-exp(-cloudColumn(x,liquidTau)*path),meanOpacity(cover,tau*path),blur);
  if(alpha<=.0005){return vec3f(0.);}
  // March toward the Sun over the same relief. Its shadow on neighbours
  // has the length set by the thickness of the bank and the solar height.
  let sun=advect(s,false);
  let up=normalize(point);
  let mu=dot(up,sun);
  let height=cloudTop(x);
  var shadow=0.;
  var slope=0.;
  if(sunlit&&blur<1.){
    let reach=(sun-up*mu)*(lowThickness/max(mu,.14));
    let far=chartAt(up+reach,cells);
    // A high Sun casts short shadows. The last, longest sample adds nothing.
    let taps=select(2,3,quality>.5&&mu<.72);
    for(var i=0;i<taps;i++){
      let f=select(select(.8,.36,i==1),.11,i==0);
      let shift=between2(hit,far,f);
      var r=cloudRank(shift,kind,lod+.8*f32(i));
      if(i==0){
        if(fine>0.){r+=raised*cloudRank(chartAt(up+reach*f,small),kind,fineLod);}
        slope=x-(r-.5+cover);
      }
      let h=cloudTop(r-.5+cover);
      shadow=max(shadow,(h-height-f)*(1.-.22*f32(i)));
    }
  }
  // Thick cloud returns most light. Thin cloud and lanes are greyer.
  let body=mix(.20,.80,pow(sat(x),.85));
  let direct=body*exp(-3.8*max(0.,shadow))*(1.+2.4*clamp(slope,-.36,.26));
  let ambient=.24+.56*height*height;
  let even=mix(.52,.66,cover);
  return vec3f(alpha,mix(direct,even,blur),mix(ambient,.68,blur));
}
fn highCloud(pos:vec3f,s:vec3f,view:vec3f,range:f32,cosine:f32,foot:f32)->vec3f{
  let span=chord(cosine,1.+highCloudRadius,highThickness,range);
  let lengthRay=span.y-span.x;
  if(lengthRay<=0.){return vec3f(0.);}
  let n=advect(pos,true);
  let cover=highCover(globalCloud(n,foot,2.6));
  if(cover<=.001){return vec3f(0.);}
  let lod=patchLod(foot*pow(max(cosine,.03),.28));
  let blur=smoothstep(2.6,5.6,lod);
  let kind=vec4f(0.,0.,0.,1.);
  let c=chartAt(n,patchCells(n,true));
  // Ice falls out in long fibres. Stretch the patch along one direction.
  let comb=mat2x2f(.52,.21,-.37,1.1);
  var x=cloudRank(Chart(comb*c.first,comb*c.second,c.share),kind,lod);
  x+=cover-.5;
  if(x> -.19){x+=.38*fineRank(Chart(comb*c.first*.43,comb*c.second*.43,c.share),kind,lod+1.45);}
  if(x<=0.&&blur<=0.){return vec3f(0.);}
  let path=min(lengthRay/highThickness,3.);
  let tau=2.*iceTau*path;
  let alpha=mix(1.-exp(-cloudColumn(x,iceTau)*path),meanOpacity(cover,tau),blur);
  return vec3f(alpha,.56+.16*sat(x),.8);
}
fn cloudLayer(pos:vec3f,s:vec3f,view:vec3f,range:f32,cosine:f32,high:bool)->vec3f{
  let foot=max(.001,range*6371.*g.forward.w*2./g.screen.y/max(cosine,.03));
  let far=unresolved(foot);
  var out=vec3f(0.);
  if(far<1.){
    if(high){out=highCloud(pos,s,view,range,cosine,foot);}
    else{out=lowCloud(pos,s,view,range,cosine,foot);}
  }
  if(far>0.){
    let r=1.+select(lowCloudRadius,highCloudRadius,high);
    let depth=select(lowThickness,highThickness,high);
    let span=chord(cosine,r,depth,range);
    let film=photographicCloud(pos,s,foot,max(0.,span.y-span.x)/depth,high);
    let alpha=mix(out.x,film.x,far);
    out=vec3f(alpha,mix(out.yz*out.x,film.yy*film.x,far)/max(.00001,alpha));
  }
  return out;
}
fn cloudShadow(dir:vec3f,s:vec3f,mu:f32,foot:f32,h:f32,high:bool)->f32{
  let t=shellOffset(max(mu,0.),h);
  let n=advect((dir+s*t)/(1.+h),high);
  // Project the solar disk into the same advected density field.
  let width=max(foot,2.*g.beam.w*t*6371.);
  let c=(mu+t)/(1.+h);
  let k=select(liquidTau,iceTau,high);
  let far=unresolved(width);
  var shade=0.;
  if(far<1.){
    var b=0.;
    if(high){b=globalCloud(n,width,2.6);}else{b=lowMap(n,width,0.);}
    let cover=select(lowCover(b),highCover(b),high);
    if(cover>.001){
      let mean=meanOpacity(cover,2.*k/c);
      if(high){
        // Ten kilometres up, thin ice casts a shadow with no sharp detail.
        shade=mean;
      }else{
        let lod=patchLod(width);
        if(!lowCellsReady){lowCells=patchCells(n,false);}
        let x=cloudRank(chartAt(n,lowCells),cloudKind(regionalBrightness),lod)-.5+cover;
        // The ground shadow uses the centre-path secant. The camera ray
        // above integrates along the full finite chord.
        shade=mix(1.-exp(-cloudColumn(x,k)/c),mean,smoothstep(2.6,5.6,lod));
      }
    }
  }
  if(far>0.){
    let base=regionalCloud(n,width,high);
    shade=mix(shade,cloudArea(base,high)*(1.-exp(-k/c)),far);
  }
  return shade;
}
fn cloudLight(n:vec3f,s:vec3f,h:f32)->f32{
  let dip=sqrt(h*(2.+h))/(1.+h);
  return smoothstep(-g.beam.w,g.beam.w,dot(n,s)+dip);
}
fn airColor(mu:f32,vSun:f32)->vec3f{
  let twilight=smoothstep(-.174,.075,mu);
  let orange=vec3f(1.,.275,.061);
  let rayleigh=vec3f(.129,.279,.495)*(.8+.36*vSun*vSun);
  let dusk=mix(orange,rayleigh,smoothstep(-.062,.166,mu));
  // Daylight film leaves only faint blue diffuse skylight at the terminator.
  let mist=vec3f(.222,.278,.339)*(.8+.36*vSun*vSun);
  return mix(dusk*twilight,mist*smoothstep(-.034,.19,mu),filmExposure());
}
// Source of the light scattered into the line of sight, per unit of optical
// depth. The depth already carries the blue of molecular scattering, so the
// source itself is nearly white. Sunlight reddens along its own slant path.
// Mineral dust of the summer deserts. AERONET, Cape Verde, downwind of the
// Sahara (Dubovik et al. 2002, table 1): mean optical depth 0.39 at
// 1020 nm with an Ångström exponent of −0.1 to 0.7, about 0.45 at 550 nm,
// and a single-scattering albedo of 0.93 at 440 nm and 0.98 at 670 nm.
// The dust is lofted over bright, bare ground, which stands for its sources
// on a coarse level of the map (about 300 km).
const desertDepth=.45;
const dustAlbedo=vec3f(.98,.965,.93);
fn desertDust(dir:vec3f)->f32{
  let c=textureSampleLevel(earthMap,linearS,globeUV(dir),6.).rgb;
  return smoothstep(.5,.72,c.r)*smoothstep(.12,.22,c.r-c.b);
}
// The air is lit from below as well as by the Sun: the light leaving the
// ground below it, which over bright desert is most of what the haze
// scatters. Molecules send half of it on upward; dust, which scatters
// forward (asymmetry 0.72, Dubovik et al. 2002), sends (1+g)/2.
const dustForward=.72;
fn airSource(mu:f32,vSun:f32,mass:vec2f,dusty:f32,ground:vec3f)->vec3f{
  let slant=.55/(max(mu,0.)+.035);
  let sun=exp(-gasTau*slant-.32*dustTau*slant)*smoothstep(-.13,.06,mu);
  let shine=sqrt(max(mu,0.)+.02);
  let gas=gasTau*mass.x;
  let dust=dustTau*mass.y;
  let albedo=mix(vec3f(1.),dustAlbedo,dusty);
  let molecules=vec3f(.15,.245,.285)*(.8+.36*vSun*vSun);
  let aerosol=(vec3f(.135)+.22*pow(max(0.,vSun),6.))*albedo;
  let twilight=vec3f(.010,.019,.040)*smoothstep(-.21,.05,mu);
  let below=ground*(gas*.5+dust*albedo*.5*(1.+dustForward));
  return (sun*(.45+.55*shine)*(gas*molecules+dust*aerosol)+below)/(gas+dust+.0001)+twilight;
}
// Fast fit to the spherical slant integrals for sea-level view rays.
fn slantMass(c:f32)->vec2f{
  let x=sat(c);
  let x2=x*x;
  let d=vec2f(1.)+vec2f(.33746,1.137)*x/(x+vec2f(.04292,.04460))
    +vec2f(.13204,-.41935)*x2/(x2+vec2f(.002154,.007034));
  return vec2f(2.004458,2.)/(x+sqrt(x2+vec2f(.00323137,.00047957)*(1.-x2)*d));
}
// Fit the shorter rays from each layer to space. Here c is the
// incidence at the cloud, which cannot reach zero even at Earth's
// apparent limb. The fit uses t / sqrt(c² + (1-c²) F(c)), with F a
// rational function of c and t the vertical column above the layer.
fn aboveCloud(c:f32,high:bool)->vec2f{
  let t=select(vec2f(.7491275,.1353353),vec2f(.2435798,.00015846),high);
  let a=select(vec2f(.00220562,.000375424),vec2f(.00204573,.000376043),high);
  let b=select(vec2f(3.291713e-6,1.00055e-7),vec2f(4.043939e-6,1.10877e-7),high);
  let u=select(vec2f(.0329171,.00423463),vec2f(.0404394,.00695248),high);
  let v=select(vec2f(.00259486,.000598544),vec2f(.00347734,.000689666),high);
  let f=a-b/(c*(c+u)+v);
  return t*inverseSqrt(c*c+(1.-c*c)*f);
}
// Linear interpolation in log column density through the lapse-rate
// changes of the standard atmosphere. Height is above the tangent.
fn tangentMass(h:f32)->f32{
  let low=max(vec4f(0.),h-vec4f(5.,9.,11.,20.));
  let mid=max(vec4f(0.),h-vec4f(31.,43.,50.,60.));
  let high=max(vec3f(0.),h-vec3f(70.,80.,90.));
  let x=4.255945-.11408*h+dot(low,vec4f(-.014714,-.015063,-.013242,.002107))
    +dot(mid,vec4f(.010435,.017037,.003633,-.013927))
    +dot(high,vec3f(-.018054,-.022009,-.058319));
  return exp(x)*(1.-smoothstep(98.,100.,h));
}
// The observer breaks a grazing chord into two different columns.
// Sample the outward side using the cosine at the camera. Ground and
// orbital cloud rays end at the eye and omit that part of the column.
fn insideShell()->bool{
  return g.earth.w>.9845 && g.geo.y<100000. && g.geo.y>=0.;
}
fn finiteAir(cosine:f32)->vec2f{
  if(!insideShell()){return vec2f(0.);}
  let c=sat(abs(cosine));
  let s=24.*1.036*c/(c+.036);
  let lo=min(23u,u32(s));
  return mix(g.columns[lo].xy,g.columns[lo+1u].xy,s-f32(lo))/(c+.036);
}
// Full tangent column at closest approach. Log interpolation resolves
// the drop in pressure with height while retaining the exact half-chord
// at the horizontal. At orbital heights the original fit takes over.
fn chordAir(h:f32)->vec2f{
  let fit=vec2f(tangentMass(h),182.656*exp(-h/1.2));
  if(!insideShell()){return fit;}
  let top=max(.0001,.001*g.geo.y);
  let mid=min(.68*top,11.);
  let s=10.*sat(h/mid)+14.*sat((h-mid)/(top-mid));
  let lo=min(23u,u32(s));
  let pair=mix(g.columns[lo].zw,g.columns[lo+1u].zw,s-f32(lo));
  // Keep both half-chords identical at the eye, even just below
  // the 100 km integration boundary where the total goes to zero.
  let orbital=smoothstep(92.,100.,top)*smoothstep(0.,5.,top-h);
  let tangent=2.*g.columns[0].xy/.036;
  return max(tangent,mix(exp(pair),fit,orbital));
}
// At a tangent the atmosphere is visible beyond the opaque surface. The
// exponentially declining columns are much deeper here than at the nadir.
fn limb(n:vec3f,v:vec3f,hKm:f32,column:vec2f,fraction:f32)->vec3f{
  let mu=dot(n,g.sun.xyz);
  let toward=max(0.,dot(v,g.sun.xyz));
  let forward=pow(toward,13.);
  let noon=smoothstep(-.042,.236,mu);
  let twilight=smoothstep(-.274,-.042,mu)*(1.-noon);
  let path=column.x;
  let thickness=path/70.52342;
  let blue=(1.-exp(-gasTau*path))*vec3f(.246,.424,.67);
  let haze=vec3f(.123,.114,.099)*(1.-exp(-dustTau*column.y));
  let amber=mix(vec3f(.96,.215,.024),vec3f(1.,.529,.171),forward);
  let sunset=amber*(.22+.91*forward)*exp(-hKm/8.9);
  // Blue twilight belongs to the air above the red band, not inside it.
  let dusk=vec3f(.029,.146,.479)*(1.-exp(-6.9*thickness))*(.18+.61*forward)*mix(1.,mix(.3,1.,smoothstep(0.,24.,hKm)),1.-filmExposure());
  let rim=mix(fraction*sunset+dusk,dusk*.13,filmExposure());
  return (blue+haze)*noon*(.69+.32*toward)+twilight*rim+
    fraction*(vec3f(.003,.014,.033)*exp(-hKm/9.)+vec3f(.002,.006,.004)*(1.-noon)*exp(-sqr((hKm-83.)/9.)));
}
// Light leaving the land or sea toward the eye, before the air above it.
fn surfaceLight(dir:vec3f,s:vec3f,view:vec3f,viewCos:f32,mu:f32,footprint:f32,sky:vec3f,day:f32,shadowing:f32)->vec3f{
  let uv=globeUV(dir);
  let footprintMap=log2(max(.001,footprint*.10232/max(viewCos,.048)));
  let image=mapColor(uv,footprintMap);
  let ocean=(1.-smoothstep(.044,.143,max(image.g,image.r)))*smoothstep(-.006,.041,image.b-image.g);
  let photo=filmExposure();
  let water=mix(vec3f(.0035,.0135,.030),vec3f(.018,.022,.030),photo);
  // Warmer film dyes for the distant globe. From low orbit the same factors
  // and the blue air made the Sahara mauve, so green keeps its share there.
  let land=toLinear(image)*mix(vec3f(.72,.70,.52),vec3f(.765,.684,.571),photo);
  var base=mix(land,water,ocean);
  if(ocean<.987&&mu>-.05){
    // The surface map has 2 km pixels. Borrow finer, faint mottling from the
    // cloud patches. Their ranks average to one half, so the colour is kept.
    let landLod=patchLod(footprint/max(viewCos,.048))+1.;
    if(landLod<5.&&photo<1.){
      let at=chartAt(dir,patchCells(dir,false));
      let kind=vec4f(0.,0.,.6,.4);
      let mottle=cloudRank(at,kind,landLod)+.7*fineRank(at,kind,landLod+log2(finePatch));
      base*=1.+.24*mottle*(1.-ocean)*(1.-smoothstep(3.,5.,landLod))*(1.-photo);
    }
    let height=photo*(1.-smoothstep(6.,37.,footprint));
    if(height>0.){
      let grain1=noise(dir*1834.)-.5;
      let grain2=noise(dir*9512.)-.5;
      base*=1.+height*(grain1*.25+grain2*.112)*(1.-.81*ocean);
    }
  }
  let daylight=(vec3f(1.16,1.16,1.17)*max(0.,mu)+vec3f(.032,.048,.09)*day)*g.daylight.z;
  var ground=base*(daylight*sky*(1.-shadowing)+vec3f(.0021,.0031,.0089));
  if(ocean<=0.||day<=0.){return ground;}
  let mirror=ocean*(1.-photo)*(.02+.42*pow(1.-viewCos,5.))*vec3f(.30,.42,.60);
  ground+=mirror*max(0.,mu+.05)*g.daylight.z*(1.-.5*shadowing);
  let halfV=normalize(s-view);
  let cosA=max(0.,dot(halfV,dir));
  let facing=abs(dot(s,halfV));
  var gleam=0.;
  if(photo<1.&&cosA>.75){
    // The wind sets the spread of the mirror facets: Cox and Munk (1954)
    // slopes, with calmer and rougher water over tens of kilometres.
    let c2=cosA*cosA;
    let wind=.016+.026*noise(dir*61.);
    let spread=exp((1.-1./c2)/wind)/(4.*wind*c2*c2);
    let fresnel=.02+.98*pow(1.-facing,5.);
    gleam=min(1.6,spread*fresnel/max(viewCos,.12))*(1.-photo);
  }
  // At transfer range the sea averages many differently tilted facets.
  // Retain a broad glint without a point highlight on the distant globe.
  if(photo>0.){gleam+=photo*.028*pow(cosA,17.)*(.56+.953*pow(1.-facing,5.));}
  return ground+mix(sky*vec3f(1.,.95,.86),vec3f(1.,.819,.603),photo)*day*ocean*gleam*(1.-shadowing);
}
fn earthColor(n:vec3f,v:vec3f,rayDist:f32,viewCos:f32,lod:f32)->vec3f{
  let dir=terrestrial(n);
  let s=terrestrial(g.sun.xyz);
  let view=terrestrial(v);
  let mu=dot(s,dir);
  let vSun=dot(view,s);
  let footprint=rayDist*6371.*g.forward.w*2./g.screen.y;
  let photo=filmExposure();
  // Ray/sphere root difference evaluated in its stable form. Distances
  // are in planetary radii. Layers are above the *surface*, not the eye.
  let dh0=lowCloudRadius;
  let dh1=highCloudRadius;
  let t0=shellOffset(viewCos,dh0);
  let t1=shellOffset(viewCos,dh1);
  let n0=(dir-view*t0)/(1.+dh0);
  let n1=(dir-view*t1)/(1.+dh1);
  let low=cloudLayer(n0,s,view,rayDist-t0,(viewCos+t0)/(1.+dh0),false);
  let high=cloudLayer(n1,s,view,rayDist-t1,(viewCos+t1)/(1.+dh1),true);
  // Most of a cloudy scene never sees the surface. Skip what is hidden.
  let visible=(1.-low.x)*(1.-high.x);
  let width=footprint/max(viewCos,.048);
  let rise=smoothstep(0.,.085,mu);
  var shadowing=0.;
  var iceShadow=0.;
  if(mu>0.&&high.x<.988){
    iceShadow=.76*rise*cloudShadow(dir,s,mu,width,dh1,true);
    if(visible>.012){shadowing=1.-(1.-.79*rise*cloudShadow(dir,s,mu,width,dh0,false))*(1.-iceShadow);}
  }
  let day=smoothstep(-.012,.076,mu);
  let dawn=mix(vec3f(1.,.47,.235),vec3f(.86,.91,1.),photo);
  let sky=mix(dawn,vec3f(1.,.985,.976),smoothstep(-.055,.213,mu));
  var ground=vec3f(0.);
  if(visible>.012){ground=surfaceLight(dir,s,view,viewCos,mu,footprint,sky,day,shadowing);}
  let moonlight=vec3f(.0027,.0067,.0135);
  let mu0=dot(n0,s);
  let mu1=dot(n1,s);
  let lowSun=cloudLight(n0,s,dh0);
  let highSun=cloudLight(n1,s,dh1);
  // Skylight on the shaded sides is bluer than the Sun on the tops.
  let skyFill=mix(vec3f(.74,.87,1.12),vec3f(1.),photo);
  let lowDirect=sky*max(0.,mu0)*g.daylight.z*lowSun*(1.-mix(.55*iceShadow,0.,photo));
  let lowFill=sky*skyFill*.27*smoothstep(-.068,.189,mu0)*g.daylight.z*lowSun;
  let highDirect=sky*max(0.,mu1)*g.daylight.z*highSun;
  let highFill=sky*skyFill*.27*smoothstep(-.068,.189,mu1)*g.daylight.z*highSun+
    vec3f(.14,.036,.009)*highSun*(1.-day)*(1.-photo);
  let lowLight=lowDirect*low.y+lowFill*low.z+moonlight*1.1*low.z;
  let highLight=highDirect*high.y+highFill*high.z+moonlight;
  // Scatter and extinction from each bank to the observer. The first
  // terms are the upper column fractions at 2.4 km and 10.5 km. Rays
  // become less oblique above the ground as Earth curves away.
  let beyond=finiteAir(dot(v,g.earth.xyz));
  // Over the deserts the dust column grows to its measured depth. The
  // distant globe keeps its own fit to the film (filmExposure), whose air
  // has no light from below to balance the extra extinction.
  var dusty=0.;
  // No sunlit dust to see on the night side.
  if(photo<1.&&mu>-.1){dusty=desertDust(dir)*(1.-photo);}
  let load=vec2f(1.,mix(1.,desertDepth/dustTau.g,dusty));
  let column=max(vec2f(0.),slantMass(viewCos)-beyond);
  let above=clamp(aboveCloud((viewCos+t0)/(1.+dh0),false)-beyond,vec2f(0.),column);
  let mass=column*load;
  let m0=above*load;
  let m1=clamp(aboveCloud((viewCos+t1)/(1.+dh1),true)-beyond,vec2f(0.),above)*load;
  let landT=exp(-gasTau*mass.x-dustTau*mass.y);
  let lowT=exp(-gasTau*m0.x-dustTau*m0.y);
  let highT=exp(-gasTau*m1.x-dustTau*m1.y);
  let scattering=airColor(mu1,vSun);
  let air=vec3f(.0013,.0032,.0082)+mix(airSource(mu,vSun,mass,dusty,ground),scattering*(.56+.136*day),photo);
  // Lower air in the shadow receives less direct sunlight. Keep its
  // diffuse component and never darken the air above the casting cloud.
  let between=.62*air*iceShadow*(highT-lowT);
  let below=.62*air*shadowing*(lowT-landT);
  var aerial=mix(air,ground,landT)-below;
  aerial=mix(aerial,mix(air,lowLight,lowT),low.x)-between;
  aerial=mix(aerial,mix(air,highLight,highT),high.x);
  if(viewCos>.158){return aerial;}
  let tangent=normalize(n+v*viewCos);
  let full=vec2f(70.52342,182.656);
  return mix(limb(tangent,v,0.,full-beyond,1.-beyond.x/full.x),aerial,smoothstep(0.,.158,viewCos));
}
