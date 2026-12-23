import {headMeshes} from '../world/headMeshes.ts'
import {suitHit} from './suitHits.ts'
import {through} from './ejecta.ts'
import {opticalDepth} from './grains.ts'
import {cmJets} from '../data/cmJets.ts'
import type {Phase} from '../flight/state.ts'
import type {Frame} from '../gpu/geometry.ts'
import type {Hit} from '../gpu/picker.ts'
import {launch,launchTopic} from './launch.ts'
import {controls,controlTopic} from './controls.ts'
import {entry} from './entry.ts'
import {orbits} from './orbits.ts'
import {surface} from './surface.ts'
import {spacecraft} from './spacecraft.ts'
import {making} from './making.ts'
import type {Library} from './types.ts'

export const library:Library={...launch,...orbits,...spacecraft,...controls,...surface,...entry,...making}
export const opening:Record<Phase,string>={
  arm:'access-arm',hatch:'cm-console',ready:'countdown',count:'countdown',sic:'s-ic',sii:'s-ii',sivb:'s-ivb',
  park:'earth-orbit',tli:'tli',separate:'adapter',transpose:'docking',extract:'docking-ring',outward:'transfer',
  loi:'moon',capture:'capture',orbit:'lunar-orbit',undock:'lander',doi:'doi',low:'lunar-orbit',pdi:'lunar-landing',
  brake:'lunar-landing',approach:'lm-programs',final:'descent-engine',landed:'footpad',eva:'eva',
  return:'lander',rise:'ascent-engine',rendezvous:'rendezvous',dock:'docking',link:'docking-ring',
  tei:'trans-earth-injection',depart:'trans-earth-injection',inward:'transfer',service:'service-module',
  orient:'entry-interface',entry:'heat-shield',drogue:'drogue',mains:'main-chute',splash:'uprighting',complete:'pacific'
}

const areas:Record<string,string>={
  'command-windows':'commandPanes portFrames portGlass boostMasks',
  hatch:'unifiedHatch hatchFrame hatchDoor', 'docking-ring':'forwardHatch cabinHatch ringAssembly releaseRing',
  probe:'probe pitchArms drogue stowed', alignment:'coas coasReticle', 's-band':'antenna', 'escape-tower':'cover',
  'lunar-hatch':'lunarHatch lunarLatch', 'lm-console':'lunarPanels', 'landing-gear':'strut piston truss strutPair',
  footpad:'shoe', ladder:'stair', 'lunar-contact':'probes feeler', 'plaque-call':'plaqueCover',
  'cm-console':'selector toggle guard cmToggle cmCentre cmCover cmStripedCover cmKnob',annunciator:'warningLight lens',meters:'meterNeedle cmNeedle cmPointer', 'access-arm':'placard',
  helmet:'helmet openHelmet goldVisor clearVisor pressureHelmet bubble helmetBag', suit:'arm torso padTorso pilotTorso padRing suitPatch suitTag leg cabinBoot','white-room':'airUnit airCoil hoseLink hoseJoint padCap leadCap padShoe padChair', plss:'lifeSupport', rcu:'rcu','oxygen-dial':'rcuNeedle',
  'grip-test':'gripGauge', glove:'glove gripGlove ivaGlove ivaGrip ivaFist', overshoe:'boot', 'cabin-clothes':'jacket jacketTag collarCap flightSleeve flightLeg bootie hand handGrip handFist',
  intercom:'carrier carrierLander carrierPilot headset headsetClip '+headMeshes.join(' '),
  flag:'flag', 'flag-staff':'flagpole flagTop flagHinge flagSlide',
  'flag-carrier':'flagWrap flagBracket flagSpring flagPin flagStrip flagLiner',
  mesa:'mesa mesaCase mesaPull mesaApron mesaRack mesaBar mesaBlanket mesaRoll mesaTape mesaTab mesaLoop sampleTable',
  'solar-wind':'windFoil windPole windFoot windHead windReel windSection swcRack swcStrap swcPivot',
  'thigh-pocket':'pocket pocketSag pocketLip flap',scoop:'fieldGrip fieldRing fieldStem clevis',
  'bag-sample':'bagRim bagBase', 'bulk-scoop':'bulkPan bulkClamp bulkRim bulkBase bulkHook soilCharge looseGrain',
  'surface-camera':'filmBody','film-magazine':'filmBack filmLock filmSnap','sample-box':'rockBox rockLid srcBail rockCam',
  tongs:'tongs tongJaw tongSlide', hammer:'hammer', 'core-tube':'coreTube coreBit coreCoupling corePlug extension',
  'drive-core':'coreSoil', 'tool-tether':'lecHook','jettison-bag':'jettBag', 'sample-10072':'sample10072',basalt:'basalt basalt1 basalt2 basalt3 boulder',breccia:'breccia breccia1 breccia2 breccia3',scoria:'scoria scoria1 scoria2 scoria3',
  seq:'seqSide seqUpper seqLower seqTape seqStripe foilSleeve seqSeal seqBlanket seqStop seqRail seqTraveller seqHook seqCarrier seqPin seqClip seqLoop seqDoorLoop', 'solar-panel':'solarWing',
  pallet:'scienceLever sciencePivot scienceTube sciencePin scienceBoom',
  'tv-broadcast':'tvCamera tvTripod tvTripodLeg',
  'stereo-camera':'closeupCamera stereoTrigger goldCover coverPull goldKnife goldCatch goldCassette',
  'utility-pocket':'utilityPocket utilityFlap utilityTab',
  retroreflector:'reflector laserPanel laserCover laserRing laserCrank laserTrigger',level:'laserBubble seismoBall','corner-cube':'laserCube',
  seismometer:'seismic seismoStrap seismoLink seismoCatch','antenna-pse':'seismoAntenna',
  'apex-cover':'apexCover', 'recovery-deck':'recoveryDeck','main-chute':'mainPack canopy',riser:'cable',bag:'bagTie',
  beacon:'beacon',vhf:'whip','recovery-force':'seaKing sideStroke frogman frogmanArm frogmanHand collarPiece frogmanHood'
}
export const part=new Map(Object.entries(areas).flatMap(([slug,names])=>names.split(' ').map(id=>[id,slug] as const)))
const material:Record<number,string>={
  10:'flag',11:'main-chute',17:'suit',43:'moon',51:'bag-sample',54:'bag',61:'corner-cube',70:'command-windows',
  63:'glove',64:'glove',65:'glove',66:'glove',67:'suit',68:'suit',69:'suit'
}
const backdrop:Record<number,string>={
  1:'earth',2:'clouds',3:'atmosphere',4:'moon',5:'sun',6:'stars',7:'pacific',8:'terminator',
  9:'wave',10:'dye',11:'spray',12:'pad-39a',102:'plume',103:'plume',104:'plume',105:'plasma',106:'ejecta',107:'ullage',
  201:'umbilicals',202:'clouds',203:'plume',204:'plume',205:'plume',206:'clouds',207:'sun',208:'dust',209:'recovery-force'
}
const printReach=.23 // metres from the centre of a print to its farthest edge
function soil(f:Frame,x:number,z:number){
  const tracks=f.tracks
  if(!tracks)return f.altitude>1000?'crater':'regolith'
  // Respect the complete contact history. A boot across a scoop cut is
  // still a boot, and bare soil beside a narrow tool path stays bare.
  let newest=-Infinity,article='regolith'
  for(const m of tracks.marks){
    if(m.time<newest)continue
    const dx=x-m.x-tracks.x,dz=z-m.z-tracks.z
    if(Math.abs(dx)>printReach||Math.abs(dz)>printReach)continue
    const c=Math.cos(m.yaw),s=Math.sin(m.yaw)
    const across=c*dx-s*dz,along=s*dx+c*dz-.05
    if(Math.hypot(across,Math.max(0,Math.abs(along)-.0889))<.0872){
      article='footprint';newest=m.time
    }
  }
  for(const cut of tracks.cuts??[]){
    const time=cut.time??Infinity
    if(time<newest)continue
    const dx=x-cut.x,dz=z-cut.z
    if(cut.progress>=0){
      if(Math.hypot(dx,dz)>.032)continue
      article='drive-core'
    }else{
      const c=Math.cos(cut.yaw),s=Math.sin(cut.yaw)
      const blade=(cut.meanDepth??0)>0
      const across=c*dx-s*dz,start=blade?.2105:.213
      const along=s*dx+c*dz+start
      if(Math.abs(across)>(blade?.056:.05)||along<0||along>-.421*cut.progress)continue
      article=blade?'bulk-scoop':'scoop'
    }
    newest=time
  }
  return article
}
export function topic(hit:Hit,f:Frame):string|undefined{
  const {kind:k,id,variant}=hit
  if(f.grainCount&&opticalDepth(f,hit)>.083)return 'dust'
  if(k===-207&&f.mode===4)return 'beacon'
  if(k===-104){
    // identifyJet packs exit radius in metres, axial power and length.
    const mm=Math.round(hit.local[0]*1000)
    if(mm===764)return 'descent-engine'
    if(mm===478)return 'ascent-engine'
    if(mm===1240)return 'sps'
    if(mm===37)return 'cm-jets'
    if(mm>0&&mm<200)return 'rcs'
  }
  if(k<0)return backdrop[-k]
  const first=controlTopic(hit,f)??launchTopic(hit,f)
  if(first)return first
  const [x,y,z]=hit.local,r=Math.hypot(x,z)
  if(k===19||id==='terrain')return soil(f,hit.position[0],hit.position[2])
  if(variant===1&&(id==='soilCharge'||id==='looseGrain'))return 'contingency'
  if(k===18)return variant===1?'pilot-chute':'drogue'
  if(id==='command'||id==='recovered'){
    if(cmJets.some(j=>Math.hypot(x-j.exit[0],y-j.exit[1],z-j.exit[2])<.126))return 'cm-jets'
    if(y<.22)return 'heat-shield'
    if(y>2.27)return id==='command'?'apex-cover':'recovery-deck'
    return k===70?'command-windows':'command-module'
  }
  if(id==='service'){
    if(y< -4.30&&r<1.33)return 'sps'
    if(Math.abs(y+1.15)<.58&&r>1.98)return 'rcs'
    return 'service-module'
  }
  const gear=suitHit(hit)
  if(gear)return gear[0]
  if(k===96)return 'plaque-call'
  if(id==='descent')return y<1.39&&r<.81?'descent-engine':'thermal-blanket'
  if(id==='upper'){
    if(y<3.46&&r<.53)return 'ascent-engine'
    if(Math.abs(Math.abs(x)-1.685)<.42&&Math.abs(Math.abs(z)-1.432)<.43&&Math.abs(y-4.62)<.47)return 'rcs'
    if(y>6.04&&r<.65)return 'docking-ring'
    if(z>1.32&&Math.abs(x)>.36&&Math.abs(x)<1.06&&y>4.81&&y<5.5)return 'lpd'
    if(z>1.8&&Math.abs(x)<.55&&y>3.66&&y<5.2)return 'lunar-hatch'
    return 'lander'
  }
  return part.get(id)??material[k]
}
export function pickedPlace(h:Hit,f:Frame){
  const gear=suitHit(h)
  if(gear)return gear[1]
  if(h.kind===-106)return 'Light through this sightline · '+through(h.local[0])
  // identifyGlobe encodes the Earth-fixed normal in x,y,z. In atmosphere
  // the weather pass returns a view ray instead, with no surface intercept.
  if(![-1,-2,-8].includes(h.kind)||f.air>.45||f.mode===4||f.mode===5)return
  const [x,y,z]=h.local
  const coord=(a:number,pos:string,neg:string)=>Math.abs(a*180/Math.PI).toFixed(1)+'°'+(a>=0?pos:neg)
  return coord(Math.asin(Math.max(-1,Math.min(1,z))),'N','S')+' '+coord(Math.atan2(y,x),'E','W')
}

const normalise=(s:string)=>s.normalize('NFKD').toLocaleLowerCase('en').replace(/[^a-z0-9]+/g,' ').trim()
const index=Object.entries(library).map(([id,a])=>({
  id,title:normalise(a.title),keywords:normalise(a.category+' '+id),
  text:normalise([...a.plain,...a.technical,a.photo?.caption??'',a.photo?.credit??'',...(a.alternatives??[]).map(p=>p.credit+' '+p.caption),...(a.related??[]).map(other=>library[other].title)].join(' '))
}))
export function search(query:string){
  const terms=normalise(query).split(' ').filter(Boolean)
  return index.flatMap(({id,title,keywords,text})=>{
    let score=0
    for(const q of terms){
      if(title.includes(q))score+=6
      else if(keywords.includes(q))score+=3
      else if(text.includes(q))score++
      else return []
    }
    return [{id,score}]
  }).sort((a,b)=>b.score-a.score).map(a=>a.id)
}
