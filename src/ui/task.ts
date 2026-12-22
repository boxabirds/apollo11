import {clockGuide,pilotFree} from '../flight/trueClock.ts'
import {activeCabin} from '../flight/cabinFlight.ts'
import {insertionBrief} from './insertion.ts'
import {isDock,type Phase} from '../flight/state.ts'
import type {Mission} from '../flight/mission.ts'
import {request,routine,type Request} from '../flight/checklist.ts'
import {isCutoff,launchSteps,offered,timed} from '../flight/handsOn.ts'
import {control,goalSpeed} from './aim.ts'

// The cockpit has the real sight in place of the ring on the display.
/** Below this height, m, the landing's ground speed is read as drift. */
export const driftHeight=15
export const groundLabel=(h:number)=>h<driftHeight?'Drift':'Ground speed'
export const ringGoal='Center the orange ring.',sightGoal='Fly toward Eagle’s target until it is in the middle of the sight.'
export interface Brief {
  kind:Request
  held:boolean
  title:string
  goal:string
  detail:string
  action:string
  key:string
  pressure:string
  /** The sidebar readings (measurements() labels) this task is about, to be emphasised. */
  watch:string[]
}

const explanation:Partial<Record<Phase,string>>={
  arm:'Start the crossing to walk the full length of the arm. You can also hold Walk or Back to set your own pace. Stop at the hatch to board.',
  hatch:'Run a voice check with Mission Control before the final count. This also confirms the crew can hear one another.',
  ready:'Confirm that all three fuel cells are connected in Systems. Confirming advances the clock to the final ten seconds of the count.',
  sic:'Authorize separation of the first stage. The flight computer waits for the planned release time before firing the next stage. On Apollo 11 the Saturn computer sequenced this by itself.',
  sii:'Authorize the next release. The interstage around the five engines drops away automatically. The flared sleeve above the second stage leaves with that stage. On Apollo 11 the Saturn computer did this by itself.',
  sivb:'Authorize engine cutoff at the parking orbit. The single J-2 will be needed again to leave Earth. On Apollo 11 the Saturn computer commanded cutoff by itself.',
  park:'Arm the restart. The third stage will fire at the departure point. You can watch the coast or advance to the burn.',
  separate:'Authorize Columbia to separate from the third stage. The four adapter panels open the way to Eagle. Wait for the pilot to complete the turn, then close the gap.',
  extract:'Authorize release only after the latches are closed. Columbia will pull Eagle out of the third stage.',
  outward:'Approve the navigation correction. The crew will make the burn at the calculated time on the way to the Moon.',
  loi:'Slow the spacecraft enough for the Moon to capture it. The crew turns the main engine into the direction of travel and manages cutoff.',
  orbit:'Authorize the second braking burn to make the lunar orbit more nearly circular. The computer will start the engine at the calculated time.',
  pdi:'Start the long braking burn. Eagle initially flies feet first, then pitches upright for the landing.',
  landed:'Begin the moonwalk preparations. The clock advances during cabin preparation. At the foot of the ladder you will test the climb back up before stepping onto the surface.',
  return:'Authorize liftoff after the crew has rested and checked the cabin. Eagle’s lower half stays on the Moon.',
  link:'The crew and samples must be aboard Columbia before Eagle can be released. Confirm the transfer to schedule separation. It takes about two hours: opening the tunnel, cleaning off Moon dust, stowing the probe and drogue in Eagle and passing the boxes across.',
  tei:'Authorize the return sequence. Columbia first moves clear of Eagle, then fires its main engine to leave lunar orbit.',
  inward:'Approve the trajectory correction for the narrow atmospheric entry corridor.',
  service:'Separate the service module to uncover Columbia’s heat shield. The crew must then turn the capsule shield first.',
  orient:'Columbia turned 45° to the left to let the service module go. The blunt heat shield must face forward before the air arrives. On Apollo 11 Michael Collins turned her back by hand with short pulses, while the steam vent of the cooling system kept pushing the nose to the left. The computer took over shortly before the atmosphere.',
  capture:'The engine must stop at the right speed. Too early, and the far end of the orbit stays too high. Too late, and it drops toward the Moon, about 15 km for each second. The second burn can put a small error right. On Apollo 11 the computer stopped the engine. Michael Collins counted down the last seconds and was to switch it off as well.',
  depart:'Now the engine adds speed. Too early, and Columbia is too slow for the way home. Too late, and she is too fast. Each second of error needs a bigger course correction, and the small jets have little propellant. On Apollo 11 the computer stopped this engine too. The burn ran longer than Michael Collins expected, so he threw the switches himself, in the same second as the computer.',
  entry:'Arm the two drogue parachutes. Arming enables the pressure switch to start deployment as Columbia descends.',
  drogue:'Arm the three main parachutes. The pressure switch triggers pilot chutes that pull out the mains.'
}

// The short wording stays next to the actual control. The expanded
// explanation is available without losing mission time or moving the camera.
export function brief(m:Mission,[button,hint,off]:[string,string,boolean?]):Brief|undefined{
  const cabin=activeCabin(m.s)
  if(cabin&&!m.autoPlay&&!m.s.failure)return insertionBrief(m.s,cabin)
  if(m.autoPlay||routine(m))return
  const kind=request(m)
  if(!kind)return
  const s=m.s,p=s.phase,d=s.docking
  const held=s.hold||!s.running
  const key='Enter'
  let title=button,goal=hint,detail=explanation[p]??''
  let action=off?'':button
  let watch:string[]=[]
  if(isDock(p)){
    const lunar=p==='dock'
    title=lunar?'Fly Columbia to Eagle':'Dock with Eagle'
    goal=d.auto?(lunar?'Assisted approach. Use any translation control to fly Columbia yourself.':'The crew is flying the approach. Use any translation control to take over.'):
      d.closing>.25||d.az<-.001?hint+(hint.includes('0.25')?'':' Aim below 0.25 m/s at contact.'):
      ringGoal+' Tap '+control(s,'Forward')+' to close and '+control(s,'Back')+' to slow below 0.25 m/s.'
    detail='Use '+control(s,'Left')+' and '+control(s,'Right')+' for horizontal movement, '+control(s,'Up')+' and '+control(s,'Down')+' for vertical movement. Keep the orange ring inside the crosshairs. Tap '+control(s,'Forward')+' to close and '+control(s,'Back')+' to brake. At contact stay within 0.18 m of center with less than 0.12 m/s of sideways motion.'
    detail+=' In Cockpit view, fly toward Eagle’s target until it fills the center of the sight.'
    if(!d.auto)watch=['Closing','Target speed']
    if(!m.hard&&!d.auto)detail+=' Assist docking flies the approach until you use a thruster.'
    detail+=' To hand back the whole task, return to flight and press Esc or choose Give control to the crew.'
    detail+=lunar?' You are now the command module pilot, alone in Columbia, as Mike Collins was. Eagle holds its attitude and does not come toward you.':' On Apollo 11 Mike Collins flew this from the left seat.'
  }else if(p==='tli'){
    title='Control the departure burn'
    goal=s.manualInjection?'Keep Pitch on Target pitch. '+control(s,'Nose up')+' raises the nose, '+control(s,'Nose down')+' lowers it.':
      'The computer is steering toward the Moon. Take over to fly the pitch program yourself.'
    detail='With control, use Nose up and Nose down to keep Pitch equal to Target pitch while the engine burns. The bar under this task shows how far off you are: the middle is on target. The target pitch changes slowly through the burn, so keep following it. When you let go, the nose holds its pitch, so the gap grows as the target moves on. Return to guidance hands the burn back to the crew. On Apollo 11 the Saturn computer flew this burn. Steering it yourself is a game option.'
    if(s.manualInjection)watch=m.hard?['Pitch']:['Pitch','Target pitch']
  }else if(p==='final'){
    title='Land Eagle'
    if(kind==='pilot')watch=['Vertical speed',groundLabel(s.descent.h)]
    goal=s.hold?(m.guided?'The computer is steering into boulders by West Crater. Take over, and the commander flies on past them unless you intervene.':
        'The computer is steering into boulders by West Crater. Take over, level off and fly on past them.'):
      s.descent.manual?'Control thrust and attitude. Cancel drift and ease below 1 m/s before contact.':
      s.descent.pilot||!m.guided?'Fwd and Back set the speed over the ground. Lift and Sink set the descent rate. Stop over clear ground.':
      'The commander is flying on past the boulders. Use any control to take over.'
    detail='Apollo 11 landed 920 m beyond the point of takeover, about 335 m past the computer’s target. Fwd and Back change the speed over the ground, which Eagle then holds. Left and Right do the same sideways. '+
      (s.descent.manual?'Thrust and Cut change engine power directly.':'Lift makes the target speed less negative. Sink increases the descent rate. Direct throttle switches from rate control to engine power.')+
      ' Slow down in good time. The fuel allows about 45 seconds more than the real landing took. Touch down nearly vertically on level ground clear of rocks.'
  }else if(isCutoff(p)){
    const goalText=Math.round(goalSpeed[p]).toLocaleString('en-US')+' m/s',verb=p==='capture'?'falls to ':'reaches '
    title='Stop the engine'
    watch=m.hard?['Speed']:['Speed','Target speed']
    goal=offered(m)?'The computer will stop the engine when the speed '+verb+goalText+'. You can do it yourself.':
      'Press '+button+' when the speed '+verb+goalText+'.'
  }else if(p==='return'&&timed(s)){
    title='Launch Eagle'
    goal=offered(m)?'Liftoff takes three controls in order, in the last five seconds. You can work them yourself.':
      'At 5: '+launchSteps.join(', then ')+'. Finish before zero.'
    detail='Abort Stage lets go of the lower half of Eagle. Engine Arm lets the computer fire the engine. Proceed tells it to go at zero. Columbia passes overhead on a fixed schedule. Miss zero and you can retry the count. On Apollo 11 Buzz Aldrin counted down and pressed Proceed. Neil Armstrong worked the other two. The word “Ascent” on the tape is the position of the Engine Arm switch.'
  }else if(p==='orient'){
    title='Turn the heat shield forward'
    goal='Use '+control(s,'Turn right')+' until the needle is in the middle, within 5°. Stop the turn, then let the computer hold it.'
    if(s.turn)watch=['Shield off by','Turning']
  }else if(p==='undock'){
    detail=s.gear?'Approve departure after the landing legs extend. Columbia will finish the inspection before the descent orbit burn.':'Transfer to Eagle and extend all four landing legs. Once they lock, you can authorize the descent orbit burn.'
  }else if(p==='sii'&&!m.guided&&!s.tower){
    detail='Authorize release of the escape tower. The second stage continues to burn. You will arm second-stage separation separately. On Apollo 11 the Saturn computer sequenced these events by itself.'
  }else if(p==='eva'){
    if(kind==='walk'){
      title='Reach the next site'
      goal='Follow the marker. '+hint+'.'
      if(s.astronaut.pilotWalk?.active){
        title='Walk the pilot'
        goal=clockGuide(s)??(pilotFree(s.astronaut)?'The commander is collecting. Go where you like.':'Rejoin to continue. Switch walkers in Tasks when close.')
      }
      detail='W walks in the direction you face. S backs up. With the keyboard alone, A and D turn, and Q and E or Shift+A and Shift+D sidestep. With the mouse, drag to steer, and A and D sidestep. Shift+W starts a lope. Space jumps. On a touchscreen use the stick and side arrows. Enter handles equipment.'
      if(s.astronaut.pilotWalk?.active)
        detail+=' The marker points to the commander. Rejoin the crew sends you back to your station. The crew finish each job before you can walk again.'
    }else if(kind==='align'){
      title='Align the reflector'
      watch=['Azimuth','Level']
      detail='Turn − and Turn + (A and D) swing the pallet until the pin’s thin shadow lies on the red line. Tip − and Tip + (W and S) bring the bubble into the ring. Confirm once both errors are inside 5°, or let the crew line it up.'
    }else{
      detail='Select the action once to carry out this step. The crew will stop at the next decision.'+
        (s.astronaut.ladder>=1?' Space is for jumping while walking. Use Enter to handle equipment.':' Use Enter to confirm a step on the ladder.')
    }
  }else if((p==='entry'||p==='drogue')&&kind==='confirm'){
    watch=['Altitude']
  }else if(p==='splash'){
    detail=s.sea.stableAt>=0?'Open the flight report to review the mission.':s.sea.released<0?'Release the parachutes before the wind drags the capsule over.':'The capsule has rolled over. Start the compressors to fill the flotation bags and raise the hatch above water.'
  }
  // Keep the Hard flight display terse. A pilot who asks for help
  // still gets the actual technique and the instrument to watch.
  if(m.hard){
    detail=[goal!==title?goal:'',detail].filter(Boolean).join(' ')
    goal=title
    if((kind==='pilot'||kind==='walk')&&!timed(s))action=''
  }
  return {kind,held,title,goal,detail,action,key,watch,
    pressure:offered(m)?'Your choice':held?'Your turn':kind==='optional'?'Optional':kind==='pilot'?'Manual':'Required'}
}
