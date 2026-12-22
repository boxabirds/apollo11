// One softer level of a room's reflection cube. Directions, not texels, are averaged, so
// the faces keep matching at their edges.
struct Face{index:f32,size:f32}
@group(0) @binding(0) var room:texture_cube<f32>;
@group(0) @binding(1) var smoothS:sampler;
@group(0) @binding(2) var<uniform> face:Face;
@vertex fn corner(@builtin(vertex_index) i:u32)->@builtin(position) vec4f{
  return vec4f(f32((i<<1u)&2u)*2.-1.,f32(i&2u)*2.-1.,0.,1.);
}
const brightest=6.; // a lamp above this would break up into spots
@fragment fn soften(@builtin(position) at:vec4f)->@location(0) vec4f{
  let q=2.*at.xy/face.size-1.;
  var d:vec3f;
  switch i32(face.index){
    case 0:{d=vec3f(1.,-q.y,-q.x);}
    case 1:{d=vec3f(-1.,-q.y,q.x);}
    case 2:{d=vec3f(q.x,1.,q.y);}
    case 3:{d=vec3f(q.x,-1.,-q.y);}
    case 4:{d=vec3f(q.x,-q.y,1.);}
    default:{d=vec3f(-q.x,-q.y,-1.);}
  }
  d=normalize(d);
  let side=normalize(cross(d,select(vec3f(0.,1.,0.),vec3f(1.,0.,0.),abs(d.y)>.8)));
  let up=cross(side,d);
  var sum=vec3f(0.);var total=0.;
  for(var y=-2;y<=2;y++){for(var x=-2;x<=2;x++){
    let o=vec2f(f32(x),f32(y));
    let w=exp(-.35*dot(o,o));
    let s=textureSampleLevel(room,smoothS,d+(o.x*side+o.y*up)*1.3/face.size,0.).rgb;
    sum+=w*min(s,vec3f(brightest));total+=w;
  }}
  return vec4f(sum/total,1.);
}
