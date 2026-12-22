// LM operations handbook, fig. 1-7 (cabin), 1-9 (commander window).
// Positive X to the observer's right, Y up. The eye plane is Z=0.
// A single set of rays cuts the same angular scale into both pressure panes.
import {lmGloves} from './lmGloves.mjs'
import {Euler,Matrix4,Vector3} from 'three'
import {arc,sides,bareMetal,dressed} from './kit.mjs'
import layout from './lm-layout.json' with {type:'json'}
const v=(...a)=>new Vector3(...a)
const nm=v(...layout.normal).normalize()
const ux=v(1,.184,-(nm.x+.184*nm.y)/nm.z).normalize()
const uy=nm.clone().cross(ux)
const eye=v(layout.eye[0],0,0)
const zero=eye.clone().add(v(0,0,-layout.distance))
const aperture=([a,b])=>zero.clone().addScaledVector(ux,a-layout.neutral[0]).addScaledVector(uy,b-layout.neutral[1])
const centroid=aperture([0,.05])
const rad=Math.PI/180
const pz=layout.faceZ
const station=layout.controllers
const flat=[90,0,0]
function rounded(){
  const a=layout.aperture.map(aperture),list=[]
  for(let i=0;i<3;i++){
    const node=a[i],start=node.clone().lerp(a[(i+2)%3],.136),end=node.clone().lerp(a[(i+1)%3],.136)
    list.push(...arc(8,t=>start.clone().lerp(node,t).lerp(node.clone().lerp(end,t),t)))
  }
  return list
}
const left=rounded()
function viewport(d,sign){
  const reflect=p=>[-sign*p.x,p.y,p.z]
  const aperture=(i,scale,depth)=>reflect(left[i].clone().sub(centroid).multiplyScalar(scale).add(centroid).addScaledVector(nm,depth))
  // Close the reveals against the four edges of the cabin. Include the
  // corners explicitly so no seam opens at a grazing view from the other seat.
  const knots=[
    [0,-.975,-.069,-.075],[4,-.975,.202,-.075],[8,-.883,.202,-.184],
    [9,-.396,.202,-.578],[13,-.335,.202,-.65],[17,-.335,.103,-.65],
    [18,-.335,-.416,-.65],[21,-.335,-.56,-.65],[24,-.509,-.56,-.269],
    [26,-.975,-.56,-.232]
  ]
  function ext(i){
    const n=knots.findIndex(k=>k[0]>=i)
    const [j,x,y,z]=knots[n]
    const b=v(x,y,z)
    if(j!==i){
      const [h,X,Y,Z]=knots[n-1]
      b.lerp(v(X,Y,Z),(j-i)/(j-h))
    }
    return reflect(b)
  }
  // Close the sloping edge against the side wall. A rectangular
  // extension here would project beyond the glass on the far side.
  const wall=i=>[...ext(i).slice(0,2),.004]
  d.sheet('consoleRim',[[ext(26),ext(0)],[wall(26),wall(0)]],.014)
  const apron=i=>{
    const [x,y]=ext(i)
    return [x,y,-.207]
  }
  for(const [i,j] of [[21,24],[24,26]])d.sheet('iron',[[ext(i),ext(j)],[apron(i),apron(j)]],.017)
  for(let i=0;i<left.length;i++){
    const j=(i+1)%left.length
    const shape=(a,b,c,e,paint,h)=>d.sheet(paint,[[a,b],[e,c]],h)
    shape(aperture(i,1,0),aperture(j,1,0),ext(j),ext(i),'cabinCloth',.012)
    shape(aperture(i,1.162,-.035),aperture(j,1.162,-.035),aperture(j,1.021,.008),aperture(i,1.021,.008),'brass',.005)
    shape(aperture(i,1.012,.011),aperture(j,1.012,.011),aperture(j,1.262,.011),aperture(i,1.262,.011),'black',.012)
    for(const [scale,z,r,mat] of [[1,.004,.008,'rubber'],[1.081,.018,.005,'iron'],[1.139,.017,.007,'darkMetal'],[1.253,.021,.016,'rubber']]){
      d.rod(mat,aperture(i,scale,z),aperture(j,scale,z),r,8)
    }
    if(i%9===8){
      const a=v(...aperture(i,1.145,.022)),b=v(...aperture(j,1.145,.022))
      for(let n=0;n<=6;n++){
        const at=a.clone().lerp(b,n/6)
        d.rod('aluminium',at.toArray(),at.clone().addScaledVector(v(-sign*nm.x,nm.y,nm.z),.007).toArray(),.0058,7)
      }
    }
  }
  d.tube('rubber',[[sign*.936,.086,-.11],[sign*.939,.117,-.133],[sign*.782,.166,-.275],[sign*.425,.23,-.545],[sign*.374,.21,-.572]],.027,9)
}
const strokes=['abcedf','bc','abged','abgcd','fgbc','afgcd','afegcd','abc','abcdefg','abcdfg']
const digits={a:[0,1,1,1],b:[1,1,1,.5],c:[1,.5,1,0],d:[0,0,1,0],e:[0,0,0,.5],f:[0,.5,0,1],g:[0,.5,1,.5]}
function lpd(d){
  for(const offset of [0,layout.paneGap]){
    const p=(az,drop)=>{
      const ray=v(Math.tan(az*rad),-Math.sin(drop*rad),-Math.cos(drop*rad))
      return eye.clone().addScaledVector(ray,-(layout.distance*nm.z+offset)/nm.dot(ray)).toArray()
    }
    const line=(x,y,a,b,r=.00039)=>d.rod(offset?'etchRear':'etch',p(x,y),p(a,b),r,5)
    const number=(n,x,y)=>{
      const str=String(n)
      for(let i=0;i<str.length;i++){
        const at=x+i*.984
        for(const k of strokes[Number(str[i])]){
          const [a,b,c,e]=digits[k]
          line(at+a*.678,y+.622-b*1.244,at+c*.678,y+.622-e*1.244,.000335)
        }
      }
    }
    line(0,-5,0,61)
    for(let a=-4;a<=60;a+=2){
      const dy=a%10===0?1.557:.703
      line(-dy,a,dy,a,a%10===0?.00054:.000391)
      if(a>=0&&a%10===0)number(a,1.994,a)
    }
    for(const a of [0,48]){
      line(-10,a,-3.1,a);line(3.1,a,10,a)
      for(const u of [-10,-5,5,10]){
        line(u,a-.46,u,a+.362)
        number(Math.abs(u),u-.58,a-1.69)
      }
    }
  }
}
// Grumman Operations Handbook §1.2.2.1.3, figs. 1-9/10. The clear
// area and etched scales determine the sightline. The two glass gauges
// below are reconstruction values. The vented gap follows the LPD marks.
function lmPanes(d){
  const native=p=>v(p.x,-p.z,p.y)
  const points=left.map(p=>{
    const a=p.clone().sub(zero)
    return [a.dot(ux),a.dot(uy)]
  })
  const poly=points.map(point=>'('+point.map(x=>x.toFixed(7)).join(',')+')').join(',')
  for(const k of sides){
    const sign=p=>v(k*p.x,p.y,p.z)
    const basis=new Matrix4().makeBasis(native(sign(ux)),native(sign(uy)),native(sign(nm).multiplyScalar(k)))
    const {x,y,z}=new Euler().setFromRotationMatrix(basis,'ZYX')
    for(const [id,depth,t] of [['pressureGlass',0,.00635],['outerGlass',layout.paneGap,.00476]]){
      const at=sign(zero.clone().addScaledVector(nm,-depth-t*.5))
      d.add(id,'extrude2d(['+poly+'],'+(-t/2)+','+(t/2)+')',at.toArray(),[x/rad,z/rad,-y/rad])
    }
  }
}

// Same canted frame, viewed from outside Eagle. Each facet closes
// against the actual opening instead of a separate painted triangle.
export function windowBlankets(d){
  const proud=.15
  const perimeter=[
    [0,1.338,4.992,1.643],[4,1.181,5.67,1.638],[8,1.028,5.833,1.716],
    [9,.55,5.95,1.913],[13,.271,6.014,2.048],[17,.311,5.26,2.068],
    // Under the lower corner the blanket turns straight down to the front
    // face. It used to run half a metre forward to the hatch housing, as a
    // shelf across everything below 30° on the commander's scale.
    [18,.36,4.87,2.069],[22,.47,4.52,1.669],[26,1.375,4.609,1.668]
  ]
  for(const k of sides){
    const shell=(p)=>[k*p.x,p.y,p.z]
    function outside(i){
      const j=perimeter.findIndex(row=>row[0]>=i),[b,x,y,z]=perimeter[j]
      if(i===b)return shell(v(x,y,z))
      const [a,u,w,t]=perimeter[j-1]
      return shell(v(u,w,t).lerp(v(x,y,z),(i-a)/(b-a)))
    }
    function opening(i,scale,depth){
      const p=left[i].clone().sub(centroid).multiplyScalar(scale).add(centroid).addScaledVector(nm,-depth)
      return shell(v(-p.x,layout.eye[1]+p.y,layout.eye[2]-p.z))
    }
    for(let i=0;i<left.length;i++){
      const j=(i+1)%left.length
      const frame=(k,t)=>[opening(i,k,t),opening(j,k,t)]
      // The retainer stands 4 cm outside the glass, which faces down and
      // out. A sight line through the lower corner of the pane leaves it
      // 5 cm lower still, so the outer opening is that much larger than
      // the clear area. Otherwise it would end the scale at 59°, not 65°.
      d.sheet('insulation',[frame(1.16+proud,.043),[outside(i),outside(j)]],.017)
      d.sheet('darkMetal',[frame(1.019+proud,.033),frame(1.046+proud,.047)],.005)
      d.sheet('black',[frame(1.035+proud,.047),frame(1.208+proud,.047)],.009)
      d.sheet('titanium',[frame(1.201+proud,.047),frame(1.229+proud,.039)],.005)
      d.rod('rubber',...frame(1.025+proud,.037),.0063,9)
      d.rod('iron',...frame(1.182+proud,.052),.0043,7)
      const a=v(...opening(i,1.12+proud,.053)),b=v(...opening(j,1.12+proud,.053))
      const n=Math.max(0,Math.round(a.distanceTo(b)/.071))
      for(let h=0;h<n;h++){
        const at=a.clone().lerp(b,(h+.5)/n)
        d.rod('aluminium',at.toArray(),at.add(v(k*nm.x,-nm.y,nm.z).multiplyScalar(.004)).toArray(),.0058,8)
      }
    }
  }
}

function lmFront(d){
  viewport(d,-1);viewport(d,1)
}
// Eagle's window surrounds are plain grey paint, and the liner above and behind
// the crew is off-white sheet drilled in rows (AS11-36-5390).
const eagle={...bareMetal,iron:'cabinGrey',cabinCloth:'cabinGrey',interior:'linerCloth'}
const eagleWalls={...eagle,interior:'linerPanel'}
export const lmCabin={lmPanes,lpd,lmTape,lmContact,lmPointer,...dressed(eagle,{lmFront}),...dressed(eagleWalls,{cabinLM}),
  ...dressed(bareMetal,{consoleLM,lmStick,lmLever,lmThrottle,lmGimbal}),...lmGloves}
function capScrew(d,x,y,z,finish='aluminium',r=.0037){
  d.cyl(finish,[x,y,z],r,.0034,8,flat)
  d.box('gap',[x,y,z+.0019],[r*1.46,.00082,.00055],0,[0,0,(x*1.8+y)*1251])
}
function consoleLM(d){
  const board=(x,y,w,h,z)=>{
    d.box('black',[x,y,z-.048],[w+.008,h+.006,.083],.007)
    d.box('lmFace',[x,y,z-.004],[w,h,.008],.002)
    for(const k of sides){
      for(let u=0;u<4;u++){
        capScrew(d,x+k*(w/2-.0058),y+(u/3-.5)*(h-.013),z+.002)
        capScrew(d,x+(u/3-.5)*(w-.057),y+k*(h/2-.0058),z+.002,'iron')
      }
      d.box('rubber',[x+k*w*.5,y,z+.001],[.004,h,.005])
    }
  }
  board(0,-.047,.684,.443,pz)
  board(0,-.307,.698,.078,pz+.018)
  board(0,-.45,.774,.214,pz+.091)
  for(const k of sides){
    // Glare shields and side flight controllers.
    d.panel('black',[[k*.33,.175],[k*.354,.165],[k*.354,-.269],[k*.326,-.33]],pz+.021,.044)
    d.box('rubber',[k*.338,-.056,pz+.042],[.018,.421,.025],.007)
    d.box('gap',[k*.194,.116,pz+.002],[.272,.002,.003])
    d.box('aluminium',[k*.056,.112,pz+.019],[.008,.099,.012],.002)
    d.box('consoleRim',[k*.248,-.544,pz+.143],[.247,.018,.029],.005)
    d.tube('rubber',[[k*.433,-.522,pz+.13],[k*.386,-.46,pz+.159],[k*.362,-.309,pz+.123],[k*.343,-.302,pz+.107]],.011)
    board(k*.551,-.608,.326,.134,pz+.436)
    d.tube('steel',[[k*.397,-.589,pz+.436],[k*.397,-.603,pz+.367],[k*.397,-.668,pz+.367],[k*.397,-.673,pz+.317]],.005)
    // The controls are underneath the window sill, on either side
    // of each station. The CDR and LMP are both right-handed layouts.
    const x0=Math.abs(layout.eye[0])*k
    const left=x0-station.offset,right=x0+station.offset
    const [ty,tz]=station.left,[ay,az]=station.right
    // TTCA housing, friction wheel and the lever for JETS / THROTTLE.
    d.box('iron',[left,ty-.024,tz-.083],[.171,.166,.123],.012)
    d.frame([left,ty,tz],[station.headTilt,0,0],()=>{
      d.box('consoleRim',[0,0,-.037],[.17,.175,.048],.006)
      d.box('dark',[0,0,-.009],[.142,.144,.004],.002)
      d.pipe('aluminium',[0,0,.001],.07,.014,.005,32,flat)
      for(let j=0;j<10;j++){
        const a=Math.PI*j/5
        capScrew(d,Math.sin(a)*.064,Math.cos(a)*.064,.01,'iron')
      }
      // Concentric folds of the rubber gaiter where the shaft emerges.
      for(let j=0;j<7;j++){
        const z=.006+.0036*j,r=.059-.0045*j
        d.pipe('gray',[0,0,z],r,.014+j*.0028,.004,30,flat)
        d.ring('interior',[0,0,z+.002],r-.002,.0025,30,6,flat)
      }
      d.cyl('darkMetal',[.056,-.067,.012],.011,.019,14,flat)
      d.cyl('rubber',[.056,-.067,.026],.016,.011,9,flat)
      capScrew(d,.056,-.067,.033,'chrome')
      d.box('gap',[.078,-.004,.005],[.004,.068,.003])
      for(const j of [-1,1])d.box('cream',[.078,j*.041,.005],[.007,.0014,.002])
      d.rod('steel',[.078,-.027,.004],[.078,-.027,.025],.0027)
      d.box('rubber',[.078,-.026,.028],[.009,.014,.012],.002)
    })
    // Armrest brackets, frame tubes and the yellow inboard handhold.
    for(const j of sides){
      const x=left+.083*j
      d.box('iron',[x,ty-.039,tz+.021],[.015,.07,.111],.005)
      for(let n=0;n<4;n++)capScrew(d,x,ty-.05+n*.013,tz+.077)
      d.rod('steel',[x,ty-.063,tz+.071],[x,ty-.095,tz+.111],.009)
      d.rod('iron',[x,ty-.095,tz+.111],[left,ty-.095,tz+.118],.009)
    }
    const rung=left+.128
    d.rod('steel',[rung,ty+.034,tz-.005],[rung,ty+.058,tz+.097],.008)
    d.rod('warning',[rung,ty+.047,tz+.017],[rung,ty+.061,tz+.102],.012)
    d.ball('warning',[rung,ty+.061,tz+.102],[.012,.012,.012],14,8)
    // ACA pedestal and flexible boot around the roll gimbal.
    d.box('iron',[right,ay-.049,az-.021],[.103,.087,.17],.009)
    for(const j of sides){
      d.box('consoleRim',[right+j*.038,ay-.003,az],[.024,.006,.151],.002)
      for(const q of sides)d.cyl('aluminium',[right+j*.041,ay+.001,az+q*.053],.004,.004,10)
    }
    for(let j=0;j<3;j++)d.ring(j%2?'interior':'gray',[right,ay+.004+j*.007,az],.041-j*.004,.0045,30,6)
    for(const x of [left,right]){
      const y=-.863
      d.box('consoleRim',[x,y,-.111],[.098,.056,.233],.009)
      const rest=x+Math.sign(x-x0)*.051
      d.rod('steel',[x,y,-.086],[rest,y,.068],.014,12)
      d.rod('steel',[rest,y,.068],[rest,y,.316],.014,12)
      d.rod('iron',[rest,y,.303],[rest,-.76,.309],.016,12)
      for(const j of sides)d.rod('steel',[rest+j*.018,-.786,.293],[rest+j*.018,-.786,.135],.01,12)
      d.box('iron',[rest,-.77,.228],[.057,.028,.195],.008)
      d.box('rubber',[rest,-.747,.228],[.062,.024,.196],.01)
    }
    // Crosspointer instrument and paired velocity needles.
    const x=k*.059
    d.box('dark',[x,-.091,pz+.005],[.114,.127,.014],.005)
    d.cyl('black',[x,-.091,pz+.014],.053,.016,38,flat)
    d.ring('iron',[x,-.091,pz+.022],.053,.0046,38,7,flat)
    for(let i=-5;i<=5;i++){
      d.box('cream',[x+i*.008,-.091,pz+.0221],[.0009,i===0?.091:.004,.0006])
      d.box('cream',[x,-.091+i*.008,pz+.0221],[i===0?.091:.004,.0009,.0006])
    }
  }
  // Dual moving tapes, two index triangles and the T/W channel.
  d.box('black',[-.261,-.117,pz+.004],[.094,.183,.01],.004)
  d.box('consoleRim',[-.272,-.117,pz+.011],[.062,.164,.012],.004)
  d.box('iron',[-.226,-.117,pz+.011],[.024,.148,.017],.006)
  d.box('gap',[-.226,-.117,pz+.02],[.021,.136,.002])
  for(const [x,y] of layout.tapes){
    d.box('black',[x/1e3,y/1e3,pz+.016],[.025,.152,.007])
    d.panel('pearl',[[x/1e3+.005,y/1e3],[x/1e3+.012,y/1e3+.0037],[x/1e3+.012,y/1e3-.0037]],pz+.026,.002)
  }
  for(let i=0;i<=30;i++){
    const y=-.179+i*(.124/30)
    d.box('cream',[-.226,y,pz+.0216],[i%5?.003:.008,.0009,.0012])
  }
  // DSKY, two restart guards, contact lights and an alignment telescope.
  d.box('consoleRim',[0,-.45,pz+.095],[.168,.199,.006],.003)
  d.box('lmFace',[0,-.45,pz+.098],[.163,.195,.004])
  for(const k of sides){
    for(const x of [.36]){
      const X=k*x
      d.cyl('black',[X,-.579,pz+.337],.02,.008,18,flat)
      if(x>.23){
        d.ring('steel',[X,-.579,pz+.348],.021,.003,18,6,flat)
        d.cyl('darkMetal',[X,-.579,pz+.346],.016,.012,20,flat)
      }
    }
    for(let q=0;q<6;q++){
      const x=k*(.054+q*.048)
      d.box('black',[x,.165,pz+.011],[.041,.014,.021])
      d.box('interior',[x,.16,pz+.021],[.032,.002,.009])
    }
    d.cyl('iron',[k*.029,-.129,pz+.009],.008,.016,10,flat)
  }
  d.box('iron',[0,.119,pz+.06],[.119,.236,.152],.023)
  d.cyl('darkMetal',[0,.204,pz+.155],.048,.302,20)
  d.cyl('iron',[0,.068,pz+.162],.069,.157,28,flat)
  d.cyl('black',[0,.068,pz+.237],.054,.039,28,flat)
  d.pipe('rubber',[0,.068,pz+.258],.041,.023,.041,24,flat)
  d.cyl('dialGlass',[0,.068,pz+.263],.024,.004,20,flat)
  d.tube('steel',[[0,.152,pz+.213],[0,.163,pz+.26],[0,.18,pz+.28],[0,.363,pz+.28]],.007)
}
// Apollo Experience Report TN D-7884, figs 8, 11–12 and LM-11
// closeout photographs 22 and 46. White contoured rotational grip,
// separate short thrust/translation shaft and tapered cross-handle.
function lmGimbal(d){
  d.cyl('iron',[0,.017,0],.013,.034,20)
  d.ball('darkMetal',[0,.032,0],[.017,.018,.017],24,16)
}
function lmStick(d){
  d.lathe('cream',[[0,.035],[.022,.035],[.023,.042],[.018,.052],
    [.017,.09],[.018,.136],[.02,.153],[.017,.161],[.012,.166],[0,.167]],28)
  for(let j=0;j<3;j++)d.ball('cream',[0,.068+j*.023,-.011],[.014,.011,.008],16,9)
  d.ball('cream',[0,.153,-.004],[.018,.018,.018],22,14)
  d.box('iron',[0,.158,-.016],[.016,.018,.012],.004)
  d.box('rubber',[0,.158,-.024],[.014,.016,.008],.003)
}
function lmLever(d){
  d.cyl('steel',[0,0,station.lever/2],.0058,station.lever,20,flat)
  d.ball('gray',[0,0,.005],[.009,.009,.009],20,14)
  d.ball('alloy',[0,0,station.lever],[.0072,.0072,.0072],20,14)
}
function lmThrottle(d){
  d.cyl('steel',[0,0,-station.stem/2],.0058,station.stem,20,flat)
  d.ball('cream',[0,0,0],[.018,.058,.019],28,20)
  d.cyl('iron',[0,0,.018],.007,.005,18,flat)
  d.ring('steel',[0,0,.021],.006,.0015,21,6,flat)
  capScrew(d,0,0,.021,'aluminium')
}
function lmTape(d){d.box('tape',[0,0,0],[.023,.136,.0007])}
function lmContact(d){d.cyl('lmLamp',[0,0,0],.013,.004,24,flat)}
function lmPointer(d){
  d.box('orange',[0,0,0],[.0017,.074,.0014])
  d.box('black',[0,.034,0],[.005,.009,.0021])
}
function cabinLM(d){
  // Honeycomb shell, crash bars, breaker panels, map cases and wiring.
  d.box('drilledLiner',[0,.406,0],[2.123,.041,2.146])
  d.box('iron',[0,.311,-.509],[1.927,.246,.489],.018)
  d.box('black',[0,.243,-.592],[.764,.144,.237],.018)
  d.box('cabinCloth',[0,-1.147,-.248],[2.04,1.133,.028])
  d.box('black',[0,-1.718,.122],[1.948,.066,1.528])
  d.box('interior',[0,-.783,.899],[2.123,2.452,.071])
  d.box('black',[0,-1.088,-.714],[.685,1.192,.047])
  d.box('interior',[0,-1.254,-.664],[.806,.838,.07],.024)
  d.box('cabinCloth',[0,-1.254,-.622],[.786,.765,.056],.027)
  d.ring('aluminium',[0,-1.194,-.566],.103,.017,22,7,flat)
  d.rod('steel',[0,-1.189,-.58],[0,-1.189,-.433],.019)
  d.rod('rubber',[-.166,-1.189,-.427],[.166,-1.189,-.427],.017)
  for(const k of sides){
    d.box('cabinCloth',[k*.328,-1.123,-.486],[.037,1.147,.48])
    d.box('black',[k*.569,-1.127,-.266],[.611,1.137,.055])
    d.box('iron',[k*.948,-1.08,-.192],[.088,1.077,.164],.023)
    d.box('cabinCloth',[k*.871,-.533,-.245],[.164,.091,.062],.014)
    d.box('rubber',[k*.398,-.615,-.338],[.129,.085,.164],.006)
    d.box('consoleRim',[k*.535,-.737,-.242],[.309,.151,.042],.013)
    for(let j=0;j<5;j++){
      const u=(.425+.055*j)*k
      d.cyl('black',[u,-.714,-.217],.014,.019,8,flat)
      d.cyl('cream',[u,-.714,-.204],.007,.016,8,flat)
    }
    d.box('drilledLiner',[k*.975,-.627,.413],[.068,2.237,.993])
    d.box('consoleRim',[k*.975,-1.134,-.139],[.054,1.161,.259])
    d.box('iron',[k*.945,.302,-.208],[.17,.166,.307],.009)
    d.box('iron',[k*.874,.238,.211],[.175,.237,.905],.018)
    d.box('consoleRim',[k*.954,-.344,.33],[.066,.381,.824],.016)
    d.box('dark',[k*.817,.228,.197],[.045,.202,.782],.022)
    for(let j=0;j<4;j++){
      const y=.161+j*.044
      d.box('black',[k*.777,y,.204],[.036,.038,.743])
      for(let i=0;i<19;i++){
        const z=-.125+i*.036
        d.cyl('steel',[k*.753,y,z],.0097,.016,7,[0,0,90])
        d.cyl('rubber',[k*.74,y,z],.008,.016,9,[0,0,90])
        if((i+5*j)%4===0)d.cyl('chalk',[k*.736,y,z],.0086,.003,9,[0,0,90])
      }
    }
    d.box('black',[k*.923,-.211,.129],[.067,.174,.517],.024)
    for(let i=0;i<3;i++){
      d.box('interior',[k*.886,-.211,.026+.156*i],[.023,.166,.146],.006)
      for(let n=0;n<4;n++)d.box('iron',[k*.872,-.241+n*.016,.026+.156*i],[.007,.006,.112])
    }
    d.tube('steel',[[k*.885,-.517,.46],[k*.875,-.766,.394],[k*.879,-.922,.267],[k*.868,-1.32,.212],[k*.852,-1.661,.081]],.016)
    d.tube('duct',[[k*.881,-.973,.428],[k*.868,-1.173,.389],[k*.843,-1.324,.162],[k*.841,-1.287,.034]],.029)
    d.box('black',[k*.532,.219,-.393],[.237,.044,.071],.013)
    d.box('warmGlass',[k*.532,.196,-.387],[.204,.008,.039],.003)
    d.tube('steel',[[k*.918,-.529,-.15],[k*.881,-.571,-.274],[k*.841,-.633,-.29],[k*.697,-.647,-.324]],.013)
    d.tube('rubber',[[k*.928,.19,-.028],[k*.907,.117,-.048],[k*.922,-.118,-.066],[k*.918,-.277,-.112],[k*.92,-.496,-.171]],.015)
    d.tube('aluminium',[[k*.91,-.035,.021],[k*.833,-.101,-.045],[k*.886,-.308,-.081],[k*.907,-.433,-.147]],.01)
    for(let i=0;i<5;i++){
      const u=k*(.898+i*.009)
      d.tube(i%3?'darkMetal':'webbing',[[u,.277,-.045],[u,.046,-.044],[u,-.088,-.06],[u,-.235,-.09],[u,-.442,-.144]],.0038)
    }
  }
}
