import {test} from 'node:test'
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {missionMarkings} from '../src/data/markings.ts'
import countries from '../src/data/flags.json' with {type:'json'}
import {musicCue,pickTrack,scoreFlag} from '../src/sound/score.ts'
import {accent,clip,voices} from '../src/sound/voices.ts'
import lines from '../src/data/radio.json' with {type:'json'}
import type {Line} from '../src/flight/state.ts'

test('all 250 flags have a distinct three-letter decal on Saturn V',()=>{
  const glyph=(id:number)=>String.fromCharCode(65+id-16)
  assert.equal(countries.length,250)
  assert.equal(new Set(countries.map(x=>x.alpha3)).size,250)
  for(const {code,alpha3} of countries){
    assert.match(alpha3,/^[A-Z]{3}$/)
    assert.ok(existsSync('public/assets/flags/'+code+'.png'))
    assert.equal([...missionMarkings(code).slice(0,3)].map(glyph).join(''),alpha3)
  }
  for(const [flag,code] of [['gb','GBR'],['nl','NLD'],['jp','JPN'],['za','ZAF'],['in','IND'],['fr','FRA']]){
    assert.equal([...missionMarkings(flag).slice(0,3)].map(glyph).join(''),code)
  }
})
test('each regional voice has offline audio, with a fallback for other flags',()=>{
  assert.equal(accent('gb'),'gb')
  assert.equal(accent('jp'),'us')
  assert.equal(accent('jp','es'),'es')
  for(const code of Object.keys(voices)){
    for(const id of Object.keys(lines) as Line[])assert.ok(existsSync('public/assets/'+clip(id,code,'auto')))
  }
})
test('score transitions and random choice do not immediately repeat in a multi-track folder',()=>{
  assert.equal(musicCue('arm'),undefined)
  assert.equal(musicCue('count'),'launch')
  // The launch piece ends with the first stage. The orbit piece starts with the third stage.
  assert.equal(musicCue('sic'),'launch')
  assert.equal(musicCue('sii'),undefined)
  assert.equal(musicCue('sivb'),'orbit')
  assert.equal(musicCue('park'),'orbit')
  assert.equal(musicCue('tli'),musicCue('park'))
  for(const p of ['separate','transpose','extract','outward','loi','capture','orbit','undock','doi','low','pdi','brake','approach','final'] as const)
    assert.equal(musicCue(p),'orbit')
  assert.equal(musicCue('landed'),'landing')
  assert.equal(musicCue('eva'),'moon-walk')
  assert.equal(scoreFlag(musicCue('eva')),undefined)
  assert.equal(scoreFlag(musicCue('landed')),'touchdown-score')
  for(const p of ['sic','tli','final'] as const)assert.equal(scoreFlag(musicCue(p)),undefined)
  assert.equal(musicCue('return'),undefined)
  // Owner, 17 December: the way home plays the travel music; re-entry has its own loop.
  for(const p of ['tei','depart','inward'] as const)assert.equal(musicCue(p),'orbit')
  for(const p of ['service','orient','entry','drogue','mains'] as const)assert.equal(musicCue(p),'reentry')
  assert.equal(scoreFlag(musicCue('entry')),undefined)
  assert.equal(musicCue('splash'),'splashdown')
  assert.equal(scoreFlag(musicCue('splash')),'splashdown-score')
  assert.notEqual(scoreFlag(musicCue('splash')),scoreFlag(musicCue('landed')))
  assert.equal(pickTrack([],undefined),undefined)
  assert.equal(pickTrack(['A'],'A'),'A')
  assert.equal(pickTrack(['A','B','C'],'B',()=>0),'A')
  assert.equal(pickTrack(['A','B','C'],'B',()=>.95),'C')
})
test('Space pauses and resumes, and Enter still confirms',async()=>{
  const {keyActions}=await import('../src/keyActions.ts')
  assert.equal(keyActions[' '],'play')
  assert.equal(keyActions.p,'play')
  assert.equal(keyActions.enter,'act')
})
