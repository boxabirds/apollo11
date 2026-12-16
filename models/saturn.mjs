import settling from '../src/data/settling.json' with {type:'json'}
import dimensions from '../src/data/spacecraft.json' with {type:'json'}
// Saturn V AS-506. Stations are measured from the F-1 exit plane. The
// interstages and spacecraft adapter petals are separate solids so their
// releases can occur independently. See NASA TM X-62812 figs 8, 22, 30, 39, 47.
import {arc,polar,sides} from './kit.mjs'

function corrugate(d,r,lo,hi,count=120,color='chalk',w=.035) {
  d.circle(count,()=>d.box(color,[0,(lo+hi)/2,r],[w,hi-lo,w*.84]))
  for(const y of [lo,hi])d.band('steel',y,.045,r+.025,96)
}
function conduit(d,y0,y1,r,depth,width,m='chalk') {
  d.box(m,[0,(y0+y1)/2,r+depth*.38],[width,y1-y0,depth],depth*.15)
  for(let y=y0+.5;y<y1;y+=2.45)d.box('aluminium',[0,y,r+depth*.41],[width+.02,.078,depth+.016])
}
function first(d){
  // The five F-1 bells and feed hardware are instanced by the stage assembly.
  d.cyl('stage1',[0,22.65,0],5.03,38.82,128)
  d.cyl('dark',[0,3.20,0],5,.24,96)
  d.band('iron',3.26,.32,5.09)
  d.band('rubber',3.57,.14,5.048)
  for(const [y,h] of [[4.3,.09],[10.04,.12],[15.92,.09],[16.4,.04],[22.54,.18],[22.8,.08],[37.84,.13],[39.04,.08],[41.88,.21]])
    d.band('stage1',y,h,5.064)
  corrugate(d,5.035,3.76,9.85,144,'stage1',.055)
  corrugate(d,5.035,16.35,22.45,160,'chalk',.064)
  corrugate(d,5.035,39.13,41.78,144,'stage1',.05)
  d.circle(4,()=>{
    // Aerodynamic tail fairings tapered to the tank wall.
    const cross=(cx,w,f,b)=>[[-w,b],[-w,cx],[-.8*w,cx+(f-cx)*.54],[-.45*w,cx+(f-cx)*.88],[0,f],[.45*w,cx+(f-cx)*.88],[.8*w,cx+(f-cx)*.54],[w,cx],[w,b]]
    d.loft('fin',[[2.2,cross(4.97,1.94,6.85,4.1)],[4.1,cross(4.97,1.75,6.55,4.16)],[10.65,cross(4.97,.53,5.12,4.74)]])
    d.panel('aluminium',[[5.65,2.23],[9.01,2.23],[9.01,3.1],[6.32,5.85]],0,.168,[0,0,0],[0,-90,0])
    d.panel('chalk',[[6.18,2.39],[8.89,2.39],[8.89,3.1],[6.46,5.49]],0,.175,undefined,[0,-90,0])
    for(const sign of sides){
      d.rod('iron',[1.55*sign,3.94,5.57],[.46*sign,9.76,5.15],.05)
      d.box('black',[sign*1.38,4.7,5.63],[.28,1.10,.15],.045,[5,sign*46,0])
      d.box('pearl',[sign*1.38,4.71,5.7],[.19,.56,.11],.025,[5,sign*46,0])
      d.box('iron',[sign*.48,40.36,5.053],[.28,.68,.068])
      d.box('chalk',[sign*.48,40.56,5.095],[.18,.16,.024])
    }
    d.box('steel',[0,3.7,6.58],[.44,.34,.22],.04)
    d.frame([0,0,0],23,()=>{
      conduit(d,3.3,39,5.05,.18,.36)
      d.box('aluminium',[0,40.67,5.13],[.51,1.96,.29],.09)
    })
    d.frame([0,0,0],-24,()=>conduit(d,3.3,22.67,5.05,.16,.23))
    d.frame([0,0,0],45,()=>{
      d.box('dark',[0,3.53,5.12],[.8,.56,.22],.07)
      d.cyl('steel',[0,22.12,5.09],.19,.17,16,[90,0,0])
    })
  },45)
  d.ball('aluminium',[0,41.68,0],[4.8,1.87,4.8],48,14)
  d.ring('steel',[0,42.08,0],4.9,.12,64)
  d.circle(12,()=>d.box('aluminium',[0,42.03,4.77],[.4,.25,.25]))
}

function f1(d){
  // F-1 contour, exit diameter 3.7 m. This is the outer visual envelope only.
  const bell=[[1.835,0],[1.83,.12],[1.77,.47],[1.65,.96],[1.49,1.39],[1.29,1.75],[1.04,2.06],[.8,2.32],[.6,2.55],[.55,2.81],[.56,3.19]]
  const inner=bell.slice().reverse().map(([r,y])=>[r-.067,y])
  d.lathe('iron',[...bell,...inner,bell[0]],64)
  d.cyl('gap',[0,2.77,0],.49,.13)
  d.ring('aluminium',[0,.04,0],1.82,.049,64,6)
  for(let i=1;i<bell.length;i++){
    const [r,y]=bell[i]
    d.ring(i<4?'steel':'titanium',[0,y,0],r,.041,48,5)
  }
  d.ring('iron',[0,1.27,0],1.63,.168,48,10)
  d.ring('aluminium',[0,1.32,0],1.73,.049,48,6)
  d.circle(24,()=>{
    d.rod('aluminium',[0,.06,1.85],[0,1.22,1.575],.014,5)
    d.rod('steel',[0,1.45,1.53],[0,2.41,.8],.027,6)
    d.box('iron',[0,1.29,1.79],[.11,.23,.086])
  })
  d.circle(4,()=>{
    d.rod('steel',[0,1.55,1.41],[0,3.41,1.32],.134,12)
    d.rod('aluminium',[0,2.81,1.33],[0,3.46,1.31],.18,12)
    d.tube('titanium',[[.04,1.54,1.39],[.26,2.11,1.39],[.53,2.34,1.07],[.53,2.84,.8],[.41,3.6,.8]],.089)
    d.box('iron',[0,2.58,1.15],[.57,.64,.62],.08)
    d.ring('brass',[0,2.87,1.27],.195,.04,16,6)
  })
}
// The same two engine-exit frames are used to draw the plume axes.
// SA-507 §§5–6 fixes the count, spacing and 10° S-II nozzle cant.
// Dimensions, clocking and the S-IVB cant approximate the illustrations.
function settlingExit(d,s){
  const r=s.radius
  d.frame([0,s.exitY,s.exitR],[-s.cant,0,0],()=>{
    d.lathe('steel',[[r,0],[r+.014,0],[.57*r,2*r],[.49*r,2*r],[r,0]],24)
    d.ring('titanium',[0,.006,0],r+.006,.009,24,6)
    d.cyl('gap',[0,1.5*r,0],.648*r,.008,24)
    d.cyl('darkMetal',[0,2.07*r,0],.697*r,.41*r,24)
  })
}
function ullageCase(d){
  // Two individual shells on opposite sides, clear of the permanent APS pods.
  const s=settling.skirt
  d.box('iron',[0,73.19,3.325],[.447,1.412,.09],.029)
  d.box('aluminium',[0,73.197,3.429],[.401,1.278,.252],.086)
  d.box('chalk',[0,73.125,3.477],[.373,1.17,.238],.093)
  d.box('chalk',[0,73.745,3.411],[.359,.379,.187],.056,[-21,0,0])
  for(const y of [72.762,73.51]){
    d.box('steel',[0,y,3.453],[.416,.044,.292],.017)
    for(const side of sides)d.cyl('darkMetal',[.169*side,y,3.601],.014,.008,8,[90,0,0])
  }
  settlingExit(d,s)
}
function interstage(d){
  d.pipe('stage1',[0,44.81,0],5.035,4.93,5.5,112)
  corrugate(d,5.04,42.24,47.43,144,'stage1',.057)
  d.band('black',42.13,.085,5.09)
  const s=settling.interstage
  d.circle(s.count,()=>{
    d.box('iron',[0,44.929,5.093],[.58,4.572,.2],.055)
    d.box('chalk',[0,44.97,5.21],[.49,4.38,.24],.11)
    for(const y of [43.064,46.72])d.box('steel',[0,y,5.206],[.511,.053,.255],.018)
    settlingExit(d,s)
  },s.clock)
}
function second(d){
  d.cyl('stage2',[0,57.20,0],5.03,19.28,128)
  d.cyl('iron',[0,47.59,0],4.96,.29,96)
  d.band('black',47.71,.18,5.08)
  corrugate(d,5.04,47.94,49.2,144,'stage2')
  corrugate(d,5.04,65.23,66.78,144,'chalk')
  for(const y of [49.48,51.9,55.35,59.08,62.63,65.04])
    d.band('chalk',y,.045,5.053)
  d.circle(4,()=>{
    d.rod('chalk',[0,49.82,5.23],[0,63.7,5.23],.196,16)
    d.tube('chalk',[[0,49.88,5.23],[0,49.43,5.2],[0,49.19,5.09],[0,48.98,4.83]],.195,14)
    d.tube('chalk',[[0,63.6,5.23],[0,64,5.2],[0,64.24,4.84]],.195,14)
    for(let i=0;i<8;i++)d.cyl('aluminium',[0,50+i*1.84,5.23],.212,.079,16)
    d.box('steel',[0,65.61,5.11],[.38,.69,.22],.05)
    d.frame([0,0,0],24,()=>conduit(d,47.65,66.82,5.046,.105,.25))
    d.box('aluminium',[0,47.64,4.49],[.87,.52,.95],.09)
  })
  d.ball('aluminium',[0,66.1,0],[4.89,2.73,4.89],48,12)
  d.ring('dark',[0,66.82,0],4.94,.12,64,6)
  // S-II/S-IVB frustum with a hollow core for the next J-2.
  d.lathe('stage2',[[5.03,66.83],[3.31,72.26],[3.245,72.26],[4.94,66.83],[5.03,66.83]],112)
  d.circle(112,()=>d.rod('stage2',[0,66.87,5.037],[0,72.21,3.347],.031,5))
  d.band('black',72.23,.08,3.4)
  d.circle(4,()=>{
    d.box('dark',[0,68.44,4.61],[.6,.83,.16],.04,[-17.6,0,0])
    d.cyl('aluminium',[0,68.37,4.77],.14,.36,12,[-17.6,0,0])
  },-22.5)
}
function j2(d){
  const outer=[[1.02,0],[1.017,.1],[.976,.45],[.854,.91],[.669,1.38],[.402,1.92],[.31,2.23],[.32,2.56]]
  d.lathe('iron',[...outer,...outer.slice().reverse().map(([r,y])=>[r-.038,y]),outer[0]],48)
  d.cyl('gap',[0,2.09,0],.358,.16)
  outer.forEach(([r,y])=>d.ring('steel',[0,y+.026,0],r,.035,40,5))
  d.cyl('aluminium',[0,2.94,0],.59,1.07)
  d.circle(6,()=>{
    d.tube('aluminium',[[0,.41,.99],[0,1.01,.932],[0,1.88,.612],[0,2.1,.61],[0,2.7,.65],[0,3.3,.62]],.064)
    d.box('darkMetal',[0,2.58,.68],[.37,.39,.46],.065)
    d.rod('steel',[0,1.79,.53],[0,3.36,1.11],.079)
  })
  d.ring('titanium',[0,1.48,0],.708,.093,40)
}
function third(d){
  // Hollow skirts, equipment rack and upper dome. The tapered aft
  // adapter stays on the IU. Stations 3223, 3259, 3341 and 3593 in.
  const {adapterHinge:h,adapterRadius:r}=dimensions
  d.pipe('stage3',[0,78.463,0],3.302,3.234,12.41,112)
  d.cyl('iron',[0,78.148,0],3.238,8.411,80)
  d.band('black',72.38,.12,3.32)
  corrugate(d,3.307,72.55,74.06,104)
  corrugate(d,3.307,82.10,84.63,104,'stage3')
  for(const y of [75.4,78.11,80.67,82])d.band('chalk',y,.07,3.326)
  // The J-2 thrust structure tapers from the aft skirt to the gimbal.
  d.lathe('steel',[[3.232,73.881],[3.113,73.79],[1.901,72.941],[1.253,72.494],[.978,72.313],[.936,72.343],[.936,74.02],[3.226,74.02],[3.232,73.881]],64)
  d.cyl('darkMetal',[0,72.367,0],1.037,.204,40)
  for(const [y,radius] of [[72.28,3.25],[72.43,3.234],[73.19,3.21],[72.616,1.545],[73.01,2.087],[72.303,1.027]])d.ring('iron',[0,y,0],radius,.052,56,5)
  d.circle(36,j=>{
    d.rod(j%3?'aluminium':'steel',[0,72.288,1.092],[0,73.797,3.184],.043,6)
    d.box('steel',[0,72.898,3.205],[.047,1.221,.085])
    if(j%3===0){
      d.rod('iron',[0,73.553,2.937],[0,72.331,3.164],.068,7)
      d.box('darkMetal',[0,72.495,3.184],[.283,.331,.181],.028)
      d.cyl('aluminium',[0,72.272,3.149],.062,.224,8)
    }
  },7)
  d.circle(4,j=>{
    const color=j%2?'titanium':'iron'
    d.tube(color,[[.32,73.57,2.84],[.2,73.338,2.841],[.08,73.054,2.57],[0,72.668,2.151],[0,72.384,1.542],[.14,72.096,1.143],[.22,71.912,.61]],.124,10)
    d.rod('aluminium',[0,72.171,1.227],[0,72.356,1.569],.171,10)
    d.box('insulation',[.29,72.749,2.336],[.47,.396,.387],.058,[-29,0,0])
    for(const k of sides)d.tube('copper',[[k*.104,72.061,1.047],[k*.271,72.101,1.306],[k*.317,72.457,1.805],[k*.321,72.66,2.29]],.024,6)
  },23)
  d.pipe('black',[0,85.13,0],3.304,3.142,.936,112)
  for(const y of [84.67,85.568])d.band('iron',y,.063,3.346)
  d.circle(12,i=>{
    d.box(i%3?'iron':'chalk',[0,85.01,3.30],[.48,.36,.11],.02)
    d.cyl('steel',[0,85.01,3.38],.065,.08,12,[90,0,0])
    d.box(i%2?'steel':'cream',[0,85.082,3.067],[.749,.579,.181],.027)
    d.box('iron',[0,85.093,2.972],[.431,.317,.084])
    d.rod('chrome',[-.67,85.427,3.033],[.67,85.427,3.033],.057,8)
  },15)
  d.circle(2,()=>{
    conduit(d,72.52,84.65,3.32,.139,.37)
    d.box('aluminium',[0,73.68,3.38],[1.21,2.27,.63],.23)
    for(const k of sides){
      d.rod('black',[0,73.32,3.46],[k*.86,73.22,3.46],.052,12,.17)
      d.rod('gap',[k*.846,73.22,3.46],[k*.868,73.219,3.46],.144,12)
    }
    d.cone('iron',[0,72.43,3.46],.18,.096,.3)
    d.cone('gap',[0,72.271,3.46],.158,.15,.016)
  },25)
  d.circle(4,()=>d.box('chalk',[0,83.48,3.33],[.82,.52,.11]))
  d.ball('blanket',[0,82.299,0],[3.237,1.737,3.237],64,22)
  for(const a of [.22,.63,.89])d.ring('steel',[0,82.299+1.736*Math.cos(a),0],3.228*Math.sin(a),.037,52,5)
  d.cyl('iron',[0,84.035,0],.36,.115,36)
  d.cyl('aluminium',[0,84.108,0],.302,.044,36)
  d.lathe('chalk',[[3.302,85.598],[r,h],[r-.047,h],[3.255,85.598],[3.302,85.598]],96)
  d.band('aluminium',h-.036,.069,r+.027)
  d.circle(32,()=>d.rod('aluminium',[0,85.591,3.226],[0,h-.074,r-.049],.029,7))
  d.circle(4,()=>{
    d.box('iron',[0,h-.099,r-.096],[.361,.199,.248],.025)
    d.box('darkMetal',[0,h-.194,r-.199],[.25,.119,.409],.023)
    d.rod('chrome',[0,h-1.036,r+.027],[0,h-.208,r-.253],.081,10)
    for(const k of sides){
      d.rod('steel',[k*.31,h-.6,r-.027],[k*.062,h-.18,r-.28],.043,8)
      d.box('iron',[k*.815,h-.097,r-.078],[.221,.221,.247],.031)
      d.cyl('steel',[k*.815,h,r-.063],.071,.358,12,[0,0,90])
    }
  })
}
function petal(d){
  const {adapterHinge:h,adapterRadius:r,adapterTop:t}=dimensions
  const row=(radius,y)=>arc(24,v=>polar(v*89.84-44.92,radius,y))
  d.sheet('chalk',[row(r,h),row(1.956,t)],.043)
  d.sheet('aluminium',[row(r+.027,h+.047),row(r+.012,h+.173)],.037)
  d.sheet('cream',[row(2.493,h+3.16),row(2.467,h+3.322)],.035)
  d.sheet('aluminium',[row(2.016,t-.149),row(1.997,t-.063)],.031)
  d.sheet('blanket',[row(r-.029,h+.227),row(1.932,t-.101)],.013)
  for(const a of [-44.65,44.65])d.rod('steel',polar(a,r+.006,h),polar(a,1.979,t),.034,6)
  for(let a=-40;a<=40;a+=10)d.rod('aluminium',polar(a,r-.081,h+.168),polar(a,1.909,t-.121),.029,6)
  for(const y of [h+.278,h+3.203,t-.28]){
    const radius=r-(y-h)*(r-1.956)/(t-h)-.052
    d.sheet('steel',[row(radius,y),row(radius-.009,y+.062)],.024)
  }
  for(const k of sides){
    d.box('chalk',[k*.815,h+.174,r-.071],[.167,.352,.151],.021,[-9,0,0])
    d.cyl('darkMetal',[k*.815,h,r-.063],.095,.182,12,[0,0,90])
    d.rod('iron',[k*.791,h+.185,r-.043],[k*.549,h+.718,r-.078],.037,7)
    d.rod('chrome',[k*.549,h+.718,r-.078],[k*.476,h+.908,r-.099],.041,8)
    for(let j=0;j<7;j++)d.cyl('steel',polar(k*43,r-(j+.4)*.143+.015,h+.41+j*.911),.027,.077,6,[90,k*43,0])
  }
}
function escape(d,open=false){
  // Boost protective cover and escape tower, with an open truss.
  if(open){
    d.add('porcelain','cone(2.052,.691,2.73,segs=96) | cut(cone(2.027,.663,2.738,segs=96)) | cut(box(1.67,1.055,.959) | rot(0,-26.5,0) | move(1.552,0,-.295))',[0,99.7,0])
  }else{
    // BPC window over the left forward port and the access hatch. The
    // 8 in sightline is projected from the seated eye to the conical
    // shroud. It stays optically open as the assembly translates away.
    const forward=' | rot(0,20.8,0) | move(1.048,-.61,.32)'
    const hatch=' | rot(0,61.2,0) | move(1.486,0,-.231)'
    d.add('pearl','cone(2.052,.691,2.73,segs=96) | cut(cone(2.027,.663,2.738,segs=96))'
      +' | cut(cyl(.1016,1,segs=44)'+forward+') | cut(cyl(.1143,.72,segs=48)'+hatch+')',[0,99.7,0])
    for(const [r,outer,pose] of [[.1016,.125,forward],[.1143,.14,hatch]])
      d.add('iron','pipe('+outer+','+r+',.541,segs=52)'+pose+' | intersect(cone(2.062,.701,2.73,segs=96) | cut(cone(2.024,.66,2.738,segs=96)))',[0,99.7,0])
  }
  d.cone('cream',[0,101.326,0],.729,.42,.73)
  d.band('aluminium',98.355,.089,2.06)
  d.circle(4,()=>{
    for(const y of [100.44,101.59,102.74,103.89]){
      const r=.946-(y-100.44)*.061
      d.rod('chalk',[-r*.707,y,r*.707],[r*.707,y,r*.707],.044,8)
      if(y<103.8)for(const k of sides)d.rod('chalk',[k*r*.707,y,r*.707],[-k*(r-.07)*.707,y+1.15,(r-.07)*.707],.036)
    }
    d.rod('chalk',[.721,100.01,.721],[.51,104.08,.51],.075,10)
    d.rod('iron',[0,104.62,.23],[0,104.03,.72],.08,14,.26)
  })
  d.cyl('iron',[0,104.25,0],.51,.29)
  d.cone('chalk',[0,104.486,0],.836,.343,.72)
  d.cyl('chalk',[0,107.03,0],.335,4.51)
  for(const y of [104.96,107.76,109.05]) d.band('steel',y,.032,.347,48)
  d.box('dark',[0,108.86,.32],[.21,.225,.055])
  d.cone('chalk',[0,109.82,0],.34,.075,1.15)
  d.cyl('titanium',[0,110.49,0],.065,.25)
  d.ball('black',[0,110.61,0],[.091,.086,.091],12,8)
}
export const rockets={first,interstage,second,third,ullageCase,petal,escape,openTower:d=>escape(d,true),f1,j2}
