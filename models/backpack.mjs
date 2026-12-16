// Crew chest frame. See docs/audit/suits.md for references and limits.
import {arc,sides} from './kit.mjs'
import {controller as c} from '../src/data/rcu.ts'
import {ports,suitHoses} from '../src/data/umbilicals.ts'
const front=[90,0,0],side=[0,0,90]
const sq=x=>x*x
const {sin,cos,PI}=Math

// A tailored cover lies in shallow folds on the plane of the backplate.
// Draw binding and the tape grid along the same surface as its cloth.
function rear(x,y,depth=0){
  const gathers=(Math.exp(-sq((y-.218)/.115))+.34)*
    (.003*sin(x*86+y*10)+.0015*sin(x*197-y*27)+.0012*sin(x*53+y*62))
  return [x,y,-.413+gathers+.0018*cos(y*82+x*17)-depth]
}
function cover(d){
  d.box('blanket',[0,.414,-.27],[.449,.608,.266],.049,undefined,4)
  d.sheet('beta',arc(32,v=>arc(34,u=>rear(.39*(u-.5),.132+v*.569))),.0028)
  for(const k of sides){
    d.tube('betaTape',arc(23,t=>rear(k*.193,.133+t*.567,.001)),.0065)
    d.tube('warmStitch',arc(22,t=>rear(k*(.182+.0019*sin(t*22)),.161+t*.521,.0026)),.00145,5)
    d.tube('stitch',arc(14,t=>rear(.38*(t-.5),.415+k*.281,.0016)),.0039)
    for(let i=0;i<6;i++){
      const y=.696-i*.070
      const line=u=>k*(.063+u*.101)
      d.sheet('insulationEdge',arc(2,v=>arc(10,u=>rear(line(u),y+.018*(v-.5),.0029))),.0014)
    }
    d.sheet('canvas',arc(19,v=>arc(3,u=>rear(k*(.131+.016*u),.336+v*.361,.0045))),.0013)
    // Lower recharge flap, pull tabs, snap and diagonal gusset.
    const edge=v=>k*(.081+.039*(1-v)**2)
    d.sheet('clothLight',arc(8,v=>arc(4,u=>rear(edge(v)*u,.138+.122*v,.004))),.002)
    d.tube('betaTape',arc(8,v=>rear(edge(v),.138+.122*v,.006)),.005)
    d.cyl('alloy',rear(.065*k,.252,.0085),.006,.004,12,front)
    d.cyl('iron',rear(.065*k,.252,.011),.0028,.002,10,front)
    d.tube('canvas',[rear(.08*k,.257,.006),rear(.095*k,.244,.013),rear(.1*k,.225,.009)],.004)
  }
  d.box('betaTape',[0,.647,-.419],[.101,.11,.009],.004)
  d.box('packBadge',[0,.652,-.424],[.092,.091,.003],.0012)
  d.box('betaTape',[0,.499,-.421],[.108,.058,.011],.005)
  d.ball('titanium',[0,.499,-.427],[.049,.018,.005],22,7)
  d.ball('darkMetal',[0,.500,-.429],[.043,.014,.004],22,7)
  d.tube('stitch',arc(13,t=>rear(.183*(t-.5),.273-.006*cos(2*PI*t),.004)),.003)
}
// Soft hose jackets. Each cross section is normal to the run and
// transported from the last one, including around the bends.
function sheath(d,{path,radius:r},steps=34,id='clothLight'){
  const frame=path.computeFrenetFrames(steps,false)
  const ring=(i,u)=>{
    const t=i/steps,a=2*PI*u
    const w=r*(1+.065*sin(t*63+1.4*cos(a*2+t*5))+.041*cos(a*3+t*91))
    return path.getPointAt(t).addScaledVector(frame.normals[i],w*cos(a))
      .addScaledVector(frame.binormals[i],w*sin(a)).toArray()
  }
  // Sheet is closed on itself at the seam. A piping bead protects
  // its edges, just as on the jacket.
  d.sheet(id,arc(steps,(_,i)=>arc(12,u=>ring(i,.982*u))),.0013)
  d.tube('stitch',arc(steps,(_,i)=>ring(i,.991)),.0021,5)
  for(const t of [.038,.957]){
    const offset=Math.min(.033,r*.487/path.getLength())
    d.rod('betaTape',path.getPointAt(t-offset).toArray(),path.getPointAt(t+offset).toArray(),r*1.14,13)
  }
}
export function lifeSupport(d){
  d.box('insulation',[0,.363,-.201],[.404,.548,.169],.031)
  cover(d)
  // Separate OPS cover and a real gap above the PLSS.
  d.box('titanium',[0,.719,-.262],[.413,.036,.239],.01)
  d.box('beta',[0,.822,-.273],[.453,.192,.265],.038,undefined,4)
  d.box('betaTape',[0,.821,-.403],[.344,.151,.017],.008)
  d.box('patch',[0,.822,-.415],[.168,.102,.009],.004)
  for(const k of sides){
    d.rod('warmStitch',[k*.087,.771,-.414],[k*.087,.873,-.414],.00135,6)
    d.rod('stitch',[-.084,.822+k*.053,-.414],[.084,.822+k*.053,-.414],.00145,6)
    d.tube('betaTape',[[k*.207,.732,-.354],[k*.211,.767,-.385],[k*.208,.856,-.393],
      [k*.202,.887,-.373],[k*.202,.907,-.339],[k*.201,.912,-.211],[k*.195,.88,-.179]],.008)
    // OPS handle fittings, restraint tape and tabs.
    d.box('alloy',[k*.156,.918,-.322],[.042,.011,.046],.004)
    d.rod('titanium',[k*.156,.915,-.322],[k*.137,.928,-.337],.008)
    d.box('betaTape',[k*.14,.912,-.247],[.038,.019,.18],.008)
    d.box('canvas',[k*.14,.879,-.398],[.034,.059,.015],.006)
    d.cyl('aluminium',[k*.14,.863,-.408],.006,.005,10,front)
    // Vertical binding, small battery / recharge access flaps and straps.
    d.box('clothLight',[k*.222,.47,-.243],[.024,.368,.131],.009)
    for(const y of [.346,.57]){
      d.box('canvas',[k*.234,y,-.245],[.008,.039,.133],.003)
      d.cyl('turnMetal',[k*.239,y,-.295],.007,.006,12,side)
      d.box('betaTape',[k*.233,y+.007,-.319],[.014,.051,.025],.005)
    }
    d.tube('stitch',arc(16,v=>[k*(.22+.004*sin(v*18)),.167+.476*v,-.352+.004*sin(12*v)]),.0046)
    d.box('betaTape',[k*.191,.232,-.156],[.06,.137,.042],.014)
    d.box('steel',[k*.208,.224,-.167],[.051,.07,.043],.013)
    // The two upper hooks on the RCU engage these shoulder straps.
    d.tube('canvas',[[k*.153,.578,-.173],[k*.172,.591,-.075],[k*.157,.59,.074],
      [k*.133,.548,.149],[k*.092,.502,.206],[k*.07,.481,.223]],.013)
    d.rod('betaTape',[k*.135,.55,.146],[k*.089,.498,.211],.017,8)
  }
  const lines=suitHoses()
  sheath(d,lines[4],40)
  sheath(d,lines[5],26)
  d.box('betaTape',[.017,.241,.255],[.029,.034,.027],.011)
  const sockets=[[.215,.269,-.211],[.215,.194,-.216],[.213,.342,-.218],[.219,.41,-.246],[-.217,.777,-.237]]
  for(const [x,y,z] of sockets){
    d.cyl('iron',[x,y,z],.033,.036,14,side)
    d.cyl('titanium',[x+.016*Math.sign(x),y,z],.027,.016,12,side)
  }
  // Flown oxygen and water runs, with a separate control harness.
  for(const [i,name] of ['emergency','electrical','inlet','return','','','water'].entries()){
    if(!name)continue
    const {radius:r,path}=lines[i],p=path.getPointAt(0)
    const [x,y,z]=ports[name]
    sheath(d,lines[i],i===1?10:i===0?48:34,i%2?'beta':'clothLight')
    d.cyl('chrome',[x,y,(z+.026+p.z)/2],r+.002,p.z-z-.023,16,front)
    d.cyl('titanium',[x,y,p.z],r+.003,.009,12,front)
    d.ring('alloy',[x,y,p.z-.005],r+.003,.0014,16,5,front)
  }
  // Front right valve cluster, reachable at the pilot's waist.
  d.box('insulation',[-.226,.194,-.27],[.03,.089,.104],.013)
  for(const [i,z] of [-.236,-.269,-.302].entries()){
    d.cyl('chrome',[-.244,.193,z],.013,.012,12,side)
    d.box(i===1?'red':'turnMetal',[-.251,.193,z],[.01,.033,.01],.003)
  }
  d.rod('steel',[.168,.892,-.278],[.209,1.296,-.334],.0045,8)
  d.rod('chalk',[.17,.895,-.28],[.185,1.04,-.30],.009,10)
  d.cyl('iron',[.171,.917,-.276],.016,.024,12)
  d.ball('alloy',[.209,1.295,-.334],[.006,.008,.006],8,5)
}

const top=c.y+c.height/2
const dialPoint=(a,r,y)=>[c.dial.x+r*cos(a),y,c.dial.z+r*sin(a)]
function dial(d){
  // Reading from the chest, the low end is closest to the wearer.
  // Keep the scale and needle within the curved cutout of the cover.
  const {r,start,end}=c.dial
  const band=(id,lo,hi,offset,pad)=>d.sheet(id,arc(22,t=>[lo,hi].map(radius=>
    dialPoint(start-pad+t*(end-start+2*pad),radius,top+offset))),.0007)
  band('warmStitch',r-.012,r+.012,.0007,.112)
  band('alloy',r-.010,r+.010,.0012,.087)
  band('slate',r-.0088,r+.008,.00165,.063)
  for(let i=0;i<=20;i++){
    const a=start+(end-start)*i/20
    const tick=t=>dialPoint(a,t,top+.00207)
    d.rod('chalk',tick(r-.0008),tick(r+(i%5===0?.006:.0022)),.00031,5)
    if(i%5===0){
      const corner=u=>dialPoint(a+u,r+.0063,top+.0021)
      d.tube('pearl',[corner(-.043),tick(r+.0024),corner(.043),corner(-.043)],.00036,5)
    }
  }
}

function topFace(d){
  d.box('rcuFace',[0,top-.0045,c.z],[c.width,.009,c.depth],.0044)
  dial(d)
  // O2 / PRESS / VENT over H2O and CO2. In normal service the
  // five shutters show their white sides. No warning is active.
  const {x,z}=c.switches
  for(const row of sides)for(const col of [-1,0,1]){
    if(row===-1&&col===0)continue
    const u=x+.0195*col,v=z+row*.0099
    d.box('turnMetal',[u,top+.0003,v],[.0146,.0024,.0125],.001)
    d.box('darkMetal',[u,top+.00135,v],[.0121,.0011,.0106],.00044)
    d.cyl('chalk',[u,top-.0021,v],.0053,.0099,10,side)
    d.box('pearl',[u,top+.0034,v],[.0098,.0013,.008],.00055)
  }
  d.pipe('steel',[x,top+.0018,z-.013],.0068,.0046,.0039,14)
  d.cyl('red',[x,top+.003,z-.013],.0046,.005,14)
  d.rod('alloy',[x,top+.004,z-.013],[x-.0044,top+.013,z-.013],.0017,10,.0025)
  d.tube('turnMetal',[[x-.011,top,z-.015],[x-.011,top+.008,z-.015],[x-.005,top+.009,z-.021],
    [x+.005,top+.009,z-.021],[x+.011,top+.008,z-.015],[x+.011,top,z-.015]],.0013)
  // Four-position communications mode selector with a glove-sized fin.
  const u=c.selector.x,v=c.selector.z
  d.cyl('iron',[u,top+.001,v],.021,.002,24)
  d.cyl('alloy',[u,top+.0033,v],.0199,.0036,24)
  d.cyl('rcuSelector',[u,top+.005,v],.0195,.0012,24)
  d.box('turnMetal',[u,top+.011,v],[.037,.012,.0062],.0016)
  d.box('alloy',[u,top+.017,v],[.034,.001,.0049],.00044)
  for(const k of sides){
    d.cyl('titanium',[u+.014*k,top+.006,v-.0085],.0027,.0009,10)
    d.box('darkMetal',[u+.014*k,top+.0066,v-.0085],[.004,.0005,.00067],0,[0,k*27,0])
  }
}
function mount(d){
  // Removable Hasselblad shoe keys into a tapered metal slide.
  d.box('warmStitch',[-.005,.439,.283],[.043,.099,.004],.0016)
  d.box('iron',[-.005,.439,.285],[.037,.097,.0025],.001)
  d.box('alloy',[-.005,.441,.286],[.035,.091,.003],.0009)
  d.box('steel',[-.005,.448,.288],[.010,.075,.002],.0007)
  d.panel('turnMetal',[[-.010,.414],[-.009,.486],[-.006,.493],[-.003,.493],[.000,.486],[.001,.414]],.291,.004)
  for(const k of sides){
    const x=-.005+.012*k
    d.box('alloy',[x,.443,.2895],[.010,.084,.004],.0014)
    for(const y of [.409,.441,.478]){
      d.cyl('titanium',[x,y,.292],.0019,.001,10,front)
      d.box('steel',[x,y,.2926],[.0023,.00054,.0004],0,[0,0,k*32])
    }
    d.cyl('darkMetal',[.0055*k,.467,.292],.004,.003,12,front)
    d.cyl('steel',[.0055*k,.467,.2935],.0025,.002,14,front)
  }
  d.box('turnMetal',[-.005,.405,.291],[.017,.009,.007],.001)
  d.box('alloy',[-.005,.397,.287],[.037,.006,.004],.001)
  // Locking bar and the lower hook on the pressure garment.
  d.rod('titanium',[-.084,.477,.221],[.084,.477,.221],.0035)
  for(const k of sides){
    d.cyl('alloy',[k*.066,.477,.221],.0084,.018,12,side)
    d.tube('steel',[[k*.062,.471,.224],[k*.062,.492,.214],[k*.062,.496,.206],
      [k*.075,.496,.206],[k*.075,.487,.219]],.0026)
  }
  d.rod('titanium',[0,.346,.224],[0,.324,.211],.0046)
  d.ring('steel',[0,.322,.213],.010,.0021,16,6,front)
  d.box('betaTape',[.058,.467,.286],[.047,.023,.007],.003,[0,0,-9])
  for(const k of sides)d.rod('warmStitch',[.039,.47+k*.008,.29],[.077,.464+k*.008,.29],.00086)
  d.box('canvas',[.084,.467,.257],[.009,.019,.059],.004)
}
function underside(d){
  const y=c.y-c.height/2
  d.box('rcuBottom',[0,y+.004,c.z],[c.width,.009,c.depth],.0043)
  // Coaxial, independently adjustable levels for the other suit
  // and LM receive paths. Flutes provide purchase through the glove.
  const x=-.015,z=.251
  d.cyl('darkMetal',[x,y-.002,z],.021,.004,24)
  d.cyl('alloy',[x,y-.007,z],.019,.009,24)
  d.cyl('steel',[x,y-.014,z],.014,.006,24)
  for(let i=0;i<14;i++){
    const a=i*PI/7
    d.cyl('aluminium',[x+.018*cos(a),y-.007,z+.018*sin(a)],.0015,.008,6)
  }
  d.box('turnMetal',[x,y-.019,z],[.026,.005,.006],.001,[0,13,0])
  // The fore and aft recesses protect the water pump and talk toggles.
  d.box('betaTape',[.054,y-.006,.251],[.051,.026,.059],.005)
  d.box('rcuTalk',[.054,.352,.283],[.043,.031,.003],.001)
  for(const k of sides){
    const u=.252+.015*k
    d.box('insulation',[.055,y-.019,u],[.031,.002,.011],.0009)
    d.cyl('titanium',[.054,y-.021,u],.004,.005,10)
    d.rod('alloy',[.054,y-.021,u],[k===1?.054:.059,y-.031,u],.0016,9,.0025)
    d.tube('alloy',[[.037,y-.018,u],[.037,y-.033,u],[.041,y-.035,u],
      [.069,y-.035,u],[.073,y-.033,u],[.073,y-.018,u]],.0013,7)
  }
  d.cyl('steel',[.018,y-.002,.243],.013,.014,12)
  d.cyl('chrome',[.018,y-.012,.243],.0135,.009,14)
}
function actuator(d){
  d.box('alloy',[-.084,.423,.251],[.006,.109,.039],.002)
  d.box('iron',[-.089,.425,.25],[.006,.056,.029],.002)
  d.cyl('turnMetal',[-.094,.43,.25],.015,.012,16,side)
  d.cyl('steel',[-.102,.43,.25],.007,.007,10,side)
  d.rod('chrome',[-.095,.471,.25],[-.095,.431,.25],.0048)
  d.cyl('alloy',[-.095,.474,.25],.009,.018,12)
  d.box('turnMetal',[-.096,.399,.25],[.007,.059,.008],.002)
  d.rod('titanium',[-.104,.368,.25],[-.086,.368,.25],.0056,8)
  d.ring('alloy',[-.096,.351,.25],.014,.0017,18,6,front)
  d.tube('blue',[[-.099,.425,.251],[-.109,.408,.245],[-.101,.395,.248],[-.093,.396,.245]],.0013)
}
export function rcu(d){
  // Thin exposed ledges at each end give the printed plates their own
  // faces. Coplanar surfaces can intermittently hide the smaller legends.
  d.box('beta',[0,c.y,c.z],[c.width,c.height-.0024,c.depth],.009,undefined,3)
  for(const k of sides){
    d.tube('stitch',[[k*.073,.49,.282],[k*.078,.477,.280],
      [k*.078,.358,.28],[k*.072,.35,.281],[k*.03,.349,.282]],.0018)
    d.rod('betaTape',[k*.075,.361,.28],[k*.02,.396,.282],.0027)
  }
  // Printed role labels occupy the name tape on the training suits.
  d.box('roleTape',[-.056,.414,.284],[.022,.063,.004],.0016)
  actuator(d)
  topFace(d)
  mount(d)
  underside(d)
}
export function rcuNeedle(d){
  // Pivot lives inside the case. Only the tip is visible in the dial.
  const r=c.dial.r
  d.rod('pearl',[r-.0083,0,0],[r+.00055,0,0],.00115,7,.00031)
}
