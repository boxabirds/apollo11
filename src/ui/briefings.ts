import {firstView} from '../flight/firstStep.ts'
import type {State} from '../flight/state.ts'
import {fieldStart,icon,overlay,prefs,settingsChanged,tool,type Icon} from './kit.ts'
import './briefings.css'

export type Briefing='flightBriefing'|'walkBriefing'
export const isBriefing=(kind:string):kind is Briefing=>kind==='flightBriefing'||kind==='walkBriefing'

// Only offer controls once both boots are down and the first footprint
// camera has given control back. Field training may begin at this point.
export function canWalk(s:State){
  const a=s.astronaut
  return s.phase==='eva'&&a.ladder>=1&&!a.work&&!a.staging&&!a.h&&!s.hold&&!firstView(s)
}

const row=(glyph:Icon,title:string,detail:string,shortcut='',only='')=>
  `<li${only?' class="'+only+'"':''}>${icon(glyph,26)}<div><h3>${title}</h3>${shortcut?'<kbd>'+shortcut+'</kbd>':''}<p>${detail}</p></div></li>`
const key=(s:string)=>'<kbd>'+s+'</kbd>'
function flight(touch:boolean){
  const audio=prefs.authentic?
    'Tape marks original NASA recordings. '+(prefs.generated?'AI marks recreated voices for game instructions and reactions.':'Extra instructions appear as captions.'):
    'The crew uses simulated voices. Turn on Authentic mission voices in Sound to hear NASA recordings.'
  return row('Hand','Who has control','Grey means the crew is flying. When they say “You have control”, an orange label and orange corners appear with the '+(touch?'controls':'keys')+' you can use. Look for the task cue. If a countdown is running, finish before zero. '+(touch?'Select Give control to the crew':'Press '+key('Esc'))+' to hand the job back.')+
    row('Orbit','Look around','Drag to orbit the camera. '+(touch?'Pinch to zoom and drag with two fingers to pan.':'Scroll to zoom. Shift-drag to pan.'))+
    row('GraduationCap','Learn','Select Learn and '+(touch?'tap':'click')+' an object for photos, plain English explanations or technical detail.',touch?'':'K')+
    row('FastForward','Mission clock','Time speeds up between key moments. Pause or rewind on the top bar.')+
    row('PanelTop','Cockpit','Select Cockpit when available to see the crew’s view.',touch?'':'V')+
    row('AudioLines','Crew radio',audio)
}
function walk(touch:boolean){
  return touch?
    row('Footprints','Walk and turn','Push the stick up or down to walk forward or back. Left and right turn.')+
    row('Move','Sidestep','Use the arrows next to Jump to move sideways without turning.')+
    row('ChevronsRight','Lope','Push the stick fully forward for a longer, bouncing stride.')+
    row('ArrowUp','Jump','Tap Jump with both boots down. You’ll keep moving the way you took off.')+
    row('Hand','Equipment','Follow the marker. Tap the orange action button to use a tool.'):
    // Both ways are listed, and the one in use shows (controls.ts sets data-walk).
    row('Footprints','Walk and turn',key('W')+' walks the way you face. '+key('S')+' backs up. Turn with '+key('A')+' and '+key('D')+'.','','by-keys')+
    row('Move','Sidestep','Use '+key('Q')+' or '+key('E')+' to step sideways. '+key('Shift')+' with '+key('A')+' or '+key('D')+' works too.','','by-keys')+
    row('Footprints','Walk and steer',key('W')+' walks the way you face. '+key('S')+' backs up. Drag the picture while you walk to steer. Standing still, a drag looks around without turning you.','','by-mouse')+
    row('Move','Sidestep',key('A')+' and '+key('D')+' step sideways. Prefer the keyboard alone? Press '+key('Q')+' or '+key('E')+' and '+key('A')+' and '+key('D')+' turn again.','','by-mouse')+
    row('ChevronsRight','Lope','Hold '+key('Shift')+' with '+key('W')+' for a longer, bouncing stride.')+
    row('ArrowUp','Jump','Press '+key('Space')+' with your boots planted. Your direction at takeoff carries you through the air.')+
    row('Hand','Equipment','Follow the marker. Press '+key('Enter')+' to perform the action on the orange button.')
}
export function showBriefing(kind:Briefing){
  const moon=kind==='walkBriefing',touch=matchMedia('(pointer: coarse)').matches
  const action=moon?'Start exploring':fieldStart&&prefs.walkBriefing?'Next':'Begin flight'
  const intro=moon?
    'Gravity here is about one sixth of Earth’s. Try a few steps and a jump before your first task.':
    'Explore every scene in 3D. We’ve used NASA photos and flight data to recreate Apollo 11, with some choices of our own. You fly as an original commander, you can change the mission flag, and the moonwalk is shortened. It includes the lander inspection and omits some samples and photographs.'
  overlay.innerHTML=`<div class="shade brief-shade"></div>
    <section class="panel introduction" role="dialog" aria-modal="true" aria-labelledby="brief-title" data-briefing="${kind}">
      <header>
        <div><div class="overline">Apollo 11 · ${moon?'Tranquility Base':'Mission briefing'}</div>
          <h2 id="brief-title">${moon?'Moving on the Moon':'Before you fly'}</h2>
        </div>${tool('close',moon?'Continue to the surface':'Back to menu','X')}
      </header>
      <div class="panel-main" tabindex="0">
        <p>${intro}</p>
        <ul>${moon?walk(touch):flight(touch)}</ul>
      </div>
      <footer>
        <label><input type="checkbox" name="${kind}" id="skip-briefing">Don’t show again</label>
        <button data-do="begin" class="primary">${action}${icon('ArrowRight',18)}</button>
      </footer>
    </section>`
  overlay.querySelector<HTMLButtonElement>('[data-do=begin]')!.focus({preventScroll:true})
}
export function rememberBriefing(kind:Briefing){
  const box=overlay.querySelector<HTMLInputElement>('#skip-briefing')
  if(box?.checked){
    prefs[kind]=false
    settingsChanged()
  }
}
