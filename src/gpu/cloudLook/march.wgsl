// ---------------------------------------------------------------- fast renderer
fn hash(p:vec3u)->f32{
  var x=p.x*1664525u+p.y*1013904223u+p.z*2654435761u;
  x^=x>>16u;x*=0x7feb352du;x^=x>>15u;x*=0x846ca68bu;x^=x>>16u;
  return f32(x)/4294967296.;
}
// Radiance added per metre at p (in-scatter and emission), seen along d.
// Optical depth towards a lamp from three taps of density, lit by
// exp(-shade) as Supercell lights its cloud from the Sun (clouds.js:657-661).
fn fireTaps(p:vec3f,dir:vec3f,dist:f32)->f32{
  let h=boxHit(p,dir,u.lo.xyz,u.lo.xyz+u.box.xyz);
  let len=clamp(h.y,0.,dist);
  var tau=0.;
  for(var i=0;i<3;i++){tau+=sigmaT(p+dir*len*tapShare[i]);}
  return tau*len/3.;
}
// Brighter where the smoke thins towards the light, darker where it
// thickens: Supercell's sat(.49+(sd-front)*.0055) (clouds.js:670), with
// density for their distance. Averages to about 1, so strength 0 is physics.
fn litSide(p:vec3f,dir:vec3f,here:f32,dist:f32)->f32{
  if(u.tricks.y<=0.){return 1.;}
  let there=sigmaT(p+dir*min(u.tricks.z,.5*dist));
  let facing=clamp(.5+(here-there)/max(u.skyZ.w,1e-6)*u.tricks.w,0.,1.);
  return mix(1.,2.*facing,u.tricks.y);
}
fn sources(p:vec3f,d:vec3f,m:vec4f)->vec3f{
  let t=taus(p);
  let ss=u.media.x*m.x;let so=u.media.y*m.y;   // scattering coefficients
  let sc=ss+so;
  var s=vec3f(0.);
  // Sun: octaves, Beer-powder on the steam share only.
  let cs=dot(d,u.sun.xyz);
  let oct=scatterLight(cs,t.sun);
  let powder=mix(1.,1.-exp(-2.*t.sun),u.ms.w);
  let here=m.x+m.y;
  s+=u.terms.x*sunIrradiance()*oct*(ss*powder+so)*litSide(p,u.sun.xyz,here,1e9);
  // Sky from above and the lit ground from below: half a sphere each.
  s+=u.terms.y*sc*.5*(u.skyMean.rgb*scatterFlat(t.up)+u.ground.rgb*scatterFlat(t.down));
  // Fires. Their falloff I/(d²+r²) is Supercell's lamp 1/(1+(k d)²) (clouds.js:773)
  // with k = 1/r and the intensity over r².
  for(var k=0u;k<lightCount();k++){
    let l=lightPos(k);let to=l.xyz-p;let d2=dot(to,to);let dist=sqrt(d2);let dir=to/dist;
    var tau=t.fire[k];
    if(u.tricks.x>.5){tau=fireTaps(p,dir,dist);}
    s+=u.terms.z*sc*lightI(k)/(d2+l.w*l.w)*scatterLight(dot(d,dir),tau)*litSide(p,dir,here,dist);
  }
  // Emission of the hot gas: absorption times the Planck radiance.
  let absorb=(1.-u.media.x)*m.x+(1.-u.media.y)*m.y;
  s+=u.terms.w*u.heat.z*absorb*blackbody(m.z*1000.);
  return s;
}
@compute @workgroup_size(8,8) fn fastPass(@builtin(global_invocation_id) gid:vec3u){
  let rw=vec2u(u.cur.zw);
  let id=vec3u(gid.x,gid.y+u32(u.band.x),0u);
  if(any(id.xy>=rw)||!inBand(id.y)){return;}
  if(u.fwd.w>=0.&&f32(id.x)>=u.fwd.w*u.cur.z+1.){return;}
  let scale=u.size.x/u.cur.z;
  // Depth of the scene under this pixel, from the scene image of the same set.
  let gw=vec2u(u.cur.xy);
  let gp=min(vec2u((vec2f(id.xy)+.5)*vec2f(gw)/u.cur.zw),gw-1u);
  let limit=geoIn[gp.y*gw.x+gp.x].w;
  let d=cameraRay((vec2f(id.xy)+.5)*scale,u.size.xy);
  let o=u.eye.xyz;
  let h=boxHit(o,d,u.lo.xyz,u.lo.xyz+u.box.xyz);
  var light=vec3f(0.);var trans=1.;
  let t1=min(h.y,limit);
  if(h.x<t1){
    // Interleaved gradient noise, moved on by the golden ratio each frame.
    let ign=fract(52.9829189*fract(dot(vec2f(id.xy),vec2f(.06711056,.00583715))));
    let jit=fract(ign+.618034*u.up.w)*u.march.w;
    var t=h.x;
    let steps=i32(u.march.z);
    // A fixed budget of steps always reaches the far side: no step is
    // shorter than the span over the budget.
    let least=(t1-h.x)/f32(steps);
    var ds=max(max(u.march.x,t*u.march.y),least);
    t+=ds*jit;
    for(var i=0;i<steps;i++){
      if(t>=t1){break;}
      let p=o+d*t;
      // Empty-space skip: the coarse grid gives a distance below which there
      // is no smoke; step by it, as Supercell sphere traces its cloud
      // (clouds.js:640), and land on a fresh jitter of the next step.
      if(u.tricks2.z>.5){
        let gap=coarseGap(p);
        if(gap>ds){t+=gap;continue;}
      }
      let m=medium(p);
      let st=m.x+m.y;
      ds=max(max(u.march.x,t*u.march.y),least);
      if(st>1e-6){
        let seg=min(ds,t1-t+ds*jit);
        let tr=exp(-st*seg);
        light+=trans*sources(p,d,m)*(1.-tr)/st;
        trans*=tr;
        if(trans<.001){trans=0.;break;}
      }else{
        // Clear air: a longer step.
        ds*=2.;
      }
      t+=ds;
    }
  }
  let i=id.y*rw.x+id.x;
  let n=u.march2.w;
  let now=vec4f(light,trans);
  fast[i]=select(now,(fast[i]*n+now)/(n+1.),n>0.);
}

// ---------------------------------------------------------------- coarse grid for skipping
const coarseCell=8;      // fine cells per coarse cell along each axis
// Largest extinction in each block of 8³ cells and a border of two (the
// cubic filter reaches two cells out).
const coarseBorder=2;
@compute @workgroup_size(4,4,2) fn coarseMax(@builtin(global_invocation_id) id:vec3u){
  let n=textureDimensions(coarseOut0);
  if(any(id>=n)){return;}
  // Read from the baked density, which may be finer than the grid.
  let f=vec3i(textureDimensions(baked));
  let cell=f/vec3i(n);
  let lo=vec3i(id)*cell-coarseBorder;
  var top=0.;
  let span=cell+2*coarseBorder;
  for(var z=0;z<span.z;z++){for(var y=0;y<span.y;y++){for(var x=0;x<span.x;x++){
    let c=clamp(lo+vec3i(x,y,z),vec3i(0),f-1);
    let v=textureLoad(baked,c,0);
    top=max(top,v.x*u.media.z+v.y*u.media.w);
  }}}
  textureStore(coarseOut0,id,vec4f(top,0.,0.,0.));
}
// Distance in metres from anywhere in this block to the nearest block that
// holds smoke: the gaps between the blocks along each axis.
@compute @workgroup_size(4,4,2) fn coarseDist(@builtin(global_invocation_id) id:vec3u){
  let n=textureDimensions(coarseOut1);
  if(any(id>=n)){return;}
  let cell=(u.box.xyz/vec3f(n.xzy)).xzy;   // metres per block, stored order
  var best=1e9;
  for(var z=0u;z<n.z;z++){for(var y=0u;y<n.y;y++){for(var x=0u;x<n.x;x++){
    if(textureLoad(coarseIn0,vec3u(x,y,z),0).x<=emptyBelow){continue;}
    let gap=max(abs(vec3f(vec3i(vec3u(x,y,z))-vec3i(id)))-1.,vec3f(0.))*cell;
    best=min(best,length(gap));
  }}}
  textureStore(coarseOut1,id,vec4f(best,0.,0.,0.));
}
fn coarseGap(p:vec3f)->f32{
  let q=toBox(p);
  if(!inBox(q)){return 0.;}
  let n=vec3f(textureDimensions(coarseIn1));
  // The fine layer's warp has no tight bound: do not skip while it is on.
  if(u.detail2.y>0.){return 0.;}
  return textureLoad(coarseIn1,vec3u(min(q*n,n-1.)),0).x;
}

