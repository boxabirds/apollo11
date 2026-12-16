// Two startup compute passes build cloud water and optical depth.
// Positions run along north and east followed by normalized height.
@group(0) @binding(0) var volumeOut:texture_storage_3d<rgba8unorm,write>;
@group(0) @binding(1) var cycle:sampler;
@group(0) @binding(2) var basisNoise:texture_3d<f32>;
@group(0) @binding(3) var condensate:texture_3d<f32>;
fn basis(p:vec3f)->vec4f{return textureSampleLevel(basisNoise,cycle,p,0.);}
fn ramp(a:f32,b:f32,x:f32)->f32{return smoothstep(a,b,x);}
// Nonuniform condensation height, buoyant turrets and a cap where
// entrainment erodes cloud. The two high banks are vertically sheared.
fn cloudWater(k:u32,q:vec3f)->f32{
  let z=q.z;
  let h=z*thickness[k]/domain[k];
  let p=vec3f(q.xy,h);
  let air=basis(p+vec3f(.13,.64,.393+f32(k)*.293));
  let drift=vec3f(air.zw-.5,air.y-.5);
  let curl=basis(p*4.0+drift*.143+vec3f(.62,.125,.66));
  let turbulence=curl.zwx-.5;
  let u=p+.061*drift+.017*turbulence;
  let column=basis(vec3f(q.xy+.027*drift.xy,.337+.284*f32(k)));
  let bottom=.047+.119*(column.z-.5)+.038*turbulence.x;
  let a=basis(u*2.+vec3f(.8,.42,.271));
  let b=basis(u*5.+vec3f(.32,.313,.62));
  let c=basis(u*11.+drift*.217);
  if(k==2u){
    // Ice veils stretch along the shear instead of forming towers.
    let q1=p*vec3f(4.,1.,4.)+vec3f(.196*z*z,-.037*z,.12)+.19*drift;
    let sheet=basis(q1);
    let wisp=basis(q1*3.+.11*turbulence);
    let streak=basis(q1*7.+.11*turbulence);
    let ice=.57*air.w+.23*sheet.x+.131*wisp.z+.069*streak.x;
    let depth=ramp(.019,.38,z)*(1.-ramp(.59,.97,z));
    return depth*ramp(.26,.89,ice-.14*abs(z-.41))*(.624+.357*wisp.w);
  }
  var core=.39*column.z+.25*column.w+.19*a.z+.17*a.x;
  var form=.58*a.x+.23*b.x+.133*c.x+.057*b.y;
  var cut=0.605;
  var cap=.164+.849*ramp(.435,.704,core);
  var flatten=.32;
  if(k==1u){
    core=.37*column.w+.33*a.w+.18*curl.z+.12*column.x;
    form=.44*b.x+.233*b.z+.24*a.x+.087*c.x;
    cut=0.624;
    cap=.29+.526*ramp(.39,.72,core);
    flatten=.22;
  }
  if(k==3u){
    core=.43*column.w+.23*a.w+.19*air.z+.15*a.z;
    form=.42*a.x+.22*b.x+.19*c.x+.17*b.z;
    // Nearly closed. The recovery map opens the gaps (marineBank.wgsl).
    cut=0.488;
    cap=.24+.626*ramp(.32,.74,core);
    flatten=.21;
  }
  let profile=ramp(bottom-.04,bottom+.103,z)*(1.-ramp(cap-.194,cap+.091,z));
  let score=core*.67+form*.33-(1.-profile)*flatten;
  let shape=ramp(cut-.064,cut+.105,score);
  return shape*profile*(.64+.36*ramp(.0,.34,z));
}
@compute @workgroup_size(8,8,4)
fn condense(@builtin(global_invocation_id) id:vec3u){
  let dims=textureDimensions(volumeOut);
  if(any(id>=dims)){return;}
  let layers=dims.z/4u;
  let k=id.z/layers;
  let q=(vec3f(vec3u(id.xy,id.z%layers))+.5)/vec3f(vec3u(dims.xy,layers));
  let rho=cloudWater(k,q);
  textureStore(volumeOut,id,vec4f(rho,0.,0.,0.));
}
fn obscured(k:u32,p:vec3f)->f32{
  return textureSampleLevel(condensate,cycle,inAtlas(k,p),0.).x;
}
@compute @workgroup_size(8,8,4)
fn lightCloud(@builtin(global_invocation_id) id:vec3u){
  let dims=textureDimensions(volumeOut);
  if(any(id>=dims)){return;}
  let layers=dims.z/4u;
  let k=id.z/layers;
  let q=(vec3f(vec3u(id.xy,id.z%layers))+.5)/vec3f(vec3u(dims.xy,layers));
  let rho=textureLoad(condensate,id,0).r;
  // Launch azimuth and elevation in the local north/east frame.
  // In the Pacific the sun is below the horizon. The dominant sky
  // light enters from the brighter eastern quadrant near dawn.
  let source=select(vec3f(.09046,.79922,.59420),normalize(vec3f(.954,.295,.265)),k==3u);
  let dawn=vec3f(.38063,.92260,.06278);
  var early=0.;
  var sky=1.;
  var depth=0.;
  if(k<3u||rho>0.){
    let ds=(1.-q.z)*thickness[k]/14.;
    let dir=vec3f(source.xy*ds/(source.z*domain[k]),ds/thickness[k]);
    let slant=vec3f(dawn.xy*ds/(dawn.z*domain[k]),ds/thickness[k]);
    var direct=0.;
    var vertical=0.;
    for(var s=0;s<14;s++){
      let t=f32(s)+.5;
      direct+=obscured(k,q+t*dir);
      if(k<3u){early+=obscured(k,q+t*slant);}
      vertical+=obscured(k,q+vec3f(0.,0.,t*dir.z));
    }
    depth=direct*ds*extinction[k]/source.z;
    early=select(early*ds*extinction[k]/dawn.z,depth,k==3u);
    sky=exp(-.172*vertical*ds*extinction[k]);
  }
  // Encode attenuated optical depth for both illumination directions
  // in the same RGBA8 atlas. The sixth power recovers the direct path.
  textureStore(volumeOut,id,vec4f(rho,exp(-depth/6.),sky,exp(-early/6.)));
}
