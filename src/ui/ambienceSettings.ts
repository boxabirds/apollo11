import {prefs,percent,settingsChanged,put,$} from './kit.ts'
import {scenes} from '../sound/ambience.ts'
import type {AudioSystem} from '../audio.ts'

const labels:Record<typeof scenes[number],string>={columbia:'Columbia',eagle:'Eagle',suit:'Suit',pad:'Pad'}

/** One switch, its level and a short preview of each scene. */
export function ambienceRows(){
  return '<div class="mix-group">'+
    '<label class="setting"><span>Cabin and suit sounds</span><input type="checkbox" id="ambience" '+(prefs.ambience?'checked':'')+'></label>'+
    '<div class="setting music-level"><label for="slider-ambience">Level</label><input id="slider-ambience" data-ambience-level type="range" min="0" max="1" step=".01" value="'+prefs.ambienceVolume+'" '+(prefs.ambience?'':'disabled')+'><output for="slider-ambience" id="ambience-percent">'+percent(prefs.ambienceVolume)+'</output></div>'+
    '<p class="voice-note">Fans, pumps and radio hiss in the cabins; breathing, the backpack and your own steps on the Moon; wind and venting on the pad. Listen first:</p>'+
    '<div class="rates" style="margin-bottom:12px">'+scenes.map(s=>'<button class="btn" data-ambience-preview="'+s+'" title="Play 8 seconds">'+labels[s]+'</button>').join('')+'</div></div>'
}
export function ambienceControls(audio:AudioSystem){
  document.addEventListener('input',e=>{
    const t=e.target as HTMLInputElement
    if(t.id==='ambience'){
      prefs.ambience=t.checked
      $<HTMLInputElement>('[data-ambience-level]').disabled=!t.checked
      settingsChanged();audio.configure()
    }
    if(t.dataset.ambienceLevel!==undefined){
      prefs.ambienceVolume=+t.value
      put($('#ambience-percent'),percent(prefs.ambienceVolume))
      settingsChanged();audio.configure()
    }
  })
  document.addEventListener('click',e=>{
    const scene=(e.target as HTMLElement).closest<HTMLElement>('[data-ambience-preview]')?.dataset.ambiencePreview
    if(scene)audio.previewAmbience(scene as typeof scenes[number])
  })
}
