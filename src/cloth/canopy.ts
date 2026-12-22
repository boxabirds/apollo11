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
/** Columns of cloth per gore. Column 0 is a suspension line. */
export const goreSteps=4
const bulge=[0,.76,1,.76] // of a gore's swelling, at each column
const sailCurve=[0,.62,1,.86] // of a sail's swelling, from its upper hem down
// Estimates from S72-36293 and S71-41999, for how far the cloth stands out.
const openBulge=.17,ribbonBulge=.1 // of a gore's width, when the canopy is full
const flute=.42 // of the spare width that a reefed gore folds outwards
const hemDrop=.2,ribbonHem=.03 // how far the skirt hangs between two lines, of a gore's width
const hemTuck=.045 // the lines draw the skirt in by this share of its radius
const sailSwell=.1 // metres
const firstSail=5
const ventAngle=.05 // rad from the crown, a vent of about a twentieth of the span
// The mains breathe about the steady size. The drogues shake in the wake.
const breath=.024,breathRate=1.31 // share of the radius, rad/s
const shake=.022,shakeRate=23
const soft=.55 // metres over which one canopy gives way to another

/** A neighbour's skirt, as an upright plane in the canopy's own frame. */
export type Contact={x:number,z:number,limit:number}
const pressed=(s:number,limit:number)=>s<=limit-soft?s:limit-soft*Math.exp(-(s-limit+soft)/soft)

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
  private beat=-1
  private clockAt=-1
  private accumulated=0
  constructor(readonly main:boolean,readonly seed:number,readonly pilot=false){
    const gores=pilot?12:count(main),rings=main?cut.rings:pilot?8:14
    super(gores*goreSteps,rings*4+1,true)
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
      const a=ventAngle+(cut.start+cut.arc-ventAngle)*j/(this.h-1)
      for(let i=0;i<this.w;i++){
        const r=this.radius*Math.sin(a)
        this.point(i,j,r*this.uSin[i],Math.cos(a)*this.radius,r*this.uCos[i])
      }
    }
  }
  private integratePanel(q:number,opening:number,beat:number){
    const n=this.gores,rows=this.rings
    const travel=beat*(this.main?2.3:9.5)+this.seed*7.3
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
  /** t is the flight's own time since deployment and drives the inflation. clock
   * runs with the picture, so that a fast descent does not make the cloth buzz. */
  frame(t:number,q:number,fall=0,areaRatio?:number,wet=0,clock=t,contacts:readonly Contact[]=[]){
    if(t===this.clockAt&&clock===this.beat&&fall<=0)return
    if(t<this.clockAt||t-this.clockAt>.52){
      this.offsets.fill(0);this.speeds.fill(0);this.accumulated=0
    }
    const inflate=areaRatio===undefined?inflation(this.main,t):Math.sqrt(clamp(areaRatio))
    const opening=Math.max(.027,inflate)
    this.accumulated+=clamp(t-this.clockAt,0,.12)
    while(this.accumulated>=dt){
      this.integratePanel(q,inflate,clock-this.accumulated)
      this.accumulated-=dt
    }
    this.clockAt=t;this.beat=clock
    const p=this.p,n=this.gores
    const maxR=this.pilot?.79:this.main?mainRadius:drogueRadius
    const wind=clock*(this.main?1.6:4)+this.seed
    // Keep the skirt constrained by its reefing line even when the
    // projected dome above it is already filling. Rings are numbered
    // outwards from the vent. Source NVR-6431, figs 3, 13.
    const reef=this.main?mix(22*toMetres,62*toMetres,smooth(7.39,8.34,t)):266*.0254
    const limit=mix(reef/TAU,maxR,this.pilot||areaRatio!==undefined?1:
      this.main?smooth(11.39,12.69,t):smooth(10.58,11.16,t))
    const flat=wet*wet
    const fold=Math.min(1,fall+flat)
    const life=(1-fold)*inflate
    const swell=1+life*(this.main?breath*(Math.sin(clock*breathRate+this.seed*2.1)+.4*Math.sin(clock*breathRate*1.73+this.seed)):
      shake*(Math.sin(clock*shakeRate+this.seed*1.9)+.6*Math.sin(clock*shakeRate*.61)))
    const dome=maxR*opening*swell
    const belly=this.main?openBulge:ribbonBulge
    const end=cut.start+cut.arc,crown=Math.sin(end)
    for(let j=0;j<this.h;j++){
      const v=j/(this.h-1),a=ventAngle+(end-ventAngle)*v
      const band=Math.sin(j*Math.PI/4)**2,ring=Math.min(this.rings-1,j>>2)
      const rim=smooth(.58,1,v)*Math.max(0,dome-limit)
      const r=(dome*Math.sin(a)/crown-rim)*(1-hemTuck*smooth(.84,1,v)*life)
      // Cloth between two lines, and the chord it has to bridge.
      const cloth=maxR*Math.sin(a)/crown*TAU/n,chord=Math.min(cloth,Math.max(0,r)*TAU/n)
      const spare=Math.sqrt(cloth*cloth-chord*chord)
      const sail=this.main&&ring>=firstSail?sailSwell*sailCurve[j-4*ring&3]*inflate:0
      const hem=j===this.h-1?(this.main?hemDrop:ribbonHem)*chord:0
      const ripple=this.main?0:.035*maxR*life*v**4
      const cone=.344
      const height=(a<cone?Math.cos(cone)+(Math.sin(cone)-Math.sin(a))*Math.tan(cone):Math.cos(a))-Math.cos(end)
      const y=height*this.radius*(.714+.544*(1-opening))*(2-swell)
      const drop=fold*Math.sin(v*8+wind*.83)
      for(let i=0;i<this.w;i++){
        const k=(j*this.w+i)*3
        const gore=i>>2,ix=ring*n+gore,column=bulge[i&3]
        const deflect=mix(this.offsets[ix],this.offsets[ix+n],(j-4*ring)*.25)
        const uneven=.72+.56*((gore*.618034+this.seed*.37)%1)
        const billow=column*(belly*chord+flute*spare*uneven+sail)
        const slack=fold*Math.sin(i*.296+drop+2.84*v)
        // Fluid inertia drives the large modes. Water contact flattens
        // fabric that has lost internal pressure into streaming folds.
        const wave=ripple?ripple*Math.sin(TAU*3*i/this.w+clock*shakeRate*1.37+this.seed):0
        const radial=r*(1+deflect)+billow+wave+maxR*fold*(.23+.087*slack)*Math.sin(a)
        let x=radial*this.uSin[i],z=radial*this.uCos[i]
        for(const c of contacts){
          const reach=x*c.x+z*c.z,give=pressed(reach,c.limit)-reach
          x+=c.x*give;z+=c.z*give
        }
        const flap=(this.main?0:band*.006*this.radius)+deflect*y*.36-hem*column
        p[k]=x+fold*.081*y*Math.sin(1.76*v+wind)+.07*slack
        p[k+2]=z+fold*y*.19+drop*.37
        p[k+1]=(y+flap)*(1-.98*flat)+.084*slack+.035*this.radius*fold*this.uSin[(i*6)%this.w]*(1-.86*flat)
      }
    }
  }
}
