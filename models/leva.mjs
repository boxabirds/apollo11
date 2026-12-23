// Apollo 11/12 LEVA. Front is +Z. NASM A19730041001, AS11-40-5903,
// ALSJ 69-H-670, KSC-70PC-18, 70-HC-80. No centre shade or red stripe.
// Fit to the 305 x 368 x 356 mm envelope. Seam paths and valve clearances
// below are estimates from photographs. See docs/audit/suits.md.
import {arc,sides} from './kit.mjs'
const {abs,sin,cos,hypot,sqrt,asin,atan2,PI}=Math
const tau=PI*2
const mix=(a,b,u)=>a+(b-a)*u
// Project a continuous preform onto the double-curved sun visor. The
// material computes the analytic outward normal from this same ellipsoid.
export const aperture=phi=>asin(1/( (abs(cos(phi))/.866)**2.35+
  (abs(sin(phi))/(sin(phi)>0?.837:.824))**2.35 )**(1/2.35))
export function lens(phi,theta,offset=0){
  return [(.153+offset)*sin(theta)*cos(phi),
    .162+(.162+offset)*sin(theta)*sin(phi),
    .021+(.175+offset)*cos(theta)]
}
function cover(phi,t,bias=0){
  // Conform to the brow seal, then follow the deeper Beta-cloth hood.
  const a=aperture(phi)+.047
  const th=mix(a,PI-.006,t)
  const w=Math.min(1,t*4),ease=w*w*(3-2*w)
  const r=sin(th),a0=r*cos(phi),b=r*sin(phi),c=cos(th)
  const pucker=.0015*(.77*sin(phi*17+th*8)+.67*sin(phi*27+th*3.35)+.34*cos(phi*51-14*th))*(1-t)*r
  const roll=.006*(1-ease)+bias+pucker
  return [a0*(.153+roll-.003*ease),
    .162+b*(.162+roll+ease*.020)+.011*ease,
    .021+c*(.175+roll+.005*ease)]
}
// The gold visor's sheet, in its own place over the opening.
const visorSheet=()=>arc(25,v=>arc(29,u=>{
  const a=2*u-1,b=2*v-1
  const x=a*sqrt(1-b*b/2),y=b*sqrt(1-a*a/2),phi=atan2(y,x)
  return lens(phi,hypot(x,y)*aperture(phi))
}))
/** The gold visor alone, for the helmet with its visor raised (src/world/visor.ts). */
export function goldVisor(d){d.sheet('visor',visorSheet(),.002)}
/** The clear protective visor, which stays down behind the gold one. */
export function clearVisor(d){
  d.sheet('helmetShell',visorSheet().map(row=>row.map(([x,y,z])=>[.975*x,.162+.975*(y-.162),.021+.975*(z-.021)])),.0012)
}
/** The same assembly with the gold visor out of its opening and room for the man's head. */
export function openHelmet(d){helmet(d,true)}
export function helmet(d,open=false){
  const arcAt=(fn,phi0=-PI,length=tau,n=72)=>arc(n,t=>fn(phi0+length*t))
  const band=(mat,w,a,b,distance=0)=>{
    for(const phi0 of [-PI,0])d.sheet(mat,arc(2,t=>arcAt(phi=>
      lens(phi,aperture(phi)+mix(a,b,t),distance),phi0,PI,36)),w)
  }
  // The protected bubble and black stiffener show at the perimeter.
  if(!open)d.ball('rubber',[0,.161,.018],[.144,.154,.161],32,20)
  // Open, the dark lining goes round behind the head and leaves the face clear.
  else for(const phi0 of [-PI,0])d.sheet('rubber',arc(9,t=>arcAt(phi=>
    lens(phi,mix(aperture(phi)+.02,PI-.01,t),-.007),phi0,PI,36)),.002)
  band('collar',.004,-.038,.113,-.002)
  band('glass',.002,.014,.082,.0002)
  if(!open)goldVisor(d)
  const trim=(mat,fn,w,n=36)=>{
    for(const phi0 of [-PI,0])d.tube(mat,arcAt(fn,phi0,PI,n),w,6)
  }
  trim('rubber',phi=>lens(phi,aperture(phi)-.002,.001),.0027)
  // Left and right halves of the tailored cover. Split them along a
  // meridian so a closed seam never duplicates a Sculta sheet vertex.
  for(const k of sides){
    const ph=u=>k*PI/2-PI/2+PI*u
    d.sheet('beta',arc(25,t=>arc(36,u=>cover(ph(u),t))),.004)
  }
  d.ball('beta',[0,.173,-.153],[.019,.018,.008],12,8)
  trim('betaTape',phi=>cover(phi,.026,.001),.0058)
  trim('stitch',phi=>cover(phi,.052,.002),.0019)
  // Formed hem next to each cheek, leather pull tabs and retracted
  // steel side shades. Exposed arc follows the end of the fixed hood.
  for(const k of sides){
    const cheek=a=>k===1?a:PI-a
    const rim=(a,w=0,off=0)=>lens(cheek(a),aperture(cheek(a))+w,off)
    d.sheet('betaTape',arc(3,t=>arc(23,u=>rim(-1.04+2.18*u,.026+t*.075,.004))),.003)
    for(const offset of [.033,.095])d.tube('stitch',arc(17,u=>rim(-1.035+2.17*u,offset,.006)),.0012,6)
    d.sheet('cream',arc(3,t=>arc(16,u=>rim(.31+.98*u,.019-t*(.017+.027*sin(PI*u)),.0023))),.002)
    const tab=rim(.31,.015,.005)
    d.box('cream',tab,[.012,.011,.022],.002,[0,k*55,-k*14])
    d.box('brass',[tab[0],tab[1]-.001,tab[2]+.004],[.006,.009,.02],.002,[0,k*55,-k*14])
    for(const u of [.19,.53]){
      const phi=cheek(-PI*.5+u)
      const p=lens(phi,aperture(phi),.0035)
      d.box('cream',p,[.027,.01,.018],.003,[0,k*u*38,k*u*48])
    }
    // Bias binding and radial gore joins. Frame stays inside the
    // thermal cover, with the retention strap sewn around the flared base.
    for(const phi of [.83,1.83,-.55]){
      const line=arc(23,t=>cover(cheek(phi+.24*sin(PI*t)),.06+t*.893,.001))
      d.tube('betaTape',line,.0028,6)
    }
    for(const f of [.317,.34]){
      const line=arc(32,t=>cover(cheek(-.52+t*2.09),f,.002))
      d.tube('betaTape',line,.0022,6)
    }
  }
  // Hinge reinforcement and skirt. The reinforcement follows the
  // back and sides. The low front edge remains clear of the lens.
  const cuff=(theta,t,offset=0)=>{
    const a=cos(theta),b=sin(theta),front=Math.max(a,0)
    const phase=.0023*(sin(9*theta+2*t)+.4*sin(18*theta-2.8*t))
    const y=-.010+t*(.157-.129*front**2.2)
    const lean=1-t
    const r=.141+phase+offset+.007*lean**3-.009*sin(PI*t)
    return [b*r,y,.011+a*(r-.019*t)]
  }
  for(const phi0 of [-PI,0])d.sheet('beta',arc(10,t=>arc(26,u=>cuff(phi0+u*PI,t))),.0055)
  for(const t of [.067,.15,.265])
    trim(t===.067?'betaTape':'stitch',a=>cuff(a,t,.003),t===.067?.0042:.0015,28)
  d.tube('rubber',arcAt(phi=>lens(phi,aperture(phi)+.016,.001),PI+.31,PI-.62,35),.0032,6)
  d.tube('cream',arcAt(phi=>lens(phi,aperture(phi)+.045,.0035),PI+.39,PI-.78,35),.0034,6)
  d.box('betaTape',[0,.012,.139],[.144,.023,.021],.009)
  d.box('cream',[0,.017,.149],[.067,.008,.016],.003)
  d.box('aluminium',[0,.014,.156],[.04,.009,.004],.001)
  for(const k of sides){
    d.box('betaTape',[k*.141,.066,.021],[.011,.078,.061],.004,[9,0,0])
    d.cyl('steel',[k*.147,.047,.042],.005,.003,12,[0,0,90])
    d.cyl('dark',[k*.149,.047,.042],.002,.002,8,[0,0,90])
    d.box('betaTape',[k*.143,.026,.013],[.015,.027,.062],.004)
    d.box('webbing',[k*.15,.023,.01],[.003,.008,.036],.001)
    d.cyl('titanium',[k*.151,.023,.027],.004,.003,12,[0,0,90])
  }
}
