// Block II command module windows. CM axes in these models are +Y
// towards the docking tunnel, +Z above the couches and +X to the right.
// NASA TN D-7439 figs 1–4, pp. 4 and 6. AOH 2.12.4.1.5 fig. 2.12-22.
// News Reference pp. 47, 48, 81, 140. Dimensions in metres.
import {around,sides} from './kit.mjs'
import {unifiedHatch} from './hatch.mjs'

const inch=.0254,normal=[90,0,0]
const rounded=(poly,dist,n=4)=>poly.flatMap(([x,y],i)=>{
  const approach=j=>{
    const [a,b]=poly[(i+j+poly.length)%poly.length]
    const t=Math.min(.49,dist/Math.hypot(a-x,b-y))
    return [(a-x)*t,(b-y)*t]
  }
  const a=approach(-1),b=approach(1)
  return Array.from({length:n+1},(_,j)=>{
    const t=j/n
    return [x+(1-t)**2*a[0]+t*t*b[0],y+(1-t)**2*a[1]+t*t*b[1]]
  })
})
const rect=(x,y,r,c=0)=>rounded([[-x,c-y],[x,c-y],[x,c+y],[-x,c+y]],r)
const grow=(poly,k,y0=0)=>poly.map(([x,y])=>[x*(1+k),y+(y-y0)*k])
const round=(r,y=0)=>Array.from({length:56},(_,j)=>[r*Math.cos(j*Math.PI/28),y+r*Math.sin(j*Math.PI/28)])
const fmt=x=>+x.toFixed(6)
const prism=(poly,t)=>'extrude2d(['+poly.map(x=>'('+x.map(fmt).join(',')+')').join(',')+'],'+fmt(-t/2)+','+fmt(t/2)+')'
function ring(d,finish,outer,inner,z,t){
  d.add(finish,prism(outer,t)+' | cut('+prism(inner,t+.006)+')',[0,0,z],normal)
}
function stations(d,poly,space,fn){
  for(const [i,[x,y]] of poly.entries()){
    const [a,b]=poly[(i+1)%poly.length],n=Math.round(Math.hypot(a-x,b-y)/space)
    for(let j=0;j<n;j++)fn(x+(a-x)*(j+.5)/n,y+(b-y)*(j+.5)/n)
  }
}
function screw(d,x,y,z,r=.0043){
  d.cyl('titanium',[x,y,z],r,.0036,10,normal)
  d.box('darkMetal',[x,y,z+.0019],[1.51*r,.001,.0006],0,[0,0,(x-y)*643])
}
function wing(d,x,y,z,a){
  d.frame([x,y,z],[0,0,a],()=>{
    d.box('aluminium',[0,0,0],[.019,.056,.012],.003)
    d.cyl('darkMetal',[0,.006,.009],.008,.009,14,normal)
    d.box('porcelain',[0,.013,.019],[.008,.041,.016],.003,[18,0,0])
    screw(d,0,-.019,.0066)
  })
}
const forward=k=>rounded([[-.108,.004],[-.035,.267],[-.011,.292],[.027,.292],[.062,.254],[.095,.129],[.005,-.038],[-.064,-.038]]
  .map(([x,y])=>[-k*x,y]),.021)
const side=rect(6.5*inch,6.5*inch,.044)
const centres=(d,k,fwd,fn)=>fwd?d.frame([k*.61,1.242,.713],[90,0,0],fn):d.frame([k*.966,.924,.675],-90*k,fn)
function frames(d,k,fwd){
  const aperture=fwd?forward(k):side,c=fwd?.127:0
  const inner=w=>grow(aperture,w,c)
  const depth=fwd?.059:.083
  const wall=fwd?rect(.19,.223,.045,.124):rect(.244,.247,.037)
  ring(d,'interior',wall,inner(.24),-.029,.091)
  ring(d,'insulation',fwd?rect(.322,.387,.019,.235):rect(.4,.414,.017),inner(.167),-.056,.012)
  ring(d,'consoleRim',fwd?rect(.252,.26,.031,.134):rect(.296,.322,.026),inner(.146),-.032,.034)
  for(const a of sides){
    for(const b of sides)screw(d,(fwd?.162:.218)*a,c+(fwd?.191:.221)*b,.018)
  }
  ring(d,'consoleRim',inner(.249),inner(.191),.002,.023)
  ring(d,'steel',inner(.201),inner(.065),.005,.026)
  ring(d,'interior',inner(.19),inner(.049),.017,.0045)
  ring(d,'rubber',inner(.057),aperture,.004,.019)
  ring(d,'oxide',inner(.022),aperture,-.007,.007)
  // An eye 15 in aft must see the upper 35° reference through the
  // complete stack. Open the outer shroud on that cone of sight.
  const reveal=k=>fwd?grow(aperture,k,0):inner(.009)
  ring(d,'darkMetal',inner(.275),reveal(.083),-depth*.448,depth*.81)
  ring(d,'titanium',inner(.327),reveal(.153),-depth-.008,.042)
  stations(d,inner(.139),.054,(x,y)=>screw(d,x,y,.021,.0038))
  if(!fwd){
    for(const j of sides){
      d.box('steel',[0,j*.212,.023],[.341,.026,.017],.003)
      for(const x of [-.136,-.083,.083,.136])screw(d,x,j*.212,.032)
      wing(d,j*.205,-.052,.024,j*7)
    }
    d.rod('aluminium',[-.14,.223,.032],[-.14,.223,.065],.014,12)
    d.rod('aluminium',[.14,.223,.032],[.14,.223,.065],.014,12)
    d.rod('consoleRim',[-.14,.223,.065],[.14,.223,.065],.013,14)
    return
  }
  // COAS slide and clamping screw, visible along the inboard rim.
  d.frame([-.146*k,.224,.026],[0,0,-k*19],()=>{
    d.box('iron',[0,0,0],[.053,.131,.024],.005)
    d.box('aluminium',[0,0,.015],[.043,.126,.012],.003)
    d.box('gap',[0,0,.021],[.018,.122,.002])
    for(const a of sides){
      d.box('titanium',[.011*a,0,.024],[.008,.112,.006])
      for(const b of sides)screw(d,.016*a,.052*b,.021,.0031)
    }
    d.cyl('chrome',[0,-.014,.036],.008,.054,12,[0,0,90])
    d.cyl('darkMetal',[-k*.036,-.014,.036],.015,.024,20,[0,0,90])
    around(12,a=>d.cyl('titanium',[-k*.036,-.014+.015*Math.cos(a*Math.PI/180),.036+.015*Math.sin(a*Math.PI/180)],.0017,.019,6,[0,0,90]))
  })
  d.frame([k*.123,.242,.02],[0,0,-k*17],()=>{
    d.box('darkMetal',[0,0,0],[.064,.112,.008],.003)
    for(const a of sides)screw(d,0,.045*a,.005,.0026)
    for(let i=0;i<5;i++)d.box('porcelain',[0,.027-i*.012,.0045],[.041-(i%2)*.011,.003,.0009])
  })
  for(const a of sides){
    d.box('aluminium',[a*.18,.124,.017],[.004,.302,.003])
    for(let i=0;i<4;i++)screw(d,a*.18,.012+.071*i,.02,.0028)
  }
  wing(d,k*.123,.065,.021,-k*18)
  wing(d,-k*.028,-.074,.021,90)
  // Yellow epoxy sight references on the commander's inner pane.
  // The 80th percentile eye datum is 15 inches aft of the scale.
  for(let a=-5;a<=35;a+=5){
    if(k>0&&a!==5&&a!==35)continue
    const y=15*inch*Math.tan(a*Math.PI/180),hits=[]
    for(const [i,[u,v]] of aperture.entries()){
      const [x,b]=aperture[(i+1)%aperture.length]
      if((v>y)!==(b>y))hits.push(u+(x-u)*(y-v)/(b-v))
    }
    const u=k<0?Math.min(...hits):Math.max(...hits)
    const span=k<0?(a%10===0?.024:.012):.014
    if(Number.isFinite(u))d.box(k<0?'sightGold':'black',[u-k*span*(k<0?.57:-.83),y,k<0?-.0065:.0199],[span,.00182,.00032])
  }
}
export function portFrames(d){
  for(const k of sides)for(const fwd of [false,true])centres(d,k,fwd,()=>frames(d,k,fwd))
}
function panes(d,poly,thickness,outer,z=0,sign=-1,shield=poly){
  // Distinct pressure panes, dry nitrogen gap, vented void and a
  // 0.70 inch fused-silica heat-shield pane. Film colours are estimates.
  for(const delta of [0,thickness+.1*inch])
    d.panel('pressureGlass',poly,z+sign*(delta+thickness*.5),thickness)
  d.panel('outerGlass',shield,z+sign*(outer+.35*inch),.7*inch)
}
export function commandPanes(d){
  for(const k of sides){
    centres(d,k,true,()=>panes(d,forward(k),.20*inch,.046,0,-1,grow(forward(k),.155)))
    centres(d,k,false,()=>panes(d,side,.25*inch,.073))
  }
  d.frame([0,1.125,1.521],[-28.8,0,0],()=>panes(d,round(4.5*inch,.073),.23*inch,.169,-.093,1))
}
export function hatchDoor(d){
  unifiedHatch(d,true)
  d.frame([0,.073,-.119],[0,180,0],()=>{
    d.pipe('interior',[0,0,0],.146,.1143,.012,56,normal)
    for(const k of sides)for(const angle of [0,55,90]){
      d.frame([0,0,0],[0,0,(k>0?0:180)+angle],()=>{
        d.box('black',[.131,0,.0065],[.028,.004,.001])
        if(angle===55)d.box('black',[.131,-.007,.0065],[.028,.002,.001])
      })
    }
  })
}
export function boostMasks(d){
  // Block II BPC. The 8-inch round port aligns with the left rendezvous
  // window. The hatch remains visible, side windows and right RV do not.
  for(const k of sides){
    centres(d,k,false,()=>{
      d.box('insulation',[0,0,-.119],[.772,.772,.019])
      d.box('darkMetal',[0,.121,-.108],[.664,.011,.004])
      for(const j of sides)screw(d,j*.103,.121,-.104)
    })
    centres(d,k,true,()=>{
      const wall=rect(.262,.329,.041,.12)
      if(k<0){
        ring(d,'insulation',wall,round(4*inch,.144),-.113,.028)
        d.pipe('steel',[0,.144,-.096],.125,.1016,.012,46,normal)
        d.pipe('rubber',[0,.144,-.088],.113,.1016,.006,46,normal)
      }else d.panel('insulation',wall,-.11,.026)
    })
  }
}
