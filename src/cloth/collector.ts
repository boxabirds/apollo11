import {Fabric} from './fabric.ts'
import {clamp,TAU} from '../flight/math.ts'

// NASA SP-214 pp. 183–185 and RP-1317, SWC. 15 µm flight foil,
// 140 cm total with 130 cm exposed. The preflight handbook's 1.5 mil
// conflicts with the postflight investigators' measurements.
// Conserve material on the reel by equating foil area and annular area.
// A tensioned collector has a straight span with residual winding creases.
const stock=1.4
export const collectorHeight=1.30
const collectorWidth=.30
const foilGauge=15e-6
const spindle=.013
// AS11-40-5873 and the SWC foil-and-reel photograph in the crew
// handbook show two openings in the reinforced skirt. In the wound
// state all remaining material follows the same cylindrical winding.
export const collectorSlot=(i:number,j:number)=>
  j>=183&&((i>=1&&i<21||i>=22&&i<28)&&
    (j>183||i!==1&&i!==20&&i!==22&&i!==27))
export class Collector extends Fabric{
  private fraction=-1
  private bend=0
  private readonly arc=new Float64Array(97)
  constructor(){super(51,193);this.unroll(0)}
  unroll(value:number,bow=0){
    const q=clamp(value),height=q*collectorHeight
    const bend=Math.min(height*.12,Math.max(0,bow))
    if(q===this.fraction&&bend===this.bend)return
    this.fraction=q;this.bend=bend
    // The supporting glove can displace the centre of the strip.
    // Keep the hook and top tangent pinned. The extra arc length
    // comes off the spindle, including on a paused or reversed seek.
    const arc=this.arc,n=arc.length-1
    const excursion=(u:number)=>16*bend*(u*(1-u))**2
    let free=height
    if(bend){
      let last=0
      for(let i=1;i<=n;i++){
        const d=excursion(i/n)
        arc[i]=arc[i-1]+Math.hypot(height/n,d-last)
        last=d
      }
      free=arc[n]
    }
    let cell=1
    const radius=Math.sqrt(spindle**2+(stock-free)*foilGauge/Math.PI)
    for(let j=0;j<this.h;j++){
      const y=stock*(1-j/(this.h-1))-free
      // At arc length y from the free span, conservation of cross-section
      // gives r² = R² − y·gauge/π. Invert the spiral using the average
      // radius so a wound edge cannot drift by a turn as the reel empties.
      const r=y>0?Math.sqrt(radius*radius-y*foilGauge/Math.PI):radius
      const theta=y>0?2*y/(radius+r):0
      let phase=Math.min(0,y),displaced=0
      if(bend&&y<0){
        while(cell<n&&arc[cell]<-y)cell++
        const u=(cell-1+(-y-arc[cell-1])/(arc[cell]-arc[cell-1]))/n
        phase=-height*u
        displaced=excursion(u)
      }
      const wrinkle=Math.sin(Math.max(0,-phase)*Math.PI/Math.max(.0001,height))
      for(let i=0;i<this.w;i++){
        const u=i/(this.w-1),z=(u-.5)*collectorWidth
        const x=.00261*Math.sin(u*3*TAU+phase*1.64)+.00077*Math.sin(u*29-phase*39)
          +.00041*Math.sin(u*6.38+phase*89)+.00032*Math.sin(14*u+phase*58)
        this.p.set([-r*Math.cos(theta)-displaced+wrinkle*x,phase+r*Math.sin(theta),z],(j*this.w+i)*3)
      }
    }
  }
}
