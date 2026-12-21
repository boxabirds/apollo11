import {fieldNames} from '../flight/mission.ts'
import {app,tool,icon,flagName,flagImage,levels,hints,modes,prefs,tools,selected,fieldStart,resumeFlight,two} from './kit.ts'
import {chapters,chapterIndex,phases} from '../flight/state.ts'
import {baseUrl} from '../gpu/geometry.ts'
import {brandIcon,discordUrl,externalLink,repoUrl} from './links.ts'

const titles=[['Saturn V','Launch Complex 39A'],['Columbia','After leaving Earth orbit'],['Eagle','Tranquility Base']]
export function home(scene:number=0){
  const start=chapters[chapterIndex(selected)]
  const sceneName=fieldStart?fieldNames[fieldStart]:selected!==start[0]?phases[selected]:start[1]
  const save=resumeFlight()
  const showResume=!!save
  app.className='home'
  app.innerHTML=`
  <div class="scrim"></div>
  <div class="home-top">
    <img class="insignia" alt="Apollo 11 mission insignia" src="${baseUrl}patch.webp">
    <div class="tools"><button data-do="marble" title="Earth photographs (B)" aria-label="Earth photographs (B)" aria-keyshortcuts="B" class="tool earth-tool">${icon('Earth',20)}<span>Earth photographs</span></button>${tools()}</div>
  </div>
  <div class="launch-menu">
    <div class="kicker"><i></i>Lunar flight simulator</div>
    <h1><img alt="Apollo 11" src="${import.meta.env.BASE_URL}wordmark.svg"></h1>
    <div class="config">
      <div class="label">Difficulty</div>
      <div class="difficulty" role="group" aria-label="Difficulty">
        ${modes.map((m,i)=>`<button data-do="level:${m}" aria-pressed="${prefs.level===m}"><span class="bars tier-${i}"><i></i><i></i><i></i></span>${levels[m]}</button>`).join('')}
      </div>
      <div class="assist">${prefs.autoPlay?'Auto play is on. The crew will fly the mission.':prefs.level==='medium'&&selected==='loi'?'Test the engine steering and authorise ignition.':prefs.level==='hard'?'Cabin controls are available for lunar orbit insertion.':hints[prefs.level]}</div>
      ${prefs.level==='hard'?'<div class="cabin-opt"><label><input type="checkbox" id="cabin-controls" '+(prefs.cabinControls?'checked':'')+'>Cabin controls</label><button type="button" data-do="computer">Computer training</button></div>':''}
      <label class="label" for="nation">Mission flag</label>
      <button class="flag-btn" id="nation" data-do="flags" aria-haspopup="dialog">
        ${flagImage(prefs.flag)}<span>${flagName(prefs.flag)}</span>${icon('ChevronDown',18)}
      </button>
      <div class="assist">Apollo 11 flew US markings.</div>
      <div class="start-row">
        <button class="primary launch" data-do="start">${icon(prefs.autoPlay?'Eye':'Rocket',21)}<span>${prefs.autoPlay?'Watch':'Fly'}${selected==='arm'?' the mission':'<small>'+sceneName+'</small>'}</span>${icon('ArrowRight',22)}</button>
        <button class="btn start-other" data-do="start:${prefs.autoPlay?'fly':'watch'}" title="${prefs.autoPlay?'Fly: you take the controls when the crew hands them over':'Watch: the crew flies the whole mission and you look around'}">${icon(prefs.autoPlay?'Rocket':'Eye',18)}${prefs.autoPlay?'Fly':'Watch'}</button>
        <button class="btn start-other start-present" data-do="present" title="Present: the crew flies, with only the picture on screen. Esc or a long press ends it">${icon('Projector',18)}Present</button>
      </div>
      ${showResume?`<button data-do="resume" class="resume btn">${icon('Play',15)}Resume · ${phases[save.s.phase]}</button>`:''}
      <div class="home-links"><button data-do="chapters">${icon('Layers3',18)}Scene select</button><i></i><button data-do="manual">${icon('BookOpen',18)}Flight manual</button></div>
      <div class="home-links outward"><button data-do="credits" aria-haspopup="dialog">${icon('ScrollText',16)}Credits</button><i></i>${externalLink(repoUrl,'GitHub','GitHub: the source code',brandIcon('GitHub',16))}<i></i>${externalLink(discordUrl,'Discord','Discord: the game’s channel',brandIcon('Discord',16))}</div>
    </div>
  </div>
  <div class="showcase">
    <div class="scene-caption">
      <strong>${titles[scene][0]}</strong><span>${titles[scene][1]}</span>
    </div>
    <div class="scene-buttons">${tool('prev','Previous view','ChevronLeft',19)}${tool('next','Next view','ChevronRight',19)}</div>
  </div>
  <div class="dateline"><i></i>16 – 24 JUL 1969</div>
  <div id="status" role="status"></div>`
}
