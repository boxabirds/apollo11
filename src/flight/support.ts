import {MOON_G} from './dynamics.ts'
import {clamp,mix,smooth,TAU} from './math.ts'
import {EVA_WALK} from './locomotion.ts'
import type {Stride,pacing} from './steps.ts'

/** Combined centre of mass of crew, suit and pack, measured above a
 * local horizontal bed. Reaction is the tick mean vertical force per kg.
 * This lives with the steps so a replay or camera change cannot add an
 * impulse. Saves predating support motion start at rest. */
export type SupportMotion={
  height:number,velocity:number,reaction:number,
  elapsed:number,period:number,flight:number,weight:number
  lean?:{x:number,z:number,turn:number,speed:number}
}
const resting=1.043
const initial=():SupportMotion=>({
  height:resting,velocity:0,reaction:MOON_G,elapsed:0,period:0,flight:0,weight:0
})

function trajectory(t:number,T:number,F:number,lift:number,speed:number){
  const run=smooth(.42,EVA_WALK,speed)
  const walk=smooth(.057,.38,speed)
  // Vault over the weight-bearing leg. Peak height is near the
  // middle of single support. Reaction never needs to pull the sole
  // down to the surface. T is the time between opposing footfalls.
  const w=TAU/T
  const phi=w*(t-.5*lift)
  const amplitude=MOON_G*walk*(.556+.154*run)/(w*w)
  const min=resting-walk*(.03+.023*run)
  const y=min+amplitude*(1+Math.cos(phi)),v=-amplitude*w*Math.sin(phi)
  const bound=smooth(.92,1.128,speed)
  if(!bound)return {y,v}
  // No support in flight. For stance, a half sine pulse whose
  // integral is g T replaces the lost vertical momentum in C=T-F.
  // Integrate that force twice. Value and slope match both ends.
  const level=.994+.014*smooth(.034,.17,F)
  const C=T-F,u=Math.min(C,t-F),c=Math.PI*u/C
  const arc=t<F?.5*t*(F-t):.5*u*(C-u)-T*C/TAU*Math.sin(c)
  const slope=t<F?.5*F-t:.5*(C-2*u-T*Math.cos(c))
  return {
    y:mix(y,level+MOON_G*arc,bound),
    v:mix(v,MOON_G*slope,bound)
  }
}

export function advanceSupport(g:Stride,p:ReturnType<typeof pacing>,dt:number){
  const m=g.vertical??=initial()
  // Distribute the measured horizontal impulse over the torso response
  // time. The boot planner still receives instantaneous ground velocity.
  // This state advances per contact tick, shared by visor and chase views.
  const lean=m.lean??={x:0,z:0,turn:0,speed:0}
  const aLo=1-Math.exp(-10.7*dt)
  lean.x+=aLo*(g.ax-lean.x)
  lean.z+=aLo*(g.az-lean.z)
  lean.turn+=aLo*(g.turn-lean.turn)
  lean.speed+=aLo*(Math.hypot(g.vx,g.vz)-lean.speed)
  if(!g.since){
    m.period=m.elapsed||p.period
    m.elapsed=0
    m.flight=0
  }
  const T=clamp(m.period||p.period,p.period*.82,p.period*1.11)
  if(g.flight>0){
    const [l,r]=g.pads
    m.flight=g.flight+Math.min((1-l.u)*l.time,(1-r.u)*r.time)
  }
  const F=Math.min(m.flight,T*.49)
  const n=Math.max(1,Math.ceil(dt*120)),h=dt/n
  let a=trajectory(m.elapsed,T,F,p.liftTime,p.speed)
  m.reaction=0
  for(let i=0;i<n;i++){
    const b=trajectory(m.elapsed+h,T,F,p.liftTime,p.speed)
    // Active control during support tracks a changing stride and
    // removes residual velocity at a stop. During flight, a = -g.
    const extra=16*16*(a.y-m.height)+32*(a.v-m.velocity)
    // Push only to a speed that can be arrested below full extension.
    const cap=Math.sqrt(2*MOON_G*Math.max(0,1.075-m.height))
    const max=Math.max(0,Math.min(4.75*MOON_G,MOON_G+(cap-m.velocity)/h))
    const force=g.flight?0:clamp(MOON_G+(b.v-a.v)/h+extra,0,max)
    m.reaction+=force/n
    const dv=h*(force-MOON_G)
    m.height+=h*(m.velocity+.5*dv)
    m.velocity+=dv
    m.elapsed+=h
    a=b
  }
  m.weight=mix(m.weight,smooth(.035,.368,p.speed),1-Math.exp(-dt*12))
  if(m.weight<1e-6&&p.speed<.035)m.weight=0
}
