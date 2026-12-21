// Apollo 11 lunar overshoe. Metres, +Z toward the toe. The ankle
// articulation, mirrored clasps and flexible tongue are in surface.wgsl.
// NASA NTRS 19870017974, fig 6 and ILC, Apollo Space Suit, p. 6.
// The profiles between the published sole dimensions are photo estimates.
import {sides,arc} from './kit.mjs'
const {sin,cos,PI,sqrt,abs}=Math
const soleRadius=.0762,half=.0889,offset=.05
const curve=(a,r,h)=>[r*sin(a),h,offset+half+r*cos(a)]

function rubber(d){
  // SD 69-419-4, table 3, medium 13 × 6 in. Keep the rib pitch, contact
  // width and rounded ends shared by the soil and tread contact models.
  const sole=r=>sides.flatMap(k=>arc(24,t=>{
    const a=(t-.5)*PI
    return [k*r*sin(a),offset+k*(half+r*cos(a))]
  }))
  d.loft('silicone',[[.009,sole(.0732)],[.012,sole(soleRadius)],[.026,sole(soleRadius)],
    [.029,sole(.0758)],[.035,sole(.0738)],[.044,sole(.072)]])
  for(let j=-5;j<=5;j++){
    const line=j*.0292
    const rib=e=>sides.flatMap(k=>arc(8,t=>{
      const z=line+(1-t*2)*k*(.0101-e)
      const x=sqrt((soleRadius-.0025-e)**2-Math.max(0,abs(z)-half)**2)
      return [k*x,z+offset]
    }))
    d.loft('silicone',[[0,rib(.0019)],[.002,rib(.0006)],[.009,rib(0)],[.011,rib(0)]])
  }
  // The ribs on the upturned toe are separate from the bars underfoot.
  // Each flute has a broad face and a narrow recessed channel.
  const edge=(a,t,gap=0)=>{
    const r=.0758-.006*t**3-.00185*gap*(.39+.61*sin(PI*t))
    const h=.024+(.065+.029*cos(a))*t
    const p=curve(a,r,h)
    p[2]-=.021*t**3
    return p
  }
  const count=19
  const rows=arc(10,v=>{
    const line=[]
    for(let i=0;i<count;i++)for(const x of [0,.13,.84])line.push(edge(PI*((i+x)/count-.5),v,Number(x===0)))
    line.push(edge(PI/2,v,1))
    return line
  })
  d.sheet('toeRubber',rows,.0026)
  d.tube('soleEdge',arc(40,t=>edge((t-.5)*PI,1)),.0026)
  for(const k of sides){
    const side=(t,h)=>[k*(.077-.001*t),.024+h*(.065-.056*t),.139-.177*t-.021*h**3*(1-t)]
    d.sheet('toeRubber',arc(8,u=>arc(10,v=>side(v,u))),.0025)
    d.tube('soleEdge',arc(12,u=>side(u,1)),.0021)
  }
  d.tube('soleEdge',arc(24,v=>curve((v-.5)*PI,.076,.025)),.0016)
  d.tube('soleEdge',arc(24,v=>[.0758*sin(PI*(v+.5)),.025,-.039+.0758*cos(PI*(v+.5))]),.0016)
  for(const k of sides)d.rod('soleEdge',[.0758*k,.025,-.039],[.0758*k,.025,.139],.0016)
}

// Height, half-width, back extent and toe extent of the flexible shell.
const sections=[
  [.031,.070,.104,.201],[.043,.073,.11,.207],[.054,.072,.112,.21],
  [.066,.072,.11,.207],[.077,.074,.109,.205],[.086,.076,.106,.202],
  [.097,.074,.106,.196],[.108,.072,.104,.185],[.116,.073,.101,.166],
  [.125,.072,.10,.144],[.135,.073,.099,.125],[.145,.075,.099,.106],
  [.153,.079,.097,.094],[.164,.079,.1,.089],[.177,.081,.097,.087],
  [.19,.083,.101,.086],[.20,.086,.101,.088],[.211,.087,.1,.09],
  [.223,.088,.103,.093],[.233,.089,.101,.091]
]
function panel(j,a,extra=0){
  const [y,w,heel,toe]=sections[j]
  const c=cos(a),s=sin(a)
  const square=.235*Math.min(1,Math.max(0,(.152-y)*14))
  const gather=.0019*sin(6*a+97*y+1.25*sin(3*a-22*y))+.0016*sin(12*a-47*y)+.0008*sin(19*a+89*y)
  const bulge=extra+gather*Math.min(1,(y-.031)*25)
  const x=s*(w*(1+square*c*c)+bulge)
  const z=(toe-heel)/2+c*((toe+heel)/2*(1+square*s*s)+bulge)
  return [x,y,z]
}
function shell(d){
  // Recess the footbed below the pressure suit, including the low
  // side of the hem when the upper flexes towards the toe.
  const rim=sections.length-1,bed=10
  d.loft('bootLining',sections.slice(0,bed+1).map(([y],j)=>[y,arc(48,t=>{
    const [x,,z]=panel(j,2*PI*t,-.006)
    return [x,z]
  }).slice(0,-1)]))
  // Open throat with bound edges, leaving room for the pressure suit.
  for(const k of sides){
    // Recess the lining and toe box under the moulded rubber flutes.
    const loop=(j,t,gap=0)=>panel(j,k*PI*t,gap-.0047*Math.min(1,Math.max(0,(10-j)/2)))
    d.sheet('chromel',arc(rim,(_,i)=>arc(24,t=>loop(i,t))),.004)
    d.sheet('bootLining',arc(rim-bed,(_,i)=>arc(24,t=>loop(i+bed,t,-.005))),.003)
    d.tube('bootBinding',arc(32,t=>loop(rim,t,-.002)),.0047)
    d.tube('bootThread',arc(32,t=>loop(rim-1,t,.002)),.0012)
    // Vertical panel joins and narrow welt above the sole.
    for(const a of [1.09,2.44]){
      const join=(offset,gap)=>arc(rim-3,(_,j)=>loop(j+3,(a+offset)/PI,gap-(a<2&&j<3?.003:0)))
      d.tube('bootBinding',join(0,.001),.0017)
      d.tube('bootThread',join(.039,.002),.00069,5)
    }
    d.tube('bootBinding',arc(26,t=>loop(3,.50+.50*t,.002)),.00165)
  }
  d.tube('bootBinding',arc(rim-2,(_,i)=>panel(i+2,PI,.001)),.0026)
}

function tongue(d){
  // The white tongue is Teflon-coated Beta cloth. The loose top edge,
  // folds and binding are separate from the darker woven metal shell.
  const flap=(i,u)=>{
    const a=.73*u*(i<9?1:1-.027*(i-9))
    if(i<=8){
      const v=(i-6)*.5
      const y=.089+.029*cos(a)
      // Tuck into the lip of the toe, then puff out over the instep.
      return [.0689*sin(a),y-.002+.012*v+.003*sin(PI*v)*cos(a*4),
        .116+.0689*cos(a)-.02*v+.002*sin(PI*v)*sin(a*7)]
    }
    const lift=(1-u*u)*(.0034+.0024*sin(i*1.418+u*4)+.0011*cos(i+7*u))
    const p=panel(i,a,.0043+lift)
    p[1]+=lift*(1-(i-6)/13)
    return p
  }
  const skin=arc(13,(_,j)=>arc(18,t=>flap(6+j,2*t-1)))
  d.sheet('beta',skin,.0026)
  for(const k of sides){
    d.tube('bootTape',arc(13,(_,j)=>flap(6+j,k)),.0021)
    d.tube('bootThread',arc(13,(_,j)=>flap(6+j,k*.9)),.00083,6)
  }
  d.tube('bootTape',skin.at(-1),.0025)
}

// Wrap the bands along the actual profiles so their rear ends stay
// against the heel when the front of the overshoe compresses.
function surface(y,a,stand){
  const j=sections.findIndex(([h])=>h>=y)
  const f=(y-sections[j-1][0])/(sections[j][0]-sections[j-1][0])
  const p=panel(j-1,a,stand),q=panel(j,a,stand)
  return p.map((x,i)=>x+f*(q[i]-x))
}
function straps(d){
  const point=(a,t,extra=0)=>{
    const y=.116+.049*cos(a)+.0125*t
    const gap=.0045+.008*Math.max(0,Math.min(1,(.985-abs(a))/.466))
    return surface(y,a,gap+extra)
  }
  // Heel sling, retaining strap, folded free end and its stitched edges.
  for(const k of sides){
    const path=(u,t,extra)=>point(k*u*PI,t,extra)
    d.sheet('bootWeb',arc(3,t=>arc(32,u=>path(u,2*t-1))),.003)
    for(const v of [-.82,.82])d.tube('bootThread',arc(32,u=>path(u,v,.0016)),.00076,5)
  }
  // The outer layer threads between the rails and over the centre bar.
  const buckle=[[.56,.0027],[.606,.0027],[.638,.0104],[.68,.0126],[.722,.0104],[.754,.0027],[.8,.0027]]
  const strap=[...arc(17,u=>[-.93+1.4*u,.0027]),...buckle,[.87,.0027],[.939,.0027],[1,.0027]]
  const web=t=>strap.map(([a,h])=>point(a,t,h))
  d.sheet('bootTape',arc(4,t=>web(2*t-1)),.0022)
  for(const v of [-.82,.82])d.tube('bootThread',web(v).map(([x,y,z])=>[x+.0005,y,z+.0012]),.00078,5)
  const fastening=(a,offset=.008)=>{
    const corners=[[-.11,-1.39],[.11,-1.39],[.11,1.39],[-.11,1.39]]
    const q=corners.map(([u,v])=>point(a+u,v,offset))
    for(let i=0;i<4;i++)d.rod('steel',q[i],q[(i+1)%4],.00245,10)
    d.rod('chrome',point(a,-1.39,offset),point(a,1.39,offset),.0028,10)
  }
  fastening(.68)
  fastening(1.77,.006)
  // The release latch and pull tab sit on the outer face of each boot.
  const latch=(u,v)=>surface(.113-u*.054,1.665+u*.38+v*.11,.011+.006*sin(u*PI))
  d.sheet('bootTape',arc(6,u=>arc(3,t=>latch(u,2*t-1))),.0036)
  d.tube('bootThread',arc(6,u=>latch(u,.77)),.0008)
  d.tube('bootThread',arc(6,u=>latch(u,-.77)),.0008)
  d.box('turnMetal',latch(.963,0),[.007,.01,.024],.002,[28,0,0])
  // Upper closure, snap caps, and the donning loop at the back.
  const band=(a,t,e=0)=>surface(.211+.013*t,a,.002+e+.011*Math.min(1,Math.max(0,(.83-abs(a))/.35)))
  d.sheet('bootTape',arc(4,t=>arc(22,u=>band(-.742+1.57*u,2*t-1))),.0024)
  for(const v of [-.81,.81])d.tube('stitch',arc(22,u=>band(-.74+1.56*u,v,.0012)),.00071,5)
  for(const a of [.57,-.53]){
    const p=band(a,0,.0025)
    d.cyl('turnMetal',p,.0075,.0042,20,[90,a*180/PI,0])
    d.cyl('chrome',band(a,0,.0051),.0046,.0021,18,[90,a*180/PI,0])
  }
  const handle=(u,v)=>[.011*v,.194+.029*u+.041*sin(PI*u),-.099-.016*sin(2*PI*u)]
  d.sheet('bootWeb',arc(14,u=>arc(3,v=>handle(u,2*v-1))),.0038)
  for(const k of sides)d.tube('bootThread',arc(14,u=>handle(u,k*.77)),.00086)
}
export function boot(d){
  rubber(d)
  shell(d)
  tongue(d)
  straps(d)
}
