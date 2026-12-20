// Holds the frame rate while the launch cloud is in view. It follows what the
// player sees: the interval between animation frames, against the display's
// budget (1000/60 ms; a frame over 1.2 times that is a missed frame). When
// most recent frames miss, it lowers an internal level of the cloud's
// quality; once frames have fitted for a while it tries one level back, and
// a try that fails doubles the wait before the next, so a machine on the edge
// settles instead of going up and down (after src/gpu/adaptive.ts). It never
// changes the player's settings. Where no frame interval is reported (or
// before enough frames), it falls back to the GPU time of a frame, submit
// to queue.onSubmittedWorkDone, as the cloud lab's governor does (lab/cloud.ts).
// That measure reads near 0 on some machines (an Apple M2 under Chrome: the
// promise settles before the frame's work is done), so it counts only when
// it reads more than a frame could plausibly take.
export type CloudLevel={
  /** Output pixels per cloud pixel along each side. */
  scale:number
  /** Steps of the march per ray at most (the lab's maxSteps, capped). */
  steps:number
  /** Size of the baked density along each side, in cells of the grid: the lab's "Detail volume", 2 or 1. */
  bake:number
  /** Light volumes at the grid's size (1) or half (.5): the lab's "Light volume". */
  light:number
  /** Frames between updates of the volumes (blend, bake, light) while the time moves. */
  every:number
}
// The same multipliers the cloud lab turns down, never a look value. The first
// is the lab's still image at the owner's settings (a quarter-size cloud, 512
// steps, both volumes full, solved every frame); then the lab's levels while
// the view moves (lab/cloud.ts levels: 48, 32, 24 steps; a quarter, a sixth,
// an eighth), with the smaller volumes of the lab's Low setting at the end.
// The volumes are the cost the steps and the image size do not touch (on an
// M2 the light volumes took 10 ms a solve at full size, 3 to 4 ms at half),
// so the lower levels also solve them every second or third frame: the
// cloud moves by a few centimetres between frames.
export const cloudLevels:readonly CloudLevel[]=[
  {scale:4,steps:512,bake:2,light:1,every:1},
  {scale:4,steps:48,bake:2,light:1,every:1},
  {scale:4,steps:32,bake:2,light:1,every:2},
  {scale:6,steps:32,bake:2,light:1,every:2},
  {scale:6,steps:24,bake:1,light:.5,every:2},
  {scale:8,steps:24,bake:1,light:.5,every:3},
]
/** Where each tier starts and the lowest it may go. */
export const cloudTiers={high:0,low:3,phone:4}
/** The frame budget: a 60 Hz display, which faster displays are held to as well. */
export const frameTarget=1000/60
/** A frame longer than this share of the budget missed its refresh. */
export const missShare=1.2
const window_=20                 // frames judged together, a third of a second at 60 Hz
const farOver=2                  // a median beyond this share of the target: two levels at once
const calmMisses=2               // at most this many missed frames in a window counts as fitting
const tolerance=.25              // ms: a frame at the refresh reads a little either side of it
const patience=2000,longest=64000 // ms of fitting frames before a level is given back; doubled by each failed try
const stall=250                  // ms: longer is the page stalled (a tab switch, a compile), not the cloud
// The GPU-time fallback, as before (lab/cloud.ts govern): over the target goes down, far under comes back.
const relaxShare=.55,relaxFrames=30,gpuWindow=7
const unmeasured=.5              // ms: a GPU time under this is a promise that settled early, not a frame
const median=(x:readonly number[])=>[...x].sort((a,b)=>a-b)[x.length>>1]
export class CloudGovernor{
  level=0
  /** Median frame interval of the last window, ms, and how many frames of it missed. */
  median=0
  missed=0
  /** Median GPU time of a frame by wall clock, ms (0 where it cannot be measured). */
  gpu=0
  /** Level changes since start, for checks. */
  changes=0
  private readonly recent:number[]=[]
  private readonly gpuRecent:number[]=[]
  // In an adaptive launch, two missed refreshes in every twenty frames
  // can keep the picture at 54 fps while the median still reads 60.
  watchMisses=false
  private underLoad=0
  private calm=0
  private gpuCalm=0
  private wait=patience
  private trying=false
  private intervals=0              // frame intervals reported since the last GPU time
  constructor(public floor=0,public target=frameTarget){this.level=floor}
  private set(level:number){
    level=Math.max(this.floor,Math.min(cloudLevels.length-1,level))
    if(level===this.level)return
    this.level=level;this.changes++
    // Frames drawn at the old level say nothing about the new one.
    this.recent.length=0;this.gpuRecent.length=0;this.underLoad=0;this.calm=0;this.gpuCalm=0
  }
  /** Report the interval since the last frame, ms, while the cloud was in view in both. */
  frame(ms:number){
    this.intervals++
    if(!(ms>0&&ms<stall))return this.level
    this.recent.push(ms)
    if(this.recent.length>window_)this.recent.shift()
    if(this.recent.length<window_)return this.level
    const limit=missShare*this.target
    this.median=median(this.recent)
    this.missed=this.recent.filter(x=>x>limit).length
    // Require a full extra window to exclude an isolated pair of slow frames.
    this.underLoad=this.watchMisses&&this.missed>=calmMisses?this.underLoad+1:0
    // A level given back must fit, not merely miss less than most frames.
    if(this.underLoad>=window_||this.median>limit||this.trying&&this.median>this.target+tolerance){
      // A level given back that cannot be held: wait twice as long before the next try.
      if(this.trying)this.wait=Math.min(longest,this.wait*2)
      this.trying=false
      this.set(this.level+(this.median>farOver*this.target?2:1))
      return this.level
    }else if(!this.underLoad&&this.missed<=calmMisses&&this.median<=this.target+tolerance){
      this.calm+=ms
      // Plenty of room by the GPU's own measure, where there is one: no need to wait long.
      const wait=this.gpu>0&&this.gpu<relaxShare*this.target?patience:this.wait
      if(this.calm>=wait){
        // The last try held: the next may come sooner.
        if(this.trying){this.trying=false;this.wait=Math.max(patience,this.wait/2)}
        else if(this.level>this.floor){this.trying=true;this.set(this.level-1)}
        this.calm=0
      }
    }else this.calm=0
    return this.level
  }
  /** Report a frame's GPU time in ms. Steers the level only when no frame intervals come in. */
  report(ms:number){
    const fallback=this.intervals===0
    this.intervals=0
    if(!(ms<stall))return this.level
    this.gpuRecent.push(ms)
    if(this.gpuRecent.length>gpuWindow)this.gpuRecent.shift()
    if(this.gpuRecent.length<gpuWindow)return this.level
    const m=median(this.gpuRecent)
    this.gpu=m>=unmeasured?m:0
    if(!fallback||!this.gpu)return this.level
    if(m>this.target)this.set(this.level+(m>farOver*this.target?3:m>1.25*this.target?2:1))
    else if(m<relaxShare*this.target){if(++this.gpuCalm>=relaxFrames)this.set(this.level-1)}
    else this.gpuCalm=0
    return this.level
  }
  /** The lowest level allowed (a phone, or the player's quality setting). The
   * level goes down to it at once, and does not come up by itself. */
  limit(floor:number){
    if(floor===this.floor)return
    this.floor=floor
    this.recent.length=0;this.gpuRecent.length=0;this.underLoad=0;this.calm=0;this.gpuCalm=0
    if(this.level<floor){this.level=floor;this.changes++}
  }
  /** Start again from a level. */
  reset(level:number){
    this.floor=Math.min(this.floor,level);this.level=level
    this.recent.length=0;this.gpuRecent.length=0;this.underLoad=0;this.calm=0;this.gpuCalm=0;this.wait=patience;this.trying=false
  }
  get settings(){return cloudLevels[this.level]}
}
