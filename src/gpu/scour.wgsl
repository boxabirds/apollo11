// Rasterise all recorded release positions once into a projected survey
// grid. The inverse projection in lunarSoil is independent of the camera.
struct Sweep {
  projection:vec4f,
  sample:vec4f,  // row count, bins, inverse spacing, depth gradient scale
  origins:array<vec4f,128>,
}
@group(0) @binding(0) var<uniform> s:Sweep;
@group(0) @binding(1) var<storage,read> deposits:array<vec2f>;
@group(0) @binding(2) var bed:texture_storage_2d<rgba16float,write>;

@compute @workgroup_size(8,8)
fn scatter(@builtin(global_invocation_id) gid:vec3u){
  let d=vec2f(textureDimensions(bed));
  let q=(vec2f(gid.xy)+.5)*2./d-1.;
  let u=length(q);
  if(u>=1.){
    textureStore(bed,gid.xy,vec4f(0.));
    return;
  }
  let pos=s.projection.xy+q*s.projection.z/(1.-s.projection.w*u);
  let rows=u32(s.sample.x);
  let cols=u32(s.sample.y);
  var surface=vec2f(0.);
  var sweep=vec2f(0.);
  var slope=vec2f(0.);
  for(var i=0u;i<rows;i++){
    let offset=pos-s.origins[i].xy;
    let r=length(offset);
    let t=max(0.,r*s.sample.z-.5);
    let j=u32(t);
    if(j>=cols-1u){continue;}
    let a=i*cols+j;
    let first=deposits[a];
    let second=deposits[a+1u];
    let density=mix(first,second,fract(t));
    let direction=offset/max(.001,r);
    surface+=density;
    sweep+=direction*(density.x+.08*density.y);
    // A cut is negative elevation. The horizontal normal perturbation
    // has the opposite sign to the elevation derivative.
    slope+=direction*((second.x-first.x)-(second.y-first.y))*s.sample.w;
  }
  // Two kg/m² channels followed by a direction whose length encodes
  // shallow relief along the dominant flow. Limit normals for long hovers.
  let axis=sweep/max(.0000001,length(sweep));
  let gradient=clamp(dot(axis,slope),-.048,.048);
  let fade=1.-smoothstep(.982,1.,u);
  textureStore(bed,gid.xy,vec4f(surface*fade,axis*(1.+8.*gradient)));
}
