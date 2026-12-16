import {atmosphere,EARTH} from './dynamics.ts'
import {G0,clamp,mix,smooth} from './math.ts'
import {launchAir} from './launchAir.ts'
import {au,solarAngle} from './solar.ts'

// Spectral samples ordered like linear RGB. Optical thickness at one
// standard column (Hansen & Travis 1974, wavelength in micrometres).
export const wavelengths=[.650,.550,.450] as const
export const rayleigh=(um:number)=>.008569/um**4*(1+.0113/um**2+.00013/um**4)
const column=101325/G0
const molecular=wavelengths.map(rayleigh)
const aerosolScale=1200
// 10 statute miles visibility (AS-506 A-1, rounded to 16 km). Take a
// 2% contrast threshold and remove the molecular part of extinction.
const capeAOD=aerosolScale*(-Math.log(.02)/16000-molecular[1]*launchAir(0).rho/column)
const capeDust=wavelengths.map(w=>capeAOD*(w/.55)**-1.1)
const oceanDust=wavelengths.map(w=>.08*(w/.55)**-.7)
const R=EARTH.radius,top=R+1e5

// Twelve-point Gauss-Legendre rule on [0,1], with squared variable
// to concentrate samples near the ground or tangent of the light ray.
const nodes=[.00921968287664,.04794137181476,.11504866290285,.20634102285669,
  .31608425050091,.43738329574427,.56261670425573,.68391574949909,
  .79365897714331,.88495133709715,.95205862818524,.99078031712336]
const weights=[.02358766819326,.05346966299766,.08003916427167,.10158371336153,
  .11674626826918,.1245735229067,.1245735229067,.11674626826918,
  .10158371336153,.08003916427167,.05346966299766,.02358766819326]
export function slant(height:number,mu:number,cape=false){
  const r=R+Math.max(0,height)
  const b2=r*r*Math.max(0,1-mu*mu),z=r*mu
  if(z<0&&b2<R*R)return {gas:Infinity,haze:Infinity}
  if(b2>=top*top||z>=0&&r>=top)return {gas:0,haze:0}
  const exit=Math.sqrt(top*top-b2)
  let gas=0,haze=0
  const segment=(u:number,v:number)=>{
    const span=v-u
    for(let i=0;i<nodes.length;i++){
      const t=nodes[i],length=2*t*span*weights[i]
      const h=Math.sqrt(b2+(u+t*t*span)**2)-R
      gas+=length*(cape?launchAir(h):atmosphere(h)).rho
      haze+=length*Math.exp(-h/aerosolScale)
    }
  }
  // Resolve the rapid lapse-rate changes around the tropopause.
  const low=Math.sqrt(Math.max(0,(R+16e3)**2-b2))
  const half=(a:number,b:number)=>{
    if(a<low&&low<b){segment(a,low);segment(low,b)}
    else segment(a,b)
  }
  if(z<0)half(0,Math.min(-z,exit))
  half(Math.max(z,0),exit)
  return {gas:gas/column,haze:haze/aerosolScale}
}
type RGB=[number,number,number]
export function beam(height:number,mu:number,cape=false):RGB{
  const {gas,haze}=slant(height,mu,cape)
  const dust=cape?capeDust:oceanDust
  return [Math.exp(-molecular[0]*gas-dust[0]*haze),
    Math.exp(-molecular[1]*gas-dust[1]*haze),Math.exp(-molecular[2]*gas-dust[2]*haze)]
}
const disc=Array.from({length:12},(_,i)=>{
  const a=(i+1)*Math.PI/13
  return {offset:Math.cos(a),weight:2/13*Math.sin(a)**2}
})
// Resolve the vertical extent of the solar disk when the light grazes
// Earth's limb. Chord-weighted quadrature keeps the area of a bright
// rim near first light. The shader multiplies by geometric visibility.
export function transmission(h:number,mu:number,radius:number,visible:number,cape=false):RGB{
  if(visible<=0)return [0,0,0]
  const alt=Math.asin(clamp(mu,-1,1)),r=R+Math.max(0,h)
  if(h>=1e5&&alt-radius>=-Math.acos(top/r))return [1,1,1]
  if(alt-radius>.06)return beam(h,mu,cape)
  const out:RGB=[0,0,0]
  for(const {offset,weight} of disc){
    const t=beam(h,Math.sin(alt+radius*offset),cape)
    for(let i=0;i<3;i++)out[i]+=t[i]*weight/visible
  }
  return out
}

// MSFC AS-506 Table A-2. Global horizontal, direct normal and diffuse
// horizontal in gram calories cm⁻² min⁻¹. The local clock here is EST.
const records=[
  [.01,0,.01],[.14,.11,.11],[.42,.36,.24],[.77,.54,.40],[.88,.37,.57],[1.46,.52,.98]
]
export function measuredSun(time:number){
  const hour=8+32/60+time/3600
  const k=clamp(hour-6,0,records.length-1)
  const i=Math.min(Math.floor(k),records.length-2)
  const value=(j:number)=>mix(records[i][j],records[i+1][j],k-i)*41840/60
  return {global:value(0),normal:value(1),diffuse:value(2)}
}
export const tsi=1361
// Cloud optical depth above the vehicle is applied by the WebGPU
// weather pass. Its nominal launch direction is mostly unobstructed.
// Retain only the unresolved component of the observed attenuation.
const localVisibility=.986
const veil=measuredSun(0).normal/(tsi*(au/152050758975)**2*beam(0,.594196,true)[1]*localVisibility)

export function daylight(distance:number,height:number,mu:number,visible:number,time:number,cape:boolean){
  const radius=solarAngle(distance),flux=(au/distance)**2
  const direct=transmission(height,mu,radius,visible,cape)
  let diffuse=0,gain=1,cover=1
  if(cape&&height<32800){
    const observed=measuredSun(time)
    // Before launch the clear-sky column varies rapidly with elevation.
    // Use the direct instrument reading where available, then continue
    // the inferred optical depth aloft. Never increase incident sunlight.
    const t=time<0?clamp(observed.normal/(tsi*flux*direct[1]*localVisibility)):veil
    cover=mix(t,1,smooth(8840,11660,height))
    diffuse=observed.diffuse/tsi*(1-smooth(1700,11660,height))
    const pressure=launchAir(height).p/101325
    diffuse+=.065*pressure*smooth(1700,11660,height)*(1-smooth(20e3,32800,height))
    // Matching photographic exposure through the transition from dim
    // dawn to space. Inverse white level, with a floor for lit interiors.
    gain=mix(1/Math.max(.025,direct[1]*cover*flux+diffuse),1,smooth(11660,32800,height))
  }
  for(let i=0;i<3;i++)direct[i]*=flux*cover
  return {direct,diffuse,gain,radius,flux}
}
