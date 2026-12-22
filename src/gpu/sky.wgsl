// The stars stay put in space while the spacecraft, and the camera with it,
// turn once per orbit. The equator vectors lead to the rotating Earth, and
// its turn since launch (greenwich() in transferFrame.ts) to the fixed sky.
const launchMeridian=137.21108419876;
const earthSpin=7.292115e-5;
fn fixedSky(v:vec3f)->vec3f{
  if(g.eq0.w<.5){return v;}
  let e=vec3f(dot(v,g.eq0.xyz),dot(v,g.eq90.xyz),dot(v,g.pole.xyz));
  let a=radians(launchMeridian)+earthSpin*g.eq90.w;
  return vec3f(cos(a)*e.x-sin(a)*e.y,e.z,sin(a)*e.x+cos(a)*e.y);
}
// The catalogued stars and planets: src/gpu/stars.ts. A star is a point,
// spread by the eye or lens over about a pixel; its irradiance is set by its
// magnitude against the Sun's. The faint glow between them is the light of
// stars too faint to list, and of zodiacal dust.
@group(1) @binding(21) var<storage,read> skyStars:array<u32>;
const solarMagnitude=-26.74; // V
const solarRadius=.004652; // radians, at 1 au
const spread=.69; // point image radius in pixels
const planetCount=5u;
const starCells=32u; // along a cube face edge, as stars.ts `cells`
const planetBand=.1564; // sin 9°
fn starCell(d:vec3f,n:u32)->u32{
  let a=abs(d);
  var face=0u;
  var uv=vec2f(0.);
  if(a.x>=a.y&&a.x>=a.z){face=select(1u,0u,d.x>0.);uv=d.yz/a.x;}
  else if(a.y>=a.z){face=select(3u,2u,d.y>0.);uv=d.xz/a.y;}
  else{face=select(5u,4u,d.z>0.);uv=d.xy/a.z;}
  let c=min(vec2u(floor((uv*.5+.5)*f32(n))),vec2u(n-1u));
  return (face*n+c.y)*n+c.x;
}
// Irradiance relative to the Sun, spread over the image of a point.
// A compact point image with a level centre and a smooth shoulder.
// Integrating exp(-u) * (1 + u + u²/2) over the plane yields 3πr².
fn pointImage(v:vec3f,d:vec3f,magnitude:f32,radius:f32)->f32{
  let chord=v-d;
  let rr=radius*radius;
  let distanceSquared=dot(chord,chord);
  if(distanceSquared>16.*rr){return 0.;}
  let u=distanceSquared/rr;
  let response=exp(-u)*(1.+u*(1.+.5*u));
  return exp2(-.4*3.321928*(magnitude-solarMagnitude))*response/(3.*PI*rr);
}
fn stars(view:vec3f,pixel:f32)->vec3f{
  let v=fixedSky(view);
  // Limit the image to the angle over which each star is listed (stars.ts).
  let radius=min(spread*pixel,.0026);
  var light=vec3f(0.);
  // The light probes (env.w < 0) need no stars: they light nothing.
  if(arrayLength(&skyStars)>4u&&g.env.w>=0.){
    let cell=4u+starCell(v,starCells);
    let first=skyStars[cell];
    let last=skyStars[cell+1u];
    let records=skyStars[3];
    for(var i=first;i<last;i++){
      let at=records+i*5u;
      let d=vec3f(bitcast<f32>(skyStars[at]),bitcast<f32>(skyStars[at+1u]),bitcast<f32>(skyStars[at+2u]));
      let e=pointImage(v,d,bitcast<f32>(skyStars[at+3u]),radius);
      if(e>0.){light+=e*starTint(skyStars[at+4u]);}
    }
    // Planets move against the stars: interpolate their six-hourly places.
    // All five keep within 9° of the ecliptic seen from Earth, so most of the
    // sky can skip them.
    if(abs(dot(v,eclipticPole))>planetBand){return starDisplay(light);}
    let samples=skyStars[1];
    let table=skyStars[2];
    let k=clamp((g.eq90.w+5520.)/21600.,0.,f32(samples-1u)-.001);
    let j=u32(k);
    for(var p=0u;p<planetCount;p++){
      let a=table+(p*samples+j)*4u;
      let q0=vec4f(bitcast<f32>(skyStars[a]),bitcast<f32>(skyStars[a+1u]),bitcast<f32>(skyStars[a+2u]),bitcast<f32>(skyStars[a+3u]));
      let q1=vec4f(bitcast<f32>(skyStars[a+4u]),bitcast<f32>(skyStars[a+5u]),bitcast<f32>(skyStars[a+6u]),bitcast<f32>(skyStars[a+7u]));
      let q=mix(q0,q1,k-f32(j));
      let e=pointImage(v,normalize(q.xyz),q.w,radius);
      if(e>0.){light+=e*starTint(skyStars[table+planetCount*samples*4u+p]);}
    }
  }
  return starDisplay(light);
}
// Radiance against earthlit highlands, displayed as the corona is. The
// corona's scale is in millionths of the Sun's surface brightness.
fn starDisplay(light:vec3f)->vec3f{
  let sun=1.e-6/(PI*solarRadius*solarRadius);
  return .215*pow(light/(sun*earthlit),vec3f(.75));
}
fn starTint(word:u32)->vec3f{
  let c=unpack4x8unorm(word).rgb;
  return c/max(1e-4,dot(c,vec3f(.2126,.7152,.0722)));
}
fn starGlow()->vec3f{return vec3f(.00065,.00135,.0034);}
// Stars come back as the eye gives up its sunlit exposure.
fn starlight()->f32{
  return select(1.,2.2*(1.-sat(g.regolith.z)),moonEclipse()>0.);
}
fn moonColor(n:vec3f,eye:vec3f,dist:f32,lod:f32)->vec3f{
  // At transfer distances the projected grid is sub-pixel. Use
  // central differences on the same global height field as close orbit.
  var uv=select(lunarUV(n),bodyUV(n.xzy*vec3f(1.,1.,-1.),0.,0.),g.geo.x==7.);
  var axis=vec3f(.0001,0.,1.);
  if((g.geo.x==0.||g.geo.x==1.||g.geo.x==4.||g.geo.x==7.)&&g.eq0.w>.5){
    // Transform to the lunar frame. The inverse sends its north pole
    // back to the viewing frame for the east and north slope vectors.
    let q=g.systems;
    let local=n+2.*cross(q.xyz,cross(q.xyz,n)+q.w*n);
    uv=globeUV(local);
    let pole=vec3f(0.,0.,1.);
    axis=pole+2.*cross(q.xyz,cross(q.xyz,pole)-q.w*pole);
  }
  let albedo=textureSampleLevel(moonMap,linearS,uv,lod).r;
  let step=exp2(lod)/5760.;
  let dx=vec2f(step,0.);
  let dy=vec2f(0.,step*2.);
  let slope=vec2f(textureSampleLevel(reliefMap,linearS,uv+dx,lod).r-textureSampleLevel(reliefMap,linearS,uv-dx,lod).r,
                  textureSampleLevel(reliefMap,linearS,uv+dy,lod).r-textureSampleLevel(reliefMap,linearS,uv-dy,lod).r);
  let tangent=normalize(cross(axis,n));
  let bitan=cross(n,tangent);
  let normal=normalize(n-(tangent*slope.x-bitan*slope.y)/(2.*TAU*lunarR*step));
  let mu=max(0.,dot(normal,g.sun.xyz));
  let ls=mu/max(.055,mu+dist);
  let day=dot(n,g.sun.xyz);
  let far=vec3f(1.03,1.,.96)*albedo*albedo*(.014+1.08*ls+mu*.49)*smoothstep(-.17,.02,day);
  let shine=earthlitMoon(n,normal,dist,albedo);
  // At the last part of approach match lunarSurface's low-light
  // response on both sides of the terminator. The rays keep using
  // the global albedo map until the projected relief geometry takes over.
  let close=smoothstep(.17,.53,g.moon.w);
  if(close<=0.){return far+shine;}
  let view=max(.076,dot(eye,normal));
  let ph=clamp(dot(eye,g.sun.xyz),-1.,1.);
  let phase=1.1+.47*ph+.49*ph*ph+.52/(1.+13.*sqrt(1.-ph));
  let direct=(.43*mu/(.75*mu+view)+.447*mu)*phase*smoothstep(-.065,.013,day);
  let bounce=.014*sat(day*5.+.1)+.004*smoothstep(-.065,.04,day);
  let map=(.028+.357*albedo*albedo+.074*albedo)*1.05;
  let night=map*(.37+.63*sqrt(view))*(1.-smoothstep(-.17,.023,day));
  let near=vec3f(1.04,1.014,.98)*map*(direct+bounce)+vec3f(.017,.023,.038)*night+vec3f(.00021,.00025,.00039);
  return mix(far,near,close)+shine;
}
// Earthlight on the Moon, from the Earth's place as seen from the Moon.
const earthKm=6371.;
const moonKm=1737.4;
fn earthlitMoon(n:vec3f,normal:vec3f,view:f32,albedo:f32)->vec3f{
  let dark=moonEclipse();
  if(dark<=0.){return vec3f(0.);}
  let earth=normalize(g.earth.xyz*(earthKm/g.earth.w)-g.moon.xyz*(moonKm/g.moon.w));
  let mu=max(0.,dot(normal,earth));
  let disk=mu/max(.055,mu+view);
  return dark*vec3f(.84,.94,1.1)*albedo*albedo*(.5*disk+.08*mu)*smoothstep(-.02,.05,dot(n,earth));
}
// The solar corona by Baumbach's formula, in millionths of the Sun's surface
// brightness at r solar radii. The K term is light scattered by electrons. The
// F term is light from dust, which flattens towards the ecliptic as zodiacal
// light. Earthlit highlands are about 2.5e-4 on this scale. The power of 3/4
// squeezes the range the way a dark-adapted eye does.
const eclipticPole=vec3f(0.,.917413,-.397936);
const earthlit=2.5e-4;
fn corona(v:vec3f)->vec3f{
  let dark=moonEclipse();
  if(dark<=0.||dot(v,g.sun.xyz)<0.){return vec3f(0.);}
  // The chord stands for the angle. Powers are spelled out, since this runs
  // for the whole sky.
  let chord=max(1.e-4,length(v-g.sun.xyz));
  let r=max(1.,chord/g.beam.w);
  let up=dot(fixedSky(v),eclipticPole)/chord;
  let flat=mix(.9,.52,smoothstep(3.,30.,r));
  let q=r*sqrt(1.+min(1.,up*up)*(1./(flat*flat)-1.));
  let i=1./q;
  let i2=i*i;
  let root=sqrt((1.425*i2*i2*i2*i+.0532*i2*sqrt(i))/earthlit);
  return (dark*.215*root*sqrt(root))*vec3f(1.04,1.,.93);
}
fn body(v:vec3f,b:vec4f,earth:bool,bg:vec3f)->vec3f{
  let dotB=dot(b.xyz,v);
  if(b.w<=.0001){return bg;}
  if(earth&&transferEarth()){return photographicEarth(v,bg);}
  if(dotB<=0.&&(!earth||!insideShell())){return bg;}
  let c=cross(b.xyz,v);
  let h2=1.-dot(c,c)/(b.w*b.w);
  if(dotB<=0.||h2<0.){
    if(!earth||h2<-.033){return bg;}
    let n=normalize(v*max(dotB,0.)-b.xyz);
    var h=(sqrt(1.-h2)-1.)*6371.;
    if(insideShell()){
      // Compute the small height difference without subtracting two
      // planet radii. On an upward ray the closest point is the eye.
      let d=max(0.,dotB);
      let z=.001*g.geo.y;
      h=max(0.,z-(6371.+z)*d*d/(1.+sqrt(max(0.,1.-d*d))));
    }
    let full=chordAir(h);
    let far=finiteAir(dotB);
    let column=max(vec2f(0.),select(full-far,far,dotB<=0.));
    let fraction=sat(column.x/max(1e-10,full.x));
    let tau=gasTau*column.x+dustTau*column.y;
    return bg*exp(-tau)+limb(n,v,h,column,fraction);
  }
  let d=sqrt(max(0.,h2));
  let n=normalize((v*dotB-b.xyz)/b.w-v*d);
  let scale=abs(dotB/b.w-d);
  let lod=clamp(log2(max(.2,scale*1540.*g.forward.w/g.screen.y)),0.,9.);
  if(earth){
    return earthColor(n,v,scale,d,lod);
  }
  return moonColor(n,-v,d,lod);
}
fn sea(v:vec3f,dist:f32,pos:vec2f)->vec3f{
  let chop=vec3f(pos.x*.15,g.eye.w*.31,pos.y*.32);
  let wave=(grain(chop.xz+vec2f(0.,g.eye.w*.27)).xy-.5)*.09+(grain(chop.xz*3.+g.eye.w*.67).xy-.5)*.062;
  let n=normalize(vec3f(wave.x,1.,wave.y));
  let r=reflect(v,n);
  let spec=pow(max(0.,dot(r,g.sun.xyz)),185.);
  return mix(vec3f(.007,.049,.082),atmospheric(r),pow(sat(1.+v.y),5.)*.75+.07)+vec3f(1.,.87,.62)*spec*2.2;
}
// Continue the USGS footprint into the georeferenced orbital map.
// North and east are components of the chord in the pad tangent plane.
// The radial component recovers the curved surface normal.
fn beyondCape(ne:vec2f,metres:f32,water:vec3f)->vec3f{
  let p=ne/6371000.;
  let north=vec3f(-.07817082,.47239634,.87791288);
  let east=vec3f(.98658356,.16325709,0.);
  let up=vec3f(.1433255,-.86613441,.4788204);
  let dir=north*p.x+east*p.y+up*sqrt(max(0.,1.-dot(p,p)));
  let lod=log2(max(.001,metres*.00010232));
  let image=mapColor(globeUV(dir),lod);
  let ocean=(1.-smoothstep(.044,.143,max(image.g,image.r)))*smoothstep(-.006,.041,image.b-image.g);
  return mix(toLinear(image)*vec3f(.765,.684,.571),water,ocean);
}
// The Cape as seen from the climb (cape.wgsl), and the orbital map past it.
fn cape(ne:vec2f,v:vec3f,dist:f32,cloud:f32)->vec3f{
  let size=capeFootprint(dist,-v.y);
  let d=capeMap(ne);
  let l=capeLight();
  let k=max(abs(d.x),abs(d.y));
  let far=smoothstep(coastMapEdge.x,coastMapEdge.y,k);
  let lit=l.level*(1.-l.direct+l.direct*cloud);
  let loaded=textureDimensions(padMap).x>1u;
  var color=vec3f(0.);
  if(far<1.&&loaded){
    // To the Sun along the ground, in site axes and then in the map's.
    let bearing=rotate(g.sun.xz,g.flight.z);
    let level=max(.02,length(bearing));
    let toSun=rotate(vec2f(bearing.y,bearing.x),capeTurn)*vec2f(1.,-1.)/level;
    let land=capeLand(d,size.y,size.x,toSun,g.sun.y/level);
    color=land.albedo*capeLit(l,land.facing,cloud,land.open);
    if(land.water>0.){color=mix(color,capeWater(d,ne,v,size.y,land.photo,l,cloud),land.water);}
  }
  if(far>0.||!loaded){
    let water=capeWater(d,ne,v,size.y,vec3f(.3),l,cloud);
    let outer=beyondCape(ne,size.y,water/max(lit,vec3f(.001)))*lit;
    color=mix(color,outer,select(1.,far,loaded));
  }
  return color;
}
fn localGround(v:vec3f,uv:vec2f)->vec3f {
  let returning=g.geo.x==4.;
  let launch=g.screen.w==0.&&g.geo.x!=5.&&!returning;
  let offset=select(0.,g.flight.y,launch);
  let h=max(.04,g.geo.y+offset+g.eye.y+select(31.95,0.,returning));
  let radius=6371000.;
  let b=-(radius+h)*v.y;
  let c=h*(2.*radius+h);
  let disc=b*b-c;
  let upper=smoothstep(1263.,21600.,h);
  let horizon=localHorizon(upper);
  if(disc<=0.){return horizon;}
  let dist=c/(b+sqrt(disc));
  let xz=g.eye.xz+v.xz*dist;
  let incidence=sqrt(disc)/radius;
  if(!returning){
    var northEast=xz;
    if(launch){northEast=rotate(xz+vec2f(g.flight.x,0.),g.flight.z);}
    let color=cape(northEast,v,dist,weatherScreen(uv,2).r);
    return capeAir(color,v,dist,h,incidence,horizon);
  }
  // Integrated column from ground to camera. Use the spherical limit
  // at the ground tangent, and the finite path at low camera heights.
  let mass=slantMass(incidence);
  let along=dist/h*(1.-exp(-h/vec2f(8420.,1200.)));
  let path=min(mass,along);
  let optical=gasTau*path.x+dustTau*path.y;
  let fog=1.-exp(-optical);
  return mix(sea(v,dist,xz),horizon,fog);
}
// During the short overlap between two atmospheric models the
// underlying terrain and air column are integrated on a separate grid.
// Geographical detail and cloud footprints still use the output optics.
override survey:bool=false;
@fragment fn sky(@builtin(position) position:vec4f)->@location(0) vec4f{
  let resolution=select(g.screen.xy,ceil(g.screen.xy*.625),survey);
  let uv=position.xy/resolution;
  if(g.geo.x==8.){
    let radius=dot(uv-.5,uv-.5);
    let background=mix(vec3f(.002,.004,.007),vec3f(.022,.034,.052),exp(-6.8*radius));
    return vec4f(background,60000.);
  }
  let v=ray(uv);
  if(g.geo.x==9.){return vec4f(photographicEarth(v,vec3f(0.)),60000.);}
  let air=earthLight();
  var color=vec3f(0.);
  // Surface depths end at 60 km. Mark only point images in the unused
  // range beyond that for the final reconstruction (post.wgsl).
  var skyDepth=60000.;
  if(air<.999){
    let blocked=dot(v,g.earth.xyz)>sqrt(max(0.,1.-sqr(g.earth.w)))||
      (g.geo.x!=2.&&dot(v,g.moon.xyz)>sqrt(max(0.,1.-sqr(g.moon.w))));
    let bright=(g.geo.x==1.||g.geo.x==2.||g.geo.x==7.)&&g.regolith.z==1.;
    // Neither the dazzled eye nor a short exposure records stars in the lunar day.
    let lunarDay=g.geo.x==3.&&g.sun.y>0.;
    if(!blocked&&!bright&&!lunarDay){
      let points=stars(v,2.*g.forward.w/resolution.y);
      if(any(points>vec3f(1e-7))){skyDepth=64000.;}
      color=(starGlow()*(.23+.23*g.screen.w)+points)*starlight()+corona(v);
    }
    let earthNear=g.earth.w>3.667*g.moon.w;
    if(g.geo.x==2.||g.geo.x==3.){
      color=body(v,g.earth,true,color);
    }else if(earthNear){
      color=body(v,g.moon,false,color);
      color=body(v,g.earth,true,color);
    }else{
      color=body(v,g.earth,true,color);
      color=body(v,g.moon,false,color);
    }
    let forwardGlare=select(1.,smoothstep(0.,.25,dot(v,g.sun.xyz)),bright);
    color+=sunGlow(v)*forwardGlare;
  }
  if(air>.0001){
    let upper=smoothstep(1263.,21600.,g.geo.y);
    let haze=vec3f(.172,.386,.711);
    let stratosphere=mix(haze,vec3f(.01,.042,.113),pow(sat(v.y*1.9),.5));
    var skyColor=mix(clearAir(v),stratosphere,smoothstep(480.,4740.,g.geo.y))+sunGlow(v);
    skyColor=mix(skyColor,localHorizon(upper),1.-smoothstep(0.,.036,abs(v.y)));
    if(v.y<0.){
      skyColor=localGround(v,uv);
    }
    if(g.geo.x==4.){
      skyColor=recoverySky(v,1.e6);
    }
    let vol=resolvedWeather(uv);
    color=mix(color,withWeather(skyColor,vol),air);
  }
  return vec4f(color,skyDepth);
}
