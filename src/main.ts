import {canChangeWalker,chooseWalker} from './flight/crewWalk.ts'
import {AdaptiveScale,panelScale} from './gpu/adaptive.ts'
import {upgradeFlag} from './flight/flagProgram.ts'
import {contact,recoveryState} from './flight/flotation.ts'
import {migrateLaunch} from './flight/launchSave.ts'
import {migrateEntry} from './flight/entry.ts'
import {migrateLunar} from './flight/lunarSave.ts'
import {migrateTransfer} from './flight/transferSave.ts'
import {transferOrbit} from './flight/transferFrame.ts'
import {firstView,offAt} from './flight/firstStep.ts'
import {restoreSuits} from './flight/lifeSupport.ts'
import {migrateInspection,migrateBulk,migrateScience,migratePocket,migrateStation,migrateUnload,migrateLadder} from './flight/eva.ts'
import {canWalk,isBriefing,showBriefing,rememberBriefing} from './ui/briefings.ts'
import {PhotoMode} from './ui/photo.ts'
import {EarthGallery} from './ui/marble.ts'
import {FlightChart} from './ui/chart.ts'
import {insertionBrief} from './ui/insertion.ts'
import {PracticeStore} from './ui/practiceStore.ts'
import {PracticeLog,perspective,type Perspective} from './flight/practice.ts'
import {FlightRecording} from './flight/recording.ts'
import {Playback} from './ui/playback.ts'
import {Timeline,pausedAt} from './ui/timeline.ts'
import {port,smRcs,migrateDocking} from './flight/docking.ts'
import {loadPower} from './flight/power.ts'
import './ui/style.css'
import './ui/hud.css'
import './ui/playback.css'
import './ui/dialogs.css'
import {assetResponse,offline,offlineOn,setOffline} from './offline.ts'
import {Renderer} from './gpu/renderer.ts'
import {DeviceTooSmall,counted,isPhone,loading,plainFailure} from './gpu/loading.ts'
import {World} from './world/world.ts'
import {CockpitDirector} from './world/cockpit.ts'
import {inCabin} from './world/cabin.ts'
import {ExteriorMove} from './world/cameraPath.ts'
import {inEagle} from './world/lmCabin.ts'
import {Mission} from './flight/mission.ts'
import {readRehearsal,installRehearsal} from './flight/rehearsal.ts'
import {audible,noteDelivery} from './sound/missionVoices.ts'
import {surfaceCrew,sequence,type Difficulty,type Phase,type Line,type State,type RadioEntry} from './flight/state.ts'
import {GET} from './flight/transfer.ts'
import {AudioSystem} from './audio.ts'
import {ambienceControls} from './ui/ambienceSettings.ts'
import {Controls} from './controls.ts'
import {Leash} from './world/leash.ts'
import {SubjectArrow} from './ui/subjectArrow.ts'
import {trainingPoint} from './flight/mission.ts'
import {longPress,pictureKey,presentOnLoad,presentationStart} from './ui/present.ts'
import {SoundPrompt} from './ui/soundPrompt.ts'
import {app,overlay,canvas,prefs,percent,settingsChanged,selected,fieldStart,selectChapter,saveFlight,resumeFlight,type FlightPoint,$,icon,tool,put,esc} from './ui/kit.ts'
import {home} from './ui/home.ts'
import {brief} from './ui/task.ts'
import {Control} from './ui/control.ts'
import {controlById} from './flight/cabinControls.ts'
import {targetControl} from './flight/cabinJob.ts'
import {helpOptions} from './ui/cabinGuide.ts'
import {cabinPanel} from './ui/cabinPanel.ts'
import {activeCabin} from './flight/cabinFlight.ts'
import type {Stage} from './flight/cabinJob.ts'
import {LearnHint} from './ui/learnHint.ts'
import {routine} from './flight/checklist.ts'
import {nearest,farthest} from './world/lensLimits.ts'
import {Hud,allowSkip,coastJump,stepAction} from './ui/hud.ts'
import * as panel from './ui/dialogs.ts'
import {clamp} from './flight/math.ts'
import {tvAvailable} from './flight/television.ts'
import {helmetView,pilotView,viewChoices} from './flight/crewViews.ts'

const localReady=offline()
const cockpitDirector=new CockpitDirector()
const journal=new PracticeStore()
const practice=new PracticeLog(row=>{void journal.append(row)})
let returnView:Perspective|undefined
const leash=new Leash(),arrow=new SubjectArrow()
const exteriorMove=new ExteriorMove()
const initialView=new URLSearchParams(location.search).get('view')
const startInside=initialView==='cockpit'
let gallery:EarthGallery|undefined
let photo:PhotoMode|undefined,cameraPause=0
const chart=new FlightChart(),timeline=new Timeline(),playback=new Playback()
let frozen=false,fromPause=false,offerWalk=false
let origin:FlightPoint|undefined
const hud=new Hud(),audio=new AudioSystem(),recording=new FlightRecording()
const learnHint=new LearnHint(prefs.learnHint,()=>{prefs.learnHint=true;settingsChanged()})
ambienceControls(audio)
audio.onRadioCleared=()=>hud.dismissRadio()
let renderer:Renderer|undefined,world:World|undefined,flight:Mission|undefined
let showcase=0,modal='',parent='',fatal='',starting=false
let initialSubject=''
let trainer:import('./ui/computer.ts').ComputerTraining|undefined
let practiceCraft:'cm'|'lm'='cm'
let guide:import('./learn/guide.ts').Guide|undefined
let prior=''
let clock=0,visual=0,saved=0,lastTick=0,lastHud=0
let lastStat=0,frames=0
const sharpness=new AdaptiveScale()
const fps=document.createElement('div')
fps.id='fps';fps.hidden=true;document.body.append(fps)
const playing=()=>!!flight&&!modal&&!starting&&!frozen&&!playback.seeking
const controls=new Controls(()=>world,playing,id=>void action(id),()=>flight?.s.phase==='eva',()=>(!modal||modal==='learn')&&!starting,()=>frozen&&!modal&&!playback.seeking)
controls.cabinKey=e=>{
  if(!flight||flight.autoPlay||!playing())return false
  const job=activeCabin(flight.s)
  const key=job&&cabinPanel.keyboard(e,job)
  if(!key)return false
  if(!e.repeat||key==='up'||key==='down')void action('panel:'+key)
  return true
}
// A tap can select a physical switch. Dragging and pinching keep their
// usual camera behaviour, including a drag that starts on a key cap.
let panelTap:{x:number,y:number,id:number}|undefined
canvas.addEventListener('pointerleave',()=>cabinPanel.hover())
canvas.addEventListener('pointerdown',e=>{
  cabinPanel.hover()
  panelTap=e.isPrimary&&e.button===0&&flight&&activeCabin(flight.s)&&playing()&&world?.mode===2?
    {x:e.clientX,y:e.clientY,id:e.pointerId}:undefined
})
canvas.addEventListener('pointermove',e=>{
  if(playing()&&flight&&world?.mode===2&&activeCabin(flight.s))cabinPanel.hover(e)
  if(panelTap&&Math.hypot(panelTap.x-e.clientX,panelTap.y-e.clientY)>7)panelTap=undefined
})
canvas.addEventListener('pointercancel',()=>{panelTap=undefined})
canvas.addEventListener('pointerup',e=>{
  const tap=panelTap
  panelTap=undefined
  if(!tap||tap.id!==e.pointerId||!flight||flight.autoPlay||!playing()||!renderer||world?.mode!==2)return
  const j=activeCabin(flight.s)
  if(!j)return
  const id=cabinPanel.pick(renderer.frame.cam,j,e.clientX,e.clientY)
  if(id)void action('panel:pick.'+id)
})
function save(){
  const m=flight
  // A presentation is not the player's flight.
  if(!m||presenting||m.s.phase==='complete')return
  const active=modal==='timeline'?parent:modal
  const paused=active==='jump'||active==='restored'?active:undefined
  saveFlight({session:journal.id,returnView,s:m.s.failure?m.checkpoint:m.s,checkpoint:m.checkpoint,practice:m.practicePoints,origin,paused,...(frozen?{frozen}:{}),
    ...(paused||frozen?{rate:m.rate,fast:m.fast,accum:m.accum}:{})})
}
function message(s:string){
  const el=$('#status')
  if(!el)return
  put(el,s)
  el.classList.toggle('broken',!!fatal&&s===fatal)
  el.classList.remove('unseen')
}
// The button that starts the flight shows how much has arrived, for as long
// as the player waits. A screen reader hears once that loading has begun.
function showLoading(){
  const button=$<HTMLButtonElement>('.home .launch'),label=button?.querySelector('span')
  if(!starting||renderer?.ready||fatal||!button||!label)return
  if(!button.classList.contains('loading')){
    message('Loading the spacecraft…')
    $('#status')?.classList.add('unseen')
    for(const b of app.querySelectorAll<HTMLButtonElement>('.start-row button,.resume'))b.disabled=true
    button.classList.add('loading')
  }
  put(label,'Loading… '+loading.percent+'%')
  button.style.setProperty('--loaded',loading.percent+'%')
}
loading.changed=showLoading
function radio(line:Line,entry:RadioEntry){
  if(!audible(entry,prefs.authentic))return
  audio.say(line,flight?.s.flag??prefs.flag,flight?.s.signal!==false,(call,seconds,taken)=>{
    noteDelivery(entry,call,seconds)
    hud.say(call,seconds,taken)
  })
}
function latestRadio(m:Mission){
  const last=m.s.log.findLast(entry=>audible(entry,prefs.authentic))
  // The pilot's quip and the short reactions belong to takeoff only.
  if(last&&last.line!=='jump'&&Math.abs(m.s.time-last.time)<6)radio(last.line,last)
}
// A single command can fly through hours of intermediate radio traffic.
// Keep the complete flight log, but transmit only calls at our destination.
function command(m:Mission,run:()=>void){
  recording.boundary()
  const t=m.s.time,prior=m.s.log.at(-1)
  const emit=m.onRadio,lines:RadioEntry[]=[]
  m.onRadio=(_,entry)=>lines.push(entry)
  try{run()}finally{m.onRadio=emit}
  if(Math.abs(m.s.time-t)>6){
    exteriorMove.reset()
    world?.operator.reset()
    if(world)world.riseView=false
    audio.clearRadio()
    hud.dismissRadio()
    hud.timeJump(m.s.time-t)
    if(m.s.log.at(-1)!==prior)latestRadio(m)
  }else for(const entry of lines)emit?.(entry.line,entry)
}
function syncHud(dt:number,force=false){
  if(!flight||!world)return
  hud.visit=world.windows.resting(flight.s)!=null
  hud.refresh(flight,world.mode,dt,force,frozen,world.views.group,world.crewDirector.delay,world.fieldView)
  playback.update(flight.s,frozen,!flight.autoPlay&&(!flight.s.running||flight.s.hold)&&!flight.boarding&&!routine(flight))
}
function refresh(){syncHud(0,true)}
function pausePlayback(value:boolean){
  frozen=value
  controls.clear()
  if(audio.ctx&&!modal){
    if(value)void audio.ctx.suspend()
    else void audio.ctx.resume()
  }
  lastTick=performance.now()
  refresh()
}
function createHud(){
  hud.create(presenting)
  // A new heads-up display keeps the picture as it was.
  if(presenting)app.classList.add('presentation')
  if(presenting&&prefs.presentCaptions)app.classList.add('subtitles')
  if(bare)hideControls(true)
  playback.connect({
    begin(){
      fromPause=frozen
      pausePlayback(true)
    },
    preview(time,done){
      if(flight)timeline.peek(flight.s,time,s=>{
        if(s?.phase==='eva'&&world)void world.loose.prepare().then(()=>done(s))
        else done(s)
      })
    },
    commit(s){
      timeline.close()
      jumpTo(s,true)
    },
    cancel(){
      timeline.close()
      pausePlayback(fromPause)
    }
  })
}
function changed(){
  controls.clear(false)
  if(world)cockpitDirector.changePhase(world)
  exteriorMove.reset()
  const phase=flight?.s.phase??''
  const adjacent=!!phase&&sequence.indexOf(phase)===sequence.indexOf(prior as Phase)+1
  const continuous=adjacent&&['ready','count','sic','sii','sivb','park','tli','separate','transpose','extract','outward','loi','capture','orbit','undock','doi','low','pdi','brake','approach','final','landed','eva','return','rise','rendezvous','dock','link','tei','depart','inward','service','orient','entry','drogue','mains','splash','complete'].includes(phase)
  const joined=prior==='link'&&phase==='tei'||prior==='transpose'&&phase==='extract'||prior==='dock'&&phase==='link'
  const aboard=flight&&world&&inEagle(flight.s,world.mode)&&['doi','low','pdi','brake','approach','final','landed','return','rise'].includes(prior)
  if(playing()&&flight&&(phase==='splash'||phase==='landed'))audio.tick(flight.s)
  prior=phase
  visual=0
  if(!aboard&&!continuous&&(!joined||world?.mode))world?.reset()
  if(world&&phase!=='orbit')world.riseView=false
  if(world&&phase==='eva'&&flight?.s.astronaut.pilotWalk){
    const views=world.views
    views.sync(flight.s,world.mode)
    world.mode=views.transfer(world.mode,true)
  }
  // A paused restore can sit here indefinitely without a simulation tick.
  // Give the control cue and the cuff headings the restored owner now.
  if(frozen&&phase==='eva'&&flight)handover(flight,0)
  save()
  refresh()
}
function viewHome(){
  endPhoto();endPresentation();bare=false
  if(gallery)endGallery()
  trainer?.dispose();trainer=undefined
  guide?.dispose();guide=undefined
  playback.cancel()
  frozen=false
  timeline.destroy()
  recording.reset()
  origin=undefined
  practice.reset();returnView=undefined
  chart.reset()
  world?.windows.reset()
  exteriorMove.reset()
  prior='home'
  flight=undefined;modal='';parent='';starting=false
  overlay.innerHTML='';app.inert=false
  audio.stop();world?.reset()
  home(showcase)
  if(renderer&&renderer.requested!==prefs.flag)void renderer.country(prefs.flag).catch(error)
  if(fatal)message(fatal)
}
let tooSmall=false
function error(e:unknown){
  console.error(e)
  // Whatever else fails after the device has given up is a consequence.
  if(!tooSmall)fatal=plainFailure(e,isPhone())
  tooSmall||=e instanceof DeviceTooSmall
  save()
  if(modal==='learn'&&!flight){guide?.unavailable();return}
  viewHome()
}
// This small, versioned asset is optional. Development builds and a
// damaged/missing cache can always integrate from the access arm.
const seedPath=document.querySelector<HTMLMetaElement>('meta[name=rehearsal]')?.content
const starts=localReady.then(()=>seedPath?assetResponse(seedPath).then(r=>readRehearsal(counted(r,n=>loading.add(n)))):undefined).catch(()=>undefined)
const load=localReady.then(()=>Renderer.open(canvas,prefs.flag)).then(r=>{
  renderer=r
  world=new World(r.device)
  r.fault=error
  requestAnimationFrame(draw)
  return Promise.all([r.pending,starts]).then(([,data])=>{
    if(data)installRehearsal(data)
    document.documentElement.dataset.rehearsal=data?'loaded':'live'
    document.documentElement.dataset.flight='loaded'
    const page=new URLSearchParams(location.search).get('learn')
    const training=new URLSearchParams(location.search).get('computer')
    if((training==='cm'||training==='lm')&&!flight&&!modal&&!starting){practiceCraft=training;show('computer')}
    else if(page&&!flight&&!modal&&!starting){initialSubject=page;show('learn')}
    else if((initialView==='marble'||initialView==='marble11')&&!flight&&!modal&&!starting)show(initialView)
    else if(presentOnLoad(location.search)&&!flight&&!modal&&!starting){
      const time=presentationStart(location.search)
      if(time===null)message('Enter a mission time between T−002:35:00 and T+195:26:15. Try ?present&t=102:43:22')
      else void present(time)
    }
  })
}).catch(error)
async function start(resume=false,from?:number){
  if(starting)return
  starting=true
  learnHint.restart()
  showLoading()
  try{
    await load
    if(!renderer||fatal||!renderer.ready){message(fatal||'WebGPU is unavailable.');return}
    const snapshot=resume?resumeFlight():null
    if(from!==undefined)message('Finding the mission time…')
    const arrival=from===undefined?undefined:await timeline.at(from,prefs.level,prefs.flag)
    const initial=snapshot?.s??arrival
    const m=initial?new Mission(initial.level,initial.flag):
      fieldStart?Mission.field(fieldStart,prefs.level,prefs.flag):
      selected==='splash'?Mission.recovery(prefs.level,prefs.flag):Mission.start(selected,prefs.level,prefs.flag)
    if(arrival){
      m.s=arrival
      m.checkpoint=structuredClone(arrival)
    }
    if(!snapshot&&(m.medium||m.hard&&prefs.cabinControls))m.configureCabin()
    if(snapshot){
      for(const state of [snapshot.s,snapshot.checkpoint,...(snapshot.origin?[snapshot.origin.s,snapshot.origin.checkpoint]:[])]){
        if(state.phase==='rendezvous'&&!state.encounter){
          // Builds before the dual-orbit solver saved just one state
          // vector. Restore both from insertion and keep the crew's EVA.
          const start=Mission.start('rendezvous',state.level,state.flag).s
          for(const key of ['encounter','orbit','age','time','leg','target','telemetry','rcs','burn','signal'] as const){
            Object.assign(state,{[key]:start[key]})
          }
          state.notice='Rendezvous updated. Continue from orbital insertion.'
        }
        if(!state.sea){
          state.power.afloat=state.phase==='splash'
          state.power.pumps=0
          state.stats.waterAt=state.power.afloat?state.time:0
          state.sea=state.power.afloat?contact(state.stats.splash,state.time-GET.splash):recoveryState()
          if(state.power.afloat)state.age=0
        }
        if(!state.sea.mains){
          const b=state.sea
          if(state.phase==='splash'&&b.released<0)state.sea=contact(state.stats.splash,state.stats.waterAt-GET.splash)
          else state.sea=Object.assign(recoveryState(),b)
        }
        state.sea.cuts??=[]
        state.approvedAt??=0
        state.smRcs??=smRcs
        migrateLaunch(state)
        migrateEntry(state,Mission.start)
        migrateLunar(state,Mission.start)
        migrateTransfer(state,Mission.start)
        state.manualInjection??=false
        if(state.phase==='separate'&&!state.target&&state.path){
          state.orbit=transferOrbit(state.path,state.time);state.target=GET.csm;state.running=true
        }
        if(state.phase==='extract'&&!state.target&&state.time<GET.extract){
          state.target=GET.extract;state.running=true
        }
        if(state.docking.contactAge==null&&state.phase==='transpose'&&state.docking.roll>0){
          state.time-=state.age;state.age=0;state.docking=port(true)
        }
        migrateDocking(state)
        state.docking={...port(state.phase==='transpose'),...state.docking}
        const legacy=state.astronaut.exitTime==null
        const oldBulk=state.astronaut.bulkMass==null
        const oldScience=state.astronaut.carryTime==null
        const oldRoute=state.astronaut.done==null
        // Missing version fields identify earlier save formats.
        const defaults={...surfaceCrew(),inspectionVersion:0,ladderVersion:0,stationVersion:0,unloadVersion:0,pocketVersion:0,flagVersion:0}
        state.astronaut={...defaults,...state.astronaut}
        if(legacy){
          const a=state.astronaut
          a.exitTime=a.ladder>=1?offAt:Math.min(7,a.ladder*8.53)
          if(a.ladder>=1){a.pilotAt=9.16;a.printAt=-10}
        }
        if(oldRoute){
          const a=state.astronaut
          // Map earlier five-stop excursions onto the expanded checklist.
          // Keep surface position, prints and all completed sampling.
          a.done=a.laser&&a.core&&a.sample?10:a.sample&&a.core?7:a.flag?3:a.pilotAt>=0?1:0
          if(a.work){a.work=a.workAt=0;a.staging=false;if(a.ladder===1)state.hold=false}
          a.move=false
        }
        if(!oldBulk)migrateInspection(state.astronaut)
        migrateLadder(state,oldBulk)
        if(oldBulk)migrateBulk(state)
        if(oldScience)migrateScience(state)
        migratePocket(state)
        migrateStation(state)
        upgradeFlag(state)
        migrateUnload(state)
        restoreSuits(state)
        if(state.phase==='orbit'&&state.leg===1&&state.target>289000)state.leg=2
      }
      restorePoint(m,snapshot)
    }
    await Promise.all([renderer.country(m.s.flag),m.s.phase==='eva'||m.s.phase==='arm'?world?.loose.prepare():undefined])
    audio.stop()
    origin=snapshot?.origin
    practice.reset(await journal.open(snapshot?.session))
    if(snapshot)practice.recover(snapshot.origin?.practice??snapshot.practice,s=>insertionBrief(s,s.cabin!).title)
    returnView=snapshot?.returnView
    flight=m
    control.reset();ceded=''
    world?.windows.reset()
    offerWalk=!snapshot||m.s.phase!=='eva'||m.s.astronaut.ladder<1||firstView(m.s)
    m.setAutoPlay(prefs.autoPlay||presenting)
    m.onPhase=changed
    m.onSurfaceStep=s=>{if(renderer)world?.advanceSurface(s,renderer.frame)}
    m.onRadio=radio
    modal=parent=''
    overlay.innerHTML=''
    app.inert=false
    frozen=!!snapshot?.frozen
    createHud()
    saved=clock
    if(!snapshot?.paused&&!frozen)latestRadio(m)
    if(frozen)pausePlayback(true)
    changed()
    if(!snapshot&&startInside&&world&&cockpitDirector.toggle(world,m.s))refresh()
    if(snapshot?.paused)show(snapshot.paused)
    lastTick=performance.now()
  }catch(e){error(e)}
  finally{starting=false}
}
function restorePoint(m:Mission,point:FlightPoint){
  m.s=point.s;m.checkpoint=point.checkpoint
  m.restorePractice(point.practice)
  m.accum=point.accum??0;m.rate=point.rate??0;m.fast=point.fast??false
}
// The first confirmed jump detaches the old flight. Further jumps replace
// only the replay. The return point and active checkpoint share one atomic
// localStorage record, even after the browser has been closed.
function jumpTo(target?:State|FlightPoint,inline=false,replay?:Perspective){
  if(!target||!('s' in target))recording.reset()
  const m=flight
  if(!m)return
  if(target){
    if(!origin&&world)returnView=perspective(world)
    origin??={s:m.s,checkpoint:m.checkpoint,practice:m.practicePoints,rate:m.rate,fast:m.fast,accum:m.accum}
    restorePoint(m,'s' in target?target:{s:target,checkpoint:structuredClone(target)})
  }else{
    if(!origin)return
    replay=returnView;returnView=undefined
    restorePoint(m,origin)
    origin=undefined
  }
  audio.stop()
  hud.dismissRadio()
  chart.reset()
  world?.windows.reset()
  exteriorMove.reset()
  control.reset();ceded=''
  prior=''
  frozen=inline
  createHud()
  if(inline)pausePlayback(true)
  else show(target?'jump':'restored')
  changed()
  if(world&&replay)Object.assign(world,replay)
  saved=clock
}
const mixing=(panel:string)=>panel==='sound'||panel==='settings'
function show(name:string,back=''){
  // Only an explicit pause can interrupt an unattended presentation.
  if(presenting&&name!=='presentation-pause'&&name!=='photo')return
  const wasBare=bare
  hideControls(false)
  timeline.close()
  controls.clear()
  for(const popup of app.querySelectorAll<HTMLElement>('.flight-switches :popover-open'))popup.hidePopover()
  parent=back;modal=name
  if(name==='learn')learnHint.learnOpened()
  showLearnHint(0)
  if(flight)save()
  app.inert=true
  // Keep the sound mix audible while the mission clock is stopped, including
  // when Settings was opened from the already suspended pause menu.
  if(flight&&audio.ctx){
    if(mixing(name)||name==='report'&&audio.music?.current&&!document.hidden)void audio.ctx.resume()
    else void audio.ctx.suspend()
  }
  if(isBriefing(name))showBriefing(name)
  if(name==='computer'){
    overlay.innerHTML='<button class="btn" data-do="close">Preparing the computer…</button>'
    void Promise.all([load,import('./ui/computer.ts')]).then(([,module])=>{
      if(modal!=='computer'||trainer)return
      const copy=parent==='task'&&flight?module.currentCommand(flight):undefined
      trainer=new module.ComputerTraining(practiceCraft,close,copy)
    }).catch(error)
  }
  if(name==='learn'){
    overlay.innerHTML='<button class="btn" data-do="close">Opening guide…</button>'
    void import('./learn/guide.ts').then(({Guide})=>{
      if(modal==='learn'&&!guide){
        guide=new Guide(()=>renderer,()=>world,flight?.s,showcase,close,!!fatal)
        if(initialSubject)guide.openSubject(initialSubject)
      }
      initialSubject=''
    }).catch(e=>{
      console.error(e)
      if(modal==='learn')overlay.innerHTML='<button class="btn" data-do="close">Unable to load guide · Close</button>'
    })
  }
  if(renderer&&(name==='marble'||name==='marble11')){
    gallery=new EarthGallery(renderer,11) // Apollo 11 is this game's own view. The button switches to Apollo 17.
    document.body.classList.add('marble-open')
  }
  if(name==='sound'){panel.sound();syncIcons()}
  if(name==='photo'&&flight&&renderer){
    clearTimeout(pressing)
    photo=new PhotoMode(renderer,flight.s,wasBare)
  }
  if(name==='presentation-pause'&&flight){
    document.body.classList.remove('presenting')
    panel.presentationPause(flight.s)
  }
  if(name==='pause'&&flight)panel.pause(flight.s,practice.size,origin?.s.time)
  if(name==='practice'&&flight)panel.practice(practice.entries,origin?.s.time)
  if(name==='report'&&flight){
    const finale=audio.music?.current
    panel.report(flight.s,origin?.s.time,!!finale,practice.size)
    finale?.source?.addEventListener('ended',()=>{
      if(modal!=='report'||audio.music?.current)return
      overlay.querySelector('[data-do=stop-score]')?.remove()
      void audio.ctx?.suspend()
    },{once:true})
  }
  if(name==='timeline'&&flight)timeline.open(flight.s,origin?.s.time,jumpTo)
  if((name==='jump'||name==='restored')&&flight)pausedAt(flight.s,name==='restored')
  if(name==='task'&&flight){
    const task=brief(flight,stepAction(flight))
    if(task)panel.task(task,activeCabin(flight.s))
    else close()
  }
  if(name==='systems'&&flight)panel.systems(flight.s)
  if(name==='chapters')panel.chooseChapter()
  if(name==='flags')panel.chooseFlag()
  if(name==='settings')panel.settings(flight?.s.flag,flight?.autoPlay)
  if(name==='manual')panel.manual()
  if(name==='credits'){
    panel.credits()
    void import('./learn/library.ts').then(({library})=>{if(modal==='credits')panel.creditsLearn(library)})
      .catch(e=>{console.error(e);if(modal==='credits')panel.creditsLearn(null)})
  }
  if(name==='rate'&&flight)panel.flightTime(flight.rate,flight.views,flight.s.phase==='eva')
}
function endPhoto(){
  if(!photo)return
  cameraPause+=performance.now()-photo.opened
  photo.dispose()
  photo=undefined
  lastTick=lastStat=performance.now()
  frames=0
}
function endGallery(){
  gallery=undefined
  document.body.classList.remove('marble-open')
}
function close(){
  if(modal==='report')return
  if(isBriefing(modal))rememberBriefing(modal)
  const wasBare=photo?.bare
  endPhoto()
  const fromGallery=!!gallery
  if(gallery)endGallery()
  trainer?.dispose();trainer=undefined
  guide?.dispose();guide=undefined
  controls.clear()
  if(parent){show(parent);return}
  const arrived=modal==='jump',resumed=arrived||modal==='restored'
  timeline.close()
  if(modal==='sound')audio.stopPreview()
  if(presenting)document.body.classList.add('presenting')
  modal=''
  app.inert=false;overlay.innerHTML=''
  if(!flight){if(!fromGallery)viewHome()}
  else {
    if(audio.ctx){
      if(frozen)void audio.ctx.suspend()
      else void audio.ctx.resume()
    }
    if(wasBare)hideControls(true)
    if(arrived)latestRadio(flight)
    if(resumed)save()
    refresh()
    lastTick=performance.now()
  }
}
async function action(id:string){
  if(!id||starting)return
  if(id==='photo'){
    if(flight&&renderer&&!playback.seeking&&(!modal||modal==='pause'||modal==='presentation-pause'))show('photo',modal)
    return
  }
  if(playback.seeking&&!['rewind','forward'].includes(id.split(':')[0])&&playback.cancel())return
  if(!modal&&!frozen)audio.enable()
  const [name,arg]=id.split(':')
  if(!modal&&!frozen&&!mixing(name)&&!['mute','play','rewind','forward'].includes(name))audio.tone()
  const m=flight
  if(name==='walker'&&m&&world&&renderer&&!modal&&!m.autoPlay&&m.s.phase==='eva'){
    if(arg!=='pilot'&&arg!=='commander'||!canChangeWalker(m.s))return
    const pilot=arg==='pilot'
    if(pilot===!!m.s.astronaut.pilotWalk)return
    command(m,()=>chooseWalker(m.s,arg))
    controls.clear()
    document.getElementById('cuff-panel')?.hidePopover()
    cockpitDirector.manual()
    exteriorMove.reset()
    const {views}=world
    views.sync(m.s,world.mode)
    const mode=views.transfer(world.mode,pilot)
    if(world.mode!==mode)world.changeMoonView(mode,renderer.frame)
    views.sync(m.s,mode)
    handover(m,0)
    refresh();save()
    return
  }
  if(m&&world&&renderer&&!modal&&m.s.phase==='eva'&&['crew-view','view','cockpit','director-interval'].includes(name)){
    const list=document.getElementById('crew-views')
    if(list?.matches(':popover-open'))list.hidePopover()
    const {views}=world,tv=tvAvailable(m.s)
    const now=views.sync(m.s,world.mode)
    const frame=renderer.frame,director=world.crewDirector,before=world.fieldView
    const timing=name==='director-interval'
    if(timing){
      const delay=Number(arg)
      if(views.group==='solo'||delay!==0&&delay!==20&&delay!==30)return
      director.delay=delay
    }
    const next=timing?0:name==='view'?views.next(now,tv):name==='cockpit'?views.toggle(now,before):Number(arg)
    if(!viewChoices(views.group,tv).includes(next))return
    cockpitDirector.manual()
    exteriorMove.reset()
    if(next===0){
      if(!director.delay)director.reset()
      else director.update(m.s,views.group,frame.cameraClock??frame.clock)
    }
    if(world.mode!==next||before!==world.fieldView)world.changeMoonView(next,frame)
    views.sync(m.s,next)
    refresh()
    return
  }
  switch(name){
    case 'play':
      if(!m||modal)break
      if(!m.autoPlay&&(!m.s.running||m.s.hold)){
        if(frozen)pausePlayback(false)
        const current=brief(m,stepAction(m))
        if(current&&!current.action)return action('task')
        return action('act')
      }
      pausePlayback(!frozen)
      save()
      return
    case 'rewind':case 'forward':
      if(m&&!modal){
        const delta=(name==='rewind'?-1:1)*(arg==='minute'?60:10)
        const sample=!playback.seeking&&recording.select(m,delta)
        if(sample)jumpTo(sample,true)
        else playback.step(delta)
      }
      return
    case 'marble':
      if(gallery)close()
      else if(!modal||modal==='pause'){
        if(!renderer?.ready&&!fatal){message('Preparing the Earth view…');await load;message('')}
        if(renderer?.ready&&!starting&&(!modal||modal==='pause'))show(arg==='11'?'marble11':'marble',modal)
      }
      break
    case 'computer':
      if(modal==='task'&&m&&activeCabin(m.s)){
        practiceCraft='cm'
        show('computer','task')
      }else if(!modal||modal==='pause'){
        practiceCraft=m&&inEagle(m.s,2)?'lm':'cm'
        show('computer',modal)
      }
      break
    case 'learn':
      if(modal==='learn')close()
      else if(!modal||modal==='pause')show('learn',modal)
      break
    case 'close':close();break
    case 'escape':
      // In a task, where the screen says so, give the job to the crew for
      // the rest of it. Otherwise, walking too, this is the menu key.
      return action(m&&!modal&&!playback.seeking&&!m.autoPlay&&control.cue.owner==='player'&&control.cue.mode==='task'&&control.step!=='returning'?'hand-over':'pause')
    case 'keys':prefs.keys=!prefs.keys;settingsChanged();refresh();break
    case 'present':void present();break
    case 'bare':if(modal==='pause')close();hideControls();break
    case 'hints':{
      prefs.learnHint=false;prefs.looked=false;settingsChanged();learnHint.again()
      const again=$<HTMLButtonElement>('[data-do=hints]')
      if(again){again.textContent='They will show again';again.disabled=true}
      break
    }
    case 'offline':{
      const on=!offlineOn(),control=$<HTMLButtonElement>('[data-do=offline]')
      if(control){control.textContent=on?'On':'Off';control.classList.toggle('enabled',on)}
      void setOffline(on)
      break
    }
    case 'hand-over':
      // The crew flies this job to its end. The next one is offered again.
      if(m&&!modal&&!m.autoPlay&&control.cede(m)){
        controls.clear();m.setAutoPlay(true)
        hud.announce(control.said);control.said=''
        if(frozen)pausePlayback(false)
      }
      break
    case 'pause':
      if(modal)close()
      else if(m)show('pause')
      break
    case 'stop-score':
      if(modal==='report')audio.music?.stop(.24)
      break
    case 'quit':save();viewHome();break
    case 'practice':
      if(m&&practice.size&&(modal==='pause'||modal==='report'))show('practice',modal)
      break
    case 'repeat':{
      if(!m||modal!=='practice')break
      const mark=practice.replay(Number(arg))
      if(!mark)break
      recording.reset()
      jumpTo(mark.point,false,mark.view)
      m.setAutoPlay(false)
      close()
      break
    }
    case 'again':
    case 'retry':
      if(m){
        if(name==='again'&&(!m.s.cabin||!m.practice.has(arg as Stage)||m.autoPlay))break
        audio.stop();hud.dismissRadio()
        modal=parent='';close();recording.reset()
        control.reset();ceded='';prior=''
        world?.windows.reset();chart.reset()
        const point=name==='again'?m.practice.get(arg as Stage):m.checkpoint
        const view=point&&practice.viewFor(point)
        frozen=false
        m.setAutoPlay(prefs.autoPlay)
        if(name==='again')m.repeat(arg as Stage)
        else m.retry()
        if(view&&world)Object.assign(world,view)
        if(audio.ctx)void audio.ctx.resume()
        latestRadio(m)
      }
      break
    case 'restart':viewHome();await start();break
    case 'timeline':if(m)show('timeline',modal);break
    case 'returnFlight':jumpTo();break
    case 'settings':case 'systems':case 'manual':case 'flags':case 'chapters':case 'rate':case 'credits':
      show(name,modal==='pause'?'pause':'');break
    case 'start':
      // Fly or Watch. Watch is Auto play: the crew flies and the player looks on.
      if(arg){prefs.autoPlay=arg==='watch';settingsChanged()}
      // Without graphics there is nothing to brief the player for.
      if(fatal)message(fatal)
      else if(prefs.flightBriefing&&!prefs.autoPlay)show('flightBriefing')
      else await start()
      break
    case 'begin':
      if(modal==='walkBriefing')close()
      else if(modal==='flightBriefing'){
        rememberBriefing(modal)
        modal=''
        overlay.innerHTML='';app.inert=false
        await start()
      }
      break
    case 'resume':await start(true);break
    case 'level':prefs.level=arg as Difficulty;settingsChanged();home(showcase);showLoading();break
    case 'chapter':selectChapter(arg as Phase);close();break
    case 'field':selectChapter('eva',trainingPoint(arg));close();break
    case 'flag':
      prefs.flag=arg
      settingsChanged()
      close()
      await load
      if(renderer&&renderer.requested!==prefs.flag)await renderer.country(prefs.flag)
      break
    case 'lens-in':case 'lens-out':case 'lens-light':case 'lens-reset':{
      const lens=world?.lens
      if(lens?.active){
        if(name==='lens-reset')lens.reset()
        else if(name==='lens-light')lens.light=!lens.light
        else{controls.touch();lens.zoom=clamp(lens.zoom*(name==='lens-in'?.82:1/.82),nearest,farthest)}
      }
      break
    }
    case 'sound':show('sound');break
    case 'preview':await audio.preview();break
    case 'mute':prefs.audio=!prefs.audio;settingsChanged();audio.configure();syncIcons();break
    case 'toggle':{
      const k=arg as 'shake'|'fps'
      prefs[k]=!prefs[k];settingsChanged();audio.configure();syncIcons();panel.settings(flight?.s.flag);break
    }
    case 'lighting':case 'stack':
      if(m){
        recording.boundary()
        const w=m.s.power
        if(name==='stack')w.stacks[+arg]=!w.stacks[+arg]
        else w.cabinLight=!w.cabinLight
        loadPower(w,m.s.time)
        const el=$('.panel-main')
        const scroll=el.scrollTop
        panel.systems(m.s)
        $('.panel-main').scrollTop=scroll
        refresh()
      }
      break
    case 'speed':if(m){m.fast=false;m.rate=+arg;close()}break
    case 'flyTo':
      if(m&&modal==='rate'){
        close()
        world?.reset()
        const rise=m.views.some(v=>v.time===+arg&&v.label==='Earthrise')
        command(m,()=>m.advanceView(+arg))
        if(world)world.riseView=rise
      }
      break
    case 'fullscreen':
      try{if(document.fullscreenElement)await document.exitFullscreen();else{
        await document.documentElement.requestFullscreen()
        // Chrome can pass a tap of Escape to the game. Holding it still leaves.
        await (navigator as Navigator&{keyboard?:{lock?(keys:string[]):Promise<void>}}).keyboard?.lock?.(['Escape'])
      }}
      catch{message('Use your browser’s full screen control.')}
      break
    case 'prev':case 'next':
      await load
      showcase=(showcase+(name==='next'?1:2))%3
      world?.reset()
      home(showcase);showLoading()
      break
    case 'cockpit':
      if(m&&world&&!modal&&cockpitDirector.toggle(world,m.s)){
        exteriorMove.reset();refresh()
      }
      break
    case 'view':
      if(!m||modal)break
      cockpitDirector.manual()
      if(world&&renderer){
        const inside=()=>inCabin(m.s,world!.mode)||inEagle(m.s,world!.mode)
        const fromInside=inside()
        world.next(tvAvailable(m.s))
        if(!fromInside&&!inside()&&!m.travelling&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
          exteriorMove.begin(renderer.frame.cam)
        }else exteriorMove.reset()
      }
      refresh()
      break
    case 'take-control':
      if(m?.autoPlay&&playing()){
        prefs.autoPlay=false;settingsChanged()
        controls.clear();m.setAutoPlay(false);control.ceded=''
      }
      break
    case 'accept':
      // Take an offer. The crew was flying it and would have carried on.
      if(m&&playing()&&!m.autoPlay&&control.cue.owner==='offer'){
        control.touched()
        if(m.s.phase==='final'&&!m.s.hold)m.s.descent.pilot=true
        else command(m,()=>m.proceed())
      }
      break
    case 'keys-peek':control.peek();refresh();break
    case 'task':
      if(m&&!modal&&brief(m,stepAction(m)))show('task')
      break
    case 'control-learn':{
      const j=m&&activeCabin(m.s)
      if(modal!=='task'||!j)break
      const topic=controlById.get(targetControl(j)??'')?.topic
      if(topic){initialSubject=topic;show('learn','task')}
      break
    }
    case 'task-act':
      if(modal!=='task'||!m||!brief(m,stepAction(m))?.action)break
      close()
      return action(activeCabin(m.s)?'panel:find':'act')
    case 'panel':
      if(!m||!world||m.autoPlay||!playing()||!activeCabin(m.s))break
      if(arg==='find'||arg==='show'){
        cockpitDirector.findPanel(world)
        exteriorMove.reset()
      }
      control.touched()
      command(m,()=>cabinPanel.command(m,arg))
      refresh()
      break
    case 'act':
      if(m&&activeCabin(m.s))return action('panel:act')
      if(m&&frozen&&!modal&&(!m.s.running||m.s.hold))pausePlayback(false)
      if(playing()&&m&&!m.autoPlay){
        if(control.cue.owner==='offer')return action('accept')
        if(coastJump(m))advanceEvent(m)
        else{control.touched();command(m,()=>m.proceed())}
      }
      break
    case 'skip':if(m&&playing()&&allowSkip(m))advanceEvent(m);break
  }
  if(m&&!modal){refresh();save();finish()}
}
// Tab hides every control and reading. The flight stays fully playable (present.ts).
let bare=false
function hideControls(on=!bare){
  bare=on&&!!flight
  app.classList.toggle('bare',bare)
  $('.bare-exit')?.remove()
  // A touchscreen has no Tab key: a small eye brings the controls back.
  if(bare&&matchMedia('(pointer: coarse)').matches)app.insertAdjacentHTML('beforeend',tool('bare','Show the controls','Eye',16,'bare-exit'))
  // A keyboard has the key, but nothing says so: a short note that fades away.
  else if(bare)app.insertAdjacentHTML('beforeend','<span class="bare-exit bare-hint" role="status">Controls hidden. Press Tab or Esc to show them.</span>')
}
// Present follows the director and shows the route on the wide maps.
// Start at the chosen chapter without saving or opening briefings or panels.
let presenting=false
const soundPrompt=new SoundPrompt(audio,()=>prefs.audio&&prefs.volume>0)
async function present(from?:number){
  if(starting||presenting)return
  if(flight)viewHome()
  presenting=true
  document.body.classList.add('presenting')
  await start(false,from)
  if(!flight){endPresentation();return}
  app.classList.add('presentation')
  app.classList.toggle('subtitles',prefs.presentCaptions)
  void soundPrompt.start()
}
function endPresentation(){
  if(!presenting)return
  soundPrompt.end()
  presenting=false
  clearTimeout(pressing)
  app.classList.remove('presentation','subtitles');document.body.classList.remove('presenting')
}
function pausePresentation(){
  clearTimeout(pressing)
  if(!flight||starting)return
  if(modal==='presentation-pause')close()
  else show('presentation-pause')
}
let pressing:ReturnType<typeof setTimeout>|undefined
// Come before every other listener, so that no key or drag gets through.
window.addEventListener('keydown',e=>{
  if(e.metaKey||e.ctrlKey||e.altKey)return
  // Escape does not count as a user's consent to sound in the browser.
  if(e.key!=='Escape')soundPrompt.gesture()
  if(photo){
    e.stopImmediatePropagation()
    if(e.key==='Escape'||e.key.toLowerCase()==='h'){
      e.preventDefault()
      if(!e.repeat)close()
    }else photo.key(e)
    return
  }
  if(e.key.toLowerCase()==='h'&&flight&&(!modal||modal==='pause'||modal==='presentation-pause')){
    e.stopImmediatePropagation();e.preventDefault()
    if(!e.repeat)void action('photo').catch(error)
    return
  }
  if(modal==='task'&&flight&&activeCabin(flight.s)&&(e.key.toLowerCase()==='l'||e.key==='?')){
    e.preventDefault();e.stopImmediatePropagation()
    if(!e.repeat)void action(e.key==='?'?'close':'task-act')
    return
  }
  if(e.key==='Tab'&&!presenting&&app.querySelector('.flight-switches :popover-open'))return
  const what=pictureKey(e.key,e.shiftKey,{presenting,hidden:bare,flying:!!flight&&!modal&&!starting,menu:modal==='presentation-pause'})
  if(what==='pass')return
  e.preventDefault();e.stopImmediatePropagation()
  if(e.repeat)return
  if(what==='pause')pausePresentation()
  else if(what==='toggle')hideControls()
  else if(what==='show')hideControls(false)
},true)
for(const type of ['keyup','pointerdown','pointermove','pointerup','pointercancel','wheel','click','dblclick','contextmenu','touchstart','touchmove','touchend'] as const)
  window.addEventListener(type,e=>{
    if(presenting&&(type==='pointerup'||type==='click'))soundPrompt.gesture()
    if(!presenting||(modal==='presentation-pause'||photo)&&e.target instanceof Node&&overlay.contains(e.target))return
    e.stopImmediatePropagation()
    // A hold over the canvas must not click the menu that opens under the finger.
    if(type==='wheel'||type==='touchstart'||type==='touchmove'||type==='contextmenu')e.preventDefault()
    if(!modal&&type==='pointerdown'&&(e as PointerEvent).pointerType!=='mouse'){
      clearTimeout(pressing)
      pressing=setTimeout(pausePresentation,longPress)
    }
    if(type==='pointerup'||type==='pointercancel')clearTimeout(pressing)
  },{capture:true,passive:false})
// A key moment hides the controls. Moving the pointer, touching, a key or
// focus brings them back at once.
for(const type of ['pointermove','pointerdown','keydown','focusin'] as const)window.addEventListener(type,()=>hud.reveal(),{passive:true})
// Who has control. Nobody steps in on a player who waits: Esc and Auto play
// are the two ways to hand over (control.ts).
const control=new Control()
function handover(m:Mission,dt:number){
  const cue=control.update(m,leash.tension,dt,controls.steering,leash.until)
  // The job given back with Esc has ended. The next one is the player's again.
  if(ceded&&!control.ceded){
    if(!prefs.autoPlay&&!presenting){controls.clear();m.setAutoPlay(false)}
  }
  ceded=control.ceded
  if(controls.points.size&&!prefs.looked){prefs.looked=true;settingsChanged()}
  if(control.chime){control.chime=false;if(!frozen&&prefs.tones)audio.tone(handoverTone.hz,handoverTone.seconds,handoverTone.gain)}
  if(control.said){hud.announce(control.said);control.said=''}
  hud.cue(cue,prefs.looked,m.s.phase==='eva'&&!!world&&pilotView(world.fieldView))
  return cue
}
// Point out Learn once, a few seconds into the first flight (learnHint.ts).
function showLearnHint(dt:number){
  if(!learnHint.active)return
  learnHint.update(dt,{presenting,bare,busy:!playing()||!hud.clearForHint})
  hud.learnHint(learnHint.showing)
}
// A click anywhere says it has been seen. It takes nothing from the click.
window.addEventListener('pointerdown',()=>{
  if(!learnHint.showing)return
  learnHint.click();hud.learnHint(false)
},{capture:true,passive:true})
let ceded=''
// One soft tone with "You have control": lower, longer and quieter than a click.
const handoverTone={hz:660,seconds:.32,gain:.026}
function advanceEvent(m:Mission){
  // Only the empty crossing between the Earth and the Moon is cut short.
  // Everything else plays through, however quickly.
  if(m.hasten()){
    if(world)world.riseView=false
    return
  }
  command(m,()=>m.expedite())
}
function syncIcons(){
  const sound=$('[data-do=sound]')
  if(sound){
    sound.innerHTML=icon(prefs.audio&&prefs.volume?'Volume2':'VolumeX',19)
    sound.title='Sound settings'+(prefs.audio&&prefs.volume?'':' · Muted')
    sound.setAttribute('aria-label',sound.title)
  }
  const preview=$<HTMLButtonElement>('[data-do=preview]')
  if(preview)preview.disabled=!prefs.audio||!prefs.radio||!prefs.volume
  const button=$('.preferences [data-do=fullscreen]')
  if(button)button.innerHTML=icon(document.fullscreenElement?'Minimize':'Maximize',18)+(document.fullscreenElement?'Exit full screen':'Full screen')
  const full=$('.tools [data-do=fullscreen]')
  if(full){full.innerHTML=icon(document.fullscreenElement?'Minimize':'Maximize',19);full.title=document.fullscreenElement?'Exit full screen':'Full screen'}
}
function finish(){
  // A presentation holds the last picture until the audience leaves.
  if(!flight||modal||presenting)return
  if(flight.s.phase==='complete'||flight.s.failure){
    if(!flight.s.failure)saveFlight(origin?{...origin,session:journal.id,paused:'restored'}:null)
    audio.stop(!flight.s.failure)
    show('report')
  }
}
document.addEventListener('click',e=>{
  const target=(e.target as HTMLElement).closest<HTMLElement>('[data-do]')
  if(target){
    if(e.detail>0)target.blur()
    const id=target.dataset.do!
    void action(e.shiftKey&&(id==='rewind'||id==='forward')?id+':minute':id).catch(error)
  }
})
document.addEventListener('input',e=>{
  const t=e.target as HTMLInputElement
  if(t.id==='director-interval')void action('director-interval:'+t.value).catch(error)
  if(t.dataset.slider==='volume'){
    prefs.volume=+t.value
    put($('#volume-percent'),percent(prefs.volume))
    audio.configure();settingsChanged();syncIcons()
  }
  if(t.dataset.audio){
    const key=t.dataset.audio as 'audio'|'radio'|'captions'|'presentCaptions'|'tones'|'authentic'|'generated'|'jumpLaugh'|'realisticSound'
    prefs[key]=t.checked
    if(key==='captions')hud.captionVisibility()
    if(key==='authentic'||key==='generated'||key==='radio'||key==='audio'){
      audio.stopPreview()
      audio.clearRadio()
      hud.dismissRadio()
      panel.radioOptions()
    }
    settingsChanged();audio.configure();syncIcons()
  }
  if(isBriefing(t.id)){
    prefs[t.id]=t.checked
    settingsChanged()
  }
  if(t.id==='cabin-help'&&modal==='task'&&flight){
    const help=helpOptions.find(o=>o===t.value)
    if(help){
      prefs.cabinHelp=help
      settingsChanged()
      cabinPanel.resetFocus()
      show('task')
      $('#cabin-help').focus({preventScroll:true})
    }
  }
  if(t.id==='cabin-controls'){prefs.cabinControls=t.checked;settingsChanged()}
  if(t.id==='auto-play'){
    prefs.autoPlay=t.checked
    settingsChanged()
    controls.clear()
    flight?.setAutoPlay(prefs.autoPlay)
    refresh()
  }
  if(t.id==='music'){
    prefs.music=t.checked
    $<HTMLInputElement>('[data-slider=musicVolume]').disabled=!t.checked
    settingsChanged();audio.configure()
    if(flight&&mixing(modal))audio.tick(flight.s)
  }
  if(t.dataset.slider==='musicVolume'){
    prefs.musicVolume=+t.value
    put($('#musicVolume-percent'),percent(prefs.musicVolume))
    settingsChanged();audio.configure()
  }
  if(t.id==='voice'){
    prefs.voice=t.value;settingsChanged();panel.settings(flight?.s.flag)
    $('#voice')?.focus()
  }
  if(t.id==='quality'){prefs.quality=t.value;sharpness.reset();settingsChanged()}
  if(t.id==='search')return
})
document.addEventListener('fullscreenchange',syncIcons)
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){save();if(playing())show('pause')}
  if(modal==='report'&&audio.music?.current){
    if(document.hidden)void audio.ctx?.suspend()
    else void audio.ctx?.resume()
  }
  lastTick=performance.now()
})
window.addEventListener('pagehide',save)
function draw(now:number){
  const r=renderer!,w=world!,f=r.frame
  if(photo){
    photo.draw()
    requestAnimationFrame(draw)
    return
  }
  const dt=clamp((now-lastTick)*.001,0,.12)
  lastTick=now
  const launch=r.samples>1&&!gallery&&!guide&&!timeline.preview&&
    (flight?.s.phase==='count'||flight?.s.phase==='sic')
  frames++
  if(now-lastStat>=1000){
    const rate=frames*1000/(now-lastStat)
    if(lastStat&&prefs.quality==='auto'&&!document.hidden){
      sharpness.update(rate,(now-lastStat)*.001,launch)
    }
    lastStat=now;frames=0
    fps.hidden=!prefs.fps
    if(prefs.fps)put(fps,rate.toFixed(0)+' FPS · '+r.target?.width+' × '+r.target?.height+(r.cloud.active?' · smoke level '+r.cloud.governor.level:''))
  }
  if(!modal&&!frozen){clock+=dt;visual+=dt}
  const width=(timeline.preview||guide?canvas.clientWidth:innerWidth)*devicePixelRatio
  const height=(timeline.preview||guide?canvas.clientHeight:innerHeight)*devicePixelRatio
  const panel=w.mode===2&&flight&&activeCabin(flight.s)&&!timeline.preview&&!guide
  const auto=panel?panelScale(sharpness.scale,width,height):sharpness.scale
  const quality=prefs.quality==='auto'?auto:prefs.quality==='low'?.54:prefs.quality==='balanced'?.76:1
  r.quality=quality
  f.reset();f.clock=clock;f.cameraClock=(now-cameraPause)*.001
  const aspect=width/height
  w.shake=prefs.shake
  if(gallery)gallery.draw(aspect)
  else if(guide?.equipment)guide.drawEquipment(f,aspect)
  else if(timeline.preview)timeline.draw(f,r.device,aspect)
  else if(flight){
    const m=flight
    w.holding=controls.holding
    if(playing()&&offerWalk&&canWalk(m.s)){
      offerWalk=false
      if(!m.autoPlay&&prefs.walkBriefing)show('walkBriefing')
    }
    // Paused, it goes: it is for a moment with nothing else going on.
    showLearnHint(dt)
    if(playing()){
      practice.observe(m,()=>brief(m,stepAction(m))?.title||stepAction(m)[0],w)
      const cue=handover(m,dt)
      const before=m.s.age,crew=m.s.astronaut,jumps=crew.jumps,loading=crew.jumpDelay>0
      // Until the player's first input after a handover, the mission waits.
      if(!cue.holding)recording.advance(m,dt,controls.input(m.s,w))
      if(m.s.phase==='eva'&&m.s.astronaut===crew){
        if(!loading&&crew.jumpDelay>0&&!crew.work)audio.prepareJump(jumps+1)
        if(crew.jumps>jumps){
          const s=m.s,entry:RadioEntry={line:'jump',time:s.time}
          audio.jump(crew.jumps,(call,seconds)=>{
            if(flight?.s!==s)return
            noteDelivery(entry,call,seconds)
            s.log.push(entry)
            if(s.log.length>160)s.log.shift()
            hud.say(call,seconds)
          })
        }
      }
      // Nobody who flies has to sit through the way to the couch.
      if(!m.autoPlay&&(controls.pressed||m.fast))w.boarding.carryOn()
      w.syncMoonView(m.s,f,leash.key||controls.steering)
      if(cockpitDirector.update(w,m,dt)){
        exteriorMove.reset()
        refresh()
      }
      leash.update(w.held(m.s,cockpitDirector.sight),m.s,dt,m.speedFactor,w.holding)
      if(before!==m.s.age)controls.consume()
      if(now-lastHud>60){
        syncHud(Math.min(.15,(now-lastHud)*.001))
        lastHud=now
        if(m.s.phase!=='complete')audio.tick(m.s,!world||inCabin(m.s,world.mode)||inEagle(m.s,world.mode),r.frame.cam.eye.distanceTo(r.frame.cam.target),world?.recovery.force.heard)
      }
      if(clock-saved>3){saved=clock;save()}
      finish()
    }else {leash.hold();w.syncMoonView(m.s,f,true)}
    if(!chart.draw(m,r,w,visual)){
      m.drawn(()=>{w.draw(f,m.s,aspect,visual,m.speedFactor);w.frameCamera(f,m.s)})
      chart.after(f)
      exteriorMove.update(f.cam,dt)
      // The broadcast look settles in as the camera arrives at the TV.
      f.television*=exteriorMove.progress
      hud.marker(m.s,f.cam,pilotView(w.fieldView))
      if(w.lens.active)hud.scale(f.cam,w.lens.light)
      // Holding on through a key moment: point to what the director is showing.
      const switchAt=cabinPanel.mark(m,w.mode===2&&playing()?f.cam:undefined)
      if(switchAt)arrow.update(f.cam,switchAt)
      else arrow.update(playing()&&leash.key&&w.holding&&!helmetView(w.mode)&&!w.lens.active?f.cam:undefined,w.subject)
    }else{cabinPanel.mark(m);arrow.update(undefined,w.subject)}
  }else {w.preview(f,guide?.showcase??showcase,aspect,!!guide);w.frameCamera(f)}
  r.launchWeather(launch&&prefs.quality==='auto'&&sharpness.compactSky)
  r.resize(width,height,quality)
  const present=()=>{
    r.render()
    requestAnimationFrame(draw)
  }
  // Let the flag and suit solvers run concurrently, but never submit
  // an old frame of fabric on a new pole or reuse this frame early.
  if(w.pendingNylon)void w.pendingNylon.then(present)
  else present()
}
viewHome()
if(import.meta.env.DEV||location.search.includes('diagnostics')){
  Object.defineProperties(window,{r:{get:()=>renderer},loading:{get:()=>loading},flight:{get:()=>flight},world:{get:()=>world},mixer:{get:()=>audio},study:{get:()=>guide},hud:{get:()=>hud},leash:{get:()=>leash}})
}
