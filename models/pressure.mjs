import {sides,arc} from './kit.mjs'

// Intra-vehicular pressure helmet and communications carrier. The shell
// remains registered to the neck ring as the head turns inside it.
function bubble(d){
  d.ball('helmetShell',[0,.149,.019],[.186,.199,.211],48,32)
}
function pressureHelmet(d){
  d.ring('steel',[0,.004,0],.158,.014,38,10)
  d.ring('chrome',[0,.018,0],.154,.008,42,8)
  d.cyl('black',[0,.011,0],.151,.021,36)
  d.cyl('rubber',[0,.041,-.011],.101,.066,32)
  // Feed port, vent strip, latch and locking tabs.
  d.ball('chalk',[0,.087,-.151],[.089,.062,.035],24,12)
  d.cyl('iron',[0,.083,-.182],.028,.017,22,[90,0,0])
  for(const k of sides) {
    d.box('aluminium',[k*.167,.009,.017],[.055,.042,.044],.01)
    d.cyl('blue',[k*.194,.012,.018],.014,.007,12,[0,0,90])
    d.box('iron',[k*.151,.019,.064],[.043,.027,.043],.006,[0,k*65,0])
  }
  d.box('red',[0,.02,.159],[.072,.022,.018],.006)
}
function carrier(d) {
  // Dimensions local to the base of the neck. Individual features are
  // procedural and generic. No historical person's likeness is used.
  d.cyl('collar',[0,.074,-.012],.059,.103,26)
  d.ball('black',[0,.163,-.021],[.096,.128,.106],34,22)
  // Keep the back at −133 mm and draw the lower shell behind the
  // recessed sockets. The upper shell still meets the forehead band.
  d.ball('cap',[0,.205,-.022],[.098,.096,.111],36,23)
  d.ball('cap',[0,.234,-.008],[.087,.067,.124],34,20)
  d.tube('black',arc(24,t=>[.091*Math.sin((t-.5)*3.08),.239-.055*Math.sin((t-.5)*3.08)**2,.113*Math.cos((t-.5)*3.08)+.004]),.005)
  for(const k of sides) {
    d.ball('mic',[.075*k,.171,-.004],[.038,.096,.074],22,18)
    d.cyl('rubber',[k*.101,.174,0],.047,.035,22,[0,0,90])
    d.cyl('mic',[k*.12,.174,0],.039,.011,20,[0,0,90])
    d.cyl('black',[k*.126,.174,0],.022,.007,18,[0,0,90])
    d.cyl('chrome',[k*.13,.174,0],.01,.004,12,[0,0,90])
    d.tube('black',[[k*.084,.126,-.044],[k*.085,.101,-.062],[k*.083,.052,-.08],[k*.075,.017,-.082]],.005)
    d.tube('mic',[[k*.119,.168,.026],[k*.113,.147,.049],[k*.095,.133,.087],[k*.075,.121,.118],[k*.041,.12,.144],[k*.027,.12,.145]],.0035,8)
    d.ball('rubber',[k*.03,.12,.144],[.016,.012,.009],14,9)
    for(let j=0;j<4;j++)d.box('black',[k*.03+(j-1.5)*.005,.12,.1527],[.002,.013,.002])
  }
  face(d)
}
// Continuously loft the skull and neckline. Sections give height,
// half breadth, facial and occipital depths and station of max breadth
// in millimetres, interpolated with a non-uniform cubic Hermite spline.
const sections=[
  [-83,56,55,-56,1],[-44,55,54,-55,0],[-23,56,51,-57,-3],[7,54,46,-62,-6],[39,51,43,-66,-9],
  [52,50,48,-64,-10],[58,49,61,-63,-8],[63,49,84,-61,-6],[66,49,94,-60,-4],
  [71,50,101,-58,-3],[78,53,103,-59,0],[89,57,101,-64,1],[97,60,101,-72,1],
  [104,62,104,-78,0],[118,65,106,-89,-2],[133,68,105,-101,-4],[148,71,104,-108,-6],
  [164,74,105,-111,-6],[178,74,104,-113,-6],[191,75,109,-112,-6],
  [201,74,110,-110,-6],[218,74,107,-106,-6],[233,71,101,-99,-5],
  [249,65,92,-90,-4],[263,56,78,-75,-4],[275,42,56,-55,-3],
  [283,25,32,-32,-2],[287,9,11,-13,-1],[287.5,2,3,-4,-1]
]
function section(y){
  let i=0
  while(i<sections.length-2&&sections[i+1][0]<y)i++
  const l=sections[Math.max(0,i-1)],a=sections[i],b=sections[i+1],r=sections[Math.min(sections.length-1,i+2)]
  const d=b[0]-a[0],t=(y-a[0])/d
  const field=j=>a[j]+(b[j]-a[j])*t*t*(3-2*t)+
    d*t*(1-t)*((b[j]-l[j])*(1-t)/(b[0]-l[0])-(r[j]-a[j])*t/(r[0]-a[0]))
  const w=field(1),front=field(2),back=field(3),mid=field(4)
  const cheek=Math.exp(-(((y-149)/68)**4))
  const chin=Math.exp(-(((y-67)/14)**2))
  return theta=>{
    const c=Math.cos(theta),x=w*Math.sin(theta),ax=Math.abs(x)
    const g=(h,v,hw,hv)=>Math.exp(-(((ax-h)/hw)**2+((y-v)/hv)**2))
    if(c<0)return [x*.001,(mid+(mid-back)*c)*.001]
    let z=mid+(front-mid)*Math.pow(c,1-.22*cheek+chin*.62)
    z+=11.4*g(0,163,11,32)+21.4*g(0,141,11.1,12)+6.8*g(11,137,7,7)
      -4.7*g(30,178,18,10)+3*g(29,194,24,8)+4*g(44,154,20,20)
      +2.3*g(3,120,2.8,6)-1.1*g(0,119,1.9,6)
      +3.1*g(6,115.1,15,3.1)+3.7*g(0,108.4,16,3.5)
      -1.6*g(24,111,4,6)+2*g(0,81,17,9)
    return [x*.001,z*.001]
  }
}
function front(zx,y){
  const x=zx*.001,f=section(y)
  let a=0,b=1.57
  for(let k=0;k<14;k++){
    const t=(a+b)*.5
    if(f(t)[0]>Math.abs(x))b=t;else a=t
  }
  return [x,y*.001,f((a+b)*.5)[1]]
}
export function face(d,alt=false){
  const rows=[]
  // Finer spacing around the mouth and orbits.
  for(let i=1;i<sections.length;i++){
    const a=sections[i-1][0],b=sections[i][0]
    const n=Math.max(1,Math.ceil((b-a)/(a<50?9:a<210?2.35:4)))
    for(let j=0;j<n;j++){
      const y=a+(b-a)*j/n,f=section(y)
      rows.push([y*.001,Array.from({length:108},(_,k)=>{
        const [x,z]=f(k*Math.PI/54)
        return alt?[x*(1+.068*Math.exp(-(((y-99)/38)**2))),z]:[x,z]
      })])
    }
  }
  d.loft('complexion',rows)
  for(const k of sides){
    d.tube('brow',arc(14,t=>front(k*(13+39*t),194+3.6*Math.sin(t*4.12))),.00217,8)
    d.tube('brow',arc(10,t=>front(k*(13+29*t),195.6+3.14*Math.sin(t*3.94))),.00186,8)
    d.ball('nostril',front(8.8*k,134.6),[.0038,.0017,.0019],14,8,[0,12*k,0])
  }
  d.tube('lip',arc(16,t=>front(42*(t-.5),110.6+.67*Math.sin(3.14*t))),.00248,9)
  d.tube('nostril',arc(20,t=>{
    const p=front(46*(t-.5),111.4+.51*Math.cos(6.28*t))
    p[2]+=.0028*Math.sin(3.14*t)
    return p
  }),.00069,7)
}
export function hair(d,alt=false){
  const scalp=(u,v,lift=0)=>{
    const a=(u-.5)*2*Math.PI,c=Math.cos(a)
    const brow=175+59*c+5.8*Math.cos(a*2)-3.3*Math.cos(4*a)+3.1*Math.sin(a*3)
    const alpha=Math.max(0,Math.min(1,(c-.263)/.14))
    const start=brow-23*(1-alpha)*Math.exp(-(((c-.217)/.19)**2)) + (alt?8+11*c-5*Math.sin(6*a):4*c*Math.cos(a*5))+2.2*Math.sin(24*a)+.41*Math.sin(91*a)
    const y=287.15-(287.15-start)*v*v
    const [x,z]=section(y)(a)
    const loft=.0023+(alt?.008:.0041)+(.012+.003*Math.cos(a*19))*Math.max(0,c)*Math.sin(Math.PI*v)**2-.004*v**3+.00091*v*Math.cos(17*a-4*v)+lift
    return [x+Math.sin(a)*loft*v,.001*y+loft*(1-v*v),z+c*loft*v]
  }
  d.sheet('hair',arc(30,t=>arc(74,u=>scalp(.002+.996*u,.087+.913*t))),.00118)
  d.ball('hair',[0,.286,0],[.027,.008,.033],26,15)
  for(let j=0;j<64;j++){
    d.tube('strand',arc(15,v=>scalp((j+.55+.416*Math.cos(j*17))/64+.061*(1-v),v*(.766+.05*Math.sin(j*11))+.172,.000553)),.000475,6)
  }
}
export const pressure={pressureHelmet,bubble,carrier}
