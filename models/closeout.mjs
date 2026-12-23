// Launch morning at the hatch: the crew's portable oxygen units and the
// clothes of the closeout team. Photographs KSC-69PC-399 (the arm),
// 69-H-1121 (the units close up) and KSC-69PC-338 (the team in the White Room).
import {CatmullRomCurve3,Vector3} from 'three'
import {sides,arc,finishes} from './kit.mjs'
import {unitCase,handleHalf,handleRadius,sockets,hoseRadius} from '../src/data/oxygenUnit.ts'

// The team wore white cloth caps. The pad leader's was pale yellow.
Object.assign(finishes,{padYellow:['ecd67e',12]})

function airUnit(d){
  const {width:w,height:h,depth:z,drop}=unitCase,top=-drop+h/2
  d.box('aluminium',[0,-drop,0],[w,h,z],.016,undefined,3)
  d.box('porcelain',[0,top-.034,z/2+.001],[w-.016,.052,.006],.002)
  d.box('steel',[0,-drop-h/2-.008,0],[w*.82,.016,z*.86],.004)
  for(const k of sides){
    d.box('steel',[k*(w/2+.002),-drop,0],[.006,h*.78,z*.72],.002)
    d.box('steel',[0,top+.008,k*handleHalf],[.05,.018,.034],.004)
    d.rod('chrome',[-.027,top+.011,k*handleHalf],[.027,top+.011,k*handleHalf],.005,10)
    for(let j=0;j<3;j++)d.cyl('rubber',[k*.045,top-.072-j*.118,z/2+.002],.009,.008,14,[90,0,0])
  }
  // The handle is one stout loop of bright tube, as thick as a finger, between two
  // brackets on the lid (69-H-1121, Collins's unit).
  const bend=.024
  const corner=k=>arc(9,t=>[0,-bend+bend*Math.sin(t*Math.PI/2),k*(handleHalf-bend+bend*Math.cos(t*Math.PI/2))])
  d.tube('aluminium',[[0,top+.006,-handleHalf],...corner(-1),...corner(1).reverse(),[0,top+.006,handleHalf]],handleRadius,18)
  for(let j=0;j<5;j++)d.cyl('rubber',[(j-2)*.027,top-.034,z/2+.005],.0075,.006,12,[90,0,0])
  // A round gauge and its valve on the top face, clear of the knuckles.
  d.cyl('iron',[.047,top+.01,-.083],.024,.024,22)
  d.cyl('cream',[.047,top+.023,-.083],.02,.003,22)
  d.cyl('red',[-.048,top+.014,-.083],.013,.028,14)
  for(const [x,y,face] of sockets){
    d.cyl('steel',[x,y,face-.008],.03,.016,24,[90,0,0])
    d.ring('chrome',[x,y,face],.025,.004,24,8,[90,0,0])
  }
}
// The spare unit carried by the suit technician still had its white hoses.
function airCoil(d){
  const [[ax,ay,az],[bx,by,bz]]=sockets
  const loop=new CatmullRomCurve3([[ax,ay,az],[-.045,ay-.005,az+.07],[-.075,-.27,.265],[-.08,-.42,.27],[-.035,-.515,.265],
    [.035,-.515,.262],[.083,-.44,.262],[.075,-.32,.25],[.04,by-.004,az+.065],[bx,by,bz]].map(v=>new Vector3(...v)),false,'centripetal')
  d.tube('cream',loop.getSpacedPoints(34).map(v=>v.toArray()),hoseRadius,12)
}
// One link of a suit hose, 1 m long along +Y, and the ribbed joint over each bend.
function hoseLink(d){d.cyl('rubber',[0,0,0],1,1,12)}
function hoseJoint(d){d.ball('rubber',[0,0,0],[1.05,1.05,1.05],12,8)}

function cap(d,tint){
  const ring=(w,z)=>arc(40,t=>[w*Math.sin(2*Math.PI*t),-.004+z*Math.cos(2*Math.PI*t)]).slice(0,-1)
  d.loft(tint,[[.214,ring(.087,.121)],[.219,ring(.0895,.1235)],[.247,ring(.0895,.1225)],[.252,ring(.087,.119)]])
  d.loft(tint,[[.246,ring(.088,.12)],[.268,ring(.086,.116)],[.289,ring(.073,.098)],[.302,ring(.05,.067)],[.308,ring(.02,.028)]])
}
function padShoe(d){
  d.box('rubber',[0,.013,.064],[.103,.026,.288],.011)
  d.box('black',[0,.052,.074],[.102,.062,.262],.029,undefined,4)
  d.ball('black',[0,.066,.132],[.052,.037,.07],18,12)
  d.cyl('black',[0,.094,-.004],.052,.062,20)
  d.cyl('cloth',[0,.134,0],.062,.06,22)
  for(const y of [0,1,2])d.box('rubber',[0,.087-.006*y,.062+.026*y],[.046,.006,.008],.002)
}
// Patches bend with the chest. +X faces out, and the print runs along -Z.
const chestCurve=.16
const bend=(y,z)=>[-chestCurve*z*z,y,z]
function suitPatch(d){
  const n=14,reach=.44
  d.sheet('gauge',arc(n,t=>arc(n,u=>{
    const a=2*u-1,b=2*t-1
    return bend(reach*b*Math.sqrt(1-a*a/2),reach*a*Math.sqrt(1-b*b/2))
  })),.03)
}
// Covers the middle half of its tile, where the tape is printed.
function suitTag(d){
  d.sheet('gauge',arc(3,t=>arc(14,u=>bend(.245*(2*t-1),.485*(2*u-1)))),.03)
}
// Aldrin's seat by the lift. No photograph of it is known, so it is plain.
function padChair(d){
  d.box('steel',[0,.43,0],[.44,.03,.42],.012)
  d.box('dark',[0,.452,0],[.42,.034,.4],.014)
  d.box('dark',[0,.76,-.222],[.4,.24,.03],.013,[-7,0,0])
  for(const k of sides){
    d.rod('steel',[k*.2,0,.2],[k*.195,.43,.17],.012,10)
    d.rod('steel',[k*.2,0,-.235],[k*.195,.43,-.19],.012,10)
    d.rod('steel',[k*.195,.43,-.19],[k*.18,.87,-.244],.012,10)
    d.rod('steel',[k*.199,.16,.186],[k*.199,.16,-.216],.008,8)
  }
}
export const closeout={airUnit,airCoil,hoseLink,hoseJoint,padCap:d=>cap(d,'cap'),leadCap:d=>cap(d,'padYellow'),
  padShoe,suitPatch,suitTag,padChair}
