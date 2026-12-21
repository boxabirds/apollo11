// LM-5, landing plane Y=0. NASA TN D-6850 figs. 2-6 and C-1 to C-4.
// The two sides of the truss fold about a common X axis. Render transforms
// use these same rest points, including the 167.57-inch footpad radius.
import access from '../src/data/egress.json' with {type:'json'}
import g from '../src/data/spacecraft.json' with {type:'json'}
import {sides,arc} from './kit.mjs'
const [py,pz] = g.knee
const [hy,hz] = g.trussRoot
const [ty,tz] = g.trussJoint
const [cy,cz] = g.clevis
const [fy,fz] = g.socket
const at=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t)
function pin(d,p,r,w) {
  d.cyl('iron',p,r,w,12,[0,0,90])
  for(const k of sides)d.cyl('aluminium',[p[0]+k*w*.52,p[1],p[2]],r*.69,r*.52,6,[0,0,90])
}
export function supports(d){
  // The four main sockets also take the adapter tie-down loads.
  d.circle(4,i=>{
    const knee=[0,py,pz]
    // Black blanket round the outriggers, copper film round the braces
    // under them (AS11-40-5864, 5915, 5927).
    d.rod('darkMetal',[0,3.066,1.984],knee,.144,8)
    d.rod(i?'lmBlanket':'steel',[0,3.048,2.07],knee,.171,12,.116)
    d.box('steel',knee,[.427,.258,.229],.036)
    pin(d,knee,.087,.484)
    for(const k of sides){
      d.rod('lmBlanket',[k*.698,3.096,2.026],[k*.153,py,pz],.068,10)
      d.rod('copperFilm',[k*.719,hy,hz],[k*.131,py,pz],.062,14)
      d.box('iron',[k*.716,hy,hz],[.22,.21,.265],.036)
      d.box('aluminium',[k*.716,hy+.161,hz+.055],[.088,.281,.122],.018)
      pin(d,[k*.716,hy,hz],.073,.25)
      for(let n=0;n<3;n++)d.cyl('brass',[k*(.164-.016*n),py-.061,2.70],.019,.043,6,[90,0,0])
    }
  })
  // Apollo News Reference LV-12. The corrugated 32 × 45 inch platform
  // stays on the outrigger. Its inboard end sits below the pressure shell.
  const {porchY:y,porchZ:z,porchWidth:w,porchDepth:l}=access
  d.box('steel',[0,y-.105,z-l/2],[w,.133,l],.009)
  d.box('iron',[0,y-.033,z-l/2],[w,.03,l])
  for(let i=0;i<24;i++)d.box('aluminium',[0,y-.013,z-l*(i+.5)/24],[w-.013,.026,.016],.003)
  for(const k of sides){
    d.rod('gold',[k*.401,y-.111,z-.021],[k*.398,3.579,2.245],.024)
    const grips=access.handrail.map(([x,y,z])=>[k*x,y,z])
    d.tube('aluminium',[[k*.393,y-.087,z-.065],...grips.slice(1).reverse(),[k*.421,4.097,2.461]],.018,9)
    d.rod('steel',[k*.387,3.274,2.485],[k*.419,3.812,2.611],.014,8)
    for(const h of [3.131,3.215])d.cyl('iron',[k*.379,h,z],.016,.021,8,[90,0,0])
  }
}
// Primary strut. The outer cylinder is 0.17 m across against the 0.94 m
// footpad in AS11-40-5915, and the piston below it a little slimmer.
const outer=.08,inner=.066
function strut(d){
  const a=[0,cy,cz],b=[0,py,pz]
  // Silver film on the outer cylinder, gold below it (AS11-40-5915).
  d.rod('silverFoil',a,b,outer,18,outer+.006)
  // The inboard side is wrapped in smooth copper film (AS11-40-5902, 5927).
  const length=Math.hypot(py-cy,pz-cz),shift=.013
  const inboard=t=>at(a,b,t).map((v,i)=>v+shift*[0,pz-cz,cy-py][i]/length)
  d.rod('copperFilm',inboard(.02),inboard(.97),outer+.001,18)
  for(let j=0;j<8;j++){
    const t=(j+.32)/8
    d.rod('kapton',at(a,b,t),at(a,b,t+.018),outer+.008,16)
    d.rod('brightGold',at(a,b,t+.018),at(a,b,t+.026),outer+.012,16)
  }
  d.rod('iron',at(a,b,-.041),at(a,b,.054),outer+.016,14)
  d.rod('steel',at(a,b,.85),at(a,b,.914),outer+.015,14)
  pin(d,a,.07,.25)
  // Harness along one flank, clipped to the film, clear of the plaque.
  const len=Math.hypot(py-cy,pz-cz),out=[0,-(pz-cz)/len,(py-cy)/len]
  d.tube('dark',[.02,.25,.5,.75,.96].map(t=>at(a,b,t).map((v,i)=>i?v:v+outer+.02)),.012,6)
  d.box('chrome',at(a,b,(1.858-cy)/(py-cy)).map((v,i)=>v+out[i]*(outer+.022)),[.137,.105,.043],.009,[-30.98,0,0])
  for(const k of sides)d.box('titanium',[k*(outer+.012),2.803,2.662],[.05,.339,.15],.018,[-30.98,0,0])
}
function piston(d){
  const a=[0,fy,fz],b=[0,cy,cz]
  d.rod('chrome',a,at(a,b,1.45),inner,14)
  // Crinkled gold outboard and copper inboard (AS11-40-5902).
  d.rod('gold',at(a,b,.07),at(a,b,.96),inner+.014,16,inner+.016)
  d.rod('copperFilm',at(a,b,.09).map((v,i)=>i===2?v-.016:v),at(a,b,.94).map((v,i)=>i===2?v-.016:v),inner+.008,16)
  d.rod('aluminium',at(a,b,.08),at(a,b,.149),inner+.019,14)
  d.ball('darkMetal',a,[.092,.085,.092],16,8)
}
function shoe(d){
  const p=[0,0,fz]
  d.lathe('aluminium',[[.025,.002],[.289,.002],[.358,.027],[.413,.067],[.469,.137],[.475,.16],[.46,.165],[.388,.109],[.288,.091],[.096,.094],[.055,.131],[.025,.134]],36,p)
  // AS11-40-5918 and 5926. The flexible cover is gathered at the joint.
  // Gold wraps the outboard edge. The engine side leaves a silver crescent.
  d.pipe('padSilver',[0,.18,fz],.106,.076,.064,16)
  d.ring('aluminium',[0,.208,fz],.098,.008,24,5)
  function gather(a,r){
    const sweep=a+.083*Math.sin(2*a+r*6)+.03*Math.sin(5*a-r*14)
    return .52*Math.sin(11*sweep+13*r)+.31*Math.sin(17*a-30*r)+.21*Math.sin(27*a+23*r)
  }
  const panels=[[.093,.169],[.117,.17],[.15,.162],[.19,.165],[.237,.161],[.28,.163],
    [.323,.161],[.36,.166],[.4,.161],[.43,.17],[.457,.18],[.479,.166],
    [.482,.141],[.469,.115],[.455,.093],[.431,.073],[.415,.057]]
  const point=(r,y,j,a)=>{
    const back=Math.max(0,Math.min(1,(-Math.cos(a)-.39)*2.6))
    const edge=Math.max(0,Math.min(1,(r-.33)*7))
    const fold=gather(a,r+.5*(.16-y))
    const out=j<=10?r-.026*edge*back:r+.01*fold
    // The deck at the boarding stance is pulled flatter under the boots.
    const wrinkle=.014-.009*Math.exp(-(((r-.28)/.062)**2))
    return [out*Math.sin(a),y+wrinkle*fold*(j>10?.57:1)-.028*edge*back*Number(j<=10),fz+out*Math.cos(a)]
  }
  for(let q=-2;q<2;q++){
    d.sheet('padFilm',panels.slice(0,11).map(([r,y],j)=>arc(24,t=>point(r,y,j,(q+t)*Math.PI/2))),.0022)
  }
  const skirt=(id,start,steps)=>d.sheet(id,panels.slice(10).map(([r,y],j)=>
    arc(steps,t=>point(r,y,j+10,(start+t*steps)*Math.PI/48))),.0022)
  skirt('padFilm',-30,60)
  skirt('padSilver',30,36)
}
function truss(d){
  d.rod('gold',[-.594,ty,tz],[.594,ty,tz],.054,9)
  for(const k of sides){
    const a=[k*.716,hy,hz],b=[k*.566,ty,tz]
    d.rod('copperFilm',a,b,.073,14)
    d.rod('kapton',at(a,b,.12),at(a,b,.31),.081,10)
    d.rod('iron',at(a,b,.85),b,.078,10)
    d.rod('foil',a,[k*.088,ty,tz],.036,8)
    d.rod('aluminium',[k*.827,hy+.052,hz], [k*.672,ty,tz],.019,8)
    d.rod('darkMetal',[k*.813,hy+.161,hz+.015],[k*.694,ty+.191,tz-.171],.036,8)
    pin(d,b,.065,.189)
  }
}
function strutPair(d){
  for(const k of sides){
    const a=[k*.566,ty,tz],b=[k*.109,cy,cz]
    d.rod('chrome',a,b,.053,12)
    d.rod('darkMetal',a,at(a,b,.12),.067,9)
    // Dark sleeves between ends wrapped in silver film (AS11-40-5915, 5927).
    d.rod('silverFoil',at(a,b,.12),at(a,b,.35),.068,14)
    d.rod('lmBlanket',at(a,b,.33),at(a,b,.82),.079,14)
    d.rod('silverFoil',at(a,b,.82),at(a,b,.94),.074,14)
    d.rod('iron',at(a,b,.934),b,.072,8)
    d.tube('insulation',[at(a,b,.12),[k*.354,1.046,3.486],[k*.17,.966,3.784]],.012,5)
  }
}
function stair(d){
  // Apollo News Reference LV-12 and OCHMO-TB-022 p. 6. Model the
  // 9-inch pitch as vertical rise. Rails are 20 inches apart on centres,
  // with their tops about 18 inches below the forward end of the porch.
  const {railBase:y0,railBaseZ:z0,railHalfWidth:w,railSlope:slope}=access
  const upper=access.porchY-access.railEndGap
  for(const k of sides){
    d.rod('aluminium',[k*w,y0,z0],[k*w,upper,z0-(upper-y0)*slope],.022,12)
    d.rod('iron',[k*w,.842,4.02],[k*.07,.867,3.837],.024)
    d.rod('aluminium',[k*w,2.482,3.065],[k*.07,2.463,2.873],.025)
    d.ball('steel',[k*w,upper,z0-(upper-y0)*slope],[.022,.022,.022],9,5)
  }
  const rung=.017
  for(let j=0;j<access.treadCount;j++){
    const rise=j*access.rise,top=access.bottom+rise,y=top-.032,z=access.bottomZ-rise*slope
    // Plain round tubes (AS11-40-5899), with their tops where the boots stand.
    d.rod('aluminium',[-w,top-rung,z],[w,top-rung,z],rung,20)
    for(const k of sides)d.cyl('steel',[k*(w+.017),y,z],.012,.021,8,[0,0,90])
  }
  d.frame([0,1.56,3.5537],[-30.98,0,0],()=>{
    // The plaque, 9 by 7 5/8 inches, bent round the strut between two rungs
    // (AS11-40-5899). The shader engraves it: plaqueArc in surface.wgsl.
    const bend=.1016,half=.1143/bend,high=.1937
    d.sheet('plaque',arc(4,v=>arc(24,u=>{
      const a=half*(2*u-1)
      return [bend*Math.sin(a),high*(v-.5),bend*(Math.cos(a)-1)]
    })),.0016)
    for(const k of sides)for(const y of sides)d.cyl('steel',[k*.0905,y*.089,-.0535],.004,.005,8,[90,k*62,0])
  })
}
function feeler(d){
  const h=g.probeDrop
  d.rod('chrome',[0,0,0],[0,-.211,.054],.016,8)
  d.rod('aluminium',[0,-.211,.054],[0,-h+.1,.054],.014,8)
  d.rod('black',[0,-h+.1,.054],[0,-h,.054],.022,8)
  d.cyl('iron',[0,-.209,.054],.027,.059,8,[0,0,90])
  for(const y of [-.31,-.715,-1.136,-1.572])d.cyl('dark',[0,y,.054],.019,.053,8)
}
export const gear={strut,piston,shoe,truss,strutPair,stair,feeler}
