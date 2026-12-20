// ---------------------------------------------------------------- scene stand-ins
const padGround=-31.95;   // src/world/launchCloud.ts
const towerX=24.38;       // src/world/launcher.ts
const towerHalf=6.1;      // 40 ft square
const towerTop=115.8;     // 19 bays of 20 ft
const bay=6.096;
const deflector=-20.;     // where the column is cut while over the trench (estimate)
// Ground under the cloud: the mound with its trench, the crawlerway ramp and
// the launcher base, as in launchCloudBake.wgsl and src/world/padFloor.ts,
// with the 45 ft opening in the launcher deck.
fn earth(x:f32,z:f32)->f32{
  let wide=abs(z);
  let hole=abs(x)<6.86&&wide<6.86;
  if(!hole&&wide<21.4&&x>-15.&&x<37.1){return .2;}
  if(wide<8.84&&x>-68.6&&x<92.){return -27.11;}
  let mound=-14.31-17.64*max(max((abs(x)-59.5)/32.5,(wide-51.)/27.),0.);
  var ramp=padGround;
  if(x<-20.&&x>-420.){ramp=-14.427-17.783*clamp(max((-60.-x)/360.,(wide-26.)/45.),0.,1.);}
  return max(padGround,max(mound,ramp));
}
fn sdBox(p:vec3f,b:vec3f)->f32{
  let q=abs(p)-b;
  return length(max(q,vec3f(0.)))+min(max(q.x,max(q.y,q.z)),0.);
}
fn sdTower(p:vec3f)->f32{
  let q=p-vec3f(towerX,0.,0.);
  let outer=sdBox(q-vec3f(0.,.5*towerTop+2.,0.),vec3f(towerHalf+.5,.5*towerTop+2.5,towerHalf+.5));
  // Hammerhead crane on top, turned 51° (src/world/launcher.ts).
  let cr=q-vec3f(0.,towerTop+1.5,0.);
  let ca=cos(.89);let sa=sin(.89);
  let crane=sdBox(vec3f(ca*cr.x-sa*cr.z,cr.y,sa*cr.x+ca*cr.z)-vec3f(6.,0.,0.),vec3f(15.,1.2,1.));
  if(outer>1.){return min(outer,crane);}
  let e=towerHalf-.5;
  let a=abs(q.xz);
  let corner=length(a-vec2f(e))-.45;
  let yy=q.y-bay*round(q.y/bay);
  let beamX=length(vec2f(yy,a.y-e))-.3;
  let beamZ=length(vec2f(yy,a.x-e))-.3;
  // One diagonal brace in each bay of each face.
  let v=q.y-bay*floor(q.y/bay)-.5*bay;
  let l=1./sqrt(e*e+.25*bay*bay);
  let braceX=length(vec2f((q.z*.5*bay-v*e)*l,a.x-e))-.22;
  let braceZ=length(vec2f((q.x*.5*bay-v*e)*l,a.y-e))-.22;
  var d=min(min(corner,min(beamX,beamZ)),min(braceX,braceZ));
  d=max(d,sdBox(q-vec3f(0.,.5*towerTop,0.),vec3f(towerHalf,.5*towerTop,towerHalf)));
  return min(d,crane);
}
// Saturn V radius by height above the engine exits (approximate profile).
fn stackRadius(y:f32)->f32{
  if(y<3.){return 4.4;}
  if(y<67.){return 5.05;}
  if(y<72.){return mix(5.05,3.3,(y-67.)/5.);}
  if(y<91.){return 3.3;}
  if(y<99.5){return mix(3.3,1.96,(y-91.)/8.5);}
  if(y<103.){return 1.96;}
  if(y<106.5){return mix(1.96,.35,(y-103.)/3.5);}
  return .35;
}
const stackHeight=110.6;
fn sdVehicle(p:vec3f)->f32{
  let q=p-vec3f(0.,u.flame2.z,0.);
  let side=length(q.xz)-stackRadius(clamp(q.y,0.,stackHeight));
  return max(side*.9,max(-q.y,q.y-stackHeight));
}
// Distance and material: 1 ground, 2 concrete, 3 launcher, 4 tower, 5 vehicle.
fn scene(p:vec3f)->vec2f{
  var d=vec2f((p.y-earth(p.x,p.z))*.5,1.);
  if(p.y>-14.4&&abs(p.x)<92.&&abs(p.z)<78.){d.y=2.;}
  if(abs(p.z)<21.4&&p.x>-15.&&p.x<37.1&&p.y>-1.){d.y=3.;}
  let t=sdTower(p);
  if(t<d.x){d=vec2f(t,4.);}
  let v=sdVehicle(p);
  if(v<d.x){d=vec2f(v,5.);}
  return d;
}
const sceneLo=vec3f(-430.,-32.,-90.);
const sceneHiXZ=vec2f(150.,90.);
// First surface along a ray: distance and material, or 1e9 and 0 for sky.
// The ground plane is exact; the pad complex is sphere traced in its box.
fn trace(o:vec3f,d:vec3f,limit:f32)->vec2f{
  // Hit when nearer than about half a full-size pixel at that distance.
  let slope=u.eye.w/u.size.y;
  var best=vec2f(1e9,0.);
  if(d.y<0.){let t=(padGround-o.y)/d.y;if(t>0.){best=vec2f(t,1.);}}
  let hi=vec3f(sceneHiXZ.x,max(140.,u.flame2.z+stackHeight+2.),sceneHiXZ.y);
  let h=boxHit(o,d,sceneLo,hi);
  if(h.x<h.y){
    var t=h.x;
    let end=min(min(h.y,best.x),limit);
    for(var i=0;i<220;i++){
      if(t>end){break;}
      let s=scene(o+d*t);
      if(s.x<slope*t+.01){best=vec2f(t,s.y);break;}
      t+=max(s.x,.01);
    }
  }
  if(best.x>limit){return vec2f(1e9,0.);}
  return best;
}
fn normalAt(p:vec3f)->vec3f{
  let e=vec2f(.03,0.);
  return normalize(vec3f(scene(p+e.xyy).x-scene(p-e.xyy).x,scene(p+e.yxy).x-scene(p-e.yxy).x,scene(p+e.yyx).x-scene(p-e.yyx).x));
}
fn albedoOf(m:f32,p:vec3f)->vec3f{
  let g=u.skyZ.z;
  if(m<1.5){return g*vec3f(.95,1.,.72);}
  if(m<2.5){return min(vec3f(.9),1.6*g*vec3f(1.,.98,.94));}
  if(m<3.5){return vec3f(.33,.33,.34);}
  if(m<4.5){return vec3f(.5,.1,.05);}
  // Black roll pattern on the S-IC's lower half and above, white elsewhere.
  return vec3f(.78);
}
