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

const row=(glyph:Icon,title:string,detail:string,shortcut='')=>
  `<li>${icon(glyph,21)}<div><strong>${title}</strong>${shortcut?'<kbd>'+shortcut+'</kbd>':''}<p>${detail}</p></div></li>`
const key=(s:string)=>'<kbd>'+s+'</kbd>'
function flight(touch:boolean){
  const audio=prefs.authentic?
    'Tape marks original NASA recordings. '+(prefs.generated?'AI marks recreated voices for game instructions and reactions.':'Extra instructions appear as captions.'):
    'The crew uses simulated voices. Turn on Authentic mission voices in Sound to hear NASA recordings.'
  return row('Orbit','Look around','Drag to orbit the camera. '+(touch?'Pinch to zoom and drag with two fingers to pan.':'Scroll to zoom. Shift-drag to pan.'))+
    row('GraduationCap','Learn','Select Learn, then '+(touch?'tap':'click')+' an object to see photographs and explanations in plain English or technical detail.',touch?'':'K')+
    row('FastForward','Follow the clock','Time speeds up during quiet stretches and slows for key moments. Use the top bar to pause or rewind.')+
    row('PanelTop','Cockpit','Choose Cockpit when available to look through the crew’s windows.',touch?'':'V')+
    row('AudioLines','Crew radio',audio)
}
function walk(touch:boolean){
  return touch?
    row('Footprints','Walk and turn','Move the stick up or down to walk forward or back. Move it left or right to turn.')+
    row('Move','Try a sidestep','Use the arrows beside Jump to step sideways while facing the same way.')+
    row('ChevronsRight','Lope','Push the stick fully forward for a longer, bouncing stride.')+
    row('ArrowUp','Jump','Tap Jump with your boots planted. Your direction at takeoff carries you through the air.')+
    row('Hand','Handle equipment','Follow the marker. Tap the orange action button to use the tool or confirm the next step.'):
    row('Footprints','Walk and turn',key('W')+' walks the way you face. '+key('S')+' backs up. Turn with '+key('A')+' and '+key('D')+'.')+
    row('Move','Try a sidestep','Use '+key('Q')+' or '+key('E')+' to step sideways. '+key('Shift')+' with '+key('A')+' or '+key('D')+' works too.')+
    row('ChevronsRight','Lope','Hold '+key('Shift')+' with '+key('W')+' for a longer, bouncing stride.')+
    row('ArrowUp','Jump','Press '+key('Space')+' with your boots planted. Your direction at takeoff carries you through the air.')+
    row('Hand','Handle equipment','Follow the marker. Press '+key('Enter')+' to perform the action on the orange button.')
}
export function showBriefing(kind:Briefing){
  const moon=kind==='walkBriefing',touch=matchMedia('(pointer: coarse)').matches
  const action=moon?'Start exploring':fieldStart&&prefs.walkBriefing?'Next':'Begin flight'
  const intro=moon?
    'You’re the commander. Gravity here is about one sixth of Earth’s. Try a few steps and a jump before your first task.':
    'Every scene is interactive in 3D. We’ve used NASA records, photographs and flight data to get as close as we can to Apollo 11.'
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
