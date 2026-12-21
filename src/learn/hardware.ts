import {M,V,type Frame} from '../gpu/geometry.ts'
import {drawBoot} from '../world/overshoe.ts'
import {drawHand,handMatrices} from '../world/glove.ts'
import shape from '../data/glove.json' with {type:'json'}
import {drawController,drawPack} from '../world/astronaut.ts'
import type {State} from '../flight/state.ts'
import {smooth,mix,DEG} from '../flight/math.ts'
import {controller} from '../data/rcu.ts'

type Shot={name:string;turn:number;tilt:number;height:number;width:number;y:number;z:number;x?:number;roll?:number}

const views={
  rock:{
    name:'Basalt 10072',distance:.24,shots:[
      {name:'Face',turn:-95,tilt:56,height:.115,width:.136,y:0,z:0},
      {name:'Edge',turn:88,tilt:8,height:.092,width:.132,y:0,z:0},
      {name:'Back',turn:63,tilt:-59,height:.121,width:.146,y:0,z:0},
      {name:'Cavity',turn:-23,tilt:73,height:.027,width:.03,x:-.011,y:.017,z:.007}
    ]
  },
  glove:{
    name:'Left EVA glove',distance:.56,shots:[
      {name:'Grip',turn:48,tilt:-24,height:.291,width:.331,y:-.069,z:.041,roll:55},
      {name:'Palm',turn:-3,tilt:-12,height:.405,width:.261,y:-.044,z:.021},
      {name:'Card',turn:90,tilt:0,height:.152,width:.196,y:.055,z:0,x:.054,roll:90},
      {name:'Fingers',turn:-64,tilt:-20,height:.241,width:.281,y:-.079,z:.045,x:-.015,roll:36}
    ]
  },
  helmet:{
    name:'Lunar visor assembly',distance:.82,shots:[
      {name:'Visor',turn:23,tilt:11,height:.514,width:.55,y:.16,z:.015},
      {name:'Pivot',turn:-66,tilt:5,height:.188,width:.216,x:-.142,y:.075,z:.045},
      {name:'Rear',turn:153,tilt:12,height:.504,width:.554,y:.155,z:0},
      {name:'Collar',turn:-24,tilt:-47,height:.437,width:.49,y:.089,z:.018}
    ]
  },
  boot:{
    name:'Lunar overshoe',distance:.812,shots:[
      {name:'Side',turn:66,tilt:9,height:.334,width:.494,y:.116,z:.047},
      {name:'Sole',turn:0,tilt:-89,height:.447,width:.33,y:.019,z:.049},
      {name:'Clasp',turn:49,tilt:11,height:.193,width:.196,y:.105,z:.097,x:.047},
      {name:'Heel',turn:158,tilt:1,height:.329,width:.371,y:.094,z:.02}
    ]
  },
  controller:{
    name:'Chest controller',distance:.47,shots:[
      {name:'Top',turn:180,tilt:83,height:.205,width:.29,y:.448,z:controller.z},
      {name:'Front',turn:-11,tilt:6,height:.295,width:.32,y:controller.y,z:controller.z},
      {name:'Bottom',turn:180,tilt:-79,height:.206,width:.29,y:.377,z:controller.z},
      {name:'Side',turn:-68,tilt:8,height:.298,width:.21,y:controller.y,z:controller.z}
    ]
  },
  pack:{
    name:'Life support pack',distance:2.26,shots:[
      {name:'Pack',turn:165,tilt:8,height:1.50,width:1.19,y:.641,z:-.191},
      {name:'Front',turn:8,tilt:7,height:1.26,width:1.04,y:.485,z:-.062},
      {name:'Hoses',turn:-6,tilt:8,height:.69,width:.85,y:.268,z:.145},
      {name:'Ports',turn:0,tilt:2,height:.445,width:.562,y:.219,z:.188}
    ]
  }
}
type Model=keyof typeof views
const targets:Record<string,[Model,number]>={
  'sample-10072':['rock',0],basalt:['rock',1],vesicle:['rock',3],
  glove:['glove',1],'grip-test':['glove',0],helmet:['helmet',0],overshoe:['boot',0],
  rcu:['controller',0],'oxygen-dial':['controller',0],'suit-radio':['controller',2],
  plss:['pack',0],'portable-oxygen':['pack',0],'suit-hoses':['pack',2],suit:['pack',1]
}
export const hardwareFor=(slug:string)=>targets[slug]
export const inspectName={rock:'rock',controller:'controls',pack:'pack',glove:'glove',helmet:'visor',boot:'overshoe'}
export const linked:Record<Exclude<Model,'rock'>,string>={controller:'plss',pack:'rcu',glove:'helmet',helmet:'glove',boot:'glove'}

// A demonstrator for the articulated glove. Coordinates are the neutral
// wrist frame used for grip contacts in flight. +1 selects the left hand.
export function gaugeHand(curl:number,diameter:number){
  const radius=diameter*.0005
  const at=V(...shape.anchor)
  const shaft={a:at.clone().setX(-.096),b:at.clone().setX(.096),r:radius}
  return {glove:M(),wrist:M(),k:1,curl,radius,shaft}
}
export function indexAngles(curl:number,diameter:number){
  const m=handMatrices(gaugeHand(curl,diameter))
  const axes=[2,3,4,5].map(i=>V(0,-1,0).transformDirection(m[i]))
  return axes.slice(1).map((v,i)=>axes[i].angleTo(v)/DEG)
}

/** Same mesh and oxygen inventory as the paused frame. This is a separate
 * inspection camera with diffuse studio illumination. No flight time ticks. */
export class Hardware{
  yaw=0;pitch=0;zoom=1;panX=0;panY=0
  pilot=false
  index=0
  lampAngle=46
  ankle=0
  curl=.81
  diameter=20.8
  private last?:Shot&{yaw:number;pitch:number;at:number}
  private get view(){return views[this.model]}
  get title(){return this.view.name}
  get shots():Shot[]{return this.view.shots}
  get canSwap(){return this.live||this.model==='glove'}
  get live(){return (this.model==='controller'||this.model==='pack')&&this.state?.phase==='eva'&&!!this.state.astronaut.support}
  constructor(readonly model:Model,index:number,private state?:State){
    this.index=index
    this.reset()
  }
  reset(){
    this.last=undefined
    this.pitch=this.panX=this.panY=this.yaw=0;this.zoom=1
  }
  setView(index:number,animate=true){
    const old=this.shots[this.index],yaw=this.yaw+old.turn*DEG,pitch=this.pitch+old.tilt*DEG
    this.reset()
    this.index=index
    if(animate)this.last={...old,yaw,pitch,at:performance.now()}
  }
  draw(f:Frame,aspect:number){
    const pose=this.shots[this.index],c=f.cam,prev=this.last
    const blend=prev?smooth(0,514,performance.now()-prev.at):1
    if(blend>=1)this.last=undefined
    const a=pose.turn*DEG+this.yaw,p=pose.tilt*DEG+this.pitch
    const old=prev?.yaw??a
    const yaw=old+blend*Math.atan2(Math.sin(a-old),Math.cos(a-old))
    const pitch=mix(prev?.pitch??p,p,blend)
    const value=(key:'y'|'z'|'height'|'width')=>mix(prev?.[key]??pose[key],pose[key],blend)
    const distance=this.view.distance,height=Math.max(value('height'),value('width')/aspect)*this.zoom
    c.target.set(mix(prev?.x??0,pose.x??0,blend),value('y'),value('z'))
    const bearing=V(Math.sin(yaw),0,Math.cos(yaw))
    c.vertical.copy(bearing).multiplyScalar(-Math.sin(pitch));c.vertical.y=Math.cos(pitch)
    c.eye.copy(c.target).addScaledVector(bearing,distance*Math.cos(pitch));c.eye.y+=distance*Math.sin(pitch)
    const roll=mix(prev?.roll??0,pose.roll??0,blend)*DEG
    if(roll)c.vertical.applyAxisAngle(c.target.clone().sub(c.eye).normalize(),roll)
    c.near=.004;c.fov=2*Math.atan(.5*height/distance)/DEG
    c.build(aspect)
    if(this.panX||this.panY){
      const shift=c.right.clone().multiplyScalar(this.panX*height).addScaledVector(c.up,this.panY*height)
      c.eye.add(shift);c.target.add(shift);c.build(aspect)
    }
    f.mode=8;f.menu=false;f.air=0;f.light=.69;f.earthSize=f.moonSize=0
    f.sun.copy(c.forward).negate().addScaledVector(c.up,.49).addScaledVector(c.right,-.64).normalize()
    f.shadowAt.set(pose.x??0,pose.y,pose.z)
    f.shadowWidth=this.model==='controller'?.394:this.model==='pack'?2:.64
    f.shadowDepth=f.shadowWidth*2.5
    const chest=M()
    const pack=this.live?this.state?.astronaut.support?.crew[+this.pilot]:undefined
    if(this.model==='rock'){
      // Incidence is relative to the optical axis. A raking beam reveals
      // the actual cut-outs in the Sculta mesh as the hand lamp moves.
      const angle=this.lampAngle*DEG
      f.sun.copy(c.forward).multiplyScalar(-Math.cos(angle))
        .addScaledVector(c.right,-.8*Math.sin(angle)).addScaledVector(c.up,.6*Math.sin(angle)).normalize()
      f.shadowWidth=.149;f.shadowDepth=.37
      f.draw('sample10072',chest)
    }else if(this.model==='controller')drawController(f,chest,this.pilot,pack)
    else if(this.model==='glove'){
      const hand=gaugeHand(this.curl,this.diameter)
      drawHand(f,hand,this.pilot)
      const scale=hand.radius/.015
      f.draw('gripGauge',M(...shape.anchor).scale(V(1,scale,scale)))
    }else if(this.model==='boot')drawBoot(f,chest,1,V(this.ankle*DEG,0,0))
    else if(this.model==='helmet')f.draw(this.model,chest)
    else{
      f.draw('torso',chest)
      if(pose.name!=='Ports')drawPack(f,chest,this.pilot,pack)
    }
  }
}
