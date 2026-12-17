import type {Phase} from '../flight/state.ts'
export type Cue='launch'|'orbit'|'moon-walk'|'landing'|'splashdown'|'reentry'
// Each performance is independent. The landing music may still be playing
// when the hatch opens. Only mark a performance once its source starts.
// Orbit and moonwalk music loops. Its silences are part of the recording.
export const scoreFlag=(cue?:Cue)=>cue==='splashdown'?'splashdown-score':cue==='landing'?'touchdown-score':undefined
export function musicCue(p:Phase):Cue|undefined{
  switch(p){
    // Through first-stage separation. The second stage has no music.
    case 'count':case 'sic':return 'launch'
    // The third stage burns into orbit: the orbit music starts with it (owner, 17 December).
    case 'sivb':case 'park':case 'tli':case 'separate':case 'transpose':case 'extract':
    case 'outward':case 'loi':case 'capture':case 'orbit':case 'undock':
    case 'doi':case 'low':case 'pdi':case 'brake':case 'approach':case 'final':return 'orbit'
    // The way home plays the travel music again (owner, 17 December).
    case 'tei':case 'depart':case 'inward':return 'orbit'
    // From service module separation to the parachutes: its own piece, looping.
    case 'service':case 'orient':case 'entry':case 'drogue':case 'mains':return 'reentry'
    case 'landed':return 'landing'
    case 'splash':return 'splashdown'
    case 'eva':return 'moon-walk'
  }
}
// The long pieces play from a stream. Decoded whole, the ten-minute one
// takes about 230 MB. Short timed pieces stay decoded, so that the
// touchdown music starts in the frame of contact.
export const streamed=(cue:Cue)=>cue==='orbit'||cue==='moon-walk'||cue==='reentry'
/** Uniform choice excluding the previous piece where the folder allows. */
export function pickTrack(tracks:string[],previous:string|undefined,rng=Math.random){
  const options=tracks.length>1?tracks.filter(t=>t!==previous):tracks
  return options[Math.floor(rng()*options.length)]
}
