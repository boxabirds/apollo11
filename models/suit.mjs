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
// The pad variant is the suit as worn to the rocket. No control unit, so no
// mount for one, and the patches are separate parts that ride on the cloth.
function torso(d,pad=false){
  // Origin at pelvis, local forward +Z.
  // Upper pressure restraint. The loose garment carries the lower
  // back around the lumbar joint to the hip bearings during a crawl.
  d.loft('cloth',[[.016,.164,.104],[.059,.202,.132],[.117,.223,.157],[.208,.228,.172]].map(([y,w,h])=>
    [y,arc(24,t=>[w*Math.sin(2*Math.PI*t),h*Math.cos(2*Math.PI*t)]).slice(0,-1)]))
  // Apollo 11 flown A7L, Apollo Lunar Surface Journal, views 67–69.
  // Zipper flap between the steel-cloth PLSS abrasion patches.
  d.box('blanket',[0,.337,-.181],[.084,.485,.021],.008)
  for(const k of sides){
    d.box('titanium',[k*.109,.351,-.18],[.122,.186,.014],.005)
    d.rod('chalk',[k*.041,.102,-.19],[k*.041,.556,-.19],.004,6)
    for(const y of [.148,.472,.546])d.cyl('steel',[k*.029,y,-.196],.008,.007,8,[90,0,0])
  }
  d.box('cloth',[0,.317,-.003],[.406,.501,.263],.113,undefined,4)
  d.box('blanket',[0,.228,0],[.412,.082,.285],.039)
  for(const k of sides){
    d.ball('suit',[k*.167,.462,-.016],[.082,.104,.092],20,14)
    d.rod('aluminium',[k*.191,.465,0],[k*.208,.46,.001],.081,20)
    d.rod('cloth',[k*.207,.444,.124],[k*.165,.096,.118],.036)
    d.rod('blanket',[k*.131,.589,.011],[k*.174,.402,.171],.027)
    d.tube('chalk',[[k*.162,.578,.082],[k*.191,.525,.15],[k*.177,.421,.187],[k*.178,.288,.19],[k*.185,.206,.176],[k*.189,.085,.121]],.011,9)
    for(let j=0;j<4;j++)d.box('blanket',[k*.179,.462-.071*j,.18],[.039,.017,.031],.006)
    d.rod('blanket',[k*.149,.579,-.047],[k*.19,.377,-.16],.032)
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
  fittings(d)
  d.cyl('blanket',[0,.56,0],.151,.075,44)
  d.cyl('iron',[0,.596,0],.124,.053,44)
  d.ring('red',[0,.613,0],.125,.006,54)
  d.ring('aluminium',[0,.626,0],.124,.007,54)
}
import {helmet} from './leva.mjs'
import {lifeSupport,rcu,rcuNeedle} from './backpack.mjs'
function boot(d){
  // SD 69-419-4, table 3. Medium lunar overboot 13 x 6 inches.
  // Both ends of the silicone sole are circular. Clip each transverse
  // lug to this outline, including the short first and last ribs.
  const radius=.0762,half=.0889,offset=.05
  function cap(r,back,front){
    return sides.flatMap(k=>arc(16,t=>{
      const a=(t-.5)*Math.PI
      return [k*r*Math.sin(a),offset+(k===1?front:-back)+k*r*Math.cos(a)]
    }))
  }
  const sole=r=>cap(r,half,half)
  d.loft('silicone',[[.009,sole(.0732)],[.012,sole(radius)],[.034,sole(radius)],[.042,sole(.0752)],[.052,sole(.071)]])
  d.loft('darkMetal',[[.036,sole(.0765)],[.038,sole(.0765)],[.040,sole(.0758)]])
  for(let j=-5;j<=5;j++){
    const line=j*.0292
    const rib=(e)=>{
      const out=[]
      for(const k of sides)for(let i=0;i<=5;i++){
        const z=line+(1-i*.4)*k*(.0101-e)
        const x=Math.sqrt((radius-.0025-e)**2-Math.max(0,Math.abs(z)-half)**2)
        out.push([k*x,z+offset])
      }
      return out
    }
    d.loft('silicone',[[0,rib(.0019)],[.002,rib(.0006)],[.012,rib(0)]])
  }
  d.loft('boot',[
    [.041,cap(.074,.088,.087)],[.056,cap(.078,.088,.084)],[.085,cap(.079,.089,.077)],
    [.108,cap(.077,.089,.054)],[.131,cap(.075,.088,.016)],[.166,cap(.071,.087,-.017)],
    [.207,cap(.079,.073,-.039)]
  ])
  d.ring('blanket',[0,.197,.001],.088,.014,24,8)
  d.ring('boot',[0,.213,.001],.094,.014,24,8)
  d.tube('blanket',[[0,.118,.146],[0,.146,.108],[0,.182,.069],[0,.212,.064]],.016,10)
  for(const k of sides){
    const x=.077*k
    d.tube('darkMetal',[[x,.078,.093],[x,.113,.072],[x,.151,.029],[x,.17,-.064]],.009)
    d.tube('webbing',[[x,.064,.119],[x,.09,.107],[.065*k,.128,.102],[.039*k,.14,.102],[0,.144,.105]],.013,8)
    d.box('steel',[x,.102,.074],[.012,.028,.045],.004,[-44,0,0])
    for(const y of [.086,.123])d.cyl('chrome',[x*1.062,y,.183-y],.007,.007,12,[0,0,90])
    d.tube('blanket',[[.062*k,.059,.176],[.078*k,.067,.117],[.079*k,.078,.013],[.074*k,.069,-.059]],.0037)
  }
  d.tube('boot',[[.067,.174,-.041],[.049,.177,-.096],[0,.18,-.107],[-.049,.177,-.096],[-.067,.174,-.041]],.013)
}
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
export const suit={...pressure,...flightWear,...closeout,torso:d=>torso(d),padTorso:d=>torso(d,true),helmet,lifeSupport,rcu,rcuNeedle,glove,gripGauge,gripGlove:d=>glove(d,true),boot,arm,leg,...banner,flag,canopy,boulder,cable}
