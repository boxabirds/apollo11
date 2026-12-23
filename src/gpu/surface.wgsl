struct Point {
  @location(0) pos:vec3f,
  @location(1) nor:vec4f,
  @location(2) base:vec4f,
  @location(3) uv:vec2f,
  @builtin(instance_index) id:u32,
  @builtin(vertex_index) vid:u32
}
struct Varyings {
  @builtin(position) clip:vec4f,
  @location(0) pos:vec3f,
  @location(1) local:vec3f,
  @location(2) nor:vec3f,
  @location(3) base:vec4f,
  @location(4) uv:vec2f,
  @location(5) @interpolate(flat) prop:vec3f,
  @location(6) light:vec3f,
  @location(7) @interpolate(flat) instance:u32,
  @location(8) indoor:vec4f,  // light from the room's lamps, and how far this is indoors
  @location(9) toward:vec3f,  // where most of it comes from, as long as its share
}
// Each XYZ geometry-video frame occupies a rectangular slice in the same
// lossless 32-bit buffer. Both sides of a seam resolve to the same texel.
fn textile(grid:vec4i,i:i32,j:i32)->vec3f{
  let col=select(clamp(i,0,grid.y-1),(i+grid.y)%grid.y,grid.w!=0);
  let row=clamp(j,0,grid.z-1);
  let k=u32((grid.x+row*grid.y+col)*3);
  return vec3f(fabric[k],fabric[k+1],fabric[k+2]);
}
// A stitched suit has a single canonical index at every seam. The
// static pattern stores a pair of material-space tangents there, so
// this pass also needs only five position reads at a shoulder or hip.
fn stitch(base:u32,idx:u32)->vec3f{
  let k=3u*(base+idx);
  return vec3f(fabric[k],fabric[k+1u],fabric[k+2u]);
}
fn coverNormal(base:u32,taps:vec3f,reference:vec2f,uv:vec2f)->vec3f{
  let packed=vec3u(taps);
  let i=(packed.x&4095u)|((packed.z&1u)<<12u);
  let j=(packed.x>>12u)|((packed.z&2u)<<11u);
  let k=(packed.y&4095u)|((packed.z&4u)<<10u);
  let l=(packed.y>>12u)|((packed.z&8u)<<9u);
  let du=stitch(base,i)-stitch(base,j);
  let dv=stitch(base,k)-stitch(base,l);
  let rest=max(.196*reference,vec2f(.005));
  let compressed=sat(1.-.5*(length(du)/rest.x+length(dv)/rest.y));
  // A fold steepens when its neighbours approach and opens on the
  // stretched side of each bellows. Phase is fixed in sewn coordinates.
  let n=cross(du,dv)+vec3f(0.,1.e-11,0.);
  let a=uv.x*TAU;
  let phase=uv.y*79.+2.65*sin(a*2.+uv.y*11.)+sin(a*5.+uv.y*17.);
  let rise=dv*inverseSqrt(max(dot(dv,dv),1.e-11));
  return n+rise*(length(n)*(.041+.32*compressed)*cos(phase));
}
fn bendPart(pos:vec3f,properties:vec4f,normal:bool)->vec3f{
  let pivot=select(.286735,.404427,properties.y==102.);
  let t=smoothstep(pivot-.079,pivot+.079,-pos.y);
  let axis=vec2f(select(pivot,0.,normal),0.);
  let p=pos.yz+axis;
  let compression=select(1.,.636+.364*smoothstep(.08,.172,pos.y+.539206),properties.y==101.5);
  let u=vec2f(p.x,p.y*compression);
  return vec3f(pos.x*compression,mix(u,rotate(u,properties.z),t)-axis);
}
// An overshoe articulates between a rigid tread and the shin. The sole
// frame comes from the contact solver. The rotation vector has no twist.
// Project the same surface in the camera, the Sun and the Learn picker.
fn bootRotation(v:vec3f,axis:vec3f,s:f32,c:f32)->vec3f{
  return c*v+s*cross(axis,v)+(1.-c)*axis*dot(axis,v);
}
fn bootSkin(rest:vec3f,dir:vec3f,side:f32,swing:vec3f)->mat2x3f{
  let mirror=vec3f(side,1.,1.);
  let p=rest*mirror;
  let n=dir*mirror;
  let angle=length(swing);
  if(angle<1.e-6||p.y<=.044||p.z>=.206){return mat2x3f(p,n);}
  let axis=swing/angle;
  let pivot=vec3f(0.,.128,0.);
  let r=p-pivot;
  let rise=sat((p.y-.044)/.187);
  let toe=sat((.206-p.z)/.116);
  let a=rise*rise*(3.-2.*rise);
  let b=toe*toe*(3.-2.*toe);
  let t=angle*a*b;
  let s=sin(t);
  let c=cos(t);
  // Inverse-transpose of the bend, including compression of the tongue
  // and extension over the heel. Constant weights reduce to a rotation.
  let slope=vec3f(0.,b*6.*rise*(1.-rise)/.187,-a*6.*toe*(1.-toe)/.116);
  let arc=cross(swing,r);
  let normal=(1.+dot(arc,slope))*n-dot(arc,n)*slope;
  return mat2x3f(pivot+bootRotation(r,axis,s,c),bootRotation(normal,axis,s,c));
}
// Fold only the free cloth above a seated sample. The back seam is
// fixed to the leg. Carry the normals and the shadow with the hem.
fn pocketSkin(r:vec3f,n:vec3f,slack:f32)->mat2x3f{
  let v=clamp((r.y-.052)/.074,0.,1.);
  let width=max(0.,r.x+.062);
  let fold=.32*slack*v*v*(3.-2.*v);
  let dx=select(1.,1.-fold,width>0.);
  let dy=-.32*slack*width*6.*v*(1.-v)/.074;
  let normal=vec3f(n.x,n.y*dx-dy*n.x,n.z*dx);
  return mat2x3f(vec3f(r.x-fold*width,r.yz),normal);
}
// The terrain worker gives a centimetre fragment its height in UV.x.
// Ease it into its bed before the patch is replaced, also in the light pass.
const cobbleRise=.0092; // m, taller than any pebble (world/pebbles.ts, cobbles.ts)
const cobbleRange=3.6;
fn settleChip(pos:vec3f,rise:f32)->f32{
  let far=select(1.,cobbleRange,rise>cobbleRise);
  return 1.28*rise*smoothstep(6.5*far,10.6*far,distance(pos,g.eye.xyz));
}
@vertex fn depth(in:Point)->@builtin(position) vec4f{
  let obj=objects[in.id];
  var pos=in.pos;
  if(obj.props.y>=101.&&obj.props.y<=102.){pos=bendPart(pos,obj.props,false);}
  if(obj.props.y==106.){pos=pocketSkin(pos,in.nor.xyz,obj.props.z)[0];}
  if(obj.props.y==105.){pos=bootSkin(pos,in.nor.xyz,obj.props.z,obj.more.xyz)[0];}
  if(obj.props.y>=103.&&obj.props.y<105.){
    pos=gloveSkin(obj.props.z,in.uv.x)*vec4f(pos,1.);
  }
  if(obj.more.z==1.&&obj.more.y>0.){
    pos=stitch(u32(obj.more.x),u32(in.pos.z)>>8u);
  }else if(obj.more.y>0.){
    let a=vec4i(obj.more);
    pos=textile(a,i32(in.vid)%(a.y+a.w),i32(in.vid)/(a.y+a.w));
  }
  let kind=i32(round(in.base.w*255.));
  if((kind==headSkin||kind==headFine)&&obj.props.z>0.){pos=headSkinning(pos,in.nor,in.base,kind,obj.props.z)[0];} // or an open lid would shade the shut one
  if(in.base.w*255.>18.5&&in.base.w*255.<19.5){pos.y+=compressSoil(pos.xz)-settleChip(pos,in.uv.x);}
  return g.lightVP*(obj.world*vec4f(pos,1.));
}
@vertex fn surface(in:Point)->Varyings{
  let obj=objects[in.id];
  let m=obj.world;
  var pos=in.pos;
  if(obj.props.y>=101.&&obj.props.y<=102.){pos=bendPart(pos,obj.props,false);}
  var dir=in.nor.xyz;
  if(obj.props.y==106.){
    let cloth=pocketSkin(pos,dir,obj.props.z);
    pos=cloth[0];dir=cloth[1];
  }
  let overshoe=obj.props.y==105.;
  if(overshoe){
    let shoe=bootSkin(pos,dir,obj.props.z,obj.more.xyz);
    pos=shoe[0];dir=shoe[1];
  }
  let hand=obj.props.y>=103.&&obj.props.y<105.;
  if(hand){
    let skin=gloveSkin(obj.props.z,in.uv.x);
    pos=skin*vec4f(pos,1.);
    dir=(skin*vec4f(dir,0.))*select(1.,-1.,obj.props.y<104.);
  }else if(obj.props.z == -103.){dir=-dir;} // mirrored cabin glove or bare hand
  if(obj.props.y>=101.&&obj.props.y<=102.){
    let pivot=select(.286735,.404427,obj.props.y==102.);
    dir=vec3f(dir.x,rotate(dir.yz,obj.props.z*smoothstep(pivot-.079,pivot+.079,-in.pos.y)));
  }
  var prop=obj.props.xyz;
  if(obj.props.y==106.){prop=vec3f(prop.x,0.,0.);}
  if(obj.more.z==1.&&obj.more.y>0.){
    pos=stitch(u32(obj.more.x),u32(in.pos.z)>>8u);
    dir=coverNormal(u32(obj.more.x),in.pos,in.nor.xy,in.uv);
    let panel=(u32(in.pos.z)>>4u)&15u;
    prop.y=-10.-f32(panel);
    if(panel==3u&&obj.props.y==1.){prop.y=-15.;} // external sample pouch
    if(panel==0u&&obj.props.y==plainCover){prop.y=-16.;}
    prop.z=select(0.,obj.props.z,panel==3u)+select(0.,obj.props.w,panel==4u);
  }else if(obj.more.y>0.){
    let a=vec4i(obj.more);
    let i=i32(in.vid)%(a.y+a.w);
    let j=i32(in.vid)/(a.y+a.w);
    pos=textile(a,i,j);
    let du=textile(a,i+1,j)-textile(a,i-1,j);
    let dv=textile(a,i,j+1)-textile(a,i,j-1);
    dir=cross(dv,du)+vec3f(0.,1.e-10,0.);
  }
  let kind=i32(round(in.base.w*255.));
  if(kind==43||(kind==19&&g.geo.x==3.)){
    if(kind==19){pos.y+=compressSoil(pos.xz)-settleChip(pos,in.uv.x);}
    pos=lunarVertex(pos,kind==19);
  }
  let head=isHead(kind);
  if(head){let face=headSkinning(pos,vec4f(dir,in.nor.w),in.base,kind,obj.props.z);pos=face[0];dir=face[1];}
  let world=m*vec4f(pos,1.);
  let a=m[0].xyz;let b=m[1].xyz;let c=m[2].xyz;
  let normal=normalize(mat3x3f(cross(b,c),cross(c,a),cross(a,b))*dir);
  let light=(g.lightVP*vec4f(world.xyz+normal*select(g.env.z*.00048,.55*g.sic.x,siteLight()),1.)).xyz;
  var room=Indoor(vec3f(0.),0.,vec3f(0.));
  if(!openAir){room=indoors(in.id,in.vid,world.xyz,normal);}
  return Varyings(g.vp*world,world.xyz,select(pos,in.pos,hand||overshoe||head),normal,in.base,in.uv,prop,light,in.id,vec4f(room.light,room.weight),room.toward);
}
const leeHeating=.06; // share of the windward heating that reaches the cone's lee
fn heatSample(i:u32)->vec4f{
  return vec4f(fabric[i],fabric[i+1u],fabric[i+2u],fabric[i+3u]);
}
// Wind is toward the exposed face on the +Z side of the pitch plane.
// Interpolate the measured arcs of the shielding columns, retaining
// their independent histories as the bright patch cools and chars.
fn heatProfile(p:vec2f,i:u32)->vec4f{
  let r=length(p);
  let arc=asin(min(1.,r/4.694))*(4.694/1.9558);
  let z=p.y/max(.0001,r);
  let annulus=mix(heatSample(i+12u),select(heatSample(i+8u),heatSample(i+4u),z>0.),z*z);
  let disk=mix(heatSample(i),annulus,smoothstep(0.,select(.66,.732,z>0.),arc));
  return mix(disk,heatSample(i+16u),max(z,0.)*max(z,0.)*smoothstep(.732,.9875,arc));
}
@group(1) @binding(22) var shadowTexels:sampler;
fn sunDepth(uv:vec2f)->f32{
  // Gather the four neighbouring depths before interpolation. The
  // comparison sampler is reserved for the subsequent visibility test.
  let q=textureGather(sunMap,shadowTexels,uv);
  let w=fract(uv*vec2f(textureDimensions(sunMap))-.5);
  return mix(mix(q.w,q.z,w.x),mix(q.x,q.y,w.x),w.y);
}
// Estimate the blocker distance along the beam and project the angular
// solar radius onto the shadow map. Contact stays sharp at the boot.
fn sunlightDisk(q:vec2f,i:u32,z:f32,nl:f32)->f32{
  let uv=siteUV(q,i);
  let pitch=g.sic[i];
  let span=-g.sic.w;
  let d=z-pitch*(.39+.66*(1.-nl))/span;
  let dim=vec2f(textureDimensions(sunMap));
  // Search either side of the silhouette. Use the filtered depths to
  // avoid a step in softness as the search crosses a blocker edge.
  let offset=select(1.25,4.2,i==0u)/dim;
  let h=vec2f(offset.x,0.);
  let v=vec2f(0.,offset.y);
  let nearest=min(min(sunDepth(uv+h),sunDepth(uv-h)),
      min(sunDepth(uv+v),sunDepth(uv-v)));
  var blocker=min(nearest,sunDepth(uv));
  if(i==0u){
    let a=(h+v)*.79;
    let b=(h-v)*.79;
    blocker=min(blocker,min(min(sunDepth(uv+a),sunDepth(uv-a)),
      min(sunDepth(uv+b),sunDepth(uv-b))));
  }
  let reach=max(0.,(d-blocker)*span);
  let radius=clamp(reach*g.beam.w/pitch,.96,5.3);
  if(radius<=1.1){
    let b=radius*vec2f(.818,.347)/dim;
    let c=radius*vec2f(.347,-.818)/dim;
    return .25*(textureSampleCompareLevel(sunMap,depthS,uv+b,d)+textureSampleCompareLevel(sunMap,depthS,uv-b,d)+
      textureSampleCompareLevel(sunMap,depthS,uv+c,d)+textureSampleCompareLevel(sunMap,depthS,uv-c,d));
  }
  // Equal-area spiral. Reject nearby terrain under the broad filter.
  var disk=0.;
  var dir=vec2f(1.,0.);
  let count=select(12,24,radius>2.35&&g.screen.z>.62);
  for(var k=0;k<count;k++){
    let r=sqrt((f32(k)+.5)/f32(count))*radius;
    let bias=max(0.,r-.72)*4.*pitch/span;
    disk+=textureSampleCompareLevel(sunMap,depthS,uv+dir*r/dim,d-bias);
    dir=mat2x2f(-.737369,.67549,-.67549,-.737369)*dir;
  }
  return disk/f32(count);
}
fn fieldShadow(p:vec3f,nl:f32)->f32{
  if(nl<=0.||p.z<0.||p.z>1.){return 1.;}
  if(g.env.w<0.){return siteTap(p);}
  var energy=0.;
  var left=1.;
  for(var i=0u;i<3u;i++){
    let q=siteSlice(p.xy,i);
    let weight=1.-smoothstep(.78,.955,max(abs(q.x),abs(q.y)));
    if(weight>0.){
      energy+=left*weight*sunlightDisk(q,i,p.z,nl);
      if(weight>=1.){return energy;}
      left*=1.-weight;
    }
  }
  return energy+left;
}
fn shadow(p:vec3f,nl:f32)->f32 {
  if(siteLight()){return fieldShadow(p,nl);}
  let st=p.xy*vec2f(.5,-.5)+.5;
  if(any(abs(p.xy)>vec2f(.999))||p.z>1.||p.z<0.||nl<=0.){return 1.;}
  let d=p.z-.000068-.00023*(1.-nl);
  if(g.screen.z<.62){return textureSampleCompareLevel(sunMap,depthS,st,d);}
  let b=vec2f(.816,.346)/vec2f(textureDimensions(sunMap));
  let c=vec2f(b.y,-b.x);
  return .25*(textureSampleCompareLevel(sunMap,depthS,st+b,d)+textureSampleCompareLevel(sunMap,depthS,st-b,d)+
    textureSampleCompareLevel(sunMap,depthS,st+c,d)+textureSampleCompareLevel(sunMap,depthS,st-c,d));
}
fn decal(base:vec3f,id:f32,st:vec2f,pixel:f32)->vec3f{
  if(any(abs(st-.5)>vec2f(.491))){return base;}
  let tile=vec2f(id%8.,floor(id*.125));
  let ink=textureSampleLevel(markings,linearS,(tile+st)*.125,clamp(log2(247.*pixel),0.,4.));
  return mix(base,ink.rgb,ink.a);
}
fn national(base:vec3f,st:vec2f,px:f32)->vec3f{
  if(any(abs(st-.5)>vec2f(.5))){return base;}
  let c=textureSampleLevel(flags,linearS,clamp(st,vec2f(.001),vec2f(.999)),clamp(log2(px*520.),0.,6.));
  return mix(base,c.rgb,c.a);
}
// Centre distances on the actual sewn panels, in metres. The stitch
// pitch is filtered at a distance. The broad fold and bound edge remain.
fn seamThread(distance:f32,along:f32,pixel:f32)->f32{
  let w=max(.00026,pixel*.64);
  let d=abs(distance);
  let allowance=1.-smoothstep(.0048-w,.0055+w,d);
  let edge=1.-smoothstep(.00045,.001+w,abs(d-.0058));
  let needle=1.-smoothstep(.00012,.00048+w,abs(d-.0029));
  let dash=.5+.5*cos(along*1280.)*(1.-smoothstep(.001,.004,pixel));
  let fade=1.-smoothstep(.0036,.017,pixel);
  return 1.-fade*(.021*allowance+.124*edge+.122*needle*dash);
}
fn fabricBox(p:vec2f,b:vec2f)->f32{
  let d=abs(p)-b;
  return max(d.x,d.y);
}
// The back of the A7L, from NASA's photographs of Aldrin's flown suit (Aldrinsuit17, 24, 25). With the
// flap over the zip closed, one patch of woven steel lies right across the back. Collins had none.
// Edges on the pattern: share of the way round from the middle of the back, and down from the collar.
const plainCover:f32=2.;
const steelSide:f32=.0888;
const steelTop:f32=.268;
const steelFoot:f32=.51;
const coatFall:f32=.742; // m from collar to seat, on the pattern
const flapEdge:f32=.044; // m from the middle of the back
// The cloth's threads are not evenly spaced round the back (coverShape.ts). Metres from its middle.
fn backAcross(back:f32)->f32{
  let c=back*40.;
  return .061*min(c,1.)+.04*clamp(c-1.,0.,1.)+.033*clamp(c-2.,0.,1.)+.028*clamp(c-3.,0.,1.)+.02*max(c-4.,0.);
}
// How far inside the patch, then metres to the wearer's left and down.
fn steelPatch(uv:vec2f)->vec3f{
  let at=vec2f(backAcross(.5-abs(.5-uv.x))*select(1.,-1.,uv.x<.5),coatFall*uv.y);
  let middle=vec2f(0.,.5*coatFall*(steelTop+steelFoot));
  let size=vec2f(backAcross(steelSide),.5*coatFall*(steelFoot-steelTop));
  let uneven=.004*(noise(vec3f(at*31.,2.))-.5);
  return vec3f(uneven-fabricBox(at-middle,size),at);
}
// An overcast edge: a thread laid over it, over and over.
fn overcast(across:f32,along:f32,px:f32)->f32{
  let wide=.0042;
  let turns=.72+.28*sin(along*2600.+across*700.)*(1.-smoothstep(.0004,.0014,px));
  return (1.-smoothstep(wide*.5-.0004,wide*.5+.0004+px,abs(across)))*turns;
}
fn stitchedBeta(tint:vec3f,uv:vec2f,section:f32,px:f32)->vec3f{
  var color=tint;
  let u=uv.x;
  let y=uv.y;
  let front=abs(.5-u);
  let back=.5-front;
  var contrast=1.;
  var v=0.;
  var s=0.;
  var tape=0.;
  var insert=0.;
  if(section==0.||section==6.){
    // Torso entry slide, the abrasion patch behind the pack and
    // diagonally cut reinforcements either side of the front flap.
    // The pattern of the threads starts afresh at the free edge of the flap, where a new piece begins.
    v=.717*y;s=1.34*(u+select(0.,1.,u<flapEdge/(.061*40.)));
    let end=smoothstep(.2,.62,y);
    let behind=back<front;
    let closure=select(1.34*front,backAcross(back),behind);
    tape=abs(closure-select(.039-.008*y,flapEdge,behind));
    insert=(1.-smoothstep(.038,.045,closure))*end;
    let broad=smoothstep(.55,.93,y);
    contrast*=mix(1.,seamThread(1.34*front-(.216-.131*broad),v,px),smoothstep(.27,.54,y));
    contrast*=seamThread(v-.024,s,px);
    let steel=steelPatch(uv);
    if(section==0.){
      color=mix(color,vec3f(.45,.425,.395),smoothstep(-.001,.001+px,steel.x));
      // It is sewn on all round, and once more down the free edge of the flap, on his right.
      let free=select(0.,overcast(steel.y+flapEdge,steel.z,px),steel.x>0.);
      color=mix(color,vec3f(.6,.565,.5),max(free,overcast(steel.x-.001,steel.y+steel.z,px)));
    }
    for(var i=0;i<2;i++){ // the snaps of the flap
      let snap=distance(steel.yz,vec2f(-.03,select(.098,.473,i==1)));
      color=mix(color,vec3f(.62,.61,.59)*(1.1-.3*smoothstep(.002,.007,snap)),1.-smoothstep(.0068,.0075+px,snap));
    }
  }else if(section<=2.){
    v=.5392*y;s=.651*u;
    let outer=select(.25,.75,section==1.);
    let flap=vec2f((u-outer)*.694,v-.155);
    // A slightly biased reinforcement below the ball of the shoulder.
    tape=min(.647*min(front,back),abs(v-.041-.012*cos(TAU*u)));
    let band=abs(v-.361);
    contrast*=seamThread(band-.034,s,px)*seamThread(v-.499,s,px);
    contrast*=seamThread(v-.247-.012*sin(TAU*u),s,px);
    if(section==1.){
      let rim=fabricBox(flap,vec2f(.066,.042));
      contrast*=seamThread(rim,s+v,px);
      color=national(color,vec2f(.5)+flap/vec2f(.121,.073),px*7.);
    }else{
      let edge=fabricBox(flap,vec2f(.054,.074));
      contrast*=seamThread(edge,s+v,px);
      insert=1.-smoothstep(-.004,.001+px,edge);
      if(abs(flap.x)<.052){contrast*=seamThread(flap.y+.041,s,px);}
    }
  }else{
    v=.80455*y;s=.769*u;
    let outboard=(u-.3571)*.769;
    let fold=abs(abs(u-.85714)-.14286);
    let inner=min(fold,u);
    let junction=abs(inner-.0285)*.922;
    tape=min(abs(outboard-.04),mix(junction,.017,smoothstep(.031,.136,y)));
    contrast*=mix(1.,seamThread(.766*abs(u-.85714),v,px),smoothstep(.071,.191,y));
    let cut=v-.096-.021*sin(TAU*u+.43);
    contrast*=seamThread(cut,s,px);
    let knee=abs(v-.418);
    contrast*=seamThread(knee-.082,s,px)*seamThread(v-.673,s,px);
    if(section==3.){
      let thigh=vec2f((u-.305)*.769,v-.214);
      let edge=fabricBox(thigh,vec2f(.09,.109));
      contrast*=seamThread(edge,s+v,px);
      insert=1.-smoothstep(-.003,.002+px,edge);
      if(abs(thigh.y)<.105){
        contrast*=seamThread(thigh.x+.054,v,px);
        let inner=fabricBox(thigh-vec2f(.019,.003),vec2f(.051,.071));
        contrast*=seamThread(inner,v+s,px);
        let tabEdge=fabricBox(abs(thigh)-vec2f(.034,.082),vec2f(.012,.01));
        color=mix(color,vec3f(.64,.596,.517),1.-smoothstep(-.002,.002+px,tabEdge));
      }
    }
    if(section==4.){
      let thigh=vec2f((u-.133)*.751,v-.238);
      let edge=fabricBox(thigh,vec2f(.074,.073));
      insert=1.-smoothstep(-.003,.002+px,edge);
      contrast*=seamThread(edge,s+v,px);
      if(abs(thigh.x)<.073){
        contrast*=seamThread(thigh.y+.015+.026*abs(thigh.x/.074),s,px);
        let snaps=distance(abs(thigh),vec2f(.055,.05));
        color=mix(color,vec3f(.256,.247,.216),1.-smoothstep(.004,.006+px,snaps));
      }
    }
  }
  contrast*=seamThread(tape,v,px);
  // Irregular thread shadows at sub-centimetre scale. Filter the
  // separate yarns before the projected stitch spans a full pixel.
  let q=vec2f(.95*s,v);
  let stitch=grain(q*344.).x;
  let fold=noise(vec3f(q*63.,stitch*.21));
  let weave=noise(vec3f(q*vec2f(22.,80.),fold*1.13));
  contrast*=1.+(.109*(weave-.5)+.087*(fold-.5)+.084*(stitch-.5))*(1.-smoothstep(.001,.009,px));
  return color*vec3f(1.-.035*insert,1.-.046*insert,1.-.073*insert)*contrast;
}

fn strip(y:f32,center:f32,w:f32)->f32{
  return 1.-smoothstep(w*.42,w*.5,abs(y-center));
}
fn fold(v:f32)->f32{return (fract(v/(PI*.5)+.5)-.5)*(PI*.5);}
fn saturn(tint:vec3f,k:i32,p:vec3f,px:f32,frost:f32)->vec3f{
  var albedo=tint;
  let y=p.y;
  let a=atan2(p.x,p.z);
  let h=fold(a);
  let q=fold(a-PI*.25);
  let x=h*5.04;
  let dark=vec3f(.058,.064,.073);
  var ao=1.;
  if(k==13){
    if((y<15.94&&abs(h)>.39)||(y>35.74&&y<46.45&&abs(h)<.394)||(y>45.18&&y<46.35)){albedo=dark;}
    if(y>10.32&&y<15.88){
      let st=(15.86-y)/1.845;
      let glyph=clamp(i32(floor(st)),0,2);
      albedo=decal(albedo,g.country[glyph],vec2f(x/2.06+.5,fract(st)),px*.53);
    }else if(y>23.31&&y<26.46){
      let flagUV=vec2f(x/4.68+.5,(26.46-y)/3.15);
      if(all(abs(flagUV-.5)<=vec2f(.5))){
        let edge=max(abs(flagUV.x-.5),abs(flagUV.y-.5));
        albedo=mix(national(albedo,flagUV,px*.3),vec3f(.24,.235,.23),.73*smoothstep(.486,.499,edge));
      }
    }else if(y>36.86&&y<38.2){
      albedo=decal(albedo,10.,vec2f(q*2.39+.5,(38.2-y)/1.34),px*.74);
    }
    ao*=.84+.16*smoothstep(3.52,8.,y);
    ao*=1.-.18*exp(-abs(abs(h)-.397)*62.);
    ao*=1.-.07*(strip(y,22.54,.77)+strip(y,39.1,.49)+strip(y,15.99,.58));
  }
  if(k==14){
    if((y<49.2&&abs(h)>.39)||(y>=66.81&&y<69.59&&abs(q)<.394)){albedo=dark;}
    if(y>50.55&&y<64.46){
      let height=min(1.72,13.91/g.country.w);
      let s=(57.505-y)/height+g.country.w*.5;
      if(s>=0.&&s<g.country.w){
        let ix=u32(s);
        let tile=g.lettering[ix/4u][ix%4u];
        if(tile>=0.){albedo=decal(albedo,tile,vec2f(q*4.91/height+.5,fract(s)),px/height);}
      }
    }
    ao*=1.-.21*exp(-abs(h)*41.);
  }
  if(k==15){
    if(y>82.77){albedo=dark;}
    if(y>74.19&&y<75.97){albedo=decal(albedo,10.,vec2f(q*2.38+.5,(75.97-y)/1.78),px);}
  }
  // Frost on the skin over the cold tanks: first-stage oxygen tank and
  // intertank, then the insulated upper stages, where it is thinner.
  // Patches run down the wall. Markings stay faintly visible through it.
  if(frost>0.){
    var cold=0.;
    if(k==13){cold=smoothstep(16.2,17.4,y)*(1.-smoothstep(37.2,38.,y));}
    if(k==14){cold=.5*smoothstep(46.8,48.,y)*(1.-smoothstep(65.4,66.6,y));}
    if(k==15){cold=.45*smoothstep(70.,71.,y)*(1.-smoothstep(81.6,82.6,y));}
    if(cold>0.){
      let sheet=noise(vec3f(p.x*.9,y*.16,p.z*.9))*.65+noise(vec3f(p.x*3.1,y*.7,p.z*3.1))*.35;
      let cover=cold*smoothstep(.92-frost*.95,1.02-frost*.6,sheet+.35);
      albedo=mix(albedo,vec3f(.93,.95,.98),cover*.82);
      ao=mix(ao,1.,cover*.6);
    }
  }
  // Rolled skins and fastener rows, viewed at close range.
  if(px<.1){
    let joint=abs(fract(a*10.1859)-.5);
    ao*=1.-.10*(1.-smoothstep(.001,max(.007,px*.33),joint));
    ao*=.975+.043*noise(vec3f(p.x,p.y*.28,p.z)*4.);
  }
  return albedo*ao;
}
// Grit, pebbles and small depressions. Rotate each height gradient back
// into the local tangent frame before combining wavelengths.
fn stones(uv:vec2f,span:f32,angle:f32,px:f32)->vec4f{
  let coord=rotate(uv,angle)/span;
  let lod=log2(1024.*px/span);
  let moment=textureSampleLevel(regolithMap,repeatS,coord,lod)-.5;
  return vec4f(rotate(moment.xy,-angle),moment.zw);
}
// Trace the solar ray over the original periodic heights. A height
// unit spans a texel, so horizontal and vertical distance scale together.
// Filter out unresolved occluders at grazing angles and at a distance.
fn clodShadow(p:vec2f,height:f32,span:f32,angle:f32,footprint:f32,grade:f32,gain:f32)->f32{
  let px=footprint*1024./span;
  if(px>3.8||gain<.015){return 0.;}
  let coord=rotate(p,angle)/span;
  let sun=rotate(normalize(g.sun.xz),angle)/1024.;
  let lod=log2(max(.01,px));
  var excess=-1.;
  var distance=1.;
  // No early exit: a loop that may stop cannot be unrolled, and on an M2 that
  // cost 3 ms of a touchdown frame.
  for(var k=0;k<7;k++){
    let h=textureSampleLevel(regolithMap,repeatS,coord+distance*sun,lod).z-.5;
    excess=max(excess,(h-height)*(12.*gain)-distance*grade);
    distance=distance*1.43+.36;
  }
  return (1.-smoothstep(1.,3.8,px))*smoothstep(.018,.089+px*.118,excess);
}
struct Soil{surface:vec4f,occlusion:f32,mottle:f32}
// Medium Apollo overboot. The two semicircles, tread pitch and width
// match the geometry in models/suit.mjs. Heights are in metres, including
// the small displaced rim and a denser floor under the silicone ribs.
fn soleDistance(p:vec2f)->f32{
  return length(vec2f(p.x,max(0.,abs(p.y)-.0889)))-.0762;
}
fn profile(p:vec2f,grit:vec2f,aa:f32,depth:f32)->vec4f{
  let e=soleDistance(p)+grit.x;
  let wall=smoothstep(-.007-aa,.003+aa,e);
  let bank=1.-smoothstep(.0011,.011+aa,abs(e-.008));
  let strip=abs(fract((p.y+.0146+grit.y)/.0292)-.5)*.0292;
  let rib=(1.-smoothstep(.0065-aa,.011+aa,strip))*(1.-smoothstep(-.009-aa,-.003+aa,e));
  // Under harder contact the whole sole sinks further. The ribs do
  // not grow taller. A light impression leaves a shallower pattern.
  let cleat=min(.0039,.6*depth);
  let h=-(depth-cleat)*(1.-wall)+min(.005,.39*depth)*bank-cleat*rib;
  return vec4f(h,wall,bank,rib);
}
fn dustNoise(p:vec2f)->f32{
  let cell=floor(p);
  let f=smoothstep(vec2f(0.),vec2f(1.),fract(p));
  return mix(mix(hash12(cell),hash12(cell+vec2f(1.,0.)),f.x),
             mix(hash12(cell+vec2f(0.,1.)),hash12(cell+vec2f(1.)),f.x),f.y)-.5;
}
// Tool cuts share the boot-print index. The active tube site has a
// high-resolution vertex patch as well, so the bit occludes real soil.
fn holeRadius(local:vec2f)->f32{
  return length(local)+.0014*dustNoise(local*292.)+.0007*dustNoise(local*683.);
}
fn bore(r:f32)->f32{
  let hole=1.-smoothstep(.0117,.01451,r);
  let lip=1.-smoothstep(.0009,.013,abs(r-.0167));
  return .0028*lip-.039*hole;
}
// Height in metres relative to the undisturbed survey. The integral
// across the two smooth edges is exactly 93 mm, even as the sides of
// deeper cuts slump further. The centre reaches the actual blade depth.
fn bladeHeight(p:vec2f,progress:f32,mean:f32)->f32{
  let u=sat(.5+p.y/.421);
  let depth=6.*mean*u*(1.-u);
  let width=.006+.64*depth;
  let edge=1.-smoothstep(.0465-width,.0465+width,abs(p.x));
  return select(0.,-depth*edge,u<=progress);
}
// The circular segment inside the sampler's 3.5 mm lip. Depth
// follows the actual bite even if part of the sweep falls back.
fn ringHeight(p:vec2f,progress:f32,bite:f32)->f32{
  let u=sat((.213+p.y)/.421);
  let r=.0465;
  let height=sqrt(max(0.,r*r-p.x*p.x))-r+bite*sin(u*3.14159265);
  return select(0.,-max(0.,height),u<=progress);
}
fn sweepHeight(p:vec2f,progress:f32,mean:f32)->f32{
  if(mean>0.){return bladeHeight(p,progress,mean);}
  return ringHeight(p,progress,-mean);
}
// At rest most of the displacement is compaction. A low bank marks
// the leading edge (AS11-40-5926). Share the profile with the fragment
// slope so the visible silhouette and its shadow follow the same drift.
fn padBank(d:f32,push:f32,px:f32)->vec3f{
  let offset=d-.066-.021*push;
  let width=.051+.022*push+px;
  let h=exp(-sqr(offset/width));
  return vec3f((.16+.73*push)*h,2.*offset/sqr(width),h);
}
fn outsideGear(p:vec2f)->bool{
  let box=g.columns[22];
  return any(p<box.xy)||any(p>box.zw);
}
fn padHeight(pos:vec2f)->f32{
  let gear=g.columns[23];
  if(g.geo.x!=3.||gear.w<.5||gear.z<.5){return 0.;}
  if(outsideGear(pos)){return 0.;}
  for(var k=0u;k<u32(gear.z);k++){
    let pad=g.columns[k];
    let v=pos-pad.xy;
    if(dot(v,v)>sqr(pad.z+.23)||pad.w<=0.){continue;}
    let r=length(v);
    let push=sqr(sat(dot(gear.xy,v)/max(.00001,r)));
    let d=r-pad.z+.031*dustNoise(pos*14.8);
    let pile=padBank(d,push,0.).x*(1.+.44*dustNoise(pos*32.));
    return pad.w*(pile+smoothstep(-.121,-.008,d)-1.);
  }
  return 0.;
}
fn compressSoil(pos:vec2f)->f32{
  return padHeight(pos)+toolHeight(pos);
}
fn toolHeight(pos:vec2f)->f32{
  if(g.geo.x==3.&&g.systems.w< -2.9&&g.effects.z>0.){
    let p=pos-g.systems.xy;
    // The bulk scoop uses negative progress. Width integrates to
    // 93 mm and integral_0^1 6u(1-u) du = 1. g.flight.w is the
    // mean penetration from the gross mass divided by cut area and
    // loose density. The leading edge follows the CPU blade position.
    if(g.systems.w< -4.&&g.flight.w>0.){
      if(dot(p,p)>.048){return 0.;}
      let f=vec2f(sin(g.systems.z),cos(g.systems.z));
      return bladeHeight(vec2f(dot(p,vec2f(f.y,-f.x)),dot(p,f)),-4.-g.systems.w,g.flight.w);
    }
    if(dot(p,p)>.0014){return 0.;}
    return bore(holeRadius(p))*sat(4.+g.systems.w);
  }
  let depth=length(g.systems.zw);
  if(g.geo.x!=3.||g.effects.z<1.||depth<.0029||depth>.0301){return 0.;}
  let d=pos-g.systems.xy;
  if(dot(d,d)>.043){return 0.;}
  let v=g.systems.wz/depth;
  let st=vec2f(dot(d,vec2f(v.y,-v.x)),dot(d,v));
  let clod=dustNoise(st*172.);
  let powder=dustNoise(st*448.);
  let a=profile(st,vec2f(clod*.0038,powder*.0016),.00034,depth);
  return a.x*(1.+.22*clod)+a.z*(.0014*clod+.0019*powder);
}
// Trace toward the Sun in the local frame of this tread. The lip and
// the silicone ribs interrupt light over different distances.
fn treadShadow(p:vec2f,grit:vec2f,basis:mat2x2f,base:vec3f,height:f32,depth:f32,aa:f32)->f32{
  let ray=normalize(g.sun.xz)*basis;
  let grade=max(.018,dot(base,g.sun.xyz)/max(.075,base.y*length(g.sun.xz)));
  var excess=-1.;
  var reach=.0016;
  for(var k=0;k<10;k++){
    let next=profile(p+reach*ray,grit,aa,depth).x;
    excess=max(excess,(next-height)-grade*reach);
    reach=reach*1.184+.00163;
  }
  return smoothstep(.00007,.00046+aa*.61,excess);
}
fn impressions(pos:vec2f,pixel:f32,view:vec3f,baseNormal:vec3f,cover:ptr<function,f32>)->vec4f{
  if(g.effects.z<1. || pixel>.067){return vec4f(0.,0.,0.,1.);}
  let tile=vec2u(vec2i(floor(pos*8.))&vec2i(511));
  var entries=marks[tile.x+512u*tile.y];
  var print=vec4f(0.,0.,0.,1.);
  // The first record covering this point wins, in contact order.
  // An empty pixel in the surrounding cell may still belong to an
  // older boot or scoop. Follow the list instead of dropping it.
  // TrackIndex grows the storage buffers as the crew walk. Pointers
  // always go to an earlier pair of words or terminate at zero.
  while(entries!=0u){
    let id=marks[entries];
    let record=prints[id];
    entries=marks[entries+1u];
    let v=pos-record.xy;
    if(id<32u){
      if(pixel>.019){continue;}
      if(record.w>0.){
        if(dot(v,v)>.0017){continue;}
        let radius=holeRadius(v);
        if(radius>.031){continue;}
        let grainy=dustNoise(v*196.);
        let dx=.0012+pixel;
        let slope=(bore(max(0.,radius-dx))-bore(radius+dx))/(2.*dx);
        let profileN=v/max(.001,length(v))*slope;
        let shade=smoothstep(.009,.0152,radius);
        let tonal=mix(.054,1.,shade)+(.18+.18*grainy)*(1.-smoothstep(.002,.01,abs(radius-.016)));
        print=mix(print,vec4f(profileN.x,.69,profileN.y,tonal),record.w);
      }else{
        if(dot(v,v)>.071){continue;}
        let tool=prints[id+32u];
        let f=tool.xy;
        let basis=mat2x2f(vec2f(f.y,-f.x),f);
        let progress=-record.w;
        let mean=tool.z;
        let base=v*basis;
        if(abs(base.x)>.089||abs(base.y)>.244){continue;}
        let clumps=grain(pos*24.3).ra-.5;
        let fine=grain(pos*174.7).rg-.5;
        let grit=clumps*vec2f(.011,.006)+fine*.004;
        let start=base+grit;
        var p=start;
        if(pixel<.0035&&(mean==0.||dot(record.xy-g.systems.xy,record.xy-g.systems.xy)>.00001)){
          let ray=view.xz*basis/max(.27,abs(view.y));
          for(var i=0;i<3;i++){p=start+ray*sweepHeight(p,progress,mean);}
        }
        let h=sweepHeight(p,progress,mean);
        if(h>=-.00001){continue;}
        let dr=.00096+pixel*.81;
        let dx=vec2f(dr,0.);
        let dz=dx.yx;
        let slope=vec2f(sweepHeight(p-dx,progress,mean)-sweepHeight(p+dx,progress,mean),
                         sweepHeight(p-dz,progress,mean)-sweepHeight(p+dz,progress,mean))/(2.*dr);
        let amount=smoothstep(0.,.012,-h);
        let scratch=(grain(p*vec2f(331.,18.)).rg-.5)*amount;
        let normal=basis*(clamp(slope,vec2f(-1.2),vec2f(1.2))+scratch*.096);
        let shade=1.-amount*(.134+.066*clumps.x)+.034*scratch.y;
        print=vec4f(normal.x,.68*amount,normal.y,shade);
      }
      break;
    }
    if(dot(v,v)>.041){continue;}
    let depth=length(record.zw);
    let f=record.wz/depth;let side=vec2f(f.y,-f.x);
    let basis=mat2x2f(side,f);
    var p=v*basis;
    let outside=soleDistance(p);
    if(outside>.028){continue;}
    let aa=clamp(pixel*.72,.00015,.009);
    let fine=1.-smoothstep(.003,.019,pixel);
    // The imprint chips at the edge as cohesive slabs lift and part
    // (SP-214 figures 4-23 and 4-24). Leave the tread pitch intact.
    let shell=grain(pos*38.6).rgb-.5;
    let clod=grain(pos*115.87).rgb-.5;
    let scale=smoothstep(.003,.013,depth);
    let stress=fine*(.4+.6*scale)*(1.-smoothstep(.011,.037,abs(outside)));
    let scatter=grain(pos*425.21).ga-.5;
    let shift=stress*(shell.x*.012+clod.y*.006+scatter.x*.003);
    let grit=(clod.xy*.0051+scatter*.003)*vec2f(1.,.39)+vec2f(shift,0.);
    if(outside+grit.x>.020+aa){continue;}
    if(pixel<.002&&((entries&1023u)>0u||dot(record.xy-g.systems.xy,record.xy-g.systems.xy)>.00001)){
      let slope=view.xz*basis/max(.23,abs(view.y));
      let start=p;
      // A short parallax trace is confined to the actual impression.
      for(var i=0;i<3;i++){
        p=start+slope*profile(p,grit,aa,depth).x;
      }
    }
    let shape=profile(p,grit,aa,depth);
    let dr=.00068+aa;
    let dx=vec2f(dr,0.);
    let dz=dx.yx;
    let normal=basis*vec2f(profile(p-dx,grit,aa,depth).x-profile(p+dx,grit,aa,depth).x,
                           profile(p-dz,grit,aa,depth).x-profile(p+dz,grit,aa,depth).x)*(.5/dr);
    if(pixel<.011&&g.env.w>=0.&&baseNormal.y>.1){
      *cover=treadShadow(p,grit,basis,baseNormal,shape.x,depth,aa)*(1.-smoothstep(.004,.011,pixel));
    }
    let cut=1.-smoothstep(.0,.017+aa,abs(outside));
    let valley=(1.-shape.y)*(.14+.136*shape.w*fine)+.21*cut;
    let crack=outside+grit.x-.012-shell.y*.015;
    let split=(1.-smoothstep(.0004,.0017+aa,abs(crack)))*smoothstep(-.25,.27,shell.z+clod.z);
    let shade=1.-valley*clamp(depth/.0072,.62,1.23)+.15*shape.z+
      stress*(.44*clod.z+.28*shell.y+.39*scatter.y-.58*split-.14);
    let slump=stress*smoothstep(-.33,.42,shell.x+clod.z);
    let face=normal*(1.-.53*slump)+stress*(clod.xy*.37+scatter*.35);
    print=vec4f(face.x,(1.-shape.y)*fine,face.y,clamp(shade,.19,1.2));
    break;
  }
  return mix(print,vec4f(0.,0.,0.,1.),smoothstep(.021,.066,pixel));
}
// A shoe leaves a compressed floor and a low ridge strongest in the
// direction of drift. The three 44 mm contact switches score independent
// paths while they fold. Later boots and tools break up those traces.
fn landingGear(p:vec2f,px:f32,stamp:vec4f)->vec4f{
  let gear=g.columns[23];
  if(gear.w<.5||px>.077||outsideGear(p)){return stamp;}
  var mark=vec4f(0.,0.,0.,1.);
  for(var k=0u;k<u32(gear.z);k++){
    let pad=g.columns[k];
    let v=p-pad.xy;
    let r=length(v);
    if(r>pad.z+.191||pad.w<=0.){continue;}
    let dir=v/max(.00001,r);
    let grit=grain(p*61.);
    let lead=sat(dot(gear.xy,dir));
    let push=lead*lead;
    let d=r-pad.z+.021*(grit.r-.5)+.031*dustNoise(p*14.8);
    let depth=pad.w;
    let t=sat((d+.121+px)/(.113+2.*px));
    let bank=padBank(d,push,px);
    let wall=6.*t*(1.-t)/(.113+2.*px);
    let pile=bank.x*(.63+.74*grit.g+.44*dustNoise(p*32.));
    let gradient=depth*(pile*bank.y-wall);
    let compaction=(1.-smoothstep(-.024-px,.055+px,d))*sat(depth*59.);
    let tone=1.-.32*compaction+(.051+.43*(grit.a-.5))*bank.z*sat(depth*46.);
    mark=vec4f(dir.x*gradient,compaction,dir.y*gradient,tone);
  }
  if(px<.049){
    for(var k=0u;k<3u;k++){
      let i=4u+6u*k;
      let arc=g.columns[i];
      let offset=p-arc.xy;
      if(dot(offset,offset)>=arc.z||arc.w<.5){continue;}
      var delta=vec2f(1.);
      for(var j=0u;j<u32(arc.w);j++){
        let line=g.columns[i+j+1u];
        let path=line.zw-line.xy;
        let v=p-line.xy;
        let closest=v-path*sat(dot(v,path)/max(1e-10,dot(path,path)));
        if(dot(closest,closest)<dot(delta,delta)){delta=closest;}
      }
      let r=length(delta);
      if(r>.094){continue;}
      let dir=delta/max(r,.00001);
      let u=grain(p*92.);
      let d=r-.022+.009*(u.x-.5)+.014*dustNoise(p*34.);
      let t=sat((d+.019+px)/(.039+2.*px));
      let width=.013+px;
      let h=exp(-sqr((d-.022)/width));
      let floor=1.-t*t*(3.-2.*t);
      let slope=(.78+.44*u.a)*(.006*h*(d-.022)/sqr(width)-.011*6.*t*(1.-t)/(.039+2.*px));
      let shade=1.-floor*(.33+.18*u.y)+.11*h;
      mark=mix(mark,vec4f(dir.x*slope,.7*floor,dir.y*slope,shade),1.-smoothstep(.015,.049,px));
    }
  }
  let a=(1.-sat(stamp.y))*(1.-smoothstep(.022,.077,px));
  return vec4f(stamp.xyz+mark.xyz*a,stamp.w*mix(1.,mark.w,a));
}
// The coast slot is a survey-space bed map only on the Moon. Derive
// directional grain, a shallow slope and a changed reflectance from
// transported kg/m². The same field reaches the terrain and the rock material.
// A boot or tool cutting down through the swept skin exposes darker soil.
fn sweptBed(p:vec2f,px:f32,v:vec3f,rock:bool,cut:f32)->vec4f{
  let clean=vec4f(0.,0.,1.,1.);
  let map=g.columns[24];
  if(launchSite||g.geo.x!=3.||map.z<=0.){return clean;}
  let delta=p-map.xy;
  let r=length(delta);
  let uv=delta/(map.z+map.w*r);
  if(dot(uv,uv)>=1.){return clean;}
  let bed=textureSampleLevel(coastMap,linearS,uv*.5+.5,0.);
  if(bed.x+bed.y<.00001){return clean;}
  let phase=sat(dot(v,g.sun.xyz));
  // Bright mantle where fines moved, including thin far-field returns.
  // Use angular dependence consistent with the LROC blast-zone ordering.
  let swept=1.-exp(-bed.x*.53-bed.y*640.);
  let sun=.091-.021*phase*phase;
  let fresh=swept*(1.-sat(cut));
  if(rock){return vec4f(0.,0.,1.,1.+fresh*sun*.31);}
  let net=bed.x-bed.y;
  let cleared=1.-exp(-max(0.,net)*.16);
  let mantle=1.-exp(-max(0.,-net)*.85);
  let shear=length(bed.zw);
  let dir=bed.zw/max(.001,shear);
  // The photographs show bundles of grooves and quiet patches. Let
  // a slowly varying disturbance envelope set their local run-out.
  let sector=noise(vec3f(dir*5.4,r*.14));
  let brushed=1.-exp(-bed.x*mix(.102,1.09,sector*sector));
  let strength=fresh*brushed;
  var slope=dir*clamp((shear-1.)*.125,-.045,.045)*fresh;
  var contrast=1.+fresh*(sun+.055*mantle+.053*brushed);
  var polish=fresh*(.045+.16*mantle+.26*cleared+.31*brushed);
  if(strength>.001){
    // Smooth ground interrupted by the irregular tails of sheltered grains.
    // Angular coordinates avoid a spoke seam. Suppress frequencies below
    // the ray footprint as the camera climbs or approaches the horizon.
    let u=vec2f(-dir.y,dir.x);
    let broad=sector-.5;
    let flank=noise(vec3f(dir*34.+broad*.37,r*.32))-.5;
    let aa=px/max(.56,r);
    let groove=(noise(vec3f(dir*147.+broad*1.21,r))-.5)*(1.-smoothstep(.001,.009,aa));
    let striae=(.82*flank+1.01*groove)*(1.-smoothstep(.01,.047,aa));
    let patches=grain(p*1.71+11.3).b-.5;
    let rays=strength*smoothstep(.27,1.11,r)*(.61+.72*sector);
    let wake=broad*.21+striae*.36+patches*.20;
    contrast+=rays*clamp(wake,-.25,.21);
    polish+=rays*(wake*.42-.04);
    slope+=rays*u*striae*.237;
  }
  return vec4f(slope,1.-clamp(polish,0.,.63),contrast);
}
// arriving: the sunlight that cast shadows leave here. Clods throw no shadow
// of their own inside Eagle's, and most of the first walk is spent in it.
const clodEdge=.25;                     // of full sunlight, over which theirs fade in
fn lunarSoil(point:vec3f,px:f32,view:vec3f,rock:bool,base:vec3f,arriving:f32)->Soil{
  let p=point.xz;
  let footprint=px*inverseSqrt(max(.056,abs(view.y)));
  let broad=stones(p+vec2f(.216,.419),54.,1.16,footprint);
  let medium=stones(p,9.51,-.36,footprint);
  let fine=stones(p,2.713,2.04,footprint);
  let grit=stones(p,.279,-1.41,footprint);
  let close=1.-smoothstep(.00021,.0019,footprint);
  // Preserve the steep face that interrupts a sunbeam, even at a
  // distance where individual grains disappear into a single pixel.
  let relief=1.-smoothstep(.006,.042,footprint);
  let detail=broad*.36+medium*(.81+.48*relief)+fine*(.63+.66*relief)+grit*.68;
  var gritSlope=vec2f(0.);
  var albedo=1.;
  if(close>0.){
    let quartz=grain(p*1751.);
    let fines=grain(p*3219.+92.);
    let chips=grain(p*403.+15.);
    gritSlope=(quartz.xy+fines.xy*.82+chips.xy*.49-1.155)*.53*close;
    albedo=1.+close*(.4*(fines.w-.5)+.34*(quartz.z-.5)+.36*(chips.z-.5));
  }
  let mottle=grain(point.xz*.22+.13*point.y).rb;
  let mat=albedo*(1.+.86*detail.a+.62*detail.z+.22*(mottle.x-.5));
  var stamp=vec4f(0.,0.,0.,1.);
  var cover=0.;
  if(!rock){
    stamp=impressions(p,footprint,view,base,&cover);
    if(!launchSite&&g.geo.x==3.){stamp=landingGear(p,footprint,stamp);}
  }
  let bed=sweptBed(p,footprint,view,rock,stamp.y);
  let slope=(detail.xy+gritSlope)*(.76-.32*stamp.y)*bed.z+stamp.xz+bed.xy;
  var occlusion=0.;
  if(arriving>0.&&g.geo.x==3.&&!rock&&g.env.w>=0.&&footprint<.034&&base.y>.15){
    let grade=max(.016,dot(base,g.sun.xyz)/max(.05,base.y*length(g.sun.xz)));
    let gain=(1.-.85*stamp.y)*bed.z;
    let middle=clodShadow(p,medium.z,9.51,-.36,footprint,grade,gain*.79);
    let small=clodShadow(p,fine.z,2.713,2.04,footprint,grade,gain*.96);
    let dust=clodShadow(p,grit.z,.279,-1.41,footprint,grade,gain*.87);
    let open=(1.-middle)*(1.-small)*(1.-dust);
    occlusion=(1.-open)*smoothstep(0.,clodEdge,arriving);
  }
  return Soil(vec4f(slope.x,0.,slope.y,mix(1.,mat,.63+bed.z*.37)*stamp.w*bed.w),1.-(1.-occlusion)*(1.-cover),mottle.y);
}
// Project concrete in pad coordinates. Use height on vertical walls,
// and put the grain slope back in the same plane as its texture.
fn groundTex(pt:vec3f,normal:vec3f,px:f32)->vec4f{
  let axis=abs(normal);
  let wall=axis.y<max(axis.x,axis.z);
  let end=axis.x>axis.z;
  let p=select(pt.xz,select(pt.xy,pt.zy,end),wall);
  let u=grain(p*1.21);
  let m=grain(p*15.4);
  let d=grain(p*102.7);
  let a=1.-smoothstep(.04,.22,px);
  let b=1.-smoothstep(.001,.028,px);
  let q=u.zw*.106+a*(m.zw-.5)*.181+b*(d.zw-.5)*.148;
  let high=fbm(pt*.039);
  let c=.76+high*.43+.13*(u.r-.5)+.31*(m.r-.5)*a+.54*(d.r-.5)*b;
  let slope=q-.053;
  let vertical=select(vec3f(slope,0.),vec3f(0.,slope.yx),end);
  return vec4f(select(vec3f(slope.x,0.,slope.y),vertical,wall),c);
}
// Tetrahedral derivative of a creased three-dimensional height field.
// This has no UV pole or collapsed diagonal on the bottom of a blanket.
fn crinkle(p:vec3f)->vec4f{
  let a=vec3f(1.,-1.,-1.);
  let b=vec3f(-1.,-1.,1.);
  let c=vec3f(-1.,1.,-1.);
  let d=vec3f(1.);
  let v=vec4f(noise(p+a*.115),noise(p+b*.115),noise(p+c*.115),noise(p+d*.115))-.5;
  let slope=(a*v.x+b*v.y+c*v.z+d*v.w)*2.174;
  let height=dot(v,vec4f(.25));
  return vec4f(slope*(smoothstep(-.047,.047,height)*2.-1.),abs(height));
}
// Mode 3 contains Eagle, its cabin, the suited crew and their equipment.
// Opaque ground uses mare(). Specialise out Earth, marine, Saturn,
// heat shield and parachute code, including the late depth-test path
// for canopy slots. The generic variant remains available for probes.
override localMoon:bool=false;
// See gearMaterials. Keep the exact suit and equipment BRDF, stripping
// the lander's multilayer foil, cockpit, ground and instrument branches.
override crewGear:bool=false;
// See headMaterials. The men's heads have a pipeline of their own, so that no
// other surface pays for skin, eyes and hair.
override faces:bool=false;
// The gantry and boost vehicle never carry the deployed recovery system.
// Specializing here removes the canopy discard path. The hardware can
// settle hidden fragments before shading overlapping grilles and trusses.
override launchSite:bool=false;
// Columbia's cabin in flight (scene 6), where every surface is lit by the room.
override cabinOnly:bool=false;
// No parachute is out in space. Without its discard the GPU can drop hidden surfaces unshaded.
override noCanopy:bool=false;
// Scenes without a lit room leave out its light, which would make every shader larger.
override openAir:bool=false;
// Reflections are too small and too curved to show how a surface is finished.
override plainFinish:bool=false;
// On the Moon outside Eagle, and in Columbia: neither has the other's lining, nor the White Room's.
override onMoon=localMoon&&openAir;
override inColumbia=cabinOnly&&!localMoon;
// Moonwalks and crew equipment: one lookup of handling marks, no weave, wear or tool marks.
override leanFinish=onMoon||crewGear;
// Eagle's cabin keeps its panelled walls and drilled liner; the rest there is lean too.
override inEagle=localMoon&&cabinOnly&&!crewGear;
fn reflected(v:vec3f,rough:f32)->vec3f{
  let scene=select(select(g.geo.x,select(0.,5.,g.geo.x==5.),launchSite),3.,localMoon);
  let marine=scene==4.;
  let sea=select(0.,1.-smoothstep(10100.,18500.,g.geo.y),marine);
  if(sea>.999){
    return mix(vec3f(.009,.023,.053),marineSky(v),smoothstep(-.086-rough*.26,.093+rough*.23,v.y));
  }
  let mixAir=select(select(earthLight(),0.,localMoon),sea,marine);
  var air=vec3f(0.);
  if(mixAir>.0001){
    if(marine){
      air=mix(vec3f(.009,.023,.053),marineSky(v),smoothstep(-.086-rough*.26,.093+rough*.23,v.y));
    }else{
      let y=smoothstep(-.03,.08+rough*.4,v.y);
      let sky=localSky(v,2.+rough*6.);
      air=mix(vec3f(.105,.114,.13),sky,y);
    }
    if(mixAir>=1.){return air;}
  }
  // Both launch frame IDs share the same planet. Blend the local
  // weather reflection into the shrinking globe as air thins.
  let lunar=scene==2.||scene==3.;
  let body=select(g.earth,g.moon,lunar);
  let t=sqrt(max(0.,1.-body.w*body.w));
  let d=dot(v,body.xyz);
  let width=.05*rough+.82*rough*rough;
  let q=smoothstep(t-width,t+.004+width,d);
  let glow=select(vec3f(.064,.213,.46)*g.daylight.w,vec3f(.16,.149,.132),lunar||scene==6.);
  return mix(vec3f(.005,.007,.01)+glow*q,air,mixAir);
}
fn pow5(x:f32)->f32 {return x*x*x*x*x;}
// A full Earth lights the ship in the Moon's shadow, at the opened exposure.
fn eclipseEarthlight(n:vec3f)->vec3f{
  return vec3f(.25,.32,.42)*(.08+sat(dot(n,g.earth.xyz)))*moonEclipse();
}
// Approximate a tube as a short continuous line emitter. The closest
// point changes along a panel and the irradiance decays outside the ends.
fn tubeLight(p:vec3f,n:vec3f,v:vec3f,offset:vec3f,span:f32,gloss:f32)->vec2f{
  let a=offset-p;
  let d=a-vec3f(clamp(a.x,-span,span),0.,0.);
  let r2=dot(d,d);
  let dir=d*inverseSqrt(.0001+r2);
  let facing=sat(dot(n,dir));
  let spec=pow(sat(dot(reflect(-v,n),dir)),gloss);
  return vec2f(facing,spec*facing)*sat(dir.y+0.3)/(.54+r2);
}
fn padBounce(p:vec3f,n:vec3f,v:vec3f,diffuse:vec3f,fresnel:vec3f,rough:f32)->vec3f{
  let room=(1.-smoothstep(4.88,6.25,p.x))*(1.-smoothstep(1.95,2.39,abs(p.z)));
  let local=vec3f(p.x,p.y-97.726,p.z);
  let gloss=mix(188.,9.,rough);
  let bay=clamp(round((18.4-p.x)/4.4),0.,3.);
  let bulb=vec3f(18.4-4.4*bay,2.2,select(-.397,.397,bay%2.==1.));
  var lights=tubeLight(local,n,v,bulb,.035,gloss)*.316;
  if(room>.001){
    let a=tubeLight(local,n,v,vec3f(3.35,2.89,.91),.728,gloss);
    let b=tubeLight(local,n,v,vec3f(3.35,2.89,-.91),.728,gloss);
    lights+=(a+b)*room*.796;
  }
  let side=abs(local.z);
  let occlusion=1.-.38*exp(-17.*abs(side-1.86))*room-.23*exp(-7.*abs(local.y-.144))*room;
  let paint=vec3f(.106,.038,.017)*(.85-.48*n.y);
  let bounced=mix(paint,vec3f(.257,.188,.142)*occlusion,room);
  let sources=vec3f(1.,.851,.64)*(diffuse*lights.x+fresnel*lights.y);
  return sources+bounced*(diffuse+fresnel*.4);
}
// Distance in radians to a bag seam. Evaluate the two nearest faces
// of the truncated icosahedron, exploiting its reflection symmetries.
fn patchSeam(direction:vec3f)->f32{
  let a=abs(direction);
  let axes=a*vec3f(.57735027);
  let diag=axes.x+axes.y+axes.z;
  var first=diag;
  var second=diag-2.*min(min(axes.x,axes.y),axes.z);
  let u=vec2f(.93417236,.3568221);
  let w=vec2f(.512143,.8286684);
  for(var i=0u;i<3u;i++){
    let ab=vec2f(a[i],a[(i+1u)%3u]);
    let scores=vec2f(dot(ab,u),dot(ab,w));
    let alternate=vec2f(abs(dot(ab,u*vec2f(1.,-1.))),abs(dot(ab,w*vec2f(1.,-1.))));
    second=max(second,max(max(alternate.x,alternate.y),min(scores.x,scores.y)));
    let high=max(scores.x,scores.y);
    second=max(second,min(first,high));first=max(first,high);
  }
  return (first-second)*1.44;
}
@fragment fn identify(in:Varyings)->@location(0) vec4f{
  let k=i32(round(in.base.w*255.));
  if(k==11||k==18){
    if(canopyOpen(k,k==18&&in.prop.y==1.,in.uv,length(in.local.xz))){discard;}
  }
  // All 12 instance bits plus the 8-bit material fit in an exact float.
  return vec4f(in.local,f32((in.instance+1u)*256u+u32(k)));
}
// The flight photograph AS11-40-5873 shows the pole on the SHADE
// side. The two black patches and SUN face away from the mount. All
// markings follow material coordinates even as the foil rolls up.
fn foilStamp(base:vec3f,uv:vec2f,px:f32,sun:bool)->vec3f{
  let p=vec2f((uv.x-.5)*select(-.30,.30,sun),(1.-uv.y)*1.4);
  if(p.y>.215){return base;}
  let foot=vec3f(.479,.337,.212);
  let detail=1.-smoothstep(.004,.017,px);
  var color=mix(foot,base,smoothstep(.118-px,.118+px,p.y));
  if(sun&&abs(p.y-.161)<.026&&abs(abs(p.x)-.122)<.022){
    let spot=length(vec2f(abs(p.x)-.122,p.y-.161));
    return mix(vec3f(.085,.063,.052),base,1.-smoothstep(.011-px,.011+px,spot));
  }
  if(!sun&&((abs(p.x)<.081&&abs(p.y-.149)<.002)||
             (abs(abs(p.x)-.079)<.002&&p.y<.15&&p.y>.117))){
    return mix(color,vec3f(.165,.068,.052),detail);
  }
  let q=vec2f(p.x/.0054+select(14.,8.,sun),(.195-p.y)/.00493);
  if(q.x>=0.&&q.x<select(28.,16.,sun)&&q.y>=0.&&q.y<7.){
    let col=u32(q.x);
    if(col%6u<4u){
      let letters=array<u32,7>(0xf88f11fu,0x999f999u,0x699f999u,0xe99999eu,0xf88f88fu,0x9999996u,0x99dfb99u);
      let i=col/6u;
      let glyph=letters[select(i,i+4u,sun&&i!=0u)];
      let bit=(glyph>>(27u-4u*u32(q.y)-col%6u))&1u;
      if(bit!=0u){color=mix(color,vec3f(.225,.053,.042),detail);}
    }
  }
  return color;
}
fn lunarDirect(albedo:vec3f,nl:f32,nv:f32,v:vec3f,l:vec3f,sunlit:f32)->vec3f{
  // Lommel-Seeliger disk function with lunar backscatter. Preserve
  // shadowing from local geometry at the low elevation of the Sun.
  let mu=clamp(dot(v,l),-1.,1.);
  let phase=1.1+.47*mu+.49*mu*mu+.52/(1.+13.*sqrt(1.-mu));
  let disk=nl/(.75*nl+max(.08,nv));
  return albedo*vec3f(1.075,1.052,1.012)*(.31*disk+.375*nl)*phase*sunlit*g.sun.w*g.daylight.z;
}
fn lunarBounce(horizon:f32,y:f32)->vec3f{
  return vec3f(1.05,1.,.94)*(.011+.045*horizon+.009*sat(y));
}
const padGlow=11.;       // gain over a point source of the same power
const padGlowReach=30.;  // metres, softens the falloff near the column
// The trench burns for some three seconds before the engines have any thrust. Its light must not wait for theirs.
fn flamesLit()->bool{return g.fire.w!=0.||(launchSite&&g.geo.x==0.&&g.regolith.w>=8.);}
fn exhaustGlow(pos:vec3f,n:vec3f,diffuse:vec3f,albedo:vec3f)->vec3f{
  let delta=g.fire.xyz-pos;
  var glow=abs(g.fire.w)/(1.+dot(delta,delta));
  var plumeColor=select(vec3f(1.,.397,.121),vec3f(.279,.531,1.),g.fire.w<0.);
  // The S-IC column is a long source. KSC-69PC-442 shows the tower and
  // pad lit yellow-orange out to its own height, not only at the base.
  if(launchSite&&g.cluster.w>0.){
    glow=abs(g.fire.w)*padGlow/(padGlowReach*padGlowReach+dot(delta,delta));
    plumeColor=vec3f(1.,.56,.2);
  }
  let cosine=max(0.,dot(n,normalize(delta)));
  let column=(diffuse+.21*albedo)*plumeColor*(.26+.74*cosine)*glow;
  if(!launchSite||g.geo.x!=0.||g.regolith.w<8.){return column;}
  // The gas burning at both ends of the flame trench (trenchLight in plumes.ts).
  let level=floor(g.regolith.w/8.);
  let bearing=g.regolith.w-8.*level;
  let north=vec3f(cos(bearing),0.,sin(bearing))*trenchReach;
  var ends=0.;
  for(var k=0;k<2;k++){
    let to=g.regolith.xyz+north*select(-1.,1.,k==1)-pos;
    ends+=(.2+.8*max(0.,dot(n,normalize(to))))/(trenchFireReach*trenchFireReach+dot(to,to));
  }
  return column+(diffuse+.21*albedo)*vec3f(1.,.56,.2)*ends*level*trenchFire;
}
const trenchReach=102.3;      // metres from the middle to each, as in plumes.ts
const trenchFireReach=24.;
const trenchFire=26.;

// Close-range lunar soil. A separate entry point avoids reserving the
// entire vehicle material register set for each terrain fragment.
@fragment fn mare(in:Varyings)->@location(0) vec4f{
  // Contact shading leaves the open ground alone: its own relief shades it, and the search costs
  // more there than the little it changes.
  return lunarGround(in);
}
fn lunarGround(in:Varyings)->vec4f{
  let pos=in.pos;
  let view=g.eye.xyz-pos;
  let dist=length(view);
  let v=view/dist;
  let px=dist*g.forward.w*2./g.screen.y;
  let depth=min(60000.,dot(-view,g.forward.xyz));
  let belt=smoothstep(562.,964.,length(pos.xz));
  if(belt>=1.){return vec4f(lunarSurface(pos,v,px),depth);}
  let chip=in.uv.x>0.;
  let arriving=shadow(in.light,sat(dot(normalize(in.nor),g.sun.xyz)));
  let soil=lunarSoil(pos,px,v,chip,normalize(in.nor),arriving);
  let detail=soil.surface;
  let n=normalize(normalize(in.nor)+detail.xyz*select(.89,.54,chip));
  let ao=in.prop.x*detail.w*(.93+.14*soil.mottle);
  let l=g.sun.xyz;
  let albedo=toLinear(in.base.rgb);
  let nl=sat(dot(n,l));let nv=max(.01,abs(dot(n,v)));
  var sunlit=arriving*(1.-soil.occlusion);
  if(!launchSite&&g.regolith.x+g.regolith.y>0.){sunlit*=grainTransmission(in.pos);}
  var radiance=lunarDirect(albedo,nl,nv,v,l,sunlit);
  let horizon=sat(dot(n,normalize(vec3f(.72,.19,.667))));
  let hemi=lunarBounce(horizon,n.y)*(1.-.77*soil.occlusion);
  let vh=sat(dot(v,normalize(v+l)));
  let diffuse=(1.-(.016+.984*pow5(1.-vh)))*albedo;
  radiance+=hemi*diffuse;veil=hemi*diffuse;
  if(g.fire.w!=0.){radiance+=exhaustGlow(pos,n,diffuse,albedo);}
  radiance*=ao;veil*=ao;
  if(!launchSite&&belt>0.){radiance=mix(radiance,lunarSurface(pos,v,px),belt);}
  return vec4f(radiance,depth);
}

// Eagle's thermal finishes. Kind 3 is aluminised Kapton and silver film,
// 90 the black blanket, 91 thin riveted skin, 92 the name plate and 93 the
// flag. 94 and 97 are the film and the black blanket hung on the bay faces,
// 95 the lamps and 96 the plaque. Film takes its facets and creases from
// foil.webp (a layer of detailMap, for want of a free texture slot), baked
// from the same crumple that displaces the hung sheets (models/crumple.mjs).
// It has no pattern of its own: light and dark are what it mirrors, see
// filmScene. Coordinates are the mesh's own, so nothing swims.
struct LmFinish{n:vec3f,color:vec3f,rough:f32,metallic:f32,ao:f32,spec:f32,film:bool,base:vec3f}
const lmPlate=vec4f(-.15,1.93,.56,.34); // m: centre along the bay face, top, width, height
const lmFlag=vec4f(-.5,2.35,.56,.3);
const lmPlateRule=.012;                 // m, black border
const lmPanel=vec2f(.64,.71);           // m, skin panel pitch
const lmRivetPitch=.038;                // m
const lmTile=1.8;                       // m, as in models/crumple.mjs
const lmWrapTile=.62;                   // m: film wound round a strut creases smaller
const lmWrapStretch=vec2f(1.15,.8);
const lmStretched=.62;                  // taut film round a frame or strut is flatter than a hung sheet
const lmFineTile=.37;                   // m, secondary folds
const lmCrimpTile=.103;                 // m, a third scale on the bright film
const lmCrimpLimit=.00126;              // m across a pixel
const lmFineGain=.11;              // on film; the blanket takes more
const lmFineBlack=.8;
const lmBlackGloss=.42;                // the black sheet is coated film too and shines along its folds (AS11-40-5872, 5922), estimate
const lmBlackSpec=.055;
const lmBlackSpan=48.;                  // pixels: the black deck is seen almost edge on from across the site
const lmBlackFold=.5;                   // a heavier sheet folds less sharply
const lmBlack=vec3f(.125,.12,.116);     // neutral, as in the photographs above
const filmGlintFloor=.006;
const lmGlint=1.8;                      // cap on a glint of the Sun: the eye sees white long before
const lmFineLimit=.0024;                // m per pixel, beyond which they are not drawn
const lmFoilTexels=1024.;
const lmFoilBias=.9;                    // mip levels early: a mirror turns twice as fast as its facet. The mirrored scene is itself blurred to the pixel (eagle.wgsl)
const lmFoilLayer=5;                    // of detailMap, see earth.ts
// Mean square tilt lost at each mip level of the bake, from scripts/foil.mjs.
const lmFoilLost=array<f32,9>(0.,.0007,.0029,.0088,.0207,.0362,.05,.0588,.0619);
// Reflectances, linear. Aluminium seen twice through amber Kapton: the thin
// film is gold and the thicker one copper (both in AS11-40-5864, either side
// of a straight seam). Measured there against the sunlit ground they mirror.
const lmGold=vec3f(.86,.47,.165);
const lmCopper=vec3f(.86,.32,.145);
const lmSilver=vec3f(.86,.87,.88);
const kaptonIndex=1.7;
// Crinkle finer than the map (sub-millimetre, AS11-40-5864 close up) sends
// part of the light into a wide lobe. That is why a facet facing black sky
// is dark red, not black: its share and width are fitted to the spread of
// tones on the film in that photograph (median against the highlights).
const filmHaze=.3;
const filmHazeWidth=.42;                // half width of that lobe, radians or so
const clothFill=1.9;
const soilAlbedo=vec3f(.328,.319,.301); // as painted in regolith.ts
const plaqueArc=vec4f(1.56,3.5537,.1016,.2286); // m: centre y and z, bend radius, width round the bend
const plaqueRise=.1937;                 // m
const plaqueRows=.80859375;             // part of the tile's height the engraving fills

// What a mirror at pos sees along r, with w the half width of its blur:
// black space, the sunlit ground with Eagle's own shadow on it, and from
// orbit the day and night sides of the Moon. The wide lobe (filmHaze) looks
// the same way, so it shares the one ground point and shadow tap.
struct FilmView{sharp:vec3f,wide:vec3f}
// solids: whether legs, hull and men are worth tracing. Every call is a whole
// copy of that code in the shader, so only the film's first ray asks.
fn filmScene(pos:vec3f,r:vec3f,w:f32,solids:bool)->FilmView{
  let scene=select(select(g.geo.x,select(0.,5.,g.geo.x==5.),launchSite),3.,localMoon);
  let space=vec3f(.0025,.0027,.0033);
  if(scene==3.){return eagleSurroundings(pos,r,w,solids);}
  if(scene==2.){
    let q=g.moon.w*g.moon.w;
    let d=dot(r,g.moon.xyz);
    let edge=sqrt(max(0.,1.-q));
    let wide=smoothstep(edge-filmHazeWidth,edge+filmHazeWidth,d);
    if(wide<=0.){return FilmView(space,space);}
    let c=g.moon.xyz/g.moon.w;
    let b=max(d,edge)/g.moon.w;
    let near=b-sqrt(max(0.,b*b-(1.-q)/q));
    let up=normalize(r*near-c);
    let ground=lunarDirect(soilAlbedo,sat(dot(up,g.sun.xyz)),max(.02,-dot(up,r)),-r,g.sun.xyz,1.);
    return FilmView(mix(space,ground,smoothstep(edge-w,edge+w,d)),mix(space,ground,wide));
  }
  return FilmView(reflected(r,sqrt(w))*.8,reflected(r,sqrt(filmHazeWidth))*.8);
}
// Aluminium under Kapton: the plastic's own face returns a little white
// light, the rest crosses it to the metal and back (tinted holds that path).
fn kaptonFilm(tinted:vec3f,c:f32)->vec3f{
  let r0=sqr((kaptonIndex-1.)/(kaptonIndex+1.));
  let face=r0+(1.-r0)*pow5(1.-c);
  return face+sqr(1.-face)*tinted;
}
fn lmShift(face:f32,tint:vec3f,k:i32)->vec2f{
  let i=(i32(face)+8)%8;
  return vec2f(.37,.61)*f32(i)+select(select(0.,.83,tint.g/tint.r<.55),1.31,k==97);
}
fn eagleFinish(k:i32,p:vec3f,obj:mat4x4f,n0:vec3f,tint:vec3f,px:f32,span:f32)->LmFinish{
  var o:LmFinish;
  o.n=n0;o.color=tint;o.rough=.6;o.metallic=0.;o.ao=1.;o.spec=.034;o.film=false;o.base=n0;
  if(k==93){
    o.color=national(tint,vec2f((.70710678*(p.x+p.z)-lmFlag.x)/lmFlag.z+.5,(lmFlag.y-p.y)/lmFlag.w),px*1.6);
    o.rough=.7;
    return o;
  }
  if(k==92){
    // Black capitals on a pale plate with a black rule, in two rows when
    // the name has a space (AS11-40-5864). The name is the mission's.
    let st=vec2f((.70710678*(p.x-p.z)-lmPlate.x)/lmPlate.z+.5,(lmPlate.y-p.y)/lmPlate.w);
    o.rough=.5;
    if(all(abs(st-.5)<vec2f(.5))){
      let edge=min(min(st.x,1.-st.x)*lmPlate.z,min(st.y,1.-st.y)*lmPlate.w);
      var ink=1.-smoothstep(lmPlateRule-px,lmPlateRule+px,edge);
      let count=i32(g.country.w);
      var split=count;var best=99.;
      for(var i=1;i<count-1;i++){
        let off=abs(f32(i)-f32(count-1)*.5);
        if(g.lettering[i/4][i%4]<0.&&off<best){best=off;split=i;}
      }
      let rows=select(1.,2.,split<count);
      let rowHeight=.76/rows;
      let row=i32(floor((st.y-.12)/rowHeight));
      let first=select(0,split+1,row==1);
      let chars=select(split,count-split-1,row==1);
      let longest=f32(max(split,count-split-1));
      let width=min(.86/longest,rowHeight*lmPlate.w*.8/lmPlate.z);
      let x=(st.x-.5)/width+f32(chars)*.5;
      let column=i32(floor(x));
      if(row>=0&&row<i32(rows)&&x>=0.&&column<chars){
        let tile=g.lettering[(first+column)/4][(first+column)%4];
        let cell=(vec2f(fract(x),fract((st.y-.12)/rowHeight))-.5)*vec2f(1.03,1.12)+.5;
        if(tile>=0.&&all(abs(cell-.5)<vec2f(.49))){
          let at=(vec2f(tile%8.,floor(tile*.125))+cell)*.125;
          ink=max(ink,textureSampleLevel(markings,linearS,at,clamp(log2(2048.*.125*px/(width*lmPlate.z)),0.,5.)).a);
        }
      }
      o.color=mix(tint,vec3f(.03,.03,.035),ink);
    }
    return o;
  }
  let ln=normalize((vec4f(n0,0.)*obj).xyz);
  let hung=k==94||k==97;
  var uv:vec2f;var tu:vec3f;var tv=vec3f(0.,1.,0.);
  let face=round(atan2(p.x,p.z)/(TAU*.125));
  let out=vec3f(sin(face*TAU*.125),0.,cos(face*TAU*.125));
  var base=ln;
  let sheet=hung&&dot(ln,out)>.2;
  if(sheet){
    // A hung sheet. Its folds are all in the map, so start from the flat
    // face it hangs on. The shift is the one blanket() in lmHardware.mjs uses.
    base=out;
    tu=vec3f(out.z,0.,-out.x);
    uv=(vec2f(dot(p,tu),p.y)+lmShift(face,tint,k))/lmTile;
  }else{
    // Project on the mesh axis nearest the normal. Turning the choice 22.5°
    // keeps the eight bay faces of the descent stage clear of a tie.
    let c=.92388;let s=.38268;
    let q=vec3f(c*p.x-s*p.z,p.y,s*p.x+c*p.z);
    let m=abs(vec3f(c*ln.x-s*ln.z,ln.y,s*ln.x+c*ln.z));
    uv=q.xy;tu=vec3f(c,0.,-s);
    if(m.x>m.y&&m.x>m.z){uv=q.zy;tu=vec3f(s,0.,c);}
    else if(m.y>m.z){uv=q.xz;tv=vec3f(s,0.,c);}
  }
  let panels=uv;
  // Film wound round a strut is pulled tight and wrinkles along it.
  let stretch=select(vec2f(1.),lmWrapStretch,k==3);
  uv*=stretch;
  let size=select(select(lmWrapTile,lmTile,k==91),1.,sheet);
  let scale=select(size,lmTile,sheet);
  // Each mip level holds the mean normal, and what its length has lost is
  // the spread of slopes that level averaged away (Toksvig), which widens
  // the reflection instead of letting it sparkle.
  let texels=f32(textureDimensions(detailMap).x);
  // Work in metres on both the hanging blankets and the wound film.
  // A grazing ray covers a wider patch along the cylinder than straight on.
  let metres=uv*select(1.,lmTile,sheet);
  let foot=max(px,min(select(4.,lmBlackSpan,k==90||k==97)*px,.81*span));
  let level=log2(max(foot*texels/scale,.001))+lmFoilBias;
  let a=textureSampleLevel(detailMap,repeatS,uv/size,lmFoilLayer,level);
  let loaded=step(.004,a.g); // the layer is empty until the file arrives
  let xa=a.rg*2.-1.;
  var fold=xa*inverseSqrt(max(1.-dot(xa,xa),.06))*stretch*loaded;
  let baked=clamp(level-log2(texels/lmFoilTexels),0.,7.99);
  let at=i32(baked);
  let lost=mix(lmFoilLost[at],lmFoilLost[at+1],fract(baked))*loaded;
  if(foot<lmFineLimit&&k!=91){
    let st=vec2f(.82*metres.x-.57*metres.y,.82*metres.y+.57*metres.x)/lmFineTile;
    let b=textureSampleLevel(detailMap,repeatS,st,lmFoilLayer,log2(max(foot*texels/lmFineTile,.001))).rg*2.-1.;
    let black=k==90||k==97;
    let gain=select(select(lmFineGain,.47,k==99),lmFineBlack,black)*(1.-smoothstep(.4*lmFineLimit,lmFineLimit,foot))*loaded;
    fold+=vec2f(.82*b.x+.57*b.y,.82*b.y-.57*b.x)*gain;
    // A second rotation keeps the small pleats from following their
    // own parent crease. Filter it away before the ridges become specks.
    if(!black&&foot<lmCrimpLimit){
      let q=vec2f(.6*metres.x+.8*metres.y,.6*metres.y-.8*metres.x)/lmCrimpTile;
      let lod=log2(max(foot*texels/lmCrimpTile,.001))+.56;
      let c=textureSampleLevel(detailMap,repeatS,q,lmFoilLayer,lod).rg*2.-1.;
      let weight=1.-smoothstep(.00036,lmCrimpLimit,foot);
      fold+=vec2f(.6*c.x-.8*c.y,.8*c.x+.6*c.y)*(select(.065,.22,k==99)*weight*loaded);
    }
  }
  var tilt=vec2f(0.);var spread=0.;
  if(k==91){
    // Thin sheet fastened at its edges: each panel is a shallow pillow with
    // its own finish, mirror or satin, puckered where the tape and rivets
    // hold it down (AS11-44-6642). Black panels are painted and matt.
    var x=panels/lmPanel;
    x.x+=.37*floor(x.y);
    let h=grain(floor(x)+.5);
    let f=fract(x)-.5;
    let e=(.5-abs(f))*lmPanel;
    let d=min(e.x,e.y);
    let near=1.-smoothstep(.006,.022,px);
    let seam=(1.-smoothstep(.001,.002+px,d))*near;
    let along=select(panels.x,panels.y,e.x<e.y);
    let dot2=length(vec2f(d-.013,(fract(along/lmRivetPitch)-.5)*lmRivetPitch));
    let rivet=(1.-smoothstep(.0035,.0045+px,dot2))*(1.-smoothstep(.0012,.005,px));
    let oilcan=1.-smoothstep(.02,.09,px);
    let painted=max(tint.r,tint.g)<.3;
    // The pale skin at the back is one even satin cream (AS11-40-5927).
    let pale=tint.r>.5;
    let mirror=!painted&&!pale&&h.y>.6;
    let uneven=select(1.,.3,pale);
    let pucker=-sign(f)*exp(-e/.035)*vec2f(.3,.3);
    tilt=((h.zw-.5)*.09*uneven-f*.1*uneven+pucker*uneven)*oilcan+fold*select(.26,.3,mirror);
    spread=sqr(.06)*(1.-oilcan)+lost*sqr(.28);
    let tape=(1.-smoothstep(.016,.018+px,d))*near*select(1.,0.,painted);
    o.color=tint*(1.+.14*(h.x-.5)*uneven)*(1.-.32*seam);
    o.color=mix(o.color,vec3f(.7,.71,.72),max(rivet,.8*tape));
    // A satin panel scatters, so ground light shows on its shaded side.
    o.metallic=select(select(.22,.85,mirror),.04,painted);
    o.rough=select(select(.45,.14,mirror),.5,painted);
    o.spec=.05;
    o.ao=1.-.3*seam;
  }else{
    let black=k==90||k==97;
    let soft=select(select(select(1.,1.29,k==99),lmStretched,k==3),lmBlackFold,black);
    tilt=fold*soft;
    spread=lost*sqr(soft);
    o.rough=select(.1,lmBlackGloss,black);
    o.spec=select(.035,lmBlackSpec,black);
    if(black){o.color=lmBlack;}
    if(!black){
      let warm=tint.r>1.3*tint.b;
      o.color=select(lmSilver,mix(lmCopper,lmGold,smoothstep(.52,.64,tint.g/tint.r)),warm);
      if(k==99){o.color=select(lmSilver,vec3f(.91,.641,.18),warm);o.rough=.16;}
      o.film=true;
      o.metallic=1.;
    }
  }
  let w=(obj*vec4f(base+tu*tilt.x+tv*tilt.y,0.)).xyz;
  o.n=normalize(w);
  o.base=normalize((obj*vec4f(base,0.)).xyz);
  // Roughness here is the square root of the lobe width.
  o.rough=pow(sqr(sqr(o.rough))+2.*spread,.25);
  return o;
}

// AS11-37-5443. Coated Kapton tape on the ablator (TN D-7564, pp. 5–6).
// Estimate 120 tapered strips, about 10 cm apart at the shoulder and
// 4 cm near the apex. The lap and the distribution of wrinkles are fits.
const cmStrips=120.;
const cmLap=.0032; // m
struct TapeFinish{normal:vec3f,tone:f32,rough:f32,strip:vec2f}
fn tapeSeed(i:f32)->vec3f{
  return grain(vec2f(i-cmStrips*floor(i/cmStrips)+.5,73.5)).xyz-.5;
}
fn silverTape(p:vec3f,obj:mat4x4f,n:vec3f,foot:f32,door:bool)->TapeFinish{
  let up=vec3f(0.,1.,0.);
  let ln=normalize((vec4f(n,0.)*obj).xyz);
  let radial=normalize(select(vec3f(p.x,0.,p.z),vec3f(0.,0.,1.),door));
  let across=cross(up,radial);
  // Keep the bevels and the scarf of each jet. Ease out the 96 sides
  // of the lathe wherever they would show through as full-height facets.
  var base=ln;
  if(!door&&dot(ln,radial)>.7){base=normalize(ln-across*dot(across,ln));}
  let along=cross(base,across);
  let stride=select(TAU*length(p.xz)/cmStrips,.0762,door);
  let a=select(atan2(p.x,p.z)*cmStrips/TAU,p.x/stride+15.,door);
  let y=select(p.y*1.14,p.y,door);
  let skew=grain(p.xz*3.2+y*1.43).xy-.5;
  let strip=a+.096*skew.x+.028*skew.y;
  let id=floor(strip);
  let f=fract(strip)-.5;
  let edge=(.5-abs(f))*stride;
  let ridge=1.-smoothstep(.0002,cmLap+foot,edge);
  let near=1.-smoothstep(.18,.64,foot/stride);
  let lap=ridge*sqr(min(1.,.55*cmLap/foot))*near;
  // A pixel straddling a join sees both slopes. Wrap the seed at -pi.
  let blur=.5*(1.-smoothstep(0.,.0005+1.65*foot,edge));
  let seed=mix(tapeSeed(id),tapeSeed(id+sign(f)),blur);
  // A small change of slope per run, a slight hollow between overlaps,
  // then tight puckers where the adhesive pulls the tape down.
  let uv=select(p.xz+vec2f(y*.27,-y*.11),p.xy,door);
  let ripple=grain(uv*9.7).xyz-.5;
  var tilt=(seed.xy*vec2f(.029,.020)+vec2f((f-sign(f)*blur)*.019,0.))*near+skew*.043;
  tilt+=ripple.xy*.045*(1.-smoothstep(.019,.075,foot));
  tilt.x+=sign(f)*lap*(.057+seed.y*.038)*(1.-2.*blur);
  let wrinkle=1.-smoothstep(.00082,.0035,foot);
  var fine=vec3f(0.);
  if(wrinkle>0.){
    let q=vec2f(uv.x-uv.y,uv.x+uv.y)*vec2f(96.,46.);
    let crease=grain(q);
    fine=(crease.xyz-.5)*(1.-smoothstep(.015,.16,abs(crease.w-.5)));
    let crimp=grain(uv*437.).xyz-.5;
    fine+=crimp*.37*(1.-smoothstep(.00028,.00144,foot));
    tilt+=fine.xy*(.062+.08*ridge)*wrinkle;
  }
  let rough=.121+.024*seed.z*near+.026*(1.-wrinkle)+.035*(1.-near);
  let tone=(1.+.067*seed.z*near+.042*ripple.z+.129*fine.z*wrinkle)*(1.-.14*lap);
  let perturbed=base+across*tilt.x+along*tilt.y;
  return TapeFinish(normalize((obj*vec4f(perturbed,0.)).xyz),tone,rough,vec2f(seed.z*near,lap));
}

// The aft columns are a proxy for the angular distribution over the
// cone. A low load on the separated side leaves much of the tape intact.
// Heat deposited in flight is cumulative, including while the shield cools.
fn tapeLoad(p:vec3f,info:vec4f,baked:f32)->f32{
  let z=p.z/max(.001,length(p.xz));
  let exposure=mix(leeHeating,1.,sqr(.5+.5*z));
  if(info.y>=0.){return baked*exposure;}
  let energy=heatSample(u32(info.x)+20u);
  let shoulder=1.-smoothstep(.21,1.06,p.y);
  let front=mix(energy.x,energy.w,shoulder);
  let dose=mix(energy.z,select(energy.y,front,z>0.),z*z);
  return exposure*min(1.48,dose/156.)*smoothstep(0.,.08,baked);
}
// S69-21294 and S69-21783. The marks run up from the shoulder past
// a jet or a window. Widths and lengths are estimates. The pairs of
// exits are at the angles and heights of cmJets.ts, in cone coordinates.
fn jetTrail(offset:f32,y:f32,width:f32)->f32{
  let t=max(0.,y);
  return (1.-smoothstep(.32,.86,t))*smoothstep(-.099,0.,y)*
    (1.-smoothstep(.022,width+.092*t,abs(offset)));
}
fn tapeTrails(p:vec3f,wander:f32)->f32{
  let a=abs(atan2(p.x,p.z))+wander*.024;
  let r=length(p.xz);
  let pitch=jetTrail(r*(a-.061),p.y-.427,.082);
  let roll=jetTrail(r*(abs(a-.812)-.054),p.y-.499,.09);
  let yaw=jetTrail(r*(abs(a-1.571)-.061),p.y-.427,.083);
  let upper=jetTrail(r*(a-.09),p.y-1.841,.07);
  let side=jetTrail(r*(a-1.137),p.y-1.184,.256);
  let forward=jetTrail(r*(a-.585),p.y-2.06,.166);
  return max(max(max(pitch,roll),max(upper,yaw)),.75*max(side,forward));
}
struct ReturnedTape{albedo:vec3f,rough:f32,metal:f32,scar:f32}
fn returnedTape(p:vec3f,skin:TapeFinish,dose:f32,foot:f32,door:bool)->ReturnedTape{
  let facing=p.xz/max(.001,length(p.xz));
  let root=vec3f(facing.x,p.y,facing.y);
  // Discolouration follows several adjacent strips. Tape loss has a
  // ragged transverse edge on each strip, exposing the ablator below.
  let broad=fbm(root*vec3f(6.4,2.8,6.4))-.5;
  let patches=noise(root*vec3f(17.,5.2,17.)+broad*.62)-.5;
  let d=1.-smoothstep(.003,.026,foot);
  let grainy=(noise(p*38.)-.5)*d;
  let tears=(noise(p*124.)-.5)*(1.-smoothstep(.001,.006,foot));
  let strip=skin.strip.x;
  let seam=skin.strip.y;
  let edge=1.-smoothstep(.192,.59,p.y+.09*broad);
  let heat=smoothstep(.018,.45,dose);
  let tanFilm=smoothstep(.003,.055,dose);
  let pale=select(1.,.59,door);
  let amberArea=tanFilm*mix(.33,1.,smoothstep(.03,.24,dose));
  let warm=amberArea*sat(.86+1.84*broad+.99*patches+.75*strip+.23*grainy)*pale;
  let marks=tapeTrails(p,patches+.46*strip);
  // The large dark fields just aft of the hatch and side windows
  // in S69-21294 end on tape runs. Estimate their spans in strip widths.
  let band=atan2(p.x,p.z)*cmStrips/TAU;
  let period=band-6.*floor(band/6.+.5);
  let sides=abs(period+.24*strip);
  let change=.046*patches+.025*grainy+.012*tears;
  let width=max(.003,foot);
  let span0=1.-smoothstep(.159-width,.175+width,sides*.098+change);
  let level=p.y+change+.055*strip;
  let span1=smoothstep(.385-width,.394+width,level)*(1.-smoothstep(.67-width,.69+width,level));
  let field=span0*span1;
  let decay=heat*(.154+.58*edge+.41*marks+.135*(1.-smoothstep(.35,.79,p.y)));
  let loss=decay+.55*broad+.32*patches+.32*strip+.24*grainy+.145*tears;
  let carbon=heat*smoothstep(.62,.874,loss+.11*seam);
  let stain=max(heat*smoothstep(.43,.71,loss+.18*seam),field*.92*smoothstep(.062,.25,dose));
  let silver=vec3f(.919,.932,.947);
  let amber=vec3f(.996,.78,.367);
  let metal=mix(silver,amber,warm)*(1.+tanFilm*(.15*grainy+.14*tears+.235*strip))*skin.tone;
  let residue=mix(vec3f(.532,.366,.214),vec3f(.102,.082,.069),carbon);
  let albedo=mix(metal,residue*(1.+.42*grainy+.34*tears),stain);
  let rough=mix(skin.rough+.133*warm,.75+.107*grainy,stain);
  return ReturnedTape(albedo,rough,mix(.895-.127*warm,.036,stain),stain);
}

// One footprint on the real maps per reflection. Keep an unlit night
// hemisphere and the changing angular size of the body against black sky.
fn tapeView(ray:vec3f,w:f32)->vec3f{
  let lunar=g.geo.x==2.;
  let body=select(g.earth,g.moon,lunar);
  let black=vec3f(.0025,.0027,.0033);
  let q=max(.00001,body.w);
  let d=dot(ray,body.xyz);
  let edge=sqrt(max(0.,1.-q*q));
  let width=max(.00001,w*q+.5*w*w);
  let cover=smoothstep(edge-width,edge+width,d)*min(1.,sqr(q/w));
  if(cover<=0.){return black;}
  if(!lunar&&transferEarth()&&g.columns[10].y==11.){
    let h=earthRay(ray);
    let facing=max(.02,-dot(terrestrial(ray),h.normal));
    let footprint=w*h.scale/max(.11,facing);
    let earth=coastGlobe(h,facing,terrestrial(g.sun.xyz),footprint);
    return mix(black,earth,cover);
  }
  let chord=sqrt(max(0.,d*d-edge*edge));
  let reach=edge*edge/max(.0001,d+chord);
  let normal=normalize(ray*reach-body.xyz);
  let mu=dot(normal,g.sun.xyz);
  let facing=max(.02,-dot(ray,normal));
  let span=w*reach/(TAU*q*max(.11,facing));
  if(lunar){
    let level=log2(max(1.,span*f32(textureDimensions(moonMap).x)));
    let map=textureSampleLevel(moonMap,linearS,lunarUV(normal),level).r;
    let soil=vec3f(1.03,1.,.96)*(.028+.357*map*map+.074*map);
    let ground=lunarDirect(soil,sat(mu),facing,-ray,g.sun.xyz,1.);
    return mix(black,ground,cover);
  }
  let uv=globeUV(terrestrial(normal));
  let level=log2(max(1.,span*f32(textureDimensions(earthMap).x)));
  let land=textureSampleLevel(earthMap,linearS,uv,level).rgb;
  let cloud=textureSampleLevel(cloudMap,linearS,uv,level).r;
  let haze=vec3f(.051,.162,.365)*(.3+.7*pow5(1.-facing));
  let ground=mix(toLinear(land),vec3f(.79,.826,.881),cloud*cloud);
  let light=(ground+haze)*(.13+.96*sat(mu))*smoothstep(-.06,.048,mu)*g.daylight.z;
  return mix(black,light,cover);
}

// SP-214 pp. 184–185. The aluminium faces the Sun. Its anodised back
// has a softer reflection (AS11-40-5872/3). Work in the unrolled foil's
// coordinates so the marks and folds follow the same points on the reel.
fn collectorFinish(p:vec2f,obj:mat4x4f,normal:vec3f,tint:vec3f,px:f32,sun:bool)->LmFinish{
  let st=vec2f((p.x-.5)*.30,(1.-p.y)*1.4);
  let stamp=foilStamp(tint,p,px,sun);
  let bare=smoothstep(.38,.71,min(stamp.r,stamp.g));
  let rim=1.-smoothstep(.004-px,.005+px,.15-abs(st.x));
  let metal=bare*(1.-.91*rim);
  let crease=grain(vec2f(25.*st.x+3.6*st.y,3.8*st.y)).rg-.5;
  let pull=grain(vec2f(77.*st.x-11.2*st.y,24.*st.y)).rg-.5;
  var slope=crease*vec2f(.163,.083)+pull*vec2f(.052,.033)*(1.-smoothstep(.002,.008,px));
  let fine=1.-smoothstep(.0006,.003,px);
  if(fine>0.){
    let uv=vec2f(2.1*st.x-.23*st.y,st.y*.53);
    let level=log2(max(.001,px*f32(textureDimensions(detailMap).x)/.32));
    let fineFold=textureSampleLevel(detailMap,repeatS,uv/.32,lmFoilLayer,level);
    slope+=(fineFold.rg*2.-1.)*vec2f(.081,.056)*fine*step(.004,fineFold.g);
  }
  let axis=obj[2].xyz;
  let across=normalize(axis-normal*dot(normal,axis));
  let toward=cross(across,normal);
  let tilt=across*slope.x*select(-1.,1.,sun)+toward*slope.y;
  let n=normalize(normal+tilt*metal*select(.82,1.,sun));
  let aluminium=mix(stamp,vec3f(.817,.849,.899),bare);
  let base=mix(aluminium,vec3f(.805,.796,.764),rim*bare);
  let rough=mix(.62,select(.318,.213,sun)+.054*(1.-fine),metal);
  return LmFinish(n,base,rough,metal*select(.63,.872,sun),1.,.021,false,normal);
}

// The plaque on the front leg, brushed stainless steel bent round the strut.
// The engraving is NASA's artwork in the blue channel of foil.webp.
fn plaque(p:vec3f,obj:mat4x4f,n0:vec3f,px:f32)->LmFinish{
  var o:LmFinish;
  // The mesh is drawn flat in x, so x is R sin(angle).
  let st=vec2f(asin(clamp(p.x/plaqueArc.z,-1.,1.))*plaqueArc.z/plaqueArc.w+.5,0.);
  let down=dot(p-vec3f(0.,plaqueArc.x,plaqueArc.y),vec3f(0.,-.8573,.5148));
  let uv=vec2f(st.x,.5+down/plaqueRise);
  let front=step(0.,(vec4f(n0,0.)*obj).z);
  var ink=0.;
  if(all(abs(uv-.5)<vec2f(.5))){
    let level=log2(max(px*f32(textureDimensions(detailMap).x)/plaqueArc.w,.001));
    ink=textureSampleLevel(detailMap,repeatS,vec2f(uv.x,uv.y*plaqueRows),lmFoilLayer,min(level,5.)).b*front;
  }
  let brushed=grain(vec2f(p.x*61.,down*4100.)).xy-.5;
  let near=1.-smoothstep(.0006,.003,px);
  o.n=normalize(n0+(obj*vec4f(0.,brushed.x*.05*near,0.,0.)).xyz);
  // Brushed steel scatters so widely that it reads as satin grey.
  o.color=mix(vec3f(.85,.835,.82)*(1.+.08*brushed.y*near),vec3f(.05,.048,.05),ink);
  o.rough=.5;o.metallic=.25*(1.-ink);o.spec=.04;
  return o;
}

const foldShade=.62; // light left on the inside of a crease in the suit, judged by eye
@diagnostic(off,derivative_uniformity)
@fragment fn shade(in:Varyings,@builtin(front_facing) front:bool)->@location(0) vec4f{
  let p=in.local;
  let pos=in.pos;
  let k=i32(round(in.base.w*255.));
  if(!localMoon&&k>=capeFinish.x&&k<=capeFinish.y){return capeSurface(in,k);}
  var color=in.base.rgb;
  var n=normalize(in.nor);
  let view=g.eye.xyz-pos;
  let dist=length(view);
  let v=view/dist;
  let px=dist*g.forward.w*2./g.screen.y;
  // Measure the covered patch before neighbouring pixels can take
  // different material branches. Both axes are in local mesh metres.
  let filmSpan=max(length(dpdx(p)),length(dpdy(p)));
  // In the generic pipeline a centimetre fragment shares the ground
  // material. Its UV height and the soil shadow must survive that path.
  if(!launchSite&&!localMoon&&!cabinOnly&&k==19&&g.geo.x==3.){return lit(lunarGround(in));}
  let belt=select(0.,smoothstep(562.,964.,length(pos.xz)),!localMoon&&k==19);
  if(!localMoon&&!launchSite&&!cabinOnly&&(k==43||belt>=1.)){
    return lit(vec4f(lunarSurface(pos,v,px),min(60000.,dot(-view,g.forward.xyz))));
  }
  // Parachutes, canopy.wgsl.
  if(!localMoon&&!launchSite&&!cabinOnly&&!noCanopy&&(k==11||k==18)){return canopyCloth(in,k,v,dist);}
  let l=g.sun.xyz;
  let h=normalize(v+l);
  let scene=select(select(select(g.geo.x,6.,cabinOnly),select(0.,5.,g.geo.x==5.),launchSite),3.,localMoon);
  let air=select(earthLight(),0.,localMoon||cabinOnly);
  let indoor=select(in.indoor.w,0.,openAir);
  var metallic=0.;
  var rough=.57;
  var emit=vec3f(0.);
  var ao=in.prop.x;
  var spec=.034;
  var transmitted=0.;
  var tape=0.;
  var head:HeadFinish;
  var wetness=0.;
  if(!localMoon&&!launchSite&&k>=160&&k<=164){
    let gear=recoveryGear(k,color,n,p,in.uv,px);
    color=gear.color;n=gear.n;rough=gear.rough;ao*=gear.ao;wetness=gear.wet;
  }else if(!localMoon&&(k==13||k==14||k==15)){
    color=saturn(color,k,p,px,in.prop.z);
    rough=mix(.524,.86,sat(in.prop.z));
  }else if(k==1||k==2||k==3||k==20||k==21){
    metallic=.76;
    rough=.352;
    if(k==1&&objects[in.instance].more.y>0.){
      if(dot(n,v)<0.){n=-n;}
      rough=.364;metallic=.81;
    }
    if(k==2){rough=.166;metallic=.91;}
    if(!localMoon&&k==21){
      let panel=fract(atan2(p.x,p.z)*4.456);
      let s=grain(p.xz*77.+p.y*42.).xyz-.5;
      rough=.437;
      n=normalize(n+(s*.04+vec3f(fract(panel*4.)*.015)));
      ao*=.93+.09*panel-.23*step(panel,.024);
    }
  }else if(k==4){
    rough=.92;spec=.015;
  }else if(k==5){
    let v1=grain(p.xy*3.2+p.z*3.71).x;
    ao*=.88+.19*v1;
    rough=.69;
  }else if(k==6||k==7){
    emit=toLinear(color)*select(3.4,select(1.2,.21,air>.95&&dist>19.),k==7);
  }else if(k==8){
    rough=.123;metallic=.865;
    if(color.r>.8){
      // LEVA outer ellipsoid. Compute optical normals analytically so
      // reflections remain continuous across the Sculta tessellation.
      let axes=vec3f(.153,.162,.175);
      let localNormal=(p-vec3f(0.,.162,.021))/(axes*axes);
      n=normalize((objects[in.instance].world*vec4f(localNormal,0.)).xyz);
      let rv=reflect(-v,n);
      let eye=pow5(1.-abs(dot(n,v)));
      // TN D-8093 table V. Visible rho_o=.28 at the gold visor. The ground in
      // it is a warm grey, hardly yellow, in AS11-40-5903, which sets the
      // balance of the three channels.
      // Interior interfaces return about .0044 after two transmissions.
      let goldReflect=vec3f(.355,.275,.2);
      color=vec3f(.8,.68,.55);
      let terrain=1.-smoothstep(-.052,.042,rv.y);
      let gold=vec3f(.96,.76,.5);
      emit=gold*(.012+.122*terrain+.126*eye);
      if(in.prop.y>=201.&&g.env.w>0.){
        let idx=i32(in.prop.y)-201;
        let image=textureSampleLevel(envMap,linearS,rv*vec3f(1.,1.,-1.),idx,0.).rgb;
        let coating=goldReflect+(1.-goldReflect)*eye;
        // Reverse path from the shaded face passes all three layers twice.
        emit=image*coating+vec3f(.045,.029,.017)*sqr(.19*.63*.92);
      }
      metallic=.995;rough=.081;
    }
  }else if(k==104){
    // Chromel-R. The wire cloth has broad crushed folds and a finer
    // woven highlight. Both remain attached to the unstretched pattern.
    let fold=crinkle(p*27.3+3.7);
    let crease=crinkle(p*67.+fold.xyz*.058);
    let near=1.-smoothstep(.0007,.0038,filmSpan);
    let weave=1.-smoothstep(.00023,.00068,filmSpan);
    let uv=(p.xy+p.z*vec2f(.83,-.55))*877.;
    let yarn=sin(6.2831853*uv);
    let relief=fold.xyz*.136+crease.xyz*(.149*near)+vec3f(yarn,yarn.x*yarn.y)*(.076*weave);
    let grainNormal=(objects[in.instance].world*vec4f(relief,0.)).xyz;
    n=normalize(n+grainNormal-n*dot(grainNormal,n));
    rough=.64-.09*near-.051*weave*yarn.x*yarn.y;
    metallic=.32;
    ao*=.9+.32*fold.w+.29*near*crease.w+.05*weave*yarn.y;
  }else if(k==67||k==68||k==69){
    let fold=crinkle(p*19.26+6.2);
    let purl=crinkle(p*73.+fold.xyz*.052);
    let near=1.-smoothstep(.0011,.005,px);
    let warp=grain((p.xy+p.z*vec2f(.2,1.07))*869.).xyz-.5;
    let micro=warp*(1.-smoothstep(.00037,.00151,px));
    let grainNormal=(objects[in.instance].world*vec4f(
      fold.xyz*select(.061,.134,k==67)+purl.xyz*.082*near+micro*.153,0.)).xyz;
    n=normalize(n+grainNormal-n*dot(grainNormal,n));
    rough=.787;
    ao*=.89+.177*fold.w+.161*purl.w+.11*micro.x;
  }else if(k>=63&&k<=66){
    let glove=gloveFinish(k,p,px,n,color,in.prop,in.uv.y);
    n=glove.normal;color=glove.color;rough=glove.roughness;metallic=glove.metal;
  }else if(k==12||k==10||k==17){
    let weave=grain(p.xy*358.+p.z*316.).xyz-.5;
    n=normalize(n+.097*weave);
    ao*=.968+.084*weave.y;
    let inFold=k==17&&in.prop.y<= -10.&&!front;
    // The light of a room is baked for the outside of the cloth, angle included. Turned round, the
    // normal took nearly all of it away, and the inside of a crease in white cloth came out black.
    if(inFold&&indoor>0.){ao*=foldShade;}
    else if(select(dot(n,v)<0.,inFold,k==17&&in.prop.y<= -10.)){n=-n;}
    if(k==10){
      color=textureSampleLevel(flags,linearS,clamp(in.uv,vec2f(.003),vec2f(.997)),clamp(log2(px*368.),0.,5.)).rgb;
      transmitted=.24;
    }
    if(k==17&&in.prop.y<= -10.){
      color=stitchedBeta(color,in.uv,-10.-in.prop.y,px);
      rough=.89;spec=.023;
      var steel=vec3f(-1.);
      if(in.prop.y==-10.){steel=steelPatch(in.uv);}
      if(steel.x>0.){
        // Woven steel holds its creases: broad soft facets, and thin lines between them, most of
        // them up and down, that catch the light. Close to, the weave glints.
        let near=1.-smoothstep(.0007,.0038,filmSpan);
        let bent=steel.yz+.016*(vec2f(noise(vec3f(steel.yz*24.,1.)),noise(vec3f(steel.yz*24.,8.)))-.5);
        let fold=crinkle(vec3f(bent*vec2f(41.,19.),3.7));
        let crease=crinkle(vec3f(bent*vec2f(97.,88.)+fold.xy*.7,1.3));
        let line=1.-smoothstep(0.,.1,abs(noise(vec3f(bent*vec2f(58.,25.),5.))-.5));
        let glint=grain(steel.yz*1500.).x-.5;
        color*=.8+.42*noise(vec3f(bent*vec2f(23.,12.),9.))+.17*line+.14*near*crease.x+.3*glint*(1.-smoothstep(.0004,.0016,filmSpan));
        let relief=fold.xyz*vec3f(.3,.24,.2)+crease.xyz*(.26*near);
        let turned=(objects[in.instance].world*vec4f(relief,0.)).xyz;
        n=normalize(n+turned-n*dot(turned,n));
        rough=.5;metallic=.3;
        ao*=.86+.4*fold.w+.3*near*crease.w;
      }
    }
    if(k==17&&in.prop.y>0.){
      color=national(color,vec2f(.5+(in.uv.x-.70)*4.9,(in.uv.y-.124)*5.94),px*7.);
    }
    if(k==17&&in.prop.y> -10.){
      let t=in.uv;
      let seam=abs(fract(t.x*2.+.5)-.5);
      ao*=1.-.18*(1.-smoothstep(.005,.018,seam));
      ao*=.88+.22*noise(p*57.);
    }
    if(k==10){
      // Nylon returns and the sewn tunnel along the 61 in edge. Keep
      // the needle pitch and the smaller creases fixed to the yarns
      // as the cloth unrolls. In-plane measurements are in metres.
      let uv=in.uv*vec2f(1.5494,.83);
      let edge=min(uv.x,1.5494-uv.x);
      let fly=.83-uv.y;
      let sleeve=1.-smoothstep(.033,.038,uv.y);
      let hem=max(sleeve,1.-smoothstep(.010,.014,min(edge,fly)));
      ao*=seamThread(.007-edge,uv.y,px)*seamThread(.007-fly,uv.x,px)*
          seamThread(.031-uv.y,uv.x,px);
      let press=grain(uv*vec2f(16.,9.));
      let roll=grain(uv*vec2f(5.,31.)+press.xy*.44);
      let crease=grain(uv*vec2f(61.,44.)+roll.yz*.52);
      let relief=(press.xyz-.5)*.26+(roll.xyz-.5)*.21+
        (crease.xyz-.5)*(.12*(1.-smoothstep(.003,.014,px)));
      let axis=(objects[in.instance].world*vec4f(relief,0.)).xyz;
      n=normalize(n+axis*(1.-smoothstep(.009,.036,px)));
      ao*=1.-.072*hem-.086*abs(roll.w-.5);
      transmitted*=1.-.52*hem;
    }
    rough=select(.87,.721,k==10);
  }else if(!localMoon&&k==54){
    let dir=normalize(in.base.rgb*2.-1.);
    let strip=abs(sin(atan2(dir.x,dir.z)*8.))*.125*length(dir.xz);
    let joint=select(patchSeam(dir),strip,in.prop.y>.5);
    let stitch=max(.002,min(.081,px*1.6));
    let band=1.-smoothstep(.019-stitch,.025+stitch,joint);
    let cord=1.-smoothstep(.001-stitch,.006+stitch,abs(joint-.021));
    let rim=1.-smoothstep(.011,.038,1.-abs(dir.y));
    let fan=smoothstep(.793,.985,dot(dir,vec3f(0.,-.746,-.661)));
    let weave=grain(in.uv*vec2f(559.,279.)).xyz-.5;
    n=normalize(n+.071*weave);
    let dye=mix(vec3f(.997,.967,.828),vec3f(.845,.626,.297),.637*band+.28*cord);
    color=mix(dye,vec3f(.676,.483,.279),sat(fan+.47*rim))*(1.+weave*.059);
    ao*=1.-.125*band-.048*cord;
    rough=.504;
    transmitted=.45;
  }else if(!crewGear&&(k==61)){
    // Corner cubes return light along its incident path. The 38 mm
    // apertures usually read dark, with a flash near the solar disc.
    let front=smoothstep(.6,.96,dot(n,v));
    let retro=front*smoothstep(.999968,.999994,dot(v,l));
    color=color*(.176+.104*(1.-front));
    rough=.143;
    spec=.035;
    emit=vec3f(2.4,2.36,2.27)*retro*g.sun.w*shadow(in.light,sat(dot(n,l)));
  }else if(!crewGear&&(k==50)){
    // 10072, a fine-grained high-K ilmenite basalt. p is the original
    // rock frame in metres through pickup, inspection, fall and stowage.
    let fine=1.-smoothstep(.00009,.00053,px);
    let stone=p*1000.;
    let low=crinkle(stone*.251);
    let micro=crinkle(stone*1.181+low.xyz*.173);
    let crystal=crinkle(stone*5.62+1.35*low.w);
    let grains=noise(stone*7.14+crystal.xyz*.416);
    let grains2=noise(vec3f(stone.xy*6.43,stone.z*10.32)+.43);
    let inclusions=smoothstep(.604,.92,grains);
    let glass=1.-smoothstep(.159,.337,grains2);
    let void=noise(stone*.989+low.xyz*.173);
    let porosity=1.-smoothstep(.097,.293,void);
    let delta=low.xyz*.15+micro.xyz*.262+crystal.xyz*.363*fine;
    let obj=objects[in.instance].world;
    let bump=(obj*vec4f(delta,0.)).xyz;
    let radial=normalize((obj*vec4f(p*vec3f(1.,2.1,.81),0.)).xyz);
    let inner=smoothstep(-.67,.57,dot(n,radial));
    n=normalize(n+bump-n*dot(n,bump));
    let dark=vec3f(.345,.319,.301);
    let matrix=mix(vec3f(.435,.423,.409),vec3f(.562,.559,.55),fbm(stone*.61));
    let minerals=mix(mix(dark,vec3f(.911,.91,.888),inclusions),vec3f(.192,.187,.182),glass);
    color=mix(matrix,minerals,fine*.768);
    color+=.064*(grains2-.5)+.084*low.w;
    ao*=mix(.241,1.,inner)*(.796+micro.w*.43)*mix(1.,.061,porosity);
    rough=.712-.437*glass*fine;
    spec=.018+.19*glass;
  }else if(!crewGear&&(k==51)){
    // Milky Teflon sheet, with a bound seam at each corner.
    if(dot(n,v)<0.){n=-n;}
    let flank=crinkle(p*125.);
    let wrinkle=crinkle(p*38.+flank.w*.295);
    let fold=(objects[in.instance].world*vec4f(wrinkle.xyz*.211+flank.xyz*.112,0.)).xyz;
    n=normalize(n+fold-n*dot(fold,n));
    let u=fract(in.uv.x*2.);
    let seams=1.-smoothstep(.002,.022,min(min(u,1.-u),abs(u-8./14.)));
    ao*=.827+.373*wrinkle.w+.076*seams;
    rough=.386;
    transmitted=.43;
    spec=.074;
  }else if(!crewGear&&(k==9||k==19||k==25)){
    rough=.91;spec=.016;
    var detail:vec4f;
    if(k==9){
      let m=objects[in.instance].world;
      let basis=mat3x3f(m[0].xyz,m[1].xyz,m[2].xyz);
      let concrete=groundTex(p,transpose(basis)*n,px);
      detail=vec4f(basis*concrete.xyz,concrete.w);
    }
    else if(k==25){detail=rockFace(pos,n,px);}
    else{detail=lunarSoil(pos,px,v,false,n,0.).surface;}
    ao*=detail.w;
    n=normalize(n+detail.xyz*select(.54,.89,k==25||k==19));
    if(k==19||k==25){
      ao*=.93+.14*noise(pos*.446);
      if(k==25){ao*=.53+.5*smoothstep(-.26,.15,p.y);}
    }
  }else if(!localMoon&&k==16){
    let c=.77+.59*noise(p*19.);
    let info=objects[in.instance].more;
    var damage=in.prop.z;
    if(info.y<0.){
      let sample=heatProfile(p.xz,u32(info.x));
      emit=sample.xyz;
      damage=sample.w;
    }else if(g.effects.x>0.&&g.fire.w==0.){
      // Single-column saves have no lateral history.
      emit=g.fire.xyz;
    }
    let charred=vec3f(.131,.108,.095)*(.76+1.16*fbm(p*7.8));
    color=c*mix(color,charred,damage);
    n=normalize(n+(grain(p.xz*130.).xyz-.5)*.183*damage);
    rough=.85;
  }else if(k==26){
    color=decal(color,11.,vec2f((p.x+.114)/.073+.5,(.487-p.y)/.074),px*12.);
  }else if(k==27){
    color=national(color,vec2f(.5-p.x/.167,(.872-p.y)/.100),px*8.);
  }else if(!crewGear&&(k==100)){
    // Aluminium thermal-control paint on the lunar data camera.
    // Scattering in the binder softens the reflection of the black sky.
    rough=.422;metallic=.319;
  }else if(!crewGear&&(k==101)){
    color=decal(color,54.,vec2f(.5-p.x/.063,.5-(p.z+.004)/.046),px*21.);
  }else if(!crewGear&&(k==102)){
    // A coated front element over the dark entrance pupil. The
    // reflection moves with the convex surface, the iris stays behind it.
    let axis=normalize(objects[in.instance].world[2].xyz);
    let slope=vec2f(dot(v,objects[in.instance].world[0].xyz),dot(v,objects[in.instance].world[1].xyz));
    let radius=length(p.xy-slope*.012/max(.22,dot(v,axis)));
    let blur=max(filmSpan,.00038);
    let ring=1.-smoothstep(.00043,.00064+blur,abs(radius-.018));
    let iris=smoothstep(.009-blur,.009+blur,radius);
    color=mix(vec3f(.027,.029,.032),color,.54*iris+.46*ring);
    metallic=.102;rough=.108;spec=.036;
  }else if(!crewGear&&(k==103)){
    color=decal(color,52.,vec2f(.5-p.x/.03,.5-(p.y-.019)/.01),px*43.);
  }else if(k==73){
    color=decal(color,55.,vec2f(.5-p.x/.164,(.2825-p.z)/.061),px*8.);
  }else if(k==74){
    color=decal(color,56.,vec2f(.5+(p.x-.054)/.043,.5-(p.y-.352)/.031),px*24.);
  }else if(k==75){
    color=decal(color,57.,vec2f(.5-(p.x+.056)/.039,.5-(p.z-.256)/.039),px*25.);
    metallic=.62;rough=.34;
  }else if(k==76){
    color=decal(color,58.,vec2f(.5-p.x/.164,.5+(p.z-.252)/.061),px*8.);
  }else if(k==77){
    color=decal(color,11.,vec2f(.5-p.x/.092,(.697-p.y)/.091),px*10.);
  }else if(k==78){
    color=decal(color,59.+in.prop.y,vec2f(.5+(p.y-.414)/.063,.5+(p.x+.056)/.022),px*18.);
  }else if(!crewGear&&(k==44)){
    color=decal(color,in.prop.y,vec2f(.5-p.z,.5-p.y),px*2.65);
    rough=.723;
  }else if(!crewGear&&(k==29)){
    color=decal(color,in.prop.y,vec2f(.5-p.z,.5-p.y),px*2.9);
    rough=.48;
  }else if(!crewGear&&(k==35||k==45)){
    let uv=select(vec2f(.5+p.x/2.12,.5-p.y/.92),vec2f(.5+p.x/1.56,(.195-p.y)/.89),k==45);
    // Mobile uses a smaller console texture. Base the mip on the actual
    // lettering density so a close view keeps the finest readable strokes.
    let density=f32(textureDimensions(panelMap).x)/select(2.12,1.56,k==45);
    color=textureSampleLevel(panelMap,linearS,uv,max(0.,log2(px*density*.84))).rgb;
    let text=smoothstep(.59,.94,color.g);
    emit=text*vec3f(.36,.389,.284)*g.systems.x;
    rough=.68;
  }else if(!crewGear&&(k==46)){
    color=lmTape(p.xy,in.prop.y,in.prop.z,px);
    rough=.393;
    emit=toLinear(color)*.32*g.systems.x;
  }else if(!crewGear&&(k==47||k==48)){
    rough=.43;
    emit=vec3f(.396,.305,.149)*select(.66,1.,k==47);
  }else if(!crewGear&&(k==49)){
    color=vec3f(.031,.153,.185);
    emit=vec3f(.13,3.42,7.6)*in.prop.y;
    rough=.163;
  }else if(!crewGear&&(k==36)){
    color=fdai(p,in.prop.y,in.prop.z,in.prop.x,px);
    ao=1.;
    rough=.292;
    emit=toLinear(color)*.36*g.systems.x;
  }else if(!crewGear&&(k==79)){
    emit=litLens(p.xy,in.prop.x,in.prop.z,in.prop.y,px,&color);
    ao=1.;
    rough=.3;
  }else if(!crewGear&&(k==37)){
    let digit=electrodes(p.xy/vec2f(.006,.008),u32(in.prop.y),px);
    color=vec3f(.055,.094,.079);
    emit=vec3f(.294,1.88,.857)*digit*in.prop.x;
    rough=.314;
  }else if(!crewGear&&(k==40)){
    color=vec3f(.115,.14,.135);
    emit=vec3f(3.61,1.176,.136)*in.prop.y;
    rough=.297;
  }else if(!crewGear&&(k==52)){
    let pores=grain(p.xy*560.+p.z*443.);
    rough=.68+.07*pores.y;
    color*=vec3f(.86,.87,.93)*(.97+.063*pores.y); // to the skin of the faces (models/heads.json)
    color*=mix(vec3f(1.),vec3f(.74,.65,.596),in.prop.y);
    n=normalize(n+.035*(pores.xyz-.5));
  }else if(!crewGear&&(k==42)){
    // Skin too far off for a head of its own: the swimmers' hands.
    let fine=grain(p.xy*638.);
    rough=.6+fine.x*.081;
  }else if(faces&&isHead(k)){
    head=headFinish(p,n,pos,in.uv,objects[in.instance].world,v,in.base,k,in.prop.z,px,front);
    n=head.normal;rough=head.rough;spec=head.spec;
  }else if(!crewGear&&(k>=30&&k<=33)){
    let uv=vec2f(pos.x+.761*pos.z,pos.y+.54*pos.z);
    let patina=grain(uv*16.).xyz-.5;
    let scratches=grain(uv*vec2f(49.,511.)).xy-.5;
    let fade=1.-smoothstep(.0008,.005,px);
    rough=.442+.16*patina.z;
    ao*=.963+.082*patina.x+.071*scratches.y*fade;
    n=normalize(n+.032*patina+vec3f(.014,.035,.014)*scratches.yxx*fade);
    if(k==31){
      rough=.884;
      let rib=sin(972.*pos.z)*fade;
      n=normalize(n+vec3f(.02*patina.x,0.,.123*rib));
      ao*=.979+.062*rib;
    }
    if(k==32 && fract((p.x+.71*p.z)/.187)<.48){color=vec3f(.109,.095,.085);}
    if(k==33){
      let rib=sin(257.*p.y)*(.86-.86*smoothstep(.002,.01,px));
      n=normalize(n+vec3f(0.,.455*rib,0.));
      ao*=.895+.115*rib;
    }
  }
  if(k>=madeFirst&&k<=madeLast){
    // Curvature of the drawn surface, positive on an outside edge. The four pixels
    // of a quad come from one triangle, so all of them take this branch or none.
    var bend=0.;
    if(!plainFinish&&!leanFinish&&!inEagle&&madeWears(k)){bend=(dot(dpdx(n),dpdx(pos))+dot(dpdy(n),dpdy(pos)))/max(1.e-10,dot(dpdx(pos),dpdx(pos))+dot(dpdy(pos),dpdy(pos)));}
    let made=madeFinish(k,p,in.instance,n,color,filmSpan,bend,h);
    n=made.n;color=made.color;rough=made.rough;metallic=made.metallic;spec=made.spec;ao*=made.ao;
  }
  var film=false;var filmBase=n;var filmTint=vec3f(0.);
  if(!crewGear&&(k==95)){
    // Docking and tracking lamps: clear lenses, dark once Eagle is down.
    rough=.12;spec=.05;
    emit=select(toLinear(color)*2.,vec3f(0.),scene==3.);
    color*=select(1.,.42,scene==3.);
  }
  if(!crewGear&&(k==98)){
    if(dot(n,v)<0.){n=-n;}
    let metal=collectorFinish(in.uv,objects[in.instance].world,n,color,px/max(.31,dot(n,v)),front);
    n=metal.n;color=metal.color;rough=metal.rough;metallic=metal.metallic;spec=metal.spec;
  }
  if(!crewGear&&(k==96)){
    let lm=plaque(p,objects[in.instance].world,n,px);
    n=lm.n;color=lm.color;rough=lm.rough;metallic=lm.metallic;spec=lm.spec;
  }
  if(!crewGear&&(k==3||k==94||k==97||k==99||(k>=90&&k<=93))){
    // Four individual pieces of film on the four footpads.
    let foilPoint=select(p,p+in.prop.y*vec3f(.19,.087,.35),k==99);
    let lm=eagleFinish(k,foilPoint,objects[in.instance].world,n,color,px,filmSpan);
    n=lm.n;color=lm.color;rough=lm.rough;metallic=lm.metallic;spec=lm.spec;ao*=lm.ao;
    film=lm.film;filmBase=lm.base;filmTint=lm.color;
  }
  // The outside of the closed door and frame carries its own runs of
  // tape. Keep the lining, glass, handles, hinges, seals and caps intact.
  let door=in.prop.y==81.&&p.z>.025&&(k==12||k==madeEnamel||k==0||k==5);
  if(!localMoon&&(k==20||door)){
    let foot=px/max(.22,abs(dot(n,v)));
    let obj=objects[in.instance];
    let skin=silverTape(p,obj.world,normalize(in.nor),foot,door);
    tape=1.;n=skin.normal;
    color=vec3f(.919,.932,.947)*skin.tone;
    rough=skin.rough;metallic=.895;
    if(in.prop.z>0.){
      // The closed mount is tilted −28.8 degrees in launcher.ts.
      let frame=vec3f(p.x,1.125+.876307*p.y+.481754*p.z,1.521-.481754*p.y+.876307*p.z);
      let hull=select(p,frame,door);
      let dose=tapeLoad(hull,obj.more,in.prop.z);
      let burnt=returnedTape(hull,skin,dose,foot,door);
      color=burnt.albedo;rough=burnt.rough;metallic=burnt.metal;
      tape=1.-burnt.scar;
      let ripple=(grain(hull.xz*38.+hull.y*5.).xyz-.5)*.163;
      let warp=smoothstep(.004,.105,dose)*(1.-smoothstep(.002,.023,foot));
      n=normalize(mix(n,in.nor,burnt.scar*.77)+ripple*warp);
    }
  }
  if(!localMoon&&in.prop.y==82.&&p.y>.306&&p.y<.352){
    emit+=in.prop.z*vec3f(16.,15.1,14.2);
  }
  // Residue moves with each specific glove, leg, boot and tool. Limit
  // the high frequency grit to the camera's available sample spacing.
  let sewn=k==17&&in.prop.y<=-10.;
  var padSoil=0.;
  let deposit=select(objects[in.instance].props.w,in.prop.z,sewn);
  if(deposit>0.){
    let zone=i32(deposit);
    let depth=fract(deposit);
    let clump=noise(p*47.+vec3f(11.,5.,29.));
    let streak=noise(p*vec3f(114.,58.,126.));
    let grit=(noise(p*636.)-.5)*(1.-smoothstep(.0007,.003,px));
    var capture=.54+.45*abs(n.y);
    if(zone==1){capture=1.-.88*smoothstep(.013,.319,p.y+.06*(.5-clump));}
    if(zone==2){capture=.03+.97*smoothstep(.187,.74,select(-p.y,.805*in.uv.y,sewn)+.135*(clump-.5));}
    if(zone==3){capture=.15+.85*smoothstep(.023,.146,-p.y);}
    if(zone==5){capture=.235+1.38*max(0.,n.y);}
    let layer=sat(capture*depth*(.32+.85*clump+.58*streak+.9*grit));
    color=mix(color,vec3f(.316,.304,.293)*(.68+.63*streak+.25*grit),layer);
    if(k==99){padSoil=layer;}
    rough=mix(rough,.92,layer);
    metallic*=1.-layer;
    spec=mix(spec,.016,layer);
  }
  // How far the normal turns across this pixel. A mirror smears its picture
  // over twice that, so a crease is drawn no sharper than the pixels allow.
  let turn=length(fwidth(n));
  let mirrored=k==8&&in.prop.y>=201.&&g.env.w>0.;
  if(film||k==98||tape>0.){rough=pow(sqr(sqr(rough))+sqr(min(turn,.5)*mix(1.,.72,tape)),.25);}
  var albedo=toLinear(color);
  if(faces&&isHead(k)){albedo=head.albedo;}
  let nl=sat(dot(n,l));let nv=max(.01,abs(dot(n,v)));
  if(film){
    // The light crosses the Kapton twice, by a longer way at a slant.
    let slant=inverseSqrt(1.-(1.-nv*nv)/(kaptonIndex*kaptonIndex));
    albedo=pow(filmTint,vec3f(slant));
  }
  var matte=Matte(n,vec3f(1.));
  if(faces&&k==headSkin){matte=Matte(head.broad,poreShows);}
  // Deep inside a room none of the light from outside is needed.
  if(!openAir&&(cabinOnly||indoor>=1.)){
    let f0=mix(vec3f(spec),albedo,metallic);
    var room=roomShade(in,n,matte,v,k,scene,(1.-metallic)*(1.-f0)*albedo,f0,rough);
    if(faces&&isHead(k)){room[0]*=browShade(p,normalize(in.nor),in.toward/max(.01,in.indoor.w),objects[in.instance].world,in.base);}
    if(k==7&&scene!=5.){emit*=g.systems.y;}
    veil=room[0]*ao;
    return lit(vec4f(veil+room[1]*ao+emit,min(60000.,dot(-view,g.forward.xyz))));
  }
  let nh=sat(dot(n,h));let vh=sat(dot(v,h));
  let rr=sqr(rough*rough);
  var D=rr/max(.00001,sqr(nh*nh*(rr-1.)+1.));
  if(film||tape>0.){
    let hr=sqr(sqr(filmHazeWidth));
    D=mix(D,hr/max(.00001,sqr(nh*nh*(hr-1.)+1.)),select(.13*tape,filmHaze,film));
  }
  if(faces&&isHead(k)){
    let hr=sqr(sqr(head.gloss));
    D=mix(D,hr/max(.00001,sqr(nh*nh*(hr-1.)+1.)),head.sheen);
  }
  // Film returns sunlight only near the glint. Elsewhere it needs no shadow.
  var sunlit=0.;
  if(indoor<1.&&(!film||D*nl>filmGlintFloor||k==99)){
    sunlit=shadow(in.light,nl);
    if(!launchSite&&g.regolith.x+g.regolith.y>0.){sunlit*=grainTransmission(in.pos);}
  }
  let cloudsInView=air>.0001&&g.env.w>=0.&&indoor<1.;
  if(cloudsInView){sunlit*=mix(1.,weatherScreen(in.clip.xy/g.screen.xy,2).g,earthLight());}
  let f0=mix(vec3f(spec),albedo,metallic);
  var f=f0+(1.-f0)*pow5(1.-vh);
  if(film){f=kaptonFilm(albedo,vh);}
  let kG=sqr(rough+1.)/8.;
  let vis=.25/max(.002,mix(nl,1.,kG)*mix(nv,1.,kG));
  let brdf=f*D*vis;
  let diffuse=(1.-metallic)*(1.-f)*albedo;
  let sunColor=vec3f(1.53,1.455,1.372)*g.sun.w*g.beam.xyz*g.daylight.y;
  var radiance=sunColor*((diffuse+brdf*min(1.,nl*25.))*nl*sunlit+transmitted*diffuse*max(0.,-dot(n,l)));
  if(!crewGear&&(k==19||k==25)){
    radiance=lunarDirect(albedo,nl,nv,v,l,sunlit);
  }
  if(faces&&isHead(k)){
    var around=1.;
    if(k==headSkin&&indoor<1.&&dot(head.soft,l)<skinTurns){around=shadow((g.lightVP*vec4f(in.pos+head.soft*skinClear.x+l*skinClear.y,1.)).xyz,1.);}
    radiance+=sunColor*headScatter(head,k,l,v,nl,sunlit,around);
  }
  let direct=radiance.g;
  var hemi=mix(vec3f(.063,.051,.045),vec3f(.009,.013,.018),n.y*.5+.5);
  if(scene==2.||scene==3.){hemi=lunarFill(n);}
  if(scene<=1.||scene==4.){
    hemi+=vec3f(.011,.058,.129)*sat(dot(n,g.earth.xyz))*sqr(g.earth.w)*g.daylight.w;
  }
  if(scene==2.){hemi+=vec3f(.032,.039,.055)*(1.-g.sun.w)*(.72+.28*n.z);}
  hemi+=eclipseEarthlight(n);
  if(scene==3.){
    // A low, raking contribution from the surrounding sunlit mare,
    // including the side light that reveals small relief in LM shadow.
    let bounce=normalize(vec3f(.72,.19,.667));
    let horizon=sat(dot(n,bounce));
    hemi+=vec3f(.059,.055,.051)*(1.-n.y)+vec3f(.035,.032,.028)*horizon;
    // White cloth in its own shade is as bright as the sunlit ground beside
    // it (AS11-40-5869, 5903): ground seen down-sun returns far more light
    // than the same ground seen across it, which the fill above leaves out.
    // The face behind a raised visor stands in that same light.
    if(k==12||k==17||(k>=67&&k<=69)||(faces&&isHead(k))){hemi*=clothFill;}
    if(k==19||k==25){
      hemi=lunarBounce(horizon,n.y);
    }
  }
  var skyIrradiance=mix(vec3f(.035,.033,.039),vec3f(.093,.148,.247),n.y*.5+.5);
  if(scene<=1.||scene==5.){
    // Isotropic sky and ground view factors for the unoccluded normal.
    // Diffuse light is the measured horizontal component, with an
    // estimated spectrum. Ground reflects 16% of global horizontal.
    let sky=vec3f(.799,.959,1.29)*g.daylight.x;
    let ground=vec3f(.16,.151,.13)*(g.daylight.x+g.beam.xyz*sat(g.sun.y));
    skyIrradiance=mix(ground,sky,n.y*.5+.5)*g.daylight.y*1.32;
  }
  // Diffuse fill and two reflection strips for the isolated study view.
  if(scene==8.){
    hemi=vec3f(.21,.244,.28)*(.88+.21*dot(n,g.up.xyz));
    let right=dot(reflect(-v,n),g.right.xyz);
    let strip=exp(-sqr((right-.714)*4.))+exp(-sqr((right+.46)*8.));
    radiance+=.67*strip*f*metallic+.125*albedo*pow5(1.-nv);
  }
  let ambient=mix(hemi,skyIrradiance,air);
  veil=ambient*(diffuse+select(albedo*metallic*.162,vec3f(0.),film||mirrored));
  radiance+=veil;
  if(scene==4.&&g.geo.y<18500.){
    let grazing=max(0.,dot(n,normalize(vec3f(g.sun.x,.37,g.sun.z))));
    let twilight=mix(vec3f(.032,.033,.051),vec3f(.216,.264,.356),n.y*.5+.5);
    let sky=twilight+vec3f(.292,.137,.083)*grazing;
    let indirectlyLit=(diffuse+albedo*metallic*.143)*sky;
    let scatter=diffuse*transmitted*vec3f(.239,.182,.16)*(.31+.69*grazing);
    radiance=mix(indirectlyLit+scatter,radiance,smoothstep(6860.,18500.,g.geo.y));
    veil=mix(indirectlyLit,veil,smoothstep(6860.,18500.,g.geo.y));
    if(wetness>0.){radiance+=wetSheen(n,v,wetness);}
    if(g.systems.w==4.&&(k==20||k==16)){
      let uv=vec2f(fract(atan2(p.x,p.z)/TAU+1.),clamp((p.y+.321)/3.212,.0053,.9947));
      let coat=textureSampleLevel(regolithMap,repeatS,uv,0.);
      // A drained film of a few hundredths of a millimetre still shines.
      let wet=smoothstep(.003,.09,coat.x);
      let drip=grain(vec2f(uv.x*334.,uv.y*23.)).x;
      let reflection=reflect(-v,n);
      let angle=sat(dot(reflection,g.sun.xyz));
      let sea=mix(vec3f(.012,.033,.084),twilight,smoothstep(-.23,.07,reflection.y));
      let rim=vec3f(.319,.187,.141)*pow(angle,7.);
      let coating=.021+.979*pow5(1.-nv);
      let sheen=mix(radiance*.679,sea+rim,coating);
      let beads=wet*smoothstep(.16,.88,drip+coat.x);
      radiance=mix(radiance,sheen,beads);
      let line=exp(-abs(coat.z)*29.);
      radiance=mix(radiance,vec3f(.364,.449,.571),sat((coat.w*line+.37*coat.y)*drip));
    }
  }
  if(indoor<1.&&scene==5.&&pos.y>96.6&&pos.y<102.8&&abs(pos.z)<2.8){
    let room=padBounce(pos,n,v,diffuse,f0,rough);
    radiance+=room;veil+=room;
  }
  if(film){
    // A facet tipped far enough sees the next fold instead of the world. The
    // light then met the film twice, which is why deep folds are dark red.
    let r=reflect(-v,n);
    var tone=kaptonFilm(albedo,nv);
    let facing=dot(r,filmBase);
    // At the fold the pixel can see both the sky and the opposite
    // face. Blend their light over the unresolved angular width.
    let opposite=reflect(r,normalize(2.*filmBase-n));
    let width=.006+1.2*rough*rough;
    let halfSpan=clamp(width,.018,.6);
    let across=1.-smoothstep(-halfSpan,halfSpan,facing);
    tone*=mix(vec3f(1.),filmTint,1.-smoothstep(-.05,.2,facing));
    let seen=filmScene(pos,select(r,opposite,across>=1.),width,true);
    var light=mix(seen.sharp,seen.wide,filmHaze);
    if(across>0.&&across<1.){
      let other=filmScene(pos,opposite,width,false);
      light=mix(light,mix(other.sharp,other.wide,filmHaze),across);
    }
    radiance=min(radiance,vec3f(lmGlint))+light*tone;
    if(k==99&&scene==3.){
      // A gathered sheet low on the ground sees other bright folds
      // even when the specular direction points up into black sky.
      let mare=lunarDirect(soilAlbedo,sat(l.y),.37,normalize(vec3f(l.x,.41,l.z)),l,1.);
      let exposed=sat(nl*2.5)*sunlit;
      radiance+=tone*(mare*.19+sunColor*nl*exposed*.15);
      if(padSoil>0.){
        let powder=lunarDirect(soilAlbedo,nl,nv,v,l,sunlit)+hemi*soilAlbedo;
        radiance=mix(radiance,powder,padSoil);
      }
    }
  }else if(!crewGear&&(k==90||k==97)&&scene==3.){
    radiance+=blackSheet(pos,v,n,nv,rough,spec);
  }else if(!crewGear&&(k==102)){
    let ray=reflect(-v,n);
    let lens=filmScene(pos,ray,.015+.9*filmSpan/.026,false);
    let returnLight=mix(lens.sharp,lens.wide,.129);
    radiance+=returnLight*mix(vec3f(.069,.107,.134),vec3f(1.),pow5(1.-nv));
  }else if(!crewGear&&(k==100||k==101||k==103)){
    // On the bracket, the white chest and sleeves fill a large part
    // of the hemisphere around the camera. Approximate this broad return.
    let suit=vec3f(.102,.099,.094)*g.sun.w*g.daylight.y;
    radiance+=suit*albedo*(1.-.52*max(0.,n.y));
    if(k==100){
      let ray=reflect(-v,n);
      let soil=lunarDirect(soilAlbedo,sat(l.y),max(.35,-ray.y),-ray,l,1.);
      radiance+=(f0+(1.-f0)*pow5(1.-nv))*soil*smoothstep(-.74,.94,-ray.y);
    }
  }else if(!crewGear&&(k==98&&metallic>.01)){
    let ray=reflect(-v,n);
    let seen=filmScene(pos,ray,.008+1.44*rough*rough,false);
    let fresnel=f0+(1.-f0)*pow5(1.-nv);
    // The wider lobe sees a swath of soil, including the lit mare
    // either side of the shadow that lies in the sharp reflection.
    let soft=lunarDirect(soilAlbedo,sat(l.y),max(.35,-ray.y),-ray,l,1.);
    let coverage=smoothstep(-.76,.76,-ray.y);
    let mare=lunarDirect(soilAlbedo,sat(l.y),.37,normalize(vec3f(l.x,.41,l.z)),l,1.);
    let scatter=soft*(.28+.72*coverage)+mare*select(.51,.04,front);
    let reflection=mix(seen.sharp,scatter,select(.92,.47,front));
    radiance=radiance/(1.+radiance/1.38)+reflection*fresnel;
  }else if(metallic>.01){
    let fresnel=f0+(1.-f0)*pow5(1.-nv);
    if(!mirrored){
      let ray=reflect(-v,n);
      var glow=reflected(ray,rough)*mix(.79,.568,rough);
      if(!localMoon&&tape>0.&&scene==4.){
        // Estimate the scattering from creased film. A wide lobe catches
        // the bright sea horizon even when the mirror faces blue sky.
        let horizon=dawnHorizon(normalize(vec3f(ray.x,.072,ray.z)));
        let sky=seaSky(ray,rough);
        let reflectedSky=mix(vec3f(.009,.023,.053),sky,smoothstep(-.13,.16,ray.y));
        let loose=smoothstep(.1,.42,rough);
        let broad=horizon*(.79+.56*loose)*smoothstep(-.77,.38,ray.y);
        let lobe=mix(reflectedSky,broad,.35+.35*loose);
        glow=mix(glow,lobe,tape*(1.-smoothstep(9500.,18000.,g.geo.y)));
      }
      if(!localMoon&&tape>0.&&(scene==1.||scene==2.)){
        let seen=tapeView(ray,.006+1.32*rough*rough);
        let scatter=reflected(ray,.55)*.48;
        glow=mix(glow,mix(seen,scatter,.14),tape*(1.-air));
        radiance=mix(radiance,min(radiance,vec3f(2.4)),tape);
      }
      radiance+=glow*fresnel;veil+=reflectionShade*glow*fresnel;
    }
  }
  if(flamesLit()){
    radiance+=exhaustGlow(pos,n,diffuse,albedo);
  }
  if(scene==1.&&g.fire.w==0.&&g.env.z<12.){
    // Diffuse light returned from the facing tunnel in the tight docking shot.
    radiance+=vec3f(.105,.112,.126)*(diffuse+.32*albedo)*nv;
  }
  if(!localMoon&&g.effects.x>.001&&k!=16){
    radiance+=vec3f(1.,.278,.104)*g.effects.x*(.067+sqr(1.-nv)*.437);
  }
  if(!openAir&&indoor>0.){
    var room=roomShade(in,n,matte,v,k,scene,diffuse,f0,rough);
    if(faces&&isHead(k)){room[0]*=browShade(p,normalize(in.nor),in.toward/max(.01,in.indoor.w),objects[in.instance].world,in.base);}
    if(k==7&&scene!=5.){emit*=g.systems.y;}
    veil=mix(veil,room[0],indoor);
    radiance=mix(radiance,room[0]+room[1],indoor);
  }
  if(!crewGear&&(k==50&&scene==3.)){
    // Independent raking lamp for inspecting both illuminated and shadow
    // faces. It follows the optics without moving the lunar Sun.
    let beam=normalize(-g.forward.xyz*.684+g.up.xyz*.518+g.right.xyz*mix(-.73,1.5,in.prop.z));
    let light=.262+sat(dot(n,beam))*1.483;
    let sheen=pow(sat(dot(normalize(beam+v),n)),41.)*.172;
    let fill=diffuse*vec3f(1.,.972,.939)*light+sheen*(.125+spec);
    radiance=mix(radiance,radiance*.34+fill,in.prop.y);
  }
  if(faces&&isHead(k)){radiance*=mix(skinShade(head.ao,albedo),vec3f(1.),.7*sat(direct/max(radiance.g,.0001)));}
  radiance=radiance*ao+emit;veil*=ao;
  if(!launchSite&&belt>0.){radiance=mix(radiance,lunarSurface(pos,v,px),belt);}
  if(air>.01){
    let h=max(g.geo.y,0.);
    let beta=.0000114*exp(-h/8420.)+.000233*exp(-h/1200.);
    let haze=1.-exp(-max(0.,dist-32.)*beta);
    radiance=mix(radiance,vec3f(.5,.661,.92),haze*air);
  }
  // Linear camera range in the otherwise unused HDR alpha. MSAA resolves
  // this together with colour. Transparent gas preserves the surface range.
  // All access-arm geometry is below the first cloud base. The
  // background and the solar attenuation still sample the cloud field.
  if(cloudsInView&&scene!=5.&&dist>1.3){
    let cloud=cloudAt(in.clip.xy/g.screen.xy,dist);
    radiance=mix(radiance,withWeather(radiance,cloud),earthLight());
  }
  return lit(vec4f(radiance,min(60000.,dot(-view,g.forward.xyz))));
}

// Dielectric outer dome. Fresnel at an air to polycarbonate interface
// combines the crew behind the dome with reflections of the local scene.
@fragment fn dome(in:Varyings)->@location(0) vec4f{
  let n=normalize(in.nor);
  let v=normalize(g.eye.xyz-in.pos);
  if(dot(v,n)<=0.){discard;}
  let rv=reflect(-v,n);
  let pane=i32(round(in.base.w*255.));
  if(pane==70||pane==71){
    // Each of the three physical panes has two interfaces. Combine their
    // incoherent reflections and a weak absorption term, with an effective
    // anti-reflection coating at normal incidence. The outer plate's
    // blue-red film is slightly more reflective. Neutral sky through glass
    // stays neutral. Reflected lamps move with the observer.
    let outer=pane==71;
    let mu=max(.015,dot(v,n));
    let r0=select(.009,.018,outer);
    let r=r0+(1.-r0)*pow5(1.-mu);
    let f=2.*r/(1.+r);
    let tr=(1.-f)*exp(-select(.006,.014,outer)/sqrt(.551+.449*mu*mu));
    let image=roomMirror(in.pos,rv,.02,in.indoor.rgb);
    let coat=select(vec3f(.92,1.,1.07),vec3f(1.06,.83,1.16),outer);
    return vec4f(image*coat*f,1.-tr);
  }
  let fresnel=.051+.949*pow5(1.-sat(dot(v,n)));
  var reflection=reflected(rv,.093);
  if(in.indoor.w>.5){reflection=roomMirror(in.pos,rv,.09,in.indoor.rgb);}
  if(in.prop.y>=201.&&g.env.w>0.){
    let idx=i32(in.prop.y)-201;
    reflection=textureSampleLevel(envMap,linearS,rv*vec3f(1.,1.,-1.),idx,0.).rgb;
  }
  var glint=pow(sat(dot(g.sun.xyz,rv)),1152.)*g.sun.w;
  if(glint>.001){glint*=shadow(in.light,sat(dot(n,g.sun.xyz)));} // no Sun in the glass of a man in the shade
  let alpha=fresnel+.107*(1.-fresnel);
  return vec4f(reflection*fresnel+vec3f(.015,.024,.028)*alpha+vec3f(2.02,1.773,1.657)*glint*g.beam.xyz*g.daylight.y,alpha);
}
