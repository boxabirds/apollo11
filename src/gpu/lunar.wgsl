// Heights are metres from R=1737.4 km. High resolution atlas pages are
// surrounded by sixteen texels of continuous survey data, even at longitude 0.
const lunarR=1737400.;
const lunarGrid=vec2f(7712.,6656.);
const metresPerDegree=30323.35176;
const atlasScale=vec2f(360.,-180.);
// Near the landing site the frame is turned about the vertical onto the
// landed cabin. g.env.y is that angle from west-up-north, zero in orbit.
fn siteTurn()->f32{return select(0.,g.env.y,g.geo.x==2.||g.geo.x==3.);}
fn lunarUV(n:vec3f)->vec2f{
  let m=rotate(n.xz,-siteTurn());
  return bodyUV(vec3f(-m.x,n.y,-m.y),g.geo.z,g.geo.w);
}
struct Coverage {
  base:vec2f, belt:vec2f, approach:vec2f, weight:vec2f,
}
fn locate(uv:vec2f)->Coverage{
  let deg=(uv-.5)*atlasScale;
  let edge=min(min(deg.x-22.,42.-deg.x),min(1.5-deg.y,deg.y+.25));
  let a=smoothstep(.016,.182,edge);
  let b=1.-smoothstep(2.14,2.956,abs(deg.y));
  let col=fract(uv.x+.5)*6.;
  let k=(deg.x-22.)*.1;
  let belt=(vec2f(fract(col)*7680.,floor(col)*800.+(3.-deg.y)*128.)+16.)/lunarGrid;
  let approach=(vec2f(fract(k)*5120.,4800.+floor(k)*928.+(1.5-deg.y)*512.)+16.)/lunarGrid;
  return Coverage(uv,belt,approach,vec2f(b,a));
}
fn relief(tile:Coverage,offset:vec2f,lod:f32)->f32{
  var h=0.;
  if(tile.weight.x<1.){
    h=textureSampleLevel(reliefMap,linearS,tile.base+offset/vec2f(360.,180.),lod-3.).r;
  }
  if(tile.weight.x>0.&&tile.weight.y<1.){
    let z=textureSampleLevel(selene,linearS,tile.belt+offset*(128./lunarGrid),lod).r;
    h=mix(h,z,tile.weight.x);
  }
  if(tile.weight.y>0.){
    let z=textureSampleLevel(selene,linearS,tile.approach+offset*(512./lunarGrid),lod+2.).r-1926.;
    h=mix(h,z,tile.weight.y);
  }
  return h;
}
// The drawn relief is a stack of square grids in longitude and latitude,
// each twice as coarse as the one inside it. Every vertex stands on a fixed
// point of the Moon, so hills keep still while the spacecraft flies over.
const latticePerDegree=512.;
const latticeAngle=PI/(180.*latticePerDegree);
// A grid turns into the next coarser one between these parts of its width.
// It has to finish inside its own edge, wherever the snapped centre lies.
const morphStart=.55;
const morphEnd=.97;
const latticeGuard=12000.; // metres, above the highest relief
fn latticeHeight(v:vec2f)->f32{
  let uv=vec2f(fract(v.x/(360.*latticePerDegree)+.5),.5-v.y/(180.*latticePerDegree));
  return relief(locate(uv),vec2f(0.),-2.);
}
// Grid coordinate of one column or row. The hole follows the finer grid,
// which moves in steps half as large. The spare column closes up.
fn ringStep(a:f32,n:f32,shift:f32)->f32{
  if(a<=n*.5+1.){return min(a-n,shift-n*.5);}
  if(a>n*1.5){return max(a-n-2.,shift+n*.5);}
  return a-n-1.+shift;
}
fn lunarLattice(q:vec3f)->vec3f{
  let here=vec2f(g.geo.z,g.geo.w)/latticeAngle;
  let n=floor(q.y/16.);
  let order=q.y-16.*n;
  let close=g.flight.y*latticePerDegree;
  // Leave out the grids that would be wholly turned into the next one.
  let finest=max(0.,floor(log2(close/(morphEnd*n)))+1.);
  let size=exp2(finest+order);
  if(order>0.&&(n*.5-1.)*size>g.flight.z*latticePerDegree){return vec3f(0.,-lunarR,0.);}
  let centre=2.*round(here/(2.*size));
  var cell=q.xz;
  if(order>0.){
    let shift=round(here/size)-centre;
    cell=vec2f(ringStep(q.x,n,shift.x),ringStep(q.z,n,shift.y));
  }
  // Only the points shared with the coarser grid stay on the outer edge.
  if(abs(cell.x)==n){cell.y=2.*trunc(cell.y*.5);}
  if(abs(cell.y)==n){cell.x=2.*trunc(cell.x*.5);}
  let quarter=90.*latticePerDegree;
  var v=(centre+cell)*size;
  v=vec2f(v.x,clamp(v.y,-quarter,quarter));
  // Small angles first, so that no planetary radii are subtracted.
  let d=(v-here)*latticeAngle;
  let lat=v.y*latticeAngle;
  let half=sin(d*.5);
  let turned=2.*half.x*half.x*cos(lat);
  let p=rotate(vec2f(-sin(d.x)*cos(lat),sin(d.y)+sin(g.geo.w)*turned),siteTurn());
  let drop=2.*half.y*half.y+cos(g.geo.w)*turned;
  let datum=vec3f(p.x*lunarR,-g.flight.x-lunarR*drop,p.y*lunarR);
  // Skip the survey for points far enough outside the picture that no
  // triangle of theirs can reach into it.
  let clip=g.vp*vec4f(datum,1.);
  let margin=latticeGuard+3.*size*latticeAngle*lunarR;
  if(abs(clip.x)-clip.w>margin*(1.+length(vec3f(g.vp[0].x,g.vp[1].x,g.vp[2].x)))){return datum;}
  var h=latticeHeight(v);
  let odd=abs(cell)-2.*floor(abs(cell)*.5);
  if(any(odd>vec2f(0.))){
    let far=max(close,max(abs(v.x-here.x),abs(v.y-here.y)));
    let k=sat((far/(n*size)-morphStart)/(morphEnd-morphStart));
    if(k>0.){h=mix(h,.5*(latticeHeight(v-odd*size)+latticeHeight(v+odd*size)),k);}
  }
  return datum+h*vec3f(p.x,1.-drop,p.y);
}
fn lunarVertex(q:vec3f,local:bool)->vec3f{
  if(!local){return lunarLattice(q);}
  let r=length(q.xz);
  if(r<701.){return q;}
  let blend=smoothstep(701.,965.,r);
  // Compute sag from tangent distance rather than subtracting two
  // planetary radii. This retains small ridges in the landing area.
  let u=q.xz/lunarR;
  let c=sqrt(max(0.,1.-dot(u,u)));
  let n=vec3f(u.x,c,u.y);
  let h=relief(locate(lunarUV(n)),vec2f(0.),-2.);
  let y=h*c-g.flight.x-dot(q.xz,u)/(1.+c);
  return mix(q,vec3f(q.x*(1.+h/lunarR),y,q.z*(1.+h/lunarR)),blend);
}
// A population of small simple impacts below DEM resolution. Use the
// analytic profile gradient for shadows around the rim. Keep the samples
// fixed in selenographic space so nothing slides with the camera.
fn microImpact(p:vec2f)->vec3f {
  let rng=grain(floor(p)+.5);
  let radius=.057+.231*rng.z*rng.z;
  let d=(fract(p)-.5+(rng.xy-.5)*(1.-3.12*radius))/radius;
  let r2=dot(d,d);
  if(r2>2.525){return vec3f(0.);}
  let r=sqrt(max(.00001,r2));
  let rim=exp(-22.*sqr(r-.962));
  let bowl=exp(-2.1*r2);
  let age=(.24+.75*rng.w*rng.w);
  let slope=age*(1.23*r*bowl-2.14*(r-.96)*rim);
  return vec3f(-slope*d/r,age*(rim*.23-bowl*.07));
}
fn impactBand(q:vec2f,size:f32,cs:vec2f,px:f32)->vec3f{
  if(px>size*.166){return vec3f(0.);}
  let b=mat2x2f(cs,vec2f(-cs.y,cs.x));
  let v=microImpact((b*q)/size);
  return vec3f(transpose(b)*v.xy,v.z)*(1.-smoothstep(size*.042,size*.166,px));
}
// LROC WAC 643 nm. Binding 18 is reused for the projected lunar data.
// Resolve brightness at the footprint, avoiding aliased crater rims below
// the screen's sampling rate. Pixel coordinates here are measured from edges.
fn lunarAlbedo(uv:vec2f,foot:f32)->f32{
  let dims=vec2f(6912.,4672.);
  let deg=(uv-.5)*atlasScale;
  let reduction=6912./f32(textureDimensions(padMap).x);
  let lod=log2(max(.001,foot/(399.*reduction)))-.45;
  let close=1.-smoothstep(4.35,6.48,abs(deg.y));
  var result=0.;
  if(close<1.){
    let map=textureSampleLevel(moonMap,linearS,uv,lod-1.737).r;
    result=.028+.357*map*map+.074*map;
  }
  if(close>0.){
    let col=fract(uv.x+.5)*4.;
    let pixels=vec2f(fract(col)*6840.+36.,floor(col)*1024.+512.-deg.y*76.);
    let edge=min(min(deg.x-21.25,43.75-deg.x),min(480./304.-deg.y,deg.y+96./304.));
    let local=smoothstep(.053,.27,edge)*(1.-smoothstep(550.,1740.,foot));
    var tile=pixels/dims;
    var a=textureSampleLevel(padMap,linearS,tile,lod).r;
    if(local>0.){
      let p=vec2f((deg.x-21.25)*304.+36.,4576.-deg.y*304.)/dims;
      a=mix(a,textureSampleLevel(padMap,linearS,p,lod+2.).r,local);
    }
    let broad=textureSampleLevel(padMap,linearS,tile,3.).r;
    a=clamp(a+.44*(a-broad),.058,.92);
    result=mix(result,.12*4.28*a,close);
  }
  return result;
}
fn lunarSurface(pos:vec3f,eye:vec3f,px:f32)->vec3f{
  let radial=normalize(pos+vec3f(0.,lunarR+g.flight.x,0.));
  let light=g.sun.xyz;
  let day=dot(light,radial);
  let uv=lunarUV(radial);
  let survey=locate(uv);
  let pole=rotate(vec2f(0.,cos(g.geo.w)),siteTurn());
  let bearing=normalize(cross(vec3f(pole.x,sin(g.geo.w),pole.y),radial));
  let north=cross(radial,bearing);
  let lat=(.5-uv.y)*PI;
  let span=max(.14,cos(lat));
  let horizontal=dot(bearing,light);
  let vertical=dot(north,light);
  let view=max(.022,dot(radial,eye));
  let footprint=px*inverseSqrt(view);
  let reduction=7712./f32(textureDimensions(selene).x);
  let resolution=mix(mix(16.,128.,survey.weight.x),512.,survey.weight.y);
  let cell=metresPerDegree*reduction/resolution;
  let lod=log2(max(.002,footprint*128./(metresPerDegree*reduction)))-.5;
  let dx=min(8000.,max(.63*cell,.71*footprint));
  let step=dx/metresPerDegree;
  let horizontalStep=vec2f(step/span,0.);
  let verticalStep=vec2f(0.,-step);
  let center=relief(survey,vec2f(0.),lod);
  let e=relief(survey,horizontalStep,lod);
  let w=relief(survey,-horizontalStep,lod);
  let n=relief(survey,verticalStep,lod);
  let s=relief(survey,-verticalStep,lod);
  let gradient=vec2f(w-e,s-n)*(.5/dx);
  var slope=gradient;
  let cavity=sat(((e+w+n+s)*.25-center)/dx);
  var sunlight=smoothstep(-.065,.013,day);
  // Horizon test along the projected Sun direction. Reproject each
  // sample across atlas boundaries and account for the falling curvature.
  if(day<.61&&sunlight>0.){
    let delta=vec2f(horizontal/span,-vertical)/vec2f(TAU*lunarR,PI*lunarR);
    var horizon=-1.;
    var r=max(cell,dx)*1.23;
    for(var i=0;i<7;i++){
      let next=locate(uv+r*delta);
      let z=relief(next,vec2f(0.),max(lod,log2(r*.00029)));
      let slopeToSun=(z-center)/r-.5*r/lunarR;
      horizon=max(horizon,slopeToSun);
      r*=1.975;
    }
    sunlight*=smoothstep(horizon-.014,horizon+.014,day);
  }
  // Physical dimensions are shared across all orbits. Fade only those
  // crater sizes represented in the source at this particular resolution.
  let q=(uv-vec2f(.56520317,.49625467))*vec2f(TAU*lunarR,-PI*lunarR);
  let clast=grain(q/221.);
  let detail=grain(q/39.);
  let warp=(grain(q/971.).rg-.5)*112.+(clast.xy-.5)*16.8;
  var profile=vec3f(0.);
  if(footprint<1280.){
    let p=q+warp;
    profile+=impactBand(p,5988.,vec2f(.96,.28),footprint)*(1.-survey.weight.x)*.72;
    profile+=impactBand(p,2048.,vec2f(.6,-.8),footprint)*(1.-.96*survey.weight.y)*.68;
    profile+=impactBand(q+(detail.xy-.5)*3.,615.,vec2f(.8,.6),footprint)*(.94-.65*survey.weight.y);
    profile+=impactBand(q+(detail.ba-.5)*2.,287.,vec2f(.28,-.96),footprint)*.62;
    profile+=impactBand(q,115.,vec2f(-.8,.6),footprint)*.69;
    profile+=impactBand(q,38.,vec2f(.96,-.28),footprint)*.63;
    profile+=impactBand(q,13.,vec2f(-.6,.8),footprint)*.63;
  }
  slope+=profile.xy*.724;
  let pattern=textureSampleLevel(regolithMap,repeatS,q/2364.,log2(max(.1,footprint*.44))).rgba-.5;
  let fine=1.-smoothstep(12.,112.,footprint);
  let mid=1.-smoothstep(70.,711.,footprint);
  let large=1.-smoothstep(380.,3100.,footprint);
  slope+=pattern.rg*.48*mid+.046*(clast.xy-.5)*mid+.082*(detail.ba-.5)*fine;
  let normal=normalize(radial+slope.x*bearing+slope.y*north);
  let mu0=sat(dot(light,normal));
  let mu=max(.076,dot(eye,normal));
  let map=lunarAlbedo(uv,footprint);
  let trace=grain(q/1526.);
  let detailLight=1.+profile.z*.68+large*.147*(trace.b-.5)+mid*(.15*(clast.z-.5)+pattern.w)+fine*.18*(detail.r-.5);
  let phaseCos=clamp(dot(eye,light),-1.,1.);
  let phase=1.1+.47*phaseCos+.49*phaseCos*phaseCos+.52/(1.+13.*sqrt(1.-phaseCos));
  let disk=mu0/(.75*mu0+mu);
  let exposure=mix(1.05,2.38,1.-smoothstep(2800.,26300.,g.geo.y));
  let albedo=map*detailLight*exposure;
  let direct=(.43*disk+.447*mu0)*phase*sunlight;
  let bounce=.014*sat(day*5.+.1)+.004*smoothstep(-.065,.04,day);
  let value=albedo*(1.-.54*cavity)*(direct+bounce);
  // Low-light exterior camera. Keep the unlit globe distinguishable
  // from empty sky without filling in the shadows on the day side.
  let limbDarkening=.37+.63*sqrt(mu);
  let skyVisibility=clamp(1.-2.95*cavity+.37*slope.x-.21*slope.y,.24,1.31);
  let night=albedo*skyVisibility*limbDarkening*(1.-smoothstep(-.17,.023,day));
  return vec3f(1.04,1.014,.98)*value+vec3f(.017,.023,.038)*night+vec3f(.00021,.00025,.00039);
}
