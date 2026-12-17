/** Two ways to see only the picture.
 * - Hidden controls (Tab): the flight goes on as before and every key, drag
 *   and button still works. Tab or Esc, or the small eye on a touchscreen,
 *   brings the controls back.
 * - Presentation: a run of the mission of its own, for an audience or a
 *   recording. Watch with the director's camera only, from the chosen
 *   chapter, with nothing over the picture. It ignores every input but one
 *   way out: Esc, or a long press on a touchscreen. It never touches the
 *   player's saved flight. */

/** `?present` starts a presentation at once, from `&chapter=` or `&eva=` if given (kit.ts). */
export const presentOnLoad=(search:string)=>new URLSearchParams(search).has('present')
/** A press held this long leaves a presentation on a touchscreen, ms. */
export const longPress=800

/** What a key does while presenting or with the controls hidden. */
export function pictureKey(key:string,shift:boolean,state:{presenting:boolean,hidden:boolean,flying:boolean}):'leave'|'toggle'|'show'|'swallow'|'pass'{
  if(state.presenting)return key==='Escape'?'leave':'swallow'
  if(key==='Tab'&&!shift&&state.flying)return 'toggle'
  if(key==='Escape'&&state.hidden)return 'show'
  return 'pass'
}
