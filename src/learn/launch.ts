import {settlingThrust} from '../flight/launchPropulsion.ts'
import settling from '../data/settling.json'
import {EARTH,speed} from '../flight/dynamics.ts'
import {launchAir,padPressure} from '../flight/launchAir.ts'
import {launchWind} from '../flight/launchWind.ts'
import {combustion,launchTanks} from '../flight/launchExhaust.ts'
import {launchCells} from '../flight/launchPower.ts'
import {DEG,G0} from '../flight/math.ts'
import {ESCAPE,RELEASE,RING,SECO,SEP1,SEP2,TLI,TLI_END,stack} from '../flight/saturn.ts'
import {between,hatchDistance,type State} from '../flight/state.ts'
import type {Frame} from '../gpu/geometry.ts'
import type {Hit} from '../gpu/picker.ts'
import type {Library,Photo,Reference} from './types.ts'

const pieces:Record<string,string>={
  first:'s-ic',f1:'f-1',interstage:'interstage',second:'s-ii',j2:'j-2',third:'s-ivb',
  escape:'escape-tower',openTower:'escape-tower',boostMasks:'command-windows',petal:'adapter',
  padYard:'pad-39a',capeLand:'pad-39a',capeRoads:'pad-39a',capePlants:'pad-39a',assembly:'mobile-launcher',
  bay:'launch-tower',entryBay:'launch-tower',base:'launch-tower',crane:'launch-tower',
  umbilical:'umbilicals',access:'access-arm',accessBay:'access-arm',fixture:'access-arm',
  serviceBox:'access-arm',whiteRoom:'white-room',groundCollar:'white-room'
}
const signs:Record<number,string>={
  42:'access-arm',43:'white-room',44:'ground-pressure',45:'access-arm',46:'access-arm',47:'access-arm',
  48:'intercom',50:'pad-39a',51:'white-room',54:'launch-tower'
}
// These meshes are constructed about a common origin on the launcher deck.
// Picking in original model space keeps the same target when a stage rotates.
export function launchTopic(hit:Hit,frame:Frame):string|undefined{
  if(hit.kind===-102||hit.kind===-103)return 'plume'
  const id=hit.id||frame.names[hit.index]
  const [x,y,z]=hit.local
  if(hit.kind===-107||id==='ullageCase'||id==='interstage'&&Math.hypot(x,z)>5.12)return 'ullage'
  if(id==='first'&&y<10.65&&Math.hypot(x,z)>5.6)return 'fins'
  if(id==='second'&&y>=66.83)return 's-ii-interstage'
  if(id==='third'&&y>=84.66)return y>85.61?'adapter':'instrument-unit'
  if(id==='dialFace')return 'countdown'
  if(id==='gaugeFace')return 'ground-pressure'
  if(id==='whiteRoom'){
    // Both panels and their toggles, coloured lenses and ports are
    // modelled inside the room mesh. The printed dial faces are separate.
    const panelX=z>0?-15.577:-14.28,panelZ=z>0?1.684:-1.711
    if(Math.abs(x-panelX)<.467&&Math.abs(z-panelZ)<.39&&y>1.19&&y<2.24)return 'ground-pressure'
    if(Math.hypot(y-2.165,z+1.578)<.228&&Math.abs(x+16.422)<.08)return 'countdown'
  }
  if(id==='placard')return signs[hit.variant]
  if(id==='deck'){
    if(y>0&&Math.abs(Math.hypot(x,z)-7.1)<2.7){
      const angle=Math.atan2(x,z)/DEG
      if(Math.abs(Math.abs(angle)%90-45)<18)return 'hold-down'
      if([20,157,-110].some(a=>Math.abs(angle-a)<11))return 'umbilicals'
    }
    return 'mobile-launcher'
  }
  if(id==='pad'){
    if(Math.hypot(x-256,z-373)<30)return 'liquid-hydrogen'
    if(Math.hypot(x-264,z+404)<30)return 'liquid-oxygen'
    if(Math.abs(x)<=136&&Math.abs(z)<9.3&&y<=-7.7)return 'flame-trench'
    if(x< -60.5&&Math.abs(z)<28&&y< -14)return 'crawler'
    return 'pad-39a'
  }
  return pieces[id]
}

// Use the same boundary as the 3D stack. Keep both illustrations available
// when the player has picked a detached interstage or arrived via the index.
export function stagingPlate(slug:string,s?:State){
  return slug==='s-ii-interstage'||(slug==='s-ivb'&&s&&s.time>=SEP2)?1:0
}

type Reading=[string,string]
const kg=(n:number)=>Math.round(n).toLocaleString('en-US')+' kg'
const massFlow=(n:number)=>n.toFixed(1)+' kg/s'
const amps=(n:number)=>n.toFixed(1)+' A'
const charge=(n:number)=>n.toFixed(2)+' Ah'
const name=['','S-IC','S-II','S-IVB']
export function launchReadings(slug:string,s:State):Reading[]{
  if(!between(s.phase,'arm','separate')||!Object.hasOwn(launch,slug))return []
  // The last physics sample is midpoint data. Sample analytic inventories at
  // this clock boundary, including frame-zero starts, coast and cutoff.
  const t=s.time,h=Math.max(0,s.orbit.r-EARTH.radius)
  const air=launchAir(h),v=stack(t,air.p),e=s.telemetry
  const stage=name[v.stage],fired=v.flow>0
  const time:Reading=['Flight clock',(t<0?'T−':'T+')+Math.abs(t).toFixed(1)+' s']
  const altitude:Reading=['Altitude',(h/1000).toFixed(2)+' km']
  const thrust:Reading=['Stack thrust',(v.thrust/1000).toFixed(1)+' kN']
  const inventory:Reading=['Stack mass',kg(v.mass)]
  const q:Reading=['Dynamic pressure',(e.q/1000).toFixed(2)+' kPa']
  const chemistry=combustion(t,v.flow)
  const ratio:Reading=['O/F by mass',fired?chemistry.ratio.toFixed(3)+' ∶ 1':'No flow']
  const flow:Reading=['Engine flow',massFlow(v.flow)]
  switch(slug){
    case 'access-arm':case 'white-room':case 'launch-tower':
      return s.phase==='arm'?[['To hatch',(hatchDistance-s.armPosition).toFixed(2)+' m'],['Level','320 ft'],time]:[]
    case 'ground-pressure':
      return [['Ambient at pad',(padPressure/6894.757).toFixed(2)+' psia'],['Gauge zero','0 psig']]
    case 'countdown':case 'umbilicals':case 'hold-down':case 'mobile-launcher':case 'flame-trench':case 'pad-39a':
      if(t>20)return []
      return [time,['Hold-downs',t<RELEASE?'Engaged':'Released'],thrust,['Thrust / weight',(v.thrust/(v.mass*G0)).toFixed(3)]]
    case 'launch-weather':{
      if(h>=80000)return []
      const w=launchWind(h)
      return [['Temperature',air.t.toFixed(1)+' K'],['Pressure',(air.p/1000).toFixed(2)+' kPa'],
        ['Tailwind',w.along.toFixed(2)+' m/s'],['Crosswind',w.cross.toFixed(2)+' m/s']]
    }
    case 'sound-barrier':case 'max-q':case 'fins':
      if(h>=80000||slug==='fins'&&t>=SEP1)return []
      return [['Mach number',e.mach.toFixed(3)],['Sound speed',air.sound.toFixed(1)+' m/s'],q,['Air density',air.rho.toPrecision(4)+' kg/m³']]
    case 'saturn-v':return [time,inventory,thrust,altitude]
    case 's-ii-interstage':return [time,['Flared sleeve',t<SEP2?'Around J-2':'Gone with S-II'],['Third-stage J-2',t<SEP2?'Enclosed':'Exposed']]
    case 's-ic':case 's-ii':case 's-ivb':{
      const i=['','s-ic','s-ii','s-ivb'].indexOf(slug)
      if(i<v.stage)return []
      const tanks=launchTanks(Math.max(t,[t,t,SEP1,SEP2][i]))
      const after=i===3&&t>=TLI_END
      return [[after?'Oxygen after burn':'Oxygen in tanks',kg(tanks.oxygen)],
        [i===1?'RP-1 in tanks':after?'Hydrogen after burn':'Hydrogen in tanks',kg(tanks.fuel)],
        ['Outside budget',kg(tanks.residual)],['Engines firing',String(i===v.stage?v.count:0)],
        ...(i===3&&s.phase==='park'?[['Est. boiloff',kg(14382-tanks.fuel)] as Reading]:[]),
        ...(i===3?[['Flared sleeve',t<SEP2?'Around J-2':'Gone with S-II'] as Reading]:[])]
    }
    case 'f-1':case 'j-2':case 'propulsion':case 'plume':
      if(slug==='f-1'&&v.stage!==1||slug==='j-2'&&v.stage===1)return []
      return [['Active stage',stage],thrust,flow,ratio]
    case 'liquid-oxygen':case 'kerosene':case 'liquid-hydrogen':
      if(slug==='kerosene'&&v.stage!==1||slug==='liquid-hydrogen'&&v.stage===1)return []
      return [['Stage',stage],['Oxygen flow',massFlow(chemistry.oxygen)],
        [v.stage===1?'RP-1 flow':'Hydrogen flow',massFlow(chemistry.fuel)],ratio]
    case 'launch-power':{
      const cell=(v.stage===1?launchCells.one.operations:v.stage===2?launchCells.two.main:launchCells.three.forward1)(t)
      return [['Battery',stage+['',' operations',' main',' forward 1'][v.stage]],
        ['Load estimate',amps(cell.current)],['Charge used',charge(cell.used)],['Charge left',charge(cell.remaining)]]
    }
    case 'instrument-unit':return [time,['6D10 used, est.',charge(launchCells.unit.d10(t).used)],
      ['6D30 used, est.',charge(launchCells.unit.d30(t).used)],['6D40 used, est.',charge(launchCells.unit.d40(t).used)]]
    case 'ullage':return [time,['Axial force',(settlingThrust(t)/1000).toFixed(1)+' kN'],
      ['Four on S-II',t<RING?'Attached':'Gone with ring'],['Two on S-IVB',t<settling.skirt.release?'Attached':'Released']]
    case 'interstage':case 'escape-tower':case 'staging':
      return [time,['Stage',stage],['Interstage',t<RING?'Attached':'Released'],['Escape tower',t<ESCAPE?'Attached':'Released']]
    case 'park-insertion':return t<TLI?[altitude,['Inertial speed',speed(s.orbit).toFixed(1)+' m/s'],['Climb rate',s.orbit.u.toFixed(1)+' m/s']]:[]
    case 'guidance':case 'gravity-turn':
      return t<SECO?[altitude,['Pitch',e.pitch.toFixed(2)+'°'],['Climb rate',s.orbit.u.toFixed(1)+' m/s'],['Apparent load',e.g.toFixed(2)+' g']]:[]
    default:return []
  }
}

const t=String.raw
const cite=(label:string,url:string):Reference=>({label,url})
const history='https://www.nasa.gov/wp-content/uploads/static/history/'
const report=(part:string,page:number)=>cite('AS-506 flight evaluation, '+part,
  'https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf#page='+page)
const kit=(part:string,page:number)=>cite('Apollo 11 press kit, '+part,
  'https://science.nasa.gov/wp-content/uploads/2023/09/Apollo_11.pdf#page='+page)
const manual=(part:string,page:number)=>cite('SA-507 flight manual, '+part,
  'https://apollojournals.org/afj/ap12fj/pdf/a12_sa507-flightmanual.pdf#page='+page)
const glenn=(part:string,slug:string)=>cite('NASA Glenn, '+part,
  'https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/'+slug+'/')
const photo=(id:string,caption:string):Photo=>{
  const nasa=/^\d{7}$/.test(id)
  return {file:'launch-'+id.toLowerCase()+'.jpg',caption,
    credit:nasa?'NASA Marshall Space Flight Center · '+id:'NASA · '+(/^\d{5}$/.test(id)?'S69-':'')+id,
    url:nasa?'https://images.nasa.gov/details/'+id:history+'ap11ann/kippsphotos/'+id+'.jpg'}
}
const plot=(key:string,mark:string,page:number,caption:string):Photo=>({
  file:'launch-'+key+'.png',caption,
  credit:'NASA Marshall · AS-506 · '+mark,url:report(mark,page).url
})
const events=report('table 2-2, flight events',36)
const aftSkirt=manual('§VI, aft interstage and separation joint',113)
const sleevePhoto={...photo('69-HC-341','Assembly at Kennedy. The wide skirt at the bottom hides the J-2 engine. It joined the third stage to the wider second stage and left with it at T+000:09:09.'),label:'Assembly photo'}
const sleeveDrawing={
  file:'launch-s-ivb-separation.svg',label:'Before and after',
  caption:'At T+000:09:09 the orange sleeve went away with the second stage. Look for the single J-2 bell below the white cylinder on the right. The taper at the top is the spacecraft adapter.',
  credit:'Schematic based on the Saturn V flight manual, §VI',url:aftSkirt.url
}
const mass=report('section 20, mass history',235)
const trajectory=report('tables 4-1 to 4-3, reconstructed trajectory',57)
const airData=report('appendix A, launch weather',255)
const engines=kit('Saturn V stages and engines',116)
const arms=kit('mobile launcher and service arms',168)
const closeout=kit('access arm and hold-downs',169)
const padData=kit('launch pad and propellants',172)
const launchSite=manual('section 8, service arms and launch pad',187)
const rollout=cite('NASA, Apollo 11 rolls out to the launch pad','https://www.nasa.gov/history/50-years-ago-apollo-11-rolls-out-to-the-launch-pad/')
const check=cite('NASA, Apollo 11 passes countdown test','https://www.nasa.gov/history/50-years-ago-apollo-11-passes-countdown-test/')
const sequence=cite('NASA SP-4029, Apollo 11 ascent',history+'SP-4029/Apollo_11d_Ascent_Phase.htm')
const force=glenn('thrust','thrust-force')
const pressure=glenn('dynamic pressure','dynamic-pressure-2')
const site='Launch pad',booster='Saturn V',ascent='Ascent'

export const launch:Library={
  'pad-39a':{
    title:'Pad 39A',category:site,
    plain:[
      'Follow the road up the south slope. The whole rocket arrived standing upright, with its tower beside it. A second, movable service structure closed around the vehicle so technicians could reach it from all sides.',
      'Two distant white spheres held the cold propellants. Oxygen came from the northwest, hydrogen from the northeast. The service structure left before launch. The umbilical tower stayed.'
    ],
    technical:[
      'The pad crest stood about 48 ft above sea level. The base of the flame trench stood near 6 ft. Building up the surrounding hardstand left room to turn the exhaust without digging a deep pit below the water table.',
      t`The difference in elevations is $(48-6)\,\mathrm{ft}\times0.3048\,\mathrm{m/ft}\approx12.8\,\mathrm{m}$. Look for the north–south cut directly below the engines.`
    ],
    model:'The layout uses a local frame with north along the tower axis. Road lengths, equipment positions and the two storage areas are approximate. The ground around the pad is an aerial photograph taken on 27 December 1969, five months after the launch. The photograph is black and white. Its colours are taken from present-day imagery, and a few kilometres farther out the ground is present-day. Close to the camera the grass and scrub are invented, because the photograph shows nothing smaller than about two metres.',
    photo:photo('38660','The Saturn V with its umbilical tower on the left. The separate mobile service structure stands on the right.'),
    sources:[kit('launch complex 39',165),kit('mobile service structure and trench',170),padData,
      manual('section 8, positions of the fuel and oxygen facilities',192),
      cite('USDA aerial photograph CYS-1KK-113, 27 December 1969, University of Florida Digital Collections','https://ufdc.ufl.edu/UF00071730/00023')],
    related:['crawler','mobile-launcher','flame-trench','launch-weather']
  },
  'mobile-launcher':{
    title:'The platform that rode with the rocket',category:site,
    plain:[
      'The rocket, steel base and tall red tower travelled from the assembly building as one. At the pad, the crawler lowered the base onto six pedestals and drove out from underneath.',
      'The launcher had two floors inside it. Look between the four hold-downs and you can see straight through both floors to the exhaust deflector.'
    ],
    technical:[
      t`The base measured about $160\times135\,\mathrm{ft}$ in plan and stood 25 ft tall. The pedestals added 22 ft, putting its deck $(25+22)\times0.3048=14.33\,\mathrm{m}$ above the pad.`,
      t`The opening was 45 ft square. Its area was $(45\times0.3048)^2=188.1\,\mathrm{m^2}$, about 9.4% of the platform footprint.`
    ],
    model:'The procedural deck represents the outer steelwork and opening. Its rails and peripheral beams extend beyond the nominal plan dimensions. The internal rooms are omitted.',
    photo:photo('69-HC-617','Looking up at the crawler under the launcher during rollout, 20 May 1969.'),
    sources:[arms,rollout],related:['crawler','launch-tower','hold-down','flame-trench']
  },
  crawler:{
    title:'A road for a standing rocket',category:site,
    plain:[
      'Two gravel strips climb the ramp. Each strip carried one side of a diesel-electric crawler, with paired tracks under all four corners. The load stayed upright even as the tracks started up the slope.',
      'It took about six hours to get Apollo 11 to the pad. The same kind of vehicle later carried the mobile service structure away.'
    ],
    technical:[
      t`A 5% grade rises 5 m in every 100 m of horizontal travel. Its angle is $\arctan(0.05)=2.86^\circ$. A rigid 110.6 m stack tilted through that angle would move its tip about 5.5 m sideways relative to its feet.`,
      t`The stated levelling tolerance was 10 arcminutes. With height $H$ and tilt $\theta$, the horizontal displacement is $H\sin\theta$. At $10/60$ of a degree that gives roughly 0.32 m over the same height.`
    ],
    model:'The journey begins after rollout. The crawlerway remains visible. The transporter itself has already left.',
    photo:photo('69-HC-620','The crawlerway begins outside the Vehicle Assembly Building. The launcher is moving toward Pad A.'),
    sources:[kit('crawler-transporter and crawlerway',169),rollout],related:['pad-39a','mobile-launcher','saturn-v']
  },
  'launch-tower':{
    title:'The umbilical tower',category:site,
    plain:[
      'Look up past the cross braces to the hammerhead crane. The crew rode a lift inside this structure and then walked across the highest service arm to Columbia.',
      'The numbered levels measure height from the launcher deck. The steelwork continued above the crew level and above even the rocket’s escape tower.'
    ],
    technical:[
      t`The tower extended 398 ft above the mobile launcher. Including the base and pedestals gives $398+25+22=445\,\mathrm{ft}$, or about 135.6 m above the pad.`,
      t`The crane hook could work at 376 ft above the deck. Its 85 ft working radius equals 25.9 m, a span sufficient to reach across the neighbouring stack.`
    ],
    model:'Repeated steel bays establish the elevation and silhouette. Hoist cables, elevators and crane loads have no active dynamics.',
    photo:photo('KSC-69PC-249','The tower and Apollo 11 emerge together from the assembly building.'),
    sources:[arms,closeout],related:['access-arm','umbilicals','mobile-launcher']
  },
  'hold-down':{
    title:'Why the engines light before liftoff',category:site,
    plain:[
      'The rocket spent several seconds firing against four supports. First the engines had to build thrust. Then the supports released, and a brief extra restraint softened the first upward motion.',
      'Watch the gap between the engine bells and the deck. The flame appears well before that gap starts to grow.'
    ],
    technical:[
      t`For gross mass $m$ in kilograms and gravitational acceleration $g$ in $\mathrm{m/s^2}$, the weight is $W=mg$. The release mass of 2,899,008 kg gives about 28.4 MN at standard gravity.`,
      t`The five reference sea-level thrusts total 33.596 MN. That suggests a thrust-to-weight ratio $F/W\approx1.18$. With the restraints gone, a rough vertical acceleration is $(F-W)/m\approx1.8\,\mathrm{m/s^2}$. Actual thrust and restraint varied at release.`,
      'Flight evaluation puts confirmation of all five engines at T−1.6 s and release of the hold-downs at T+0.3 s on the range clock.'
    ],
    model:'The motion solver applies the early restraint to the stack. The small pivots and restraining pins on the deck are fixed geometry.',
    photo:photo('39961','A tower camera looks down the length of Apollo 11 at liftoff.'),
    sources:[events,closeout,report('section 5, S-IC propulsion',73),mass],related:['countdown','f-1','propulsion']
  },
  'flame-trench':{
    title:'Where the exhaust goes',category:site,
    plain:[
      'Look below the engine bells. A steel wedge with a heat-resistant face split the plume and sent it along the trench in both directions.',
      'Water also swept the launcher deck. The billowing cloud mixed exhaust with entrained air, water vapour and droplets. Only part of that cloud was glowing engine gas.'
    ],
    technical:[
      t`The trench measured about $58\times450\,\mathrm{ft}$, or $17.7\times137\,\mathrm{m}$. The deflector carried the change in momentum as the flow turned sideways.`,
      t`The planned initial deck spray was 50,000 US gallons per minute. For flow $Q$ and duration $t$, volume $V=Qt$. The first 30 s alone correspond to about 25,000 gallons or $94.6\,\mathrm{m^3}$. This is deck water only.`
    ],
    model:'The cloud is a flow of hot gas worked out once, in advance, and played back with the launch. It leaves both ends of the trench, spreads from the deck after liftoff, rises, and drifts with the wind measured that morning. The smoke itself has no colour: steam from the deck water is white, sooty exhaust is grey, and every other colour is the light of the Sun, the sky and the flames on it. How much gas, how fast and how hot are fitted to film and photographs. Nothing finer than the cells of the flow, several metres across, is shown, so the billows are smoothed. Where the south end of the trench met the crawlerway is an estimate.',
    photo:photo('KSC-69PC-442','Exhaust spreads out over the pad as the rocket leaves the launcher.'),
    sources:[kit('water system and flame trench',171),launchSite],related:['plume','f-1','mobile-launcher']
  },
  umbilicals:{
    title:'The arms that let go',category:site,
    plain:[
      'Fuel, electrical power and signals reached the stages across these bridges. Several arms cleared before launch. Five stayed at the vehicle until it actually started to rise.',
      'Look down near the exhaust opening for three much shorter masts. They served the base of the first stage.'
    ],
    technical:[
      'One service arm withdrew early. Two more began to withdraw around T−30 and T−16.5 seconds. The separate crew arm had already parked. The five flight arms released their connections and then swung back.',
      t`For angular travel $\Delta\theta$ in radians and time $\Delta t$ in seconds, mean angular speed is $\Delta\theta/\Delta t$. An 84° sweep in 7.4 s averages $0.198\,\mathrm{rad/s}$. Motion starts and ends more slowly.`
    ],
    model:'The press kit supplies the order. Arm shapes, onset after first motion and sweep durations are approximated using the adjacent SA-507 manual. Small carrier releases and mast movements are omitted.',
    photo:photo('39525','The umbilical arms pull clear beside the rising Saturn V.'),
    sources:[arms,launchSite,manual('figure 8-8, service arm timing',189)],related:['access-arm','launch-power','countdown']
  },

  'access-arm':{
    title:'Arm 9, the walk to Columbia',category:site,
    plain:[
      'The grate under your boots belongs to a moving bridge. At the far end, a small enclosed room meets the side hatch. The bridge can carry that whole room away.',
      'At about 43 minutes to launch the arm eased away just far enough to park nearby, ready to come back if needed. At five minutes it withdrew fully.'
    ],
    technical:[
      t`The crew level was 320 ft above the launcher deck, so $320\times0.3048=97.536\,\mathrm{m}$. The bridge floor and the final steps increase the height of the walking surface.`,
      t`A first rotation of 12° moves a point a chord distance $d=2R\sin(6^\circ)$ from its starting position. Here $R$ is its distance from the hinge. A point 16 m away moves about 3.35 m.`
    ],
    model:'The game leads from the 320 ft level to the hatch. Both retractions take place during the time skipped between cabin checks and the final count.',
    photo:photo('69-HC-717','Looking from the tower along the access arm. A technician is on the White Room roof.'),
    sources:[closeout,check],related:['white-room','ground-pressure','launch-tower','umbilicals']
  },
  'white-room':{
    title:'Last stop before the hatch',category:site,
    plain:[
      'The White Room was a working space at the end of the arm. Technicians helped each suited astronaut through the side hatch, settled the crew in their couches and closed the spacecraft.',
      'Armstrong and Collins crossed first, with a suit technician. Aldrin waited in a chair by the lift until he was called. The backup lunar module pilot, Fred Haise, was already inside Columbia to help them in.',
      'On launch morning Armstrong went to the left couch, Collins to the right and Aldrin to the middle last. That order left a route through the middle while the outer two climbed in.',
      'Each astronaut carried an oxygen supply along the arm. Look for the metal case in his hand and its two black hoses. Inside Columbia the crew connected their suit hoses to the spacecraft oxygen circuit and plugged in their communication cables. They checked the radio before the hatch closed.'
    ],
    technical:[
      'The Apollo 11 press kit allocated the start of boarding to about T−2 h 40 min. The side hatch and White Room were above the arm deck. The steps and hatch surround bridged that difference.',
      t`For a count without a hold, $2\times60+40=160$ minutes to launch at boarding leaves roughly $160-43=117$ minutes before the first arm movement. A hold adds wall-clock time without moving the countdown.`
    ],
    model:'The model reconstructs the approach and a simplified closeout. Cabinets and dial faces are representative. The closeout team wears the clothes seen in a photograph of the White Room on 3 July 1969. Their faces are not portraits, and their places and gestures are invented. The faces of Armstrong, Collins and Aldrin are modelled after NASA photographs from 1969. The crew climb in seconds apart instead of about six minutes, and the changes of hose inside the cabin are left out.',
    photo:photo('6900560','One last job on the White Room roof beside the command module before launch.'),
    sources:[cite('Apollo 11 Flight Journal, boarding and intercom checks','https://www.apollojournals.org/afj/ap11fj/01launch.html'),cite('NASA, launch morning and boarding order','https://www.nasa.gov/history/50-years-ago-the-journey-to-the-moon-begins/'),closeout,check],
    related:['access-arm','ground-pressure','intercom','cabin-pressure']
  },
  'ground-pressure':{
    title:'Gauges in the White Room',category:site,
    plain:[
      'These are representative gauges for ground gas services in the White Room. A photograph from July 1969 shows a white panel with a large round gauge and a column of valves, but its scale cannot be read, so the faces here are plain.',
      'The ground crew could use a gauge like this to check the pressure in a service line. Which gas ran through each line is not known.',
      'The red and green circles represent indicator lights. Below them are metal toggle switches and hose sockets. None operates a game system. You can go straight to the hatch.',
      'The astronauts carried portable oxygen until they could connect to Columbia’s suit circuit. These four needles tell you nothing about the pressure inside a suit or the cabin.'
    ],
    technical:[
      t`PSI is pounds-force per square inch. One psi is about 6,895 Pa. Gauge pressure $p_g$ is the excess over the local atmospheric pressure $p_a$. Absolute pressure, measured from vacuum, is $p_{\rm abs}=p_g+p_a$.`,
      t`At the launch weather station, $p_a=102{,}030\,\mathrm{Pa}\approx14.80\,\mathrm{psia}$. In that air, an illustrative 20 psig line would be at 34.80 psia. The actual pressure at the elevated White Room would be a little lower.`
    ],
    model:'Both panels have fixed needles and unmarked faces. The switches have no assigned circuit. A verified White Room piping or wiring diagram would be needed to identify the real functions. The table on this page records launch weather at ground level.',
    photo:plot('ground-pressure','table A-1',256,
      'The first row gives the outside pressure at Kennedy, 14.80 psia. A gauge open to that same air would read zero psig.'),
    sources:[cite('NIST, pressure and gas flow unit conversions','https://www.nist.gov/pml/owm/metric-si/unit-conversion/pressure-and-gas-flow-unit-conversions'),airData,closeout,cite('Apollo 11 Flight Journal, portable oxygen and suit connection','https://www.apollojournals.org/afj/ap11fj/01launch.html')],
    related:['white-room','suit-loop','cabin-pressure','launch-weather']
  },
  countdown:{
    title:'The last ten seconds',category:site,
    plain:[
      'There are several clocks in this story. A wall clock tells local time. The count tracks the launch sequence. A flight report can also time events from a separate electrical signal.',
      'Watch the centre engine, then the outer bells. They come alive in quick succession while the rocket is still resting on the launcher.'
    ],
    technical:[
      'On the AS-506 range clock the ground start sequence began at −8.9 s. Engine 5 received its start at −6.4 s. The last outboard start was at −5.9 s. All five had given a good thrust indication by −1.6 s.',
      t`The Instrument Unit umbilical disconnected at +0.6 s, starting time base 1. An event at range time $t$ therefore has time $t-0.6\,\mathrm{s}$ relative to that signal. The Mach 1 entry at 66.3 s becomes 65.7 s on the second clock.`
    ],
    model:'The flight display uses range time for launch. The painted clock on the White Room wall is a set detail. Most of the historical countdown runs between playable scenes.',
    photo:photo('6900563','Firing Room 1 at Kennedy Space Center during the Apollo 11 countdown.'),
    sources:[events,arms,check],related:['hold-down','f-1','instrument-unit','time']
  },
  'saturn-v':{
    title:'The three-stage Saturn V',category:booster,
    plain:[
      'Start at the five wide bells and follow the black and white bands up past two changes of engine. The first stage lifted everything. The second built most of the sideways speed. The third put Apollo in orbit and fired again to send it toward the Moon.',
      'SA-506 was the particular Saturn V that carried Apollo 11. The spacecraft assembled above it included two crewed vehicles. Only one small part of one of them would bring the crew home.'
    ],
    technical:[
      t`The full vehicle stood about $363\,\mathrm{ft}=110.64\,\mathrm{m}$. Across the 33 ft first stage that is a height-to-diameter ratio of $363/33=11$.`,
      t`Gross mass fell from 2,899,008 kg at release to 135,102 kg near first S-IVB cutoff. The fraction remaining was $135{,}102/2{,}899{,}008\approx4.66\%$. It still included the third stage and its fuel for departure.`
    ],
    model:'The procedural shells reproduce the main dimensions, corrugations, bells and stage joins. The selectable flag and vehicle lettering are personalisations. Apollo 11 carried US markings.',
    photo:photo('39526','Apollo 11 has just cleared the umbilical tower on 16 July 1969.'),
    sources:[kit('Saturn V description',112),mass,sequence],related:['s-ic','s-ii','s-ivb','staging']
  },
  's-ic':{
    title:'S-IC, the first stage',category:booster,
    plain:[
      'The big lower cylinder carried the kerosene and liquid oxygen for all five F-1s. Its propellants were already disappearing while the hold-downs still gripped the rocket.',
      'Near the end of the burn watch the centre plume go out first. As tanks empty, the same push gives a lighter rocket a bigger acceleration. Losing one engine checked the rise in crew load.'
    ],
    technical:[
      t`At release the oxygen tanks and sumps contained 1,468,594 kg and the fuel side 637,830 kg. Together $m_{\rm liquid}=2{,}106{,}424\,\mathrm{kg}$. The reference residual at separation is 28,356 kg, giving 2,078,068 kg available over the flying part of this stage.`,
      t`The centre cutoff command came at 135.20 s, the outboards at 161.63 s. Separation followed at 162.30 s at roughly 66.7 km altitude. Command, tailoff and separation are distinct events.`
    ],
    model:'The tank estimate includes residual liquid. The flight propellant bar tracks the budget above that residual. The residual material leaves with the stage.',
    photo:photo('69-HC-307','An assembly crane begins lifting the first stage of Apollo 11.'),
    sources:[report('section 5 and table 5-2, S-IC',73),events,trajectory],related:['f-1','kerosene','fins','staging']
  },
  'f-1':{
    title:'Five F-1 engines',category:booster,
    plain:[
      'One fixed engine sat at the centre. The four around it could swivel to steer. Each bell gave hot gas room to expand and leave faster, pushing the rocket the other way.',
      'The air outside presses back against the exhaust. As Saturn climbed out of the thick air, each bell could deliver more thrust even with nearly the same flow through it.'
    ],
    technical:[
      t`For fixed nozzle conditions a fall in ambient pressure of $\Delta p$ increases thrust by $A_e\Delta p$, where $A_e$ is the exit area in square metres. One pascal is one newton per square metre.`,
      t`For the modeled $10.48\,\mathrm{m^2}$ exit and a 50 kPa drop, that is $10.48\times50{,}000=524{,}000\,\mathrm{N}$ per engine. Real thrust also changes with chamber and feed conditions.`,
      'The five standard sea-level thrusts range from 6.674 to 6.783 MN. Their separate start curves and the early centre cutoff make the cluster change shape twice.'
    ],
    model:'The readout gives the whole active stage. Engine start and cutoff are staggered. Steering acts on the flight vector without moving each bell through its own gimbal angles.',
    photo:{...photo('69-H-365','The five F-1 exit covers show the centre engine and the ring of four outboards.'),label:'Cluster'},
    alternatives:[{...photo('6760478','A technician installs an F-1 on a first stage at Michoud. At this distance the service lines fill the view.'),label:'Installation'}],
    sources:[report('figures 5-2 to 5-3 and table 5-1',73),engines,force],related:['s-ic','propulsion','plume','hold-down']
  },
  fins:{
    title:'Four fins and four fairings',category:booster,
    plain:[
      'The thin fins stick out from the shaped covers over the outboard engines. The covers smooth the flow past the machinery. Air pushing sideways on a fin far behind the centre of mass can help turn the nose back into the wind.',
      'As the rocket climbs into thinner air, the fins lose their influence. Swivelling engines can still steer in a vacuum.'
    ],
    technical:[
      t`A side force $F$ in newtons acting a perpendicular distance $l$ in metres from the centre of mass gives moment $M=Fl$. For example, 10 kN acting 30 m aft gives a turning moment of 300 kN m.`,
      t`For an aerodynamic coefficient $C$ and area $S$, the scale of that force is $qSC$, where $q$ is dynamic pressure in pascals. Shape, yaw and Mach number affect $C$.`
    ],
    model:'The fins and engine fairings are modelled individually. Aerodynamic forces use a combined vehicle drag curve. The solver has no separate fin moments or flexible-body vibration.',
    photo:{file:'launch-fins.png',credit:'NASA Marshall · AS-506 summary, figure 22',
      url:'https://ntrs.nasa.gov/api/citations/19700011707/downloads/19700011707.pdf#page=42',
      caption:'In the end view the four fins appear as thin lines outside the engine fairings. The numbered circles mark the five F-1 engines.'},
    sources:[engines,glenn('rocket stability','rocket-stability'),glenn('rocket control','rocket-control')],related:['max-q','s-ic','guidance']
  },

  interstage:{
    title:'The ring left behind',category:booster,
    plain:[
      'The first stage pulls away, yet a long cylinder hangs down around the new engines. This is the aft interstage. It carried loads across the gap while the two stages were still together.',
      'After the five new engines are running, the ring slides clear of their bells. Look for a hollow cylinder falling away on its own.'
    ],
    technical:[
      t`The first break took place at 162.30 s. The second separation plane opened at 192.30 s, so the ring flew with the S-II for another $192.30-162.30=30.00\,\mathrm{s}$.`,
      t`Discarding 3,982 kg removed roughly $3{,}982\times g_0=39.1\,\mathrm{kN}$ of equivalent weight at standard gravity. In flight the important change is inertia. With unchanged force, the smaller mass accelerates faster.`
    ],
    model:'The ring and launcher follow separate paths after release. Separation is reconstructed from the sequence and acceleration estimates. Apollo 11 carried no S-II camera for this view.',
    photo:photo('69-HC-340','The second stage above the first during stacking. Look for the deep skirt at the lower end of the S-II.'),
    sources:[events,mass,report('section 12, separation',179)],related:['staging','s-ii','ullage']
  },
  's-ii':{
    title:'S-II, building sideways speed',category:booster,
    plain:[
      'The second stage had the same diameter as the first, but it burned very light liquid hydrogen. Five J-2 engines brought the stack nearly to orbital speed.',
      'Watch for two reductions in thrust. The centre engine shuts down. Later, a change in the oxygen and hydrogen mixture alters the output of the four remaining engines.'
    ],
    technical:[
      t`At 224.04 s, the reconstructed cluster thrust was 5.142 MN and the oxygen-to-fuel mass ratio was 5.564. The centre engine received its cutoff command at 460.62 s. At 544.04 s the cluster gave 3.059 MN at a ratio of 4.29.`,
      t`Between first and second stage separation, speed rose from about 2,774 to 6,919 m/s. Over 386.7 s the mean increase in speed per second was $(6{,}919-2{,}774)/386.7\approx10.7\,\mathrm{m/s^2}$. This includes the effect of gravity.`
    ],
    model:'The liquid estimate matches the chosen endpoints. During the mixture change at 497.6 s it is about 5.5 tonnes below the intermediate flight-report estimate. Valve motion and transient flow are approximate.',
    photo:photo('69-HC-342','The narrower third stage approaches the top of the broad second stage.'),
    sources:[report('section 6 and table 6-1, S-II',84),report('table 6-2, liquid inventory',90),trajectory],
    related:['j-2','liquid-hydrogen','s-ii-interstage','interstage','guidance']
  },
  'j-2':{
    title:'The J-2 hydrogen engine',category:booster,
    plain:[
      'Five J-2s powered the second stage. One more, on its own, powered the third. That last engine would light twice, with just over two and a half hours between the two starts.',
      'Look at the pale, spreading plume. Hydrogen and oxygen make hot water vapour. The plume can be difficult to see even as the engine changes the orbit.'
    ],
    technical:[
      t`If thrust is $F$ in newtons and effective exhaust velocity is $c$ in m/s, the propellant mass flow is $\dot m=F/c$. At 689.20 s, $901{,}223/4{,}204\approx214.37\,\mathrm{kg/s}$.`,
      t`An oxygen-to-hydrogen mass ratio $r=4.932$ means $\dot m_{\rm H_2}=\dot m/(1+r)=36.14\,\mathrm{kg/s}$. The remaining 178.23 kg/s was oxygen. These are rates for the single third-stage engine.`
    ],
    model:'While the second stage is attached, the readings combine its engines. Short ignition and cutoff transients use measured impulse with approximate flow histories.',
    photo:photo('6520309','A J-2 engine in the workshop at Marshall Space Flight Center, with a protective cover over the nozzle.'),
    sources:[report('table 7-1 and first S-IVB burn',97),kit('J-2 and restart',119),force],
    related:['s-ii','s-ivb','propulsion','liquid-hydrogen']
  },
  's-ii-interstage':{
    title:'The flared sleeve between stages',category:booster,
    plain:[
      'The third stage was narrower than the second. A flared sleeve joined them. During assembly, workers lifted the sleeve with the third stage, so the two look like a single piece in the photograph.',
      'During launch the sleeve passed the push of the lower stages up to the third stage. The joint at its narrow end opened nine minutes and nine seconds into flight. The second stage carried the sleeve away, uncovering the engine bell.',
      'The taper nearer the nose did a separate job. Its four panels covered the lunar module until Columbia pulled away.'
    ],
    technical:[
      'The S-IVB aft interstage was a truncated cone. Its wide end was joined to the S-II forward skirt. The separation plane ran around the narrow end at the S-IVB aft skirt. The S-II retrorockets were carried on the interstage.',
      t`The end diameters were about $10.06$ and $6.60\,\mathrm{m}$. For the model’s axial span of $5.43\,\mathrm{m}$ the cone half-angle is $\tan^{-1}[(10.06-6.60)/(2\times5.43)]\approx17.7^\circ$.`,
      'The AS-506 separation command was issued at 549.00 s. The single J-2 received its start command at 549.20 s. Ignition followed at 552.20 s, giving the stages time to move apart.'
    ],
    model:'The sleeve belongs to the S-II mesh. On separation it moves away with that stage. The drawing uses colour to identify the two parts and exaggerates the separation gap.',
    photo:sleevePhoto,alternatives:[sleeveDrawing],
    sources:[events,cite('NASA, Apollo 11 timeline',history+'SP-4029/Apollo_11i_Timeline.htm'),aftSkirt,manual('figure 6-1, S-IVB structure',115)],
    related:['s-ii','s-ivb','j-2','adapter','interstage']
  },
  's-ivb':{
    title:'S-IVB, the stage that restarts',category:booster,
    plain:[
      'The narrow third stage had two jobs. First it added the last increment of speed needed to stay in Earth orbit. Later it restarted its one engine to put the spacecraft on the way to the Moon.',
      'Watch the hydrogen gauge in orbit. Even with the engine off, heat reached the liquid and made some of it boil. Gas collected over the liquid and some escaped through a vent. The crew still needed enough liquid for a clean restart.'
    ],
    technical:[
      'First ignition was at T+552.2 s. The first cutoff command came at 699.34 s. The restart was at 9,856.2 s. Almost three hours after launch, the stage was still carrying most of its original hydrogen.',
      'NASA estimated 14,395 kg of liquid hydrogen at the first cutoff command and 14,382 kg once the engine ran down. At restart it estimated 13,301 kg. These totals include liquid in the feed lines.',
      t`The loss of liquid was $14{,}382-13{,}301=1{,}081\,\mathrm{kg}$. NASA estimated that 966 kg vented during parking. The 115 kg difference matches the increase in gas mass above the liquid. The gas mixture also included helium.`,
      'Oxygen and hydrogen together fell from 74,452 kg at restart to 3,458 kg at the second cutoff command. Another 73 kg left the liquid inventory as thrust decayed. The stage still held about 2,427 kg of liquid oxygen and 958 kg of liquid hydrogen.',
      'That residual had a use. After the crew pulled Eagle clear, the stage dumped its oxygen from 005 h 03 min 07.6 s to 005 h 04 min 55.8 s. It fired its small attitude engines from 005 h 37 min 47.6 s to 005 h 42 min 27.8 s. This lunar slingshot sent the stage past the Moon, 3,379 km above it at about 78.7 h, into orbit around the Sun. The game stops drawing the stage once Eagle is 260 m clear, and the timeline marks the dump and the burn.'
    ],
    model:'The engine budget assigns 70,935 kg to departure. “Outside budget” is the difference between estimated liquid and remaining delivery. The model spreads coast losses over the vent interval and holds the final readings at the end of the burn.',
    photo:sleevePhoto,alternatives:[sleeveDrawing],
    sources:[events,aftSkirt,cite('NASA, Apollo 11 timeline',history+'SP-4029/Apollo_11i_Timeline.htm'),report('table 7-3, S-IVB inventories',108),report('§7.5, parking orbit vent estimate',102),
      report('table 20-5, first cutoff',239),report('table 20-7, restart and second cutoff',241),kit('S-IVB restart',120)],
    related:['s-ii-interstage','j-2','adapter','instrument-unit','park-insertion','tli']
  },
  'instrument-unit':{
    title:'The guidance ring',category:booster,
    plain:[
      'Look for the short dark band above the third stage. Inside it, electronics surrounded an open centre. This Instrument Unit guided the Saturn V, kept the stages in sequence and sent readings back to Earth.',
      'The boxes bolted to cooled plates inside the ring. In space, evaporating water carried waste heat away. The ring stayed with the booster after the crew moved off to collect the lunar module.'
    ],
    technical:[
      t`A ring about 3 ft high around a 6.6 m diameter cylinder has roughly $A=\pi D h=\pi\times6.6\times0.914\approx19\,\mathrm{m^2}$ of cylindrical wall. That gives an idea of the available mounting area before gaps and structure.`,
      t`The unit had three 350 Ah batteries. The largest reported consumption, 337.1 Ah from 6D40, was $100\times337.1/350\approx96.3\%$ by 35,214 s. That includes hours after the crew had left the stage.`
    ],
    model:'The battery readings integrate mean currents over time. The shell shows selected panels. Individual wiring, timing circuits and heat transfer through the cold plates are omitted.',
    photo:photo('69-HC-339','Workers prepare the top of the S-IVB for its Instrument Unit in the assembly building.'),
    sources:[kit('Instrument Unit',117),report('table 13-4, Instrument Unit batteries',186),
      cite('NASA Marshall, manufacturing a Saturn V Instrument Unit','https://www.nasa.gov/image-article/manufacturing-saturn-v-instrument-unit/')],
    related:['guidance','launch-power','s-ivb','adapter']
  },
  'escape-tower':{
    title:'The tower over the crew',category:booster,
    plain:[
      'The narrow tower above Columbia carried the launch escape system. Early in flight it could pull the command module away in an emergency. A protective shell covered the capsule during boost.',
      'On Apollo 11 the tower had a quieter ending. Once the second stage was flying, the crew jettisoned the tower and the cover together. Look out through a window as the cover clears.'
    ],
    technical:[
      t`Jettison occurred at 197.9 s, with a 4,042 kg change in the stack mass ledger. The assembly had to move clear of the nose while the rest of the vehicle was still accelerating.`,
      t`For a pull inclined by $\theta$ to the axis, the sideways component is $F\sin\theta$. At 4° this is roughly 7% of the applied force. The forward and sideways motions begin together.`
    ],
    model:'The flight and cabin views share the departing cover pose. Pull duration, angular motion and the growing gap are estimates. A full abort trajectory is outside the model.',
    photo:{file:'launch-escape-tower.png',label:'Parts',credit:'North American Rockwell / NASA · P-186',
      url:'https://www.ibiblio.org/apollo/Documents/CSM_News_Reference_H_Missions.pdf#page=183',
      caption:'The thick motor above the lattice could pull the crew away. A separate motor farther up the tower carried it clear during a normal climb.'},
    alternatives:[{...photo('69-HC-718','The tower and protective cover beside the White Room, seen from the mobile service structure.'),label:'On the pad'}],
    sources:[events,mass,cite('Apollo CSM News Reference, launch escape system, pp. 142–143',
      'https://www.ibiblio.org/apollo/Documents/CSM_News_Reference_H_Missions.pdf#page=190')],
    related:['command-windows','launch-controls','interstage','staging']
  },
  'launch-power':{
    title:'Batteries on every stage',category:booster,
    plain:[
      'Ground power ran the vehicle during much of the count. Near launch, batteries on the stages and in the guidance ring took over. The spacecraft carried its own electrical system.',
      'Watch the label as a stage drops. You are now looking at a different battery. The first-stage pack went with the empty stage. Its remaining charge could do nothing for the rest of the flight.'
    ],
    technical:[
      t`Charge use in ampere-hours is $Q=I\,\Delta t/3600$ for constant current $I$ in amperes and a duration $\Delta t$ in seconds. Add the charge for each interval as equipment switches on and off.`,
      t`The S-IC operations battery delivered 29.6 ampere-minutes. Dividing by 60 gives 0.493 Ah, about 4.6% of its 640 ampere-minute rating. S-II main battery use was 7.96 Ah from 35 Ah, about 22.7%.`,
      t`An ampere-hour measures charge. To estimate energy in watt-hours at a constant voltage $V$, multiply $VQ$. A changing voltage requires summing voltage times the incremental charge.`
    ],
    model:'These are estimates from flight totals and coarse load profiles, starting around T−50 s. They omit voltage sag, failures and switching transients. The S-IVB reading follows forward battery 1 through spacecraft separation.',
    photo:plot('power','figure 13-1',184,
      'The third stage’s forward battery 1. Read voltage above and current below. The recurring jumps in current show a heater cycling on and off.'),
    sources:[report('section 13, battery reports and load curves',181),kit('Instrument Unit electrical power',117)],
    related:['instrument-unit','umbilicals','dc-bus','fuel-cell']
  },

  propulsion:{
    title:'What pushes the rocket',category:ascent,
    plain:[
      'The engines throw a stream of hot gas backwards. The vehicle gains forward momentum. It carries both fuel and oxygen, so it can do this above the atmosphere.',
      'Watch the mass fall during a burn. At steady thrust, the same push accelerates a lighter vehicle more strongly.'
    ],
    technical:[
      t`Thrust $F$ combines a momentum term with a pressure term. Here $\dot m$ is positive exhaust flow in kg/s, $v_e$ is exit speed in m/s, $A_e$ is exit area in square metres, and $p_e,p_a$ are exit and ambient pressures in pascals.`,
      t`$$F=\dot m v_e+(p_e-p_a)A_e$$`,
      t`Specific impulse in seconds is $I_{\rm sp}=F/(\dot m g_0)$, with $g_0=9.80665\,\mathrm{m/s^2}$. The J-2 flight value of 4,204 N s/kg is an effective exhaust velocity. Divide it by $g_0$ to get about 429 s.`
    ],
    model:'Thrust and flow follow the AS-506 report with fitted corrections between observations. At staging, stack thrust can include settling motors while engine flow only counts the liquid engines.',
    photo:photo('6523540','All five F-1 engines firing on the Marshall test stand. The stand holds the stage down while a deflector turns the exhaust sideways.'),
    sources:[force,report('section 7, S-IVB performance',97),glenn('ideal rocket equation','ideal-rocket-equation')],
    related:['f-1','j-2','staging','delta-v']
  },
  kerosene:{
    title:'RP-1, the dense first-stage fuel',category:booster,
    plain:[
      'A litre of kerosene carries more mass than a litre of liquid hydrogen. Its carbon makes the first-stage exhaust unusually bright. Look for a dark layer immediately outside the bells and orange light farther downstream.',
      'The F-1 ran fuel-rich. The hot gas leaving the nozzle still contained material that could react with air outside the rocket.'
    ],
    technical:[
      t`RP-1 is a mixture. For elemental accounting one NASA combustion example represents it by $\mathrm{CH}_{1.95}$. Turning all of that carbon and hydrogen into $\mathrm{CO_2}$ and $\mathrm{H_2O}$ requires $1+1.95/4$ oxygen molecules per carbon atom.`,
      t`Using atomic masses in g/mol gives a complete-oxidation mass ratio $r_s=(1+1.95/4)\times31.998/(12.011+1.95\times1.008)\approx3.41$. The five early F-1 reference ratios average 2.257. Their equivalence ratio $r_s/r$ is about 1.51, on the fuel-rich side.`
    ],
    model:'The elemental calculation limits available products. Chamber equilibrium, soot production and entrainment after the nozzle are unresolved. Flame brightness uses carbon feed as a proxy.',
    photo:photo('6416507','Looking down on the dome of a first-stage kerosene tank before the oxygen tank goes on top. Five passages carry oxygen through the fuel tank to the engines.'),
    sources:[cite('NASA CEA, RP-1 elemental representation, p. 5','https://ntrs.nasa.gov/citations/20060046631'),
      report('table 5-1, F-1 mixture ratios',73),cite('NASA contractor report, mixing and reaction in oxygen and kerosene plumes','https://ntrs.nasa.gov/citations/19680006379')],
    related:['f-1','liquid-oxygen','plume']
  },
  'liquid-oxygen':{
    title:'Oxygen for all three stages',category:booster,
    plain:[
      'Saturn carried its own oxygen, even for the part of the flight in breathable air. Once chilled into liquid it could be pumped from tanks into engines at enormous rates.',
      'Every stage used liquid oxygen. Only the first mixed it with kerosene. The upper two mixed it with liquid hydrogen.',
      'Moist Florida air froze onto the cold tank walls. At ignition the frost shook loose and fell as a white shower until the rocket had cleared the tower.'
    ],
    technical:[
      t`At normal atmospheric pressure oxygen boils near $90.2\,\mathrm K$, about $-183\,{}^\circ\mathrm C$. The boiling temperature changes with pressure. The pad supplied oxygen from a 900,000 US gallon storage tank.`,
      t`If $r$ is oxygen mass divided by fuel mass, the oxygen fraction of the total flow is $r/(1+r)$. At $r=2.257$, about 69.3% of each kilogram entering the first-stage engines was oxygen. At $r=4.932$ that rises to 83.1% for the third stage.`
    ],
    model:'The flow display shows the active stage. Its tank quantities include sumps and residuals. Flow into the main engines can differ temporarily from the rate of change of liquid inventory.',
    photo:photo('0100979','Find the three tanks marked LOX. Oxygen sits above the fuel on the first stage, but below the fuel on the two hydrogen stages.'),
    sources:[cite('NIST Chemistry WebBook, oxygen phase-change data','https://webbook.nist.gov/cgi/cbook.cgi?ID=C7782447&Mask=4'),padData,
      report('table 5-1, first-stage engine measurements',73),report('table 7-1, third-stage engine measurements',97)],
    related:['kerosene','liquid-hydrogen','propulsion','pad-39a']
  },
  'liquid-hydrogen':{
    title:'Liquid hydrogen and the pale plume',category:booster,
    plain:[
      'The upper stages carried a very light fuel kept near 20 kelvin. It needed a large, insulated tank. Heat leaking in during the wait in orbit could turn some of the liquid into gas.',
      'When hydrogen reacts with oxygen the main product is water. Expanding hot gas leaves the bell very fast. At altitude there is little surrounding air to confine it.'
    ],
    technical:[
      t`For $2\mathrm{H_2}+\mathrm{O_2}\rightarrow2\mathrm{H_2O}$ the oxygen-to-hydrogen mass ratio for complete reaction is $31.998/(4\times1.008)=7.936$. A J-2 operating at 4.932 therefore supplied extra hydrogen.`,
      t`At 178.23 kg/s oxygen flow, at most $178.23/7.936\approx22.46\,\mathrm{kg/s}$ of hydrogen can combine with it. Together they give a ceiling of 200.69 kg/s of water before dissociation. The rest of the hydrogen is outside that simple balance.`
    ],
    model:'The plume intensity uses this water ceiling and the force at each nozzle. The model does not compute a chemical equilibrium or a measured light spectrum.',
    photo:photo('6778744','A J-2 test at Marshall. The visible cloud includes condensed water and the effects of the stand.'),
    sources:[cite('Mark Schulman, Saturn V Step-by-Step, cryogenic loading','https://apollojournals.org/afj/pdf/saturn-V-step-by-step.pdf#page=27'),
      kit('S-IVB and its insulation',117),report('section 7, J-2 measurements',97)],
    related:['j-2','s-ii','s-ivb','plume']
  },
  plume:{
    title:'Looking into an exhaust plume',category:ascent,
    plain:[
      'Move the camera around the exhaust. Looking along a plume puts a longer column of luminous gas in front of you than looking across its edge. The brightest part can shift as you move.',
      'Look for a dark band at the F-1 outlets. Fuel left in the exhaust burns as it meets air. As the vehicle climbs, the plume spreads and changes from white-hot to orange and then to pale grey. The engines are still firing. Check the thrust reading.'
    ],
    technical:[
      t`For a uniform absorbing layer of thickness $L$ in metres and extinction coefficient $k$ in inverse metres, the transmitted fraction of background light is $T=\exp(-kL)$. A ray crossing optical depth $kL=1$ transmits about 37%. At twice the path length it transmits about 14%.`,
      'Each firing engine contributes its own stream. Where the five F-1 streams overlap, the view through one depends on absorption by the others. The simulation adds their contributions at each point along the ray and attenuates light arriving from farther away.',
      'Tracking film of the first three Saturn Vs showed a bright flame about three quarters of one outlet diameter downstream. The plumes stayed luminous to 25–28 km and became grey by 40 km. The J-2 burns hydrogen and oxygen and produces much less visible light.'
    ],
    model:'The game estimates light from nozzle force and mixture and uses the Apollo 11 pressure profile for the change in visibility. Shape, turbulence and colour are approximate. Temperatures and heat flux cannot be read from these colours.',
    photo:{file:'launch-ksc-69pc-413.jpg',credit:'NASA Kennedy · KSC-69PC-413 · scan by Kipp Teague',
      url:'https://apollojournals.org/alsj/a11/ap11-KSC-69PC-413HR.jpg',
      caption:'An aircraft camera caught the broadening exhaust of Apollo 11. Some of the hot gas has curled back around the base of the first stage.'},
    sources:[cite('Saturn V aerothermodynamics flight evaluation, AS-501 through AS-503, section 4.1.1','https://ntrs.nasa.gov/api/citations/20160013592/downloads/20160013592.pdf#page=63'),
      cite('NASA tracking film, Apollo 11 launch, VJSC 1425D','https://commons.wikimedia.org/wiki/File:Flight_of_AS-506_%28Apollo_11%29_from_lift-off_to_1_min_after_S-IC_stage_separation%2C_VJSC_1425D-q1.ogv'),
      cite('NASA, Saturn V F-1 nozzle and plume analysis','https://ntrs.nasa.gov/citations/19950017010'),
      cite('NASA, radiation measurements in rocket exhaust','https://ntrs.nasa.gov/citations/19660003875')],
    related:['kerosene','liquid-hydrogen','flame-trench','propulsion']
  },
  ullage:{
    title:'Keeping fuel at the pump inlet',category:ascent,
    plain:[
      'Ullage is the space in a tank above the liquid. When the big engines stop, liquid can drift away from the outlets. A small forward push settles the propellants toward the back of the tank.',
      'Watch the four little jets around the second stage as the first stage falls away. At the next separation the third stage gets a similar push from two motors. Their spent cases peel off before the rocket reaches orbit.'
    ],
    technical:[
      t`An approximate settling acceleration is $a=F/m$. With an effective forward force of 336 kN and a stack mass of 658,630 kg after first separation, $a\approx0.51\,\mathrm{m/s^2}$, about 0.052 times standard gravity.`,
      t`In a tank frame under constant acceleration, a freely moving parcel initially at rest would shift $a t^2/2$, about 1 m in two seconds. A real liquid surface also responds to baffles, wetting and the tank shape.`
    ],
    model:'The same estimated axial force drives the flight and the six jets. The interstage nozzles angle out 10° as in the flight manual. Third-stage cant, fairing shapes, glow and sideways release speed are estimates. Liquid slosh and gas in the feed lines are unresolved.',
    photo:{file:'launch-ullage.png',credit:'McDonnell Douglas / NASA · CR-112649',
      url:'https://ntrs.nasa.gov/api/citations/19700026644/downloads/19700026644.pdf#page=3',
      caption:'The third stage in pieces. Look for the two ullage motors on the short skirt around the J-2, just above the tapered interstage.'},
    sources:[report('table 2-2, first separation',37),report('table 2-2, second separation and release',38),
      manual('§V, four motors on the interstage',108),manual('§VI, two motors on the skirt',144),
      cite('Mark Schulman, Saturn V Step-by-Step, second-stage boost','https://apollojournals.org/afj/pdf/saturn-V-step-by-step.pdf#page=57')],
    related:['staging','j-2','s-ivb']
  },
  staging:{
    title:'Separating without a jump in speed',category:ascent,
    plain:[
      'A stage drops its tanks, engines and whatever liquid remains. The spacecraft above keeps almost the same speed at that instant. Then the next engines have much less mass to push.',
      'Watch the gap grow from zero. The spent first stage gets a rearward push from eight retrorockets. Look for their flash around its base, which lasts about half a second. The upper vehicle gets a little forward thrust before its main engines are ready.'
    ],
    technical:[
      t`At first separation the flying mass changed from 823,625 to 658,630 kg. The discarded mass was $823{,}625-658{,}630=164{,}995\,\mathrm{kg}$. Second-stage separation later removed another 47,121 kg.`,
      t`For a fixed thrust $F$, acceleration is $F/m$. The same force acting on the smaller mass after first staging would give $823{,}625/658{,}630\approx1.25$ times as much acceleration. The actual engines also changed, so look for a dip in the thrust trace.`
    ],
    model:'At release the two halves of the joint have the same position and velocity. Relative acceleration then opens the gap. Effective recoil and angular motion are estimates. The game simplifies who issues the staging commands.',
    photo:{file:'launch-separation.jpg',credit:'NASA · Apollo 4 flight film',
      url:'https://www.nasa.gov/history/55-years-ago-apollo-4-the-first-flight-of-the-saturn-v/',
      caption:'A camera on Apollo 4’s second stage looks back toward the first stage as it falls away. The ring beneath the camera stays with the second stage a little longer.',label:'First stage'},
    alternatives:[{file:'launch-ring.jpg',label:'Interstage',credit:'NASA · Apollo 4 flight film',
      url:'https://www.nasa.gov/history/55-years-ago-apollo-4-the-first-flight-of-the-saturn-v/',
      caption:'The same view moments later. The hollow interstage falls away and the clouds over Earth come into view.'}],
    sources:[mass,report('section 12, vehicle separation',179),events],related:['interstage','ullage','escape-tower','propulsion']
  },

  guidance:{
    title:'How Saturn chose its direction',category:ascent,
    plain:[
      'Watch the nose just after the vehicle clears the tower. The rocket rolls to put its steering axes in the right plane, then tips away from vertical. Just before that, from 1.7 to 9.7 seconds after liftoff, it leans slightly away from the tower. The lean peaks at about 1.5 degrees. It gave more room in case of wind or a failed engine.',
      'In the thick atmosphere the rocket followed a programmed turn. Above most of the air, the guidance computer could keep revising the path to reach orbit. That avoided chasing every gust with large steering movements.'
    ],
    technical:[
      t`If thrust is $F$, mass is $m$ and pitch $\theta$ is measured above the local horizontal, radial and along-track thrust accelerations are $a_r=(F/m)\sin\theta$ and $a_t=(F/m)\cos\theta$. Gravity and drag enter separately.`,
      t`At $\theta=60^\circ$, each $10\,\mathrm{m/s^2}$ of thrust acceleration supplies about $8.66\,\mathrm{m/s^2}$ upward and $5.00\,\mathrm{m/s^2}$ along the track. The historical pitch and roll programme began near 13.2 s. Iterative guidance began around 204.1 s.`
    ],
    model:'The game interpolates a fitted pitch history and integrates the response to player trim. It does not reproduce the historical guidance software, sensor errors or full three-axis control.',
    photo:plot('guidance','figure 10-4',153,
      'Apollo 11’s steering commands. Pitch on the left changes by over 100 degrees. Yaw on the right uses a much finer scale.'),
    sources:[kit('navigation, guidance and control',118),events,report('table 2-2, start of iterative guidance',37),report('figure 11-2, measured yaw',160),manual('liftoff clearance',35)],
    related:['instrument-unit','gravity-turn','max-q','imu']
  },
  'gravity-turn':{
    title:'Why the nose tips over',category:ascent,
    plain:[
      'Climbing gets you out of the thick air. Moving sideways keeps you in orbit. The turn starts early so the rocket can spend most of its fuel gaining that sideways speed.',
      'Compare the nose to the direction of travel. They can point at different angles. Gravity bends the path downward even while the engines are still pushing up.'
    ],
    technical:[
      t`In an ideal gravity turn, thrust points along the velocity and gravity turns the path. In the actual ascent the engines also steer. The flight-path angle above the local horizontal is $\gamma=\operatorname{atan2}(u,v)$, using radial speed $u$ and transverse speed $v$ in the same frame.`,
      t`At first staging the space-fixed speed was about 2,774 m/s and $\gamma\approx19^\circ$. The radial component was therefore $u=2{,}774\sin(19^\circ)\approx903\,\mathrm{m/s}$. The rest of the vector already lay mostly along the horizon.`
    ],
    model:'The pitch reading describes the thrust axis. The orbit solver uses a vertical plane and a rotating Earth. Near the pad, space-fixed and ground-relative directions differ sharply.',
    photo:plot('gravity-turn','figure 4-2',54,
      'Follow the falling flight path angle against the left scale. By the end of the climb the path is almost level and the speed is near 8,000 m/s.'),
    sources:[trajectory,kit('Saturn V ascent guidance',118),sequence],related:['guidance','velocity','gravity','park-insertion']
  },
  'sound-barrier':{
    title:'Catching up to sound',category:ascent,
    plain:[
      'A disturbance in air travels at the local speed of sound. As the rocket approaches that speed its pressure waves crowd together. Shock waves and the changing airflow around the body alter the drag.',
      'Sound travels more slowly in colder air. Compare the Mach reading with the flight speed as the rocket climbs through the cooling atmosphere.',
      'Near Mach 1, look for a white collar of mist around the rocket. Moist air cools as it speeds up past each shoulder, and for a few seconds some of its water condenses.'
    ],
    technical:[
      t`Mach number $M=V/a$ uses speed $V$ relative to the air. For a dry ideal gas, $a=\sqrt{\gamma R T}$, where $\gamma\approx1.4$, $R\approx287\,\mathrm{J/(kg\,K)}$ and $T$ is absolute temperature in kelvin.`,
      t`At 7.8 km, $T\approx254\,\mathrm K$ gives $a\approx320\,\mathrm{m/s}$. Apollo 11 passed Mach 1 at about 66.3 s. Motion of Earth itself contributes to the inertial velocity but largely cancels against the rotating atmosphere.`
    ],
    model:'The launch profile includes wind and a moisture correction. Drag varies with Mach number. The collar of mist is drawn from the Mach number and the height alone. In the game it is only a few faint wisps, much weaker than the white collar in the photograph. Individual shocks and the sonic boom propagating to the ground are outside this model.',
    photo:{file:'launch-ksc-69pc-397.jpg',credit:'NASA Kennedy · KSC-69PC-397 · scan by Kipp Teague',
      url:'https://apollojournals.org/alsj/a11/ap11-KSC-69PC-397HR.jpg',
      caption:'A white collar of droplets forms as air expands near the stage joint. Its appearance alone cannot tell us the instant Apollo 11 reached Mach 1.'},
    sources:[glenn('velocity effects','velocity-effects'),events,airData],related:['max-q','launch-weather','velocity']
  },
  'max-q':{
    title:'When the air pushes hardest',category:ascent,
    plain:[
      'At first the rocket gains speed faster than the air thins. Then the air thins faster than speed builds. The highest dynamic pressure between those two trends is called max Q.',
      'Keep watching after Mach 1. The pressure peak arrives nearly seventeen seconds later. Structural bending can peak later still because it also depends on the angle of the wind and the way the rocket flexes.'
    ],
    technical:[
      t`Dynamic pressure is $q=\tfrac12\rho V^2$. Air density $\rho$ is in $\mathrm{kg/m^3}$, relative speed $V$ in m/s and $q$ in pascals. At fixed density, doubling speed quadruples $q$.`,
      t`With $\rho=0.2785\,\mathrm{kg/m^3}$ and $V=503\,\mathrm{m/s}$, $q\approx35.2\,\mathrm{kPa}$. Apollo 11 recorded about 35.2 kPa at 83 s. The largest reported bending moment came near 91.5 s.`
    ],
    model:'The untrimmed trajectory is fitted to peak pressure and reaches about 35.22 kPa near 82.8 s. The game’s pressure and load limits are gameplay thresholds. A flexible structural model would need the local air loads and vibration modes.',
    photo:plot('max-q','figure 4-4',56,
      'Apollo 11’s pressure curve crests about 83 seconds after liftoff. The lower curve shows Mach number still rising as the rocket climbs into thinner air.'),
    sources:[pressure,events,report('section 9.2, structural loads',131)],related:['sound-barrier','launch-weather','guidance','fins']
  },
  'launch-weather':{
    title:'The air Apollo 11 climbed through',category:ascent,
    plain:[
      'At the pad the air was warm, humid and almost still. Higher up it was colder, and the wind changed direction. Following the rocket through that air takes a whole vertical profile of weather.',
      'A tailwind takes a little speed off the airflow seen by the rocket. A crosswind changes the direction that air comes from. Both matter as the rocket approaches its highest aerodynamic load.'
    ],
    technical:[
      t`At launch the measured pressure was 102,030 Pa, temperature 302.6 K and dew point 297 K. With gas constant $R=287.05\,\mathrm{J/(kg\,K)}$, the dry estimate $\rho=p/(RT)$ gives 1.175 kg/m³. Allowing for water vapour reduces that to about 1.162 kg/m³.`,
      t`The model uses a heading of 72.058° clockwise from north for the wind projection. Near 11.4 km it estimates about 6.8 m/s of tailwind and 6.8 m/s blowing to the right. A negative crosswind reading means air moving to the left.`,
      t`The sky itself supplied a large part of the light on the pad. Interpolating the hourly readings gives about 318 W/m² on a sensor facing the Sun and 227 W/m² of diffuse light on a horizontal sensor. At a solar elevation of $36.46^\circ$ the total on level ground is $318\sin(36.46^\circ)+227\approx416$ W/m².`
    ],
    model:'Balloon and upper-air measurements constrain the profiles. Values between observations are interpolated. The launch profile blends out from 56 to 80 km. It represents one sounding without individual gusts.',
    photo:plot('weather','figure A-2',259,
      'Up the page is altitude. Across it is the direction the wind blows from. Near 16 km the trace crosses north, where 360° and 0° mean the same thing.'),
    sources:[airData,cite('AS-506 table A-2, launch-day solar radiation','https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf#page=257'),cite('NASA TM-4511, table 3.10, Patrick reference atmosphere','https://ntrs.nasa.gov/citations/19940010351'),
      cite('National Weather Service, virtual temperature','https://www.weather.gov/media/epz/wxcalc/virtualTemperature.pdf')],
    related:['weather','atmosphere','max-q','sound-barrier']
  },
  'park-insertion':{
    title:'The first orbit begins',category:ascent,
    plain:[
      'When the J-2 shuts down, Apollo keeps moving. Earth pulls it downward, but the ground curves away beneath it. The crew can now check the spacecraft before committing to the Moon.',
      'The moment of engine cutoff and the reference point used to report the orbit are ten seconds apart. Look at the climb rate as the last trace of thrust disappears.'
    ],
    technical:[
      t`The first cutoff command was at 699.34 s and insertion was reported at 709.34 s. For a circular orbit of radius $r$ from Earth’s centre, speed $v=\sqrt{\mu/r}$ and period $P=2\pi\sqrt{r^3/\mu}$. Earth’s gravitational parameter $\mu$ is about $3.986\times10^{14}\,\mathrm{m^3/s^2}$.`,
      t`Taking $r\approx6.562\times10^6\,\mathrm m$ gives about 7.79 km/s and 88.2 minutes. The flight report gives 7,793.1 m/s and 88.18 minutes for the actual, slightly elliptical orbit.`
    ],
    model:'The solver uses a 6,371 km reference sphere and a planar trajectory. The nominal insertion is about 191.2 km above that sphere. Published apogee and perigee may use a different Earth radius.',
    photo:plot('park-insertion','figure 4-5',62,
      'Start at “Insertion” over the Atlantic. The two numbered paths trace the ground below Apollo 11 as Earth turns under its orbit.'),
    sources:[report('table 4-5, parking orbit',61),trajectory,sequence],related:['earth-orbit','s-ivb','gravity-turn','tli']
  }
}

