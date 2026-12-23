import {Tube} from './tube.ts'
import {palmPoint} from './gripJoint.ts'
import type {Matrix4} from 'three'
import {M,V,child,type Frame} from '../gpu/geometry.ts'
import {job} from '../flight/fieldwork.ts'
import {coreTools,coreYield} from '../flight/coring.ts'
import type {State} from '../flight/state.ts'
import {assemble,rodMass,boxMass,type Mass} from './handLoad.ts'
import {block,drum,tubeBetween,type Fixture} from './contactGeometry.ts'
import {origin} from './fieldKit.ts'
import {pickup,setPart,type Bench,type Hands} from './handling.ts'
import type {HandSpace} from './handSpace.ts'
import {type Material,type Work} from './workpiece.ts'
import type {Coring} from './driveTube.ts'
import {Bore,face,anvil,socketHeight as shoulder} from './bore.ts'

const up=V(0,1),down=V(0,-1)
const post=(y:number,r:number,b:number)=>drum(r,(b-y)/2,M(0,(b+y)/2))
const shaft=[post(0,.019,.050),post(.05,.01143,.465),post(.465,.01555,.598),
  tubeBetween(V(-.0775,.567),V(.0775,.567),.0106),anvil]
const barrel=post(.021,.01336,.349),spigot=post(.349,.014,.399),bit=post(0,.014,.024)
const mounted=[bit,barrel,spigot].map(p=>({...p,at:M(0,-shoulder).multiply(p.at)}))
const steel=[post(0,.016,.200),post(.20,.011,.374),
  block(.042,.018,.0185,M(.003,.391)),block(.026,.009,.014,M(-.063,.4)),face]
const steelMass=assemble(rodMass(.28,.391,V(0,.17),.014),boxMass(coreTools.hammer-.28,.16,.036,.037,V(-.003,.391)))
const shaftMass=assemble(rodMass(.468,.61,V(0,.305)),boxMass(coreTools.extension-.468,.155,.023,.023,V(0,.57)))
function tool(name:string,mass:Mass,parts:Fixture[]):Material{
  return {name,mass,parts,free:{mass:mass.mass,inertia:mass,parts,friction:.61,restitution:.124,ccd:true}}
}
const hammer=tool('hammer',steelMass,steel)
const extension=tool('extension',shaftMass,shaft)
const coupled=tool('extension',assemble(shaftMass,rodMass(coreTools.tube,.399,V(0,.2-shoulder))),[...shaft,...mounted])
const rest=(key:string,at:Matrix4)=>({key,at,range:0.004,angle:.082})
const contact=(b:Bench,name:string,id:number)=>b.items.get(name)?.joints[id].holding
const rack=(table:Matrix4,id:number)=>child(table,id?-.721:-.79,-.506,-.206)
const hold=(h:Hands,id:number,y:number,r:number,reverse=false)=>({
  ...pickup(h,id,V(0,y),reverse?down:up,r,0),force:id===2?195:104,torque:9,play:0,lever:true
})
const walls=[
  block(.24,.011,.135,M(0,.011)),
  ...[-1,1].flatMap(i=>[block(.003,.086,.135,M(.237*i,.086)),block(.238,.086,.003,M(0,.086,.134*i))])
]
// The pull of the two men has the tube off the extension at this moment of the job, s, measured
// in a run without a break. For a jump to later than that.
const partsAt=25.98
export class Corer{
  readonly samples:Bore[]=[]
  tube=new Tube()
  readonly barrels:Tube[]=[]
  private filled?:Material
  private depth=0
  private loaded(){
    const {id,depth}=this.hole
    if(depth===0)return coupled
    if(this.filled&&this.depth===depth)return this.filled
    const dirt=coreYield(id,depth)
    const com=V(0,.021+dirt.length*.5-shoulder)
    const mass=assemble(coupled.mass,rodMass(dirt.mass,dirt.length,com,.01))
    this.depth=depth
    return this.filled=tool('extension',mass,coupled.parts)
  }
  hole:Bore
  joined=false
  split=false
  constructor(id:number){this.hole=new Bore(id)}
  solve(b:Bench,f:Frame,q:Coring,table:Matrix4,box:Matrix4,bulk:Matrix4,h:Hands,space:HandSpace){
    const {t,prep,id,slide}=q
    const previous=b.items.get('extension')
    const init=!previous
    const seat=child(rack(table,id),0,shoulder,0)
    const port=rest('slot'+id,seat)
    const start=rest('bracket',child(seat,0,.089,0,0,-.824))
    const slot=rest('clip',child(table,-.936,.221,-.174))
    const fitting=prep>0&&prep<22.43
    if(init||this.hole.id!==id){
      this.tube=this.barrels[id]=new Tube()
      this.split=t>partsAt
      this.joined=!this.split&&(init?(t>0||prep>=19):previous.stand?.key===port.key)
      this.filled=undefined
      this.hole=this.samples[id]=new Bore(id)
      this.hole.seed(q.drive,q.handle)
    }
    space.add({name:'sample case',parts:walls,base:box})
    space.add({name:'bulk case',parts:[block(.24,.1,.135,M(0,.1))],base:bulk})
    if(!id)space.add({name:'spare',parts:[barrel,spigot,bit],base:rack(table,1)})
    if(!this.joined&&!this.split)space.add({name:'waiting tube',parts:[barrel,spigot,bit],base:rack(table,id)})
    const both=contact(b,'extension',3)&&contact(b,'extension',0)
    const pull=both&&previous&&h[0]&&h[1]&&h[0].limbs[0].holding
      ?palmPoint(h[1].limbs[1]).sub(palmPoint(h[0].limbs[0])).dot(up.clone().transformDirection(previous.frame))-(shoulder+.451-.211):0
    if(t>25.80&&pull>.008){this.split=true;this.joined=false}
    const left=hold(h,3,fitting?.395:.451-.522*slide,fitting?.01143:.0159)
    const insert=fitting&&prep>16.18
    const store=t>=29
    const joined=this.joined
    const aim=q.handle
    const home=rest('slot'+(1-id),child(rack(table,1-id),0,shoulder,0))
    const fixed=fitting&&prep<16.18?start:store?home:t<1.093&&joined?port:undefined
    const offer=t>24.44&&t<27
    const right=hold(h,0,.211-shoulder,.01336)
    const grips=[{...left,feed:slide>0}]
    if(t>29.79||fitting&&prep>19.7)grips.length=0
    if(offer&&joined)grips.push({...right,feed:false})
    const w:Work={aim,hands:grips,support:fixed??(insert?port:undefined),seed:{frame:aim,stand:store&&t<29.715?undefined:fixed}}
    if(insert&&!joined||store&&!id){
      const target=insert?port:home
      // Only the concentric male plug can enter the socket. The
      // 36 mm boss keeps the barrel and shoulder clear of each other.
      w.ignore=(n,part)=>{
        if(part!==shaft[0]||n!==(insert?'waiting tube 1':'spare 1'))return false
        const at=previous?.frame??q.handle
        const d=origin(at).applyMatrix4(target.at.clone().invert())
        return Math.hypot(d.x,d.z)<.005&&d.y>-.004&&up.clone().transformDirection(at).y>.998
      }
    }
    if(joined&&t>=5&&t<=18){
      w.ground=this.hole.floor
      w.constrain=(body,dt)=>this.hole.constrain(body,dt,!!contact(b,'extension',3))
    }
    let mat=joined?this.loaded():extension
    if(joined&&this.hole.inserted>.04)mat={...mat,free:undefined}
    const load=b.run(mat,w,space)
    if(!this.split&&load.stand?.key===port.key&&insert&&contact(b,'extension',3))this.joined=true
    q.handle=load.frame
    setPart(f,'extension',q.handle)
    if(joined){
      q.tube=child(q.handle,0,-shoulder,0)
      for(const part of ['coreTube','coreBit','coreCoupling'])setPart(f,part,q.tube,id)
    }
    else if(!this.split&&q.tube){
      q.tube=rack(table,id)
      for(const part of ['coreTube','coreBit','coreCoupling'])setPart(f,part,q.tube,id)
    }
    space.add({name:'extension',base:q.handle,parts:mat.parts})
    if(this.split&&q.tube)this.tube.solve(b,q,f,h,space,table,box,load,init)
    if(q.soil&&q.tube)f.instances.set(q.tube.clone().multiply(q.soil.local).elements,24*q.soil.index)
    const holding=t>.04&&t<25.717
    const support=t<.922||t>24.8?slot:undefined
    const swing=b.run(hammer,{aim:q.hammer,hands:holding?[hold(h,2,.078,.0152,true)]:[],
      support,seed:{frame:q.hammer,stand:support&&t<1||t>=25.506?slot:undefined},
      constrain:joined?(body)=>this.hole.blow(body,load.body,space,V(0,.078)):undefined},space)
    q.drive.depth=this.hole.depth
    q.drive.impacts=this.hole.strikes
    q.drive.force=this.hole.force
    q.hammer=swing.frame
    setPart(f,'hammer',q.hammer)
    q.head=child(q.hammer,.071,.391,0)
  }
}
export function coreWork(b:Bench,s:State,f:Frame,q:Coring,station:{table:Matrix4,box:Matrix4,bulkBox:Matrix4},hands:Hands,space:HandSpace){
  const {done}=s.astronaut
  const {table,box,bulkBox}=station
  const prior=b.get<Corer>('corer')
  if(prior)for(let id=0;id<2;id++){
    if(done<(id?job.coreB:job.coreA)||q.active&&q.id===id)continue
    prior.barrels[id]?.rest(b,q,f,space,table,box,id)
  }
  if(!q.active&&!(done===job.reflector&&q.prep>14.25)&&!(done===job.coreA&&prior))return
  const task=b.keep('corer',()=>new Corer(q.id))
  task.solve(b,f,q,table,box,bulkBox,hands,space)
}
