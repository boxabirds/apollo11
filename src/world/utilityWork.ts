import {MOON_G} from '../flight/dynamics.ts'
import {FabricFlap} from '../cloth/utilityFlap.ts'
import {fingerParts} from './limbContact.ts'
import type {Matrix4} from 'three'
import {M,V,type Frame} from '../gpu/geometry.ts'
import {type State} from '../flight/state.ts'
import {barrel,hemGrip,loop,tab,type Transfer} from './filmHandoff.ts'
import {Guide} from './guide.ts'
import {block,drum,tubeBetween} from './contactGeometry.ts'
import {boxMass} from './handLoad.ts'
import {pickup,setPart,instance,type Bench,type Hands,type Operators} from './handling.ts'
import {seated,restingFilm,utility,type Utility} from './stereoParts.ts'
import {origin,pos} from './fieldKit.ts'
import type {HandSpace} from './handSpace.ts'

const walls=[
  block(.091,.109,.004,M(0,-.108)),
  block(.088,.104,.0035,M(0,-.108,.086)),
  block(.005,.106,.043,M(.086,-.108,.043)),
  ...[-.004,-.212].map(y=>block(.088,.0045,.043,M(0,y,.043))),
  block(.042,.071,.004,M(.027,-.108,.093)),
  block(.014,.054,.022,M(.098,-.142,.067))
]
const lid=[block(.108,.005,.047,M(0,0,.046))]
const hem=[
  block(.108,.033,.004,M(0,-.031,.002)),
  tubeBetween(V(-.022,-.066,.018),V(.022,-.066,.018),.006)
]

export function utilitySurfaces({pocket,flap,apron}:Utility){
  return [{name:'utility pocket',base:pocket,parts:walls},
    {name:'utility flap',base:flap,parts:lid},{name:'utility tab',base:apron,parts:hem}]
}

// The steel rims project beyond the film. The loop has space beneath
// it for the tip of the receiving glove. Mass in kg is an estimate.
export const spool={name:'stereo film',mass:boxMass(.114,.052,.057,.052),rolling:4.7,parts:[
  drum(.026,.0285),block(.008,.02,.0095,M(.022,-.002)),
  drum(.016,.006,M(0,.035)),tubeBetween(V(-.014,.063),V(.014,.063),.003),
  ...[-1,1].map(k=>tubeBetween(V(k*.014,.035),V(k*.014,.063),.003))
]}
const nominal=restingFilm

/** The magazine can fall past the pilot. It travels with him only
 * after the lower rim has gone through the opening and found the seam. */
export class UtilityLoad{
  inside=false
  seat?:Matrix4
  observe(bay:Utility,at:Matrix4,open:number,free:boolean){
    const local=bay.mouth.clone().invert().multiply(at)
    const bottom=pos(local,0,-.0285,0),top=pos(local,0,.0285,0)
    const fits=(q:typeof top)=>Math.abs(q.x)<.081&&q.z>.024&&q.z<.062
    if(!this.inside&&open>.86&&bottom.y<-.018&&fits(bottom))this.inside=true
    if(this.inside&&(!fits(bottom)||bottom.y>.003))this.inside=false
    const x=V(0,1).transformDirection(local).x
    const edge=Math.min(bottom.x,top.x)-.026*Math.sqrt(Math.max(0,1-x*x))
    if(this.inside&&free&&fits(top)&&pos(local,0,.066,0).y<-.002&&edge<-.097)this.seat=local
  }
}

export function utilityLoad(bench:Bench,t:number){
  return bench.keep('utility load',()=>{
    const stack=new UtilityLoad()
    if(t>=43.35){
      stack.seat=nominal
      stack.inside=true
    }
    return stack
  })
}

/** The commander's right glove peels the tab, the pilot holds the
 * edge, and the commander feeds the cassette by its loop with the left. */
export function utilityWork(bench:Bench,s:State,f:Frame,crew:Operators,hands:Hands,space:HandSpace){
  const pilot=crew[1]?.pose,rig=hands[1]
  if(!pilot||!rig||s.phase!=='eva')return
  const leg=rig.limbs[1].leg.upper
  const at=(q:number)=>utility(leg,q,rig.chest)
  const t=s.astronaut.filmAt??0
  const pull=bench.keep('utility flap',()=>new Guide(pilot.utility??0))
  const phase=bench.keep<Transfer|undefined>('film handoff',()=>undefined)
  const contact=(id:number,handle:typeof barrel)=>({...pickup(hands,id),...handle})
  if(phase&&!bench.paused){
    const holds=[]
    if(phase.slide||pull.joints[0].holding)holds.push(contact(0,tab))
    if(phase.support||pull.joints[3].holding)holds.push(contact(3,hemGrip))
    pull.drive(bench.dt,{frame:q=>at(q).apron,handFrame:(q,id)=>id===3?at(q).pocket:at(q).apron,range:[0,1],hands:holds,rate:1.46,
      links:q=>utilitySurfaces(at(q)),
      free:pull.q>0&&pull.q<1?{com:V(0,-.028,.006),inertia:.21**2}:undefined},space)
    if(pull.active.length&&pull.q>.993&&!phase.closing){pull.q=1;pull.speed=0}
    if(pull.active.length&&pull.q<.012&&phase.closing){pull.q=0;pull.speed=0}
  }else if(!phase)pull.release()
  const bay=pilot.utilityFrame=at(pull.q)
  space.add({name:'utility pocket',base:bay.pocket,parts:walls})
  const cloth=pilot.utilityCloth=bench.keep('utility cloth',()=>new FabricFlap())
  const near=t>33&&t<48||!!pull.q
  if(!cloth.clock||near&&!bench.paused){
    const blocks=near?space.obstacles(name=>/arm|hose|coupling|camera |utility pocket/.test(name)):[]
    const gloves=near?space.obstacles(name=>name.includes('palm')):[]
    if(near){
      const at=origin(bay.mouth)
      for(const rig of hands)if(rig)for(const hand of rig.limbs){
        if(origin(hand.glove).distanceToSquared(at)<.45**2)gloves.push(...fingerParts(hand))
      }
    }
    cloth.update(bay,bench.dt,MOON_G,pull.q,pull.joints[0].holding,blocks,gloves)
  }
  if(near)space.add({name:'utility flap',base:bay.mouth,parts:cloth.panels()})
  else{
    space.add({name:'utility flap',base:bay.flap,parts:lid})
    space.add({name:'utility tab',base:bay.apron,parts:hem})
  }
  if(t<28.16)return {bay,pull}
  const previous=utilityLoad(bench,t)
  const camera=instance(f,'closeupCamera')
  const rack=camera&&{key:'stereo camera',at:seated(camera).cassette}
  const support=t<28.77?rack:previous.seat?{key:'utility',at:bay.mouth.clone().multiply(previous.seat)}:undefined
  const goal=instance(f,'goldCassette')??support?.at??bay.mouth.clone().multiply(nominal)
  const grips=[]
  if(!phase||phase.catch)grips.push(contact(3,barrel))
  if(phase?.feed||bench.items.get(spool.name)?.joints[1].holding)grips.push(contact(1,loop))
  const film=bench.run(spool,{aim:goal,hands:grips,support,source:rack},space)
  if(!previous.seat&&!bench.paused){
    previous.observe(bay,film.frame,pull.q,!film.active.length)
    if(previous.seat&&!film.settle({key:'utility',at:film.frame}))previous.seat=undefined
  }
  pilot.stereoFilm=false
  if(t>=43.35)f.draw('goldCassette',film.frame)
  else setPart(f,'goldCassette',film.frame)
  space.add({name:spool.name,base:film.frame,parts:spool.parts})
  return {bay,pull,previous,film,goal,phase}
}
