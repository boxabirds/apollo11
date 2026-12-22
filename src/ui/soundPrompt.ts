/** Browsers keep a page silent until someone clicks, taps or presses a key.
 * A presentation opened from a link starts without any of these, and it
 * swallows input, so it asks. The prompt leaves by itself to keep a
 * recording clean. A click anywhere still turns the sound on after that. */
const visible=15000 // ms
type Sound={enable():void,readonly running:boolean}
export class SoundPrompt{
  private button?:HTMLButtonElement
  private timer?:ReturnType<typeof setTimeout>
  /** The sound is wanted and the browser is holding it back. */
  waiting=false
  constructor(private sound:Sound,private wanted:()=>boolean){}
  /** Try first: a page opened from the menu, or a site allowed to play, needs no prompt. */
  async start(settle=400){
    this.end()
    if(!this.wanted())return
    this.sound.enable()
    this.waiting=true
    await new Promise(done=>setTimeout(done,settle))
    if(!this.waiting)return
    if(this.sound.running){this.end();return}
    const b=this.button=document.createElement('button')
    b.type='button';b.className='sound-prompt';b.textContent='Turn on sound'
    document.body.append(b)
    this.timer=setTimeout(()=>this.hide(),visible)
  }
  /** Any click, tap or key counts. Returns true if it was needed. */
  gesture(){
    if(!this.waiting)return false
    this.sound.enable()
    this.end()
    return true
  }
  end(){this.waiting=false;this.hide()}
  private hide(){clearTimeout(this.timer);this.button?.remove();this.button=undefined}
}
