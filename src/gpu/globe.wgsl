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
// The advected satellite image sets regional coverage. Downscale its
// broad field once per column, then sample 3D detail at both depths.
fn regionalCloud(n:vec3f,foot:f32,high:bool)->f32{
  let lod=log2(max(.001,foot*f32(textureDimensions(cloudMap).x)/(TAU*6371.)));
  let base=textureSampleLevel(cloudMap,linearS,globeUV(n),lod).r;
  if(base<.017){return 0.;}
  let p=select(n,n+vec3f(.051,.099,.051),high);
  let broad=noise(p*227.)-.5;
  var shape=.57*broad;
  if(!high){shape=.503*broad+.28*(noise(p*897.43+12.11)-.5);}
  return base*.963+(.84+.8*base)*shape*(1.-smoothstep(4.,25.,foot))*smoothstep(.017,.128,base);
}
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
fn cloudDetail(p:vec3f,foot:f32,high:bool)->f32{
  // Fade out wavelengths that fall below the projected pixel width.
  let fine=1.-smoothstep(.29,1.58,foot);
  var d=.218*fine*(noise(p*2954.51)-.5);
  if(!high&&foot<.68){d+=.113*(1.-smoothstep(.16,.68,foot))*(noise(p*9619.27)-.5);}
  return d;
}
fn cloudLayer(pos:vec3f,s:vec3f,view:vec3f,range:f32,cosine:f32,high:bool)->vec2f{
  let depth=select(lowThickness,highThickness,high);
  let r=1.+select(lowCloudRadius,highCloudRadius,high);
  let span=chord(cosine,r,depth,range);
  let lengthRay=span.y-span.x;
  if(lengthRay<=0.){return vec2f(0.);}
  let n=advect(pos,high);
  let foot=max(.001,range*6371.*g.forward.w*2./g.screen.y/max(cosine,.03));
  let base=regionalCloud(n,foot,high);
  if(base<select(.018,.11,high)){return vec2f(0.);}
  // Two-point Gaussian quadrature of the extinction along the chord.
  let t=span.x+lengthRay*vec2f(.788675135,.211324865);
  let v=advect(view,high);
  var d=vec2f(0.);
  if(foot<1.58){
    d=vec2f(cloudDetail(n*r-v*t.x,foot,high),cloudDetail(n*r-v*t.y,foot,high));
  }
  // Effective transport optical depth after forward scattering.
  let k=select(liquidTau,iceTau,high);
  // The rising liquid-water tops taper across the upper interval.
  // Hold the centre of mass close to the reference altitude.
  let fall=select(.111,.038,high);
  d*=smoothstep(.018,.15,base);
  let water=vec2f(condensed(base+d.x-fall,high),condensed(base+d.y+.34*fall,high));
  let tau=water*(.5*k*lengthRay/depth);
  var through=exp(-tau);
  let far=unresolved(foot);
  if(far>0.){
    let patchT=exp(-.5*k*lengthRay/depth);
    let fill=cloudArea(base,high);
    let upper=1.-fill*(1.-patchT);
    let total=1.-fill*(1.-patchT*patchT);
    through=mix(through,vec2f(upper,total/upper),far);
  }
  let alpha=vec2f(1.-through.x,through.x*(1.-through.y));
  let sum=alpha.x+alpha.y;
  if(dot(pos,s)<-.078){return vec2f(sum,0.);}
  let sun=advect(s,high);
  let mu=max(.08,dot(n,sun));
  // Direct light sampled toward the Sun above the deeper point. More
  // light is scattered back toward the viewer from the upper point.
  let over=n*r-v*t.y+sun*(.57735027*depth/mu);
  var upstream=water.x;
  if(!high&&foot<1.58){upstream=condensed(base+cloudDetail(over,foot,high)-fall,high);}
  let shade=exp(-k*vec2f(.121*water.x,.59*upstream)/mu);
  let radiance=select(.498,.647,high)+select(.533,.38,high)*shade+1.13*d;
  return vec2f(sum,dot(alpha,radiance)/max(.00001,sum));
}
fn cloudShadow(dir:vec3f,s:vec3f,mu:f32,foot:f32,h:f32,high:bool)->f32{
  let t=shellOffset(max(mu,0.),h);
  let n=advect((dir+s*t)/(1.+h),high);
  // Project the solar disk into the same advected density field.
  let width=max(foot,2.*g.beam.w*t*6371.);
  let base=regionalCloud(n,width,high);
  let c=(mu+t)/(1.+h);
  let k=select(liquidTau,iceTau,high);
  // The ground shadow uses the centre-path secant. The two camera
  // samples above integrate along the full finite chord.
  let column=1.-exp(-k*condensed(base,high)/c);
  let partial=cloudArea(base,high)*(1.-exp(-k/c));
  return mix(column,partial,unresolved(width));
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
// Fast fit to the spherical slant integrals for sea-level view rays.
// The two components are molecular and aerosol column equivalents.
// The coefficients constrain the zenith and grazing limits separately.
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
const gasTau=vec3f(.049323,.097275,.221292);
const dustTau=vec3f(.071171,.08,.092065);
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
  let amber=mix(vec3f(.96,.137,.021),vec3f(1.,.529,.171),forward);
  let sunset=amber*(.22+.91*forward)*exp(-hKm/8.9);
  let dusk=vec3f(.029,.146,.479)*(1.-exp(-6.9*thickness))*(.18+.61*forward);
  let rim=mix(fraction*sunset+dusk,dusk*.13,filmExposure());
  return (blue+haze)*noon*(.69+.32*toward)+twilight*rim+
    fraction*(vec3f(.003,.014,.033)*exp(-hKm/9.)+vec3f(.002,.006,.004)*exp(-sqr((hKm-83.)/9.)));
}
fn earthColor(n:vec3f,v:vec3f,rayDist:f32,viewCos:f32,lod:f32)->vec3f{
  let dir=terrestrial(n);
  let s=terrestrial(g.sun.xyz);
  let view=terrestrial(v);
  let mu=dot(s,dir);
  let vSun=dot(view,s);
  let footprint=rayDist*6371.*g.forward.w*2./g.screen.y;
  let uv=globeUV(dir);
  let footprintMap=log2(max(.001,footprint*.10232/max(viewCos,.048)));
  let image=mapColor(uv,footprintMap);
  let ocean=(1.-smoothstep(.044,.143,max(image.g,image.r)))*smoothstep(-.006,.041,image.b-image.g);
  let photo=filmExposure();
  let water=mix(vec3f(.002,.019,.044),vec3f(.018,.022,.030),photo);
  let land=toLinear(image)*vec3f(.765,.684,.571);
  var base=mix(land,water,ocean);
  let height=1.-smoothstep(6.,37.,footprint);
  if(height>0.&&ocean<.987){
    let grain1=noise(dir*1834.)-.5;
    let grain2=noise(dir*9512.)-.5;
    base*=1.+height*(grain1*.25+grain2*.112)*(1.-.81*ocean);
  }
  let halfV=normalize(s-view);
  let cosA=max(0.,dot(halfV,dir));
  let reflection=pow(cosA,142.)+.075*pow(cosA,21.);
  // At transfer range the sea averages many differently tilted facets.
  // Retain a broad glint without a point highlight on the distant globe.
  let specular=mix(reflection,.028*pow(cosA,17.),photo);
  let gleam=ocean*specular*(.56+.953*pow(1.-abs(dot(s,halfV)),5.));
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
  var shadowing=0.;
  var iceShadow=0.;
  if(mu>0.){
    let width=footprint/max(viewCos,.048);
    let a=cloudShadow(dir,s,mu,width,dh0,false);
    let b=cloudShadow(dir,s,mu,width,dh1,true);
    let rise=smoothstep(0.,.085,mu);
    iceShadow=.76*b*rise;
    shadowing=(1.-(1.-.79*a)*(1.-.76*b))*rise;
  }
  let day=smoothstep(-.012,.076,mu);
  let daylight=(vec3f(1.16,1.16,1.17)*max(0.,mu)+vec3f(.032,.048,.09)*day)*g.daylight.z;
  let dawn=mix(vec3f(1.,.352,.139),vec3f(.86,.91,1.),photo);
  let sky=mix(dawn,vec3f(1.,.985,.976),smoothstep(-.055,.213,mu));
  var ground=base*(daylight*sky*(1.-shadowing)+vec3f(.0021,.0031,.0089));
  ground+=vec3f(1.,.819,.603)*day*gleam*(1.-shadowing);
  let moonlight=vec3f(.0027,.0067,.0135);
  let mu0=dot(n0,s);
  let mu1=dot(n1,s);
  let lowSun=cloudLight(n0,s,dh0);
  let highSun=cloudLight(n1,s,dh1);
  let underside=sky*(max(0.,mu0)+.27*smoothstep(-.068,.189,mu0))*g.daylight.z*lowSun+moonlight;
  let ice=sky*(max(0.,mu1)+.27*smoothstep(-.068,.189,mu1))*g.daylight.z*highSun+
    vec3f(.14,.036,.009)*highSun*(1.-day)*(1.-photo)+moonlight*1.31;
  // Scatter and extinction from each bank to the observer. The first
  // terms are the upper column fractions at 2.4 km and 10.5 km. Rays
  // become less oblique above the ground as Earth curves away.
  let beyond=finiteAir(dot(v,g.earth.xyz));
  let mass=max(vec2f(0.),slantMass(viewCos)-beyond);
  let m0=clamp(aboveCloud((viewCos+t0)/(1.+dh0),false)-beyond,vec2f(0.),mass);
  let m1=clamp(aboveCloud((viewCos+t1)/(1.+dh1),true)-beyond,vec2f(0.),m0);
  let landT=exp(-gasTau*mass.x-dustTau*mass.y);
  let lowT=exp(-gasTau*m0.x-dustTau*m0.y);
  let highT=exp(-gasTau*m1.x-dustTau*m1.y);
  let scattering=airColor(mu1,vSun);
  let air=vec3f(.0013,.0032,.0082)+scattering*(.56+.136*day);
  // Lower air in the shadow receives less direct sunlight. Keep its
  // diffuse component and never darken the air above the casting cloud.
  let between=.62*air*iceShadow*(highT-lowT);
  let below=.62*air*shadowing*(lowT-landT);
  var aerial=mix(air,ground,landT)-below;
  aerial=mix(aerial,mix(air,underside*low.y,lowT),low.x)-between;
  aerial=mix(aerial,mix(air,ice*high.y,highT),high.x);
  if(viewCos>.158){return aerial;}
  let tangent=normalize(n+v*viewCos);
  let full=vec2f(70.52342,182.656);
  return mix(limb(tangent,v,0.,full-beyond,1.-beyond.x/full.x),aerial,smoothstep(0.,.158,viewCos));
}
