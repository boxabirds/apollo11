import type {Matrix4} from 'three'
import {M,V,child,type Frame} from '../gpu/geometry.ts'
import {job} from '../flight/jobs.ts'
import {returnAt,openDelay} from '../flight/bulk.ts'
import type {State} from '../flight/state.ts'
import {Guide} from './guide.ts'
import {block} from './contactGeometry.ts'
import {closures,loopFrames,pos,type Closure} from './fieldKit.ts'
import {pickup,setPart,displace,type Bench,type Hands} from './handling.ts'
import type {HandSpace} from './handSpace.ts'

const xAxis=V(1)
const signs=[-1,1]
const range=[0,1] as const
const lidSkin=[block(.2395,.013,.135,M(0,.185))]
const bar=(hands:Hands,id:number,x=0)=>pickup(hands,id,V(x,0,-.079),xAxis,.007,.043)
const lidAt=(box:Matrix4,angle:number)=>child(box,0,.169,.139,angle).multiply(M(0,-.169,-.139))
const opening=({box,lid}:Closure)=>{
  const r=box.clone().invert().multiply(lid).elements
  return Math.atan2(r[6],r[5])
}

// An unloaded webbing loop folds against its keeper. Its bar is a
// separate grasp from the other loop on the same end of the box.
class Strap extends Guide{
  taut=false
  pull(dt:number,frame:(q:number)=>Matrix4,h:ReturnType<typeof pickup>){
    if(!this.taut){
      this.drive(dt,{frame,hands:[h],range,rate:15})
      if(this.active.length&&this.q>.956){this.taut=true;this.q=1;this.speed=0}
    }else if(!this.joints[h.id].drive(h.hand,frame(1),h,dt)){
      this.taut=false
      this.active.length=0
    }
    if(!this.active.length&&this.q>0){
      const n=Math.ceil(dt*120)
      for(let j=0;j<n;j++){
        this.speed-=(261*this.q+20*this.speed)*dt/n
        this.q=Math.max(0,this.q+this.speed*dt/n)
        if(!this.q)this.speed=0
      }
    }
  }
}

class BoxLid{
  readonly lever:Guide[]
  readonly lower:Strap[]
  readonly upper:Strap[]
  readonly lid:Guide
  readonly limit:number
  working=false
  release(){
    for(const h of [...this.upper,...this.lower]){
      h.release()
      h.taut=false
      h.q=0
      h.speed=0
    }
    this.lid.release()
    for(const cam of this.lever)cam.release()
  }
  constructor(c:Closure,bulk:boolean){
    this.limit=bulk?1.633:1.477
    this.lever=signs.map(()=>new Guide(1-c.closed))
    this.lower=signs.map(()=>new Strap(c.pull))
    this.upper=signs.map(()=>new Strap(c.lift))
    this.lid=new Guide(opening(c))
  }
  step(dt:number,c:Closure,hands:Hands,first:number,sealing:boolean,space:HandSpace){
    const leaf=(angle:number)=>lidAt(c.box,angle)
    const canRotate=!sealing||this.lid.q<.029
    const lid=leaf(this.lid.q)
    for(const [j,k] of signs.entries()){
      const cam=this.lever[j],lower=this.lower[j],upper=this.upper[j]
      const h=bar(hands,first+j)
      lower.pull(dt,q=>loopFrames(c.box,lid,k,1-cam.q,q,0).strip,h)
      upper.pull(dt,q=>loopFrames(c.box,lid,k,1-cam.q,0,q).tab,h)
      cam.active.length=0
      if(canRotate&&lower.taut&&(sealing?cam.q>0:cam.q<1)){
        const frame=(q:number)=>loopFrames(c.box,lid,k,1-q,1,0).strip
        cam.drive(dt,{range,frame,hands:[h],rate:12})
        if(!sealing&&cam.q>.966)cam.q=1
        if(sealing&&cam.q<.064)cam.q=0
      }
    }
    if(this.lever.some(g=>g.q<.974)||(sealing?this.lid.q<=0:this.lid.q>=this.limit)){
      this.lid.active.length=0
      return
    }
    const frame=(q:number)=>c.box.clone().setPosition(pos(leaf(q),0,.188,-.146))
    const tabs=signs.flatMap((k,j)=>this.upper[j].taut?[bar(hands,first+j,k*.157)]:[])
    const free=this.lid.q>.018&&this.lid.q<this.limit-.022
    this.lid.drive(dt,{range:[0,this.limit],frame,hands:tabs,minimum:2,body:leaf,parts:lidSkin,rate:5,
      free:free?{com:V(0,.188,0),inertia:.027}:undefined},space)
    if(!sealing&&this.lid.q>this.limit-.017)this.lid.q=this.limit
    if(sealing&&this.lid.q<.01)this.lid.q=0
  }
  draw(f:Frame,c:Closure,boxIndex:number){
    const leaf=lidAt(c.box,this.lid.q)
    setPart(f,'rockLid',leaf,boxIndex)
    for(const [i,k] of signs.entries()){
      const {cam,strip,tab}=loopFrames(c.box,leaf,k,1-this.lever[i].q,this.lower[i].q,this.upper[i].q)
      const j=2*boxIndex+i
      setPart(f,'rockCam',cam,j)
      setPart(f,'mesaLoop',strip,j*2)
      setPart(f,'mesaLoop',tab,j*2+1)
    }
    const bails=f.names.indexOf('srcBail',boxIndex?f.names.indexOf('srcBail')+2:0)
    if(bails>=0)displace(f,c.lid,leaf,['srcBail'],bails,bails+2)
  }
}

/** First box for bulk soil, second box for documented samples. The
 * pilot opens the latter while the commander is away at Little West. */
export function caseHinges(bench:Bench,s:State,f:Frame,hands:Hands,space:HandSpace){
  const a=s.astronaut
  if(s.phase!=='eva'||a.legacyTransfer)return
  const t=a.workAt
  return closures(f).map((c,i)=>{
    const bulk=i===1,box=bench.keep(bulk?'bulk lid':'documented lid',()=>new BoxLid(c,bulk))
    const preparing=a.boxPrep!=null?a.boxPrep>0&&a.boxPrep<6:a.work===job.coreA&&t<6
    const active=bulk?a.work===job.bulk&&t>returnAt+openDelay+1.9:preparing||a.work===job.seal&&t>4.52&&t<8.89
    if(active){
      box.working=true
      const pilot=!bulk&&a.boxPrep!=null&&a.work!==job.seal
      box.step(bench.dt,c,hands,pilot?2:0,bulk?t>returnAt+openDelay+6:a.work===job.seal,space)
    }else if(box.working){
      box.working=false
      box.release()
    }
    if(active||Math.abs(box.lid.q-opening(c))>.001||box.lever.some(g=>Math.abs(g.q+c.closed-1)>.001))box.draw(f,c,i)
    return box
  })
}
