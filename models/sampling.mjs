// A11 tools. Allton, Catalog of Apollo Lunar Surface Geological Sampling
// Tools and Containers, figs. 6–11, 25, 31, 49, 70–73, 101–103. Origin
// at the tip of each shaft, +Y along it. Keep moving parts independent.
import {arc,sides} from './kit.mjs'
import {pocketDimensions as p,pocketX} from '../src/data/pocket.ts'
export {sample10072} from './basalt.mjs'

export function tongs(d){
  // Short T-handle tongs. Thin rod, sliding actuator, a yoke with clevis
  // pins at the end. The jaws pivot in the X/Y plane about the pins.
  d.cyl('aluminium',[0,.418,0],.0041,.482,16)
  d.rod('steel',[.005,.122,0],[.005,.622,0],.0015)
  d.rod('aluminium',[0,.663,-.05],[0,.663,.05],.007,20)
  d.cyl('iron',[0,.636,0],.005,.04,12)
  d.cyl('aluminium',[0,.653,0],.009,.011,12)
  d.cyl('steel',[0,.184,0],.0083,.031,12)
  for(const k of sides){
    d.rod('iron',[0,.663,k*.048],[0,.663,k*.05],.0072,12)
    d.box('aluminium',[.004,.14,k*.008],[.026,.089,.0023])
    d.box('steel',[-.008,.14,k*.006],[.003,.086,.003])
    d.rod('aluminium',[k*.006,.105,-.011],[k*.006,.105,.011],.0031,12)
    d.rod('iron',[k*.006,.105,k*.011],[k*.006,.105,k*.0123],.002,8)
  }
  for(const y of [.101,.179])d.box('steel',[.001,y,0],[.024,.006,.015])
  for(let i=0;i<8;i++)d.ring('darkMetal',[0,.56+i*.0024,0],.0054,.00081,12,5)
}
export function tongSlide(d){
  d.cyl('steel',[0,0,0],.009,.029,14)
  d.rod('aluminium',[0,0,-.047],[0,0,.047],.005,16)
  d.cyl('darkMetal',[0,-.013,0],.0095,.0024,14)
}
export function tongJaw(d){
  d.rod('iron',[0,0,-.006],[0,0,.006],.005,16)
  d.rod('steel',[0,.024,0],[0,-.009,0],.0038,12)
  // The wire loops cradle the sides, leaving the face of the rock clear.
  const w=.0015875
  for(const k of sides){
    d.tube('aluminium',[[0,-.005,k*.002],[.02,-.032,k*.016],[.032,-.065,k*.021],
      [.034,-.079,k*.02],[.031,-.088,k*.017],[.025,-.097,k*.01],[.02,-.1,k*.004],[.019,-.1,0]],w,10)
  }
  d.rod('aluminium',[.033,-.074,-.02],[.033,-.074,.02],w)
}
function bound(d){
  for(const k of sides){
    d.rod('aluminium',[k*.11,0,-.075],[k*.11,0,.075],.0024)
    d.rod('aluminium',[-.11,0,k*.075],[.11,0,k*.075],.0024)
    d.rod('blanket',[k*.11,-.003,-.07],[k*.11,-.003,.07],.0038)
    d.rod('blanket',[-.108,-.003,k*.075],[.108,-.003,k*.075],.0038)
    for(const l of sides)d.box('steel',[k*.11,0,l*.074],[.009,.009,.009],.002)
  }
}
export function bagRim(d){
  bound(d)
  d.tube('steel',[[.109,0,-.069],[.142,.027,-.058],[.151,.029,-.044],[.151,.029,.044],[.142,.027,.058],[.109,0,.069]],.0036)
  d.rod('blanket',[.151,.029,-.057],[.151,.029,.057],.009,14)
  d.tube('steel',[[-.107,0,-.061],[-.117,0,-.059],[-.117,0,.059],[-.107,0,.061]],.002)
  // Tether and spring snap.
  d.ring('steel',[.111,.003,-.052],.012,.0017,16,6,[90,0,0])
  d.tube('iron',[[.118,.011,-.053],[.127,.018,-.055],[.124,.029,-.055],[.108,.03,-.055],[.107,.021,-.055]],.0019)
}
export function bagBase(d){bound(d)}
export function hammer(d){
  // 410 mm overall. The striking face is on +X at (0.071,0.391,0).
  d.cyl('aluminium',[0,.196,0],.0106,.39,16)
  d.cyl('titanium',[0,.098,0],.0152,.189,16)
  d.cyl('steel',[0,.008,0],.0172,.016,20)
  d.cyl('steel',[0,.19,0],.016,.029,20)
  for(let j=0;j<9;j++)d.ring('iron',[0,.029+j*.016,0],.0151,.00076,16,5)
  d.cyl('aluminium',[0,.24,0],.013,.064,16)
  d.cyl('steel',[0,.364,0],.014,.017,16)
  d.box('steel',[.003,.391,0],[.084,.036,.037],.004)
  d.cyl('aluminium',[.046,.391,0],.016,.027,16,[0,0,90])
  d.cyl('iron',[.062,.391,0],.019,.018,22,[0,0,90])
  d.panel('aluminium',[[-.089,.406],[-.03,.377],[-.028,.408],[-.089,.41]],0,.027)
  d.cyl('darkMetal',[.002,.41,0],.011,.0007,12)
}
export function coreTube(d){
  // Fig. 9. A split sleeve, 12.535 inch useful length. The tapered bit,
  // adapter and plug are separate. The top interface is 399 mm above tip.
  d.pipe('aluminium',[0,.18,0],.01336,.01098,.3184,24)
  d.pipe('steel',[0,.1802,0],.01098,.00993,.3184,24)
  for(const y of [.032,.26,.329]){
    d.pipe('titanium',[0,y,0],.01372,.01323,.001,20)
  }
  d.pipe('titanium',[0,.2981,0],.0135,.012,.054,20)
  for(let j=0;j<16;j++)d.pipe('darkMetal',[0,.271+j*.0034,0],.01361,.0132,.00046,18)
  d.pipe('aluminium',[0,.344,0],.01396,.0096,.01,24)
}
export function coreCoupling(d){
  d.cyl('steel',[0,.355,0],.014,.012,20)
  d.cyl('aluminium',[0,.38,0],.0123,.038,20)
  d.cyl('darkMetal',[0,.382,0],.00352,.034,14,[90,0,0])
  d.cyl('iron',[0,.382,0],.00352,.035,12,[0,0,90])
}
export function coreBit(d){
  d.lathe('iron',[[.0134,0],[.014,.001],[.014,.024],[.01,.024],[.0098,.018],[.0134,0]],24)
  d.pipe('steel',[0,.0132,0],.01436,.0139,.0047,26)
}
export function corePlug(d){
  d.cyl('aluminium',[0,.0168,0],.0147,.005,20)
  d.pipe('steel',[0,.026,0],.0151,.01386,.019,20)
  for(let j=0;j<4;j++)d.ring('titanium',[0,.021+j*.003,0],.015,.00056,20,6)
}
export function coreSoil(d){
  d.cyl('lunarRock',[0,.05,0],.00982,.1,24)
  d.ball('dust',[0,.00027,0],[.0096,.0019,.0096],20,9)
}
export function extension(d){
  // Bayonet locks over the last 33 mm of the male spigot. The T is
  // offset from the hammering anvil, so both gloves clear the swing.
  d.cyl('aluminium',[0,.305,0],.01143,.554,20)
  d.pipe('titanium',[0,.025,0],.0167,.0126,.05,20)
  d.pipe('steel',[0,.032,0],.019,.0167,.035,20)
  d.ring('iron',[0,.016,0],.019,.0016,18)
  d.cyl('aluminium',[0,.51,0],.0154,.094,16)
  d.cyl('steel',[0,.579,0],.014,.06,18)
  d.rod('aluminium',[-.0775,.567,0],[.0775,.567,0],.0104,16)
  d.cyl('iron',[0,.604,0],.0166,.012,24)
  d.cyl('steel',[0,.558,0],.017,.008,18)
  for(const k of sides)d.rod('titanium',[.074*k,.567,0],[.0775*k,.567,0],.0106,16)
  for(let i=0;i<5;i++)d.ring('iron',[0,.48+.014*i,0],.0155,.00063,12,4)
  d.cyl('darkMetal',[0,.022,0],.00347,.041,8,[0,0,90])
}

// Apollo Lunar Sample Return Container. Overall envelope 480 × 300 ×
// 200 mm, 2 mm Al 7075 wall with a stiffening grid and wire mesh liner.
export function rockBox(d){
  // JSC-23454 p.49. Approx. 2 mm 7075 shell with ribbing, York mesh
  // packing and two fluorosilicone grooves around the knife seal.
  d.box('aluminium',[0,.001,0],[.48,.002,.27])
  d.box('iron',[0,.006,0],[.468,.008,.265],.003)
  for(let i=-13;i<=13;i++)d.box('titanium',[i*.017,.01,0],[.0011,.001,.259])
  for(const k of sides){
    d.box('aluminium',[k*.239,.083,0],[.002,.166,.267])
    d.box('aluminium',[0,.083,k*.134],[.476,.166,.002])
    for(let j=0;j<6;j++)d.box('aluminium',[k*.24,.085,j*.05-.125],[.007,.151,.006])
    for(let j=0;j<=10;j++){
      const x=(j-5)*.0464
      d.box('steel',[x,.077,k*.135],[.005,.151,.007])
      d.box('aluminium',[x,.077,k*.138],[.0027,.143,.003])
    }
    for(let j=0;j<3;j++){
      const h=j*.07+.014
      d.box('aluminium',[0,h,k*.135],[.478,.007,.007])
      d.box('aluminium',[.24*k,h,0],[.007,.007,.27])
    }
    d.box('aluminium',[0,.164,k*.131],[.48,.01,.016],.002)
    d.box('aluminium',[.234*k,.164,0],[.016,.01,.256],.002)
    for(const a of sides){
      d.box('iron',[0,.169,k*(.131+a*.005)],[.478,.002,.002])
      d.box('iron',[k*(.234+a*.005),.169,0],[.002,.002,.258])
    }
    d.box('steel',[0,.169,k*.131],[.468,.003,.001])
    d.box('steel',[.234*k,.169,0],[.001,.003,.26])
    d.rod('iron',[k*.078,.168,.139],[k*.189,.168,.139],.011,14)
    for(const n of sides)d.box('iron',[k*.156+n*.043,.109,-.141],[.014,.119,.01],.003)
    d.box('titanium',[k*.156,.072,-.147],[.111,.029,.015],.003)
    d.cyl('aluminium',[k*.156,.067,-.159],.015,.016,10,[90,0,0])
    d.rod('iron',[k*.156-.035,.071,-.159],[k*.156+.035,.071,-.159],.0053,14)
  }
  d.box('chalk',[0,.095,-.141],[.122,.044,.004])
  d.tube('steel',[[-.127,.158,-.136],[-.128,.188,-.169],[-.126,.207,-.197],[-.071,.207,-.197],[-.065,.186,-.169],[-.063,.16,-.135]],.0036,10)
  d.box('black',[0,.102,-.1432],[.103,.009,.001])
  for(let j=0;j<7;j++)d.box('titanium',[.014*j-.031,.083,-.1434],[.01,.004,.001])
}
export function rockCam(d){
  d.tube('aluminium',[[-.031,0,0],[-.028,-.056,-.009],
    [.028,-.056,-.009],[.031,0,0]],.0056,10)
  d.rod('steel',[-.028,-.056,-.009],[.028,-.056,-.009],.007,14)
  for(const k of sides){
    d.cyl('aluminium',[k*.03,0,0],.011,.009,16,[0,0,90])
    d.cyl('steel',[k*.035,0,0],.006,.003,10,[0,0,90])
  }
}
// The left front and right rear of these reinforced bands take the
// two clips of the Lunar Equipment Conveyor. Local X is the hinge.
export function srcBail(d){
  const loop=[[-.081,.002,0],[-.081,.094,0],[-.071,.104,0],
    [.071,.104,0],[.081,.094,0],[.081,.002,0]]
  d.tube('steel',loop,.0055,10)
  d.rod('blanket',[-.051,.104,0],[.051,.104,0],.008,14)
  for(const k of sides){
    d.rod('red',[.052*k,.104,0],[.056*k,.104,0],.0064,10)
    d.cyl('iron',[k*.081,.001,0],.009,.013,14,[0,0,90])
  }
}
export function rockLid(d){
  // Hollow the cover above the packing. The paired continuous sealing
  // edges are proud of the underside in the opened view.
  d.box('aluminium',[0,.197,0],[.479,.002,.27])
  d.box('darkMetal',[0,.19,0],[.445,.01,.239],.003)
  for(const k of sides){
    d.box('aluminium',[0,.183,k*.13],[.479,.026,.012],.002)
    d.box('aluminium',[.233*k,.183,0],[.012,.026,.25],.002)
    d.box('steel',[0,.17,k*.131],[.468,.002,.004])
    d.box('steel',[.234*k,.17,0],[.004,.002,.262])
  }
  for(let j=0;j<11;j++)d.box('steel',[(j-5)*.045,.198,0],[.006,.006,.265])
  for(let j=0;j<5;j++)d.box('aluminium',[0,.198,(j-2)*.065],[.459,.006,.006])
  for(const k of sides){
    d.rod('aluminium',[k*.081,.169,.139],[k*.02,.169,.139],.011,12)
    d.box('steel',[k*.157,.197,-.003],[.043,.012,.287],.004)
    d.box('titanium',[k*.157,.177,-.143],[.053,.035,.009],.003)
    d.rod('steel',[k*.057,.204,-k*.097],[k*.24,.204,-k*.097],.005,12)
  }
  d.tube('blanket',[[-.14,.205,-.007],[-.081,.243,-.008],[.079,.243,-.008],[.14,.205,-.007]],.009,10)
}
// Allton figs. 5–7. Four long sections including the grip, with
// the scoop pivoting once more onto the outside of the folded stem.
export function fieldRing(d){
  d.ring('aluminium',[0,0,0],.05,.0035,58,10,[90,0,0])
  d.ring('steel',[0,0,-.0028],.051,.001,58,7,[90,0,0])
  d.box('steel',[0,.058,0],[.023,.019,.016],.004)
  d.cyl('iron',[0,.071,0],.009,.018,16)
  d.rod('aluminium',[-.019,.059,0],[.019,.059,0],.0029,12)
  for(const k of sides)d.rod('steel',[k*.009,.046,0],[k*.016,.056,0],.0024,10)
}
export function clevis(d){
  // Offset hinge ears leave room for the two tubes when folded.
  d.rod('titanium',[-.0109,0,0],[.0109,0,0],.0056,12)
  for(const k of sides){
    d.rod('iron',[k*.0098,0,0],[k*.0115,0,0],.0029,8)
    d.box('aluminium',[k*.0067,.005,-.005],[.0036,.016,.017],.0014)
  }
}
export function fieldStem(d){
  d.cyl('aluminium',[0,.104,0],.0074,.207,18)
  d.cyl('steel',[0,.032,0],.0085,.064,18)
  d.cyl('titanium',[0,.189,0],.0084,.038,18)
  d.cyl('steel',[0,.016,0],.0028,.019,12,[0,0,90])
  for(const h of [.027,.042,.16,.175])d.cyl('iron',[0,h,0],.0087,.003,16)
}
export function fieldGrip(d){
  d.cyl('aluminium',[0,.097,0],.008,.194,18)
  d.cyl('iron',[0,.047,0],.009,.05,16)
  d.rod('steel',[-.049,.193,0],[.049,.193,0],.006,20)
  for(const k of sides)d.rod('titanium',[.042*k,.193,0],[.05*k,.193,0],.0069,12)
}
// The open side gussets are sewn between two panels, with the top binding
// pulled taut. Match the turned edge and tape on the left thigh in S69-38889.
// Dimensions describe the clear space, measured from the inside of each seam.
const seam=(d,line,n=20)=>{
  for(let i=0;i<n;i++)d.rod('stitch',line((i+.11)/n),line((i+.84)/n),.00039,5)
}
const {sin,cos,PI}=Math
function pouch(d,sag){
  // The two side gussets unfold to the width of the sampler. Keep the
  // turned tape, the pleats and the floor seam outside the clear slot.
  const drop=.005,h=p.mouth-p.floor+drop,half=p.z+.004
  const back=-p.x-.003
  const elevation=v=>p.floor-drop+v*h
  const edge=(u,v)=>[back,elevation(v),half*(2*u-1)]
  const face=(u,v,offset=0)=>{
    const y=elevation(v)
    const crease=.0035*sin(2.6+7.3*v+2.1*sin(5.3*u))+.0022*sin(PI*v)*sin(9.1*u+3.3*v)
    const billow=sin(PI*u)*(.007+crease)*sin(PI*v)
    const x=p.x+.0048+billow+offset
    return [pocketX(x,y,sag),y,half*(2*u-1)]
  }
  const gusset=(k,u,v)=>{
    const b=face((k+1)*.5,v)
    // A small pleat at each third of the concertina. At the top it
    // runs out under the binding. The front panel gathers against
    // the upper part of this seam only once the sample is at rest.
    const fold=Math.sin(3*PI*u)**2*(1-.64*v**8)
    return [back+(b[0]-back)*u,b[1],k*(half+fold*(.0028-.0014*cos(6*PI*u+2*v)))]
  }
  d.sheet('beta',arc(22,v=>arc(22,u=>face(u,v))),.0022)
  d.sheet('beta',arc(10,v=>arc(8,u=>edge(u,v))),.002)
  d.sheet('beta',arc(8,v=>arc(12,u=>[back+(face(u,0)[0]-back)*v,p.floor-drop-.004*sin(PI*v)*sin(PI*u),half*(2*u-1)])),.0021)
  for(const k of sides){
    const lip=(u,v)=>gusset(k,u,v)
    d.sheet('beta',arc(16,v=>arc(18,u=>lip(u,v))),.002)
    d.tube('betaTape',arc(20,u=>lip(u,1)),.0024,7)
    d.tube('betaTape',arc(18,v=>lip(1,v)),.0025,7)
    d.tube('betaTape',arc(16,u=>lip(u,0)),.0025,7)
    seam(d,v=>lip(.936,v))
  }
  d.tube('betaTape',arc(18,u=>face(u,0)),.0025,7)
  // Stitched edge: down one side, round the bottom and up the other.
  const rim=[...arc(14,v=>edge(0,1-v)),...arc(10,u=>edge(u,0)).slice(1,-1),...arc(14,v=>edge(1,v))]
  d.tube('betaTape',rim,.0024,7)
  d.tube('stitch',rim.map(([x,y,z])=>[x+.0026,y,z]),.0007,5)
  // Hem of the mouth, taped, and the strip the flap fastens to.
  d.tube('betaTape',arc(18,u=>face(u,1)),.0026,7)
  for(const v of [.955,.925])seam(d,u=>face(.04+.92*u,v,.0014),22)
  const strip=(u,v,offset=0)=>face(.12+.76*u,.7+.12*v,.0012+offset)
  d.sheet('betaTape',arc(4,t=>arc(16,u=>strip(u,t))),.0016)
  for(const v of [.1,.9])seam(d,u=>strip(u,v,.001))
  for(const k of sides){
    // The straps end in flat folded tape on the thigh.
    d.box('betaTape',[-.066,.089*k,0],[.005,.034,.188],.002)
    d.box('webbing',[-.066,.089*k,.098],[.006,.025,.006],.002)
    d.box('steel',[-.065,.09*k,.101],[.008,.007,.004],.001)
  }
}
export const pocket=d=>pouch(d,0)
export const pocketSag=d=>pouch(d,1)
export function flap(d){
  // Thin cloth that bows over what is in the pocket and droops at its ends.
  const cover=(u,v)=>[p.cover*u,.006*sin(PI*u)*(1-(2*v-1)**4)+.0009*sin(PI*u)*sin(11*v+u*4)-.004*sin(PI*u)*(2*v-1)**6,.196*(v-.5)]
  d.sheet('beta',arc(10,u=>arc(18,v=>cover(u,v))),.003)
  for(const u of [0,1]){
    d.tube('betaTape',arc(14,v=>cover(u,v)),.0026,8)
    d.tube('betaTape',arc(12,v=>cover(v,u)),.0024,8)
    seam(d,t=>{const [x,y,z]=cover(t,u?.975:.025);return [x,y+.0019,z]},15)
  }
}
// A compliant second fold. The broad ochre loop lets the pressure
// glove pull the fastening tape without a fingertip pinch.
export function pocketLip(d){
  const hem=(u,v,offset=0)=>[
    offset+.0017*v*sin(13*u+.72*v)+.0018*v*sin(PI*u),
    -v*(p.apron-.005*sin(PI*u)**2+.002*sin(9*u)),.195*(u-.5)]
  d.sheet('beta',arc(9,v=>arc(18,u=>hem(u,v))),.003)
  for(const u of [0,1])d.tube('betaTape',arc(7,v=>hem(u,v)),.0022,8)
  d.tube('betaTape',arc(22,u=>hem(u,1)),.0026,9)
  d.sheet('betaTape',arc(4,v=>arc(18,u=>hem(u,.36+.55*v,.0039))),.0022)
  d.sheet('betaTape',arc(3,v=>arc(18,u=>hem(.084+.832*u,.439+.426*v,-.0042))),.002)
  for(const t of [.41,.48,.87])seam(d,u=>hem(u,t,.00523))
  const handle=(u,v)=>{
    const a=PI*v
    return [.007+.066*sin(a)+.0019*sin(u*PI)*sin(a),
      -.049+.034*cos(a)-.013*sin(a),.032*(u-.5)+.0028*sin(2*a)]
  }
  d.sheet('pullLoop',arc(17,t=>arc(4,u=>handle(u,t))),.00325)
  for(const u of [0,1])d.tube('webbing',arc(19,v=>handle(u,v)),.00113,6)
  for(const y of [-.017,-.079]){
    d.box('betaTape',[.006,y,0],[.004,.012,.045],.001)
    seam(d,t=>[.0081,y,.038*(t-.5)],7)
  }
}
// Jettison bag: a white Beta-cloth sack about 1.0 by 0.7 m when flat
// (Lunar Surface Journal, alsj-JettBag.html), tied at the neck. In
// AS11-40-5850 it lies on its side, well filled and creased.
export function jettBag(d){
  d.lathe('beta',[[0,0],[.13,.004],[.215,.07],[.243,.17],[.232,.27],[.176,.36],[.085,.415],[.046,.432],[.04,.452],[.072,.492],[0,.487]],22)
  // Hard things inside push the cloth out in places.
  for(const [x,y,z,r] of [[.13,.12,.1,.13],[-.12,.2,.08,.14],[.02,.25,-.14,.13],[-.07,.1,-.12,.12],[.1,.29,-.02,.11]])
    d.ball('beta',[x,y,z],[r,r*.84,r],14,9)
  d.ring('betaTape',[0,.44,0],.045,.007,16,5)
}
