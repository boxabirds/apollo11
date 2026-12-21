import type {Matrix4,Vector3} from 'three'
import {Frame,Mesh,M,V,Y,Z,X,child} from '../gpu/geometry.ts'
import {grid} from '../cloth/grid.ts'
import {Canopy,inflation} from '../cloth/canopy.ts'
import {FloatBag} from '../cloth/floatBag.ts'
import {clamp,mix,TAU,smooth,DEG} from '../flight/math.ts'
import type {State} from '../flight/state.ts'
import {thermalSkin} from './thermalSkin.ts'
import {bagState,bagAzimuth} from '../flight/flotation.ts'
import {type Chute,opening,mainRiser,drogueRiser,mainLines,riserHeight,riserOffset,pilotHeight} from '../flight/cluster.ts'
import {lee} from '../flight/sea.ts'
import {hatch} from './launcher.ts'
import {RecoveryForce} from './recoveryForce.ts'

/** Align a Sculta cylinder or flat strap at its physical endpoints. */
export function line(f:Frame,from:Vector3,to:Vector3,radius:number,shade=1,shadow=false,strap=false){
  const d=to.clone().sub(from)
  if(d.lengthSq()<.00001)return
  const n=d.clone().normalize()
  const x=V().crossVectors(Math.abs(n.z)<.85?V(0,0,1):V(1,0,0),n).normalize()
  const z=V().crossVectors(x,n)
  const m=M().makeBasis(x.multiplyScalar(radius),d,z.multiplyScalar(radius))
  m.setPosition(from.clone().lerp(to,.5))
  f.draw(strap?'bagTie':'cable',m,shade,0,shadow)
}

type Panel={shape:Canopy,mesh:Mesh}
function upright(point:Vector3,axis:Vector3){
  const y=axis.clone().normalize(),x=V().crossVectors(y,Math.abs(y.z)>.9?V(1,0,0):V(0,0,1)).normalize()
  return M().makeBasis(x,y,V().crossVectors(x,y)).setPosition(point)
}
const py=V(0,1,0)
const anchoring=(cm:Matrix4)=>V(0,riserHeight,riserOffset).applyMatrix4(cm)
const skirt=(shape:Canopy,i:number,local:Matrix4)=>V().fromArray(shape.p,((shape.h-1)*shape.w+i*3)*3).applyMatrix4(local)

export class Recovery{
  readonly panels=new Map<number,Panel>()
  readonly bags:{shape:FloatBag,mesh:Mesh}[]=[]
  readonly force=new RecoveryForce()
  constructor(readonly device:GPUDevice){}
  panel(main:boolean,i:number,pilot=false){
    const key=pilot?i+5:main?i:i+3
    let panel=this.panels.get(key)
    if(!panel){
      const shape=new Canopy(main,i,pilot)
      const mesh=grid(this.device,shape,main?11:18)
      panel={shape,mesh};this.panels.set(key,panel)
    }
    return panel
  }
  bag(f:Frame,s:State,cm:Matrix4,i:number){
    const b=s.sea
    const {r,x,y,z}=bagState(b,i)
    if(r<.003)return
    if(!this.bags[i]){
      const shape=new FloatBag(i)
      this.bags[i]={shape,mesh:grid(this.device,shape,54,shape.paint)}
    }
    const {shape,mesh}=this.bags[i]
    const a=bagAzimuth[i],ball=child(cm,x,y,z,0,a)
    shape.frame(b)
    f.cloth(mesh,ball,shape,1,i===2?1:0)
    const base=cm.clone().multiply(Y(a))
    for(const k of [-1,1]){
      const fitting=V(k*.177,2.374,.788).applyMatrix4(base)
      const patch=V(k*r*.535,-.395*r,-.74*r).applyMatrix4(ball)
      line(f,fitting,patch,.019,.83,true,true)
      for(let j=-1;j<=1;j++){
        const fan=V(k*(.731+.082*j),-.368,-.419+.12*j).setLength(r*.999).applyMatrix4(ball)
        line(f,patch,fan,.011,.93,true,true)
      }
    }
  }
  // The CM and hatch remain in the same local frame through the whole
  // sequence. The cover travels separately as soon as it clears the tunnel.
  equipment(f:Frame,s:State,cm:Matrix4,t:number,onboard=false){
    const h=s.heat,u=h.cover
    const baked=smooth(.000166,.015,h.charDepth+.62*h.ablated)
    if(!onboard){
      const index=f.count
      f.draw('recovered',cm,1,0,true,baked)
      hatch(f,cm,false,baked)
      thermalSkin(f,h,index)
    }
    f.draw('forwardHatch',cm)
    if(u<0){f.draw('apexCover',cm,1,0,true,baked);return}
    f.draw('recoveryDeck',cm)
    if(u<15){
      // Approximate separation speed under increasing drag. Carry the
      // rim clear axially before the cover can begin tumbling.
      const d=8.4*u+52*(u-.71*(1-Math.exp(-u/.71)))
      const turn=Math.max(0,u-.139)
      const c=child(cm,0,2.59,0)
      const center=V().setFromMatrixPosition(c).addScaledVector(V(0,1,0).transformDirection(cm),Math.min(2.6,d))
        .add(V(6.3*turn,Math.max(0,d-2.6),-5.1*turn))
      const cover=c.setPosition(center).multiply(X(turn*3.71)).multiply(Z(turn*1.83)).multiply(M(0,-2.59,0))
      f.draw('apexCover',cover,1,0,true,baked)
      if(u>.036){
        const start=V(.41,2.673,.51).applyMatrix4(cover)
        const end=center.clone().add(V(1.35,9.29,.45).multiplyScalar(smooth(.036,.298,u)))
        this.pilot(f,3,start,end,u,h.q,smooth(.115,.26,u),.79)
      }
    }
    for(let i=0;i<3;i++){
      const pull=smooth(.358,.876,h.mains-i*.083)
      if(pull<1){
        const stow=child(cm,0,2.332,0,0,bagAzimuth[i]).scale(V(1,1-pull,1)).multiply(M(0,-2.332,0))
        f.draw('mainPack',stow)
      }
      if(s.sea.filled>0)this.bag(f,s,cm,i)
    }
    const extend=smooth(8,8.56,h.mains)
    if(!extend)return
    for(const k of [-1,1]){
      f.draw('whip',child(cm,k*.429,2.354,.625,.219+.783*(1-extend),0,-.52*k).scale(V(1,extend,1)))
    }
    const beacon=child(cm,0,2.382,.649,.685+(1-extend)*.76).scale(V(1,extend,1))
    const tip=V(0,.32,0).applyMatrix4(beacon)
    const pulse=(h.mains+t)%1.537
    const flash=tip.y>-.127&&pulse<.092?1-smooth(.024,.092,pulse):0
    f.draw('beacon',beacon,1,82,true,flash)
    if(flash>0){
      f.effect(tip,f.cam.right.clone().multiplyScalar(.42),f.cam.up.clone().multiplyScalar(.42),[9,8.64,8.05],7,flash,0)
    }
  }
  private pilot(f:Frame,i:number,start:Vector3,end:Vector3,t:number,q:number,open:number,scale=1){
    if(t<=0||start.distanceToSquared(end)<.02)return
    const {shape,mesh}=this.panel(false,i,true)
    shape.frame(t,q,0,open*open)
    const axis=end.clone().sub(start)
    const joint=end.clone().addScaledVector(axis,-Math.min(.873,1.966/axis.length()))
    const pose=upright(end,axis).scale(V(scale,scale*Math.min(1,axis.length()),scale))
    f.cloth(mesh,pose,shape,1,1,false)
    line(f,start,joint,.007,.835)
    for(let j=0;j<shape.gores;j++)line(f,joint,skirt(shape,j,pose),.0045,.866)
  }
  private drogue(f:Frame,s:State,cm:Matrix4,i:number){
    const h=s.heat
    const free=Math.max(0,h.mains)
    const time=h.drogue-.043*i
    if(time<=0||free>15)return
    const {shape,mesh}=this.panel(false,i)
    const open=inflation(false,time),paid=smooth(0,.58,time)
    const a=(i?1:-1)*22*DEG
    const cup=V(.714*Math.sin(a),2.49,.714*Math.cos(a)).applyMatrix4(cm)
    const start=cup.lerp(anchoring(cm),smooth(.21,.57,time))
    // On release the old drogues decelerate in the wake as the CM
    // drops away. Neither the riser nor the canopy vanishes at cut.
    const drift=V((i?1:-1)*free*4,49*(free-.44*(1-Math.exp(-free/.44))),-free*2)
    start.add(drift)
    const r=opening(i,Math.max(open,.43),false,time)
    const axis=V(r.x,r.y,r.z)
    const end=start.clone().addScaledVector(axis,paid)
    const joint=start.clone().addScaledVector(axis.normalize(),paid*drogueRiser)
    const pose=upright(end,axis).multiply(Y(.8*i)).scale(V(1,paid,1))
    shape.frame(time,h.q)
    f.cloth(mesh,pose,shape,1,0,false)
    line(f,start,joint,.021,.371)
    for(let j=0;j<shape.gores;j++)line(f,joint,skirt(shape,j,pose),.008,.84)
  }
  private lines(f:Frame,panel:Panel,local:Matrix4,start:Vector3,tip:Vector3,length:number,p?:Chute){
    const {shape}=panel
    const axis=tip.clone().sub(start)
    const span=axis.length()
    axis.normalize()
    const bend=p?Math.min(10,Math.sqrt(Math.max(0,length*length-span*span))*.406):0
    const joint=start.clone().lerp(tip,Math.min(.92,mainRiser/Math.max(.002,length)))
    if(bend>0)joint.addScaledVector(V(lee.x,-.55,lee.z),bend*.234)
    line(f,start,joint,.025,.416)
    for(let j=0;j<shape.gores;j++){
      const end=skirt(shape,j,local)
      if(bend<.05){line(f,joint,end,.008,.912);continue}
      const drift=V(lee.x,-1.26,lee.z)
      drift.addScaledVector(axis,-drift.dot(axis)).normalize()
      const slack=Math.min(bend,Math.sqrt(Math.max(0,mainLines**2-joint.distanceToSquared(end)))*.419)
      let tail=joint
      for(let k=1;k<=4;k++){
        const u=k/4
        const next=joint.clone().lerp(end,u).addScaledVector(drift,slack*4*u*(1-u))
        if(next.y<-.44&&p)next.y=-.44
        line(f,tail,next,.007,.89)
        tail=next
      }
    }
  }
  private main(f:Frame,s:State,cm:Matrix4,i:number,elapsed:number){
    const h=s.heat,b=s.sea
    const water=s.phase==='splash'||s.phase==='complete'
    const p=water?b.mains?.[i]:undefined
    const time=h.mains-i*.083+elapsed
    if(time<=0||water&&(!p||p.landed>=0&&elapsed-p.landed>24))return
    const angle=bagAzimuth[i],a=child(cm,0,0,0,0,angle)
    const cup=V(.279,2.52,.709).applyMatrix4(a)
    const paid=smooth(.358,1.39,time)
    const open=inflation(true,time)
    const r=opening(i,Math.max(.205,open),true,h.mains)
    const top=V(r.x,r.y,r.z)
    const length=top.length()
    const start=V(0,2.427,.74).applyMatrix4(a).lerp(anchoring(cm),smooth(.493,1.246,time))
    const tip=start.clone().addScaledVector(top,paid)
    const axis=top.normalize()
    const fall=p?1-Math.sqrt(p.area):0
    const soak=p&&p.landed>=0?smooth(0,2.27,elapsed-p.landed):0
    const sink=p&&p.landed>=0?smooth(8,23,elapsed-p.landed):0
    if(p){
      if(b.released>=0)start.set(p.ax-b.x,p.ay,p.az-b.z)
      tip.set(p.x-b.x,p.y-2.7*sink,p.z-b.z)
      axis.copy(tip).sub(start).normalize().lerp(py,soak).normalize()
    }
    const zone=this.panel(true,i)
    const {mesh,shape}=zone
    const pose=upright(tip,axis).multiply(Y(.76*i+Math.sin(.7*time)*.063)).scale(V(1,paid,1))
    shape.frame(time,p?.q??h.q,fall,p?.area,soak)
    if(paid>0){
      f.cloth(mesh,pose,shape,1,0,false)
      if(!p||p.landed<0||elapsed-p.landed<1.55)this.lines(f,zone,pose,start,tip,length*paid,p)
    }
    // Pilot tubes are separate from the CM attachment fittings. The
    // pilot remains connected to the deployment bag at the central vent.
    const gate=smooth(0,.39,time)
    const crown=V(0,shape.p[1],0).applyMatrix4(pose)
    const tether=cup.lerp(crown,smooth(.313,.56,time))
    const lengthOut=pilotHeight*gate*(1-.56*fall)
    const direction=axis.clone().lerp(V(lee.x,.2,lee.z),.92*fall).normalize()
    const pilot=tether.clone().addScaledVector(direction,lengthOut)
    if(!p||p.landed<0||elapsed-p.landed<2.7)
      this.pilot(f,i,tether,pilot,time,p?.q??h.q,smooth(.06,.329,time)*(1-soak))
  }
  draw(f:Frame,s:State,cm:Matrix4,elapsed:number,onboard=false){
    this.equipment(f,s,cm,elapsed,onboard)
    this.force.draw(f,s,cm)
    if(s.heat.drogue>=0)for(let i=0;i<2;i++)this.drogue(f,s,cm,i)
    if(s.heat.mains>=0)for(let i=0;i<3;i++)this.main(f,s,cm,i,elapsed)
  }
}
