import type {Vector3} from 'three'
import {MOON} from '../flight/dynamics.ts'
import {DEG,clamp} from '../flight/math.ts'
import {solarFraction} from '../flight/solar.ts'

const R=MOON.radius,relief=12000
const slices=9

// In the orbital Moon shader the atmosphere table is idle. The first
// vector describes the solar image's transverse coordinate. The next
// nine floats contain the measured sine of the horizon elevation.
const columns=160

// A small equatorial strip of the same global LOLA field uploaded to the
// GPU. Only used for sunlight on the orbiting ship, never for navigation.
export class LunarHorizon {
  readonly heights:Int16Array
  readonly scale:number
  readonly rows:number
  constructor(raw:Uint16Array,readonly width:number,height:number){
    this.scale=width/(2*Math.PI)
    this.rows=2*Math.round(width*5/360)
    const start=(height-this.rows)/2*width
    this.heights=new Int16Array(this.rows*width)
    // Filterable GPU elevations arrive as binary16 metres. Signed integer
    // metres retain the precision of the four-metre global grid.
    const gain=Array.from({length:32},(_,i)=>2**(i-25))
    for(let i=0;i<this.heights.length;i++){
      const z=raw[start+i]
      this.heights[i]=(z&32768?-1:1)*(1024+(z&1023))*gain[(z>>10)&31]
    }
  }
  private sample(lon:number,lat:number){
    const x=lon*this.scale+this.width/2-.5,y=this.rows/2-.5-lat*this.scale
    const i=Math.floor(x),j=Math.floor(y)
    if(j<0||j>=this.rows-1)return NaN
    const u=x-i,v=y-j
    const left=(i+this.width)%this.width,right=(left+1)%this.width
    const p=j*this.width,q=p+this.width,h=this.heights
    return (h[p+left]*(1-u)+h[p+right]*u)*(1-v)+(h[q+left]*(1-u)+h[q+right]*u)*v
  }

  visible(lon:number,lat:number,r:number,sun:Vector3,radius:number,params?:Float32Array){
    const az=Math.atan2(-sun.x,sun.z)
    const el=Math.asin(sun.y),horizontal=Math.hypot(sun.x,sun.z)
    const pole=Math.sin(lat),base=Math.cos(lat)
    const dip=Math.acos((R-relief)/r),step=.65/this.scale
    // Even from the lowest possible terrain no ridge beyond this
    // angular separation from tangency can project above the horizon.
    const pad=Math.acos((R-relief)/(R+relief))
    // Anchor the sample lattice on the solar terminator as each point
    // on it is nearly stationary during a crossing.
    const start=Math.ceil((Math.max(step,dip-pad)+el)/step)
    const end=Math.ceil((dip+pad+el)/step)
    if(params)params[columns+3]=0
    let light=0,disc=0
    for(let j=0;j<slices;j++){
      const u=(2*j+1)/slices-1
      const bearing=az+u*radius/horizontal
      const east=Math.sin(bearing),north=Math.cos(bearing)
      let horizon=-Infinity
      for(let i=start;i<=end;i++){
        const psi=i*step-el,c=Math.cos(psi),s=Math.sin(psi)
        const y=Math.asin(pole*c+base*s*north)
        const x=lon+Math.atan2(s*east,base*c-pole*s*north)
        const local=R+this.sample(x,y)
        if(!Number.isFinite(local))return solarFraction(R/r,-sun.y,radius)
        const slope=(local*c-r)/(local*s)
        if(slope>horizon)horizon=slope
      }
      if(params)params[columns+4+j]=horizon/Math.hypot(1,horizon)
      const half=radius*Math.sqrt(1-u*u)
      light+=clamp(el-Math.atan(horizon)+half,0,2*half)
      disc+=2*half
    }
    if(params){
      params[columns]=-sun.z/(horizontal*radius)
      params[columns+1]=sun.x/(horizontal*radius)
      params[columns+2]=horizontal
      params[columns+3]=slices
    }
    return light/disc
  }
}

let map:LunarHorizon|undefined
export function installHorizon(raw:Uint16Array,w:number,h:number){
  map=new LunarHorizon(raw,w,h)
}

export function lunarLight(lon:number,lat:number,h:number,sun:Vector3,radius:number,params?:Float32Array){
  if(params)params[columns+3]=0
  const r=R+h
  const sphere=solarFraction(R/r,-sun.y,radius)
  if(!map||h<14000||Math.abs(lat)>3*DEG||sun.y>=0)return sphere
  const el=Math.asin(sun.y)
  if(el+radius<-Math.acos((R-relief)/r)||el-radius>-Math.acos((R+relief)/r))return sphere
  return map.visible(lon,lat,r,sun,radius,params)
}
