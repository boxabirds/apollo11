// The two cuff cards are the preflight plan (S69-38898 and S69-38937).
// Status follows the actual operations, never elapsed wall or mission time.
// Journal calls locate activities, not the exact instant of every motion.
// See docs/audit/surface-record.md and the two tracks in moonwalk-teamwork.md.
import type {State} from './state.ts'
import {job} from './jobs.ts'
import {bagOffer,bagRelease,deployedAt,initialClock,leftAt,offAt,porchTime,pullAt} from './firstStep.ts'
import {lineDown,mountAfter,sinceStepOff} from './dataCamera.ts'
import {earlyClock,elapsedOutside,meetingEnd,walkOut} from './firstMinutes.ts'
import {plaque,plaqueClock,plaqueTime,plaqueSeconds} from './plaque.ts'
import {tv,tvClock,tvTime,pilotTv} from './tvTimes.ts'
import {atTable,levelTable,bagOut,atSite,markWind,stowTV} from './windTimes.ts'
import {collectorPlanted,collectorReleased} from './mesa.ts'
import {collectFoilTime,kickAt,recordedAt} from './operations.ts'
import {kitGate,flagSeconds} from './flagProgram.ts'
import {calledAt,pictureEnd} from './ceremonyTimes.ts'
import {sealBulk,returnAt} from './bulk.ts'
import {cameraLegs,bulkLegs} from './errands.ts'
import {beforeCut,afterPull,onHandle,onScoop} from './cableSnags.ts'
import {exchanges,setCamera,liftGold} from './inspection.ts'
import {deploySeconds,unloadSeconds,traverseSeconds,levelAt} from './science.ts'
import {craterInReach,runStart,trip} from './crater.ts'
import {takeAt} from './coreSetup.ts'
import {filmEvents,filmStart,filmEnd} from './goldFilm.ts'
import {ladderTime,lockFilm,magazineOff,pilotInside,secondExit,sealedAt} from './closeout.ts'

type Status='waiting'|'doing'|'done'|'skipped'
type Crew=State['astronaut']
type Read=(s:State)=>Status
type Entry={id:string,get:number,commander:string,pilot:string,note?:string,read:Read}
const row=(id:string,get:number,commander:string,pilot:string,read:Read,note?:string):Entry=>
  ({id,get,commander,pilot,read,note})
const stage=(t:number,from:number,to:number):Status=>t<from?'waiting':t<to?'doing':'done'
const work=(id:number,read:(a:Crew,s:State)=>Status,present?:(a:Crew)=>boolean):Read=>s=>{
  const a=s.astronaut
  // In a save made before a new sequence was added, finishing the
  // parent job is not evidence that the missing subtask happened.
  if(a.done>=id&&present&&!present(a))return 'skipped'
  return a.done>=id?'done':a.work!==id||a.staging?'waiting':read(a,s)
}
const task=(id:number,from=0,to=Infinity)=>work(id,a=>stage(a.workAt,from,to))
const station=(read:(a:Crew,s:State)=>Status)=>work(job.station,read)
const inspection=(from:number,to=Infinity)=>task(job.inspection,from,to)
const board=(from:number,to=Infinity)=>task(job.board,from,to)
const exit=(from:number,to:number):Read=>s=>s.astronaut.ladder>=1?'done':stage(s.astronaut.exitTime,from,to)
const outside=(from:number,to:number)=>station((a,s)=>a.pilotAt<0?'waiting':stage(elapsedOutside(s),from,to))
const tvTask=(from:number,to:number)=>station(a=>stage(tvTime(a),from,to))
const card=(at:number)=>recordedAt(job.station,at)
const still=(at:number)=>recordedAt(job.inspection,at)
const close=(at:number)=>recordedAt(job.board,at)
const met=(h:number,m:number,s:number)=>h*3600+m*60+s
const bulk=(read:(a:Crew)=>Status,present?:(a:Crew)=>boolean)=>work(job.bulk,read,present)
const collecting=(a:Crew)=>!a.mobility||a.mobility.stage==='collect'
const trial=(which:'trial'|'call'|'scuff'):Read=>s=>{
  const a=s.astronaut
  if(!a.mobility){
    // Before mobility.ts the call concluded the flag ceremony.
    if(which==='call')return task(job.flag,calledAt)(s)
    return task(job.bulk)(s)
  }
  if(a.done>=job.bulk)return 'done'
  if(a.work!==job.bulk||a.staging)return 'waiting'
  const stages=['trial','call','scuff','collect']
  return stage(stages.indexOf(a.mobility.stage),stages.indexOf(which),stages.indexOf(which)+1)
}
const noTrip=(s:State)=>{
  const a=s.astronaut
  return a.done>=job.reflector&&(a.work>=job.coreA||a.done>=job.coreA||!craterInReach(s))&&a.trip!==trip.back
}
const foilShot:Read=s=>{
  const a=s.astronaut
  if(a.windAt==null&&(a.done>=job.station||a.work===job.station&&a.pilotAt>=0))return 'skipped'
  return station(a=>stage(a.windAt??0,markWind,stowTV))(s)
}
const [ladder,east]=exchanges
const film=(from:number,to:number)=>work(job.seal,a=>a.filmAt==null?'skipped':
  a.workAt<filmStart?'waiting':stage(a.filmAt,from,to),a=>a.filmAt!=null)
// The pilot's photograph stops can slip behind the scoop clock. Wait
// for his own errand and camera, even when detouring around the player.
const panorama=bulkLegs.length-7
const outing=(from:number,to:number)=>bulk(a=>!collecting(a)||!a.pilotCamera?'waiting':
  stage(a.errand?.leg??cameraLegs.take,from,to))
export const surfaceWork=[
  // One Small Step. The sample and TV operations start before both men are out.
  row('porch',porchTime,'Back out of the hatch','Guide the life support pack',exit(0,bagOffer)),
  row('rubbish',initialClock(bagOffer),'Drop the rubbish bag','Pass the bag through the hatch',exit(bagOffer,bagRelease)),
  row('bay',initialClock(pullAt),'Lower the equipment bay','',exit(bagRelease,deployedAt)),
  row('first-step',initialClock(leftAt),'Test the ladder and step down','',exit(deployedAt,offAt),
    'The mission report puts first contact at 109:24:15. The journal places firm footing two seconds later.'),
  row('transfer',met(109,26,54),'Mount the still camera','Send down the still camera',s=>
    s.astronaut.done?'done':s.astronaut.ladder<1?'waiting':stage(sinceStepOff(s),lineDown[0],mountAfter[1])),
  row('first-sample',recordedAt(job.contingency,7.86),'Collect the contingency sample','Guide the pocket stowage',task(job.contingency)),
  row('descent',earlyClock(0,0),'Photograph the descent','Climb down to the surface',outside(-walkOut,ladderTime)),
  row('balance',earlyClock(ladderTime+3,0),'Try three jumps','Test balance and movement',outside(ladderTime,ladderTime+20)),
  row('footpads',earlyClock(ladderTime+27,0),'Photograph the footpads','Examine the soil by Eagle',outside(ladderTime+20,meetingEnd)),
  row('cover',earlyClock(meetingEnd,0),'Roll back the thermal cover','',station((a,s)=>
    elapsedOutside(s)<meetingEnd&&a.joined?'waiting':stage(a.workAt,0,4.21))),
  row('plaque',plaqueClock(plaque.read[0]),'Uncover and read the plaque','Describe the plaque to Houston',
    station(a=>a.workAt<4.21?'waiting':stage(plaqueTime(a),0,plaqueSeconds))),
  row('tv',tvClock(0),'Set up the TV camera','',tvTask(.001,tv.pan[0])),
  row('lead',tvClock(tv.cable),'','Feed out the TV cable',tvTask(pilotTv.walk[0],pilotTv.pull[1])),
  row('tv-pan',tvClock(tv.pan[0]),'Pan the TV camera','',tvTask(tv.pan[0],tv.final[1])),
  row('table',met(110,1,26),'','Raise the equipment table',station(a=>a.windAt==null?
    stage(a.workAt,8.18,12.411):stage(a.windAt,atTable,levelTable))),
  row('weigh-bag',met(110,1,26),'','Hang the weigh bag',station(a=>a.windAt==null?
    stage(a.workAt,6.03,12.411):stage(a.windAt,levelTable,bagOut))),
  row('carry-foil',met(110,2,20),'','Take the collector to the site',station(a=>a.windAt==null?
    stage(a.workAt,12.411,25.625):stage(a.windAt,bagOut,atSite))),
  row('plant-foil',card(collectorPlanted),'','Extend and plant the foil',task(job.station,25.625,collectorPlanted)),
  row('foil-pictures',met(110,3,24),'Photograph the collector','',foilShot,'AS11-40-5872 and 5873. The two shutter times are estimates.'),
  row('check-shadow',card(collectorReleased),'','Check the staff’s shadow',task(job.station,collectorPlanted,collectorReleased)),
  row('sampler',card(kickAt),'','Kick the sampler handle clear',task(job.station,collectorReleased,kickAt)),
  row('flag-kit',card(kitGate+5.105),'Open the flag carrier','Take the lower staff',task(job.station,kickAt)),
  row('flag',recordedAt(job.flag,5.137),'Extend the crossbar and plant the staff','Help extend the rod and spread the flag',task(job.flag,0,flagSeconds)),
  row('salute',recordedAt(job.flag,flagSeconds),'Photograph the salute','Salute at the flag',task(job.flag,flagSeconds,pictureEnd)),
  // Mobility and Photography. The same tool clock pauses during both catches.
  row('bulk-prep',met(110,12,32),'Put the camera on the table','Try walking, running and turning',trial('trial')),
  row('call',met(110,16,30),'Speak to the President','Join the call at the flag',trial('call')),
  row('scuff',met(110,18,31),'Prepare the scoop','Test how the dust moves',trial('scuff')),
  row('free-toe',met(110,22,41),'Lift the lead on the scoop','Clear the lead from the right boot',
    bulk(a=>!collecting(a)?'waiting':!a.wire?'skipped':onScoop(a)?'doing':a.workAt<beforeCut?'waiting':'done',a=>!!a.wire)),
  row('bulk',met(110,23,32),'Collect the bulk sample','',
    bulk(a=>!collecting(a)?'waiting':stage(a.workAt,beforeCut+.001,returnAt)),'The time of the first cut is estimated.'),
  row('boot-print',met(110,24,35),'','Photograph the bootprints',outing(cameraLegs.take,cameraLegs.boot+1)),
  row('light',met(110,27,1),'','Compare light and texture',outing(cameraLegs.boot+1,panorama)),
  row('panorama',met(110,31,28),'','Make a panorama of the site',outing(panorama,panorama+3)),
  row('bulk-lid',recordedAt(job.bulk,sealBulk),'Pack and seal box 1003','',task(job.bulk,returnAt)),
  row('inspect',still(7),'Check the equipment table','Inspect Eagle and photograph the plaque',inspection(0,ladder.offer[0])),
  row('camera-pass',still(16),'Receive the still camera','Pass the camera at the ladder',inspection(ladder.offer[0],ladder.take[1])),
  row('sample-area',still(28),'Photograph the sampling area','',inspection(ladder.take[1],setCamera[0])),
  row('camera-back',still(36),'Leave the camera on the table','Retrieve the still camera',inspection(setCamera[0],liftGold[0]),
    'The return via the table is uncertain. The photographs identify who held the camera next.'),
  row('stereo',still(49),'Take stereo close-ups of soil','Photograph the site from the crater',inspection(liftGold[0],82)),
  row('gear',still(88),'Check the landing gear','Photograph the east leg',inspection(82,east.offer[0])),
  row('east',still(126),'Take the camera at the east leg','Pass the still camera back',inspection(east.offer[0])),
  // Science bay, survey and return to the table. The pilot can wait with
  // the two instruments until the commander leaves a clear path.
  row('science-bay',recordedAt(job.fetch,5.62),'Photograph the science bay','Unload the seismometer and reflector',task(job.fetch,0,unloadSeconds)),
  row('traverse',met(110,58,16),'Photograph the traverse','Carry both instruments',s=>{
    const a=s.astronaut
    if(a.done>=job.reflector||a.work===job.reflector&&!a.staging)return 'done'
    if(a.done<job.fetch&&(a.work!==job.fetch||a.workAt<unloadSeconds))return 'waiting'
    return stage(a.carryTime,0,traverseSeconds)
  }),
  row('reflector',recordedAt(job.reflector,1.87),'Aim the lunar reflector','Set down the experiments',task(job.reflector,0,levelAt)),
  row('seismometer',recordedAt(job.reflector,levelAt),'Photograph the instruments','Level the seismometer and open the arrays',task(job.reflector,levelAt,deploySeconds)),
  row('little-west',runStart,'Take a panorama at Little West','',s=>{
    const a=s.astronaut
    if(noTrip(s))return 'skipped'
    if(a.done>=job.coreA||a.work===job.coreA)return 'done'
    if(a.done!==job.reflector||a.tripTime<=0)return 'waiting'
    return a.trip===trip.back&&a.gold&&a.gold.frame>0?'done':'doing'
  },'Walking straight to the sample table leaves this trip out.'),
  row('second-box',runStart,'','Open box 1004 and prepare the tube',s=>{
    const a=s.astronaut
    if(a.done>=job.coreA||a.work===job.coreA&&!a.staging)return 'done'
    if(a.boxPrep==null)return 'waiting'
    return stage(a.boxPrep,0,takeAt)
  },'The order of the pilot’s preparations comes from the crew debrief. Their exact times are estimates.'),
  row('first-core',recordedAt(job.coreA,6.3),'Photograph the first core','Drive and extract the first tube',task(job.coreA,0,afterPull)),
  row('free-heel',met(111,15,57),'Turn right to free the heel','Lift the lead with the extension',
    work(job.coreA,a=>!a.wire?'skipped':onHandle(a)?'doing':a.workAt<afterPull?'waiting':'done',a=>!!a.wire)),
  row('second-core',recordedAt(job.coreB,6.3),'Cap and stow the cores','Take the second core',task(job.coreB)),
  row('tools',recordedAt(job.tools,4.93),'Take the tongs and bag','',task(job.tools)),
  row('recover-foil',recordedAt(job.tools,4.93),'','Recover the solar wind foil',s=>{
    const a=s.astronaut
    return a.done<job.coreB?'waiting':stage(a.foilTime,0,collectFoilTime)
  }),
  row('basalt',recordedAt(job.basalt,3.14),'Bag the basalt sample','',task(job.basalt),
    'One rock, sample 10072, stands for the documented collection.'),
  row('stereo-film',111*3600+filmEvents[0][1],'','Take out the stereo film',film(0,36)),
  row('pocket',111*3600+filmEvents[4][1],'Put the film in the pilot’s pocket','Help close the pocket',film(36,47)),
  row('seal',met(111,25,4),'Close box 1004 and stow the camera','Prepare for boarding',
    work(job.seal,a=>a.filmAt!=null&&a.filmAt<filmEnd?'waiting':stage(a.workAt,filmStart,Infinity))),
  row('pilot-in',met(111,27,23),'Bring the first box to the ladder','Climb back into Eagle',board(0,pilotInside)),
  row('bulk-lift',close(pilotInside),'Send up the bulk sample box','Haul up the first box',board(pilotInside,magazineOff)),
  row('magazine',close(magazineOff),'Recover the dropped magazine','',board(magazineOff,lockFilm)),
  row('second-lift',close(lockFilm),'Secure and send the second box','Receive box 1004 and the film',board(lockFilm,secondExit)),
  row('commander-in',close(secondExit),'Climb the ladder and enter Eagle','Guide the pack through the hatch',board(secondExit,sealedAt)),
  row('seal-hatch',close(sealedAt),'Seal the hatch','',board(sealedAt))
]
export function crewList(s?:State){
  return surfaceWork.map(({read,...row})=>({...row,state:s?read(s):'waiting' as Status}))
}
