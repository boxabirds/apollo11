// Recovery at 13°18' N, 169°09' W. Flight report 4.20 gives 18 knots.
// Photo 1 reported wind from 060°, 4–6 ft seas. The spectral shape and
// partition between swell and wind sea are estimates, not a wave record.
import {DEG,G0,TAU} from './math.ts'
export const seaHeading=51.3*DEG
export const windFrom=60*DEG
export const surfaceKnots=18
export const windSpeed=surfaceKnots*1852/3600
export const lee={x:-Math.cos(windFrom-seaHeading),z:-Math.sin(windFrom-seaHeading)}
export const seaHeight=1.54
export const patches=[387.4,45.13,5.719,.7513] as const
const extent=4
const swellHeight=.876
const seaPeriod=6.04,swellPeriod=9.43
const surfaceTension=.073/1025
const sq=(x:number)=>x*x
export function frequency(k:number){return Math.sqrt(k*(G0+surfaceTension*k*k))}

// Directional JONSWAP, per radian of frequency and direction. Normalise
// the discrete realisation to the requested significant wave height.
function spectrum(omega:number,period:number,gamma:number){
  const peak=TAU/period
  const x=omega/peak
  if(x<.29)return 0
  const sigma=x>1?.09:.07
  return Math.exp(-1.25/x**4)*gamma**Math.exp(-.5*sq((x-1)/sigma))/omega**5
}
function distribution(cos:number,spread:number){
  // Raised cosine with the gamma-function ratio evaluated asymptotically.
  return (.5+.5*cos)**spread*Math.sqrt((spread+.25)/Math.PI)*.5
}
function random(seed:number){
  let u=seed
  return ()=>{
    u=(Math.imul(u,1664525)+1013904223)>>>0
    return (u+.5)*2.3283064365386963e-10
  }
}
export type Mode={kx:number,kz:number,k:number,omega:number,real:number,imag:number,chop:number}
export function amplitudes(n:number,layer:number){
  const sea=new Float32Array(n*n*4)
  const swell=new Float32Array(n*n*2)
  const dk=TAU/patches[layer]
  const rng=random(11071969+layer*173)
  const min=layer?TAU/patches[layer-1]*n/extent:0
  const max=dk*n/extent
  const swellX=Math.cos(227*DEG-seaHeading),swellZ=Math.sin(227*DEG-seaHeading)
  let vSea=0,vSwell=0
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const kx=(i>n/2?i-n:i)*dk,kz=(j>n/2?j-n:j)*dk
    const k=Math.sqrt(kx*kx+kz*kz)
    if(k<=min||k>max)continue
    const dir=(kx*lee.x+kz*lee.z)/k
    const w=frequency(k)
    const dwdk=(G0+3*surfaceTension*k*k)/(2*w)
    const scale=dk*dk*dwdk/k
    const l=4*(i+j*n)
    const shape=4.1+16*Math.exp(-sq((w*seaPeriod/TAU-1)*2.42))
    const density=spectrum(w,seaPeriod,2.412)*distribution(dir,shape)*scale
    const a=Math.sqrt(-2*Math.log(rng())*density)*Math.exp(-sq(.00194*k))
    const angle=rng()*TAU
    sea[l]=a*Math.cos(angle);sea[l+1]=a*Math.sin(angle)
    sea[l+2]=w;sea[l+3]=[1.46,1.26,.844,.43][layer]
    vSea+=a*a
    if(layer===0){
      const swellDir=(kx*swellX+kz*swellZ)/k
      const b=Math.sqrt(-2*Math.log(rng())*spectrum(w,swellPeriod,5.7)*distribution(swellDir,61)*scale)
      const ph=rng()*TAU
      swell[l/2]=b*Math.cos(ph)
      swell[l/2+1]=b*Math.sin(ph)
      vSwell+=b*b
    }
  }
  return {sea,swell,vSea,vSwell}
}
export class Spectrum{
  readonly waves:Float32Array<ArrayBuffer>
  readonly modes:Mode[]=[]
  readonly height:number
  constructor(readonly n:number){
    this.waves=new Float32Array(n*n*4*patches.length)
    const bands=patches.map((_,layer)=>amplitudes(n,layer))
    const mSea=Math.sqrt((seaHeight**2-swellHeight**2)/(8*bands.reduce((v,b)=>v+b.vSea,0)))
    const mSwell=swellHeight/Math.sqrt(8*bands[0].vSwell)
    let v=0
    for(let l=0;l<bands.length;l++){
      const {sea,swell}=bands[l]
      const start=l*n*n*4
      for(let i=0;i<sea.length;i+=4){
        if(sea[i+2]===0)continue
        const a=mSea*sea[i]+mSwell*swell[i/2]
        const b=mSea*sea[i+1]+mSwell*swell[i/2+1]
        this.waves[start+i]=a;this.waves[start+i+1]=b
        this.waves[start+i+2]=sea[i+2];this.waves[start+i+3]=sea[i+3]
        v+=a*a+b*b
      }
    }
    const scale=seaHeight/Math.sqrt(8*v)
    this.height=Math.sqrt(8*v)*scale
    for(let i=0;i<this.waves.length;i+=4){
      const real=this.waves[i]*=scale,imag=this.waves[i+1]*=scale
      if(i>=n*n*4||real**2+imag**2<.00000008)continue
      const u=(i/4)%n,v=Math.floor(i/(n*4)),dk=TAU/patches[0]
      const kx=(u>n/2?u-n:u)*dk,kz=(v>n/2?v-n:v)*dk,k=Math.sqrt(kx*kx+kz*kz)
      this.modes.push({kx,kz,k,real,imag,omega:this.waves[i+2],chop:this.waves[i+3]})
    }
    this.modes.sort((a,b)=>b.real*b.real+b.imag*b.imag-a.real*a.real-a.imag*a.imag)
  }
  // The CPU hull solver evaluates the same low-frequency modes as the GPU,
  // including horizontal displacement. Short ripples average across the hull.
  sample(x:number,z:number,t:number,count=384){
    let h=0,dx=0,dz=0,sx=0,sz=0,vy=0,vx=0,vz=0
    const n=Math.min(this.modes.length,count)
    for(let i=0;i<n;i++){
      const m=this.modes[i]
      const theta=m.kx*x+m.kz*z-m.omega*t
      const c=Math.cos(theta),s=Math.sin(theta)
      const a=m.real*c-m.imag*s,b=m.real*s+m.imag*c
      h+=a;vy+=b*m.omega
      sx-=b*m.kx;sz-=b*m.kz
      const speed=m.chop*m.omega*a/m.k
      vx+=speed*m.kx;vz+=speed*m.kz
      dx-=m.chop*m.kx*b/m.k;dz-=m.chop*m.kz*b/m.k
    }
    return {h,dx,dz,sx,sz,vy,vx,vz}
  }
  surface(x:number,z:number,t:number){
    const a=this.sample(x,z,t)
    const b=this.sample(x-a.dx,z-a.dz,t)
    return this.sample(x-b.dx,z-b.dz,t)
  }
}
let ocean:Spectrum|undefined
export const pacific=()=>ocean??=new Spectrum(256)
