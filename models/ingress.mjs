import {white} from "./whiteRoom.mjs"
// Service arm 9. Dimensioned from the launcher datum in TM X-62812.
// Members and equipment follow the KSC access arm and closeout photos.
// Each bay is instanced. Small fasteners, cables and guards use a near LOD.
import {sides,around,arc,bareMetal,dressed} from './kit.mjs'
const along=[0,0,90],across=[90,0,0]
const spacing=2.2
const zPost=1.06
function rolled(d,x1,y1,x2,y2,z,width,depth){
  const length=Math.hypot(x2-x1,y2-y1)
  d.frame([(x1+x2)/2,(y1+y2)/2,z],[0,0,Math.atan2(y2-y1,x2-x1)*180/Math.PI],()=>{
    d.box('armWeb',[0,0,0],[length,width,.016])
    for(const k of sides)d.box('armPaint',[0,width*.49*k,0],[length,.013,depth])
  })
}
const railStart=.02,railRun=13.26,band=.4,yellowBand=.3 // m, bands judged against the walkers in KSC-69PC-399
function access(d){
  for(const k of sides){
    const z=k*zPost
    rolled(d,.03,-.109,-13.43,-.109,z,.222,.167)
    rolled(d,.09,2.46,-13.5,2.46,z,.129,.135)
    for(let i=0;i<=6;i++){
      const x=-spacing*i
      rolled(d,x,-.006,x,2.47,z,.127,.119)
      if(i<6)rolled(d,x,i%2?.055:2.425,x-spacing,i%2?2.425:.055,z,.092,.098)
    }
    d.box('armPaint',[-6.6,.083,.931*k],[13.24,.177,.025])
    d.box('armPaint',[-6.6,.55,k*.962],[13.2,.044,.045])
    // One top handrail is banded yellow and black, the other painted (KSC-69PC-399).
    // Which side carries the bands is not settled by the photograph.
    if(k<0)for(let x=railStart;x>railStart-railRun;x-=band)for(const [from,to,finish] of [[0,yellowBand,'caution'],[yellowBand,band,'black']]){
      const a=Math.max(x-to,railStart-railRun),b=x-from
      if(b>a)d.cyl(finish,[(a+b)/2,1.092,k*.924],.034,b-a,14,along)
    }
    else d.cyl('armPaint',[railStart-railRun/2,1.092,k*.924],.034,railRun,14,along)
    // Conduits in saddles behind the top chord.
    for(let i=0;i<3;i++)d.cyl(i===1?'aluminium':'rubber',[-6.6,2.315+i*.062,k*.956],i===1?.018:.025,13.23,10,along)
    d.cyl('armPaint',[.035,1.144,k*1.12],.162,3.39,24)
    for(const y of [-.29,.28,2.37,2.74])d.cyl('rust',[.035,y,1.12*k],.234,.137,18)
    d.box('armPaint',[0,2.741,k*1.12],[.42,.36,.46],.014)
  }
  for(let i=0;i<=6;i++){
    const x=-i*spacing
    d.box('armPaint',[x,2.449,0],[.084,.096,2.11])
    d.box('rust',[x,-.102,0],[.136,.178,2.05])
    if(i<6)d.rod('armPaint',[x,2.489,i%2?1:-1],[x-spacing,2.489,i%2?-1:1],.024,6)
  }
  // Large insulated ventilation connection outside the walking envelope.
  d.tube('roomWhite',[[.48,3.99,-1.31],[-1.47,3.99,-1.31],[-1.8,3.85,-1.31],[-3.27,1.49,-1.31],[-3.51,1.35,-1.31],[-3.78,1.32,-1.31],[-12.8,1.32,-1.31],[-13.38,1.32,-1.31]],.178,24)
  for(let i=0;i<8;i++){
    const x=-3.95-1.28*i
    d.cyl('aluminium',[x,1.32,-1.31],.19,.047,20,along)
    d.rod('armPaint',[x,1.09,-1.06],[x,1.09,-1.52],.042,5)
  }
  for(const k of sides){
    d.rod('armPaint',[-2.62,2.46,k*1.07],[-.55,4.345,k*1.07],.078,4)
    d.rod('armRed',[.32,2.55,k*1.07],[-.55,4.345,k*1.07],.077,4)
  }
  d.rod('armPaint',[-.55,4.345,-1.58],[-.55,4.345,1.25],.089,6)
  // The exterior of the environmental enclosure.
  d.box('porcelain',[-15.166,.019,0],[4.14,.231,4.092],.033)
  d.box('porcelain',[-16.83,2.827,0],[.34,.34,1.92])
  d.box('porcelain',[-16.443,.391,0],[.22,.523,1.789])
  d.box('porcelain',[-15.094,3.077,0],[3.97,.176,4.092],.054)
  for(const k of sides){
    d.box('porcelain',[-15.06,1.553,k*1.977],[3.88,2.997,.154],.034)
    d.box('porcelain',[-13.214,1.534,k*1.346],[.21,3.022,1.367],.037)
    d.box('porcelain',[-16.71,1.535,k*1.437],[.25,3.01,1.123],.033)
    for(let j=0;j<4;j++){
      d.box('chalk',[-13.457-.893*j,1.515,k*2.051],[.063,3.007,.085])
    }
    d.box('steel',[-14.59,2.455,k*2.034],[1.141,.488,.096],.035)
    for(let j=0;j<8;j++)d.box('chalk',[-14.59,2.275+j*.051,k*2.089],[1.08,.019,.074],0,[19,0,0])
  }
  d.box('porcelain',[-13.214,2.741,0],[.212,.619,1.411])
  d.box('porcelain',[-14.88,3.272,.401],[1.2,.262,1.08],.04)
  d.cyl('porcelain',[-14.88,3.52,.401],.354,.38,24)
  d.cyl('aluminium',[-14.88,3.706,.401],.384,.064,24)
}
// Structural detail, independent bars in both directions of the open tread,
// welds, gussets, flange bolts, wire guards, cable saddles and handrails.
function accessBay(d){
  for(let j=0;j<2;j++){
    const x=-j*1.1-.55
    for(const k of sides)d.box('armPaint',[x+.537*k,-.035,0],[.023,.071,1.845])
    // The floor reads as dark and nearly solid in KSC-69PC-399.
    for(let i=0;i<28;i++)d.box('dark',[x+(i-13.5)*.0374,-.025,0],[.011,.052,1.847])
    for(let i=0;i<16;i++)d.box('black',[x,-.012,(i-7.5)*.115],[1.079,.023,.014])
  }
  for(const k of sides){
    const z=k*.97
    for(const y of [.135,.57])d.box('armPaint',[-1.1,y,z],[2.199,.031,.022])
    // Galvanised wire mesh between painted posts (KSC-69PC-399).
    for(let j=0;j<42;j++)d.box('steel',[-.02619-.05238*j,.59,z],[.0037,.927,.004])
    for(let j=0;j<18;j++)d.box('steel',[-1.1,.15+.051*j,z],[2.19,.004,.004])
    for(let j=0;j<2;j++){
      const x=-j*1.1
      d.cyl('armPaint',[x,.56,.919*k],.025,1.04,10)
      d.cyl('armPaint',[x,1.089,.924*k],.041,.104,12,along)
      d.box('armPaint',[x,.119,k*.929],[.133,.155,.041])
      for(const m of sides)d.cyl('iron',[x+m*.044,.137,k*.901],.011,.027,6,across)
      d.box('armWeb',[x,2.389,k*.975],[.072,.224,.142])
      for(const y of [2.315,2.377,2.439])d.cyl('aluminium',[x,y,.953*k],.031,.037,10,along)
      d.box('steel',[x,2.374,.919*k],[.032,.216,.014])
      for(const y of [2.29,2.455])d.cyl('chrome',[x,y,.909*k],.008,.011,6,across)
    }
    // Tapered joint plates with bolt heads and lock washers.
    for(const m of sides){
      const y=m>0?2.459:.044
      d.panel('armPaint',[[-.305,y],[.305,y],[.091,y-m*.291],[-.091,y-m*.291]],.988*k,.019)
      for(const [x,t] of [[-.175,.045],[.175,.045],[0,.047],[0,.177],[-.105,.118],[.105,.118]]){
        d.cyl('rust',[x,y-m*t,.977*k],.022,.007,10,across)
        d.cyl('armRed',[x,y-m*t,.964*k],.016,.023,6,across)
      }
    }
    d.box('armRed',[-.018,1.221,k*1.011],[.053,2.24,.015])
    d.box('armPaint',[0,2.415,k*.765],[.09,.024,.392])
    d.rod('armPaint',[0,2.23,k*.991],[0,2.402,k*.727],.023,5)
    for(const y of [.715,1.178,2.11]){
      d.box('armPaint',[0,y,k*1.061],[.159,.046,.155])
      d.cyl('rust',[0,y,k*.979],.012,.023,6,across)
    }
    d.box('iron',[-1.043,-.12,.6*k],[.044,.081,.483])
    for(const x of [-.07,-1.03,-1.17,-2.13])d.cyl('darkMetal',[x,.002,.844*k],.014,.012,6)
  }
}
function fixture(d){
  // Porcelain reflector, prismatic lens and wire safety cage.
  d.cyl('armPaint',[0,.117,0],.033,.194,10)
  d.cyl('darkMetal',[0,.064,0],.059,.094,16)
  d.cone('porcelain',[0,.002,0],.148,.056,.065,24)
  d.cyl('aluminium',[0,-.031,0],.151,.013,24)
  d.cyl('lamp',[0,-.048,0],.091,.053,24)
  d.ball('warmGlass',[0,-.077,0],[.073,.082,.073],18,9)
  for(const y of [-.052,-.126])d.ring('iron',[0,y,0],.09,.0035,18,5)
  d.circle(6,()=>d.tube('iron',[[0,-.033,.098],[0,-.13,.088],[0,-.154,.058],[0,-.161,0]],.003,5))
}
function dialFace(d){d.cyl('gauge',[0,0,0],.408,.00063,52,along)}
// A gauge with a printed scale. Drawn at the size of its instrument.
function gaugeFace(d){d.cyl('dial',[0,0,0],.408,.00063,52,along)}
function placard(d){d.box('sign',[0,0,0],[.008,1,1],.0035)}
function serviceBox(d){
  d.box('porcelain',[0,0,0],[.124,.525,.336],.016)
  d.box('iron',[.064,0,0],[.017,.466,.298],.007)
  d.box('console',[.075,0,0],[.013,.454,.287],.004)
  for(const k of sides){
    for(const y of [-.208,.208])d.cyl('chrome',[.082,y,k*.128],.008,.008,6,along)
    d.cyl('aluminium',[.091,-.103,.061*k],.041,.034,16,along)
    d.cyl(k===1?'green':'red',[.113,-.103,.061*k],.027,.026,16,along)
  }
  for(let i=0;i<8;i++)d.box('gap',[.083,.037+i*.018,0],[.002,.008,.179])
  d.tube('rubber',[[-.011,-.228,0],[-.011,-.47,0],[-.064,-.53,0],[-.084,-.683,0]],.018,10)
  d.cyl('aluminium',[-.011,-.29,0],.027,.053,12)
}
// The room's outer walls are also the ones seen from inside.
export const ingress={...dressed({porcelain:'roomPanel'},{access}),accessBay,...dressed({...bareMetal,porcelain:'roomWhite'},{fixture}),dialFace,gaugeFace,placard,...dressed({...bareMetal,porcelain:'instrumentBlue',iron:'roomGrey',console:'instrumentBlue'},{serviceBox}),...white}
