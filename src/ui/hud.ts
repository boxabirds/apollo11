import {activeCabin} from '../flight/cabinFlight.ts'
import {cabinPanel,cabinMarkup} from './cabinPanel.ts'
import {handoverRange} from '../flight/crewWalk.ts'
import {setupNote} from '../flight/coreSetup.ts'
import {atWork,mobilityTask} from '../flight/mobility.ts'
import {workProgress} from '../flight/operations.ts'
import {axes} from './axes.ts'
import {aim,control,goalSpeed,readout,Trend} from './aim.ts'
import {asked,isCutoff,launchSteps,lunarOrbit,moonReach,offered,timed,timedStep,untilMoment} from '../flight/handsOn.ts'
import {routine} from '../flight/checklist.ts'
import {brief,groundLabel,ringGoal,sightGoal} from './task.ts'
import type {Cue} from './control.ts'
import {lunarHeight} from '../flight/lunar.ts'
import {aimError,tolerance,seismicDeployment} from '../flight/science.ts'
import {job,route as fieldRoute,fieldGuide,inspecting,isCore,aligning} from '../flight/fieldwork.ts'
import {oxygenFraction,reserve} from '../flight/lifeSupport.ts'
import {tubeDrive} from '../flight/coring.ts'
import {egressGuide,firstFocus,firstView} from '../flight/firstStep.ts'
import {splitMotion} from '../world/vehicles.ts'
import {rendezvousTurn} from '../world/rcs.ts'
import {activePulse,driftAfterRelease,maneuver,reboardingStep,relativePosition,turning} from '../flight/rendezvous.ts'
import {turnEnd,inspection,stationAge,pullback,retract,retractStart,jetThrust,assistedCap,closingTarget,contactLimit} from '../flight/docking.ts'
import {gearTime} from '../flight/gear.ts'
import {clearTime} from '../flight/entryTurn.ts'
import {horizontalRate,rateCommand} from '../flight/pilot.ts'
import {driftLimit} from '../flight/landing.ts'
import {pitchProgram} from '../flight/saturn.ts'
import {firstLight,firstEarthrise,lastSunset,ridgeSunrise,shadowStart,shadowEnd} from '../flight/pace.ts'
import {entryPropellant,mainSwitch,drogueAlt,pressureAltitude} from '../flight/entry.ts'
import {surfaceWind} from '../flight/entryMotion.ts'
import {serviceMotion} from '../flight/service.ts'
import {bagFill} from '../flight/flotation.ts'
import {GET,moonAt,relative} from '../flight/transfer.ts'
import {APS,faceUp,verticalSpeedFor} from '../flight/eagle.ts'
import {lunarTrack} from '../flight/lunar.ts'
import {signedGET,hatchClose,recordSampleMass} from '../flight/missionTime.ts'
import {hatchDistance} from '../flight/state.ts'
import {cabinSeats} from '../flight/clothing.ts'
import {hasCockpit} from '../world/cockpit.ts'
import {inCabin} from '../world/cabin.ts'
import {inEagle,lmReadings} from '../world/lmCabin.ts'
import {siteAhead} from '../flight/landingRun.ts'
import {coordinates,groundTrack} from "../flight/geography.ts"
import {Mission,sequenced,stageWindow} from '../flight/mission.ts'
import {phases,chapterIndex,between,isMoon,isDock,isCoast,type State,type Phase} from '../flight/state.ts'
import {EARTH,MOON,ROT,speed} from '../flight/dynamics.ts'
import {objective,blockingPilot,tasks} from '../flight/eva.ts'
import {firstFrame,frameCount,framesTaken,posing,framingEagle,panSeconds} from '../flight/crater.ts'
import {DEG,clamp} from '../flight/math.ts'
import {ground} from '../flight/terrain.ts'
import {V,type Camera} from '../gpu/geometry.ts'
import {app,$,icon,tool,learnTool,put,markup,duration,levels,prefs,two,esc} from './kit.ts'
import {cameras} from '../world/world.ts'
import {cameraLabel,viewChoices,viewName,grouping,type Group} from '../flight/crewViews.ts'
import {tvAvailable,tvViewName,viewTip} from '../flight/television.ts'
import {tvStage} from '../flight/tvDeploy.ts'
import {learnHintText} from './learnHint.ts'
import {originLabel,type Transmission} from '../sound/missionVoices.ts'
import {readingTime} from '../sound/radioQueue.ts'
import './radio.css'
import {SurfaceChecklist,checklistButton} from './surfaceChecklist.ts'
import {approachAt,earthsetAt} from '../flight/journey.ts'
import {estimateNote} from './estimates.ts'
import {recoveryNews} from '../flight/recoveryForce.ts'
import {playbackBar} from './playback.ts'
import {PresentationTime} from './present.ts'
import {MissionTimeNotice,RateNotice,rateText} from './rateNotice.ts'

// Flight Journal 127:50 to 127:55. Armstrong rolled first to keep the Sun out of the windows.
const dockingTurnHint={roll:'Eagle rolls first, to keep the Sun out of its windows.',pitch:'Eagle pitches over to point its docking port at Columbia.',trim:'Eagle turns a little more, until its target lines up for Columbia.'}
const yawCorrected=retractStart('dock')+4.5 // seconds after contact, when the swing has almost gone
export const touch=()=>matchMedia('(pointer: coarse)').matches||navigator.maxTouchPoints>0
export function coastJump(m:Mission){
  const s=m.s
  if(offered(m)||asked(m))return false
  if((s.phase==='link'||s.phase==='tei'||s.phase==='landed'||s.phase==='return')&&s.order)return true
  if(s.phase==='orbit'&&s.leg===1||s.phase==='separate'||s.phase==='extract')return false
  return isCoast(s.phase)&&!!(s.order||s.leg||s.phase==='low'||s.phase==='rendezvous')
}
export function stepAction(m:Mission):[string,string,boolean?]{
  const s=m.s,p=s.phase,d=s.descent,a=s.astronaut
  if(activeCabin(s))return ['','']
  const when=duration(m.pending)
  const own=timedStep(m)
  if(own)return [own,'']
  if(p==='separate'){
    if(!s.running)return ['Separate Columbia','Release the four panels to uncover Eagle.']
    const step=s.age<20?'Engine cutoff. Earth is falling away.':s.time<11103.9?'Coasting with Eagle inside the adapter.':'Turning to the separation attitude.'
    return [s.order?'Separation armed':'Arm separation',step+' Release in '+when+'.',s.order]
  }
  if(p==='extract'){
    if(!s.running)return ['Extract Eagle','Pull the lunar module clear of the third stage.']
    return [s.order?'Extraction armed':'Arm extraction','Docking rings locked. Release Eagle from the stage in '+when+'.',s.order]
  }
  if(p==='park'&&s.order)return [m.fast?'Go faster':'Advance to restart',
    s.time<lastSunset?'Coasting over Earth. Restart in '+when+'.':'S-IVB restart in Earth’s shadow in '+when+'.']
  if(p==='orbit'&&s.leg===0&&s.time<firstEarthrise+80){
    const lens=s.time<firstEarthrise?'Earthrise in '+duration(firstEarthrise-s.time)+'. Houston is behind the Moon.':'Earth in view. Houston has the signal again.'
    return [s.order?m.fast?'Go faster':'Advance to burn':'Arm circularization',lens]
  }
  if(p==='low')return [m.fast?'Go faster':'Advance to descent',s.time<ridgeSunrise?
    'Coasting in lunar shadow. Sunrise in '+duration(ridgeSunrise-s.time)+'.':'Eagle is flying feet first. Braking starts in '+when+'.']
  if(p==='outward'&&s.time>=approachAt)return ['',s.time<earthsetAt?'Earth is setting behind the Moon.':'Flying behind the Moon. Preparing for lunar orbit insertion.']
  if(p==='outward'&&s.leg&&s.time>shadowStart-60&&s.time<shadowEnd+600)return ['','In the Moon’s shadow. Earthlight shows the dark side, and the Sun’s corona glows behind it.']
  if((p==='outward'||p==='inward')&&s.leg&&m.travelling)return ['',p==='outward'?'The midcourse correction is complete. Closing on the Moon.':'Returning to Earth after the midcourse correction.']
  if((p==='outward'||p==='inward')&&s.order&&!m.rate&&!m.hard)return [m.fast?'Correction armed':'Advance to crossing','Correction armed. Following the transfer to '+(p==='outward'?'the Moon.':'Earth.'),m.fast]
  if(p==='outward'&&s.age<12&&!s.order)return ['Approve correction',s.age<9?'Eagle is leaving the adapter. Watch the engine bell clear the rim.':'The third stage is clear. Confirm the midcourse burn.']
  if(p==="orbit"&&s.leg===1)return ["","Circularization burn. Engine cutoff in "+when+"."]
  if(p==='rendezvous'){
    const pulse=activePulse(s)
    const action=['Coast to first burn','Coast to orbit match','Coast to intercept','Advance to braking','Hold formation','Take Columbia’s controls'][s.leg]
    const turn=rendezvousTurn(s)
    const hint=pulse?'Firing two jets for '+(pulse.end-s.time).toFixed(1)+' s.':
      turn?turn.stage?dockingTurnHint[turn.stage]:'Short jet pulses turn Eagle for the next burn.':
      s.leg===5?s.time<turning.pitched?'Both spacecraft are holding position.':s.time<turning.trim?'Eagle’s guidance platform has locked up. The crew hold attitude on the backup system.':'Eagle holds still. Next, you fly Columbia.':'In '+when+', '+maneuver[s.leg]+'.'
    return [m.fast?'Go faster':action,hint]
  }
  if(p==='landed'&&s.order)return [m.fast?'Go faster':'Advance to moonwalk','Preparing for EVA. Hatch opens in '+when+'.']
  if(p==='return'&&s.order)return [m.fast?'Go faster':'Advance to liftoff','Crew rest and ascent checks. Liftoff in '+when+'.']
  if(p==='link'&&s.order)return [m.fast?'Go faster':'Advance to release',reboardingStep(s.time)+' Releasing Eagle in '+when+'.']
  if(p==='tei'&&s.order){
    const cue=['Separating from Eagle.',s.time<GET.finalSep-803?'Coasting clear of Eagle.':
      s.time<GET.finalSep-90?'Jet pulses turn Columbia for clearance.':'Holding clearance attitude.',
      'Firing four service module jets.',s.time>GET.tei-450&&s.time<GET.tei-27?'Jet pulses align the main engine.':'Coasting to the return burn.'][s.leg]
    const next=['Clearance coast','Thruster firing','Cutoff','Ignition'][s.leg]
    return [m.fast?'Go faster':'Advance to '+next.toLowerCase(),cue+' '+next+' in '+when+'.']
  }
  if(coastJump(m)){
    const label=s.leg?'Advance to arrival':'Coast to burn'
    return [m.fast?'Go faster':label,'Next maneuver in '+when+'.']
  }
  if(sequenced.includes(p)){
    if(s.leg)return ['','Coasting to the next maneuver.']
    const name=p==='sic'?'Arm S-IC separation':p==='sii'?!s.tower&&!m.guided?'Arm tower jettison':'Arm S-II separation':p==='sivb'?'Arm cutoff':p==='park'?'Arm lunar injection':p==='orbit'?'Arm circularization':'Approve correction'
    if(s.order)return ['Armed',(p==='sic'?'The first stage drops away':p==='sii'?!s.tower&&!m.guided?'The escape tower lets go':'The second stage drops away':p==='sivb'?'Engine cutoff in Earth orbit':'The next burn starts')+' in '+when+'.',true]
    if(!m.guided&&between(p,'sic','sivb')&&m.pending>stageWindow)return [name,'Arm in the last 15 seconds. Window opens in '+duration(m.pending-stageWindow)+'.',m.medium]
    return [name,s.hold?'Flight paused at the decision point. Confirm to proceed.':'Confirm before the burn window closes in '+when+'.']
  }
  switch(p){
    case 'arm':return [s.walk?'Stop walking':'Cross access arm','Board Columbia through the white room.']
    case 'hatch':return ['Check intercom','Confirm crew communications. The hatch closes at '+signedGET(hatchClose,false)+'.']
    case 'ready':return ['Ready for launch','Launch control ran the count. Confirm to begin the final count.']
    case 'count':return ['','Ignition sequence in progress.']
    case 'tli':{
      const light=firstLight-s.time
      const whenLit=light>4?'Sunrise in '+duration(light):light>-12?'Sunrise over the Pacific':'Accelerating toward the Moon'
      const pitch='Follow the target pitch, '+pitchProgram(s.time).toFixed(1)+'°'
      return [s.manualInjection?'Return to guidance':'Take pitch control',(s.manualInjection?pitch:whenLit)+'. Cutoff in '+when+'.']
    }
    case 'dock':case 'transpose':
      if(s.docking.roll>0)return ['',s.age<2?'Watch the four adapter panels release.':s.age<20?'Columbia is backing away from the third stage.':'The command module pilot is turning Columbia.']
      if(s.docking.contactAge>=0)return ['',s.docking.contactAge<retractStart(p)?'Soft capture. Hold translation.':p==='dock'&&s.docking.contactAge<yawCorrected?'Eagle has swung out of line. Both crews are correcting it.':'Probe retracting. Waiting for all twelve latches.']
      if(!m.hard&&!s.docking.auto){
        const d=s.docking
        if(d.az<-.001&&d.closing>.005){
          const stop=d.closing**2*s.telemetry.mass/(8*jetThrust)
          return ['Assist docking','Braking · '+stop.toFixed(2)+' m to stop at full thrust.']
        }
        if(d.closing>=assistedCap-1e-6)return ['Assist docking','Speed limit reached. Hold '+control(s,'Back')+' to slow down.']
      }
      return [m.hard?'':s.docking.auto?'Take control':'Assist docking','Align both axes. Close below 0.25 m/s at contact.']
    case 'loi':return ['Start capture burn','Fire the service engine to enter lunar orbit.']
    case 'capture':return ['',s.hands==='crew'?'The computer stops the engine in '+when+', then Earthrise.':'Braking behind the Moon. Cutoff in '+when+', then Earthrise.']
    case 'undock':
      if(!s.gear)return ['Deploy gear and undock','Transfer to Eagle and extend the landing legs.']
      if(s.leg===1)return ['Descent orbit armed',s.time<GET.doi-750?'Leaving Columbia. Ignition in '+when+'.':'Turning the engine forward to slow down. Ignition in '+when+'.',true]
      return [s.order?'Descent orbit armed':'Arm descent orbit',s.age<gearTime?'Extending all four legs.':s.age<3?'Gear locked. Stand by for release.':s.age<stationAge?'Columbia drifts out to 40 feet and stops.':s.running?'Columbia is checking each landing leg.':'Leave Columbia and coast to the braking burn.',s.age<gearTime||s.order]
    case 'doi':return ['','Braking on the night side. Cutoff in '+when+'.']
    case 'pdi':return ['Ignite descent engine','Start program 63 and brake from lunar orbit.']
    case 'brake':return ['',s.age<faceUp.start?'Flying feet first, windows down. Forward exhaust slows Eagle.':s.age<faceUp.end?'Yawing right to bring the windows up. The engine keeps braking.':'Pitching upright to slow the descent.']
    case 'approach':return ['','Check the site at the indicated angle on the window scale.']
    case 'final':return [s.hold?'Take over':m.hard?'':d.manual?'Use P66':'Direct throttle',
      // Armstrong at 102:55:16: the targeting "was taking us right into a football-field-sized crater".
      s.hold?(m.guided?'Boulders ahead. The computer is steering into the rocks by West Crater. The commander takes over and flies on past them.':
        'Boulders ahead. The computer is steering into the rocks by West Crater. Level off, keep your speed and fly on past them.'):
      d.manual?'Control thrust and attitude. Arrest drift before contact.':
      m.guided&&!d.pilot?(siteAhead(s)>200?'Flying on past the boulders, level and fast, to clear ground beyond.':'Slowing over clear ground. Use the controls to take over.'):
      'Fwd and Back set the speed over the ground. Lift and Sink set the descent rate. Stop before you touch down.']
    case 'landed':return ['Exit Eagle','Open the forward hatch and climb down the ladder.']
    case 'eva':
      if(a.ladder<1)return egressGuide(s)
      if(firstView(s))return ['','']
      if(a.pilotWalk?.active)return a.partnerJump?['','']:
        ['Rejoin the crew','The commander heads to the next site.']
      if(a.pilotWalk&&a.move&&!a.work)return ['','Heading to the next site together.']
      const yielding=blockingPilot(s)?'The pilot is waiting for you to clear their path. Step farther aside.':''
      if(framingEagle(a))return ['','Photographing Eagle on the way back · AS11-40-5962']
      if(posing(s)){
        if(a.tripAt<0)return ['','Setting down the close-up camera at the rim.']
        if(a.tripAt>panSeconds)return ['','Turning back for the close-up camera.']
        const taken=framesTaken(a.tripAt)
        return ['',taken?'Picture '+taken+' of '+frameCount+' · AS11-40-'+(firstFrame+taken-1):'Raising the camera.']
      }
      if(a.work){
        const guide=fieldGuide(s)
        return yielding&&!s.hold?[guide[0],yielding]:guide
      }
      {
        const {target,ready,distance}=objective(s)
        if(ready)return [target.action,target.hint]
        const task=target.name+' · '+distance.toFixed(1)+' m'
        const note=setupNote(a)
        return [m.hard?'':a.move?'Stop walking':'Walk to '+target.walk,yielding||(note?task+' · '+note:task)]
      }
    case 'return':return ['Launch ascent stage','Lift off from Tranquility Base.']
    case 'rise':return ['',s.age>=10&&s.age<23?'Small jets pitch Eagle toward orbit.':'Climbing toward Columbia’s orbit.']
    case 'link':return ['Jettison Eagle','Transfer the crew and release the ascent stage.']
    case 'tei':return ['Depart lunar orbit',s.age<4.2?'Tunnel vented. Watch Eagle separate.':'Clear Eagle with the thrusters and start the return burn.',s.running&&s.age<2.2]
    case 'depart':return ['',s.hands==='crew'?'The computer stops the engine in '+when+'.':'Building Earth return velocity.']
    case 'service':return ['Release service module','Separate the crew capsule for atmospheric entry.']
    case 'orient':{
      const aligned=s.shield&&s.time-(s.approvedAt||GET.sm)>=116
      if(!s.shield&&s.turn)return [s.age<clearTime?'':'Let the computer hold it',s.age<clearTime?'The service module is clearing Columbia.':'Turn the blunt end into the airflow.']
      return [s.shield?'':'Align heat shield',s.age<8?'The service module is clearing Columbia.':aligned?'Entry attitude set. Watch for the first sign of drag.':s.shield?'Short jet pulses turn Columbia shield-first.':'Turn the blunt end into the airflow.',s.shield]
    }
    case 'entry':case 'drogue':{
      const entry=p==='entry'
      if(entry&&s.heat.cover>=0)return ['','Forward cover clear. Watch for both drogues.']
      if(entry&&s.heat.switchAt>=0)return ['','24K pressure switch closed. Cover releasing.']
      if(!entry&&s.heat.drogue<1.56&&m.guided)return ['','Two drogues are pulling out their lines.']
      if(m.guided||s.order){
        if(!entry)return ['',s.heat.drogue<11?'Drogues opening. Main chutes armed.':'Watch for the pilot chutes at the 10K pressure switch.']
        const h=s.heat
        return ['',h.blackout?'Signal lost in the plasma. Bank controls the range.':
          h.program===65?'Hold the shallow skip as Columbia climbs back up.':
          h.program===67?'Final entry. Drogues armed.':'Follow the bank program. Drogues armed.']
      }
      const max=entry?10000:4450
      return [entry?'Arm drogues':'Arm mains','Arm below '+max.toLocaleString('en-US')+' m.',m.medium&&s.orbit.r-EARTH.radius>max]
    }
    case 'mains':{
      const h=s.heat
      const burn=h.dumped>0&&h.dumped<entryPropellant-h.rollFuel-h.damperFuel
      return ['',h.mains<1.76?'The pilot chutes are pulling out the mains.':h.mains<13?'Watch the ringsails open in stages.':
        burn?'Ten control jets are burning off residual propellant.':s.orbit.r-EARTH.radius<180?'Stand by to release the parachutes at splashdown.':'Three mains open. Check descent speed and wind drift.']
    }
    case 'splash':{
      const b=s.sea
      if(b.stableAt>=0)return ['Flight report',recoveryNews(b)]
      if(b.released<0)return ['Release parachutes',b.inverted?'The mains have pulled us over.':b.pull>1620?'The wind has filled the mains.':'Cut the lines to prevent a rollover.']
      if(!b.inverted)return ['','Mains free. Check flotation.']
      if(b.pumpAt<0)return ['Inflate bags','Stable II. Start both compressors to bring the hatch upright.']
      return ['',b.pressure>0&&!b.amps&&b.filled<1?'Check recovery power. The compressors have stopped.':b.pitch<112*DEG?'The bags are lifting the nose. Stand by for radio contact.':'Both compressors running. Radio antennas submerged.']
    }
    case 'complete':return ['Flight report','Mission complete.']
    default:return ['','']
  }
}
export function allowSkip(m:Mission){
  const s=m.s,p=s.phase
  if(m.hard&&!['park','separate','extract','undock','outward','inward','orbit','rendezvous','low','link','tei','landed','return'].includes(p))return false
  // The count runs in real time (Mission.speedFactor): nothing to hurry.
  if(!s.running||s.hold||s.failure||p==='final'||p==='count')return false
  if(p==='splash')return s.sea.pumpAt>=0&&s.sea.pitch>111*DEG&&s.sea.stableAt<0
  if(p==='eva')return s.astronaut.work===job.board&&!s.astronaut.staging
  if(isDock(p)&&!s.docking.auto&&!s.docking.roll)return false
  if(!m.guided&&!s.order&&sequenced.includes(p)&&!s.leg&&m.pending<=13)return false
  if(!s.shield&&p==='orient')return false
  if(!m.guided&&!s.order&&(p==='entry'||p==='drogue')&&s.orbit.r-EARTH.radius<(p==='entry'?9700:4100))return false
  return true
}
// The keys are only reminders where there is a keyboard, so they can go.
const pinMargin=12,pinArrow=40 // px around the distance sign, and the arrow below it
const dismissKeys='<span class="keys-off"><button data-do="keys" title="Hide these keys" aria-label="Hide these keys">'+icon('X',14)+'</button></span>'
const keysHelp='<span class="keys-help"><button data-do="keys-peek" title="Show the keys" aria-label="Show the keys">?</button></span>'
const showKeys='<span class="keys-on"><button data-do="keys" title="Show the flight keys" aria-label="Show the flight keys">'+icon('Keyboard',15)+'Keys</button></span>'
export function controls(s:State){
  if(s.phase==='eva'&&!aligning(s))return '<button id="steer" aria-label="Walk and turn" tabindex="-1">'+icon('Move',26)+'</button><span class="move-keys"><span class="by-keys"><kbd>W S</kbd>Walk <kbd>A D</kbd>Turn <kbd>Q E</kbd>Step</span><span class="by-mouse"><kbd>W S</kbd>Walk <kbd>Drag</kbd>Steer <kbd>A D</kbd>Step</span></span><div class="moon-actions"><button class="jump" data-control="j" aria-label="Jump"><kbd>Space</kbd>'+icon('ArrowUp',16)+'Jump</button><div class="sidesteps"><button data-control="q" aria-label="Step left">'+icon('ArrowLeft',18)+'</button><button data-control="e" aria-label="Step right">'+icon('ArrowRight',18)+'</button></div></div>'
  return axes(s).map(([k,text])=>'<button data-control="'+k+'" aria-label="'+text+'"><kbd>'+k.toUpperCase()+'</kbd>'+text+'</button>').join('')
}
const number=(x:number)=>Number.isFinite(x)?x.toLocaleString('en-US',{maximumFractionDigits:x<10&&x>-10?2:1}):'—'
// These gauges count the budget above the residual left in the tanks (about 3,385 kg in the S-IVB after TLI cutoff, Learn S-IVB), so 0 kg is not an empty stage.
const usable=new Set(['S-IC','S-II','S-IVB','Descent'])
const wingOpen=.5 // fraction of the swing at which a seismometer wing looks open
const distance=(x:number)=>x>=10000?number(x*.001)+' km':number(x)+' m'
export function measurements(s:State){
  const p=s.phase,e=s.telemetry,o=s.orbit,d=s.descent,a=s.astronaut
  const h=isMoon(p)?lunarHeight(s):o.r-EARTH.radius
  const v=between(p,'arm','sivb')?Math.hypot(o.u,o.v-ROT*o.r):speed(o)
  // The hatch was closed and tightened at about T−2:07 (Flight Journal, launch), so it reads open until then.
  if(p==='hatch')return [['Hatch',s.time<hatchClose?'Open':'Sealed'],['Main bus',s.power.main.toFixed(1)+' V'],['Order','CDR, CMP, LMP']]
  if(p==='arm')return [['Deck','320 ft'],['Hatch',distance(hatchDistance-s.armPosition)],['Order','CDR, CMP, LMP']]
  if(p==="park"||p==="tli"||p==="separate"){
    const readings=[["Altitude",distance(h)],["Velocity",number(v)+" m/s"],["Ground track",coordinates(groundTrack(s))]]
    if(p==="tli")readings.push(["Pitch",e.pitch.toFixed(1)+"°"],s.manualInjection&&s.level!=='hard'?['Target pitch',pitchProgram(s.time).toFixed(1)+'°']:["Thrust",number(e.thrust/1000)+" kN"])
    if(p==='separate')readings.push(['Separation',duration(GET.csm-s.time)])
    return readings
  }
  if(isDock(p)){
    const q=s.docking
    if(q.roll>0)return [['Turn',(180-q.roll*180/Math.PI).toFixed(1)+'°'],['Time left',duration(turnEnd-s.age)],['Drift',(-q.closing).toFixed(2)+' m/s']]
    if(q.contactAge>=0)return [['Probe','Captured'],['Retraction',Math.round(retract(q.contactAge,p)*100)+'%'],['Contact',s.stats.dockRate.toFixed(3)+' m/s']]
    const signed=(v:number)=>(Math.abs(v)<.005?0:v).toFixed(2)
    return [['Range',distance(q.range)],['Closing',signed(q.closing)+' m/s'],['Target speed',signed(closingTarget(s))+' m/s'],['Lateral',signed(q.x)+' m'],['Vertical',signed(q.y)+' m']]
  }
  if(p==='rendezvous'&&s.encounter){
    const q=relativePosition(o,s.encounter.columbia)
    const hot=activePulse(s)
    return [['Altitude',distance(h)],['Columbia',distance(q.range)],['Closing',number(Math.abs(q.closing)<.05?0:q.closing)+' m/s'],['LM jets',hot?number(e.thrust)+' N':rendezvousTurn(s)?'Steering':'Off'],['Houston',s.signal?'In contact':'Out of sight']]
  }
  if(p==='tei'){
    const thrust=s.leg===2
    if(s.leg>=2)return [['Altitude',distance(h)],['Velocity',number(v)+' m/s'],['SM jets',thrust?number(e.thrust)+' N':s.time>GET.tei-450&&s.time<GET.tei-27?'Steering':'Off'],['SM RCS',s.smRcs.toFixed(1)+' kg'],['Ignition',duration(GET.tei-s.time)]]
    return [['Crew','3 / 3'],['Eagle clear',distance(driftAfterRelease(s.age))],['Altitude',distance(h)]]
  }
  if(p==='undock'){
    const q=inspection(s.age)
    if(s.leg===1){
      const split=splitMotion(s.time,s.orbit.r)
      return [['Gear','Locked'],['Separation',distance(Math.hypot(q.gap+split.x,split.y))],['Ignition',duration(GET.doi-s.time)]]
    }
    return [['Gear',!s.gear?'Stowed':s.age<gearTime?'Extending':'Locked'],['Separation',distance(q.gap)],['Inspection',Math.round(q.angle*180/Math.PI)+'°']]
  }
  if(p==='extract')return [['Docking','12 latches'],['Contact',s.stats.dockRate.toFixed(3)+' m/s'],['Altitude',distance(h)]]
  if(p==='outward'&&s.age<120)return [['Extraction',distance(pullback(s.age))],['Altitude',distance(h)],['Velocity',number(v)+' m/s']]
  if((p==='outward'||p==='inward')&&s.path){
    const moon=relative(s.path,moonAt(s.time))
    const clearance=Math.hypot(moon.x,moon.y,moon.z)-MOON.radius
    const remaining=s.target-s.time
    const event=!s.leg?'Correction':p==='outward'?'Insertion':'Separation'
    const action=s.path.pulse?[p==='outward'?'SPS burn':'SM jets',duration(s.path.pulse.at+s.path.pulse.span-s.time)]:[event,duration(remaining)]
    return [['Above Earth',distance(h)],['Above Moon',distance(clearance)],
      ['Earth speed',number(v)+' m/s'],['Moon speed',number(Math.hypot(moon.vx,moon.vy,moon.vz))+' m/s'],action]
  }
  if(p==='eva'&&a.work===job.reflector&&!a.staging&&a.workAt>=21.43){
    const {right,left,mast}=seismicDeployment(a.workAt)
    // A wing counts as soon as it stands visibly open, not only when it reaches its stop.
    const wings=Number(right>=wingOpen)+Number(left>=wingOpen)
    return [['Antenna',mast===1?'Extended':mast?'Rising':'Stowed'],['Solar wings',wings+' / 2'],
      ['Cells deployed',number(wings*3*420)],['PCU input','16 V rated']]
  }
  if(p==='eva'&&a.work===job.reflector&&!a.staging&&a.workAt>16.8&&a.workAt<20.51){
    const {yaw,slope}=aimError(s,a.workAt)
    const error=(v:number)=>(v>=0?'+':'')+(v/DEG).toFixed(1)+'°'
    return [['Azimuth',error(yaw)],['Level',error(slope)],['Limit','±5°']]
  }
  if(p==='eva'&&isCore(a.work)&&!a.staging){
    const drive=tubeDrive(a.workAt,+(a.work===job.coreB))
    return [['Tube',a.work===job.coreA?'01 / 02':'02 / 02'],['Penetration',(drive.depth*100).toFixed(1)+' cm'],['Blows',String(drive.impacts)]]
  }
  if(p==='eva'){
    const crew=a.support?.crew
    const oxygen=crew?crew.map(q=>Math.round(oxygenFraction(q)*100)+'%').join(' / '):Math.round(a.oxygen*100)+'%'
    const pilot=!!a.pilotWalk
    const fromEagle=pilot?Math.hypot(a.partnerX,a.partnerZ):Math.hypot(a.x,a.z)
    const walked=pilot?['Pilot walked',a.pilotMetres==null?'—':distance(a.pilotMetres)]:['Walked',distance(s.stats.walked)]
    const rows=[[crew?'O₂ · CDR / LMP':'Oxygen',oxygen],['Eagle',distance(fromEagle)],walked,['Samples',a.sampleMass.toFixed(3)+' kg · record '+recordSampleMass+' kg']]
    if(crew){
      const limits=crew.map(reserve)
      const id=limits[0].time<limits[1].time?0:1
      const {time,resource}=limits[id]
      if(time<1800)rows[2]=[(id?'LMP':'CDR')+' · '+resource,Math.floor(time/60)+' min']
    }
    return rows
  }
  if(p==='final'){
    const target=d.manual?verticalSpeedFor(d.h):rateCommand(s)
    const display=(x:number)=>x.toFixed(2)+' m/s'
    return [['Altitude',distance(d.h)],['Vertical speed',display(o.u)],
      d.manual&&s.level==='hard'?['Pitch',e.pitch.toFixed(1)+'°']:[d.manual?'Suggested speed':'Target speed',display(target)],
      [groundLabel(d.h),display(Math.hypot(d.vx,d.dz))],['Throttle',number(d.throttle*100)+'%'],
      ['Apollo 11 site',distance(siteAhead(s))]]
  }
  if(between(p,'brake','landed')){
    const guidance=p==='approach'?['LPD',lmReadings(s).lpd.toFixed(1)+'°']:p==='landed'?['Slope',d.slope.toFixed(1)+'°']:['Pitch',e.pitch.toFixed(1)+'°']
    const rows=[['Altitude',distance(d.h)],['Vertical',o.u.toFixed(2)+' m/s'],[p==='landed'?'Drift':'Horizontal',Math.hypot(d.vx,d.dz).toFixed(2)+' m/s']]
    if(p!=='landed'){
      const rate=horizontalRate(s)
      rows.push([Math.abs(rate)<.005?'Rate of change':rate<0?'Slowing by':'Speeding up',Math.abs(rate).toFixed(2)+' m/s²'])
    }
    return [...rows,['Throttle',number(d.throttle*100)+'%'],guidance]
  }
  if(p==='return')return [['Above surface','0 m'],['Ground speed','0 m/s'],['Landing site',coordinates(lunarTrack(s))],['Houston',s.signal?'In contact':'Out of sight']]
  if(isCutoff(p)){
    const {high}=lunarOrbit(o),whole=(x:number)=>Math.round(x).toLocaleString('en-US')
    const rows=[['Speed',whole(v)+' m/s']]
    if(s.level!=='hard')rows.push(['Target speed',whole(goalSpeed[p])+' m/s'])
    // The far end of an orbit that does not close is nowhere.
    if(p==='capture')rows.push(['Far end of orbit',high>moonReach?'None yet':whole(high/1000)+' km'])
    rows.push(['Altitude',distance(h)])
    return rows
  }
  if(isMoon(p)){
    const rows=[['Altitude',distance(h)],['Velocity',number(v)+' m/s'],['Ground track',coordinates(lunarTrack(s))]]
    if(e.thrust>0)rows.push(['Pitch',e.pitch.toFixed(1)+'°'],['Thrust',number(e.thrust/1000)+' kN'])
    else rows.push(['Houston',s.signal?'In contact':'Out of sight'])
    return rows
  }
  if(p==='splash'||p==='complete'){
    const b=s.sea
    const full=bagFill(b,0),small=bagFill(b,2)
    return [['Flotation',b.stableAt>=0?'Stable I':b.inverted?'Stable II':b.elapsed<1.2?'Impact':'Afloat'],['Tilt',Math.abs(b.pitch/DEG).toFixed(0)+'°'],
      ['Wind','18 kn'],b.released>=0?['Mains','Free']:['Line load',number(b.tension/1000)+' kN'],
      ['Bags',b.pumpAt<0?'Stowed':Math.round(full*100)+' · '+Math.round(full*100)+' · '+Math.round(small*100)+'%']]
  }
  if(p==='mains'||p==='drogue'){
    const a=s.heat,wind=surfaceWind(h)
    const canopies=p==='mains'?(a.mains<1.39?'Pilots':a.mains<7.39?'1st reef':a.mains<12.86?'2nd reef':'3 open'):
      a.drogue<.58?'Lines out':a.drogue<11.16?'Reefed':'2 open'
    return [['Altitude',distance(h)],['Descent',number(-a.nav.u)+' m/s'],['Load',e.g.toFixed(2)+' g'],
      ['Canopies',canopies],p==='drogue'?['To mains',distance(Math.max(0,(pressureAltitude(h)-mainSwitch)/.948))]:['Wind',number(Math.hypot(wind.n,wind.e)*3600/1852)+' kn']]
  }
  if(p==='entry'){
    const a=s.heat
    return [['Altitude',distance(h)],['Airspeed',number(a.speed)+' m/s'],['Load',e.g.toFixed(2)+' g'],
      ['Shield',number(a.layers[0]-273.15)+' °C'],h<25000?['To cover',distance(Math.max(0,(pressureAltitude(h)-drogueAlt)/.948))]:['Bank',a.bank.toFixed(0)+'°']]
  }
  if(p==='service'||p==='orient'){
    const sep=serviceMotion(s.age)
    if(s.turn&&!s.shield)return [['Shield off by',Math.abs(s.turn.off).toFixed(0)+'°'],['Turning',Math.abs(s.turn.rate).toFixed(1)+'° / s'],['Altitude',distance(h)],['Entry in',duration(GET.entry-s.time)]]
    return [['Altitude',distance(h)],['Velocity',number(v)+' m/s'],['Entry in',duration(GET.entry-s.time)],
      p==='orient'&&s.age<25?['SM range',distance(sep.distance)]:['Main bus',s.power.main.toFixed(1)+' V']]
  }
  return [['Altitude',distance(h)],['Velocity',number(v)+' m/s'],['Load',e.g.toFixed(2)+' g'],['Pitch',e.pitch.toFixed(1)+'°'],[p==='sic'?'Dynamic Q':'Thrust',p==='sic'?(e.q/1000).toFixed(2)+' kPa':number(e.thrust/1000)+' kN']]
}
// The pointer at the Learn button keeps this far from the screen's sides and below the button, px.
const coachMargin=12,coachGap=14
export class Hud{
  captionTime=0
  private told?:Mission['told']
  private toldFor=0
  private recent?:{label:string,mode:Transmission['mode'],remaining:number}
  last=''
  cache=''
  private rateNotice=new RateNotice()
  private presentation?:PresentationTime
  private timing=new MissionTimeNotice()
  private trend=new Trend()
  timeJump(seconds:number){this.timing.jump(seconds)}
  private cuffs?:SurfaceChecklist
  private sizes?:ResizeObserver
  create(presenting=false){
    this.presentation=presenting?new PresentationTime():undefined
    this.recent=undefined
    this.captionTime=0
    app.className='hud'
    app.innerHTML=`
    ${presenting?'<div class="present-time"><span class="present-clock"></span><span class="present-speed"></span></div><div class="estimate" role="status"></div>':''}
    ${playbackBar()}
    <div id="learn-hint" class="coach" role="status" hidden><span class="by-keys">${learnHintText.keys}</span><span class="by-touch">${learnHintText.touch}</span></div>
    <div class="hud-head">
      <div class="phase"><span class="program"></span><b id="phase-name"></b></div>
      <div class="flight-switches">
        ${checklistButton()}
        <button class="tool cockpit" id="crew-picker" popovertarget="crew-views" aria-label="Choose moonwalk view" aria-keyshortcuts="Shift+C" hidden>Views ${icon('ChevronDown',15)}</button>
        <div popover="auto" role="group" aria-label="Moonwalk views" id="crew-views"></div>
        <button id="cockpit" class="tool cockpit" data-do="cockpit" aria-keyshortcuts="V" hidden></button>
      </div>
      <div class="tools"><button class="tool rate" data-do="rate" title="Time acceleration and orbital views (R)"></button>${tool('skip','Advance to next event (N)','SkipForward')}${tool('view','Change camera (C)','Camera')}${tool('systems','Spacecraft systems (I)','Gauge')}${learnTool()}${tool('sound','Sound settings · M to mute',prefs.audio&&prefs.volume?'Volume2':'VolumeX')}${tool('settings','Settings · Music, sound and graphics (,)','Settings')}${tool('pause','Flight menu (Esc)','Menu')}</div>
    </div>
    <div class="stack">${presenting?'':'<div class="estimate" role="status"></div>'}
      <div class="told" role="status" hidden></div>
      <div class="radio" id="radio" aria-live="polite" hidden></div>
      <div class="time-cue" aria-hidden="true">
        ${icon('ChevronsRight',20)}<span aria-live="polite"></span><b></b>
      </div>
    </div>
    <div class="readouts"></div><div class="countdown" hidden></div>
    <div class="target" hidden aria-hidden="true">
      <svg viewBox="-100 -100 200 200" fill="none">
        <defs>
          <path id="sight-mark" d="M0 -90V-9 M-6 -66H6 M-4 -46H4 M-4 -26H4 M-38 -66l-6 -10 M38 -66l6 -10"/>
          <g id="sight">
            <circle r="86"/>
            <use href="#sight-mark"/><use href="#sight-mark" transform="rotate(90)"/>
            <use href="#sight-mark" transform="rotate(180)"/><use href="#sight-mark" transform="rotate(270)"/>
            <circle r="2"/>
          </g>
        </defs>
        <use href="#sight" stroke="#010a16" stroke-opacity=".92" stroke-width="4.4"/>
        <use href="#sight" stroke="#f9fcff" stroke-width="1.9"/>
        <g class="aim"><circle r="9" stroke="#150d06" stroke-width="6"/><circle r="9" stroke="#ff832e" stroke-width="3.2"/></g>
      </svg>
    </div>
    <div class="route" hidden></div><div id="pin" hidden><em></em><b></b><i></i></div>
    <div class="specimen" hidden>
      <div class="spec-notes">
        <span class="overline">Apollo 11 · 10072</span>
        <h2>Vesicular basalt</h2>
        <strong>447 g  ·  100 × 80 × 40 mm</strong>
        <p>Gas bubbles left these cavities as the lava cooled about 3.6 billion years ago.</p>
      </div>
      <div class="optics">
        <div class="sample-scale"><span>10 mm</span><i></i></div>
        <div class="lens-tools">
          ${tool('lens-out','Zoom out (−)','ZoomOut')}${tool('lens-in','Zoom in (+)','ZoomIn')}${tool('lens-light','Change light direction (L)','Sun')}${tool('lens-reset','Reset the inspection view','RotateCcw')}
        </div>
      </div>
    </div>
    <div class="hud-foot">
      <div class="order">
        <div id="look-hint" hidden>Drag to look around</div>
        <div id="control-label" hidden></div>
        <div id="cue-line" hidden></div>
        <button id="task" data-do="task" aria-haspopup="dialog" title="Task instructions (?)" hidden>
          <span class="task-name">${icon('Hand',17)}Hands on <strong></strong>${icon('CircleHelp',17)}</span>
          <span id="task-goal" aria-live="polite"></span>
          <span class="walk-intro" hidden>
            <span class="walk-keyboard by-keys">
              <span><kbd>W</kbd><kbd>S</kbd> Walk</span><span><kbd>A</kbd><kbd>D</kbd> Turn</span>
              <span><kbd>Q</kbd><kbd>E</kbd> Sidestep</span><span><kbd>Shift W</kbd> Lope</span>
            </span>
            <span class="walk-keyboard by-mouse">
              <span><kbd>W</kbd><kbd>S</kbd> Walk</span><span><kbd>Drag</kbd> Steer</span>
              <span><kbd>A</kbd><kbd>D</kbd> Sidestep</span><span><kbd>Shift W</kbd> Lope</span>
            </span>
            <span class="walk-touch">Try the stick to walk and turn. Push fully forward to lope. The arrows let you sidestep.</span>
          </span>
        </button>
        <div id="aim" hidden><div><i></i><b></b></div><span></span><span></span><p class="aim-read" hidden></p><p class="aim-fix" hidden></p></div>
        ${cabinMarkup}
        <div id="steps" hidden></div>
        <div id="objective" aria-live="polite"></div>
        <button class="primary" id="act" data-do="act"></button>
        <button id="hand-over" data-do="hand-over" hidden><kbd>Esc</kbd><span>Give control to the crew</span></button>
        <button id="take-control" class="offer" data-do="take-control" hidden>Take control</button>
      </div>
      <div class="inputs"></div>
      <div class="fuel"></div>
    </div>
    <div class="view-name"></div><div class="notice"></div>
    <div class="corners" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
    <span class="bare-turn" aria-hidden="true"></span>
    <div id="control-say" class="sr-only" role="status" aria-live="polite"></div>`
    this.timing=new MissionTimeNotice()
    this.rateNotice=new RateNotice()
    this.cuffs=new SurfaceChecklist()
    this.sizes?.disconnect()
    this.sizes=new ResizeObserver(entries=>{
      if(!app.classList.contains('hud'))return
      for(const item of entries){
        const classes=item.target.classList
        const key=classes.contains('inputs')?'--controls-h':classes.contains('hud-head')?'--head-h':
          classes.contains('readouts')?'--measure-h':'--foot-h'
        app.style.setProperty(key,Math.ceil(item.borderBoxSize[0]?.blockSize??item.contentRect.height)+'px')
      }
    })
    this.sizes.observe($('.inputs'))
    this.sizes.observe($('.hud-foot'))
    this.sizes.observe($('.hud-head'))
    this.sizes.observe($('.readouts'))
    this.cache=''
    this.last=''
  }
  // Every message along the bottom sits in one column, the stack. Keep the
  // column clear of whatever else is there: in the middle, unless moving
  // aside saves a climb of a third of the screen. Nothing in the column has a position of its own.
  place(){
    const stack=$('.stack')
    if(!stack)return
    const gap=12,detour=.35,w=innerWidth,h=innerHeight,width=stack.offsetWidth
    const foot=$('.hud-foot').getBoundingClientRect().bottom
    const blocks=[...document.querySelectorAll<HTMLElement>('.order>*,.inputs>*,.fuel>*,.earth-pass>*,.route,.readouts')].flatMap(el=>{
      const r=el.getBoundingClientRect()
      return r.width&&r.height&&(r.bottom>h*.6||el.parentElement!.classList.contains('order'))&&getComputedStyle(el).visibility!=='hidden'?[r]:[]
    })
    // Where would the foot of the column rest if it stood at x?
    const rest=(x:number)=>Math.min(foot,...blocks.filter(r=>r.left<x+width/2+gap&&r.right>x-width/2-gap).map(r=>r.top-gap))
    const middle=w/2,room=Math.max(0,middle-width/2-gap)
    let x=middle,top=rest(x)
    for(let off=gap;off<=room;off+=gap)for(const at of [middle-off,middle+off]){
      const y=rest(at)
      if(y>top+detour*h){x=at;top=y}
    }
    stack.style.setProperty('--x',Math.round(x)+'px')
    stack.style.setProperty('--lift',Math.round(h-top)+'px')
    const gauges=$('.readouts').getBoundingClientRect(),tall=stack.offsetHeight
    $('.hud').classList.toggle('crowded',tall>0&&gauges.width>0&&
      gauges.left<x+width/2&&gauges.right>x-width/2&&gauges.top<top&&gauges.bottom>top-tall)
  }
  /** Who has control, drawn from control.ts. The label and the corners say
   * it in words and shape as well as colour. */
  private shown?:Cue
  private revealed=false
  cue(c:Cue,looked:boolean,watchingPilot=false){
    this.shown=c
    if(c.mode!=='key')this.revealed=false
    const label=$('#control-label')
    if(!label)return
    app.dataset.mode=c.mode
    app.classList.toggle('yours',c.yours)
    app.classList.toggle('returning',c.step==='returning'&&!c.yours)
    app.classList.toggle('key-moment',c.mode==='key'&&!this.revealed)
    document.body.classList.toggle('hide-pointer',c.mode==='key'&&!this.revealed)
    label.hidden=!c.label||c.mode==='key'
    label.classList.toggle('yours',c.yours)
    put(label,c.yours&&watchingPilot&&c.label==='You have control'?'You control the commander':c.label)
    put($('.bare-turn'),c.yours?label.textContent??'':'')
    const line=$('#cue-line')
    line.hidden=!c.line
    line.classList.toggle('caption',c.mode==='key')
    put(line,c.line)
    // The hint waits for a quiet moment with nothing else to read.
    $('#look-hint').hidden=app.classList.contains('inserting')||looked||c.owner!=='crew'||c.mode==='key'||c.step==='returning'||!!c.line
    // The heads-up stands in for the scene's own line, to keep the column short.
    app.classList.toggle('heads-up',!!c.line&&!c.yours&&c.mode==='quiet')
    $('#hand-over').hidden=!(c.owner==='player'&&c.mode==='task'&&(c.step==='given'||c.step==='yours'))
    $('.inputs').classList.toggle('compact',c.compact)
  }
  /** Nothing else to read: no key moment, no caption line, no look hint, and
   * the Learn button is on the screen to be pointed at (learnHint.ts). */
  get clearForHint(){
    const c=this.shown
    return !!c&&c.mode!=='key'&&!c.line&&$('#look-hint')?.hidden!==false&&!!$('.hud-head .learn-tool')?.getClientRects().length
  }
  /** Show or hide the pointer at the Learn button, under the button. */
  learnHint(show:boolean){
    const coach=$('#learn-hint'),button=$('.hud-head .learn-tool')
    if(!coach||coach.hidden===!show)return
    coach.hidden=!show
    if(!show||!button)return
    const b=button.getBoundingClientRect(),width=coach.offsetWidth
    const centre=b.left+b.width/2
    const left=Math.max(coachMargin,Math.min(innerWidth-width-coachMargin,centre-width/2))
    coach.style.left=left+'px'
    coach.style.top=b.bottom+coachGap+'px'
    coach.style.setProperty('--arrow',centre-left+'px')
  }
  /** Moving the pointer, touching or a key brings the controls back at once. */
  reveal(){
    if(this.revealed||this.shown?.mode!=='key')return
    this.revealed=true
    app.classList.remove('key-moment');document.body.classList.remove('hide-pointer')
  }
  /** Changes of control, said politely to a screen reader. */
  announce(text:string){
    const el=$('#control-say')
    if(el)el.textContent=text
  }
  marker(s:State,cam:Camera,watchingPilot=false){
    const pin=$('#pin')
    if(!pin)return
    // The distance belongs to the commander. His waypoint can look like
    // an instruction to the pilot and cover the tools in the other view.
    const a=s.astronaut,pilot=a.pilotWalk?.active
    if(watchingPilot&&!pilot||s.phase!=='eva'||firstFocus(s)>.12||a.ladder<1||s.level==='hard'||a.work){pin.hidden=true;return}
    const gap=pilot?Math.hypot(a.partnerX-a.x,a.partnerZ-a.z):0
    const {distance,target,n,ready}=pilot?{target:a,distance:gap,ready:gap<=handoverRange,n:0}:objective(s)
    if(ready||distance<.9){pin.hidden=true;return}
    pin.hidden=false
    const x=s.descent.x+target.x,z=s.descent.z+target.z
    const pos=V(x,ground(x,z)+.27,z)
    const to=pos.clone().sub(cam.eye)
    const ndc=cam.ndc(pos)
    const behind=to.dot(cam.forward)<=.1
    const nx=behind?(to.dot(cam.right)>=0?1:-1):ndc.x
    const ny=behind?0:ndc.y
    const right=innerWidth>800?.835:.76
    const top=innerHeight<510?.5:.59
    const factor=Math.max(1,Math.abs(nx)/right,Math.abs(ny)/top)
    // Keep the whole sign on the screen and clear of the gauges.
    const half=pin.offsetWidth/2+pinMargin,tall=pin.offsetHeight
    const tx=clamp((nx/factor+1)*.5*innerWidth,half,innerWidth-half)
    let ty=(1-ny/factor)*.5*innerHeight
    const gauges=$('.readouts')?.getBoundingClientRect()
    if(gauges?.width&&tx-half<gauges.right&&ty-tall<gauges.bottom+pinMargin&&ty+pinArrow>gauges.top)ty=gauges.bottom+tall+pinMargin
    pin.style.transform='translate3d('+tx.toFixed(1)+'px,'+ty.toFixed(1)+'px,0) translate(-50%,-100%)'
    const side=behind||factor>1
    pin.classList.toggle('edge',side)
    if(side)pin.style.setProperty('--heading',Math.atan2(nx*innerWidth,ny*innerHeight)+'rad')
    markup(pin.firstElementChild as HTMLElement,icon(pilot?'User':tasks[n].icon,15))
    put(pin.children[1] as HTMLElement,distance.toFixed(distance<10?1:0)+' m')
  }
  scale(cam:Camera,light:boolean){
    const ruler=$('.sample-scale i')
    if(!ruler)return
    const meters=2*cam.eye.distanceTo(cam.target)*Math.tan(cam.fov*Math.PI/360)
    const pixels=.01*innerHeight/meters
    ruler.style.width=pixels.toFixed(2)+'px'
    $('[data-do=lens-light]').setAttribute('aria-pressed',String(light))
  }
  /** `seconds` of sound, and how long the call takes on the radio, heard or not. */
  say(call:Transmission,seconds=0,taken=seconds){
    const box=$('#radio')
    if(!box)return
    // The laugh lasts only 726 ms. When a tape resumes, caption it at
    // once and retain the reaction's separate source long enough to read.
    const label=originLabel(call)
    if(call.reaction&&seconds>0)this.recent={label,mode:call.mode,remaining:2.15}
    const prior=!call.reaction&&this.recent?
      '<small class="prior-reaction" data-origin="'+this.recent.mode+'">Earlier · '+esc(this.recent.label)+'</small>':''
    box.dataset.origin=call.mode
    box.dataset.audible=String(seconds>0)
    markup(box,'<strong>'+icon('AudioLines',16)+' '+esc(label)+'</strong><span>'+esc(call.words)+'</span>'+prior)
    box.dataset.reaction=call.reaction??''
    this.captionTime=call.reaction&&this.recent?this.recent.remaining:call.line==='count'?10:Math.max(taken+.23,readingTime(call.words))
    this.captionVisibility()
    // At once: a wider caption would stand over the gauges for one picture.
    this.place()
  }
  captionVisibility(){
    const box=$('#radio')
    if(!box)return
    const badge=(box.dataset.origin==='guidance'||box.dataset.reaction==='laugh')&&box.dataset.audible==='true'
    box.hidden=this.captionTime<=0||!prefs.captions&&!badge&&!this.recent
    box.classList.toggle('voice-badge',!prefs.captions&&(badge||!!this.recent))
    box.classList.toggle('prior-only',!prefs.captions&&!badge&&!!this.recent)
  }
  dismissRadio(){
    this.captionTime=0
    this.recent=undefined
    const box=$('#radio')
    if(box){box.hidden=true;delete box.dataset.markup;box.replaceChildren()}
  }
  /** The camera is inside Eagle to see Armstrong at rest. */
  visit=false
  refresh(m:Mission,mode:number,dt:number,force=false,frozen=false,group:Group=grouping(m.s),interval=0,subject=mode){
    const s=m.s,e=s.telemetry,p=s.phase
    this.cuffs?.refresh(s,!m.autoPlay&&this.shown?.owner==='player'?s.astronaut.pilotWalk?'pilot':'commander':undefined)
    if(!force&&this.cache===p&&dt<=0)return
    this.captionTime-=dt
    if(this.recent&&(this.recent.remaining-=dt)<=0){
      this.recent=undefined
      const box=$('#radio')
      box.querySelector('.prior-reaction')?.remove()
      delete box.dataset.markup
      this.captionVisibility()
    }
    if(this.captionTime<=0)$('#radio').hidden=true
    const told=$('.told')
    if(m.told!==this.told){this.told=m.told;this.toldFor=m.told?.seconds??0;put(told,m.told?.text??'')}
    else this.toldFor-=dt
    told.hidden=this.toldFor<=0
    const mark=aim(m),needle=$('#aim')
    needle.hidden=!mark
    if(mark){
      needle.classList.toggle('good',mark.good)
      needle.style.setProperty('--at',(50+50*mark.at).toFixed(2)+'%')
      needle.style.setProperty('--band',(100*mark.band).toFixed(2)+'%')
      put(needle.children[1] as HTMLElement,mark.left);put(needle.children[2] as HTMLElement,mark.right)
    }
    // A number to match: the value, the target and the gap, and what to press.
    const match=mark?.match,read=$('.aim-read'),fix=$('.aim-fix')
    read.hidden=fix.hidden=!match
    if(match){
      const line=readout(match,this.trend,s.time)
      markup(read,'<span>'+esc(match.name)+' <strong>'+line.now+'</strong></span><span>Target <strong>'+line.goal+'</strong></span><span>'+line.gap+'</span>')
      fix.classList.toggle('matched',match.matched)
      fix.classList.toggle('away',line.away)
      markup(fix,(match.matched?icon('Check',16):'')+esc(line.advice))
    }
    const steps=$('#steps')
    steps.hidden=m.hard||p!=='return'||!asked(m)
    if(!steps.hidden)markup(steps,launchSteps.map((name,i)=>'<span class="'+(i<s.armed?'done':i===s.armed?'due':'')+'">'+(i<s.armed?icon('Check',14):'')+name+'</span>').join(''))
    const next=stepAction(m)
    const task=brief(m,next)
    cabinPanel.update(m,mode,task)
    // A step the crew is about to do needs no button. Say only what the
    // player would want to know about.
    const own=!m.autoPlay&&(m.boarding||routine(m))
    const label=own?'':next[0],tip=m.boarding?'The other two are climbing in.':own&&p!=='landed'&&p!=='final'?'':next[1],off=next[2]
    const inspect=inspecting(s)
    const field=p==='eva'&&s.astronaut.work!==0
    app.classList.toggle('examine',inspect)
    app.classList.toggle('fieldwork',field)
    $('.specimen').hidden=!inspect
    const trim=aligning(s)
    app.classList.toggle('aligning',trim)
    const unoccupied=m.autoPlay||!!activeCabin(s)||p==='eva'&&(field||s.astronaut.ladder<1||firstView(s))&&!trim
    const token=p+String(s.manualInjection)+String(s.descent.manual)+String(mode)+String(isDock(p)&&!!s.docking.roll)+String(s.docking.contactAge>=0)+String(unoccupied)+Number(trim)+Number(cabinSeats(s).pilot)+Number(prefs.keys)+axes(s).length+(p==='eva'?group+interval+subject+String(tvAvailable(s))+tvStage(s.astronaut).camera:'')
    if(this.cache!==token){
      this.cache=token
      put($('.program'),two(chapterIndex(p)+1)+' / '+levels[s.level])
      put($('#phase-name'),phases[p])
      app.classList.toggle('on-moon',p==='eva')
      const keys=unoccupied?'':controls(s)
      $('.inputs').classList.toggle('tucked',!!keys&&!prefs.keys)
      markup($('.inputs'),keys&&keys+dismissKeys+showKeys+keysHelp)
      const cockpit=$('#cockpit')
      const paired=p==='eva'&&group!=='solo'
      const picker=$('#crew-picker'),list=$('#crew-views')
      picker.hidden=!paired
      if(paired){
        const choices=viewChoices(group,tvAvailable(s))
        const rows=choices.map(id=>'<button data-do="crew-view:'+id+'" aria-pressed="'+(id===mode)+'">'+
          '<span>'+viewName(id,group)+'</span>'+icon('Check',17)+'</button>').join('')
        const status=group==='together'?'Working together':'Working apart'
        const timing='<label class="director-timing">Switch astronauts after a task'+
          '<select id="director-interval" title="Minimum time between switches on the mission clock">'+
          [0,30,20].map(d=>'<option value="'+d+'"'+(d===interval?' selected':'')+'>'+(d?'At least '+d+' s apart':'Off · choose manually')+'</option>').join('')+
          '</select></label>'
        markup(list,'<div>'+status+'</div>'+rows+timing+'<small>C cycles views · V toggles helmet</small>')
      }else if(list.matches(':popover-open'))list.hidePopover()
      cockpit.hidden=paired||!hasCockpit(s)
      if(!cockpit.hidden){
        const label=mode===2?'Exterior':p==='eva'?'Helmet':'Cockpit'
        const ship=inEagle(s,2)?'Eagle':'Columbia'
        cockpit.title=mode===2?'Return to exterior view (V)':p==='eva'?'See through your helmet (V)':ship+' cockpit view (V)'
        cockpit.setAttribute('aria-label',cockpit.title)
        markup(cockpit,icon(mode===2?'Orbit':'PanelTop',17)+'<span>'+label+'</span>')
      }
      put($('.view-name'),inCabin(s,mode)?(cabinSeats(s).pilot?'CM pilot seat':'Commander seat'):inEagle(s,mode)?'Eagle · CDR':p==='arm'?['Access arm','Gantry','Crew'][mode]:p==='eva'?mode===3?tvViewName(tvStage(s.astronaut).camera):cameraLabel(mode,group,subject):cameras[mode])
      const view=$('[data-do=view]'),tip=paired?'Change camera (C) · '+viewChoices(group,tvAvailable(s)).map(id=>viewName(id,group)).join(', '):viewTip(s)
      if(view.title!==tip){view.title=tip;view.setAttribute('aria-label',tip)}
      $('#act').classList.toggle('manual',m.hard)
    }
    const deployed=p==='eva'&&s.astronaut.work===job.reflector&&s.astronaut.workAt>=21.43
    const preparing=atWork(s.astronaut)
    if(p==='eva')put($('#phase-name'),preparing?mobilityTask(preparing):deployed?'Seismic station':field?tasks[s.astronaut.work-1].name:phases[p])
    const clock=$('#clock'),elapsed=signedGET(s.time,false)
    put(clock,elapsed)
    clock.setAttribute('aria-label','Mission time '+elapsed+'. Open mission clock')
    const rate=m.indicatedRate
    const cue=$('.time-cue'),change=this.rateNotice.update(rate,dt)
    const timing=this.timing.update(p==='eva',s.age,s.time,rate,dt)
    const note=$('.estimate'),estimated=estimateNote(s,this.visit)
    if(estimated)put(note,estimated) // the words stay while they fade
    note.classList.toggle('shown',!!estimated)
    if(this.presentation){
      const {clock:showClock,speed}=this.presentation.update(s,dt,rate,timing?.multiplier)
      const time=$('.present-clock'),factor=$('.present-speed')
      // Retain the last glyphs while fading out. The clock can fade
      // independently of the speed, including during a long coast.
      if(showClock)put(time,elapsed)
      if(speed)put(factor,speed)
      time.classList.toggle('shown',showClock)
      factor.classList.toggle('shown',!!speed)
    }
    const shown=!!timing||change.visible
    put(cue.querySelector('span')!,timing?.label??change.label)
    const split=timing?.state==='clock'
    put(cue.querySelector('b')!,split?'Crew '+rateText(rate)+'  ·  Mission clock '+timing.multiplier:timing?.text??rateText(rate))
    cue.dataset.direction=timing?.state??change.state
    cue.classList.toggle('shown',shown)
    cue.classList.toggle('compact',timing?.compact??change.compact)
    cue.classList.toggle('automatic',!timing&&!m.rate)
    cue.setAttribute('aria-hidden',String(!shown))
    const motion=$('.rate')
    motion.title=p==='eva'?'Crew movement speed (R). The mission clock also covers shortened intervals.':'Time acceleration and orbital views (R)'
    motion.classList.toggle('crew-rate',p==='eva'&&rate>0)
    put(motion,frozen?'Paused':rate?rateText(rate,true):m.rate?rateText(m.rate,true):'Auto')
    const skip=$('[data-do=skip]')
    skip.hidden=!allowSkip(m)
    const guide=p==='approach'&&mode!==2?'Use the onboard view to check the landing site.':tip
    const invite=$('#task')
    invite.hidden=!task
    app.classList.toggle('autoplay',m.autoPlay)
    app.classList.toggle('awaiting',!!task?.held)
    $('#take-control').hidden=!m.autoPlay
    if(task){
      if(invite.dataset.mode!==task.kind)invite.dataset.mode=task.kind
      put(invite.querySelector('strong'),task.pressure)
      const a=s.astronaut
      const intro=p==='eva'&&task.kind==='walk'&&a.done===0&&a.printAt>=0&&s.age-a.printAt<24
      $('.walk-intro').hidden=!intro
      put($('#task-goal'),intro?'Try moving before you collect the first sample.':isDock(p)&&inCabin(s,mode)?task.goal.replace(ringGoal,sightGoal):task.goal)
    }
    put($('#objective'),task||m.autoPlay&&label||m.hard&&!inspect?'':guide)
    const act=$<HTMLButtonElement>('#act')
    // An order already given leaves nothing to press.
    // An offer is outlined and says what it does. Only what is the player's
    // is filled in orange. Moving time on in a quiet stretch is neither.
    const owner=this.shown?.owner??'crew',offer=owner==='offer'&&!off
    // Help with a docking the player flies is Esc, the one way to hand over.
    act.hidden=m.autoPlay||!label||!!off&&s.order||isDock(p)&&owner==='player'
    act.disabled=!!off
    act.classList.toggle('offer',offer)
    act.classList.toggle('primary',owner==='player')
    act.dataset.do=offer?'accept':'act'
    markup(act,esc(offer?'Take control':label)+'<kbd>Enter</kbd>'+icon('ChevronRight',18))
    const route=$('.route')
    const feature=p==='eva'&&mode===0?firstFocus(s):0
    app.classList.toggle('first-print',feature>.28)
    app.classList.toggle('egress',p==='eva'&&s.astronaut.ladder<1)
    route.hidden=p!=='eva'||s.astronaut.ladder<1
    if(!route.hidden){
      const {n,target}=objective(s)
      const current=fieldRoute.find(j=>j>n)
      const taskList=fieldRoute.map(j=>'<i title="'+tasks[j-1].name+'" class="'+(n>=j?'done':current===j?'current':'')+'">'+icon(n>=j?'Check':tasks[j-1].icon,15)+'</i>').join('')
      markup(route,'<div>'+taskList+'</div><strong>'+(deployed?'Seismic station':target.name)+'</strong><progress max="1"></progress>')
      const progress=route.querySelector('progress')!
      progress.hidden=!s.astronaut.work
      if(!progress.hidden)progress.value=workProgress(s,target.seconds)
    }
    put($('.notice'),s.notice)
    const list=measurements(s)
    const box=$('.readouts')
    // The readings the task is about stand out, and the rest step back.
    const watch=task?.watch??[]
    app.classList.toggle('watching',list.some(([label])=>watch.includes(label)))
    if(box.children.length!==list.length)box.innerHTML=list.map(()=>'<div><span></span><b></b></div>').join('')
    list.forEach(([label,val],i)=>{
      const row=box.children[i]
      const guided=p==='final'&&!m.hard
      if(trim&&i<2){
        const error=i?s.astronaut.laserSlope:s.astronaut.reflectorYaw
        row.classList.toggle('outside',Math.abs(error)>tolerance)
        ;(row as HTMLElement).style.setProperty('--angle',clamp(.5+error/(24*DEG))*100+'%')
      }else if(row.classList.contains('outside'))row.classList.remove('outside')
      const contact=guided&&i===0&&!!s.descent.probe&&s.power.batteryBus>22
      row.classList.toggle('contact',contact)
      row.classList.toggle('watched',watch.includes(label))
      row.classList.toggle('setpoint',(isDock(p)||isCutoff(p))&&label==='Target speed'||guided&&i===2||(p==='brake'||p==='approach')&&i===3)
      const packAlert=p==='eva'&&(label.startsWith('LMP ·')||label.startsWith('CDR ·')||
        label==='O₂ · CDR / LMP'&&!!s.astronaut.support?.crew.some(pack=>oxygenFraction(pack)<.15))
      row.classList.toggle('unsafe',isDock(p)&&label==='Closing'&&s.docking.closing>contactLimit||packAlert||guided&&s.descent.h<15&&
        (i===3&&Math.hypot(s.descent.vx,s.descent.dz)>driftLimit(s.orbit.u)||i===1&&s.orbit.u<-2))
      put(row.firstElementChild as HTMLElement,contact?'Contact light':label)
      put(row.lastElementChild as HTMLElement,val)
    })
    const count=$('.countdown')
    const left=p==='count'?-s.time:p==='return'&&timed(s)?untilMoment(s):0
    count.hidden=p!=='count'&&(left<=0||left>9)
    if(!count.hidden)put(count,String(Math.ceil(left)))
    const gauge=$('.fuel')
    gauge.hidden=!e.capacity||p==='eva'||p==='arm'||p==='hatch'
    if(!gauge.hidden){
      const part=p==='return'?'Ascent':isDock(p)?'SM RCS':p==='rendezvous'?'LM RCS':['','S-IC','S-II','S-IVB','SPS','Descent','Ascent','CM'][e.stage]
      const fuel=p==='return'?APS.fuel:e.prop
      const percent=p==='return'?100:100*clamp(e.prop/e.capacity)
      markup(gauge,'<div>'+part+(usable.has(part)?' · Usable propellant':' · Propellant')+'</div><b>'+number(Math.round(fuel))+' kg</b><div class="tank"><i style="width:'+percent.toFixed(2)+'%"></i></div>')
    }
    const target=$('.target')
    target.hidden=!isDock(p)||s.docking.roll>0||s.docking.contactAge>=0||inCabin(s,mode)
    if(!target.hidden){
      const d=s.docking,scale=76/Math.max(1,d.range*.27)
      const k=Math.min(scale,84/Math.max(.001,Math.hypot(d.x,d.y)))
      target.querySelector('.aim')!.setAttribute('transform','translate('+(d.x*k).toFixed(2)+' '+(-d.y*k).toFixed(2)+')')
    }
    this.place()
  }
}
