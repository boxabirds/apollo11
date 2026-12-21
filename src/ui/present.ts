/** Two ways to see only the picture.
 * - Hidden controls (Tab): the flight goes on as before and every key, drag
 *   and button still works. Tab or Esc, or the small eye on a touchscreen,
 *   brings the controls back.
 * - Present follows the director from the chosen chapter, with flight
 *   paths visible and controls hidden. Esc or a long press pauses it.
 *   Resuming and returning home both preserve the player's save. */

/** `?present` starts a presentation at once, from `&chapter=` or `&eva=` if given (kit.ts). */
export const presentOnLoad=(search:string)=>new URLSearchParams(search).has('present')
/** Hold to pause a presentation on a touchscreen, in ms. */
export const longPress=800

/** What a key does while presenting or with the controls hidden. */
export function pictureKey(key:string,shift:boolean,state:{presenting:boolean,hidden:boolean,flying:boolean,menu?:boolean}):'pause'|'toggle'|'show'|'swallow'|'pass'{
  if(state.presenting){
    if(key==='Escape')return 'pause'
    if(state.menu&&['Tab','Enter',' '].includes(key))return 'pass'
    return 'swallow'
  }
  if(key==='Tab'&&!shift&&state.flying)return 'toggle'
  if(key==='Escape'&&state.hidden)return 'show'
  return 'pass'
}
