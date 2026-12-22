import {M,V} from '../gpu/geometry.ts'
import {assemble,boxMass,rodMass} from './handLoad.ts'
import {drum,tubeBetween,block} from './contactGeometry.ts'
import {pistol,hoodRadius} from '../data/alscc.ts'

export const stereoParts=[
  drum(hoodRadius,.115,M(0,.115)),
  drum(.027,.199,M(-.094,.232,-.045)),
  drum(.018,.141,M(-.094,.568,-.045)),
  tubeBetween(V(pistol.left,pistol.y,pistol.z),V(pistol.right,pistol.y,pistol.z),pistol.radius)
]
// During a pull the cover is a sleeve. A convex cylinder here
// would eject the cassette as soon as the cap came off.
const shroud=Array.from({length:12},(_,i)=>{
  const a=i*Math.PI/6
  return block(.0205,.079,.0025,M().makeRotationY(a).multiply(M(0,.08,.074)))
})
export const capParts=[...shroud,drum(.077,.0035,M(0,.16)),
  ...[-1,1].map(k=>tubeBetween(V(k*.042,.16),V(k*.042,.206),.007)),
  tubeBetween(V(-.035,.215),V(.035,.215),.007)]
// Apollo 11 LM stowage list, 10.8 lb camera and 0.5 lb film.
// The masses within the housing and the cover weight are estimates.
// https://www.nasa.gov/wp-content/uploads/static/history/alsj/WOTM/WOTM-ImageryWeights.html
export const cassetteMass=.227,coverMass=.313
export const bare=assemble(rodMass(3.51,.231,V(0,.155),.075),rodMass(.812,.68,V(-.094,.305,-.045),.025),
  boxMass(.264,.195,.05,.049,V(0,.725,-.045)))
export const loaded=assemble(bare,rodMass(cassetteMass,.055,V(.011,.263,.009),.026))
export const closed=assemble(loaded,rodMass(coverMass,.162,V(0,.322),.076))
export const full=[...stereoParts,drum(.077,.081,M(0,.312)),
  ...capParts.slice(13).map(f=>({...f,at:M(0,.231).multiply(f.at)}))]
export const gripBar={axis:V(1),radius:pistol.radius}
export const loop={point:V(0,.063),axis:V(1),radius:.004,half:0,span:.014}
export const barrel={point:V(0,-.012),axis:V(0,1),radius:.024,half:0}
export const spool={name:'stereo film',mass:boxMass(cassetteMass,.052,.057,.052),rolling:4.7,parts:[
  drum(.026,.0285),block(.008,.02,.0095,M(.022,-.002)),
  drum(.016,.006,M(0,.035)),tubeBetween(V(-.014,.063),V(.014,.063),.003),
  ...[-1,1].map(k=>tubeBetween(V(k*.014,.035),V(k*.014,.063),.003))
]}
export const cover={name:'stereo cover',mass:rodMass(coverMass,.162,V(0,.091),.076),rolling:3.4,parts:capParts}
export const cutterParts=[drum(.009,.032),tubeBetween(V(0,.032),V(.026,.032),.005),tubeBetween(V(.026,.032),V(.026,.057),.007)]
export const catchParts=[tubeBetween(V(0,-.019),V(),.005),tubeBetween(V(),V(.063),.005)]
