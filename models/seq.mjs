// Quad II. Dimensions in metres. The opening, handclearances and
// tether routing are reconstructed from AS11-40-5927 through 5929.
import {arc,sides} from './kit.mjs'
const zAxis=[90,0,0],xAxis=[0,0,90]
function seqSeal(d){
  // Deep perimeter gasket. The folded handles sit clear of the inner
  // leaf by fifty millimetres. There is no bar across either slide.
  for(const k of sides){
    const x=k*.799
    d.box('kapton',[x,1.806,2.892],[.057,1.076,.112],.009)
    d.box('iron',[x,1.806,2.946],[.054,1.061,.014],.004)
    for(let j=0;j<6;j++){
      const y=1.339+.178*j
      d.box('titanium',[x,y,2.912],[.076,.027,.096],.003)
      d.cyl('steel',[x,y,2.962],.0065,.006,7,zAxis)
    }
    d.cyl('aluminium',[x,2.312,2.977],.028,.071,14,xAxis)
    d.rod('titanium',[x,2.312,2.859],[x,2.312,2.982],.018)
    d.box('iron',[k*.383,2.3,2.891],[.756,.038,.118])
    d.box('darkMetal',[k*.383,1.285,2.891],[.756,.035,.116])
    d.rod('rubber',[k*.778,1.335,2.949],[k*.778,2.291,2.949],.008)
  }
  d.box('iron',[.851,2.263,3.008],[.033,.064,.172],.005)
  for(const k of sides){
    d.cyl('aluminium',[.874+k*.014,2.267,3.09],.025,.024,16,xAxis)
    d.cyl('iron',[.874+k*.014,2.267,3.09],.012,.028,10,xAxis)
  }
  // The latches under the wide door turn on studs in the sill. A cable in a sleeve joins them to
  // the lanyard on the right. The eye over the gap between the doors takes the lanyard of the narrow door. Estimates.
  for(const k of sides)d.box('iron',[.126+k*.391,1.271,2.98],[.03,.017,.07],.003)
  d.rod('blanket',[-.265,1.258,3.006],[.85,1.258,3.006],.005)
  d.rod('blanket',[.85,1.258,3.006],[.85,1.38,2.99],.005)
  d.box('titanium',[-.54,2.345,2.965],[.03,.03,.06],.004)
  d.box('dark',[.824,1.534,2.926],[.088,.326,.104],.007)
  d.box('kapton',[.838,1.524,2.988],[.072,.305,.028])
  for(const y of [1.405,1.592]){
    d.cyl('aluminium',[.85,y,3.108],.016,.061,12)
    d.rod('steel',[.846,y,2.989],[.846,y,3.108],.015)
  }
}
function seqBlanket(d){
  // The lanyard is under an insulated flap. Layered backing, stitched
  // edges and a red stiffener where the closure tab is pulled.
  const w=.193,h=.343
  const at=(u,v)=>[-w*u,h*(v-.5),.028+.0038*Math.sin(19*u+4.7*v)+.0029*Math.sin(v*37+u*7)]
  d.sheet('copperFilm',arc(15,v=>arc(13,u=>at(u,v))),.006)
  for(const u of [0,1])d.tube('foil',arc(24,v=>at(u,v)),.006)
  for(const v of [0,1])d.tube('kapton',arc(16,u=>at(u,v)),.007)
  for(const k of sides)d.box('rubber',[-.099,k*.1,.035],[w,.031,.009],.003)
  // Reconstructed for a 146 mm clear opening between the ties. The
  // cover retains the same centre, panel, hinge and tab position.
  d.box('cloth',[-.106,-.108,.046],[.174,.021,.008],.004)
  for(const k of sides)d.rod('blanket',[-.106+.077*k,-.108,.046],[-.106+.080*k,-.108,.137],.007,12)
  d.rod('red',[-.186,-.108,.137],[-.026,-.108,.137],.009,20)
}
function seqStop(d){
  d.box('iron',[0,0,0],[.042,.023,.033],.003)
  d.cyl('steel',[0,0,.019],.011,.009,12,zAxis)
  d.rod('chrome',[0,0,0],[0,-.042,0],.006,8)
  d.box('red',[0,-.037,.019],[.019,.021,.007],.002)
}
function seqLoop(d){
  d.rod('blanket',[-.061,0,0],[.061,0,0],.0104)
  for(const k of sides)d.rod('steel',[k*.06,0,0],[k*.016,.046,0],.0048)
  d.rod('red',[-.02,.045,0],[.02,.045,0],.006)
}
// The Crew Handbook identifies a fabric pull with two marked runs.
// Its folded webbing accommodates a gloved hand.
// Both ends are stitched back on themselves. The running tapes have
// independent bends at these cuffs in the surface animation.
function seqDoorLoop(d){
  d.rod('blanket',[-.094,0,0],[.094,0,0],.0104,24)
  for(const k of sides){
    d.rod('cloth',[k*.074,0,0],[k*.094,0,0],.011,20)
    d.cyl('cream',[k*.075,0,0],.0114,.002,16,xAxis)
    d.cyl('cream',[k*.093,0,0],.0114,.002,16,xAxis)
    const x=k*.084
    d.box('cream',[x,.005,0],[.018,.013,.016],.002)
    if(k<0)d.cyl('gap',[x,0,0],.0113,.008,20,xAxis)
  }
  // Rolled hem and short lock stitches on the inside of the grip.
  d.rod('cream',[-.074,.00962,.0035],[.074,.00962,.0035],.00069,6)
  for(let i=0;i<12;i++){
    const x=-.071+.012*i
    d.rod('stitch',[x,.01022,.002],[x+.006,.01022,.002],.00043,5)
  }
}
function seqRail(d){
  // Fixed channels and two over-centre rollers in each bay.
  for(const k of sides){
    d.box('iron',[k*.031,0,-.076],[.014,.079,.381],.003)
    d.box('aluminium',[k*.029,-.037,-.076],[.023,.009,.381])
    for(let j=0;j<4;j++)d.cyl('steel',[k*.035,.004,-.199+.101*j],.012,.021,9,xAxis)
  }
  d.box('steel',[0,0,-.26],[.068,.054,.017])
  d.box('titanium',[0,.034,-.138],[.231,.05,.036],.003)
}
function seqTraveller(d){
  d.box('aluminium',[0,.019,-.082],[.041,.028,.212],.004)
  d.box('darkMetal',[0,-.017,0],[.048,.041,.071])
  for(const k of sides){
    d.cyl('chrome',[k*.022,-.013,-.014],.017,.019,12,xAxis)
    d.box('titanium',[k*.023,-.191,0],[.011,.083,.041],.004)
    d.cyl('iron',[k*.023,-.207,0],.012,.015,8,xAxis)
  }
  d.cyl('steel',[0,-.098,0],.018,.151,14)
  d.box('chalk',[0,-.159,0],[.056,.046,.044],.003)
  // The bar the two lines are tied to.
  d.rod('steel',[0,-.05,0],[.132,-.05,0],.005,10)
  for(const x of [.086,.125])d.ring('steel',[x,-.05,0],.009,.0025,14,6,xAxis)
}
function seqHook(d){
  d.tube('steel',[[0,.043,0],[0,.006,0],[0,-.01,-.013],[0,-.011,-.036],[0,.009,-.045],[0,.025,-.035]],.004,8)
  d.cyl('cream',[0,.031,0],.007,.036,11)
  d.rod('chrome',[0,.013,-.003],[0,.024,-.036],.002)
}
function seqCarrier(d){
  // The fork engages this lug on the back of the carry handle.
  d.box('chalk',[-.009,.04,0],[.025,.117,.018],.003)
  d.rod('iron',[-.009,.079,0],[0,.161,0],.007)
  d.cyl('aluminium',[0,.161,0],.017,.026,12,xAxis)
  d.cyl('darkMetal',[0,.161,0],.008,.029,10,xAxis)
  d.rod('aluminium',[-.024,.047,.014],[.035,.047,.014],.006)
}
function seqPin(d){
  d.cyl('steel',[-.006,0,0],.0063,.091,12,xAxis)
  d.cyl('red',[-.047,0,0],.011,.014,10,xAxis)
  d.cyl('chrome',[.036,0,0],.013,.009,12,xAxis)
  d.ring('iron',[.049,0,.014],.014,.0034,14,6,zAxis)
}
function seqClip(d){
  d.tube('steel',arc(15,t=>[.012*Math.cos(5.53*t),0,.016*Math.sin(5.53*t)]),.0023,6)
  d.box('red',[0,0,.014],[.022,.008,.012],.002)
}
export const bayFittings={seqSeal,seqBlanket,seqStop,seqRail,seqTraveller,seqHook,seqCarrier,seqPin,seqClip,seqLoop,seqDoorLoop}

