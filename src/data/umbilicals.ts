import {Vector3, CatmullRomCurve3} from 'three'

// Dimensions in metres, in the solver's chest frame. Use the same
// centreline for the Sculta thermal jackets and arm contact checks.
function run(points:number[][],radius:number){
  let controls=points.map(([x,y,z])=>new Vector3(x,y,z))
  // Two corner cuts relax the tight bends before sweeping the
  // cross sections. Preserve the attachment points at the couplings.
  for(let pass=0;pass<2;pass++){
    const pts=controls
    controls=[pts[0],...pts.slice(1).flatMap((b,i)=>[.25,.75].map(t=>pts[i].clone().lerp(b,t))),pts[pts.length-1]]
  }
  const path=new CatmullRomCurve3(controls)
  return {path,radius}
}
// Flown Apollo 11 A7L. From top to bottom the wearer's right column
// has comms, OPS inlet and purge valve. His left carries the water
// connector above PLSS inlet and return. Mounting centres are estimated
// from the ALSJ photographs. +X is the wearer's left.
export const ports={
  electrical:[-.056,.299,.175],water:[.056,.299,.175],
  emergency:[-.096,.218,.184],inlet:[.096,.218,.184],
  purge:[-.096,.142,.169],return:[.096,.142,.169]
} as const
// Collins never left the cabin. His suit had one set of gas connectors, on his right below the
// comms, and no water connector (NASA TN D-8093, p. 10 and figs. 12 and 13; NASA image 6900550).
// They are an ordinary inlet and outlet, where the other two men have the OPS inlet and purge valve.
export const cabinSuitPorts={electrical:ports.electrical,inlet:ports.emergency,return:ports.purge} as const
/** Where the couch hoses go in, supply and return. */
export const cabinGas=(cabinSuit:boolean)=>cabinSuit?[cabinSuitPorts.inlet,cabinSuitPorts.return]:[ports.inlet,ports.return]
export function suitHoses(){
  const from=(port:keyof typeof ports,len:number)=>{
    const [x,y,z]=ports[port]
    return [x,y,z+len]
  }
  return [
    // OPS oxygen passes up the right side of the main pack.
    run([from('emergency',.045),[-.117,.205,.242],[-.156,.174,.209],
      [-.208,.133,.16],[-.25,.108,.081],[-.255,.141,-.076],
      [-.262,.236,-.173],[-.25,.423,-.225],[-.25,.69,-.215],[-.21,.777,-.237]],.016),
    // The smaller electrical lead joins the trunk below the control unit.
    run([from('electrical',.041),[-.05,.286,.241],[-.029,.258,.254],[.015,.244,.258]],.009),
    run([from('inlet',.045),[.107,.202,.247],[.168,.153,.206],
      [.229,.111,.142],[.253,.106,.04],[.248,.144,-.126],[.243,.234,-.193],[.218,.269,-.211]],.022),
    run([from('return',.043),[.127,.116,.238],[.173,.095,.204],
      [.224,.057,.122],[.252,.053,.018],[.253,.096,-.146],[.245,.153,-.194],[.216,.194,-.216]],.022),
    // Electrical umbilical under the box, with the OPS actuator cable
    // passing up to the emergency supply over the right shoulder.
    run([[.022,.348,.242],[.014,.286,.256],[.018,.204,.254],[.063,.131,.278],[.16,.093,.266],
      [.221,.081,.212],[.273,.055,.114],[.295,.07,-.012],[.294,.151,-.122],[.293,.261,-.18],[.274,.37,-.226],[.218,.41,-.246]],.012),
    run([[-.095,.474,.25],[-.099,.513,.206],[-.121,.562,.155],[-.17,.613,.10],
      [-.204,.610,.017],[-.203,.629,-.110],[-.194,.693,-.124],[-.182,.758,-.17]],.009),
    run([from('water',.04),[.067,.279,.242],[.128,.263,.216],[.157,.246,.211],[.182,.2,.21],
      [.21,.174,.192],[.242,.161,.137],[.246,.143,.019],[.26,.236,-.137],[.235,.342,-.218]],.014)
  ]
}
