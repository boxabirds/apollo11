// Block II probe, drogue and docking collar, CSM News Reference pp. 87–90.
// Collar faces are the hard-dock planes. Pressurisation and latches are
// independent of the sliding inner cylinder (10 inches of travel).
import g from '../src/data/spacecraft.json' with {type:'json'}
import {sides} from './kit.mjs'
const c=g.commandRing,l=g.landerRing,t=c+g.probeLength
function collar(d,y,r,lm){
  d.pipe('darkMetal',[0,y-.175,0],r-.013,r-.073,.235,96)
  d.pipe('aluminium',[0,y-.081,0],r,r-.078,.143,112)
  d.ring('darkMetal',[0,y-.018,0],r-.046,.018,112,9)
  d.ring('chrome',[0,y-.01,0],r-.018,.009,112,8)
  d.band('rubber',y-.009,.009,r-.002,112)
  d.band('titanium',y-.03,.019,r+.004,112)
  d.band('chrome',y-.041,.005,r+.002,112)
  d.band('steel',y-.141,.014,r+.003,112)
  d.band('aluminium',y-.172,.019,r-.003,112)
  d.circle(36,()=>{
    d.cyl('iron',[0,y-.09,r+.001],.012,.005,12,[90,0,0])
    d.cyl('chrome',[0,y-.09,r+.006],.009,.007,6,[90,0,0])
    d.cyl('darkMetal',[0,y-.09,r+.01],.004,.002,6,[90,0,0])
  })
  d.circle(12,i=>{
    d.box(lm?'iron':'aluminium',[0,y-.072,r],[.073,.101,.073],.012)
    d.box('steel',[0,y-.074,r+.036],[.059,.049,.006],.002)
    d.box('darkMetal',[0,y-.074,r+.039],[.029,.03,.004],.001)
    d.cyl('chrome',[0,y-.074,r+.042],.011,.009,8,[90,0,0])
    for(const k of sides)d.cyl('iron',[k*.019,y-.038,r+.036],.005,.006,6,[90,0,0])
    d.cyl('brass',[0,y-.019,r-.047],.012,.028,8)
    if(lm){
      d.box('chrome',[0,y-.122,r+.027],[.083,.034,.063],.005)
      d.rod('titanium',[-.047,y-.122,r+.056],[.047,y-.122,r+.056],.009,10)
    }else{
      d.box('titanium',[0,y-.079,r-.111],[.089,.119,.089],.012)
      d.box('iron',[0,y-.019,r-.117],[.093,.031,.103])
      d.rod('chrome',[-.055,y-.044,r-.147],[.055,y-.044,r-.147],.016,8)
    }
    if(i%3===0)d.box('black',[0,y-.152,r+.023],[.067,.053,.033])
  },15)
}
function releaseRing(d){
  collar(d,c,.57,false)
  d.pipe('aluminium',[0,c-.285,0],.534,.488,.194,56)
  d.ring('iron',[0,c-.379,0],.515,.019,56,6)
}
// Dismantled probe and drogue are stowed in Eagle before jettison.
// The pressure hatch and the severed end of the CM tunnel stay with the CM.
function forwardHatch(d){
  d.cyl('darkMetal',[0,2.91,0],.535,.088,64)
  d.pipe('titanium',[0,2.975,0],.551,.481,.09,64)
  d.ring('steel',[0,3.016,0],.531,.012,64,6)
  d.cyl('aluminium',[0,2.949,0],.458,.019,48)
  d.ring('iron',[0,2.958,0],.439,.008,48,6)
  d.circle(12,()=>{
    d.cyl('chrome',[0,3.022,.498],.009,.022,6)
    d.box('steel',[0,2.969,.374],[.042,.023,.139],.005)
    d.cyl('darkMetal',[0,2.981,.371],.011,.016,8)
  },15)
  d.cyl('iron',[0,2.965,0],.152,.038,32)
  d.cyl('steel',[0,2.989,0],.098,.035,32)
  d.rod('chrome',[-.167,3.002,0],[.167,3.002,0],.021,10)
}
function ringAssembly(d){
  releaseRing(d)
  d.cyl('iron',[0,c-.225,0],.508,.047,40)
  d.cyl('darkMetal',[0,c-.196,0],.357,.022,36)
  d.pipe('chrome',[0,c-.106,0],.117,.08,.25,28)
  d.cyl('titanium',[0,c+.091,0],.106,.216,20)
  d.cyl('iron',[0,c+.176,0],.124,.058,24)
  d.circle(3,()=>{
    d.rod('iron',[0,c-.096,.089],[0,c-.035,.48],.051,10)
    d.rod('aluminium',[0,c+.138,.064],[0,c-.026,.401],.035,8)
    d.rod('steel',[0,c+.065,.115],[0,c+.031,.434],.021,8)
    d.cyl('steel',[0,c-.009,.385],.062,.118,10,[0,0,90])
    d.rod('iron',[0,c-.066,.282],[0,c+.108,.155],.033)
    d.rod('brass',[.061,c+.014,.389],[.123,c+.002,.39],.018)
    for(const k of sides)d.rod('titanium',[k*.078,c+.122,.052],[k*.04,c-.072,.361],.014,6)
  })
}
function probe(d){
  d.cyl('chrome',[0,t-.429,0],.068,.663,48)
  d.band('titanium',t-.244,.11,.07,36)
  for(const z of [.111,.182,.204,.295,.324])
    d.ring('aluminium',[0,t-z,0],.071,.005,36,6)
  d.cyl('iron',[0,t-.142,0],.082,.089,18)
  d.cone('steel',[0,t-.089,0],.084,.116,.062,20)
  d.cone('darkMetal',[0,t-.034,0],.118,.033,.077,24)
  d.circle(3,()=>{
    d.box('iron',[0,t-.08,.105],[.035,.06,.062],.007)
    d.rod('aluminium',[0,t-.103,.121],[0,t-.047,.113],.014,6)
    d.cyl('brass',[0,t-.044,.099],.013,.052,6,[0,0,90])
  })
}
function pitchArms(d){
  d.circle(3,()=>{
    d.rod('steel',[0,c+.014,.398],[0,t-.113,.082],.027,9)
    d.rod('chrome',[0,c+.046,.381],[0,c+.218,.288],.042)
    d.rod('iron',[0,t-.271,.167],[0,t-.117,.091],.035,8)
    d.cyl('iron',[0,t-.132,.093],.035,.099,10,[0,0,90])
    d.rod('titanium',[0,c+.081,.107],[0,c+.362,.222],.023,7)
    d.cyl('chrome',[0,t-.132,.093],.018,.106,8,[0,0,90])
    for(const k of sides){
      d.cyl('aluminium',[k*.057,t-.132,.093],.012,.011,6,[0,0,90])
      d.rod('steel',[k*.021,c+.229,.28],[k*.021,t-.178,.118],.009,7)
    }
  })
}
function stowed(d){
  collar(d,l,.563,true)
  d.cyl('darkMetal',[0,l-.234,0],.498,.064,48)
  d.ring('aluminium',[0,l-.185,0],.419,.021,40,5)
  d.cyl('aluminium',[0,l-.196,0],.337,.022,40)
  d.circle(6,()=>d.box('steel',[0,l-.176,.319],[.067,.048,.168],.011))
}
function drogue(d){
  collar(d,l,.563,true)
  const throat=l-g.probeLength+g.extension
  d.lathe('titanium',[[.061,throat],[.116,throat+.087],[.468,l-.013],[.485,l-.036],[.126,throat+.067],[.073,throat-.028],[.061,throat]],56)
  d.ring('aluminium',[0,throat+.088,0],.118,.012,24,5)
  d.pipe('black',[0,throat,0],.11,.064,.088,24)
  d.cyl('iron',[0,throat-.092,0],.26,.024,24)
  for(const r of [.341,.421])d.ring('darkMetal',[0,l-.019-(.468-r)*1.04,0],r,.007,44,5)
  d.circle(3,i=>{
    d.box(i===0?'chalk':'dark',[0,l-.029,.536],[.047,.052,.062])
    d.cyl('iron',[0,l-.024,.531],.011,.025,6)
  })
}
export const docking={ringAssembly,probe,pitchArms,drogue,stowed,forwardHatch,releaseRing}
