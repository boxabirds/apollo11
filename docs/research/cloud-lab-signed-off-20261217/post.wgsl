// Cloud lab image: bloom over a chain of half-size images, then white
// balance, saturation and a filmic tone map onto the canvas.
struct P {
  look:vec4f,      // bloom strength, saturation, tone map (0 ACES, 1 AgX, 2 AgX punchy, 3 clamp), bloom levels
  gain:vec4f,      // white balance gains rgb, 0
}
@group(0) @binding(0) var<uniform> p:P;
@group(0) @binding(1) var lin:sampler;
@group(0) @binding(2) var src:texture_2d<f32>;
@group(0) @binding(3) var dst:texture_storage_2d<rgba16float,write>;
@group(0) @binding(4) var coarse:texture_2d<f32>;

// 13-tap downsample of Jimenez, "Next Generation Post Processing in Call of
// Duty: Advanced Warfare", SIGGRAPH 2014.
@compute @workgroup_size(8,8) fn down(@builtin(global_invocation_id) id:vec3u){
  let n=textureDimensions(dst);
  if(any(id.xy>=n)){return;}
  let t=1./vec2f(textureDimensions(src));
  let uv=(vec2f(id.xy)+.5)/vec2f(n);
  let s=t;
  let a=textureSampleLevel(src,lin,uv+s*vec2f(-2.,-2.),0.).rgb;let b=textureSampleLevel(src,lin,uv+s*vec2f(0.,-2.),0.).rgb;
  let c=textureSampleLevel(src,lin,uv+s*vec2f(2.,-2.),0.).rgb;let d=textureSampleLevel(src,lin,uv+s*vec2f(-2.,0.),0.).rgb;
  let e=textureSampleLevel(src,lin,uv,0.).rgb;let f=textureSampleLevel(src,lin,uv+s*vec2f(2.,0.),0.).rgb;
  let g=textureSampleLevel(src,lin,uv+s*vec2f(-2.,2.),0.).rgb;let h=textureSampleLevel(src,lin,uv+s*vec2f(0.,2.),0.).rgb;
  let i=textureSampleLevel(src,lin,uv+s*vec2f(2.,2.),0.).rgb;let j=textureSampleLevel(src,lin,uv+s*vec2f(-1.,-1.),0.).rgb;
  let k=textureSampleLevel(src,lin,uv+s*vec2f(1.,-1.),0.).rgb;let l=textureSampleLevel(src,lin,uv+s*vec2f(-1.,1.),0.).rgb;
  let m=textureSampleLevel(src,lin,uv+s*vec2f(1.,1.),0.).rgb;
  let o=e*.125+(a+c+g+i)*.03125+(b+d+f+h)*.0625+(j+k+l+m)*.125;
  textureStore(dst,id.xy,vec4f(o,1.));
}
// Tent upsample of the coarser level added to this one.
@compute @workgroup_size(8,8) fn up(@builtin(global_invocation_id) id:vec3u){
  let n=textureDimensions(dst);
  if(any(id.xy>=n)){return;}
  let uv=(vec2f(id.xy)+.5)/vec2f(n);
  let t=1./vec2f(textureDimensions(coarse));
  var sum=textureSampleLevel(coarse,lin,uv,0.).rgb*4.;
  sum+=(textureSampleLevel(coarse,lin,uv+t*vec2f(-1.,0.),0.).rgb+textureSampleLevel(coarse,lin,uv+t*vec2f(1.,0.),0.).rgb
    +textureSampleLevel(coarse,lin,uv+t*vec2f(0.,-1.),0.).rgb+textureSampleLevel(coarse,lin,uv+t*vec2f(0.,1.),0.).rgb)*2.;
  sum+=textureSampleLevel(coarse,lin,uv+t*vec2f(-1.,-1.),0.).rgb+textureSampleLevel(coarse,lin,uv+t*vec2f(1.,-1.),0.).rgb
    +textureSampleLevel(coarse,lin,uv+t*vec2f(-1.,1.),0.).rgb+textureSampleLevel(coarse,lin,uv+t*vec2f(1.,1.),0.).rgb;
  textureStore(dst,id.xy,vec4f(textureLoad(src,id.xy,0).rgb+sum/16.,1.));
}

// Narkowicz's fit to ACES, with the game's 2.2 gamma (src/gpu/post.wgsl).
fn aces(x:vec3f)->vec3f{
  let c=clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),vec3f(0.),vec3f(1.));
  return pow(c,vec3f(1./2.2));
}
// AgX, the minimal fit of Benjamin Wrensch (2023) to Troy Sobotka's AgX.
fn agxCurve(x:vec3f)->vec3f{
  let x2=x*x;let x4=x2*x2;
  return 15.5*x4*x2-40.14*x4*x+31.96*x4-6.868*x2*x+.4298*x2+.1191*x-.00232;
}
fn srgb(c:vec3f)->vec3f{
  let x=clamp(c,vec3f(0.),vec3f(1.));
  return select(1.055*pow(x,vec3f(1./2.4))-.055,12.92*x,x<vec3f(.0031308));
}
fn agx(c:vec3f,punchy:bool)->vec3f{
  let inset=mat3x3f(.842479062253094,.0423282422610123,.0423756549057051,
    .0784335999999992,.878468636469772,.0784336,
    .0792237451477643,.0791661274605434,.879142973793104);
  let outset=mat3x3f(1.19687900512017,-.0528968517574562,-.0529716355144438,
    -.0980208811401368,1.15190312990417,-.0980434501171241,
    -.0990297440797205,-.0989611768448433,1.15107367264116);
  let lo=-12.47393;let hi=4.026069;
  var v=clamp(log2(max(inset*c,vec3f(1e-10))),vec3f(lo),vec3f(hi));
  v=agxCurve((v-lo)/(hi-lo));
  if(punchy){
    // ASC CDL "punchy" look from the same source: power 1.35, saturation 1.4.
    let luma=dot(v,vec3f(.2126,.7152,.0722));
    v=pow(max(v,vec3f(0.)),vec3f(1.35));
    let l2=dot(v,vec3f(.2126,.7152,.0722));
    v=l2+1.4*(v-l2);
  }
  return srgb(pow(max(outset*v,vec3f(0.)),vec3f(2.2)));
}
@group(0) @binding(5) var hdr:texture_2d<f32>;
@group(0) @binding(6) var bloomTex:texture_2d<f32>;
@vertex fn fullscreen(@builtin(vertex_index) i:u32)->@builtin(position) vec4f{
  let x=f32(i32(i)/2)*4.-1.;let y=f32(i32(i)%2)*4.-1.;
  return vec4f(x,y,0.,1.);
}
@fragment fn present(@builtin(position) pos:vec4f)->@location(0) vec4f{
  let n=vec2f(textureDimensions(hdr));
  var c=textureLoad(hdr,vec2i(pos.xy),0).rgb;
  let b=textureSampleLevel(bloomTex,lin,pos.xy/n,0.).rgb/p.look.w;
  c=mix(c,b,p.look.x);
  c*=p.gain.rgb;
  let luma=dot(c,vec3f(.2126,.7152,.0722));
  c=max(vec3f(0.),luma+p.look.y*(c-luma));
  let mode=i32(p.look.z);
  var o=vec3f(0.);
  if(mode==0){o=aces(c);}
  else if(mode==1){o=agx(c,false);}
  else if(mode==2){o=agx(c,true);}
  else{o=srgb(c);}
  return vec4f(o,1.);
}
