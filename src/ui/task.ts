import {isDock,type Phase} from '../flight/state.ts'
import type {Mission} from '../flight/mission.ts'
import {request,type Request} from '../flight/checklist.ts'

// The cockpit has the real sight in place of the ring on the display.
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
}

const explanation:Partial<Record<Phase,string>>={
  arm:'Start the crossing to walk the full length of the arm. You can also hold Walk or Back to set your own pace. Stop at the hatch to board.',
  hatch:'Run a voice check with Mission Control before the final count. This also confirms the crew can hear one another.',
  ready:'Confirm that all three fuel cells are connected in Systems. Confirming advances the clock to the final ten seconds of the count.',
  sic:'Authorize separation of the first stage. The flight computer waits for the planned release time before firing the next stage. On Apollo 11 the Saturn computer sequenced this by itself. Trim is a game control: Saturn guidance steered the real ascent.',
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
  orient:'Start the attitude-control sequence. Watch the small jets turn the blunt heat shield toward the incoming air.',
  entry:'Arm the two drogue parachutes. Arming enables the pressure switch to start deployment as Columbia descends.',
  drogue:'Arm the three main parachutes. The pressure switch triggers pilot chutes that pull out the mains.'
}

// In Easy the crew takes a step that has waited this long.
export const patience=5
/** Seconds left before the crew acts on a prompt in Easy. Elsewhere it waits
 * for as long as the player likes. A player who has taken the stick keeps it:
 * coasting toward a docking or a landing needs long spells with no input. */
export const timeLeft=(task:Brief|undefined,guided:boolean,waited:number,flown=false)=>
  guided&&dismissible(task)&&!(task!.kind==='pilot'&&flown)?Math.max(0,patience-waited):undefined

/** A prompt the player can wave away. The crew then flies on by itself.
 * An optional one is only an offer, so there is nothing to dismiss. */
export const dismissible=(task?:Brief)=>!!task&&task.kind!=='optional'

// The short wording stays next to the actual control. The expanded
// explanation is available without losing mission time or moving the camera.
export function brief(m:Mission,[button,hint,off]:[string,string,boolean?]):Brief|undefined{
  if(m.autoPlay)return
  const kind=request(m)
  if(!kind)return
  const s=m.s,p=s.phase,d=s.docking
  const held=s.hold||!s.running
  const key='Enter'
  let title=button,goal=hint,detail=explanation[p]??''
  let action=off?'':button
  if(isDock(p)){
    const lunar=p==='dock'
    title=lunar?'Fly Columbia to Eagle':'Dock with Eagle'
    goal=d.auto?(lunar?'Assisted approach. Use any translation control to fly Columbia yourself.':'The crew is flying the approach. Use any translation control to take over.'):
      d.closing>.25||d.az<-.001?hint+' Aim below 0.25 m/s at contact.':
      ringGoal+' Use Close to move in and Brake to slow below 0.25 m/s.'
    detail='Use Left and Right for the horizontal offset, Up and Down for the vertical offset. Keep the moving orange ring inside the crosshairs. Pulse Close and Brake. At contact stay within 0.18 m of center with less than 0.12 m/s of sideways motion.'
    detail+=' The Cockpit view has the real sight: fly toward Eagle’s target until it fills the middle of the mark.'
    if(!m.hard&&!d.auto)detail+=lunar?' Assist docking flies the approach for you.':' Assist docking hands the approach to the crew.'
    detail+=lunar?' You are now the command module pilot, alone in Columbia, as Mike Collins was. Eagle holds its attitude and does not come toward you.':' On Apollo 11 Mike Collins flew this from the left seat.'
  }else if(p==='tli'){
    title='Control the departure burn'
    goal=s.manualInjection?hint:'The computer is steering toward the Moon. Take over to fly the pitch program yourself.'
    detail='With control, use Trim − and Trim + to match Pitch to Target pitch as the burn progresses. Return to guidance hands the burn back to the crew. On Apollo 11 the Saturn computer flew this burn. Steering it yourself is a game option.'
  }else if(p==='final'){
    title='Land Eagle'
    goal=s.hold?(m.guided?'The computer is steering into boulders by West Crater. Take over, and the commander flies on past them unless you intervene.':
        'The computer is steering into boulders by West Crater. Take over, level off and fly on past them.'):
      s.descent.manual?'Control thrust and attitude. Cancel drift and ease below 1 m/s before contact.':
      s.descent.pilot||!m.guided?'Fwd and Back set the speed over the ground. Lift and Sink set the descent rate. Stop over clear ground.':
      'The commander is flying on past the boulders. Use any control to take over.'
    detail='Apollo 11 landed 920 m beyond the point of takeover, about 335 m past the computer’s target. Fwd and Back change the speed over the ground, which Eagle then holds. Left and Right do the same sideways. '+
      (s.descent.manual?'Thrust and Cut change engine power directly.':'Lift makes the target speed less negative. Sink increases the descent rate. Direct throttle switches from rate control to engine power.')+
      ' Slow down in good time. The fuel allows about 45 seconds more than the real landing took. Touch down nearly vertically on level ground clear of rocks.'
  }else if(p==='undock'){
    detail=s.gear?'Approve departure after the landing legs extend. Columbia will finish the inspection before the descent orbit burn.':'Transfer to Eagle and extend all four landing legs. Once they lock, you can authorize the descent orbit burn.'
  }else if(p==='sii'&&!m.guided&&!s.tower){
    detail='Authorize release of the escape tower. The second stage continues to burn. You will arm second-stage separation separately. On Apollo 11 the Saturn computer sequenced these events by itself.'
  }else if(p==='eva'){
    if(kind==='walk'){
      title='Reach the next site'
      goal='Follow the marker. '+hint+'.'
      detail='W walks in the direction you face. S backs up. A and D turn. Q and E or Shift+A and Shift+D sidestep. Shift+W starts a lope. Space jumps. On a touchscreen use the stick and side arrows. Enter handles equipment.'
    }else if(kind==='align'){
      title='Align the reflector'
      detail='Use Az − and Az + to center the shadow. Use Tilt − and Tilt + to level the bubble. Get both angular errors inside 5° before confirming.'
    }else{
      detail='Select the action once to carry out this step. The crew will stop at the next decision.'+
        (s.astronaut.ladder>=1?' Space is for jumping while walking. Use Enter to handle equipment.':' Use Enter to confirm a step on the ladder.')
    }
  }else if(p==='splash'){
    detail=s.sea.stableAt>=0?'Open the flight report to review the mission.':s.sea.released<0?'Release the parachutes before the wind drags the capsule over.':'The capsule has rolled over. Start the compressors to fill the flotation bags and raise the hatch above water.'
  }
  // The unassisted level identifies the task, but never reveals the arming
  // window, steering solution or safety limits.
  if(m.hard){
    goal=title
    detail='Manual flight. Use the instruments and flight controls to complete this task.'
    if(kind==='pilot'||kind==='walk')action=''
  }
  return {kind,held,title,goal,detail,action,key,
    pressure:held?'Your turn':kind==='optional'?'Optional':kind==='pilot'?'Manual':'Required'}
}
