/** When the mouse pointer hides over the picture (#viewport, hud.css).
 * - After a key that flies, walks or steps the flight, until the mouse
 *   really moves again.
 * - For the length of a mouse drag that turns or moves the camera, or
 *   steers the walk, as 3D tools do. It shows again at release.
 * CSS cursor:none only: no pointer lock, so the pointer never jumps and is
 * never captured. Buttons and panels keep theirs. Touch and pen do nothing. */

// The keys as controls.ts names them: arrows are w, a, s, d already, and
// Space is j on the Moon. Keys that open a panel (K, I, comma, ?) are left
// out: the player reaches for the mouse next.
const driving=new Set(['w','a','s','d','q','e','j',' ','enter','n','p','v','c','[',']','+','=','-','l','0'])
export const drivesFlight=(key:string)=>driving.has(key)
// A press that moves less than this is still a click (Learn inspects on a
// click), so the pointer stays put for it, px.
export const dragHide=4

export class PointerHide{
  private typed=false
  private dragged=false
  private moved=0
  get hidden(){return this.typed||this.dragged}
  key(key:string){if(drivesFlight(key))this.typed=true}
  /** A pointer move anywhere. Chrome sends moves with no movement when the
   * page changes under a still pointer, so only real movement counts. */
  move(kind:string,dx:number,dy:number){
    if(kind==='mouse'&&(dx||dy)&&!this.dragged)this.typed=false
  }
  /** Movement of a drag on the picture that the camera or the walk follows. */
  drag(kind:string,dx:number,dy:number){
    if(kind!=='mouse')return
    this.moved+=Math.hypot(dx,dy)
    if(this.moved>=dragHide){this.dragged=true;this.typed=false}
  }
  release(){this.dragged=false;this.moved=0}
  /** Show it again. A drag of the camera may survive a change of scene (Controls.clear). */
  reset(drag=true){
    this.typed=false
    if(drag)this.release()
  }
}
