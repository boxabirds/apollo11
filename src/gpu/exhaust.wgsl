// Engine-attached density fields. Rasterise only the exit surfaces of a
// circumscribed, capped frustum. Each fragment integrates a world-space ray
// from the near intersection up to either the far side or the nearest solid.
@group(2) @binding(0) var opaqueDepth:texture_depth_multisampled_2d;
struct Volume {
  @builtin(position) pos:vec4f,
  @location(0) @interpolate(flat) base:vec4f,   // nozzle exit in metres and radius
  @location(1) @interpolate(flat) axis:vec4f,   // unit exhaust axis and length
  @location(2) @interpolate(flat) side:vec4f,   // transversal and propellant class
  @location(3) @interpolate(flat) gas:vec4f,    // power, seed, pressure factor, slope
}
const sides=14u;
@vertex fn hull(@builtin(vertex_index) i:u32,
   @location(0) p:vec4f,@location(1) a:vec4f,
   @location(2) u:vec4f,@location(3) gas:vec4f)->Volume{
  var base=p;
  var axis=a;
  var side=u;
  var flow=gas;
  if(g.cluster.w>0.&&u.w==2.){
    base=vec4f(g.cluster.xyz,g.sic.w);
    axis.w=g.sic.z;
    side=vec4f(g.spoke.xyz,u.w);
    flow.w=0.;
  }
  let triangle=i/12u;
  // Two sides and both end caps. Counter-clockwise when viewed outside.
  let k=array<u32,12>(0,1,2, 2,1,3, 4,1,0, 5,2,3)[i%12u];
  let z=select(0.,axis.w,k==2u||k==3u||k==5u);
  let angle=TAU*f32((triangle+(k&1u))%sides)/f32(sides);
  let normal=cos(angle)*side.xyz+sin(angle)*cross(axis.xyz,side.xyz);
  let r=select((base.w+flow.w*z)/cos(PI/f32(sides)),0.,k>=4u);
  let pos=base.xyz+axis.xyz*z+normal*r;
  return Volume(g.vp*vec4f(pos,1.),base,axis,side,flow);
}

// The axial slab selects one nappe of the cone. Solve the radial
// inequality separately, including parallel, interior and axial rays.
fn interval(o:vec3f,d:vec3f,r:f32,m:f32,len:f32,solid:f32)->vec2f{
  let miss=vec2f(1.,-1.);
  var lo=0.;
  var hi=solid;
  if(abs(d.z)>.000001){
    let caps=(vec2f(0.,len)-o.z)/d.z;
    lo=max(lo,min(caps.x,caps.y));
    hi=min(hi,max(caps.x,caps.y));
  }else if(o.z<0.||o.z>len){return miss;}
  if(lo>=hi){return miss;}
  // Re-centre near the nozzle to retain precision in the long shots.
  let centre=clamp(-dot(d,o),lo,hi);
  let k=o+centre*d;
  let R=r+k.z*m;
  let dr=d.z*m;
  let a=dot(d.xy,d.xy)-dr*dr;
  let b=dot(k.xy,d.xy)-R*dr;
  let c=dot(k.xy,k.xy)-R*R;
  let disc=b*b-a*c;
  if(disc<=0.){return select(miss,vec2f(lo,hi),a<=0.&&c<=0.);}
  // Use the product of roots for the smaller root to avoid subtracting
  // two nearly equal numbers near the limiting generator.
  let q=-b-select(-1.,1.,b>=0.)*sqrt(disc);
  if(abs(a)<.0000005){
    if(abs(b)<.0000001){return select(miss,vec2f(lo,hi),c<=0.);}
    let cut=centre-.5*c/b;
    if(b>0.){hi=min(hi,cut);}else{lo=max(lo,cut);}
  }else{
    let t0=centre+q/a;
    let t1=centre+c/q;
    let minT=min(t0,t1);
    let maxT=max(t0,t1);
    if(a>0.){lo=max(lo,minT);hi=min(hi,maxT);}
    else if(d.z>0.){lo=max(lo,maxT);}
    else{hi=min(hi,minT);}
  }
  return vec2f(lo,hi);
}

// Entry in the local relative-wind frame. +z is the air stream and -y
// the banked lift direction. The vertex of the shield is at -0.412 m.
// Emission is integrated by path length, including optically thin regions.
fn shockLayer(point:vec3f,flow:vec4f,ds:f32)->vec4f{
  let p=point-vec3f(0.,0.,1.82);
  let a=flow.y;
  let c=sqrt(1.-a*a);
  let axial=p.z*c-p.y*a;
  let meridian=-c*p.y-a*p.z;
  let r2=p.x*p.x+meridian*meridian;
  let gap=g.flight.y;
  let pyrolysis=g.flight.z;
  let radiation=g.flight.w;
  let clock=g.flight.x;
  let ion=flow.z;
  let heat=flow.x;

  // TN 19720017314, figs. 2–5. S/R varies with angle round the shield.
  // Near the edge, weight the Gaussian by the ray-step footprint so the
  // thin, curved shock does not disappear under oblique sampling.
  var bow=vec3f(0.);
  if(axial<.39&&r2<5.92){
    let s=clamp(meridian/1.90,-1.,1.);
    let alpha=smoothstep(.29,.45,a);
    let ratio=mix(1.16,1.53,alpha)-s*(.38+.31*alpha+.26*pow(abs(s),5.));
    let span=gap*max(.41,ratio);
    let radius=4.694;
    let local=vec2f(radius-.412-axial,sqrt(r2));
    let height=length(local)-radius;
    let thickness=.47*span;
    let width=sqrt(sqr(thickness)+.141*ds*ds);
    let density=exp(-sqr((height-.59*span)/width))*thickness/width;
    let cutoff=1.-smoothstep(1.91,2.29,sqrt(r2));
    let source=mix(vec3f(1.34,.272,.092),vec3f(1.98,1.08,.59),ion);
    let power=1.63+6.52*radiation;
    let angle=sat((s+1.)*.5);
    bow=density*cutoff*source*(.46+.77*angle)*power;
  }
  if(axial<-.57){return vec4f(heat*bow,0.);}

  // The expanding shock outside the separated flow fades very rapidly.
  // Follow the shear layer leaving the shoulder, enclosing a low-density
  // recirculating region. Compression near the wake neck reheats the
  // entrained gas. The neck is displaced toward the trailing apex.
  let z=max(0.,mix(axial/c,p.z,smoothstep(.1,4.4,p.z)));
  let neck=4.01+.52*sat(pyrolysis);
  let mixdown=smoothstep(.03,neck+.93,z);
  let far=max(0.,z-neck);
  let centre=-a*3.26*mixdown;
  let drift=noise(vec3f(z*.61-clock*3.04,4.82,z*.124))-.5;
  let drift2=noise(vec3f(z*.64-clock*3.04,2.76,z*.124))-.5;
  let xy=vec2f(p.x,(p.y-centre)/mix(c,1.,mixdown))-
    vec2f(drift,drift2)*(.17+.024*far)*mixdown;
  let rad=length(xy);
  let streamline=1.975-.20*smoothstep(.1,1.08,z)-1.59*mixdown;
  let spread=.14+.072*min(z,neck)+.056*far;
  let dz=rad-streamline;
  let edgeWidth=.17+.18*z;
  let outer=rad-(2.046+gap*.53+.23*z);
  let support=1.-smoothstep(2.59+.04*point.z,2.84+.04*point.z,length(p.xy));
  let aft=smoothstep(-.31,.03,axial)*(1.-smoothstep(16.,25.,p.z))*support;
  if(aft<.0001){return vec4f(bow*heat,0.);}

  // Dominant longitudinal stretch and slight lateral mixing. The noise
  // controls spatial emissivity variation. Individual streamlines move
  // too quickly to track across a normal camera exposure.
  let u=clock*(4.4+3.35*ion);
  let adv=vec3f(xy*1.37,z*.61-u);
  let cells=noise(adv)-.5;
  let radial=xy/max(.33,rad);
  let uv=radial*8.04+xy*1.94+cells*.49;
  // A ray step longer than a streak cannot place it: it would only scatter
  // its brightness from pixel to pixel. Keep the mean there. Aldrin saw a
  // smooth wake with little material in it (Flight Journal, day 9).
  let resolved=1.-smoothstep(.3,1.1,ds);
  let streak=mix(.5,noise(vec3f(uv,z*.77-u*1.21)),resolved);
  let eddy=cells+.44*(streak-.5);
  let w=sqrt(sqr(spread)+.139*ds*ds);
  let delta=dz+eddy*(.127+.51*spread)*smoothstep(0.,1.87,z);
  let sheet=exp(-sqr(delta/w))*spread/w;
  let expansion=exp(-sqr(outer/edgeWidth)-1.06*z);
  let compression=exp(-sqr((z-neck)/1.12));
  let column=exp(-sqr((rad-.18*eddy)/(.56+.077*far)));
  let filament=(.25+2.59*streak*streak)*max(.05,1.+1.08*eddy);
  let strength=(.14+.63*sqrt(pyrolysis))*(1.+.81*radiation);
  let sheath=sheet*(.67+.41*compression)*filament*exp(-.32*z);
  let tail=column*mixdown*filament*(.30+.75*compression)*exp(-.173*far);
  let glow=(sheath+tail)*strength;
  let hot=mix(vec3f(1.76,.307,.079),vec3f(2.19,.97,.354),ion);
  // Colours are estimates from the crew debrief, not resolved spectral
  // lines. The ionised outer fringe is much fainter than the shield.
  let rim=mix(vec3f(.483,.138,.99),vec3f(.071,.865,.873),sat(.48+1.49*eddy+.48*drift));
  let outside=(expansion+sheet*max(0.,delta)*exp(-.43*z))*(.14+.71*ion+.32*radiation)*(.54+.83*streak);
  let light=bow+aft*(hot*glow+rim*outside);
  return vec4f(light*heat,.042*heat*(glow+outside)*aft);
}

// The five S-IC jets overlap almost immediately. Integrate opacity
// and emission together along each ray. Rendering one cone over another
// would make the draw order determine which gas absorbs the light.
// Position, spacing, radius and element length are all metres.
const raggedSkin=.34;     // how far the white heart draws in towards the foot of the column at the pad
const raggedEdge=1.5;     // and how deep the eddies cut into its side there
const raggedFrom=vec2f(.12,.42);   // share of the flame length over which it does
const wakeSlope=.169;     // spread of the entrained smoke, which the hull must also hold
const whiteTip=.62;       // white length over the nominal envelope length
const columnShare=.66;    // radius of the merged column over the envelope
const flameOpacity=.7;    // extinction per metre in the core
const seaSlopeShare=.05;  // envelope slope at the pad, as in world/plumes.ts
const aloftSlope=.085;    // envelope slope from which the plume is drawn as the high cone
const highSlopeShare=.3;  // what thin air adds to it, same source
fn booster(p:vec3f)->vec4f{
  let z=max(0.,p.z);
  let off=g.cluster.w;
  let clock=g.eye.w;
  let width=g.wake.z*z;
  let radius=g.wake.x+width*inverseSqrt(1.+sqr(width/g.sic.y));
  let q=p.xy/radius;
  let dist=z/g.wake.y;
  let tail=z/(g.wake.y+96.*g.wake.w);
  let moving=vec3f(p.xy*.085,(z-clock*68.)*.054);
  let curl=noise(moving)-.5;
  let jet=noise(vec3f(q*3.27,z*.38-clock*22.))-.5;
  let visible=g.sic.x;
  var fine=0.;
  // The finest eddies only show at the pad. Aloft the streaks take their place.
  let aloft=g.wake.z>aloftSlope;
  if(visible>0.&&!aloft){fine=(noise(vec3f(q*9.43+curl,z*1.31-clock*33.))-.5)*smoothstep(0.,.52,visible);}
  let eddy=curl*.41+jet*.37+fine*.22;
  let spread=.295+.147*smoothstep(1.,17.,z);
  let r2=dot(p.xy,p.xy);
  // Sum the five Gaussians in the cross-section before evaluating
  // emission or extinction. The centre can shut down independently.
  let dots=vec4f(p.x,-p.y,-p.x,p.y);
  let distances=max(vec4f(0.),r2+off*off-2.*off*dots);
  let inv=(1.+eddy*(.49+.69*sat(dist)))/(spread*radius*radius);
  let cloud=dot(exp(-distances*inv),g.outerFlow)+exp(-r2*inv)*g.spoke.w;
  let sources=dot(g.outerFlow,vec4f(.2))+.2*g.spoke.w;
  let turbulence=clamp(1.+eddy*(1.38+.9*dist),.26,1.73);
  // An expanding bundle dilutes, and its incandescent population
  // cools as it mixes. Scales are fitted visual coefficients.
  let area=g.wake.x/radius;
  let edge=1.-smoothstep(.72,1.,sqrt(r2)/(off+radius)+.22*eddy);
  let core=cloud*turbulence*area*sqrt(area)*edge;
  let front=smoothstep(.57,2.43,z/g.wake.x+jet*1.17+fine*.32);
  let hot=core*(1.-smoothstep(.73,1.,dist))*(.35+.263*g.wake.w);
  let fading=1.-visible;
  // The hot luminous core gives way to a scattering envelope. The rim
  // seen in tracking film is the longer path tangent to this envelope.
  let r=sqrt(r2)/(off+radius);
  let skin=exp(-sqr((r-.755+eddy*.189+jet*.081)/.121));
  // The envelope has no end either: it thins out along its length.
  let ring=sources*front*skin*sqr(1.-smoothstep(.12,1.,dist))/(off+radius);
  let outer=ring*fading*.69;
  let grey=vec3f(.46,.514,.586)*(.815+curl*.39+fine*.35);
  // Above the measured loss of luminosity, light comes from the
  // optically thin scattering envelope. Skip the flame and low air.
  if(visible<=0.){
    let opacity=outer+hot*.017;
    return vec4f(grey*opacity,opacity);
  }
  let reflected=grey+vec3f(1.58,.4,.035)*visible;
  let scattered=outer*reflected+hot*grey*.017;
  // Five jets at the exits, one opaque column once they have merged.
  // KSC-69PC-442 and S69-40640 show it white from edge to edge, and
  // S69-39526 shows it ending in a point about 1.3 vehicle lengths down.
  // In thin air the column opens into a steady cone of orange streaks
  // with ragged sides and no end: it fades out far behind
  // (KSC-69PC-413, near 35 km). The streaks ride the flare, so their
  // cross-section is taken in units of the local radius.
  let thin=pow(sat((g.wake.z-seaSlopeShare)/highSlopeShare),.4);
  let high=smoothstep(.3,.72,thin);
  var lane=.5;
  if(high>0.){lane=smoothstep(.3,.7,.7*noise(vec3f(q*4.2,z*.006-clock*1.3))+.3*(jet+.5));}
  let ragged=r+mix(.22,.4,high)*eddy+.3*high*(.5-lane);
  let rim=1.-smoothstep(.72,1.,ragged);
  // Film 255-S-4655: below the nozzles the column is white from edge to
  // edge and smooth. Further down its side is torn by eddies, and a dull
  // orange skin closes in on the white heart.
  let low=smoothstep(raggedFrom.x,raggedFrom.y,dist)*(1.-high);
  let torn=max(.25,1.+eddy*(.5+.7*sat(dist))+low*raggedEdge*(1.4*curl+.6*jet+.15));
  let column=mix(exp(-r2*torn/sqr((off+radius)*columnShare)),1.-smoothstep(.78,1.,ragged),high);
  let joined=smoothstep(1.5,8.,z/g.wake.x);
  let section=mix(cloud,column,joined)*turbulence*mix(edge,rim,high);
  // At the pad the rim burns out first and the flame ends in a point.
  let pointed=1.-smoothstep(.42*whiteTip,whiteTip,dist*(1.+.32*eddy+.5*r)+.07*jet);
  // Aloft each streak runs its own length and thins as the cone widens.
  let trailing=pow(sat(1.-dist*(.85+.8*(1.-lane))),1.3)*(.62+.38*sat(3.*g.wake.x/radius));
  let burn=mix(pointed,trailing,high);
  let heat=section*burn*mix(1.,.34+.9*lane,high);
  // Fuel-rich turbine gas lines the nozzle wall and leaves a dark collar
  // below each exit before it burns in the air (KSC-69PC-412).
  let collar=mix(vec3f(.07,.022,.008),vec3f(1.),front);
  let k=flameOpacity*smoothstep(.05,.4,heat)*mix(.55,1.,front)*mix(1.,.3,high);
  let cool3=mix(vec3f(4.4,.86,.07),vec3f(10.5,5.4,1.2),smoothstep(.04,.2,heat));
  let orange=mix(vec3f(4.4,1.75,.62),vec3f(12.,7.4,3.2),smoothstep(.09,.015,dist));
  let white=mix(vec3f(15.,13.6,11.),orange,high);
  let lower=raggedSkin*low;
  let skin3=mix(cool3,mix(vec3f(1.5,.3,.03),vec3f(4.,1.45,.2),smoothstep(.05,.4,heat)),low);
  let source=mix(mix(skin3,vec3f(1.9,.62,.2),high),white,smoothstep(mix(.14,.2,high)+lower,mix(.4,.62,high)+1.6*lower,heat));
  let emission=source*collar*k;
  // In the lower air, entrainment also carries diffuse material past
  // the end of the flame. The wake thins as the ambient gas disappears.
  let wide=off+g.wake.x+min(wakeSlope*z,18.*g.wake.w);
  let rr=sqrt(r2)/wide;
  // No air is left to entrain aloft, and so no wake to grain.
  var grain=0.;
  if(g.wake.w>0.){grain=noise(moving*2.4+jet*.37)-.5;}
  let density=sat(.81-rr+curl*.91+grain*.55+.18*jet);
  let wake=sources*g.wake.w*smoothstep(7.,39.,z)*(1.-smoothstep(.52,1.,tail));
  let cool=wake*(1.-smoothstep(.73,1.,rr))*density*density*.51/wide;
  let smoke=vec3f(.376,.35,.33)*(.93+.38*curl+.21*grain);
  let lit=smoke+vec3f(1.17,.35,.037)*(1.-smoothstep(.05,.62,dist))*visible;
  let light=emission*sqr(sqr(visible))+scattered*fading+cool*lit;
  let extinction=mix(hot*.017,k,visible)+fading*outer+cool;
  return vec4f(light,extinction);
}

// In the nozzle frame the radial distribution expands with falling
// ambient pressure. Advect turbulence down the stream.
const mainHypergol=40;                 // kind 4 on a bell wider than mainBell
const mainBell=.36;                    // m, as in plumes.ts
const vacuumTrace=.035;
fn medium(p:vec3f,kind:i32,dist:f32,flow:vec4f)->vec4f{
  let z=max(0.,p.z);
  let radius=1.+z*flow.w;
  let transverse=p.xy/radius;
  let clock=g.eye.w+flow.y*4.73;
  let advect=vec3f(transverse*3.5,z*.58-clock*12.4)+flow.y*7.31;
  let large=noise(advect);
  var small=.5;
  if(g.screen.z>.6){small=noise(advect*2.89+vec3f(3.78,-4.91,clock*4.13));}
  let eddy=(large-.5)*.67+(small-.5)*.33;
  let r=length(transverse)*(1.+eddy*(.19+1.36*dist)) + eddy*.202;
  let r2=r*r;
  let envelope=(1.-smoothstep(.72,.99,r))*(1.-smoothstep(.52,1.,dist));
  let flowRate=flow.x;
  let near=exp(-z*1.65);
  let turb=clamp(1.+eddy*(.84+.83*dist),.32,1.84);
  if(kind==3){
    // Low-soot hydrogen. A pale core and a fainter, expanding sheath.
    let expansion=1.+z*(.157+.072*flow.z);
    let core=exp(-r2*(2.6+7.56*(1.-near)));
    let rim=exp(-56.*sqr(r-.48-.19*near));
    let shimmer=.84+.16*cos(4.13*log(1.+z)*2.32+eddy*.68);
    let depth=(core+.241*rim)*(1.+.61*near)*shimmer*turb*envelope*flowRate/
        (expansion*sqrt(expansion));
    // Hydrogen burns nearly clear, but five running engines still show:
    // a pale core with standing shock cells in the first few exit radii,
    // then a faint sheath that widens in vacuum. Bright enough to read
    // against sunlit cloud, without the saturated torch it once was.
    let cells=1.+.5*near*cos(z*2.7-.6);
    let hot=exp(-z*.42)*core*flowRate*cells;
    let blue=mix(vec3f(.5,.62,.92),vec3f(.86,.92,1.),near);
    return vec4f(blue*depth*.47+vec3f(1.05,1.02,1.1)*hot*.8,depth*.08+hot*.05);
  }
  if(kind==7){
    // The solid settling motors exhaust into near-vacuum. Dilute a
    // particle-rich jet by expanding cross-section, cooling its glow
    // faster than its residual particulate scattering.
    let core=exp(-3.6*r2);
    let dust=envelope*turb*flowRate*core/sqr(1.+.125*z);
    let glow=exp(-.048*z)*vec3f(3.51,2.13,.94);
    return vec4f(dust*(glow+vec3f(.31,.283,.255)),dust*.53);
  }
  // Optically thin, expanding hypergol plume. The attitude jets are enhanced
  // so that their pulses can be seen from the exterior flight camera.
  let core=exp(-r2*(2.5+4.8*(1.-near)));
  let annulus=exp(-58.*sqr(r-.44));
  let jet=(core+.223*annulus)*envelope*turb*sqrt(flowRate);
  let column=jet/(sqr(1.+z*.252)*(1.+z*.079));
  let color=mix(vec3f(.362,.385,.543),vec3f(.996,.725,.446),.16+.84*near);
  if(kind==mainHypergol){
    // The big engines burn clear and nothing holds the gas together in a
    // vacuum: a faint light in the throat, and next to nothing past a bell's
    // width. Estimated amounts.
    let throat=exp(-2.6*z)*core*envelope*sqrt(flowRate);
    return vec4f(throat*vec3f(.62,.6,.74)*.2+column*vec3f(.4,.43,.6)*vacuumTrace,column*.084*vacuumTrace);
  }
  return vec4f(column*color*.63,column*.084);
}

fn integrateJet(v:Volume,view:vec3f,extra:i32)->vec4f{
  let pixel=vec2i(v.pos.xy);
  let z=textureLoad(opaqueDepth,pixel,0);
  let depth=g.effects.w/(max(z,.0000001)*max(.001,dot(view,g.forward.xyz)));
  let basis=transpose(mat3x3f(v.side.xyz,cross(v.axis.xyz,v.side.xyz),v.axis.xyz));
  let dir=basis*view;
  let eye=basis*(g.eye.xyz-v.base.xyz);
  let r=v.base.w;
  let len=v.axis.w;
  var bounds=interval(eye,dir,r,v.gas.w,len,depth);
  let cluster=g.cluster.w>0.&&v.side.w==2.;
  if(cluster){
    // The saturating jet envelope fits inside both the initial cone
    // and the cylindrical hull. Integrate only their intersection.
    let cone=interval(eye,dir,g.cluster.w+g.wake.x,max(g.wake.z,wakeSlope),len,depth);
    bounds=vec2f(max(bounds.x,cone.x),min(bounds.y,cone.y));
  }
  let segment=bounds.y-bounds.x;
  if(segment<=.00001){discard;}
  let kind=i32(round(v.side.w));
  let grey=select(14,19,g.screen.z>.7);
  let hot=select(16,25,g.screen.z>.7);
  // The wide cone aloft is translucent and smooth along the ray: fewer steps do.
  let lit=select(hot,select(10,13,g.screen.z>.7),g.wake.z>aloftSlope);
  let mainSteps=select(select(11,17,g.screen.z>.7),select(grey,lit,g.sic.x>0.),cluster);
  let stepCount=select(mainSteps,select(20,32,g.screen.z>.7)+extra,kind==5)+select(0,7,abs(dir.z)>.84);
  let dx=1./f32(stepCount);
  let jitter=(hash12(floor(v.pos.xy))-.5)*.58;
  let axial=abs(dir.z);
  let exponent=1.+1.27*smoothstep(.59,.992,axial);
  var transmission=1.;
  var light=vec3f(0.);
  // Concentrate samples at the hot end when seen along the engine axis.
  // Always integrate from foreground to background (Beer-Lambert law).
  for(var i=0;i<stepCount;i++){
    let u=(f32(i)+.5+jitter)*dx;
    let a=select(1.-u,u,dir.z>=0.);
    let factor=pow(max(.00001,a),exponent-1.);
    let w=select(1.-a*factor,a*factor,dir.z>=0.);
    let step=segment*exponent*factor*dx/select(r,1.,kind==5||cluster);
    let pos=eye+dir*(bounds.x+w*segment);
    var density:vec4f;
    if(cluster){density=booster(pos);}
    else if(kind==5){density=shockLayer(pos,v.gas,step);}
    else{density=medium(pos/r,select(kind,mainHypergol,kind==4&&r>mainBell),pos.z/len,v.gas);}
    let path=step*density.w;
    let absorb=1.-exp(-path);
    light+=transmission*density.rgb*select(step,absorb/max(1.e-6,density.w),path>.002);
    transmission*=1.-absorb;
    if(transmission<.012){break;}
  }
  return vec4f(light,1.-transmission);
}
fn applyCloud(v:Volume,uv:vec2f,rgba:vec4f)->vec4f{
  if(earthLight()<=.0001){return rgba;}
  let cloud=cloudAt(uv,length(g.eye.xyz-v.base.xyz))*earthLight();
  return vec4f(rgba.rgb*(1.-cloud.w)+cloud.rgb*rgba.w,rgba.w);
}

@fragment fn plume(v:Volume)->@location(0) vec4f{
  let uv=v.pos.xy/g.screen.xy;
  return applyCloud(v,uv,integrateJet(v,ray(uv),0));
}

// March the entire 3D flow outside the capsule. The hot bow has a short
// length scale along the ray, so invest eight more samples per free ray.
// Negative opacity marks a ray which touched a solid, never a colour.
@fragment fn plasmaField(v:Volume)->@location(0) vec4f{
  let size=ceil(g.screen.xy*.5);
  let uv=v.pos.xy/size;
  var full=v;
  full.pos=vec4f(uv*g.screen.xy,v.pos.zw);
  // Reversed Z. Terrain behind the exit surface cannot occlude the plume.
  let exit=select(0.,v.pos.z,v.side.w==2.);
  if(textureLoad(opaqueDepth,vec2i(full.pos.xy),0)>exit){return vec4f(0.,0.,0.,-1.);}
  return integrateJet(full,ray(uv),8);
}

@group(3) @binding(0) var freePlasma:texture_2d<f32>;
@fragment fn plasmaResolve(v:Volume)->@location(0) vec4f{
  let uv=v.pos.xy/g.screen.xy;
  let margin=.5/vec2f(textureDimensions(freePlasma));
  let sampleUV=clamp(uv,margin,1.-margin);
  let coverage=textureGather(3,freePlasma,linearS,sampleUV);
  let depth=textureLoad(opaqueDepth,vec2i(v.pos.xy),0);
  let boosterRay=v.side.w==2.;
  if(depth>select(0.,v.pos.z,boosterRay)||any(coverage<vec4f(0.))){
    // The four taps can straddle either side of the heat shield. March
    // the actual pixel to its own depth, including the surrounding rim.
    return applyCloud(v,uv,integrateJet(v,ray(uv),0));
  }
  // Each texel marched from its own jittered start. Average the neighbours,
  // as the eye would over the moving glow, so the jitter does not read as
  // grain. A tap that touched the hull carries a negative mark: use the centre.
  let centre=textureSampleLevel(freePlasma,linearS,sampleUV,0.);
  // Keep the flame detail without the wider plasma smoothing filter.
  if(boosterRay){return applyCloud(v,uv,centre);}
  let d=.75/vec2f(textureDimensions(freePlasma));
  var sum=vec4f(0.);
  for(var i=0;i<4;i++){
    let o=vec2f(select(-d.x,d.x,(i&1)==0),select(-d.y,d.y,i<2));
    let tap=textureSampleLevel(freePlasma,linearS,clamp(sampleUV+o,margin,1.-margin),0.);
    sum+=select(centre,tap,tap.w>=0.);
  }
  return applyCloud(v,uv,.25*sum);
}
