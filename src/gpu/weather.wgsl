// Integrate in the local tangent frame in metres. All views sample
// the same advected condensate. No slices are drawn to the screen.
@group(1) @binding(21) var structure:texture_3d<f32>;
@group(1) @binding(22) var optical:texture_3d<f32>;
@group(1) @binding(23) var cyclic:sampler;
@group(1) @binding(24) var<uniform> gridSize:vec4f;
@group(1) @binding(25) var recoveryMap:texture_2d<f32>;
// Place of the vehicle in that map and its width in metres, then the scene's
// X and Z axes in the map.
@group(1) @binding(26) var<uniform> recovery:array<vec4f,2>;
struct Integral {
  rgb:vec3f,
  T:f32,
  tau:vec4f,
  front:f32,
  tail:f32,
}
struct WeatherImage {
  @location(0) scattered:vec4f,
  @location(1) close:vec4f,
  @location(2) shade:vec4f,
}
struct AirFrame {
  // x and y are horizontal. z is height above sea level.
  o:vec3f,
  v:vec3f,
  s:vec3f,
  time:f32,
}
fn reference(v:vec3f)->AirFrame{
  if(g.geo.x==4.){
    let turn=mat2x2f(recovery[1].xy,recovery[1].zw);
    return AirFrame(vec3f(recovery[0].xy+turn*g.eye.xz,max(.1,g.geo.y+g.eye.y)),
      vec3f(turn*v.xz,v.y),vec3f(turn*g.sun.xz,g.sun.y),g.flight.x);
  }
  let pad=g.screen.w>.5||g.geo.x==5.;
  let az=select(g.flight.z,0.,pad);
  let alt=g.eye.y+g.geo.y+31.95+select(g.flight.y,0.,pad);
  let at=rotate(g.eye.xz+vec2f(select(g.flight.x,0.,pad),0.),az);
  let along=rotate(v.xz,az);
  let sun=rotate(g.sun.xz,az);
  // The final count follows the flight clock. Hold the same sky over
  // the access arm and pad while the long cabin checklist is skipped.
  let time=select(max(-10.,g.eq90.w),-10.,pad);
  return AirFrame(vec3f(at,alt),vec3f(along,v.y),vec3f(sun,g.sun.y),time);
}
fn airSpan(h:f32,slope:f32,low:f32,thick:f32,reach:f32)->vec2f{
  // A conservative interval includes the horizon's curvature, even
  // when the ray runs nearly parallel to the surface. Integrate only
  // points inside the curved limits below.
  let z=select(min(-.000001,slope),max(.000001,slope),slope>=0.);
  let bend=(1.-z*z)*reach*reach/12742000.;
  let edges=(vec2f(low-bend,low+thick)-h)/z;
  return vec2f(max(0.,min(edges.x,edges.y)),min(reach,max(edges.x,edges.y)));
}
fn phaseHG(c:f32,g1:f32)->f32{
  let d=1.+g1*g1-2.*g1*c;
  return (1.-g1*g1)/(d*sqrt(d));
}
fn transmittance(cell:vec4f,mu:f32)->f32{
  return mix(cell.a,cell.g,smoothstep(.06278,.5942,mu));
}
fn sixth(x:f32)->f32{
  let x3=x*x*x;
  return x3*x3;
}
fn directAt(a:AirFrame,p:vec3f,depth:f32)->f32{
  if(g.geo.x==4.){return 1.;}
  let slope=a.s.xy/max(.05,a.s.z);
  var sun=1.;
  for(var k=0u;k<3u;k++){
    let dz=baseHeight[k]-p.z;
    if(dz> -thickness[k]){
      let h=sat(-dz/thickness[k]);
      let uv=windCoordinate(k,p.xy+slope*max(0.,dz),h,a.time);
      let column=textureSampleLevel(optical,cyclic,inAtlas(k,vec3f(uv,h)),0.);
      let visibility=sixth(transmittance(column,a.s.z));
      let strength=select(.63,.51,k==2u)*(1.-smoothstep(39000.,72000.,depth));
      sun*=mix(1.,visibility,strength);
    }
  }
  return sun;
}
const jitterSpan=.556; // of a step: the range of the interleaved offset in weatherCamera
fn scatter(a:AirFrame,k:u32,acc:Integral,seed:f32,reflection:bool)->Integral{
  let cirrus=k==2u;
  let base=baseHeight[k];
  let layer=thickness[k];
  let upper=smoothstep(5000.,22500.,a.o.z);
  let maxD=select(mix(36800.,89500.,upper),82600.,cirrus);
  let span=airSpan(a.o.z,a.v.z,base,layer,maxD);
  let distance=span.y-span.x;
  if(distance<=.001||acc.T<.009){return acc;}
  let near=1.-smoothstep(0.,5750.,span.x);
  let dense=1.-smoothstep(195.,1930.,span.x);
  let economy=select(mix(.71,1.,smoothstep(.49,.87,g.screen.z)),.47,reflection);
  let weight=select(1.,.57,cirrus)*economy*gridSize.z;
  let maxSamples=weight*(29.+16.*near+23.*dense);
  let targetStep=select(38.,132.,cirrus)+span.x*.002;
  let n=i32(clamp(ceil(distance/targetStep*weight),5.,max(6.,maxSamples)));
  let mu=clamp(dot(a.v,a.s),-1.,1.);
  let forward=phaseHG(mu,.68);
  let phase=.69*forward+.31*phaseHG(mu,-.27);
  let diffuse=phaseHG(mu,.37);
  let dawn=1.-smoothstep(.06278,.44,a.s.z);
  let warm=mix(vec3f(1.),vec3f(1.14,.647,.36),dawn);
  let white=warm*mix(vec3f(.943,.973,1.055),vec3f(1.07,1.042,.984),sat(.71+.34*mu));
  let slope=(1.-a.v.z*a.v.z)/12742000.;
  let scale=1./domain[k];
  let area=select(.000031,.000017,cirrus)/(1.+a.o.z*.000251);
  let skyTint=mix(vec3f(1.),vec3f(.831,.643,.57),dawn);
  let farSky=skyTint*mix(vec3f(.621,.747,.91),vec3f(.21,.405,.752),upper);
  var sum=acc;
  var t0=span.x;
  // Increase spatial resolution around the camera for a long horizontal
  // path. Update opacity exactly for the partial interval in each depth bin.
  let closeMix=near*smoothstep(1300.,12500.,distance)*.961;
  for(var i=0;i<n;i++){
    let u=(f32(i)+1.)/f32(n);
    let f=mix(u,u*u,closeMix);
    let t1=span.x+distance*f;
    let step=t1-t0;
    let r=mix(t0,t1,seed);
    let z=(a.o.z+r*(a.v.z+r*slope)-base)/layer;
    if(z>.002&&z<.998){
      let index=a.o.xy-flow(k,z)*(a.time-epoch[k]);
      let q=vec3f(origin[k]+scale*(index+r*a.v.xy),z);
      // A sample stands for its pixel across the ray and for the span of
      // its jitter along it. Detail finer than either cannot be resolved,
      // and would only alias into speckle at the cloud edges.
      let footprint=max(2.*g.forward.w*r/gridSize.y,jitterSpan*step);
      let detail=(1.-smoothstep(19.,107.,footprint));
      let p=vec3f(index+r*a.v.xy,z*layer);
      var samplePos=q;
      var turbulence=vec4f(.45);
      if(!reflection&&!cirrus&&detail>.001){
        turbulence=textureSampleLevel(structure,cyclic,p*.000661,0.);
        // Shear the condensation boundary by the velocity eddies in
        // metres, with no swimming relative to the weather frame.
        let swirl=vec3f(turbulence.zw-.5,turbulence.r-.491);
        samplePos+=swirl*(164.*detail)*vec3f(scale,scale,1./layer);
      }
      let cell=textureSampleLevel(optical,cyclic,inAtlas(k,samplePos),0.);
      if(cell.x>.001){
        var amount=cell.x;
        var localLight=1.;
        if(!reflection&&!cirrus&&detail>.0025){
          let cloudlet=textureSampleLevel(structure,cyclic,p*.00201+.139*turbulence.wzx,0.);
          let curl=textureSampleLevel(structure,cyclic,p*.00534+.169*cloudlet.wzx,0.);
          let fine=1.-smoothstep(5.,21.,footprint);
          let gain=1.+1.74*detail*(turbulence.x-.49);
          let den=1.54*(cloudlet.x-.482)+.94*fine*(curl.x-.482);
          amount=clamp(cell.x*gain+(.662*cell.x+.194)*den*detail,0.,1.);
          // Estimate the extra shadow of the unresolved cloudlets.
          let upstream=textureSampleLevel(structure,cyclic,p*.00201+.139*turbulence.wzx+a.s*.086,0.);
          let delta=upstream.r-cloudlet.r;
          localLight=clamp(1.-detail*(.444*(cloudlet.x-.48)+1.21*delta),.42,1.25);
        }
        let sigma=amount*extinction[k]*(1.-smoothstep(.62*maxD,maxD,r));
        let dtau=sigma*step;
        let trans=exp(-dtau);
        let contribution=sum.T*(1.-trans);
        let sky=cell.b;
        let opticalPath=transmittance(cell,a.s.z);
        let single=sixth(opticalPath)*localLight;
        let fill=opticalPath*localLight;
        // The baked field stores line integrals toward the Sun and zenith.
        // A softened second lobe approximates higher scattering orders.
        let primary=(.265+.136*phase)*single;
        let multi=(.348+.114*diffuse)*fill;
        let ambient=mix(vec3f(.081,.107,.17),vec3f(.202,.269,.371),sky*localLight);
        var L=ambient+white*(primary+multi);
        if(cirrus){L=mix(L,skyTint*vec3f(.718,.768,.872)*(.88+.227*phase),.69);}
        let aerial=exp(-r*area);
        sum.rgb+=mix(farSky,L,aerial)*contribution;
        sum.tau+=sigma*clamp(vec4f(24.,96.,320.,1024.)-t0,vec4f(0.),vec4f(step));
        sum.front+=contribution*r;
        sum.tail+=dtau;
        sum.T*=trans;
        if(sum.T<.007){break;}
      }
    }
    t0=t1;
  }
  return sum;
}
fn march(a:AirFrame,dir:vec3f,jitter:f32,reflection:bool)->Integral{
  var cloud=Integral(vec3f(0.),1.,vec4f(0.),0.,0.);
  if(g.geo.x==4.){
    cloud=marineBank(a,dir,jitter,reflection);
  }else{
    // The first and last banks exchange order on downward rays. Keep
    // indices constant so the nested integration loop can hoist the
    // altitude, shear, phase function and sampling domain per bank.
    if(a.v.z<0.){cloud=scatter(a,2u,cloud,jitter,reflection);}
    else{cloud=scatter(a,0u,cloud,jitter,reflection);}
    cloud=scatter(a,1u,cloud,jitter,reflection);
    if(a.v.z<0.){cloud=scatter(a,0u,cloud,jitter,reflection);}
    else{cloud=scatter(a,2u,cloud,jitter,reflection);}
  }
  return cloud;
}
@fragment fn weatherCamera(@builtin(position) pos:vec4f)->WeatherImage{
  let st=pos.xy/gridSize.xy;
  let uv=select(st,st.yx,g.screen.x<g.screen.y);
  let dir=ray(uv);
  let a=reference(dir);
  // Interleaved gradient noise stays in screen space. It breaks
  // coherent quadrature rings without a frame-to-frame random shimmer.
  let interleave=fract(52.982*fract(dot(pos.xy,vec2f(.06711056,.00583715))));
  let sum=march(a,dir,.5+(interleave-.5)*jitterSpan,false);
  var shadow=1.;
  if(a.v.z<-.001&&g.geo.x!=4.){
    let distance=-a.o.z/a.v.z;
    if(distance<72000.){
      shadow=directAt(a,vec3f(a.o.xy+a.v.xy*distance,0.),distance);
    }
  }
  let cover=1.-sum.T;
  // Evaluate the sun at the vehicle reference rather than at the end
  // of the camera boom so orbit controls cannot relight the hull.
  let side=select(g.flight.z,0.,g.screen.w>.5||g.geo.x==5.||g.geo.x==4.);
  let pad=g.screen.w>.5||g.geo.x==5.;
  var centre=vec3f(rotate(vec2f(select(g.flight.x,0.,pad),0.),side),g.geo.y+31.95+select(g.flight.y,0.,pad));
  if(g.geo.x==4.){centre=vec3f(g.flight.yz,g.geo.y);}
  let localSun=directAt(a,centre,0.);
  let depth=sum.front/max(cover,.0001);
  return WeatherImage(vec4f(sum.rgb,cover),vec4f(1.)-exp(-sum.tau),
    vec4f(shadow,localSun,min(60000.,depth),min(10.,sum.tail)));
}
@fragment fn weatherReflection(@builtin(position) pos:vec4f)->@location(0) vec4f{
  let st=pos.xy/gridSize.xy;
  let az=(st.x-.5)*TAU;
  let theta=st.y*PI*.5;
  let dir=vec3f(sin(az)*sin(theta),cos(theta),-cos(az)*sin(theta));
  let sum=march(reference(dir),dir,.5,true);
  return vec4f(sum.rgb,1.-sum.T);
}
