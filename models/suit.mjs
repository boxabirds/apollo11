import {boot} from './overshoe.mjs'
import {banner} from './banner.mjs'
import {glove} from './gloves.mjs'
// Generic A7L pressure garment and PLSS. All joints have individual local
// origins for rigid fittings. The outer thermal layers use animated UV grids.
import {flightWear} from './flightWear.mjs'
import {pressure} from './pressure.mjs'
import {closeout} from './closeout.mjs'
import patterns from '../src/data/garments.json' with {type:'json'}
import {sides,arc,polar} from './kit.mjs'
import {fittings} from './fittings.mjs'
import {cabinSuitPorts} from '../src/data/umbilicals.ts'
// The pad variant is the suit as worn to the rocket. No control unit, so no
// mount for one, and the patches are separate parts that ride on the cloth.
// Inside the neck ring, seen when the helmet is off (AS11-37-5528, KSC-69PC-377): the
// suit's lining goes down from the ring, and the garment worn under it lies round the
// wearer's own neck. Depths are estimates.
function neckLining(d,down=0){
  const turned=(id,line,t,ahead=0)=>d.lathe(id,[...line,...line.slice().reverse().map(([r,y])=>[r-t,y]),line[0]],44,[0,-down,ahead])
  turned('canvas',[[.106,.572],[.112,.582],[.1145,.6],[.1155,.617]],.002)
}
// The white cotton undershirt, open in front (S69-31741 to 31743). Its edge by degrees from the
// front, m: how far from the middle of the neck, and how high over its base. On the
// portraits it reaches some 125 mm under the eyes beside the neck. The rest is by eye, clear of all three necks.
const shirtEdge=[[0,.061,-.046],[15,.0625,-.041],[35,.063,-.021],[60,.0665,.002],[78,.0705,.0175],[92,.0745,.022],[106,.079,.0195],[125,.0835,.011],[150,.0875,.004],[180,.084,.001]]
function undershirt(d){
  const foot=[.109,-.054],middle=-.009 // m, where it goes down behind the lining; the neck stands behind the ring's middle
  const edge=a=>{
    const at=Math.abs(a)*180/Math.PI,i=Math.max(1,shirtEdge.findIndex(p=>p[0]>=at)),p=shirtEdge[i-1],q=shirtEdge[i],t=(at-p[0])/(q[0]-p[0])
    return [p[1]+t*(q[1]-p[1]),p[2]+t*(q[2]-p[2])]
  }
  const cloth=(a,u)=>{
    const [r,y]=edge(a),fold=.0016*Math.sin(Math.PI*u)*(Math.sin(a*7+u*3)+.6*Math.sin(a*13-u*4))
    const out=r+(foot[0]-r)*u**1.35+fold
    return [out*Math.sin(a),neckBase+y+(foot[1]-y)*u,middle+out*Math.cos(a)]
  }
  for(const from of [0,Math.PI]){
    const round=t=>{const a=from+Math.PI*t;return a>Math.PI?a-2*Math.PI:a}
    d.sheet('cap',arc(7,u=>arc(30,t=>cloth(round(t),u))),.0022)
    d.tube('cap',arc(30,t=>cloth(round(t),0)),.0019,8)
  }
}
function torso(d,pad=false,places){
  // Origin at pelvis, local forward +Z.
  // Upper pressure restraint. The loose garment carries the lower
  // back around the lumbar joint to the hip bearings during a crawl.
  d.loft('cloth',[[.016,.164,.104],[.059,.202,.132],[.117,.223,.157],[.208,.228,.172]].map(([y,w,h])=>
    [y,arc(24,t=>[w*Math.sin(2*Math.PI*t),h*Math.cos(2*Math.PI*t)]).slice(0,-1)]))
  // Apollo 11 flown A7L, Apollo Lunar Surface Journal, views 67–69.
  // The flap over the zip, and the steel cloth that saves the back from the PLSS (Aldrinsuit17, 24, 25).
  // Only the Learn view shows them. A worn suit has its cloth over them, which moves and must stay
  // clear (tests/suitBack.test.ts), with its own flap and patch, in stitchedBeta of surface.wgsl.
  const flap=-.141 // m, the middle of its thickness
  d.box('blanket',[0,.31,flap],[.088,.41,.012],.004)
  d.box('chromel',[0,.339,flap-.001],[.3,.18,.012],.002)
  for(const k of sides)d.rod('chalk',[k*.044,.11,flap-.005],[k*.044,.51,flap-.005],.002,6)
  for(const y of [.155,.49])d.cyl('steel',[-.03,y,flap-.007],.0075,.004,12,[90,0,0])
  d.box('cloth',[0,.317,-.003],[.406,.501,.263],.113,undefined,4)
  d.box('blanket',[0,.228,0],[.412,.082,.285],.039)
  const sunk=pad?.045:0 // m, or the ends of the straps stand out of the shoulders beside the leaning ring
  for(const k of sides){
    d.ball('suit',[k*.167,.462,-.016],[.082,.104,.092],20,14)
    d.rod('aluminium',[k*.191,.465,0],[k*.208,.46,.001],.081,20)
    d.rod('cloth',[k*.207,.444,.124],[k*.165,.096,.118],.036)
    d.rod('blanket',[k*.131,.589-sunk,.011],[k*.174,.402,.171],.027)
    d.tube('chalk',[[k*.162,.578,.082],[k*.191,.525,.15],[k*.177,.421,.187],[k*.178,.288,.19],[k*.185,.206,.176],[k*.189,.085,.121]],.011,9)
    for(let j=0;j<4;j++)d.box('blanket',[k*.179,.462-.071*j,.18],[.039,.017,.031],.006)
    d.rod('blanket',[k*.149,.579-sunk,-.047],[k*.165,.395,-.105],.032)
    d.box('steel',[k*.19,.324,.178],[.046,.054,.02],.006)
    d.rod('betaTape',[k*.158,.246,.177],[k*.151,.08,.147],.01,8)
    for(const y of [.111,.184,.285]){
      const z=y<.14?.157:.184
      d.cyl('canvas',[k*.157,y,z],.012,.012,10,[90,0,0])
      d.pipe('alloy',[k*.157,y,z+.007],.0074,.0033,.003,14,[90,0,0])
    }
  }
  if(!pad){
  d.box('suit',[0,.403,.175],[.291,.17,.085],.023)
  // The NASA emblem is high on the wearer's right breast, opposite the flag
  // shoulder, with the name tape beside it (NASA S69-38889). +X is their left.
  d.box('badge',[-.114,.45,.218],[.073,.074,.016],.006)
  d.box('betaTape',[.06,.455,.218],[.067,.032,.013],.004)
  }
  d.box('canvas',[0,.167,.17],[.083,.154,.041],.02)
  d.box('betaTape',[0,.261,.191],[.026,.108,.013],.005)
  d.box('warmStitch',[0,.268,.197],[.020,.068,.003],.001)
  d.rod('chrome',[-.017,.309,.2],[.017,.309,.2],.004)
  for(const k of sides){
    d.rod('steel',[k*.013,.282,.198],[k*.013,.319,.2],.0038)
    d.cyl('chrome',[k*.012,.292,.202],.0028,.002,8,[90,0,0])
    d.rod('warmStitch',[k*.009,.243,.198],[k*.009,.286,.198],.0013,6)
    d.tube('betaTape',[[k*.04,.237,.183],[k*.03,.235,.193],[0,.232,.194]],.0036)
  }
  d.tube('chrome',arc(12,t=>[.014*Math.cos(Math.PI*t),.316+.011*Math.sin(Math.PI*t),.2]),.002)
  d.rod('alloy',[-.013,.284,.2],[.013,.284,.2],.003)
  fittings(d,places)
  if(pad){
    // A soft roll, out of which the cloth of the leaning ring comes.
    d.lathe('blanket',[[.118,.522],[.153,.522],[.1535,.553],[.15,.572],[.143,.586],[.133,.595],[.124,.598],[.118,.597],[.118,.522]],44)
    undershirt(d)
  }else{
    d.pipe('blanket',[0,.56,0],.151,.118,.075,44)
    neckRing(d)
  }
}
const neckBase=.624 // m, as in src/world/neckRing.ts
// The moonwalk suit, always sealed: its ring stands level, with the cloth of the cover up to it.
function neckRing(d){
  const skirt=[[.1295,.6155],[.1325,.606],[.1385,.5965],[.146,.5915]],thick=.003
  d.lathe('blanket',[...skirt,...skirt.slice().reverse().map(([r,y])=>[r-thick,y]),skirt[0]],54)
  neckLining(d)
  undershirt(d)
  slimRing(d,neckBase,.004)
}
// One slim anodised ring with a groove, in white cloth up to its edge (KSC-69PC-347). Sizes by eye.
// `tuck`: how far the latch is drawn down and in, m, to stay under the skirt of the outer helmet.
function slimRing(d,y=0,tuck=0){
  d.lathe('anodRed',[[.1145,-.024],[.1275,-.024],[.1275,-.008],[.131,-.006],[.131,.002],[.1285,.004],[.1285,.0055],[.13,.0065],[.127,.009],[.1165,.009],[.1145,.007],[.1145,-.024]],72,[0,y,0])
  // The latch in front, with sloping ends, two studs and a plate, and the two lines that show it locked.
  d.box('anodRed',[0,y-.008-tuck,.135-tuck],[.034,.019,.017],.002)
  for(const k of sides){
    d.box('anodRed',[k*.0255,y-.0065-tuck,.1315-tuck],[.024,.014,.012],.002,[0,k*21,k*-7])
    d.cyl('aluminium',[k*.0035,y-.0105-tuck,.1437-tuck],.0013,.001,10,[90,0,0])
    d.box('chalk',[k*.0016,y+.0091,.1215],[.0009,.0006,.007],.0002)
  }
  d.box('yellowMetal',[0,y+.0018-tuck,.1355-tuck],[.008,.0008,.005],.0003)
  // The lever at his left.
  const lever=72*Math.PI/180,at=[.1355*Math.sin(lever),y-.007,.1355*Math.cos(lever)]
  d.box('steel',at,[.011,.024,.01],.0015,[0,72,0])
  d.box('iron',[at[0]*1.03,y-.004,at[2]*1.03],[.006,.011,.009],.001,[0,72,0])
}
// The ring of a suit whose helmet comes off, from the base of the neck, as it leans by itself
// (src/world/neckRing.ts). The cloth under it goes down into the shoulders, deepest at the nape,
// and comes out of them as the ring rises there. Its depth is that rise and a little over.
function padRing(d){
  neckLining(d,neckBase)
  slimRing(d)
  const depth=bearing=>.024+.1*((1-Math.cos(bearing))/2)**1.2
  for(const from of [-.01,Math.PI-.01])d.sheet('blanket',arc(9,u=>arc(24,t=>{
    const a=from+(Math.PI+.02)*t,r=.1295+.002*Math.sin(Math.PI*Math.min(1,u*1.6)/2)+.0016*Math.sin(a*9+u*5)*Math.sin(Math.PI*u)
    return [r*Math.sin(a),-.0085-(depth(a)+.0075)*u,r*Math.cos(a)]
  })),.003)
}
import {helmet,openHelmet,goldVisor,clearVisor} from './leva.mjs'
import {lifeSupport,rcu,rcuNeedle} from './backpack.mjs'
// Lunar Flag Assembly, NASA S69-38748 and S69-38755. One inch
// anodised aluminium staff. Offset the red witness band 18 in from
// the hardened tip. Model each moving part independently.
// Rest geometry for the outer garment. Matching profiles are used to drape
// the dynamic grids over the inflated pressure-retaining bladder.
function arm(d) {
  // Pressure bladder inside the articulated thermal cover. The outer
  // surface carries the external sewing and the stitched arm pocket.
  const shape=patterns.arm.map(([s,r])=>[r*.58,-s]).reverse()
  d.lathe('cloth',shape,22)
  d.ring('blanket',[0,-.525,0],.048,.007,18,6)
  d.ring('red',[0,-.52,0],.054,.0034,24,7)
  d.ring('aluminium',[0,-.514,0],.055,.003,24,7)
}
function leg(d){
  const shape=patterns.leg.map(([s,r])=>[r*.61,-s]).reverse()
  d.lathe('suit',shape,22)
}
function flag(d){
  d.sheet('cloth',arc(12,t=>arc(20,u=>[patterns.flag.w*u,patterns.flag.h*(1-t),0])),.002)
}
function canopy(d){
  // Gore panels cut from a ringsail, attached at runtime to vent and skirt.
  d.sheet('chalk',arc(patterns.canopy.rings*3,v=>arc(5,u=>{
    const {r,start,arc:angle,panels}=patterns.canopy
    const a=v*angle+start
    return polar(u*360/panels,Math.sin(a)*r,Math.cos(a)*r)
  })),.01)
}
// Gauge for the Learn grip experiment. The centre 136 mm has constant
// radius. The viewer changes only the transverse scale, never its length.
function gripGauge(d){
  d.rod('aluminium',[-.096,0,0],[.096,0,0],.015,48)
  for(const k of sides){
    d.rod('titanium',[k*.071,0,0],[k*.094,0,0],.0155,48)
    for(const u of [.075,.078,.081,.084,.087]){
      d.rod('darkMetal',[k*u,0,0],[k*(u+.001),0,0],.01563,48)
    }
    d.rod('iron',[k*.091,0,0],[k*.092,0,0],.01572,48)
    d.rod('steel',[k*.0958,0,0],[k*.0965,0,0],.01445,48)
    d.rod('iron',[k*.0963,0,0],[k*.0969,0,0],.0055,24)
  }
}
function boulder(d){d.add('lunarRock','icosphere(1,subdiv=1) | flat()')}
function cable(d){d.cyl('cream',[0,0,0],1,1,5)}
export const suit={...pressure,...flightWear,...closeout,torso:d=>torso(d),padTorso:d=>torso(d,true),pilotTorso:d=>torso(d,true,cabinSuitPorts),padRing,helmet,openHelmet,goldVisor,clearVisor,lifeSupport,rcu,rcuNeedle,glove,gripGauge,gripGlove:d=>glove(d,true),boot,arm,leg,...banner,flag,canopy,boulder,cable}
