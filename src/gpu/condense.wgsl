// A periodic, analytic 3D basis. Generated once on this GPU. Channel
// 0 is an envelope with convex tops, 1 is the erosion signal and 2–3
// are smooth turbulence fields. There are no camera coordinates here.
@group(0) @binding(0) var basisOut:texture_storage_3d<rgba8unorm,write>;
fn hashLattice(id:vec3i,freq:i32)->vec3f{
  let v=vec3u((id+freq)%freq);
  var h=v.x*0xb5297a4du+v.y*0x68e31da4u+v.z*0x1b56c4e9u+0xd0954377u;
  h=(h^(h>>16u))*0x7feb352du;
  h=(h^(h>>15u))*0x846ca68bu;
  h=h^(h>>16u);
  return vec3f(vec3u(h,h>>10u,h>>20u)&vec3u(1023u))*(1./1024.);
}
fn billows(q:vec3f,n:i32)->f32{
  let p=q*f32(n);
  let a=vec3i(floor(p));let f=fract(p);
  var nearest=1.4;
  for(var k=-1;k<=1;k++){
    for(var j=-1;j<=1;j++){
      for(var i=-1;i<=1;i++){
        let step=vec3i(i,j,k);
        let offset=vec3f(step)+hashLattice(a+step,n)-f;
        nearest=min(nearest,dot(offset,offset));
      }
    }
  }
  return 1.-sqrt(nearest);
}
fn current(q:vec3f,n:i32)->vec3f{
  let p=q*f32(n);
  let a=vec3i(floor(p));let u=fract(p);
  let r=u*u*u*(u*(6.*u-15.)+10.);
  var out=vec3f(0.);
  for(var z=0;z<2;z++){
    let l=hashLattice(a+vec3i(0,0,z),n);
    let m=hashLattice(a+vec3i(1,0,z),n);
    let b=hashLattice(a+vec3i(0,1,z),n);
    let c=hashLattice(a+vec3i(1,1,z),n);
    out+=mix(mix(l,m,r.x),mix(b,c,r.x),r.y)*select(1.-r.z,r.z,z==1);
  }
  return out;
}
@compute @workgroup_size(4,4,4)
fn form(@builtin(global_invocation_id) id:vec3u){
  let dims=textureDimensions(basisOut);
  if(any(id>=dims)){return;}
  let p=(vec3f(id)+.5)/vec3f(dims);
  let a=current(p,5);
  let b=current(p,11);
  let c=current(p,23);
  let d=current(p,36);
  let warped=fract(p+(a.yzx*.62+b*.23+c*.15-.5)*.061);
  let w=billows(warped,8);
  let m=billows(warped,17);
  let eddy=billows(p,28);
  let envelope=.415*a.x+.285*w+.157*m+.099*c.x+.044*eddy;
  let erosion=.561*eddy+.258*d.y+.181*c.y;
  let transport=.667*a.yz+.223*b.yz+.110*c.yz;
  textureStore(basisOut,id,vec4f(envelope,erosion,transport));
}
