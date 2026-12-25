import {Vector3} from 'three'

const quick=7 // per s, a spring without overshoot
/** The most it moves by itself, m/s. */
export const fastest=1.5
/** The way a rule holds the lens aside of the shot, after the operator. The rule may change its mind
 * from one picture to the next, but the lens has weight: it goes there without a jump. */
export class Aside{
  readonly off=new Vector3()
  readonly rate=new Vector3()
  set(goal:Vector3){this.off.copy(goal);this.rate.set(0,0,0)}
  /** Towards the goal for this many seconds. */
  toward(goal:Vector3,step:number){
    for(let k=0;k<3;k++){
      const to=goal.getComponent(k),y=this.off.getComponent(k)-to,v=this.rate.getComponent(k)
      const pull=(v+quick*y)*step,left=Math.exp(-quick*step)
      this.off.setComponent(k,to+(y+pull)*left)
      this.rate.setComponent(k,(v-quick*pull)*left)
    }
  }
  /** The goal no farther ahead than it can go in its stride. */
  reach(goal:Vector3){return goal.sub(this.off).clampLength(0,fastest/quick*2).add(this.off)}
}
