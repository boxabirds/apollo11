// The broken trade-wind cloud over the recovery area, after weather.wgsl. The map
// (recoveryClouds.wgsl) says where cloud stands and how tall it is. The volume
// gives it billows. A volume 14.6 km wide showed as one repeated pattern, so
// each cell of a triangular grid reads another part of it.
const marine=3u;
const cellWidth=5300.;
fn hash22(p:vec2f)->vec2f{
  var q=fract(p.xyx*vec3f(.1031,.1030,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.xx+q.yz)*q.zy);
}
fn marineCell(p:vec2f,z:f32)->vec4f{
  let q=p/cellWidth;
  let skewed=q+(q.x+q.y)*.36602540;
  let base=floor(skewed);
  let f=skewed-base;
  // Corner weights, largest first, then their corners.
  let lower=f.x>f.y;
  var w=vec3f(1.-max(f.x,f.y),abs(f.x-f.y),min(f.x,f.y));
  var first=base;
  var second=base+select(vec2f(0.,1.),vec2f(1.,0.),lower);
  var third=base+1.;
  if(w.y>w.x){w=w.yxz;let t=first;first=second;second=t;}
  if(w.z>w.x){w=w.zyx;let t=first;first=third;third=t;}
  if(w.z>w.y){w=w.xzy;second=third;}
  let at=p/domain[marine];
  let near=textureSampleLevel(optical,cyclic,inAtlas(marine,vec3f(at+hash22(first+31.),z)),0.);
  // The second cell has gone before the third takes its place.
  let share=smoothstep(0.,1.,(w.x-w.y)/max(.0001,min(.13,w.x-w.z)));
  if(share>=1.){return near;}
  let other=textureSampleLevel(optical,cyclic,inAtlas(marine,vec3f(at+hash22(second+31.),z)),0.);
  return mix(other,near,.5+.5*share);
}
// First distance at which a ray passes a level, on the round Earth. It starts
// c metres above the level, climbs v per metre and gains k r² by the curvature.
fn crossing(c:f32,v:f32,k:f32)->f32{
  let d=v*v-4.*k*c;
  if(d<0.||(c>0.&&v>=0.)){return 1.e9;}
  let s=sqrt(d);
  if(c>0.){return 2.*c/(s-v);}
  if(v>=0.){return -2.*c/max(1.e-9,v+s);}
  return (s-v)/(2.*k);
}
fn marineSpan(h:f32,v:f32,k:f32,reach:f32)->vec2f{
  let toTop=h-baseHeight[marine]-thickness[marine];
  let toBase=h-baseHeight[marine];
  if(toBase<0.){return vec2f(crossing(toBase,v,k),min(reach,crossing(toTop,v,k)));}
  var out=crossing(toBase,v,k);
  if(toTop<=0.){return vec2f(0.,min(reach,min(out,crossing(toTop,v,k))));}
  let d=v*v-4.*k*toTop;
  if(d>0.){out=min(out,(sqrt(d)-v)/(2.*k));}
  return vec2f(crossing(toTop,v,k),min(reach,out));
}
fn marineBank(a:AirFrame,dir:vec3f,seed:f32,reflection:bool)->Integral{
  var sum=Integral(vec3f(0.),1.,vec4f(0.),0.,0.);
  let layer=thickness[marine];
  let base=baseHeight[marine];
  let width=recovery[0].z;
  if(width<=0.){return sum;}
  let reach=mix(52000.,210000.,smoothstep(2500.,20000.,a.o.z));
  let curve=(1.-a.v.z*a.v.z)/12742000.;
  let span=marineSpan(a.o.z,a.v.z,curve,reach);
  let distance=span.y-span.x;
  if(distance<=.001){return sum;}
  let near=1.-smoothstep(0.,5750.,span.x);
  let dense=1.-smoothstep(195.,1930.,span.x);
  let economy=select(mix(.71,1.,smoothstep(.49,.87,g.screen.z)),.47,reflection);
  let weight=economy*gridSize.z;
  let n=i32(clamp(ceil(distance/(38.+span.x*.002)*weight),5.,max(6.,weight*(29.+16.*near+23.*dense))));
  let glow=exp(3.85*(clamp(dot(a.v,a.s),-1.,1.)-1.));
  let haze=recoverySky(dir,1.e6);
  let area=.000031/(1.+a.o.z*.000251);
  let closeMix=near*smoothstep(1300.,12500.,distance)*.961;
  let grazing=sqrt(max(abs(a.v.z),.03));
  let texel=width/f32(textureDimensions(recoveryMap).x);
  var t0=span.x;
  for(var i=0;i<n;i++){
    let u=(f32(i)+1.)/f32(n);
    let t1=span.x+distance*mix(u,u*u,closeMix);
    let step=t1-t0;
    let r=mix(t0,t1,seed);
    let start=t0;
    t0=t1;
    let z=(a.o.z+r*(a.v.z+r*curve)-base)/layer;
    if(z<=.002||z>=.998){continue;}
    let p=a.o.xy+r*a.v.xy;
    let footprint=2.*g.forward.w*r/gridSize.y;
    let rim=max(abs(p.x),abs(p.y))/width;
    if(rim>.49){continue;}
    let lod=max(0.,log2(footprint/(texel*grazing)));
    let fall=.6*smoothstep(.42,.49,rim);
    var map=textureSampleLevel(recoveryMap,cyclic,p/width+.5,lod);
    var x=2.*map.r-1.-fall;
    if(x<-.35){continue;}
    let detail=1.-smoothstep(19.,107.,footprint);
    let flat_=vec3f(p,z*layer);
    var swirl=vec3f(0.);
    var turbulence=vec4f(.49,.49,.5,.5);
    var bent=flat_;
    let ragged=1.-smoothstep(90.,330.,footprint);
    if(!reflection&&ragged>.001){
      // The eddies repeat every 1.5 km. Bend them out of step with themselves.
      let way=p.yx*vec2f(.00027,.00031);
      bent+=vec3f(900.*sin(way+1.7*sin(p*.000113)),0.);
      turbulence=textureSampleLevel(structure,cyclic,bent*.000661,0.);
      swirl=vec3f(turbulence.zw-.5,turbulence.r-.491)*(164.*detail)*vec3f(1.,1.,1./layer);
      // The eddies tear the straight edges left by the map's pixels.
      let torn=p+ragged*(640.*(turbulence.zw-.5)+520.*(turbulence.yx-vec2f(.49)));
      map=textureSampleLevel(recoveryMap,cyclic,torn/width+.5,lod);
      x=2.*map.r-1.-fall;
    }
    let top=bankTop(x+.05);
    let within=z/max(.01,top);
    if(x<-.05||within>1.12){continue;}
    let q=vec3f(p,min(.984,within))+swirl;
    // Beyond the reach of the volume's own texels, use its mean.
    let solid=1.-smoothstep(70.,200.,footprint/grazing);
    var cell=vec4f(.62,.68+.3*z,.55+.4*z,.68+.3*z);
    if(solid>0.){cell=mix(cell,marineCell(q.xy,q.z),solid);}
    // Shape the cloud out of the map: domed above, ragged where it is thin.
    let body=x-.02+.17*(cell.x-.5)*solid+.30*(turbulence.x-.49);
    let shape=smoothstep(0.,.14,body)*(1.-smoothstep(.55,1.1,within+.34*(.5-cell.x)*solid));
    // Wisps at the margin hold little water, so the edge stays soft.
    var amount=cell.x*shape*mix(.22,1.,smoothstep(0.,.42,x));
    if(amount<=.001){continue;}
    var localLight=1.;
    if(!reflection&&detail>.0025){
      let cloudlet=textureSampleLevel(structure,cyclic,bent*.00201+.139*turbulence.wzx,0.);
      let fine=1.-smoothstep(5.,21.,footprint);
      var curl=.482;
      if(fine>0.){curl=textureSampleLevel(structure,cyclic,bent*.00534+.169*cloudlet.wzx,0.).x;}
      let gain=1.+1.74*detail*(turbulence.x-.49);
      let den=1.54*(cloudlet.x-.482)+.94*fine*(curl-.482);
      amount=clamp(amount*gain+(.662*amount+.194)*den*detail*smoothstep(0.,.3,amount),0.,1.);
      let upstream=textureSampleLevel(structure,cyclic,bent*.00201+.139*turbulence.wzx+a.s*.086,0.);
      localLight=clamp(1.-detail*(.444*(cloudlet.x-.48)+1.21*(upstream.r-cloudlet.r)),.42,1.25);
    }
    let sigma=amount*extinction[marine];
    let dtau=sigma*step;
    let trans=exp(-dtau);
    let contribution=sum.T*(1.-trans);
    // The volume holds its light for a closed deck. Open cloud gets more of it,
    // less what a taller neighbour takes away from the dawn and from the sky.
    let open=1.-shape*.6;
    let behind=exp(-3.2*max(0.,map.g-z));
    let opticalPath=mix(cell.a,1.,.5*open)*mix(1.,behind,.75);
    let sky=mix(cell.b,1.,.4*open)*(1.-.6*map.b*(1.-z))*mix(.45,1.,smoothstep(.1,.95,within));
    let single=sixth(opticalPath)*localLight;
    let fill=opticalPath*localLight;
    let L=vec3f(.062,.081,.139)+vec3f(.224,.251,.351)*(.41+.59*sky)+
      vec3f(.694,.264,.131)*(.074+.926*glow)*(.248*fill+.55*single+.24*sky);
    let aerial=exp(-r*area)*(1.-smoothstep(.5*reach,.98*reach,r));
    sum.rgb+=mix(haze,L,aerial)*contribution;
    sum.tau+=sigma*clamp(vec4f(24.,96.,320.,1024.)-start,vec4f(0.),vec4f(step));
    sum.front+=contribution*r;
    sum.tail+=dtau;
    sum.T*=trans;
    if(sum.T<.007){break;}
  }
  return sum;
}
