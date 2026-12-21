import {M,V,type Frame} from '../gpu/geometry.ts'
import {job} from '../flight/jobs.ts'
import type {State} from '../flight/state.ts'
import {curtain,level,panelAt,peel,phase,station,tableTape,tapeAt} from './fieldKit.ts'
import {Guide} from './guide.ts'
import {block,tubeBetween} from './contactGeometry.ts'
import type {HandSpace} from './handSpace.ts'
import {pickup,setPart,type Bench,type Hands} from './handling.ts'

const ends=[-.651,-.366],horizontal=V(1)
const bar=[tubeBetween(V(-.248),V(.248),.011)]
const bridge=[
  block(.523,.011,.168,M(0,0,-.168)),
  block(.0935,.011,.085,M(-.429,0,-.421)),
  block(.2375,.011,.085,M(.249,0,-.421))
]
const range=[0,1] as const

export function stationWork(bench:Bench,s:State,f:Frame,hands:Hands,space:HandSpace){
  const t=phase(s,job.station)
  if(s.phase!=='eva'||!t)return
  const base=station(s)
  const roll=bench.keep('blanket',()=>new Guide(peel(t)))
  const table=bench.keep('table',()=>new Guide(level(t)))
  if(roll.q<1){
    if(t<4.21||roll.q>0){
      const grabs=[-.159,.159].map((x,i)=>pickup(hands,i,V(x,0,-.08),horizontal,.008,.043))
      roll.drive(bench.dt,{range,frame:q=>curtain(base,q).handle,parts:bar,hands:t<4.21?grabs:[],
        minimum:2,rate:1.7,free:{com:V(),inertia:.697**2}},space)
      if(roll.q>.999)roll.q=1
    }
    const {handle,roll:wound,blanket}=curtain(base,roll.q)
    setPart(f,'mesaBar',handle)
    setPart(f,'mesaBlanket',blanket)
    setPart(f,'mesaRoll',wound)
  }

  if(roll.q===1&&t>=4.21)roll.release()
  const panel=(q:number)=>panelAt(base,q)
  if(table.q<1&&t>8){
    const moving=t<11.714
    const time=moving?t:8
    const frame=(q:number)=>{
      const {grip}=tableTape(base,panel(q),0,time)
      return base.clone().setPosition(grip)
    }
    const pulls=ends.map((x,i)=>pickup(hands,2+i,V(x,.011),horizontal,.006,.024))
    // The eye redirects the load. A shorter run between eye and edge
    // is exactly the length that appears on the glove side.
    if(moving||table.q>0)table.drive(bench.dt,{range,frame,body:panel,parts:bridge,
      hands:moving?pulls:[],minimum:2,rate:1.626,
      free:{com:V(0,0,-.202),inertia:(.412*Math.PI/2)**2/3}},space)
    if(table.q>.994)table.q=1
    const leaf=panel(table.q)
    setPart(f,'sampleTable',leaf)
    for(const [i,x] of ends.entries()){
      const {edge,eye,grip}=tableTape(base,leaf,x,time)
      setPart(f,'mesaTape',tapeAt(edge,eye),i*2)
      setPart(f,'mesaTape',tapeAt(eye,grip),i*2+1)
      setPart(f,'mesaTab',base.clone().setPosition(grip),i)
    }
  }
  if(table.q===1&&t>=11.714)table.release()
  space.add({name:'table',base:panel(table.q),parts:bridge})
  space.add({name:'blanket',base:curtain(base,roll.q).handle,parts:bar})
  return {roll,table}
}
