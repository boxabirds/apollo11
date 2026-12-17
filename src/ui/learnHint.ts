/** A one-time pointer at the Learn button, so a new player finds it.
 * - It appears a few seconds into a flight, at the first moment with
 *   nothing else on the screen: no panel, no key moment, no caption, no
 *   other hint.
 * - Never in a presentation or with the controls hidden (present.ts).
 * - It goes after learnHintSeconds, at a click anywhere or when Learn
 *   opens. It never blocks input (pointer-events:none in hud.css).
 * - Once seen it is saved and never comes back: no nagging, no countdown.
 *   Settings → Show hints again clears it. */

/** Seconds of flight with the controls showing before it may appear. */
export const learnHintDelay=4
/** Seconds it stays if nothing else ends it. */
export const learnHintSeconds=12
export const learnHintText={
  keys:'Learn: what is happening and why. Press K at any time.',
  touch:'Learn: what is happening and why. Tap it at any time.',
}
export interface HintScene{presenting:boolean,bare:boolean,busy:boolean}

export class LearnHint{
  showing=false
  private waited=0
  private shown=0
  /** seen: the saved preference. onSeen saves it. */
  constructor(private seen:boolean,private onSeen:()=>void){}
  update(dt:number,scene:HintScene){
    const covered=scene.presenting||scene.bare
    if(this.showing){
      this.shown+=dt
      if(covered||scene.busy||this.shown>=learnHintSeconds)this.showing=false
      return
    }
    if(this.seen||covered)return
    this.waited+=dt
    if(this.waited<learnHintDelay||scene.busy)return
    this.showing=true;this.shown=0
    this.markSeen()
  }
  /** Still to show, or showing. Once false nothing needs to be checked. */
  get active(){return this.showing||!this.seen}
  /** A click anywhere: it has been noticed. */
  click(){this.showing=false}
  /** The player opened Learn, from the hint or on his own. */
  learnOpened(){this.showing=false;this.markSeen()}
  /** A new flight starts the wait again. */
  restart(){this.waited=0;this.showing=false}
  /** Settings → Show hints again. */
  again(){this.seen=false;this.restart()}
  private markSeen(){
    if(this.seen)return
    this.seen=true
    this.onSeen()
  }
}
