// WebGPU adaptation of Evan Wallace / Yong Su's object displacement and
// four-neighbour wave solver. Licence in assets/licenses/threejs-water.txt.
// The independent variable is physical time, not animation frame number.
// xy = grid origin relative to the CM, zw = shift from previous lattice.
// X, A, B give the three axes of the capsule in Pacific coordinates.
struct Slice{
  grid:vec4f,plane:vec4f,X:vec4f,A:vec4f,B:vec4f,
  step:vec4f,centre:vec4f,current:vec4f,velocity:vec4f,spin:vec4f,wind:vec4f
}
@group(0) @binding(0) var<uniform> hull:Slice;
@group(0) @binding(1) var<storage,read> stations:array<vec2f>;
@group(0) @binding(2) var<storage,read> last:array<vec4f>;
@group(0) @binding(3) var<storage,read_write> result:array<vec4f>;
@group(0) @binding(4) var ready:texture_storage_2d<rgba16float,write>;
const N=i32(GRID_SIZE);
const cell=f32(GRID_SPACING);
const end=vec2i(N-1);
fn sample(p:vec2i)->vec4f{
  let v=clamp(p,vec2i(0),end);
  return last[v.x+N*v.y];
}

// Ray along world up through the tangent plane. For every conical
// frustum, solve |p.xz + t*d.xz|² = (m*(p.y+t*d.y)+b)². Signed
// intersections accumulate the immersed length, including the flat
// shoulders, annular deck and top of the tunnel. t is in metres.
fn chord(o:vec3f,d:vec3f)->f32{
  let dd=dot(d.xz,d.xz);
  let od=dot(o.xz,d.xz);
  let oo=dot(o.xz,o.xz);
  var length=0.;
  for(var i=1u;i<arrayLength(&stations);i++){
    let low=stations[i-1u];
    let high=stations[i];
    let s=high-low;
    if(abs(s.y)<1.e-7){
      if(abs(d.y)>.000001){
        let t=(low.y-o.y)/d.y;
        let r2=oo+t*(2.*od+t*dd);
        if(r2>=min(low.x*low.x,high.x*high.x)&&r2<max(low.x*low.x,high.x*high.x)){
          length-=sign(s.x*d.y)*min(t,0.);
        }
      }
    }else{
      let m=s.x/s.y;
      let r=low.x+(o.y-low.y)*m;
      let v=m*d.y;
      let a=dd-v*v;
      let b=od-r*v;
      let c=oo-r*r;
      let rad=b*b-a*c;
      if(rad>0.){
        // A paired solution avoids cancellation for nearly parallel rays.
        let q=-b-select(-1.,1.,b>=0.)*sqrt(rad);
        let roots=vec2f(q/select(1.e-12,a,abs(a)>1.e-12),c/q);
        let ys=o.y+d.y*roots;
        let ok=(ys>=vec2f(low.y))&(ys<vec2f(high.y));
        let span=select(vec2f(0.),min(roots,vec2f(0.))*sign(a*roots+b),ok);
        length+=span.x+span.y;
      }
    }
  }
  return clamp(length,0.,4.);
}
fn column(xz:vec2f)->f32{
  if(dot(xz,xz)>9.){return 0.;}
  let y=hull.plane.x+dot(hull.plane.yz,xz);
  let p=vec3f(xz.x,y,xz.y);
  let o=vec3f(dot(p,hull.X.xyz),dot(p,hull.A.xyz)+hull.A.w,dot(p,hull.B.xyz)+hull.B.w);
  return chord(o,vec3f(hull.X.y,hull.A.y,hull.B.y));
}

// Every ejected parcel has an actual volume, in cubic metres. On return
// it deposits that volume in the column underneath its new position.
// Integer 10 microlitre increments make concurrent arrivals commutative.
const frothLoss=.42; // per second, thick white foam (estimate)
const filmLoss=.075; // per second, thin foam
const rainFoam=9.; // depth of bubbles a falling drop makes, over its own depth (estimate)
struct Parcel { at:vec4f, v:vec4f, birth:vec4f }
struct Drops { header:vec4u, parcels:array<Parcel> }
struct Out { vertices:u32, count:atomic<u32>, first:u32, start:u32, parcels:array<Parcel> }
@group(0) @binding(5) var<storage,read> airborne:Drops;
@group(0) @binding(6) var<storage,read_write> output:Out;
@group(0) @binding(7) var<storage,read_write> rain:array<atomic<u32>>;
const g=9.80665;
const density=1025.;
const sigma=.073;
const rhoAir=1.173;
const quantum=1.e-8;
const fingers=17.; // round the hull, counted roughly in S72-36293
const up=vec3f(0.,1.,0.);
fn retain(drop:Parcel)->bool{
  let n=atomicAdd(&output.count,1u);
  if(n>=arrayLength(&output.parcels)){
    atomicSub(&output.count,1u);
    return false;
  }
  output.parcels[n]=drop;
  return true;
}
@compute @workgroup_size(1)
fn clearSpray(){
  output.vertices=u32(hull.centre.w);
  atomicStore(&output.count,0u);
  output.first=0u;output.start=0u;
}
fn offset(p:vec3f)->vec3f{
  return vec3f(dot(p,hull.X.xyz),dot(p,hull.A.xyz)+hull.A.w,dot(p,hull.B.xyz)+hull.B.w);
}
// Closest point in a meridian of the solid of revolution, evaluated
// only on cells swept by the advancing hull. w is signed clearance.
fn contact(r:vec3f)->vec4f{
  let p=offset(r);
  let l=max(.00001,length(p.xz));
  let uv=vec2f(l,p.y);
  var near=vec2f(1.e4);
  var n=vec2f(1.,0.);
  for(var i=1u;i<arrayLength(&stations);i++){
    let origin=stations[i-1u];
    let dir=stations[i]-origin;
    let rel=uv-origin;
    let delta=rel-dir*clamp(dot(rel,dir)/dot(dir,dir),0.,1.);
    if(dot(delta,delta)<dot(near,near)){
      near=delta;
      n=normalize(vec2f(dir.y,-dir.x));
    }
  }
  let dist=length(near);
  let side=select(-1.,1.,dot(near,n)>=0.);
  if(dist>.00001){n=near*side/dist;}
  let normal=(hull.X.xyz*p.x+hull.B.xyz*p.z)*(n.x/l)+hull.A.xyz*n.y;
  return vec4f(normal,side*dist);
}
fn hash(p:vec2u)->f32{
  var v=p.x*0x87e2553du+p.y*0x13579bdfu;
  v=(v^(v>>16u))*0x45d9f3bu;
  v=(v^(v>>16u))*0x45d9f3bu;
  return f32(v^(v>>16u))*2.32830644e-10;
}

// The moving normal supplies the normal velocity. The local pressure
// head supplies the escaping, upward sheet along the wall. Its kinetic
// energy per kg cannot exceed p/rho = un². Cells far from the actual
// intersection and cells without enough energy to clear one grid spacing
// remain in the surface. The resulting breakup is a sub-grid model.
fn liftOff(xz:vec2f,eta:f32,dv:f32,idx:u32)->f32{
  let dt=hull.step.x;
  let seed=hash(vec2u(idx,u32(round(hull.plane.w*1000.))));
  let salt=hash(vec2u(idx+321u,u32(seed*55736.)));
  let local=xz+cell*vec2f(seed-.5,salt-.5);
  let y=hull.plane.x+dot(hull.plane.yz,local)+eta;
  let r=vec3f(local.x,y,local.y);
  let hit=contact(r);
  let n=hit.xyz;
  let vn=dot(n,hull.velocity.xyz+cross(hull.spin.xyz,r));
  let reach=.707107*cell+vn*dt;
  if(vn<=0.||abs(hit.w)>=reach){return 0.;}
  let lateral=sqrt(max(.0,1.-n.y*n.y));
  let tangent=(up-n.y*n)/max(.00001,lateral);
  let escape=max(0.,vn*vn-2.*g*cell-4.*sigma/(density*cell));
  if(escape==0.){return 0.;}
  // Integrate the jet across its thickness. The no-slip edge has no
  // tangential motion relative to the face. The free edge can convert
  // the pressure head to speed. Stratification by kinetic energy avoids
  // giving all the detached water the speed of the leading edge.
  let q=min(dv,vn*dt)*(1.-abs(hit.w)/reach);
  // The rim of the sheet is unstable and gathers into fingers. Most of the water
  // between them stays slow. Only a share of the energy is taken, never added.
  let turn=atan2(local.x,local.y);
  let finger=.5+.27*sin(turn*fingers+2.1*sin(turn*3.))+.23*sin(turn*fingers*1.73+1.3);
  let jet=mix(.3,1.,finger);
  let bins=8u;
  let part=q/f32(bins);
  let volume=part*cell*cell;
  if(volume<quantum){return 0.;}
  let origin=hull.centre.xyz+r-n*hit.w;
  var taken=0.;
  for(var j=0u;j<bins;j++){
    let rand=hash(vec2u(idx*17u+j,u32(seed*55736.)));
    let beta=(f32(j)+rand)/f32(bins);
    let e=n*vn+tangent*sqrt(escape*beta*jet);
    let rise=e.y*e.y/(2.*g);
    if(e.y<=0.||rise<cell){continue;}
    // Aerodynamic breakup at Weber number 12 bounds the drop diameter.
    // Each parcel represents one size class, carrying the corresponding
    // part of the displaced mass. Quantities are independent of the view.
    let speed=hull.current.xyz+e;
    let air=speed-hull.wind.xyz;
    let specimen=hash(vec2u(u32(rand*91482.),idx));
    let diameter=min(pow(volume*6./3.141593,1./3.),12.*sigma/(rhoAir*max(1.,dot(air,air))))*mix(.054,1.,specimen*specimen);
    let parcel=Parcel(vec4f(origin,volume),vec4f(speed,diameter),vec4f(hull.plane.w,rand,specimen,length(e)));
    if(retain(parcel)){taken+=part;}
  }
  return taken;
}

@compute @workgroup_size(64)
fn fly(@builtin(global_invocation_id) id:vec3u){
  let dt=hull.step.x;
  if(dt<=0.||id.x>=airborne.header.y){return;}
  let drop=airborne.parcels[id.x];
  let rel=drop.v.xyz-hull.wind.xyz;
  // Integrate quadratic drag exactly over dt at frozen wind, then
  // gravity. Trapezoidal integration keeps the ballistic limit exact.
  let k=3.*.47*rhoAir/(4.*density*max(.00001,drop.v.w));
  let v=hull.wind.xyz+rel/(1.+k*length(rel)*dt)-up*(g*dt);
  let q=drop.at.xyz+.5*dt*(drop.v.xyz+v);
  let r=q-hull.centre.xyz;
  let ij=vec2i(round((r.xz-hull.grid.xy)/cell))+N/2;
  let inside=all(ij>=vec2i(0))&&all(ij<=end);
  let sea=hull.plane.x+dot(hull.plane.yz,r.xz)+sample(ij+vec2i(hull.grid.zw)).x;
  let fall=v.y<hull.current.y;
  let age=hull.plane.w-drop.birth.x;
  // Do not leave particles moving through a rolling hull.
  var hit=false;
  if(dot(r,r)<8.&&age>2.*dt){hit=contact(r).w<0.;}
  if(!hit&&(!fall||r.y>sea)){
    if(retain(Parcel(vec4f(q,drop.at.w),vec4f(v,drop.v.w),drop.birth))){return;}
  }
  if(inside){atomicAdd(&rain[ij.y*N+ij.x],u32(round(drop.at.w/quantum)));}
}

// State per column = (surface rise, vertical rate, immersed length, air).
// Height is positive up. The water in a column is eta minus the submerged
// solid. Its finite-volume source is therefore NEW minus OLD volume, with
// no impulse added on top. The discrete Laplacian redistributes water
// between neighbours, even after the hull has moved away. Stationary
// geometry injects exactly zero. An outgoing sponge covers the outer rim.
// Control-volume hydrostatic head. Linearising the flux around
// undisturbed water gives c² grad(eta). Retain the quadratic pressure
// of the breaking crest. Limit only the characteristic speed to respect
// the 2-D Courant bound on this fixed simulation grid.
fn head(eta:f32)->f32{
  let D=hull.step.y/g;
  let depth=D+eta;
  let viscosity=hull.step.w;
  let cfl=.96*sqrt((2.-8.*viscosity)*(2.-5.*viscosity)/8.);
  let limit=cfl*cell/max(.0001,hull.step.x);
  let ceiling=limit*limit/g;
  let h=clamp(depth,0.,ceiling);
  return g*(.5*h*h+h*max(0.,depth-ceiling));
}
// Near a vertical side wall a point-sampled chord can change by metres
// in a single cell. Deposit the *swept* water with a normalised, compact
// B-spline footprint. The weights sum to one, including at group edges.
// Preserve the actual column lengths in z for the next collision.
var<workgroup> swept:array<f32,400>;
const binomial=array<f32,5>(.0625,.25,.375,.25,.0625);
@compute @workgroup_size(16,16)
fn propagate(@builtin(global_invocation_id) id:vec3u,@builtin(local_invocation_id) lane:vec3u){
  let p=vec2i(id.xy);
  let idx=p.x+N*p.y;
  let pos=(vec2f(p)-f32(N/2))*cell;
  let origin=p-vec2i(lane.xy)-2;
  let shift=vec2i(hull.grid.zw);
  var volume=0.;
  for(var i=lane.x+lane.y*16u;i<400u;i+=256u){
    let u=origin+vec2i(i32(i%20u),i32(i/20u));
    let prev=sample(u+shift).z;
    let now=column((vec2f(u)-f32(N/2))*cell+hull.grid.xy);
    swept[i]=now-prev;
  }
  workgroupBarrier();
  let base=lane.x+lane.y*20u;
  volume=sample(p+shift).z+swept[base+42u];
  if(hull.step.x<=0.){
    result[idx]=vec4f(0.,0.,volume,0.);
    return;
  }
  let at=p+vec2i(hull.grid.zw);
  let a=sample(at);
  let x=vec2i(1,0);let z=vec2i(0,1);
  let east=sample(at+x);let west=sample(at-x);
  let north=sample(at+z);let south=sample(at-z);
  let pressure=head(east.x)+head(west.x)+head(north.x)+head(south.x)-4.*head(a.x);
  let dx=east+west;
  let dz=north+south;
  let lap=dx+dz-a*4.;
  let dt=hull.step.x;
  var change=0.;
  let centre=(pos+hull.grid.xy);
  if(dot(centre,centre)<14.){
    for(var j=0u;j<5u;j++){
      for(var i=0u;i<5u;i++){change+=binomial[i]*binomial[j]*swept[base+j*20u+i];}
    }
  }
  let returned=f32(atomicExchange(&rain[idx],0u))*quantum/(cell*cell);
  var ejected=0.;
  if(change>0.&&dot(centre,centre)<9.){
    ejected=liftOff(centre,a.x,change,u32(idx));
  }
  let boundary=smoothstep(.70,.99,max(abs(pos.x),abs(pos.y))/(cell*f32(N/2)));
  let damp=exp(-dt*(hull.step.z+boundary*18.));
  let rate=(a.y+.625*hull.step.w*lap.y+dt*pressure/(cell*cell))*damp;
  let eta=(a.x+dt*rate+change+returned-ejected+hull.step.w*lap.x)*exp(-dt*boundary*18.);
  // Cells swept by fast water and breaking crests entrain air. A calm
  // submerged face adds none. Diffusion acts on air already in the water.
  let steep=length(vec2f(sample(at+x).x-sample(at-x).x,sample(at+z).x-sample(at-z).x))/(2.*cell);
  let broken=max(0.,steep-.64)*abs(rate);
  let froude=abs(change)/max(.0001,dt*sqrt(9.80665*cell));
  let turbulent=max(0.,froude-1.)*abs(change);
  // Large bubbles burst within seconds. The thin film that is left lasts longer.
  let fade=mix(filmLoss,frothLoss,smoothstep(.12,.75,a.w));
  let air=(a.w+hull.step.w*lap.w)*exp(-dt*(fade+boundary*18.));
  let bubbles=1.-(1.-air)*exp(-min(8.,(turbulent+broken*dt+rainFoam*returned)/cell));
  result[idx]=vec4f(eta,rate,volume,bubbles);
}

@compute @workgroup_size(8,8)
fn resolve(@builtin(global_invocation_id) id:vec3u){
  let p=vec2i(id.xy);
  let x=vec2i(1,0);let z=vec2i(0,1);
  let a=sample(p);
  let normal=vec2f(sample(p-x).x-sample(p+x).x,sample(p-z).x-sample(p+z).x)/(2.*cell);
  textureStore(ready,p,vec4f(a.x,normal,a.w));
}

// Sea water left on the heat shield travels with the hull. Work in
// material coordinates and test the same moving surface as the spray.
// A thin laminar sheet drains along the local downhill slope. The
// implied flux per metre of edge is g sin(beta) h^3 / (3 nu).
@group(0) @binding(8) var<storage,read_write> film:array<vec2f>;
@group(0) @binding(9) var sheen:texture_storage_2d<rgba16float,write>;
@compute @workgroup_size(8,8)
fn coat(@builtin(global_invocation_id) id:vec3u){
  let uv=(vec2f(id.xy)+.5)/vec2f(192.,96.);
  let y=mix(-.321,2.891,uv.y);
  let t=6.2831853*uv.x;
  let radial=hull.X.xyz*sin(t)+hull.B.xyz*cos(t);
  var normal=radial;
  var radius=0.;
  for(var i=1u;i<arrayLength(&stations);i++){
    let a=stations[i-1u];
    let b=stations[i];
    if(y>=a.y&&y<b.y){
      radius=mix(a.x,b.x,(y-a.y)/(b.y-a.y));
      normal=normalize(radial*(b.y-a.y)-hull.A.xyz*(b.x-a.x));
      break;
    }
  }
  let p=hull.A.xyz*(y-hull.A.w)+radial*radius-hull.B.xyz*hull.B.w;
  let at=vec2i(round((p.xz-hull.grid.xy)/cell))+N/2;
  let water=result[at.y*N+at.x];
  let depth=hull.plane.x+dot(hull.plane.yz,p.xz)+water.x-p.y;
  let index=id.x+192u*id.y;
  let dt=hull.step.x;
  let lastFilm=select(vec2f(0.),film[index],dt>0.);
  let slope=sqrt(max(0.,1.-normal.y*normal.y));
  // Film stored in mm, kinematic viscosity of seawater ~1e-6 m²/s.
  let wet=max(0.,lastFilm.x*inverseSqrt(1.+2.*g*dt*slope*lastFilm.x*lastFilm.x/(3.*.7)));
  let h=select(wet,.42,depth>=0.);
  let air=select(lastFilm.y*exp(-dt*3.2),water.w,depth>=0.);
  film[index]=vec2f(h,air);
  textureStore(sheen,id.xy,vec4f(h,air,depth,water.w));
}
