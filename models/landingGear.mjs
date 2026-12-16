// LM-5, landing plane Y=0. NASA TN D-6850 figs. 2-6 and C-1 to C-4.
// The two sides of the truss fold about a common X axis. Render transforms
// use these same rest points, including the 167.57-inch footpad radius.
import access from '../src/data/egress.json' with {type:'json'}
import g from '../src/data/spacecraft.json' with {type:'json'}
import {sides} from './kit.mjs'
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
    d.rod('darkMetal',[0,3.066,1.984],knee,.144,8)
    d.rod(i?'insulation':'steel',[0,3.048,2.07],knee,.171,8,.116)
    d.box('steel',knee,[.427,.258,.229],.036)
    pin(d,knee,.087,.484)
    for(const k of sides){
      d.rod('iron',[k*.698,3.096,2.026],[k*.153,py,pz],.068,8)
      d.rod('aluminium',[k*.719,hy,hz],[k*.511,2.99,2.225],.042,8)
      d.rod('darkMetal',[k*.719,hy,hz],[k*.131,py,pz],.051,8)
      d.rod('gold',[k*.718,hy+.08,hz+.033],[k*.393,2.271,2.386],.063,7)
      d.rod('foil',[k*.694,2.886,2.104],[k*.386,2.19,2.389],.049,7)
      d.box('iron',[k*.716,hy,hz],[.22,.21,.265],.036)
      d.box('aluminium',[k*.716,hy+.161,hz+.055],[.088,.281,.122],.018)
      pin(d,[k*.716,hy,hz],.073,.25)
      d.tube('insulation',[[k*.659,hy,hz+.068],[k*.669,1.645,2.33],[k*.415,2.27,2.39],[k*.187,2.743,2.54],[k*.187,py,pz]],.014,6)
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
  d.rod('kapton',at(a,b,.08),at(a,b,.21),outer+.01,18)
  for(let j=0;j<8;j++){
    const t=(j+.32)/8
    d.rod(j%3?'aluminium':'insulation',at(a,b,t),at(a,b,t+.018),outer+.013,16)
    d.rod('brightGold',at(a,b,t+.018),at(a,b,t+.026),outer+.012,16)
  }
  d.rod('iron',at(a,b,-.041),at(a,b,.054),outer+.016,14)
  d.rod('steel',at(a,b,.85),at(a,b,.914),outer+.015,14)
  pin(d,a,.07,.25)
  // Harness along the outboard side, clipped to the film.
  const len=Math.hypot(py-cy,pz-cz),out=[0,-(pz-cz)/len,(py-cy)/len]
  d.tube('dark',[.02,.25,.5,.75,.96].map(t=>at(a,b,t).map((v,i)=>v+(i?out[i]*(outer+.026):.03))),.012,6)
  d.box('chrome',at(a,b,(1.858-cy)/(py-cy)).map((v,i)=>v+out[i]*(outer+.022)),[.137,.105,.043],.009,[-30.98,0,0])
  for(const k of sides)d.box('titanium',[k*(outer+.012),2.803,2.662],[.05,.339,.15],.018,[-30.98,0,0])
}
function piston(d){
  const a=[0,fy,fz],b=[0,cy,cz]
  d.rod('chrome',a,at(a,b,1.45),inner,14)
  d.rod('kapton',at(a,b,.07),at(a,b,.62),inner+.012,16,inner+.014)
  d.rod('gold',at(a,b,.62),at(a,b,.73),inner+.02,14)
  d.rod('aluminium',at(a,b,.08),at(a,b,.149),inner+.019,14)
  d.ball('darkMetal',a,[.092,.085,.092],16,8)
}
function shoe(d){
  const p=[0,0,fz]
  d.lathe('gold',[[.025,.002],[.289,.002],[.358,.027],[.413,.067],[.469,.137],[.475,.16],[.46,.165],[.388,.109],[.288,.091],[.096,.094],[.055,.131],[.025,.134]],36,p)
  d.ring('kapton',[0,.165,fz],.465,.015,36,5)
  d.ring('brightGold',[0,.11,fz],.264,.013,32,5)
  d.cyl('foil',[0,.089,fz],.17,.095,16)
  d.frame(p,0,()=>d.circle(12,i=>{
    d.rod(i%2?'kapton':'brightGold',[0,.137,.124],[0,.102,.363],.009,5)
    d.cyl('iron',[0,.128,.158],.014,.03,6)
  }))
}
function truss(d){
  d.rod('gold',[-.594,ty,tz],[.594,ty,tz],.054,9)
  for(const k of sides){
    const a=[k*.716,hy,hz],b=[k*.566,ty,tz]
    d.rod('gold',a,b,.073,10)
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
    d.rod('foil',at(a,b,.12),at(a,b,.35),.068,11)
    d.rod('gold',at(a,b,.33),at(a,b,.94),.079,11)
    for(const t of [.339,.48,.76,.92])d.rod('kapton',at(a,b,t),at(a,b,t+.035),.086,10)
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
  for(let j=0;j<access.treadCount;j++){
    const rise=j*access.rise,y=access.bottom-.032+rise,z=access.bottomZ-rise*slope
    d.box('aluminium',[0,y,z],[2*w+.024,.054,.092],.011)
    for(let i=0;i<3;i++)d.box('iron',[0,y+.029,z+(i-1)*.023],[2*w-.047,.006,.009])
    for(const k of sides)d.cyl('steel',[k*(w+.017),y,z],.012,.021,8,[0,0,90])
  }
  d.frame([0,1.641,3.539],[-30.98,0,0],()=>{
    d.box('steel',[0,0,0],[.236,.19,.019],.009)
    for(let j=0;j<5;j++)d.box('iron',[0,.023-j*.018,.011],[j%2?.147:.18,.005,.004])
    for(const k of sides)d.cyl('iron',[k*.049,.061,.013],.024,.004,14,[90,0,0])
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
