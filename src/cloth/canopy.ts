import patterns from '../data/garments.json' with {type:'json'}
import {Fabric} from './fabric.ts'
import {clamp,TAU,smooth,mix} from '../flight/math.ts'
import {canopy} from '../flight/entryMotion.ts'
import {mainRadius,drogueRadius,mainLines,drogueLines} from '../flight/cluster.ts'

const cut=patterns.canopy
export const toMetres=.3048
export const suspension=(main:boolean)=>main?mainLines:drogueLines
export const count=(main:boolean)=>main?cut.panels:20
export const stowedRadius=(main:boolean)=>main?cut.r:16.5*.5*toMetres
export const inflation=(main:boolean,elapsed:number)=>Math.sqrt(canopy(elapsed,main))
const dt=1/60

/** A reduced membrane model. Solve a radial degree of freedom for each seam
 * junction against the pressure-supported envelope. Tension couples adjacent
 * gores and rings. Interpolate into the higher resolution geometry frame and
 * add panel slack. Air loading uses the entry solver's dynamic pressure. */
export class Canopy extends Fabric{
  readonly gores:number
  readonly rings:number
  readonly radius:number
  readonly uCos:Float32Array
  readonly uSin:Float32Array
  private offsets:Float32Array
  private speeds:Float32Array
  private load:Float32Array
  private clockAt=-1
  private accumulated=0
  constructor(readonly main:boolean,readonly seed:number,readonly pilot=false){
    const gores=pilot?12:count(main),rings=main?cut.rings:pilot?8:14
    super(gores*3,rings*4+1,true)
    this.gores=gores
    this.rings=rings
    this.radius=pilot?7.2*.5*toMetres:stowedRadius(main)
    const size=gores*(rings+1)
    this.offsets=new Float32Array(size)
    this.speeds=new Float32Array(size)
    this.load=new Float32Array(size)
    this.uCos=Float32Array.from({length:this.w},(_,i)=>Math.cos(i/this.w*TAU))
    this.uSin=Float32Array.from({length:this.w},(_,i)=>Math.sin(i/this.w*TAU))
    for(let j=0;j<this.h;j++){
      const a=cut.start+cut.arc*j/(this.h-1)
      for(let i=0;i<this.w;i++){
        const r=this.radius*Math.sin(a)
        this.point(i,j,r*this.uSin[i],Math.cos(a)*this.radius,r*this.uCos[i])
      }
    }
  }
  private integratePanel(q:number,opening:number,t:number){
    const n=this.gores,rows=this.rings
    const travel=t*(this.main?4.6:9.5)+this.seed*7.3
    const dynamicPressure=clamp(q/(this.main?80:1000),0,4)
    const o=this.offsets,vel=this.speeds,F=this.load
    for(let j=0;j<=rows;j++)for(let i=0;i<n;i++){
      const a=TAU*i/n
      const k=j*n+i
      const before=j*n+(i+n-1)%n,after=j*n+(i+1)%n
      const width=o[before]+o[after]-2*o[k]
      const meridian=o[k<=n-1?k:k-n]+o[j<rows?k+n:k]-2*o[k]
      const pulsation=Math.cos(2*a+travel+j*.31)*.24+Math.sin(5*a-j*.41-travel*.86)*.18+Math.sin(travel*.59)*.122
      const force=pulsation*dynamicPressure*opening
      F[k]=force+(width*38+meridian*27-o[k]*32)-vel[k]*3.74
    }
    for(let j=0;j<o.length;j++){
      vel[j]+=dt*F[j];o[j]=clamp(o[j]+dt*vel[j],-.072,.089)
    }
  }
  frame(t:number,q:number,fall=0,areaRatio?:number,wet=0){
    if(t===this.clockAt&&fall<=0)return
    if(t<this.clockAt||t-this.clockAt>.52){
      this.offsets.fill(0);this.speeds.fill(0);this.accumulated=0
    }
    const inflate=areaRatio===undefined?inflation(this.main,t):Math.sqrt(clamp(areaRatio))
    const opening=Math.max(.027,inflate)
    this.accumulated+=clamp(t-this.clockAt,0,.12)
    while(this.accumulated>=dt){
      this.integratePanel(q,inflate,t-this.accumulated)
      this.accumulated-=dt
    }
    this.clockAt=t
    const p=this.p,n=this.gores
    const maxR=this.pilot?.79:this.main?mainRadius:drogueRadius
    const wind=t*(this.main?1.6:4)+this.seed
    // Keep the skirt constrained by its reefing line even when the
    // projected dome above it is already filling. Rings are numbered
    // outwards from the vent. Source NVR-6431, figs 3, 13.
    const reef=this.main?mix(22*toMetres,62*toMetres,smooth(7.39,8.34,t)):266*.0254
    const limit=mix(reef/TAU,maxR,this.pilot||areaRatio!==undefined?1:
      this.main?smooth(11.39,12.69,t):smooth(10.58,11.16,t))
    const flat=wet*wet
    const dome=maxR*opening
    const fold=Math.min(1,fall+flat)
    for(let j=0;j<this.h;j++){
      const v=j/(this.h-1),a=cut.start+cut.arc*v
      const band=Math.sin(j*Math.PI/4)**2,ring=Math.min(this.rings-1,j>>2)
      const rim=smooth(.58,1,v)*Math.max(0,dome-limit)
      const r=dome*Math.sin(a)/Math.sin(cut.start+cut.arc)-rim
      const cone=.344
      const height=(a<cone?Math.cos(cone)+(Math.sin(cone)-Math.sin(a))*Math.tan(cone):Math.cos(a))-Math.cos(cut.start+cut.arc)
      const y=height*this.radius*(.714+.544*(1-opening))
      const drop=fold*Math.sin(v*8+wind*.83)
      for(let i=0;i<this.w;i++){
        const k=(j*this.w+i)*3
        const ix=ring*n+Math.floor(i/3)
        const deflect=mix(this.offsets[ix],this.offsets[ix+n],(j-4*ring)*.25)
        const billow=(i%3===0?0:1)*.013+band*.017
        const slack=fold*Math.sin(i*.296+drop+2.84*v)
        // Fluid inertia drives the large modes. Water contact flattens
        // fabric that has lost internal pressure into streaming folds.
        const radial=r*(.99+deflect+billow)+maxR*fold*(.23+.087*slack)*Math.sin(a)
        const x=radial*this.uSin[i],z=radial*this.uCos[i]
        const flap=band*.013*this.radius+deflect*y*.36
        p[k]=x+fold*.081*y*Math.sin(1.76*v+wind)+.07*slack
        p[k+2]=z+fold*y*.19+drop*.37
        p[k+1]=(y+flap)*(1-.98*flat)+.084*slack+.035*this.radius*fold*this.uSin[(i*6)%this.w]*(1-.86*flat)
      }
    }
  }
}
