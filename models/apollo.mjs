import {recessed,mesaSill,mesaCase,mesaApron,mesaPull} from './mesaHinge.mjs'
import {portedShell} from './cmPorts.mjs'
import {backShield,sideWall} from '../src/data/cmHull.ts'
import * as recovery from './recovery.mjs'
import {ascentFinish,flightDeck,lunarDetails,pressureCabin} from './lmHardware.mjs'
import {docking} from './docking.mjs'
import {gear,supports} from './landingGear.mjs'
import {unifiedHatch,hatchFrame,groundCollar} from "./hatch.mjs"
// TM X-62812 figures 47, 49 and 52. Heat-shield datum for the command and
// service modules, landing pad tangent plane for both halves of Eagle.
import { sides,arc,polar } from './kit.mjs'
function dish(d,r){
  d.lathe('steel',[[.025*r,-.06*r],[.45*r,.01*r],[.81*r,.14*r],[r,.275*r],[r,.306*r],[.82*r,.201*r],[.45*r,.064*r],[.025*r,0]],32)
  d.ring('chrome',[0,.31*r,0],r,.024*r,32,4)
  d.cyl('iron',[0,.19*r,0],r*.093,r*.56,10)
  d.cyl('black',[0,.68*r,0],r*.13,r*.23,10)
  d.circle(3,()=>d.rod('steel',[0,.26*r,r*.97],[0,.69*r,0],.016*r,5))
}
function cluster(d){
  d.box('steel',[0,0,0],[.43,.36,.31],.054)
  d.box('dark',[0,0,.132],[.47,.39,.16],.053)
  for(const k of sides){
    d.rod('iron',[0,.13*k,.09],[0,.45*k,.11],.038,14,.117)
    d.rod('iron',[k*.13,0,.13],[k*.49,0,.292],.035,14,.11)
    d.rod('gap',[0,.443*k,.11],[0,.455*k,.11],.101,14)
    d.rod('gap',[k*.481,0,.287],[k*.494,0,.293],.093,14)
    d.rod('aluminium',[0,.244*k,.09],[0,.271*k,.09],.101,12)
  }
}
function command(d,open=false){
  d.lathe('heat',backShield,96)
  if(open){
    portedShell(d,[...sideWall,[.858,2.276],[1.862,.388],[1.919,.198],[1.951,.198]])
  }else portedShell(d,[[1.951,.198],[1.939,.3],[1.908,.389],[.783,2.445],[.732,2.52],[.576,2.81],[.56,3.01],[.53,3.01],[.545,2.81],[.703,2.52],[.748,2.445],[1.861,.388],[1.919,.198],[1.951,.198]])
  for(const [r,y,h,c] of [[1.951,.209,.056,'iron'],[1.927,.366,.025,'aluminium'],[.788,2.441,.047,'iron'],[.563,2.964,.115,'black']])if(!open||y<2.278)d.band(c,y,h,r,96)
  d.circle(12,()=>{
    d.rod('aluminium',[0,.365,1.927],open?[0,2.278,.877]:[0,2.432,.794],.009,5)
    d.box('darkMetal',[0,.267,1.944],[.085,.097,.02])
    d.cyl('chrome',[0,.271,1.953],.019,.02,6,[90,0,0])
  },15)
  // The independent Block II hatch follows the conical cabin section.
  for(const k of sides){
    d.frame([0,0,0],78*k,()=>d.frame([0,1.05,1.553],[-28.8,0,0],()=>{
      d.box('iron',[0,0,0],[.615,.62,.09],.04)
      d.box('glass',[0,0,.066],[.494,.495,.07],.035)
      d.box('black',[0,.312,.064],[.612,.061,.141])
    }))
    d.frame([0,0,0],40*k,()=>d.frame([0,1.941,1.069],[-28.8,0,0],()=>{
      d.panel('iron',[[-.286,-.352],[.274,-.352],[.122,.396],[-.112,.396]],0,.075)
      d.panel('window',[[-.213,-.286],[.21,-.286],[.094,.32],[-.079,.32]],.054,.044)
    }))
  }

  d.rod('steel',[0,-.02,-1.98],[0,.665,-1.748],.133,12)
}
function cover(d){
  d.cone('aluminium',[0,2.626,0],.807,.602,.406,64)
  d.lathe('chrome',[[.601,2.83],[.491,2.954],[.329,3.021],[.025,3.042]],48)
  d.band('black',2.5,.032,.781)
}
function service(d){
  d.cyl('sm',[0,-2.21,0],1.956,3.933,96)
  for(const y of [-4.154,-3.716,-2.464,-.692,-.288])d.band('aluminium',y,.056,1.976)
  d.cyl('iron',[0,-.224,0],1.91,.14,72)
  d.pipe('chrome',[0,-.101,0],1.944,1.88,.269,72)
  d.cyl('darkMetal',[0,-4.199,0],1.893,.163,64)
  d.circle(6,i=>{
    d.box('aluminium',[0,-2.21,1.96],[.041,3.82,.038])
    for(let j=0;j<7;j++)d.box('iron',[0,-3.984+j*.578,1.977],[.095,.147,.019])
    if(i!==0&&i!==3)d.frame([0,0,0],27,()=>{
      d.sheet('chalk',[-3.88,-2.745].map(y=>arc(14,t=>polar(46*t-23,1.974,y))),.039)
      d.sheet('iron',[-3.987,-3.912].map(y=>arc(14,t=>polar(47*t-23,1.969,y))),.043)
      for(let j=0;j<14;j++)d.frame([0,0,0],j*3.22-20.93,()=>d.box('pearl',[0,-3.34,2],[.062,1.06,.025]))
    })
  },-26)
  d.circle(4,()=>{
    d.box('chalk',[0,-1.15,1.939],[.58,.52,.178],.064)
    d.frame([0,-1.15,2.096],0,()=>cluster(d))
    d.box('cream',[0,-1.94,1.963],[.43,.75,.053],.024)
    d.box('iron',[0,-1.9,1.991],[.29,.43,.012])
    d.rod('steel',[0,-1.28,1.96],[0,-3.17,1.966],.049)
    d.box('chrome',[0,-4.2,1.37],[.52,.32,.744],.061)
  },43)
  d.frame([0,0,0],177,()=>d.box('steel',[0,-1.143,1.965],[.36,2.3,.282],.063))
  // Service propulsion system aft heat skirt and engine expansion bell.
  d.ring('iron',[0,-4.38,0],1.11,.089,56)
  d.cone('steel',[0,-4.532,0],.524,1.114,.561)
  const v=[[1.245,-7.59],[1.217,-7.12],[1.156,-6.62],[1.036,-6.138],[.858,-5.645],[.596,-5.03],[.45,-4.56],[.419,-4.34]]
  d.lathe('titanium',[...v,...v.slice().reverse().map(([r,y])=>[r-.045,y]),v[0]],64)
  for (const [r,y] of v)d.ring('iron',[0,y,0],r,.033,48,6)
  d.cyl('gap',[0,-4.638,0],.433,.074)
  d.circle(18,()=>d.rod('steel',[0,-7.55,1.243],[0,-6.35,1.127],.009,5))
}
function antenna(d){
  d.rod('steel',[1.27,-4.21,0],[3.477,-6.43,0],.056)
  d.rod('aluminium',[1.44,-4.17,.26],[3.477,-6.43,0],.038)
  d.frame([3.477,-6.43,0],[60,0,-60],()=>{
    for(const x of sides)for(const z of sides){
      d.rod('steel',[0,0,0],[x*.425,.13,z*.425],.038)
      d.frame([x*.425,.13,z*.425],0,()=>dish(d,.406))
    }
  })
}

function descent(d){
  // Octagonal descent bus, individual bays and segmented thermal blankets.
  recessed(d,'kapton',2.237,2.282,1.708)
  recessed(d,'insulation',3.137,2.299,.157)
  recessed(d,'foil',1.366,2.266,.094)
  d.circle(8,i=>{
    if(i===3||i===7)return // Recessed science bay and MESA.
    d.box('foil',[0,2.07,2.111],[1.636,1.44,.148],.038)
    d.box(i%2?'insulation':'gold',[0,2.951,2.123],[1.76,.42,.204],.055)
    d.box(i%3?'kapton':'insulation',[0,1.479,2.14],[1.74,.226,.111])
    d.box('gold',[.838,2.185,2.164],[.093,1.49,.117],.022)
    if(i%2){
      for(const k of sides) {
        d.rod('brightGold',[k*.812,1.6,2.16],[-k*.78,2.75,2.195],.045,6)
        d.box('kapton',[k*.62,2.923,2.24],[.114,.419,.054])
      }
    } else {
      d.box('blanket',[0,2.134,2.216],[.906,.685,.085],.024)
      d.box('iron',[0,2.142,2.267],[.752,.52,.034])
      for(let j=0;j<4;j++)d.box('aluminium',[.188*j-.28,2.14,2.297],[.12,.44,.048])
    }
    // Non-periodic folds in the thermal insulation.
    for(let j=0;j<3;j++){
      const y0=1.53+.414*j
      const rows=arc(3,(v,m)=>arc(8,(u,n)=>[(u-.5)*1.614,y0+v*.426,2.2+.043*Math.cos(n*75.15+(i+1)*m*34+j*28)]))
      d.sheet(['gold','foil','brightGold','gold','kapton'][(i*3+j)%5],rows,.013)
    }
  })
  mesaSill(d)
  d.frame([0,0,0],45,()=>{
    d.box('black',[0,2.222,2.281],[1.601,1.344,.322],.052)
    d.box('insulation',[0,2.137,2.473],[1.437,1.062,.106],.025)
    d.box('aluminium',[0,2.659,2.542],[1.42,.055,.089])
    for(const k of sides)d.box('gold',[k*.684,2.179,2.54],[.093,1.081,.09])
  })
  // The bell terminates above the nominal plane of the four pads.
  const v=[[.764,.383],[.748,.52],[.71,.81],[.65,1.05],[.55,1.34],[.47,1.58]]
  d.lathe('darkMetal',[...v,...v.slice().reverse().map(([r,y])=>[r-.036,y]),v[0]],48)
  for(const [r,y] of v)d.ring('iron',[0,y,0],r,.028,48,5)
  d.cyl('gap',[0,1.27,0],.542,.051)
  d.ring('foil',[0,1.23,0],1.09,.182,20,6)
  supports(d)
  flightDeck(d)
}
function upper(d){
  // LM-5 pressure cabin and aft equipment bay, asymmetrical propellant tanks.
  d.pipe('insulation',[0,4.668,.413],1.385,1.323,2.164,12,[90,0,0])
  d.pipe('gray',[0,4.657,1.328],1.373,1.304,.599,12,[90,0,0])
  d.box('insulation',[0,4.577,-.79],[2.795,2.27,2.108],.104)
  const hull=[[-1.26,3.824],[1.26,3.824],[1.588,4.12],[1.588,5.34],[.981,6.169],[-.981,6.169],[-1.588,5.34],[-1.588,4.12]]
  d.panel('aluminium',hull,-1.49,.95)
  d.panel('steel',hull,-1.956,.058)
  for(const k of sides) {
    d.panel('aluminium',[[k*.046,4],[1.372*k,4],[k*1.45,4.26],[k*1.45,5.3],[k*.87,6.104],[k*.046,6.104]],-1.985,.052)
    d.box('dark',[k*.686,5.144,-2.022],[1.29,.022,.033])
    d.box('iron',[k*.851,4.598,-2.018],[.039,.993,.042])
    d.rod('steel',[k*.875,6.131,-2.038],[k*.841,5.177,-2.038],.018,6)
    d.box('insulation',[k*.767,3.644,-1.43],[1.165,.529,1.57])
    d.ball('dark',[k*1.533,4.314,-.631],[.808,.821,.839],10,6)
    d.cyl(k===1?'iron':'gray',[k*1.533,4.39,-.658],.826,1.196,8,[90,0,0])
    d.cone(k>0?'darkMetal':'iron',[k*1.533,4.39,.026],.823,.457,.284,8,[90,0,0])
    d.ring('aluminium',[k*1.533,4.39,-1.259],.825,.023,8,5,[90,0,0])
    d.rod('chrome',[k*1.6,4.543,.2],[k*1.23,5.671,.69],.054,7)
    d.box('black',[k*1.294,5.359,.144],[.292,.667,1.74],.042)
    d.panel('steel',[[k*.632,3.503],[k*1.001,3.914],[k*1.27,4.817],[k*.632,4.937]],1.671,.116)
    d.panel('insulation',[[k*.306,4.791],[k*1.527,4.75],[k*1.171,5.793],[k*.295,5.993]],1.677,.148)
    d.panel('aluminium',[[k*.996,4.953],[k*1.475,4.87],[k*1.282,5.716],[k*1.115,5.831]],1.761,.076)
    d.panel('black',[[k*.367,5.832],[k*.995,5.101],[k*1.154,5.641]],1.773,.124)
    d.panel('window',[[k*.462,5.76],[k*.969,5.202],[k*1.086,5.59]],1.848,.025)
    d.rod('steel',[k*1.109,5.728,1.76],[k*.702,6.177,.791],.031)
    d.box('cream',[k*.806,5.483,1.876],[.021,.158,.011])
    d.cyl('aluminium',[k*1.37,4.241,.467],.316,.443,8,[0,0,90])
    d.rod('steel',[k*1.421,4.166,1.327],[k*1.116,3.264,1.546],.064)
    d.rod('foil',[k*1.301,4.115,1.59],[k*.69,3.257,1.798],.053)
    for(const f of sides){
      d.rod('steel',[k*1.076,4.228,f*1.261],[k*1.685,4.626,1.432*f],.043)
      d.rod('aluminium',[k*1.121,5.361,f*1.223],[k*1.692,4.667,1.438*f],.042)
      d.rod('iron',[k*1.294,4.432,f*.74],[k*1.694,4.66,1.456*f],.052)
      d.frame([k*1.685,4.62,1.432*f],f>0?k*49:k*131,()=>cluster(d))
    }
  }
  // Forward porch and hatch
  pressureCabin(d)
  ascentFinish(d)
  for(const k of sides){
    d.box('gray',[k*.446,4.023,2.147],[.067,.167,.072])
    d.rod('aluminium',[k*.471,3.567,2.196],[k*.471,4.82,2.196],.032)
    d.rod('foil',[k*.471,4.8,2.181],[k*.471,5.531,1.762],.03)
  }
  d.panel('insulation',[[-.48,4.913],[.48,4.913],[.306,6.409],[-.306,6.409]],1.876,.093)
  d.pipe('steel',[0,6.043,0],.627,.543,.438,48)
  d.box('gray',[0,5.939,-.641],[1.879,.51,1.492],.136)
  d.cone('titanium',[0,2.996,0],.479,.308,.88,36)
  d.cyl('gap',[0,2.547,0],.429,.026,36)
  d.ring('steel',[0,2.551,0],.468,.021,36)
  d.rod('steel',[0,6.128,1.376],[0,6.68,1.376],.043)
  d.frame([0,6.603,1.409],[81,0,0],()=>dish(d,.465))
  d.rod('iron',[.92,5.798,-.41],[1.83,6.173,-.56],.053)
  d.frame([1.87,6.206,-.56],[18,0,-28],()=>dish(d,.417))
  d.rod('steel',[-.889,5.917,-.47],[-1.63,6.14,-.601],.037)
  d.cyl('aluminium',[-1.63,6.378,-.601],.017,.528,8)
  d.ball('pearl',[-1.63,6.67,-.601],[.061,.125,.071],10,6)
  d.rod('aluminium',[.046,6.562,1.401],[.046,7.217,1.409],.017,8)
  d.box('redLamp',[1.566,4.459,1.716],[.052,.049,.075])
  d.box('green',[-1.566,4.459,1.716],[.052,.049,.075])
}
export const spacecraft={...recovery,recovered:d=>command(d,true),command,unifiedHatch,hatchFrame,groundCollar,cover,service,antenna,descent,mesaCase,mesaApron,mesaPull,upper,...gear,...docking,...lunarDetails}
