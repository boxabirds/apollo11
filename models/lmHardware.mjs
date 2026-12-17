// LM-5 cladding, ascent stage side panels, cable runs, EVA hatch and
// navigation aids. References include AS11-40-5864, 5867, 5927, 5928.
import {sides,arc,polar} from './kit.mjs'
import {crumple,tile} from './crumple.mjs'
import layout from './lm-layout.json' with {type:'json'}

// A blanket in the current frame's XY plane, standing proud along +Z.
// Its facets are the shared crumple, shifted by bay and film exactly as
// lmShift in surface.wgsl, so a crease in the mesh is the same crease there.
const blanketThickness=.008
const cell=.042        // m between vertices, about a third of a facet
const filmShift={hungGold:0,hungCopper:.83,hungBlack:1.31}
export const hungHeight=(id,bay,x,y)=>crumple((x+.37*bay+filmShift[id])/tile,(y+.61*bay+filmShift[id])/tile)
function blanket(d,id,bay,[x0,x1],[y0,y1],z,{seed=bay,relief=1,ragged=.03,lift=.016}={}){
  const cols=Math.round((x1-x0)/cell),rows=Math.round((y1-y0)/cell)
  const jag=(t,k)=>.5*Math.sin(t*23.1+seed*1.7+k)+.3*Math.sin(t*61.7+seed*2.9+3*k)+.2*Math.sin(t*139+seed+k)
  const w=x1-x0,h=y1-y0
  // An edge may wander less than half a cell, or the sheet would cross itself.
  const dx=Math.min(.4*ragged,.4*w/cols),dy=Math.min(ragged,.4*h/rows)
  const grid=arc(rows,v=>arc(cols,u=>{
    const x=x0+w*u+(u===0||u===1?dx*jag(v,1):0)
    const y=y0+h*v+(v===0?dy*jag(u,2):v===1?.3*dy*jag(u,4):0)
    const loose=Math.exp(-Math.min(u*w,(1-u)*w,v*h)/.07)
    return [x,y,z+relief*hungHeight(id,bay,x,y)+lift*loose*(.6+.4*jag(u+v,5))]
  }))
  // Thinner than this and the two skins of a sharply folded sheet meet.
  d.sheet(id,grid,blanketThickness)
}

export function flightDeck(d){
  // Removable shields run from the lower decks to the RCS cluster.
  // Projected vane surfaces taper at the nozzle end.
  d.circle(4,i=>{
    const panel=(v,t)=>{
      const half=.345-.252*v, x=(2*t-1)*half
      return [x,3.19+v*.961,2.525-.19*v-.35*x*x]
    }
    d.sheet(i%2?'heatShield':'titanium',arc(3,v=>arc(8,t=>panel(v,t))),.015)
    for(const k of sides){
      d.rod('aluminium',panel(0,k>0?1:0),panel(1,k>0?1:0),.011,6)
      d.rod('steel',[k*.441,3.23,2.004],panel(.88,k>0?1:0),.018,6)
      d.rod('darkMetal',[k*.619,3.019,2.188],panel(0,k>0?1:0),.022,6)
    }
    d.rod('steel',[-.367,3.181,2.489],[.367,3.181,2.489],.019,6)
  },45)
  d.circle(4,k=>{
    // RCS rail, cabling and retainers over the MLI.
    for(const i of sides){
      d.box('lmBlanket',[i*.61,3.144,2.088],[.389,.16,.322],.028)
      d.rod('gold',[.692*i,3.075,2.267],[.406*i,3.212,2.447],.031,6)
      d.rod('aluminium',[i*.63,3.21,2.133],[i*.955,3.184,2.119],.016,7)
    }
  })
  // Beams, throttle plumbing and the insulated lower bay around the engine.
  d.circle(4,i=>{
    d.box('lmBlanket',[0,1.269,1.598],[1.216,.216,.62],.043)
    d.box('copperFilm',[.33,1.154,1.621],[.568,.102,.595],.027)
    d.tube('aluminium',[[-.399,1.207,1.818],[-.399,1.124,1.562],[-.293,1.11,1.259],[-.133,1.183,.965]],.031,7)
    d.rod('darkMetal',[.692,1.23,1.992],[.428,1.087,1.079],.051)
    d.box('titanium',[-.71,1.125,1.207],[.193,.14,.241],.019)
    if(i===2){
      d.box('cream',[0,1.085,1.791],[.871,.188,.667],.031)
      for(const k of sides)d.box('iron',[k*.2,.984,1.801],[.366,.031,.455],.011,[8,0,0])
    }
  })
  // The blankets themselves, hung on each bay face. Real folds, pillows
  // between the ties and loose ragged edges give the outline its shape
  // (AS11-40-5868, 5927). No straps cross them: the diagonals in the
  // photographs are the gear struts. Quad III wears the dark blanket (5915).
  d.circle(8,i=>{
    if(i===1)blanket(d,'hungCopper',i,[-.84,.84],[1.39,1.58],2.452)
    if(i===1||i===3||i===7)return
    if(i===5){
      blanket(d,'hungBlack',i,[-.86,.86],[1.4,2.5],2.268)
      blanket(d,'hungBlack',i,[-.84,.86],[2.36,2.9],2.288,{seed:i+11})
      // The blanket stands out over a tank in a low eight-sided dome, and is
      // held by squares of amber tape (AS11-40-5922).
      d.cone('lmBlanket',[.06,1.93,2.33],.43,.3,.14,8,[90,0,0])
      for(const [x,y] of [[-.72,2.32],[-.46,2.28],[.14,2.43],[.6,2.34],[-.62,1.83],[.66,1.76],[.5,2.02],[-.5,1.52],[.2,1.48],[.63,1.5]])d.box('foil',[x,y,2.302],[.052,.034,.004],0,[0,0,x*70])
    }else{
      // Gold film on the left and copper on the right of a straight seam,
      // over a copper skirt (AS11-40-5864 behind the ladder, 5927 aft).
      const seam=[.3,0,-.28,0,.12,0,-.1][i]
      blanket(d,'hungGold',i,[-.85,seam],[1.5,2.88],2.264)
      blanket(d,'hungCopper',i,[seam-.02,.85],[1.5,2.88],2.27,{seed:i+11})
      blanket(d,'hungCopper',i,[-.86,.86],[1.38,1.7],2.288,{seed:i+23,ragged:.05})
    }
    // The top deck's black blanket hangs over the edge and droops unevenly.
    blanket(d,'hungBlack',i,[-.86,.86],[2.78,3.15],2.306,{seed:i+37,ragged:.07})
  })
  // Quad II. Both pallets ride on rails below the boom mechanisms.
  // Closing doors and lanyards are articulated separately in world/seq.ts.
  d.frame([0,0,0],135,()=>{
    d.box('iron',[0,1.83,2.123],[1.621,1.098,.028])
    d.box('lmBlanket',[0,2.711,2.267],[1.662,.772,.285],.045)
    // Black above the doors but for one square of gold film (AS11-40-5927).
    d.box('lmBlanket',[0,2.462,2.528],[1.608,.287,.394],.041,[-23,0,0])
    d.box('foil',[-.5,2.71,2.414],[.26,.36,.012],.004)
    d.box('aluminium',[0,1.288,2.477],[1.628,.056,.718],.007)
    d.box('steel',[0,2.316,2.477],[1.628,.056,.718],.007)
    d.box('gray',[0,1.799,2.485],[.027,.982,.69])
    for(const k of sides){
      d.box('foil',[k*.79,1.804,2.492],[.084,1.084,.726],.01)
      d.box('gold',[k*.797,1.798,2.836],[.072,1.063,.071],.012)
      d.rod('aluminium',[k*.753,1.282,2.843],[k*.753,2.311,2.843],.019,8)
      d.cyl('steel',[k*.751,2.167,2.835],.031,.088,10,[0,0,90])
      d.box('iron',[k*.780,1.372,2.857],[.094,.128,.041],.009)
      for(const s of sides){
        const x=k*.378+s*.293
        d.box('aluminium',[x,1.324,2.488],[.058,.028,.694])
        d.box('steel',[x,1.337,2.489],[.028,.012,.67])
        d.box('dark',[x,2.245,2.471],[.04,.114,.619])
        d.rod('steel',[x,2.195,2.656],[k*.376,2.096,2.72],.017)
        d.cyl('gold',[x,2.218,2.771],.03,.067,10,[90,0,0])
      }
      d.box('chalk',[k*.375,2.183,2.475],[.096,.089,.639],.008)
      d.rod('steel',[k*.378,2.104,2.205],[k*.378,2.104,2.748],.024,10)
      d.cyl('aluminium',[k*.378,2.11,2.75],.048,.135,10,[0,0,90])
      d.cyl('iron',[k*.378,2.059,2.728],.022,.082,10)
      d.box('darkMetal',[k*.385,1.262,2.521],[.517,.089,.483],.017)
    }
  })
}

// Thruster quad dress, in the frame of the shared cluster. Crinkled silver
// film wraps the body and each chamber, and every bell has a rolled lip
// (AS11-44-6642, AS11-40-5922). The command ship's quads stay bare.
export function quadWrap(d){
  d.box('silverFoil',[0,0,-.035],[.455,.385,.27],.06)
  d.box('silverFoil',[0,0,.2],[.2,.2,.1],.03)
  for(const k of sides){
    d.rod('silverFoil',[0,.15*k,.092],[0,.3*k,.101],.062,10)
    d.rod('silverFoil',[k*.15,0,.139],[k*.31,0,.214],.058,10)
    d.ring('darkMetal',[0,.452*k,.11],.114,.007,16,5)
    d.ring('darkMetal',[k*.49,0,.292],.107,.007,16,5,[0,0,90])
  }
  // Two tubular trusses carry the quad off the cabin.
  for(const y of sides)d.rod('aluminium',[.09,y*.13,-.17],[-.12,y*.3,-.52],.016,6)
}

export function ascentFinish(d){
  // S-band steerable dish: yoke, feed cable and its run to the aft bay.
  d.box('darkMetal',[1.83,6.173,-.56],[.11,.09,.16],.02)
  // Both leads drop under the booms: the service engine bell stands over
  // the roof inside 1.3 m at launch, and nothing may cross its lip.
  d.tube('insulation',[[1.78,6.12,-.6],[1.35,5.9,-.52],[1,5.78,-.45],[.96,5.7,-.9]],.013,6)
  // VHF and EVA aerial bases, with their coaxial leads under the roof blanket.
  for(const [x,z] of [[-1.63,-.601],[.046,1.401]]){
    d.cyl('darkMetal',[x,x<0?6.13:6.56,z],.03,.05,10)
    d.ring('aluminium',[x,x<0?6.155:6.585,z],.03,.005,10,4)
  }
  d.tube('insulation',[[-1.6,6.11,-.6],[-1.3,5.9,-.55],[-.97,5.8,-.5],[-.96,5.72,-.9]],.011,6)
  // Panel seams, flash tape and fasteners on the side tank shrouds.
  for(const k of sides){
    d.frame([k*1.533,4.39,0],[90,0,0],()=>{
      d.circle(8,i=>{
        d.rod('aluminium',[0,-1.252,.831],[0,-.036,.831],.013,6)
        d.rod('steel',[0,-.06,.83],[0,.165,.473],.013,6)
        for(const y of [-1.142,-.634,-.135])d.cyl('titanium',[0,y,.846],.016,.013,6,[90,0,0])
        if(i%2===0)d.box('black',[0,-.297,.847],[.041,.078,.012])
      })
      d.ring('darkMetal',[0,-.634,0],.838,.012,8,4)
      d.ring('steel',[0,.149,0],.473,.016,8,5)
      d.circle(4,()=>d.rod('aluminium',[0,.173,0],[0,.173,.451],.012,5),45)
    })
    d.tube('aluminium',[[k*.396,3.359,1.636],[k*.878,3.483,1.658],[k*1.277,4.466,1.708],[k*1.161,4.739,1.705]],.023)
    d.tube('insulation',[[k*.446,3.362,1.699],[k*.705,3.605,1.711],[k*.789,3.985,1.726],[k*.997,4.37,1.732]],.029)
    d.box('titanium',[k*.451,4.916,1.835],[.072,.091,.056],.008)
    d.rod('foil',[k*1.354,5.343,1.797],[k*1.211,5.717,1.797],.018)
    d.rod('titanium',[k*.473,5.869,1.836],[k*1.084,5.708,1.839],.014)
    // The blanket roll lies on the front face under the sill, below 65°.
    d.rod('insulation',[k*.52,4.42,1.705],[k*1.25,4.52,1.705],.04)
    // Aft equipment bay edges.
    for(const [x,h] of [[.273,1.93],[.756,1.93],[1.206,1.35]]){
      d.box('gray',[k*x,4.039+.5*h,-2.0125],[.018,h,.003])
      for(let j=0;j<5;j++)d.cyl('steel',[k*x,4.116+j*h*.214,-2.013],.006,.006,6,[90,0,0])
    }
    // Silver tape over the seams, and crinkled silver film round the edge of
    // the bay (AS11-44-6584, AS11-40-5922).
    d.box('gray',[k*.5,5.34,-2.013],[.86,.022,.003])
    d.box('silverFoil',[k*1.592,4.73,-1.6],[.012,1.2,.34],.004)
    d.box('silverFoil',[k*1.285,5.77,-1.6],[.014,.98,.34],.004,[0,0,k*36.2])
    d.tube('aluminium',[[k*1.081,5.827,.611],[k*1.139,5.662,-.376],[k*1.335,5.605,-.942],[k*1.321,5.417,-1.801]],.018,7)
    d.rod('black',[k*1.188,5.904,.373],[k*1.617,6.344,.416],.029,6)
    d.rod('aluminium',[k*1.445,6.212,.405],[k*1.742,6.477,.445],.011,5)
  }
  // Docking target on the line of Columbia's left-window sight (x -.61,
  // z .76 over there). Pale disc, black ring and a black cross with one long
  // arm, standing proud to show a tilt, as in AS11-36-5363. The 35 cm disc is
  // the largest that clears the SPS bell, which covers the roof at launch. The
  // real one was about 16 inches (Handbook 2.12.4.1.4).
  d.frame([-.61,6.188,-.76],0,()=>{
    d.cyl('gray',[0,.018,0],.174,.034,40)
    d.pipe('black',[0,.037,0],.13,.102,.006,48)
    for(const [x,z] of [[.152,0],[-.152,0],[0,.152]])d.box('black',[x,.037,z],x?[.044,.006,.014]:[.014,.006,.044])
    d.cyl('steel',[0,.085,0],.01,.11,8)
    d.box('black',[0,.142,0],[.254,.01,.019])
    d.box('black',[0,.142,.064],[.019,.01,.13])
    d.box('black',[0,.1425,0],[.044,.011,.044],0,[0,45,0])
    for(const i of [-5,-4,-3,-2,2,3,4,5])d.cyl('chalk',[i*.0235,.1475,0],.0064,.003,8)
    for(const i of [2,3,4,5])d.cyl('chalk',[0,.1475,i*.0235],.0064,.003,8)
    d.cyl('chalk',[0,.149,0],.011,.003,12)
  })
  d.ring('chrome',[0,6.169,0],.622,.019,40,6)
  d.cyl('black',[0,5.427,2.152],.156,.064,28,[90,0,0])
  d.ring('pearl',[0,5.427,2.192],.116,.022,28,6,[90,0,0])
  for(const k of sides){
    d.rod('copperFilm',[k*.344,4.929,2.14],[k*.311,6.219,2.112],.026,6)
    d.rod('aluminium',[k*.327,5.966,2.143],[k*.198,6.277,2.143],.016,5)
    d.box('lmBlanket',[k*.467,4.215,2.129],[.108,1.168,.097],.026)
    d.box('steel',[k*.4264,4.167,2.186],[.04,1.059,.041],.009)
    d.tube('aluminium',[[k*.467,3.574,2.213],[k*.487,3.594,2.312],[k*.487,4.422,2.312],[k*.477,4.517,2.18]],.022)
    // Edge trim of the hatch housing, inboard of the commander's sight line.
    d.box('foil',[k*.468,4.202,2.07],[.054,1.331,.069])
    for(let j=0;j<6;j++)d.cyl('steel',[k*.468,3.773+.133*j,2.227],.013,.032,6,[90,0,0])
  }
  d.box('iron',[0,3.676,2.143],[.916,.12,.113],.011)
  d.box('lmBlanket',[0,4.6338,2.136],[.918,.17,.092],.018)
  d.box('caution',[.311,3.681,2.204],[.193,.046,.017])
  d.cyl('navWhite',[0,3.521,2.101],.049,.065,14,[90,0,0])
}

// The forward hatch swings into the pilot's station. Leave a clear square
// 32 in on a side (LM Operations Handbook, vol. 1, section 1.2) and a real
// passage between the front ring and midstep. Closed latch and door solids
// share these LM coordinates so their locks and hinge axes stay concentric.
// "For maximum downward vision the upper part of the compartment is
// constructed to extend forward of the lower portion" (Grumman Apollo News
// Reference, LV-3), and the commander's scale reads down to a lower window
// limit of 65° (TN D-6846, fig. 31). The flight stations stand 44 in apart
// and the hatch is 32 in wide, so its housing stays inboard of both sight
// lines: nothing below the windows rises outboard of the hatch jambs.
export function pressureCabin(d){
  // Pressure shell, two cheek panels and the reinforcement behind the rim.
  d.panel('lmSkinDark',[[-1.088,5.441],[1.088,5.441],[.67,5.827],[0,6.005],[-.67,5.827]],1.604,.057)
  d.panel('lmSkin',[[-.963,3.702],[.963,3.702],[.672,3.471],[0,3.292],[-.672,3.471]],1.604,.052)
  d.box('aluminium',[0,5.18,2.058],[.65,1.16,.074],.022)
  d.box('insulation',[0,4.717,2.029],[.9,.278,.088],.025)
  d.box('insulation',[0,3.556,1.9],[1.101,.322,.355],.027)
  d.box('dark',[0,3.667,1.355],[1.53,.106,1.479],.013)
  d.box('interior',[0,3.858,.306],[1.54,.508,.111],.031)
  d.box('cabinCloth',[0,4.725,.279],[1.733,1.791,.049],.021)
  d.box('darkMetal',[0,3.714,1.843],[1.299,.024,.468])
  d.box('steel',[0,3.726,2.118],[.848,.02,.155])
  for(let j=0;j<6;j++)d.box('iron',[0,3.736,2.093+j*.018],[.778,.002,.006])
  d.box('darkMetal',[0,4.639,1.855],[.94,.08,.437])
  // LEC webbing turns over the guide just inside the upper edge.
  d.cyl('titanium',[.103,4.579,1.937],.052,.089,18,[0,0,90])
  for(const k of sides){
    d.cyl('aluminium',[.103+k*.047,4.579,1.937],.059,.009,16,[0,0,90])
    d.cyl('iron',[.103+k*.059,4.579,1.937],.016,.018,8,[0,0,90])
    d.box('titanium',[.103+k*.056,4.601,1.937],[.009,.069,.041])
  }
  d.box('iron',[0,4.577,2.136],[.855,.0564,.09])
  for(const k of sides){
    d.panel('lmSkinPale',[[k*.47,3.664],[k*.945,3.696],[k*1.181,4.007],[k*1.377,4.67],[k*.9,4.52],[k*.47,4.52]],1.604,.065)
    d.box('titanium',[k*.47,4.159,1.823],[.06,.951,.481],.012)
    d.box('insulation',[k*.485,4.149,2.08],[.07,.891,.047],.012)
    // The sealing face and latch keeper are behind the outer weather lip.
    d.box('steel',[k*.4364,4.1424,2.127],[.06,.866,.088],.006)
    d.box('rubber',[k*.434,4.1424,2.081],[.051,.845,.007])
    d.box('rubber',[0,4.1424+k*.432,2.081],[.88,.046,.007])
    d.box('interior',[k*.786,4.236,1.096],[.079,1.066,1.142],.025)
    d.tube('aluminium',[[k*.748,4.227,.916],[k*.693,4.227,.919],[k*.693,4.751,.919],[k*.748,4.751,.916]],.016)
    // Textured deck, covers and a mid-step recess for the helmet on entry.
    d.box('console',[k*.358,4.414,.318],[.657,.453,.067],.018)
    d.box('cabinCloth',[k*.459,3.979,.378],[.488,.262,.079],.033)
    for(const x of [.31,.589])d.box('webbing',[k*x,3.977,.421],[.024,.245,.011])
    for(let j=0;j<8;j++)d.box('titanium',[k*(.07+j*.083),3.719,1.33],[.004,.004,1.313])
    for(let j=0;j<4;j++){
      d.box('dark',[k*(.115+j*.151),4.456,.353],[.13,.205,.022],.008)
      d.box('chalk',[k*(.115+j*.151),4.527,.367],[.077,.009,.009])
      d.cyl('gauge',[k*(.115+j*.151),4.418,.374],.026,.036,8,[90,0,0])
      d.rod('chrome',[k*(.115+j*.151),4.306,.341],[k*(.115+j*.151),4.322,.4],.01,6)
    }
    d.tube('insulation',[[k*.694,3.931,.638],[k*.69,4.113,.656],[k*.537,4.124,.617],[k*.423,4.34,.516]],.03,6)
    d.box('lamp',[k*.586,4.565,.376],[.123,.01,.016])
    // Quick-release hinge pedestals and a stop at the fixed end of each pin.
    d.box('iron',[-.463,4.1424+k*.282,2.068],[.095,.081,.045],.008)
    for(const s of sides)d.cyl('chrome',[-.459,4.1424+k*.282+s*.057,2.034],.019,.034,9)
  }
  d.box('iron',[.452,4.168,2.078],[.067,.148,.046],.011)
  d.rod('chrome',[.444,4.116,2.044],[.444,4.224,2.044],.01,8)
}

function lunarHatch(d){
  // The rear panel is larger than the cut-out. Cabin pressure pushes this
  // panel onto the seal when the cabin is pressurised.
  d.box('aluminium',[0,4.1424,2.051],[.874,.874,.054],.018)
  d.box('steel',[0,4.1424,2.082],[.799,.799,.019],.008)
  d.box('blanket',[0,4.1424,2.103],[.738,.752,.027],.011)
  d.box('interior',[0,4.1424,2.018],[.775,.775,.017],.007)
  d.rod('darkMetal',[-.264,4.168,2.128],[.278,4.168,2.128],.017,9)
  d.cyl('aluminium',[.086,4.168,2.128],.068,.064,16,[90,0,0])
  d.cyl('steel',[.086,4.168,1.992],.059,.049,16,[90,0,0])
  for(const k of sides){
    d.cyl('chrome',[k*.226,4.362,2.12],.043,.026,12,[90,0,0])
    d.cyl('black',[k*.226,4.362,2.134],.02,.013,8,[90,0,0])
    d.box('steel',[k*.342,4.1424,2.119],[.039,.721,.03],.007)
    d.box('titanium',[0,4.1424+k*.342,2.121],[.697,.045,.021])
    d.cyl('steel',[-.459,4.1424+k*.282,2.034],.024,.071,10)
    d.box('iron',[-.408,4.1424+k*.282,2.022],[.109,.06,.027],.007)
    d.box('gray',[k*.343,4.1424,2.001],[.036,.679,.026])
    for(let j=0;j<5;j++)d.cyl('iron',[k*.342,3.86+j*.143,2.136],.009,.012,6,[90,0,0])
  }
  d.box('black',[0,3.992,2.121],[.233,.105,.013])
  d.box('chalk',[0,3.992,2.13],[.192,.026,.006])
  d.box('red',[.209,3.911,2.121],[.118,.061,.014])
}
function lunarLatch(d){
  // Inside and outside handles on one common camshaft.
  d.cyl('chrome',[.086,4.168,2.064],.027,.23,12,[90,0,0])
  for(const z of [1.96,2.175]){
    d.rod('iron',[.086,4.168,z],[.313,4.241,z],.022,9)
    d.rod('red',[.209,4.208,z],[.306,4.239,z],.025,9)
    d.cyl('aluminium',[.086,4.168,z],.041,.024,12,[90,0,0])
    d.cyl('darkMetal',[.086,4.168,z],.022,.03,6,[90,0,0])
  }
  d.rod('iron',[.086,4.168,1.991],[.401,4.168,1.991],.016,8)
  d.rod('titanium',[.401,4.168,1.991],[.444,4.168,2.029],.016,8)
}
function lecHook(d){
  // Gated snap hook. Origin at the closed SRC carrying handle.
  d.tube('chrome',[[-.024,.032,0],[-.026,-.001,0],[-.017,-.016,0],[.004,-.022,0],[.02,-.013,0],[.024,.023,0],[.007,.052,0],[.007,.081,0]],.005,8)
  d.rod('iron',[-.023,.022,0],[.006,.063,0],.004,7)
  d.cyl('brass',[.007,.068,0],.012,.021,8)
  d.ring('aluminium',[.007,.093,0],.018,.005,14,6,[90,0,0])
}
// The lower cockpit face seen by a crew member crouched on the deck.
// Preserve the panel's original millimetre coordinates and artwork atlas.
// The full cabin renderer takes over after repressurisation.
function lunarPanels(d){
  const z=layout.faceZ
  for(const [x,y,w,h] of [[0,-.047,.684,.443],[0,-.307,.698,.078],[0,-.45,.774,.214],[-.558,-.604,.33,.147],[.558,-.604,.33,.147]]){
    d.box('rubber',[x,y,z-.011],[w+.011,h+.008,.023],.003)
    d.box('lmFace',[x,y,z+.005],[w,h,.009],.003)
    for(const k of sides)for(const s of sides)d.cyl('steel',[x+k*(w/2-.009),y+s*(h/2-.009),z+.012],.004,.006,7,[90,0,0])
  }
  for(const [x,y,spacing,row,type] of layout.switches){
    const names=row.split('|')
    names.forEach((_,i)=>{
      const u=(x+spacing*(i-(names.length-1)/2))/1000,v=y/1000
      if(type==='selector'){
        d.cyl('iron',[u,v,z+.016],.013,.016,10,[90,0,0])
        d.box('cream',[u,v,z+.024],[.004,.012,.003])
      }else{
        d.cyl('titanium',[u,v,z+.012],.007,.008,8,[90,0,0])
        d.rod('steel',[u,v,z+.013],[u,v+(i%3?.008:-.008),z+.028],.003,6)
        if(type==='guard')d.box('darkMetal',[u-.01,v,z+.018],[.003,.027,.023])
      }
    })
  }
  for(const [x,y] of layout.fdai){
    d.ring('steel',[x/1000,y/1000,z+.015],.052,.006,22,6,[90,0,0])
    d.cyl('glass',[x/1000,y/1000,z+.012],.05,.008,22,[90,0,0])
  }
  d.box('black',[0,-.45,z+.013],[.163,.195,.006])
  d.box('lmFace',[0,-.45,z+.017],[.156,.187,.003])
}
export const lunarDetails={lunarHatch,lunarLatch,lecHook,lunarPanels}
