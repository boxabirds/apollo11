import type {Matrix4} from 'three'
import {M,V,Y,child,type Frame} from '../gpu/geometry.ts'
import {coreTools,coreYield} from '../flight/coring.ts'
import {assemble,rodMass,type Mass} from './handLoad.ts'
import {block,drum,type Fixture} from './contactGeometry.ts'
import {origin,pos} from './fieldKit.ts'
import {pickup,setPart,glove,type Bench,type Hands} from './handling.ts'
import type {HandSpace} from './handSpace.ts'
import {type Material,type Work,type Workpiece} from './workpiece.ts'
import type {Coring} from './driveTube.ts'
import {socketHeight} from './bore.ts'
import {Thread} from './thread.ts'

const up=V(0,1),down=V(0,-1)
const cutter=drum(.014,.012,M(0,.012))
const plug=drum(.0151,.011,M(0,.025))
const wall=drum(.01336,.164,M(0,.185))
const adapter=drum(.014,.025,M(0,.374))
const bitMass=rodMass(.012,.024,V(0,.012),.014)
const capMass=rodMass(.009,.021,V(0,.025),.0151)
const adapterMass=rodMass(.034,.05,V(0,.374),.014)
const skin=rodMass(coreTools.tube-bitMass.mass-adapterMass.mass,.328,V(0,.185),.0134)
const support=(key:string,at:Matrix4,range=.014,angle=.135)=>({key,at,range,angle})
const clip=(key:string,mass:Mass,piece:Fixture)=>({name:key,mass,parts:[piece]})
const center=(frame:Matrix4,mass:Mass)=>mass.com.clone().applyMatrix4(frame)
const inLane=(box:Matrix4,id:number)=>child(box,.197,.039,.099-id*.036,0,0,Math.PI/2)
const radius=.01336

export class Tube{
  readonly screw=new Thread(1.92,.008)
  loose=false
  sealed=false
  out=false
  stowed=false
  private roll=0
  // Keep the same physical objects when the checklist advances. The
  // liner carries the packed tube with the box. A missed part, including
  // the loose coupling, stays wherever the contact solver put it.
  rest(b:Bench,q:Coring,f:Frame,space:HandSpace,table:Matrix4,box:Matrix4,id:number){
    const keep=(name:string,mesh:string,socket?:Matrix4)=>{
      const item=b.items.get(name)
      if(!item)return
      const support=socket&&item.stand?{...item.stand,at:socket}:undefined
      const part=item.material
      const free=part.free??{mass:part.mass.mass,parts:part.parts,friction:.62,restitution:.1,ccd:true}
      const load=b.run(support||part.free?part:{...part,free},{aim:item.frame,hands:[],support},space)
      const at=load.frame
      setPart(f,mesh,at,id)
      space.add({name,base:at,parts:part.parts})
      return at
    }
    const at=keep('core'+id,'coreTube',inLane(box,id).multiply(Y(this.roll)))
    if(!at)return
    const soil=q.columns[id]
    if(soil)f.instances.set(at.clone().multiply(soil.local).elements,24*soil.index)
    if(this.out)keep('bit'+id,'coreBit',child(table,.515+.049*id,.024,-.338).multiply(Y(this.screw.roll)))
    else setPart(f,'coreBit',child(at,0,-this.screw.height,0,0,this.screw.angle),id)
    if(this.sealed)setPart(f,'corePlug',at,id)
    else keep('cap'+id,'corePlug')
    if(this.loose)keep('adapter','coreCoupling')
    else setPart(f,'coreCoupling',at,id)
  }
  solve(b:Bench,q:Coring,f:Frame,h:Hands,space:HandSpace,table:Matrix4,box:Matrix4,driver:Workpiece,initial:boolean){
    const {id,t}=q,name='core'+id
    const start=q.tube!
    const goals=q.detail!
    const dirt=coreYield(id,q.drive.depth)
    const tube=b.items.get(name)
    const lane=support('liner',inLane(box,id),.003,.07)
    // The cylindrical tube can roll freely. Let the bedding catch the
    // bar at its actual roll, only at the bottom of its own lane.
    if(id&&!b.items.has('core0'))space.add({name:'packed tube',base:inLane(box,0),parts:[wall,adapter,plug]})
    if(tube){
      const inSlot=lane.at.clone().invert().multiply(tube.frame)
      this.roll=Math.atan2(inSlot.elements[8],inSlot.elements[10])
      lane.at.multiply(Y(this.roll))
    }
    const pad=support('tray',child(table,.515+.049*id,.024,-.338),0.006,0.16)
    const nest=support('socket',child(table,.743-.082*id,.059,-.338+.005*id,0,0,Math.PI))
    const cut='bit'+id,cap='cap'+id
    if(initial){
      this.screw.angle=t>=27.731?this.screw.stop:goals.rotation*.95993
      this.out=t>27.73
      this.sealed=t>30.08
      this.loose=!!id&&t>26.78
      this.stowed=t>=32.338
    }
    const base=tube?.frame??(initial?start:child(driver.frame,0,-socketHeight,0))
    const take=pickup(h,1,V(0,.014),up,.014,0)
    const close=pickup(h,1,V(0,.024),down,.0151,0)
    const barrel=pickup(h,0,V(0,.211),up,radius,0)
    const attach=(m:Matrix4)=>child(m,0,-this.screw.height,0,0,this.screw.angle)
    if(tube&&!this.out&&t<28.3){
      this.screw.turn(b.dt,attach(base),tube.body,take,tube.joints[0].holding?barrel.hand:undefined)
      if(this.screw.open)this.out=true
    }else this.screw.release()
    const grip=glove(h,0)
    const active=tube?.joints[0].holding
    const tow=!!id&&!this.loose&&active&&origin(driver.frame).distanceTo(pos(base,0,socketHeight,0))>.091
    if(tow)this.loose=true
    const payload=rodMass(dirt.mass,dirt.length,V(0,dirt.length*.5+.024),.01)
    const mass=assemble(skin,payload,...(this.loose?[]:[adapterMass]),...(this.out?[]:[bitMass]),...(this.sealed?[capMass]:[]))
    const work:Material={name,mass,rolling:7.6,parts:[wall,...(this.loose?[]:[adapter]),...(this.out?[]:[cutter]),...(this.sealed?[plug]:[])]}
    const moving=grip&&grip.curl>=.605&&t<32
    const aim=start.clone().multiply(Y(this.screw.roll))
    const give:Work={aim,hands:moving?[{...barrel,play:0,force:66,lever:true}]:[],
      support:this.stowed||!moving?lane:undefined,
      seed:{frame:base,stand:this.stowed?lane:undefined,velocity:initial?goals.launch:driver.body.at(center(base,mass)),spin:initial?undefined:driver.body.spin},
      ignore:(n,part)=>part===adapter&&n.startsWith('extension ')&&origin(driver.frame).distanceTo(pos(base,0,socketHeight,0))<.046||
        n.startsWith('commander left palm')&&(this.screw.gripping||!!b.items.get(cut)?.joints[1].holding||!!b.items.get(cap)?.joints[1].holding)}
    const item=b.run(work,give,space)
    const at=q.tube=item.frame
    setPart(f,'coreTube',at,id)
    this.stowed=item.stand?.key==='liner'
    space.add({name,base:at,parts:work.parts})
    if(this.loose){
      const point=center(base,adapterMass)
      const free={mass:adapterMass.mass,inertia:adapterMass,parts:[adapter],friction:.58,restitution:.15,ccd:true}
      const piece=b.run({...clip('adapter',adapterMass,adapter),free},{aim:at,hands:[],
        seed:{frame:initial?goals.coupling:base,velocity:item.body.at(point),spin:item.body.spin}},space)
      setPart(f,'coreCoupling',piece.frame,id)
    }else setPart(f,'coreCoupling',at,id)
    if(this.out){
      const bit=attach(at)
      const seat=initial&&t>29.19?pad:undefined
      const goal=goals.bit.clone().multiply(Y(this.screw.roll))
      pad.at.multiply(Y(this.screw.roll))
      const load=b.run(clip(cut,bitMass,cutter),{aim:goal,hands:t<28.79?[{...take,play:0,lever:true}]:[],support:pad,
        seed:{frame:initial?goals.bit:bit,stand:seat,velocity:item.body.at(center(bit,bitMass)),spin:item.body.spin},
        ignore:n=>n===name+' 0'&&origin(at).distanceTo(origin(b.items.get(cut)?.frame??bit))<.025},space)
      setPart(f,'coreBit',load.frame,id)
    }else setPart(f,'coreBit',attach(at),id)
    if(!this.sealed){
      const target=support('tube',at.clone().multiply(Y(-this.screw.roll)),.003,.13)
      const socket=t<29.21?nest:undefined
      const cover=b.run(clip(cap,capMass,plug),{aim:goals.plug,hands:t>=28.79?[{...close,play:0,lever:true}]:[],
        support:socket??(this.out?target:undefined),seed:{frame:goals.plug,stand:socket},
        ignore:n=>n===name+' 0'&&this.out&&origin(at).distanceTo(origin(b.items.get(cap)?.frame??goals.plug))<.046},space)
      if(cover.stand?.key==='tube')this.sealed=true
      setPart(f,'corePlug',cover.frame,id)
    }else setPart(f,'corePlug',at,id)
  }
}
