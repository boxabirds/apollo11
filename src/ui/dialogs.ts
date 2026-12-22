import {type CabinJob,targetControl} from '../flight/cabinJob.ts'
import {controlById} from '../flight/cabinControls.ts'
import {assistance,helpOptions,neighbours} from './cabinGuide.ts'
import type {Brief} from './task.ts'
import {offlineLabel,offlineOn,offlineSupported} from '../offline.ts'
import {availableOxygen,reserve,type Pack} from '../flight/lifeSupport.ts'
import {GET} from '../flight/transfer.ts'
import {presentationLink} from './present.ts'
import {recordSampleMass} from '../flight/missionTime.ts'
import {voices,accent} from '../sound/voices.ts'
import {overlay,esc,prefs,percent,tool,icon,flagImage,levels,selected,fieldStart,two,$,met,duration} from './kit.ts'
import {chapters,phases,chapterIndex,type State} from '../flight/state.ts'
import flags from '../data/flags.json'
import {controls} from './hud.ts'
import {logMessages,originLabel,source} from '../sound/missionVoices.ts'
import {ambienceRows} from './ambienceSettings.ts'
import creditRows from '../data/credits.json'
import {creditsBody,learnList} from './credits.ts'
import {baseUrl} from '../gpu/geometry.ts'
import type {Library} from '../learn/types.ts'

const button=(a:string,b:string,c='btn')=>'<button class="'+c+'" data-do="'+a+'">'+b+'</button>'
const data=(k:string,v:string)=>'<div class="datum"><span>'+k+'</span><b>'+v+'</b></div>'
export function dialog(title:string,body:string,kind='plain',close=true){
  overlay.innerHTML='<div class="shade" data-do="'+(close?'close':'')+'"></div><section role="dialog" aria-modal="true" aria-label="'+esc(title)+'" class="panel '+kind+'"><header><div><div class="overline">Apollo 11</div><h2>'+title+'</h2></div>'+(close?tool('close','Close panel','X'):'')+'</header><div class="panel-main">'+body+'</div></section>'
  overlay.querySelector<HTMLButtonElement>('button')?.focus({preventScroll:true})
}
export function chooseFlag(){
  dialog('Mission flag','<p>Apollo 11 flew US markings.</p><label class="search">'+icon('Search')+'<input id="search" placeholder="Find a country or territory" type="search" autocomplete="off" aria-label="Find a flag"></label><div id="nations"></div>','selector')
  const search=$<HTMLInputElement>('#search')
  const render=()=>{
    const q=search.value.trim().toLowerCase()
    const rows=flags.filter(x=>x.name.toLowerCase().includes(q)||x.code===q)
    $('#nations').innerHTML=rows.map(x=>button('flag:'+x.code,flagImage(x.code,true)+esc(x.name)+(prefs.flag===x.code?icon('Check'):''),'country')).join('')||'<p>No matches found.</p>'
  }
  search.oninput=render
  render()
  search.focus()
}
export function chooseChapter(){
  const cards=chapters.map(([p,t,,desc],i)=>{
    const item=(id:string,n:string,title:string,detail:string,active:boolean)=>button(id,'<em>'+n+'</em><div><strong>'+title+'</strong><small>'+detail+'</small></div>'+icon(active?'Check':'ChevronRight',17),'chapter '+(active?'selected':''))
    let row=item('chapter:'+p,two(i+1),t,desc,selected===p&&!fieldStart)
    if(p==='separate')row+=item('chapter:outward','04a','Leaving Earth','Look back at Earth through Columbia’s window and see the whole globe on the way to the Moon.',selected==='outward')
    if(p==='tei')row+=item('chapter:inward','10a','Leaving the Moon','Watch the Moon recede through Columbia’s window as the crew heads home.',selected==='inward')
    if(p==='landed'){
      row+=item('field:contingency','08a','Contingency sample','Unfold the sampler, make five sweeps and secure the bag in your thigh pocket.',fieldStart==='contingency')
      row+=item('field:station','08b','Equipment bay','Photograph the pilot’s descent, try the lunar gravity and unpack the equipment.',fieldStart==='station')
      row+=item('field:flag','08c','Mission flag','Join your crewmate to assemble and plant the flag.',fieldStart==='flag')
      row+=item('field:bulk','08d','Bulk sample','Fill the first return box with 22 scoop loads and seal it.',fieldStart==='bulk')
      row+=item('field:inspection','08e','Inspect Eagle','Photograph the sample area and the soil while the pilot inspects the lander.',fieldStart==='inspection')
      row+=item('field:science','08f','Science package','Unload the instruments, aim the reflector and deploy the seismic station.',fieldStart==='science')
      row+=item('field:crater','08g','Little West crater','Run east to the rim, take the pictures and hurry back.',fieldStart==='crater')
      row+=item('field:cores','08h','Soil cores','Guide the pilot through both tube samples.',fieldStart==='cores')
      row+=item('field:basalt','08i','Basalt sample','Pick up, examine and pack a volcanic rock.',fieldStart==='basalt')
    }
    if(p==='landed')row+=item('field:boarding','08j','Board Eagle','Hoist both sample boxes and bring the crew through the forward hatch.',fieldStart==='boarding')
    if(p==='service'){
      row+=item('chapter:mains','11a','Main parachutes','Watch the deployment and inflation of all three canopies.',selected==='mains')
      row+=item('chapter:splash','11b','Splashdown','Start five seconds above the Pacific. Release the mains and secure the capsule.',selected==='splash')
    }
    return row
  })
  dialog('Scene select','<p>Start at a flight checkpoint. You can continue through splashdown from any chapter.</p><div class="chapters">'+cards.join('')+'</div>','wide')
}
export function flightTime(rate:number,views:{label:string,time:number}[],outside=false){
  const rates=[0,1,2,5,10,50,100,1000].map(n=>button('speed:'+n,n?n+'×':'Adaptive','btn '+(n===rate?'enabled':''))).join('')
  const stops=views.map(v=>button('flyTo:'+v.time,icon('FastForward',16)+v.label+'<time>'+met(v.time)+'</time>','fly-to')).join('')
  const note=outside?'This sets how quickly the crew moves. The mission clock also counts time omitted from the reconstruction. For example, a 70-second carry takes about 28 seconds of movement. At normal speed that reads Crew 1× and Mission clock 2.5×.':'Adaptive time slows at key maneuvers. Your selection lasts until the next phase.'
  dialog(outside?'Crew movement speed':'Time acceleration','<p>'+note+'</p><div class="rates">'+rates+'</div>'+
    button('timeline',icon('Clock',17)+'Mission clock','btn open-clock')+
    (stops?'<h3>Advance to a view</h3><p>The flight resumes at 1×.</p>'+stops:''),'acceleration')
}
function mixerRows(){
  const check=(k:'audio'|'radio'|'captions'|'presentCaptions'|'music'|'tones'|'authentic'|'generated'|'jumpLaugh'|'realisticSound',label:string)=>
    '<label class="setting"><span>'+label+'</span><input type="checkbox" id="'+(k==='radio'?'intercom':k)+'" '+(k==='music'?'':'data-audio="'+k+'" ')+(prefs[k]?'checked ':'')+((k==='tones'||k==='generated'||k==='jumpLaugh')&&!prefs.radio?'disabled':'')+'></label>'
  const slider=(label:string,key:'volume'|'musicVolume')=>
    '<div class="setting music-level"><label for="slider-'+key+'">'+label+'</label><input id="slider-'+key+'" data-slider="'+key+'" type="range" min="0" max="1" step="'+(key==='musicVolume'?'.0001':'.01')+'" value="'+prefs[key]+'" '+(key==='musicVolume'&&!prefs.music?'disabled':'')+'><output for="slider-'+key+'" id="'+key+'-percent">'+percent(prefs[key])+'</output></div>'
  return '<div class="mix-group">'+check('audio','Sound')+slider('Master volume','volume')+check('realisticSound','Realistic sound from camera viewpoint')+
    '<p class="voice-note">Outside views fall silent in space, where there is no air to carry sound. Radio and music still play.</p></div>'+
    '<div class="mix-group">'+check('music','Music')+slider('Music volume','musicVolume')+'</div>'+
    ambienceRows()+
    '<div class="radio-group">'+check('radio','Crew intercom')+check('tones','Radio beeps')+'<p class="voice-note">The game adds the radio beeps around some ground calls.</p>'+check('captions','Radio captions')+check('presentCaptions','Radio subtitles in presentations')+
    check('authentic','Authentic mission voices')+
    '<div id="game-voices" '+(prefs.authentic?'':'hidden')+'>'+check('generated','AI voices for game guidance')+check('jumpLaugh','Replay the hatch laugh on the first jump')+
    '<p class="voice-note">Tape replay marks a laugh from the hatch exchange. It is off unless you turn it on, because Armstrong laughed at the hatch, not on a jump. '+ 
    '<span id="guide-policy">'+policy()+'</span></p></div>'+
    '<a class="hear" href="./listen.html" target="_blank" rel="noopener">'+icon('Headphones',16)+'Compare original and AI voices ↗</a></div>'
}
const policy=()=>prefs.generated?'Extra guidance and later reactions use labelled AI voices that imitate the real crew.':'Extra instructions appear as captions only.'
export function radioOptions(){
  const details=$('#game-voices')
  if(!details)return
  details.hidden=!prefs.authentic
  for(const id of ['tones','generated','jumpLaugh'])$<HTMLInputElement>('#'+id).disabled=!prefs.radio
  $('#guide-policy').textContent=policy()
  const accents=$('#accent-row')
  if(accents)accents.hidden=prefs.authentic
}
export function sound(){
  dialog('Sound settings',mixerRows()+
    '<div class="dialog-actions">'+button('preview',icon('AudioLines',18)+'Test radio')+button('close','Done','primary')+'</div>','preferences sound')
}
export function settings(flag=prefs.flag,auto=prefs.autoPlay){
  const options=Object.entries(voices).map(([key,label])=>'<option value="'+key+'" '+(prefs.voice===key?'selected':'')+'>'+label+'</option>').join('')
  const dialect=accent(flag,prefs.voice)
  const speaker=dialect==='gb'?'Command and lunar module pilots':'Lunar module pilot'
  const switchRow=(k:'fps'|'shake')=>'<div class="setting"><span>'+(k==='shake'?'Camera vibration':'Frame rate')+'</span>'+button('toggle:'+k,prefs[k]?'On':'Off','toggle '+(prefs[k]?'enabled':''))+'</div>'
  dialog('Settings',
    '<label class="setting auto-play"><span>Auto play: watch while the crew flies</span><input type="checkbox" id="auto-play" '+(auto?'checked':'')+'></label>'+
    '<div class="setting-group">'+mixerRows()+
    '<div id="accent-row" '+(prefs.authentic?'hidden':'')+'><label class="setting">Crew accent<select id="voice">'+options+'</select></label><p class="voice-help">'+speaker+' · '+voices[dialect]+' English. Mission Control stays on the US channel.</p></div></div>'+
    '<label class="setting">Graphics<select id="quality">'+['auto','high','balanced','low'].map((k,i)=>'<option value="'+k+'" '+(prefs.quality===k?'selected':'')+'>'+['Adaptive','Native','Balanced','Battery saver'][i]+'</option>').join('')+'</select></label>'+
    switchRow('shake')+switchRow('fps')+
    '<p class="voice-note">Readouts use metres, kilometres and metres per second. The crew’s calls in 1969 used feet, feet per second and nautical miles.</p>'+
    '<label class="setting"><span>Show flight briefing at Start</span><input type="checkbox" id="flightBriefing" '+(prefs.flightBriefing?'checked':'')+'></label>'+
    '<label class="setting"><span>Show moonwalk controls on arrival</span><input type="checkbox" id="walkBriefing" '+(prefs.walkBriefing?'checked':'')+'></label>'+
    // The one-time hints: "Drag to look around" and the pointer at Learn (learnHint.ts).
    '<div class="setting"><span>One-time hints</span>'+button('hints','Show hints again','toggle hints')+'</div>'+
    (document.documentElement.dataset.bundle&&offlineSupported()?'<div class="setting"><span>Offline play<output id="offline-status" aria-live="polite">'+offlineLabel()+'</output></span>'+button('offline',offlineOn()?'On':'Off','toggle '+(offlineOn()?'enabled':''))+'</div>':'')+
    '<div class="dialog-actions">'+(document.fullscreenEnabled?button('fullscreen',icon(document.fullscreenElement?'Minimize':'Maximize',18)+(document.fullscreenElement?'Exit full screen':'Full screen')):'')+button('close','Done','primary')+'</div>','preferences')

}
function checklist(j:CabinJob){
  const hard=j.level==='hard',v=controlById.get(targetControl(j)??'')
  const {before,next,result}=neighbours(j)
  const row=(label:string,value?:string)=>value?'<div><dt>'+label+'</dt><dd>'+esc(value)+'</dd></div>':''
  const current=v&&!v.key?(!j.control.open[v.id]&&v.kind==='guard'?'Guard down · ':'')+j.control.position[v.id]:''
  const items=hard?row('Previous',before)+row('Now',current)+row('Check for',result)+row('Next',next):''
  const guidance=assistance(j,prefs)
  const mode=guidance==='Guided'?'Follow the orange outline to each control.':
    guidance==='Hints'?'Choose the control. A mistake reveals the target.':'Find each control on the panel. Press L for help with one line.'
  const keys=hard?'Tap a switch, then its position. Arrows select controls. Shift and an arrow select a position. Enter operates the selection. D demonstrates the line.':
    'Tap PRO on the computer or press Enter when the request flashes. The crew handles the switches.'
  return (items?'<dl class="check-notes">'+items+'</dl>':'')+
    (hard?'<label class="setting cabin-help"><span>Guidance</span><select id="cabin-help">'+
      helpOptions.map(o=>'<option'+(o===prefs.cabinHelp?' selected':'')+'>'+o+'</option>').join('')+
      '</select></label><p class="check-help">'+(prefs.cabinHelp==='Automatic'?'Fewer hints after a clean burn. More after a mistake. ':'')+mode+'</p>':'')+
    '<p class="check-help">'+keys+' C changes view. Esc in flight gives the job to the crew.</p>'+
    (v?.key?button('computer',icon('RotateCcw',18)+'Practise this command with flight paused'):'')+
    (v?.topic?button('control-learn',icon('GraduationCap',18)+'How this '+(v.key?'computer':'control')+' works'):'')
}
export function task(brief:Brief,j?:CabinJob){
  const {title,goal,detail,pressure,action,key}=brief
  dialog('Instructions',
    '<div class="task-heading"><span class="overline">'+esc(pressure)+'</span><h3>'+esc(title)+'</h3></div>'+
    (goal&&goal!==title?'<p>'+esc(goal)+'</p>':'')+
    (detail?'<p>'+esc(detail)+'</p>':'')+
    '<div class="menu-list">'+
    (j?checklist(j):'')+
    (action?pressure.startsWith('F5-')?button('task-act','Find control <kbd>L</kbd>','primary'):button('task-act',esc(action)+'<kbd>'+key+'</kbd>'+icon('ChevronRight',17),'primary'):'')+
    button('close',action?'Back to controls':'Return to flight',action?'btn':'primary')+
    '</div>','task-panel')
  overlay.querySelector<HTMLButtonElement>('.task-panel .primary')?.focus({preventScroll:true})
}
const more=(count:number)=>count?button('practice',icon('RotateCcw',18)+'Practise a task'):''
const backTo=(origin?:number)=>origin===undefined?'':button('returnFlight','Return to '+met(origin))
export function practice(steps:ReadonlyArray<{name:string,point:{s:State}}>,origin?:number){
  dialog('Practise a task',
    '<p>Pick any step from this flight. Pause to return to '+(origin===undefined?'where you left off.':met(origin)+'.')+'</p>'+
    '<div class="menu-list">'+backTo(origin)+steps.map(({name,point:{s}},i)=>
      button('repeat:'+i,'<span>'+esc(name||phases[s.phase])+'</span><kbd>'+met(s.time)+'</kbd>')).join('')+'</div>','practice')
}
const photoButton=()=>button('photo',icon('Camera',18)+'Photo mode <kbd>H</kbd>')
export function presentationPause(s:State){
  dialog('Presentation paused',
    '<p>'+phases[s.phase]+' · '+met(s.time)+'</p><div class="menu-list">'+
    button('close',icon('Play',18)+'Resume','primary')+
    photoButton()+
    '<button id="copy-presentation" class="btn" aria-live="polite">'+icon('Link',18)+'Copy link at this time</button>'+
    button('quit',icon('House',18)+'Return to main menu')+'</div>','presentation-pause',false)
  const copy=$<HTMLButtonElement>('#copy-presentation')
  const url=presentationLink(location.href,s.time)
  copy.onclick=async()=>{
    try{
      await navigator.clipboard.writeText(url)
      copy.innerHTML=icon('Check',18)+'Link copied'
    }catch{
      // The browser may forbid clipboard writes. Leave a selectable URL.
      const field=document.createElement('input')
      field.readOnly=true
      field.value=url
      field.setAttribute('aria-label','Presentation link at this time')
      field.className='btn'
      copy.replaceWith(field)
      field.select()
    }
  }
}
export function pause(s:State,count=0,origin?:number){
  dialog('Flight paused','<p>'+phases[s.phase]+' · '+met(s.time)+' · '+levels[s.level]+'</p><div class="menu-list">'+button('close',icon('Play',18)+'Resume flight','primary')+photoButton()+backTo(origin)+more(count)+(s.level==='hard'?button('computer',icon('GraduationCap',19)+'Computer training'):'')+button('learn',icon('GraduationCap',19)+'Explore this scene')+button('marble',icon('Earth',18)+'Earth photographs')+button('bare',icon('EyeOff',18)+'Hide the controls <kbd>Tab</kbd>')+button('timeline',icon('Clock',18)+'Mission clock')+button('systems',icon('Gauge',18)+'Spacecraft systems')+button('manual',icon('BookOpen',18)+'Flight manual')+button('settings',icon('Settings',18)+'Settings')+button('retry',icon('RotateCcw',18)+'Retry checkpoint')+button('quit',icon('House',18)+'Save and exit')+'</div>')
}
export function report(s:State,origin?:number,playingMusic=false,count=0){
  const st=s.stats
  if(s.phase==='return'&&s.failure.startsWith('Liftoff missed')){
    dialog('Missed liftoff','<p>'+esc(s.failure.replace(/^Liftoff missed\. /,''))+'</p><p>Retry starts 12 seconds before liftoff. At 5 seconds, press A, S, then Enter.</p>'+
      '<div class="menu-list">'+button('retry','Retry countdown','primary')+more(count)+backTo(origin)+button('quit','Main menu')+'</div>','plain',false)
    overlay.querySelector<HTMLButtonElement>('[data-do=retry]')?.focus({preventScroll:true})
    return
  }
  if(s.cabin&&s.failure){
    const missed=s.phase==='loi'&&s.time>=s.target-.01
    const guidance=missed?s.failure.replace(/^Ignition missed\. /,''):s.failure
    dialog(missed?'Ignition missed':'Burn practice',
      '<p class="result">'+esc(guidance)+'</p>'+
      (missed?'<p>The engine stayed off, leaving Columbia on a flyby. Retry starts 12 seconds before ignition. Your steering checks are complete.</p>':'')+
      '<div class="menu-list">'+button('retry',missed?'Retry ignition':'Retry step','primary')+more(count)+backTo(origin)+button('quit','Main menu','btn')+'</div>',
      'plain',false)
    overlay.querySelector<HTMLButtonElement>('[data-do=retry]')?.focus({preventScroll:true})
    return
  }
  dialog(s.failure?'Flight ended':'Mission complete',
    '<p class="result">'+(s.failure?esc(s.failure):'The crew of Apollo 11 is safely back on Earth.')+'</p>'+(s.failure?'':'<p>The game ends with Columbia afloat and the helicopters beside it. The real hatch opened at 195:49 and the crew reached the recovery ship at 196:21.</p>')+
    data('Start',phases[s.start])+(s.flags.includes('auto-play')?data('Crew assistance','Auto play used'):'')+data('Mission elapsed time',met(s.time))+data('Peak acceleration',st.g.toFixed(2)+' g')+data('Touchdown speed',Math.abs(st.landingV).toFixed(2)+' m/s')+data('Lunar traverse',st.walked.toFixed(1)+' m')+data('Samples stowed',s.astronaut.sampleMass.toFixed(3)+' kg · record '+recordSampleMass+' kg')+data('Peak heat flux',(st.maxHeat/1e6).toFixed(2)+' MW/m²')+data('Splashdown',st.splash.toFixed(2)+' m/s')+
    (st.waterAt?data('Water contact',met(st.waterAt))+data('Flotation',s.sea.inverted?s.sea.stableAt>=0?'Upright in '+duration(s.sea.stableTime):'Stable II':'Stable I'):'')+
    (s.failure?'':'<p>Apollo 11 returned '+recordSampleMass+' kg of lunar samples. The route leaves out some documented samples, so the total stowed here is lower.</p>')+
    '<div class="dialog-actions">'+backTo(origin)+more(count)+button('quit','Main menu')+(s.failure?button('retry','Retry checkpoint','primary'):button('restart','Fly again','primary'))+'</div>','plain',false)
  if(playingMusic)overlay.querySelector('header')?.insertAdjacentHTML('beforeend',tool('stop-score','Fade out music','VolumeX'))
}
function surfaceSystems(s:State){
  const crew=s.astronaut.support?.crew
  if(s.phase!=='eva'||!crew)return ''
  const row=(name:string,value:(pack:Pack,id:number)=>string)=>
    '<tr><th scope="row">'+name+'</th>'+crew.map((p,i)=>'<td>'+value(p,i)+'</td>').join('')+'</tr>'
  return '<h3>Surface life support</h3><table class="suit-loads" aria-label="Portable systems remaining on the lunar surface">'+
    '<thead><tr><th scope="col">Pack</th><th scope="col">Commander</th><th scope="col">LM pilot</th></tr></thead><tbody>'+
    row('Usable O₂',p=>Math.round(availableOxygen(p)*1000)+' g')+
    row('Feedwater',p=>p.water.toFixed(2)+' kg')+
    row('Battery',p=>p.battery.toFixed(1)+' Wh')+
    row('Metabolic rate',p=>Math.round(p.watts)+' W')+
    row('Heat rejected',p=>Math.round(p.heat)+' W')+
    row('CO₂ removed',p=>Math.round(p.co2*1000)+' g')+
    row('First limit',(p,i)=>{
      const {time,resource}=reserve(p,i)
      return '<small>'+resource+'</small>'+Math.floor(time/60)+' min'
    })+
    '</tbody></table><p class="suit-note">Estimates at the current workload. The packs have separate oxygen, cooling water and electrical supplies.</p>'
}
export function systems(s:State){
  const w=s.power,e=s.telemetry
  dialog('Spacecraft systems',surfaceSystems(s)+'<h3>Propulsion</h3>'+data('Mass',e.mass.toFixed(1)+' kg')+data('Flow',e.flow.toFixed(2)+' kg/s')+data('Thrust',(e.thrust/1000).toFixed(1)+' kN')+(s.time<GET.sm?data('SM thrusters',s.smRcs.toFixed(1)+' kg'):'')+
    (s.time<GET.discard?data('LM thrusters',s.rcs.toFixed(1)+' kg'):'')+
    '<h3>Electrical power</h3>'+data('Main bus',w.main.toFixed(2)+' V · '+w.amps.toFixed(1)+' A')+
    data('Fuel cell output',w.energy.toFixed(2)+' kWh')+data('Hydrogen',w.hydrogen.toFixed(2)+' kg')+data('Oxygen',w.oxygen.toFixed(2)+' kg')+data('Product water',w.water.toFixed(2)+' kg')+data('LM batteries',w.descent.toFixed(0)+' / '+w.ascent.toFixed(0)+' Ah')+
    (s.time>=GET.sm?data('Entry batteries',w.entry.toFixed(1)+' Ah'):'<div class="dialog-actions">'+w.stacks.map((on,i)=>button('stack:'+i,'FC '+(i+1)+' · '+(on?'On':'Off'),'btn '+(on?'enabled':''))).join('')+'</div>')+
    '<div class="dialog-actions">'+button('lighting','Cabin lights · '+(w.cabinLight?'On':'Off'),'btn '+(w.cabinLight?'enabled':''))+'</div>'+
    '<h3>Radio log</h3>'+s.log.slice(-14).reverse().map(x=>logMessages(x).map(call=>{
      const tape=call.tape&&source(call.tape)
      const link=tape?' <a class="tape-source" target="_blank" rel="noopener" href="'+esc(tape.url)+'">GET '+esc(tape.met)+' ↗</a>':''
      const label=x.delivered?.length?originLabel(call):'Flight cue'
      return '<p class="logged-call"><time>'+esc(met(x.time))+'</time><b>'+esc(label)+'</b> · '+esc(call.words)+link+'</p>'
    }).join('')).join(''),'wide')
}
/** Credits from src/data/credits.json. Learn's references follow once its library has loaded. */
export function credits(){
  dialog('Credits',creditsBody(creditRows,baseUrl),'wide credits')
}
export function creditsLearn(lib:Library|null){
  const list=$('#learn-sources')
  if(list)list.innerHTML=lib?learnList(lib):'<p>Learn’s list could not be loaded. Each source is also shown where Learn cites it.</p>'
}
export function manual(){
  dialog('Flight manual',`
  <p>You fly as an original commander, not Neil Armstrong. The lunar module pilot assists with Eagle. For both dockings you take the command module pilot’s place, because he flew them on Apollo 11. You are asked only when there is something to steer, time or choose. The crew does the rest.</p>
  <h3>Controls</h3>
  ${data('Confirm action','Enter')}${data('Jump on the Moon','Space')}${data('Next event','N')}${data('Camera','C · drag · scroll')}${data('Cockpit or exterior','V')}${data('Pause or resume','Space · P')}${data('Give control to the crew, or menu','Esc')}${data('Hide or show the controls','Tab')}${data('Photo mode','H')}${data('Systems','I')}${data('Settings','Comma')}${data('Toggle sound','M')}
  <h3>Who has control</h3><p>The label at the bottom says who is flying. Grey “Crew flying” means the crew has the controls. Before your turn it names the next task. When “You have control” appears, the label and the corners turn orange and the keys appear. Docking and the heat shield turn wait for your first input. The ignition countdown keeps running. Press P to pause if you need time to read. After the result, the label turns grey and reads “Computer has control”.</p>
  <p>In a task, press Esc or select Give control to the crew to hand the job over. They finish it, and the next one is yours again. While you walk, Esc opens the menu. An orange outline on Take control means you can leave the job to the crew. If you take responsibility for ignition, meet the countdown. Missing it ends that attempt. Retry brings you back to the action with your earlier work intact. At key moments such as staging and touchdown the gauges and buttons step back and the pointer hides. Move the pointer, touch the screen or press a key to bring them back. The keys shrink to a small ? once you have used them. Select it to see them again. They also come back if you stop for a while. Select the goal or press ? for instructions. The top bar lets you pause and move through the mission. Select the time to enter an exact value or return to the saved flight. Choose Watch on the title screen, or Auto play in Settings, and the crew flies the whole mission while you look around. Select Take control to fly again.</p>
  <p>Press Tab to hide every control and reading. The flight carries on and every key, drag and button still works. Press Tab or Esc to bring them back, or on a touchscreen tap the small eye in the corner. Choose Present on the title screen to watch or record the mission. The crew flies from the chosen chapter and the director picks the views. On the map, the orange line shows the route flown and the dashed line shows the planned path. Controls and readings stay hidden. Radio subtitles appear only if Settings asks for them. Press Esc or touch and hold to pause, then choose Resume or Return to main menu. Your saved flight stays intact. Add ?present to the address to start one directly, with &chapter= for a chapter.</p>
  <h3>Camera</h3><p>Drag to look around. Hold Shift and drag to slide the camera sideways or up and down. On touchscreens, slide two fingers together to pan. Pinch or scroll to zoom. Double-click to recenter. C cycles the views. Select Cockpit or press V to look through a spacecraft window. Drag to turn your head. Select Exterior or press V again to go back.</p>
  <p>When both astronauts are outside, press C to cycle views. Open Views or press Shift+C to pick one. Look through either helmet, follow the pair from above when they’re close, or follow one astronaut when they separate. Changing the view leaves the walking controls alone.</p>
  <p>By default you choose when to switch astronauts. Select 20 seconds in Views and the Director can switch to the other astronaut once a task ends and at least 20 seconds have passed on the mission clock. Choose 30 seconds for longer views.</p>
  <h3>Field guide</h3><p>Press K or choose the graduation cap to pause and explore. Tap a part of the spacecraft, a cloud, a footprint or a flight reading. Switch between Plain English and Technical for the calculations. Use Library to find a topic or photograph. Press K again to return to your original view.</p>
  <h3>Photo mode</h3><p>Press H during flight or choose Photo mode from either pause menu. The flight and sound stop. Drag or use the arrows to pan. Scroll, pinch or use + and − to zoom. Q and E roll the camera. G toggles a grid and 0 resets the view. Save PNG downloads the scene without controls or grid lines. Press H or Esc to go back.</p>
  <h3>Earth photographs</h3><p>As Columbia flies away, Earth gets smaller. Press B for a close-up of Africa from Apollo 11. Choose Apollo 17 to compare it with the Blue Marble. Drag the globe to rotate it. Shift-drag moves the frame. Use the wheel or pinch to zoom. NASA scan shows the whole original photograph. Tap the background to hide the controls. Press B or Escape to return to your flight.</p>
  <h3>Mission clock</h3><p>Select the clock to scrub the flight, choose an event or type a signed time such as T−000:00:06.25 or 109:24:15. The preview follows a guided reconstruction. Flight record times mark events as reported, so the simulation may reach them a little earlier or later. Jump pauses at your chosen instant. Open the clock again to return to your original flight. Press R to set playback speed.</p>
  <h3>Launch</h3><p>Cross the arm with W or the walking command. Check the intercom. Use Systems for the lights and fuel cells. Start the count. Arm each cutoff and separation. On Apollo 11 the Saturn’s own computer sequenced these events, so arming is a game simplification. In Medium and Hard, wait until the final 15 seconds of each window. Arm tower jettison before second-stage separation.</p>
  <h3>Orbit and docking</h3><p>Restart the third stage, separate and wait while Columbia turns around. Then fly the approach from the left seat. Translate with A/D and W/S. Move forward with E and back with Q. Null your rates before contact. Keep the offset under 0.18 m and closing speed below 0.25 m/s.</p>
  <h3>Practise a task</h3><p>Pause and choose Practise a task to try a step from this flight again. The newest steps appear first. Pause again and choose Return to resume at the point you left. Retry checkpoint repeats the current step in place.</p>
  <h3>Entering lunar orbit</h3><p>In Medium you test the steering and decide when to authorise ignition. Press PRO on the computer for flashing 50 25 with 00204. Watch pitch and yaw swing by about two degrees. The countdown goes blank briefly at 35 seconds. Wait for flashing 99 40, then press PRO before zero. Enter operates the highlighted key. Miss ignition and you can try again from twelve seconds out. The computer times cutoff. Watch the far end of the orbit come down.</p>
  <p>For the full panel procedure select Hard and turn on Cabin controls before starting. Tap the switches or use arrows to move between them. Shift and an arrow choose a position. Enter sets it. Tap each computer key or select it and press Enter. Use ? to see the checklist and change guidance. L finds a control. D asks the crew to perform one line. The switches for the main bus tie and servo power are off the main panel. The crew handles them.</p>
  <h3>Computer training</h3><p>Choose Hard on the title screen or pause a Hard flight and open Computer training. Choose Columbia or Eagle. The exercise runs its own copy of that spacecraft’s computer. Use the key hints, ask for a demonstration or try Free keypad. Retry step restores the starting display and the computer’s memory. Your flight stays paused.</p>
  <h3>Stopping the engine by hand</h3><p>Manual cutoff is available on the way home, and on the way into lunar orbit in Easy or in Hard with Cabin controls off. The clock runs at 1× for the last 20 seconds. Press Enter when Speed meets Target speed. In Easy the task is offered: select Take control or press Enter to take it, then press Enter again to stop the engine. Leave the offer alone and the computer stops the engine on time. If you take it and are late, the crew stops it. In Medium the crew also steps in, but later. In Hard nobody does. Too early or too late into lunar orbit changes the far end of the orbit, and the second burn uses more or less fuel to put it right. On the way home it needs a bigger course correction. On Apollo 11 the computer was in charge of both burns and the crew stood by.</p>
  <h3>Lunar descent</h3><p>Approve the midcourse correction, enter lunar orbit and undock. Then ignite the descent engine. At final approach W/S adjust descent rate in P66 or throttle in direct mode. A/D and Q/E control tilt and drift. Aim below 2 m/s down, 1 m/s sideways and 9° tilt. The gear tolerates up to 1.22 m/s sideways at gentle sink rates. Above 2.13 m/s down, the drift limit drops to zero at 3.05 m/s.</p>
  <h3>Moonwalk</h3><p>The speed control sets crew movement. During a shortened task, the Clock readout shows how fast mission time passes. The suits still move under lunar gravity. The moonwalk is handed to you once. While the crew does a step you cannot steer, such as taking a sample, the label turns grey and reads You can look around: only the camera is yours until the step ends. It turns orange again when you can walk or act.</p>
  <p>You are first out. Test the climb back from the footpad and step onto the surface with your left boot. W walks forward and S backs up. Hold Shift+W to lope. The controls follow what you use. With a mouse, drag the picture while you walk to steer, and A and D step sideways. Standing still, a drag looks around without turning you, and once you walk the camera swings in behind you. With the keyboard alone, A and D turn the suit, and Q and E or Shift+A and Shift+D step sideways. A drag switches to the mouse, and Q or E back to the keyboard. The keys on screen show the set in use. On touchscreens, push the stick forward to walk, pull back to reverse, and lean it sideways to turn. Push fully forward to lope. Space or J makes a short hop. Press Enter for equipment and other actions. Build momentum before liftoff. You can’t steer in flight.</p>
  <p>Open Tasks or press Shift+T to see the two checklists. With both astronauts on the ground within 6 m, choose Walk as pilot or Walk as commander. The crew finish any work in hand. When you walk the pilot, the commander keeps to his route. Rejoin the crew sends the pilot to his next job. He stays selected until you change back or the crew start closing the sample box.</p>
  <p>The oxygen readings show the commander (CDR) on the left and the lunar module pilot (LMP) on the right. Open Systems to check both backpacks and see which supply will run out first.</p>
  <p>Press Enter to work. Secure the contingency sample, prepare the equipment bay and plant the flag at least 6.4 m from Eagle. Set up the reflector with the pilot’s help.</p>
  <h3>Sampling</h3><p>Open the first sample case and unfold the scoop. Follow the prompts to cut and pour 22 loads of soil and rock. Seal the case. Unload the instruments and deploy the science package.</p>
  <p>Steady the first drive tube, then guide the pilot’s hammer blows. Invert the tube and cap it at the table. Repeat at the second site. Take the tongs and the bag to the dark basalt. Close the wire jaws around it.</p>
  <p>During inspection, drag or use the arrow keys to turn the view. Pinch, scroll or use + and − to zoom. L switches the inspection light. Press 0 to reset the view. Press Enter to put the rock in the bag. Seal the second box and use the transfer line to hoist both boxes and the film to the cabin.</p>
  <h3>Lunar liftoff</h3><p>In the last five seconds of the count, press A for Abort Stage, S for Engine Arm and Enter for Proceed, in that order. On touchscreens use the buttons. The engine fires at zero. Once you take the count, all three controls must be ready by zero. If you miss it, retry from twelve seconds before liftoff. In Easy, the crew launches on time if you leave the offer alone.</p>
  <h3>Rendezvous</h3><p>After ascent, watch Columbia’s range and closing speed. The crew flies the thruster burns. Use the clock menu to see either course correction or the final braking maneuver. Eagle turns its docking port to face Columbia and then holds still. From 18 metres you change ships and fly Columbia in, using Columbia’s jets and propellant. Press V for the window and its sight. After capture both ships stay still for about three seconds, then Eagle swings about 15° out of line and the crews bring it back. Wait for all twelve latches, transfer the crew, then jettison Eagle.</p>
  <h3>Return</h3><p>Release Eagle, leave lunar orbit, correct course and separate the service module. Columbia is then turned 45° to the left. Turn right with D, and left with A, until the heat shield is within 5° of forward. Stop the turn and press Enter to give the computer control. The flight waits for your first input. In Easy, if the turn is not finished when the air arrives, the crew finishes it. In Medium and Hard she keeps turning when you let go, and her steam vent slowly pushes the nose to the left. Arm drogues below 10 km, then mains below 4.45 km. Easy deploys automatically. On water contact, release the mains. If wind tips Columbia over, start the air compressors to inflate three bags. Choose 1× for real-time inflation. Easy handles recovery unless you intervene. Open the flight report when you are ready.</p>
  `,'wide')
}
