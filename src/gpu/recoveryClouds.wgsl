// One flat map of the cloud over the recovery area, drawn once from the same
// satellite patches and the same cover as the globe's clouds, after common.wgsl
// and globe.wgsl. weather.wgsl builds its deep clouds on it, so the clouds that
// fade in below 41 km stand where the globe already showed them.
struct Place{centre:vec4f,along:vec4f,across:vec4f,}  // centre.w: width in metres
@group(2) @binding(0) var<uniform> place:Place;
@group(2) @binding(1) var drawn:texture_2d<f32>;
@group(2) @binding(2) var edgeS:sampler;
const metresPerRadius=6371000.;
const bankDepth=1050.;             // Thickness of the marine bank in localWeather.ts
const sourceWay=vec2f(.9554,.2954);// Dawn sky in the bank's axes, as in cloudLight.wgsl
const sourceRise=.2654;
// Amount of cloud: positive inside a cloud and larger towards its middle.
@fragment fn relief(@builtin(position) at:vec4f)->@location(0) vec4f{
  let size=vec2f(textureDimensions(drawn));
  let p=(at.xy/size-.5)*place.centre.w/metresPerRadius;
  let n=normalize(place.centre.xyz*sqrt(1.-dot(p,p))+place.along.xyz*p.x+place.across.xyz*p.y);
  let foot=.001*place.centre.w/size.x;
  let broad=lowMap(n,foot,3.4);
  let kind=cloudKind(broad);
  let cover=lowCover(lowMap(n+.00052*sin(n.zxy*940.+2.1*sin(n.yzx*2270.)),foot,0.));
  let lod=patchLod(foot);
  let coarse=cloudRank(chartAt(n,patchCells(n,false)),kind,lod);
  let fine=cloudRank(chartAt(n,fineCells(n)),kind,lod+log2(finePatch)-.35);
  let x=coarse-.5+cover+.36*fine*smoothstep(-.1,.25,coarse+cover-.2);
  return vec4f(.5+.5*x,0.,0.,1.);
}
fn topAt(uv:vec2f)->f32{return bankTop(2.*textureSampleLevel(drawn,edgeS,uv,0.).r-1.);}
// Green is the height below which a neighbour stands in front of the dawn.
// Blue is the mean height of the cloud round about, which hides the sky.
@fragment fn surroundings(@builtin(position) at:vec4f)->@location(0) vec4f{
  let uv=at.xy/vec2f(textureDimensions(drawn));
  let metre=1./place.centre.w;
  var shade=0.;
  for(var i=1;i<=16;i++){
    let d=250.*f32(i);
    shade=max(shade,topAt(uv+sourceWay*d*metre)-d*sourceRise/bankDepth);
  }
  var round=0.;
  for(var i=0;i<12;i++){
    let a=2.4*f32(i);
    round+=topAt(uv+vec2f(cos(a),sin(a))*1500.*sqrt((f32(i)+.5)/12.)*metre)/12.;
  }
  return vec4f(textureLoad(drawn,vec2i(at.xy),0).r,shade,round,1.);
}
@fragment fn smaller(@builtin(position) at:vec4f)->@location(0) vec4f{
  return textureSampleLevel(drawn,edgeS,at.xy/vec2f(max(vec2u(1u),textureDimensions(drawn)/2u)),0.);
}
