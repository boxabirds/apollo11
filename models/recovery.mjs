// Earth landing subsystem, Block II CM-107. P-131 and P-136..138 in
// the H-mission CSM News Reference, TN D-7081 figs. 17–20. All fittings
// and independent moving parts are metre-scale Sculta solids.
import {sides,arc,polar} from './kit.mjs'

const y=2.278
export function apexCover(d){
  d.lathe('cm',[[.877,y],[.783,2.445],[.732,2.52],[.576,2.81],[.56,3.01],
    [.552,3.01],[.551,2.813],[.707,2.514],[.851,y],[.877,y]],96)
  d.band('iron',2.293,.019,.876)
  d.band('black',2.964,.115,.563)
  d.circle(12,()=>d.rod('aluminium',[0,y+.01,.881],[0,2.753,.608],.007,6),15)
  d.circle(4,()=>{
    d.frame([0,2.663,.662],[-28.8,0,0],()=>{
      d.cyl('iron',[0,0,.009],.065,.026,24,[90,0,0])
      d.cyl('darkMetal',[0,0,.023],.053,.014,24,[90,0,0])
      for(const k of sides)d.cyl('steel',[k*.038,0,.034],.006,.012,6,[90,0,0])
    })
  },45)
}
export function recoveryDeck(d){
  // Annular deck, tunnel, four gussets and retention stations.
  d.pipe('iron',[0,2.252,0],.9,.506,.048,96)
  d.pipe('darkMetal',[0,2.277,0],.867,.5,.032,96)
  d.ring('titanium',[0,2.296,0],.842,.014,72,5)
  d.pipe('insulation',[0,2.58,0],.526,.501,.622,68)
  d.circle(36,i=>{
    const c=i%3===0?'brass':'dark'
    d.box(c,[0,2.566,.528],[.074,.527,.018],.004)
    d.box('steel',[.038,2.568,.54],[.009,.534,.009])
    d.cyl('aluminium',[0,2.298,.823],.006,.02,6)
  })
  for(const h of [2.317,2.485,2.764,2.83,2.879]){
    d.ring(h>2.777?'titanium':'iron',[0,h,0],.542,.011,64,6)
  }
  d.circle(4,()=>{
    d.panel('aluminium',[[-.156,.01],[.16,.01],[-.12,.452],[-.156,.452]],0,.011,[0,2.29,.693],[0,-90,0])
    d.rod('titanium',[0,2.308,.833],[0,2.73,.554],.016)
    d.cyl('chrome',[0,2.476,.624],.032,.34,16)
    d.cyl('iron',[0,2.619,.624],.042,.086,16)
    d.cyl('aluminium',[0,2.666,.624],.025,.025,8)
    for(const k of sides){
      d.rod('steel',[k*.042,2.311,.768],[k*.031,2.554,.643],.01)
      d.cyl('dark',[k*.08,2.313,.735],.029,.029,10)
    }
  },45)
  const cable=arc(20,t=>polar(t*260-130,.576,2.741+.06*Math.cos(6.28*t)))
  d.tube('steel',cable,.011)
  d.tube('rubber',arc(12,t=>polar(t*126+120,.692,2.334+.018*Math.cos(t*17))),.014)
  for(const k of sides){
    d.frame([0,0,0],k*22,()=>{
      // The two large drogue cups flank the protected recovery cable.
      d.frame([0,2.289,.663],[16,0,0],()=>{
        d.pipe('titanium',[0,.095,0],.126,.115,.197,32)
        d.cyl('black',[0,.028,0],.114,.052,32)
        d.ring('aluminium',[0,.183,0],.125,.008,32,6)
        d.box('steel',[0,.079,.126],[.053,.053,.037],.004)
      })
    })
    d.frame([0,0,0],k*17,()=>d.rod('darkMetal',[0,2.287,.784],[0,2.516,.739],.018,10))
    d.rod('steel',[.036*k,2.35,.734],[k*.22,2.481,.734],.016)
    d.rod('titanium',[.036*k,2.293,.744],[k*.036,2.376,.728],.025)
    d.rod('copper',[.022,2.315,.727],[k*.04,2.31,.706],.009)
  }
  d.cyl('chrome',[0,2.338,.737],.027,.12,16,[0,0,90])
  // Three bag wells beneath the main parachutes and three pilot launch tubes.
  for(const a of [90,180,270])d.frame([0,0,0],a,()=>{
    d.box('blanketBlack',[0,2.321,.689],[.537,.058,.197],.018)
    d.box('webbing',[0,2.365,.69],[.462,.039,.168],.012)
    for(const k of sides){
      d.box('cap',[k*.162,2.388,.69],[.037,.011,.18])
      d.cyl('chrome',[k*.177,2.366,.788],.012,.034,8)
    }
    d.frame([.279,2.31,.639],[12,0,0],()=>{
      d.pipe('steel',[0,.105,0],.057,.051,.217,18)
      d.cyl('gap',[0,.071,0],.051,.093,18)
      d.ring('aluminium',[0,.198,0],.056,.007,16,4)
    })
  })
  d.box('caution',[0,2.351,.641],[.118,.109,.129],.013)
}
export function mainPack(d){
  // One strapped pack occupies most of a quadrant.
  const strip=(a,b,r,s,h)=>[...arc(9,t=>polar(a+(b-a)*t,r,h).filter((_,j)=>j!==1)),...arc(9,t=>polar(b+(a-b)*t,s,h).filter((_,j)=>j!==1))]
  d.loft('cap',[[2.334,strip(-34,34,.797,.559,0)],[2.379,strip(-36,36,.819,.555,0)],
    [2.585,strip(-36,36,.703,.549,0)],[2.738,strip(-34,34,.605,.55,0)]])
  for(const v of [2.382,2.484,2.554,2.685]){
    d.tube('webbing',arc(12,t=>polar(-36+t*72,.853-(v-2.333)*.56,v)),.008,5)
  }
  for(let i=-3;i<=3;i++)d.frame([0,0,0],i*10.4,()=>{
    d.rod('cloth',[0,2.345,.837],[0,2.739,.615],.014,6)
    d.box('steel',[0,2.386,.819],[.045,.037,.021],.004)
  })
}
export function whip(d){
  d.cyl('steel',[0,.026,0],.038,.054,12)
  d.cyl('cream',[0,.061,0],.018,.053,14)
  d.cone('aluminium',[0,.364,0],.0091,.004,.596,12)
  d.ball('iron',[0,.661,0],[.008,.009,.008],8,6)
  d.cyl('rubber',[0,.117,0],.011,.066,10)
}
export function beacon(d){
  d.cyl('titanium',[0,.15,0],.012,.3,10)
  d.cyl('iron',[0,.287,0],.042,.031,16)
  d.cyl('pearl',[0,.327,0],.032,.056,16)
  d.ball('aluminium',[0,.35,0],[.034,.011,.034],16,6)
}
/** The heat-shield panes of the four cabin windows, for a view from outside. They close
 * the openings of portReveals.mjs, which are open holes without the cabin. The outer pane
 * is part of the heat shield (NASA TN D-7439), so it lies just under the skin. */
export function portGlass(d){
  const slope=1.125/2.056,skin=y=>1.908-slope*(y-.389),under=.03 // metres, under is an estimate
  const steps=[-1,-.5,0,.5,1]
  for(const k of sides){
    d.sheet('portGlass',steps.map(v=>steps.map(u=>{
      const h=.924+.25*v,z=.675+.25*u
      return [k*(Math.sqrt(skin(h)**2-z*z)-under),h,z]
    })),.008)
    d.sheet('portGlass',steps.map(v=>steps.map(u=>{
      const x=.61+.153*u,z=.944+.26*v
      return [k*x,.389+(1.908-Math.hypot(x,z))/slope-under/slope,z]
    })),.008)
  }
}
export function bagTie(d){
  d.box('cap',[0,0,0],[2,1,.26])
  for(const s of sides)d.box('webbing',[s*.718,0,0],[.098,.99,.266])
}

