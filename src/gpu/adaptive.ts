// Tiny canvases quickly drop below the resolution of panel lettering.
// For automatic quality in the interactive cabin, retain up to 360k
// pixels. Larger targets and explicit quality settings stay unchanged.
export const panelScale=(scale:number,w:number,h:number)=>
  Math.max(scale,Math.min(1,Math.sqrt(360000/Math.max(1,w*h))))

const lowest=.58,step=.08
// Frames per second that count as too slow, and as having room to spare.
const slow=50,smooth=58
// Aim for every refresh over the first two scale steps. Below that, only
// the usual slow-frame threshold justifies losing more scene detail.
const launchFloor=1-2*step
// Seconds of smooth running before trying a sharper picture. A try that fails
// doubles the wait, or a slow machine would go up and down for ever and the
// whole picture would shimmer.
const patience=6,longest=600
/** Picture sharpness for the automatic setting, as a share of full size. */
export class AdaptiveScale{
  scale=1
  compactSky=false
  private steady=0
  private wait=patience
  private tried=false
  reset(){this.scale=1;this.compactSky=false;this.steady=0;this.wait=patience;this.tried=false}
  /** Report the frame rate of the last `seconds`. */
  update(rate:number,seconds:number,launch=false){
    // At launch a smaller weather image saves cloud rays without blurring
    // the rocket. Keep it through the climb so a good second cannot undo it.
    if(!launch)this.compactSky=false
    if(launch&&!this.compactSky&&rate<smooth){
      this.compactSky=true
      this.steady=0
      return this.scale
    }
    if(rate<slow||launch&&rate<smooth&&this.scale-step>=launchFloor){
      if(this.scale>lowest){
        if(this.tried)this.wait=Math.min(longest,this.wait*2)
        this.scale=Math.max(lowest,this.scale-step)
      }
      this.steady=0;this.tried=false
    }else if(rate>smooth&&this.scale<1){
      this.steady+=seconds
      if(this.steady>=this.wait){
        this.scale=Math.min(1,this.scale+step)
        this.steady=0;this.tried=true
      }
    }else this.steady=0
    return this.scale
  }
}
