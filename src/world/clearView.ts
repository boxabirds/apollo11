import type {Matrix4,Vector3} from 'three'
import {clamp,mix} from '../flight/math.ts'
import {V} from '../gpu/geometry.ts'

// What can stand between the lens and a man: Eagle's two stages as prisms
// with eight sides, 30 to 60 mm outside the foil, and the planted flag.
const flats=8,apothem=2.55,bottom=1.15,deck=3.2 // m, in Eagle's own frame
const cabin=2.2,roof=6.6 // m
const flagMargin=.4 // m round the cloth, for the man who moves behind it
// The foil seal round the open science bay stands out from the corner it is in.
const bay={side:Math.SQRT1_2,out:3.2,wide:.95,low:1.2,high:2.45} // m
const normals=Array.from({length:flats},(_,i)=>[Math.sin(i*2*Math.PI/flats),Math.cos(i*2*Math.PI/flats)])
/** The cloth of the flag: its corner at the top of the pole and its two edges. */
export type Sheet={corner:Vector3,across:Vector3,down:Vector3}
/** The instrument pallets stand on their base: half the width and depth, and the height, m. */
const palletWide=.35,palletDeep=.4,palletTall=.55
export type Solids={eagle:Matrix4,flag?:Sheet,pallets?:readonly Matrix4[]}
const a=V(),b=V(),n=V(),ray=V()
/** Does the segment a-b, in Eagle's frame, pass through the prism? */
function prism(side:number,low:number,high:number){
  let enter=0,leave=1
  const plane=(from:number,to:number)=>{ // inside where the value is below 0
    if(from>0&&to>0)return false
    if(from>0)enter=Math.max(enter,from/(from-to))
    else if(to>0)leave=Math.min(leave,from/(from-to))
    return enter<leave
  }
  if(!plane(low-a.y,low-b.y)||!plane(a.y-high,b.y-high))return false
  for(const [x,z] of normals)if(!plane(a.x*x+a.z*z-side,b.x*x+b.z*z-side))return false
  return true
}
/** The same for the seal of the bay. Its walls face out, in, and to both sides. */
function seal(){
  const k=bay.side,out=(p:Vector3)=>(p.x-p.z)*k,along=(p:Vector3)=>(p.x+p.z)*k
  let enter=0,leave=1
  const between=(from:number,to:number,low:number,high:number)=>{
    if(Math.max(from,to)<low||Math.min(from,to)>high)return false
    if(from!==to){
      const t=(low-from)/(to-from),u=(high-from)/(to-from)
      enter=Math.max(enter,Math.min(t,u));leave=Math.min(leave,Math.max(t,u))
    }
    return enter<leave
  }
  return between(out(a),out(b),0,bay.out)&&between(along(a),along(b),-bay.wide,bay.wide)&&between(a.y,b.y,bay.low,bay.high)
}
function pallet(){
  let enter=0,leave=1
  for(let k=0;k<3;k++){
    const from=a.getComponent(k),step=b.getComponent(k)-from
    const low=k===1?0:k?-palletDeep:-palletWide,high=k===1?palletTall:k?palletDeep:palletWide
    if(Math.abs(step)<1e-9){if(from<low||from>high)return false;continue}
    const t=(low-from)/step,u=(high-from)/step
    enter=Math.max(enter,Math.min(t,u));leave=Math.min(leave,Math.max(t,u))
  }
  return enter<leave
}
/** `toEagle` and `toPallets` lead from the scene into the frame of each. */
export function blocked(eye:Vector3,goal:Vector3,flag:Sheet|undefined,toEagle:Matrix4,toPallets:readonly Matrix4[]=[]){
  a.copy(eye).applyMatrix4(toEagle);b.copy(goal).applyMatrix4(toEagle)
  if(prism(apothem,bottom,deck)||prism(cabin,deck,roof)||seal())return true
  for(const m of toPallets){
    a.copy(eye).applyMatrix4(m);b.copy(goal).applyMatrix4(m)
    if(pallet())return true
  }
  if(!flag)return false
  n.crossVectors(flag.across,flag.down)
  ray.copy(goal).sub(eye)
  const along=ray.dot(n)
  if(Math.abs(along)<1e-6)return false
  const t=a.copy(flag.corner).sub(eye).dot(n)/along
  if(t<=0||t>=1)return false
  a.copy(eye).addScaledVector(ray,t).sub(flag.corner)
  const w=flag.across.length(),h=flag.down.length(),x=a.dot(flag.across)/w,y=a.dot(flag.down)/h
  return x>-flagMargin&&x<w+flagMargin&&y>-flagMargin&&y<h+flagMargin
}

// The lens may stand lower or higher, and to one side of its own bearing.
const heights=[1,.75,.5,.25,0] // share of the way down to eye level
const turns=[-.6,-.4,-.2,0,.2,.4,.6] // rad
const middle=turns.indexOf(0)
const hidden=3,higher=.5,aside=.6 // cost of a man all covered, of the full height, of a radian
// With no clear place anywhere the shot stays as it was composed.
const elsewhere=.5,clearEnough=.34
// And it does not go round through a place where he is covered.
const passing=2
const better=.2 // how much another place must be worth before the lens sets out
const lookEvery=.15 // s between looks
// Something in the way counts at once, and is forgotten slowly: men come and go.
// In a time lapse they flash past, and only the average counts.
const memory=1.5 // s
const longestGap=1,longestFrame=.1 // s
// Springs without overshoot: up out of the way, down again, and round.
const up=8,down=2.5,round=2 // per s
const ahead=.4 // s: judge the height where the lens is about to be
const soon=.5,running=3 // s and m/s: and where the men are about to be, but not in a time lapse
const slowest=.02 // weight of the shot below which it starts afresh
type Place={x:number,y:number,z:number}
/** Finds, for a shot of a man, how far the lens can come down to eye level
 * and how far round it must go so that nothing large stands in front of him. */
export class ClearView{
  low=1
  turn=0
  private lowRate=0
  private turnRate=0
  private last=-1
  private looked=-1
  private round=middle
  private height=0
  /** How much is covered from every height at every turn, and then at the turn it is passing. */
  private readonly cover=new Float64Array(heights.length*(turns.length+1))
  /** Where the men were at the last look, and where they will be. */
  private readonly was:Vector3[]=[]
  private readonly next:Vector3[]=[]
  private readonly covered=new Float64Array(turns.length)
  private readonly costs=new Float64Array(turns.length)
  private readonly eye=V()
  reset(){this.last=-1}
  /** `place` puts the lens for a share of the way down and a turn. */
  follow(weight:number,targets:readonly Vector3[],solids:()=>Solids,clock:number,place:(low:number,turn:number,out:Place)=>void){
    const gap=clock-this.last,fresh=this.last<0||gap<0||gap>longestGap||weight<slowest
    const dt=fresh?0:Math.min(gap,longestFrame)
    this.last=clock
    if(!targets.length)return
    if(fresh||clock-this.looked>=lookEvery||clock<this.looked){
      const now=solids(),toEagle=now.eagle.clone().invert(),toPallets=now.pallets?.map(m=>m.clone().invert())
      const k=fresh?1:1-Math.exp(-(clock-this.looked)/memory)
      const since=clock-this.looked,known=!fresh&&this.was.length===targets.length&&since>0
      let lapse=false
      targets.forEach((t,i)=>{
        const next=this.next[i]??=V()
        next.copy(t)
        if(known)next.sub(this.was[i]).multiplyScalar(soon/since)
        if(known){
          const fast=next.length()>running*soon
          if(fast)lapse=true
          next.multiplyScalar(fast?0:1).add(t)
        }
        ;(this.was[i]??=V()).copy(t)
      })
      this.was.length=targets.length
      this.looked=clock
      const look=(row:number,turn:number)=>{
        // The best height at this turn.
        let best=0,least=Infinity
        for(let i=0;i<heights.length;i++){
          const h=heights[i],at=row*heights.length+i
          place(h,turn,this.eye)
          let behind=0
          for(let j=0;j<targets.length;j++)if(blocked(this.eye,targets[j],now.flag,toEagle,toPallets)||known&&blocked(this.eye,this.next[j],now.flag,toEagle,toPallets))behind++
          const share=behind/targets.length,c=this.cover[at]=Math.max(lapse?0:share,mix(this.cover[at],share,k))
          const cost=c*(hidden+(turn?elsewhere:0)+elsewhere*h*2)+(1-c)*(higher*(1-h)+aside*Math.abs(turn))
          if(cost<least){least=cost;best=i}
        }
        if(this.cover[row*heights.length+best]>clearEnough)best=heights.indexOf(0)
        return {best,least,covered:this.cover[row*heights.length+best]}
      }
      let goal=this.round,least=Infinity,kept=Infinity
      for(let r=0;r<turns.length;r++){
        const {least:c,covered}=look(r,turns[r])
        this.costs[r]=c;this.covered[r]=covered
      }
      for(let r=0;r<turns.length;r++){
        let c=this.costs[r]
        if(!fresh)for(let q=0;q<turns.length;q++)if((turns[q]-this.turn)*(turns[q]-turns[r])<0)c+=passing*this.covered[q]
        if(r===this.round)kept=c
        if(c<least){least=c;goal=r}
      }
      if(fresh||least<kept-better)this.round=this.covered[goal]>clearEnough?middle:goal
      if(fresh)this.turn=turns[this.round]
      this.height=heights[look(turns.length,this.turn+(fresh?0:this.turnRate*ahead)).best]
    }
    if(fresh){this.low=this.height;this.lowRate=this.turnRate=0;return}
    const lift=this.height<this.low?up:down
    this.lowRate+=((this.height-this.low)*lift*lift-2*lift*this.lowRate)*dt
    this.turnRate+=((turns[this.round]-this.turn)*round*round-2*round*this.turnRate)*dt
    this.low=clamp(this.low+this.lowRate*dt);this.turn+=this.turnRate*dt
  }
}
