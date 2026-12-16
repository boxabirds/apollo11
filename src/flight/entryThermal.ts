import { clamp, interpolate, mix, smooth } from './math.ts'
import { LB } from './transfer.ts'

// Aft shield. NASA TN D-7564 fig. 4A, Avcoat 5026-H/CG.
// Material properties from NASA RP-1289, pp. 4-1 to 4-7. Rockwell
// certification model for decomposition and char. STAB-II surface-rate
// curve and wall enthalpy. All simulation quantities are SI.
const faceThickness=2.7*.0254
const rhoVirgin=32*LB/.3048**3, rhoChar=rhoVirgin/2
const btuPerLb=1055.056/LB
const convertK=1.730735, convertCp=btuPerLb*1.8
const latent=800*btuPerLb, combustion=5000*btuPerLb
const reactionRate=2.159e10/(3600*(32-16))
const sigma=5.670374419e-8
const nodes=49
const tCp=[360,710,1060,1460]
const virginCp=[.200,.360,.430,.350],charCp=[.200,.360,.420,.350]
const tK=[660,860,1060,1260,1460,1660,1860,2060,2260,2460,2660,2960,3460,3960]
const virginK=[.110,.110,.110,.110,.120,.162,.212,.270,.330,.390,.448,.533,.660,.800]
const charK=[.110,.110,.111,.110,.120,.162,.212,.270,.330,.390,.448,.533,.660,.800]
const k2460=[.175,.185,.198,.212,.230,.253,.280,.313,.350,.390,.448,.533,.660,.800]
const k3460=[.333,.338,.344,.352,.361,.372,.383,.400,.420,.448,.486,.547,.660,.800]
const k3960=[.432,.437,.442,.448,.453,.462,.469,.480,.490,.504,.523,.562,.667,.800]
const tLoss=[2235,2546,2860,3072,3282,3493,3707,3901,4121,4335,4548,4760,4973,5188,5400,5615,5830,6044,6260,7365]
const loss=[0,.000125,.0003,.00047,.00075,.0011,.00155,.00211,.00281,.00364,.00456,.00556,.00666,.00810,.00970,.0116,.0136,.0156,.0176,.0284]
const tWall=[0,1400,1800,2400,3000,3600,4000,4224,4486,4723,4936,5127,5299,5454,5596,5728,5851,5968,6078,6186,6291]
const enthalpy=[0,342.9,449.7,617.2,791,978,1113,1200,1300,1400,1500,1600,1700,1800,1900,2000,2100,2200,2300,2400,2500]
const wallEnthalpy=(t:number)=>btuPerLb*interpolate(t*1.8,tWall,enthalpy)

// Irreversible char conductivity depends on the highest temperature the
// material has seen, even on the long cooling leg under the parachutes.
function conductivity(t:number,peak:number,remaining:number){
  const virgin=interpolate(t,tK,virginK)
  if(remaining===1)return convertK*virgin
  const char=peak<2460?mix(interpolate(t,tK,charK),interpolate(t,tK,k2460),clamp((peak-1460)/1000)):
    peak<3460?mix(interpolate(t,tK,k2460),interpolate(t,tK,k3460),(peak-2460)/1000):
    mix(interpolate(t,tK,k3460),interpolate(t,tK,k3960),clamp((peak-3460)/500))
  return convertK*mix(char,virgin,remaining)
}

export function initAvcoat(thickness=faceThickness){
  return {
    layers:Array<number>(nodes).fill(295),maxima:Array<number>(nodes).fill(295),virgin:Array<number>(nodes).fill(1),
    thickness,coldFlux:0,coldPeak:0,coldLoad:0,heat:0,energy:0,peakFlux:0,peakTemp:295,ablated:0,charDepth:0,pyrolysis:0,removed:0,
    oxygenLimit:0,oxidation:0,gasRate:0,convection:0,shockRadiation:0,emitted:0,netFlux:0
  }
}
export type Avcoat=ReturnType<typeof initAvcoat>

// Sutton–Graves cold-wall stagnation heating, air, SI.
export function heatFlux(rho:number,v:number,nose=4.694){
  return 1.7415e-4*Math.sqrt(rho/nose)*v**3
}

// Tauber–Sutton (1991) equilibrium shock radiation. The Apollo forebody
// exceeds the correlation's radius range. Bound the radiation estimate
// at its 3 m limit, then taper the low-speed end below the 9 km/s table.
const velocities=[9000,9250,9500,9750,10000,10250,10500,10750,11000,11500,12000]
const radiance=[1.5,4.3,9.7,19.5,35,55,81,115,151,238,359]
export function shockRadiation(rho:number,v:number){
  if(v<=8000||rho<=0)return 0
  const a=Math.min(.5,1.072e6*v**-1.88*rho**-.325)
  return 4.736e8*3**a*rho**1.22*interpolate(v,velocities,radiance)*smooth(8000,9000,v)
}

// S is distance measured along the face. R is the 77-inch body radius.
// Local cold-wall convection factors read from TN D-6028 fig. 15 and
// TN D-6792 fig. 12. Radiation ratios from TM X-58091 fig. 17.
// Between printed curves we assume linear variation with incidence.
// These estimates resolve the direction of the gradient, not local seams.
const convAngles=[18,20,25],radAngles=[20,25]
export const stations={
  wind:    {arc: .732, conv:[1.12,1.12,1.14],rad:[1,1],      inches:2.7},
  center:  {arc:0,     conv:[.92,.90,.84],   rad:[.78,.665],inches:1.8},
  lee:     {arc:-.66,  conv:[.73,.72,.64],   rad:[.32,.235],inches:2.0},
  yaw:     {arc: .732, conv:[.95,.94,.85],   rad:[.40,.33], inches:2.0},
  shoulder:{arc: .9875,conv:[1.38,1.43,1.61],rad:[.40,.40], inches:2.0}
}
type Station=typeof stations.wind
const rateUnit=1055.056/.3048**2

// Detra–Kemp–Riddell, one-foot sphere at the reference wall, with
// Apollo's 0.27 shape coefficient (TN D-6792 pp. 7–9). SI in and out.
export function referenceConvection(rho:number,v:number){
  return .27*17600*rateUnit*Math.sqrt(rho/1.225)*(v/(26000*.3048))**3.15
}

function loadColumn(sh:Avcoat,rho:number,v:number,t:number,mach:number,theta:number,
  station:Station,base:number,shock:number){
  const wall=sh.layers[0], kinetic=v*v/2
  const continuum=base*interpolate(theta,convAngles,station.conv),free=rho*v*kinetic
  // Bridge to free-molecular heating near the very top of the atmosphere.
  const cold=continuum*free/Math.max(1e-8,Math.hypot(continuum,free))
  const delta=kinetic+wallEnthalpy(t)-wallEnthalpy(wall)
  const hot=cold*clamp(delta/Math.max(1,kinetic),-2,1.05)
  // TN D-5969 eqs. 2–3 and fig. 8. Laminar injection of pyrolysis
  // products and eroded char. Use the previous step's outgoing rates.
  const blowing=1.78*(sh.gasRate+sh.oxidation)*kinetic/Math.max(1,cold)
  let convection=hot>0&&blowing>1e-5?hot*blowing/Math.expm1(Math.min(50,blowing)):hot
  // Eq. 7. The oxygen arriving by diffusion limits C + O → CO.
  // Count positive hypersonic transfer only. Low-speed forced cooling
  // cannot supply the oxidiser term in the high-enthalpy correlation.
  sh.oxygenLimit=delta>0&&mach>=2?(12/16)*.233*Math.max(0,convection)/Math.max(1,delta):0
  if(mach<2){
    // Low-speed forced convection with Sutherland viscosity and a
    // laminar/turbulent flat-plate estimate over the shield diameter.
    const mu=1.458e-6*t**1.5/(t+110.4),pr=.71,diameter=3.912
    const reynolds=rho*v*diameter/mu
    const Nu=Math.max(.664*Math.sqrt(reynolds),.037*reynolds**.8-871)*Math.cbrt(pr)
    const film=Nu*1005*mu/(diameter*pr)
    convection=mix(film*(t+.89*kinetic/1005-wall),convection,smooth(.65,2,mach))
  }
  sh.convection=convection
  sh.shockRadiation=shock*interpolate(theta,radAngles,station.rad)
  sh.coldFlux=cold+sh.shockRadiation
  sh.heat=Math.max(0,convection)+sh.shockRadiation
}

export const kineticRecession=(kelvin:number)=>.0254*interpolate(kelvin*1.8,tLoss,loss)

// Finite volumes in a coordinate that follows the recession front.
// Virgin fraction obeys the integrated order-2.5 Arrhenius rate. Reaction
// enthalpy and available sensible heat bound each local conversion.
function substep(sh:Avcoat,dt:number,sky:number){
  const T=sh.layers,v=sh.virgin,peak=sh.maxima
  const dx=Math.max(.012,sh.thickness-sh.ablated)/(nodes-1)
  const radiation=mix(.70,.74,v[0])*sigma*(T[0]**4-sky**4)
  const kineticLoss=kineticRecession(T[0])
  sh.oxidation=Math.min(rhoChar*kineticLoss,sh.oxygenLimit)
  const rate=sh.oxidation/rhoChar
  sh.emitted+=radiation*dt
  sh.removed+=sh.oxidation*dt
  sh.ablated+=rate*dt
  sh.netFlux=sh.convection+sh.shockRadiation+sh.oxidation*combustion-radiation
  let through=sh.netFlux,gas=0,char=0
  let k=conductivity(T[0]*1.8,peak[0]*1.8,v[0])
  for(let i=0;i<nodes;i++){
    const last=i===nodes-1,t=T[i]*1.8
    const kNext=last?k:conductivity(T[i+1]*1.8,peak[i+1]*1.8,v[i+1])
    const out=last?(T[i]-295)*1.6:(T[i]-T[i+1])*(2*k*kNext/(k+kNext))/dx
    const depth=dx*(i===0||last?.5:1)
    const density=mix(rhoChar,rhoVirgin,v[i])
    const cp=convertCp*mix(interpolate(t,tCp,charCp),interpolate(t,tCp,virginCp),v[i])
    // A lumped thermal mass for the bonded steel honeycomb at the back.
    const capacity=density*depth*cp+(last?5100:0)
    let energy=dt*(through-out)
    if(t>=960&&v[i]>1e-6){
      const a=1.5*dt*reactionRate*Math.exp(-21500/t)
      const decomposed=v[i]-(v[i]**-1.5+a)**(-2/3)
      const mass=depth*(rhoVirgin-rhoChar)
      const available=Math.max(0,energy+(T[i]-960/1.8)*capacity)
      const evolved=Math.min(mass*decomposed,available/latent)
      v[i]-=evolved/mass
      energy-=evolved*latent
      gas+=evolved
    }
    T[i]+=energy/capacity
    if(!last&&rate>0){
      const fraction=(1-i/(nodes-1))*rate*dt/dx
      T[i]=mix(T[i],T[i+1],fraction)
      v[i]=mix(v[i],v[i+1],fraction)
      peak[i]=mix(peak[i],peak[i+1],fraction)
    }
    peak[i]=Math.max(peak[i],T[i])
    char+=depth*(1-v[i])
    through=out
    k=kNext
  }
  sh.charDepth=char
  sh.pyrolysis+=gas
  sh.gasRate=mix(sh.gasRate,gas/dt,1-Math.exp(-dt/.12))
}

export function conduct(sh:Avcoat,dt:number,sky=255){
  if(dt<=0)return
  const n=Math.ceil(dt*60)
  for(let i=0;i<n;i++)substep(sh,dt/n,sky)
  sh.coldLoad+=sh.coldFlux*dt
  sh.coldPeak=Math.max(sh.coldPeak,sh.coldFlux)
  sh.energy+=sh.heat*dt
  sh.peakTemp=Math.max(sh.peakTemp,sh.layers[0])
  sh.peakFlux=Math.max(sh.peakFlux,sh.heat)
}

// For comparison with TN D-5969 fig. 17b. Distance to the 1000 °F
// isotherm measured from the *original* face includes the lost material.
// charDepth integrates reacted fraction left in the shield instead.
export function penetration(sh:Avcoat){
  const threshold=(1000+459.67)/1.8
  const k=sh.maxima.findIndex(x=>x<threshold)
  if(k===0)return sh.ablated
  if(k<0)return sh.thickness
  const a=sh.maxima[k-1],b=sh.maxima[k]
  const index=k-1+(a-threshold)/(a-b)
  return mix(sh.ablated,sh.thickness,index/(nodes-1))
}

export function aeroHeating(sh:Avcoat,rho:number,v:number,t:number,mach:number,theta=20,
  station:Station=stations.wind){
  loadColumn(sh,rho,v,t,mach,theta,station,referenceConvection(rho,v),shockRadiation(rho,v))
}

export function initProfile(){
  const column=(s:Station)=>initAvcoat(s.inches*.0254)
  return {center:column(stations.center),lee:column(stations.lee),
    yaw:column(stations.yaw),shoulder:column(stations.shoulder)}
}
export type HeatProfile=ReturnType<typeof initProfile>
type ShieldFace=Avcoat&{profile:HeatProfile|null}
const flank=['center','lee','yaw','shoulder'] as const

export function heatFace(sh:ShieldFace,rho:number,v:number,t:number,mach:number,theta:number,dt:number,sky:number){
  const base=referenceConvection(rho,v),shock=shockRadiation(rho,v)
  loadColumn(sh,rho,v,t,mach,theta,stations.wind,base,shock)
  conduct(sh,dt,sky)
  if(sh.profile)for(const name of flank){
    const c=sh.profile[name]
    loadColumn(c,rho,v,t,mach,theta,stations[name],base,shock)
    conduct(c,dt,sky)
  }
}

// Spherical face quadrature. Divide the outer annulus into four equal
// azimuths, use both yaw sides, split out the hotter windward shoulder.
// The toroidal fillet and the conical sides are outside this estimate.
const radius=77*.0254,rc=4.694
function cap(u:number){return 2*Math.PI*rc**2*(1-Math.cos(u*radius/rc))}
const center=cap(.36),area=cap(Math.asin(radius/rc)*rc/radius)
const quadrant=(area-center)/4,shoulder=(area-cap(.94))/4
export const areas={center,lee:quadrant,yaw:2*quadrant,shoulder,wind:quadrant-shoulder}
const lostMass=(c:Avcoat)=>c.pyrolysis+c.removed
export function faceLoss(sh:ShieldFace){
  // Checkpoints in progress from the single-column revision keep
  // their original projected-area approximation until the next EI.
  if(!sh.profile)return Math.PI*radius**2*.61*lostMass(sh)
  let result=areas.wind*lostMass(sh)
  for(const name of flank)result+=areas[name]*lostMass(sh.profile[name])
  return result
}
