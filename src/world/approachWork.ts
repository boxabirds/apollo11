import type {State} from '../flight/state.ts'
import {Mission} from '../flight/mission.ts'
import {rehearsal} from '../flight/rehearsal.ts'
import {job} from '../flight/jobs.ts'
import {deploymentElapsed} from '../flight/scienceSurvey.ts'

/** On entry between taking a grip and setting the load down, the
 * positions alone are ambiguous. Run the controller and contacts from
 * the preceding support. The archived state and the player's flight
 * are both read-only. No hand poses or velocities are recorded. */
export function* approach(s:State){
  const a=s.astronaut
  if(s.phase!=='eva'||a.work!==job.reflector||a.staging||!a.survey)return
  const t=a.workAt
  const start=t>3.58&&t<=6.05?3.33:t>6.05&&t<=10.18?5.52:t>10.18&&t<13.36?9.93:t>=13.36&&t<18.35?13.36:t>=18.35&&t<22.23?15.4:undefined
  if(start===undefined)return
  const clock=rehearsal()?.clock
  if(!clock)return
  const snapshot=clock.findLast(p=>p.phase==='eva'&&p.astronaut.work===a.work&&!p.astronaut.staging&&p.astronaut.workAt<=start)
  if(!snapshot||snapshot.descent.x!==s.descent.x||snapshot.descent.z!==s.descent.z)return
  const replay=new Mission('easy')
  const prior=replay.s=structuredClone(snapshot)
  const dt=1/60,end=deploymentElapsed(t)
  const shadow={...prior}
  for(let i=0;i<16*60;i++){
    const b=prior.astronaut
    const left=end-deploymentElapsed(b.workAt)
    if(b.work!==a.work||left<dt*.5)break
    if(b.workAt>=start){
      Object.assign(shadow,prior)
      shadow.age=s.age-left
      shadow.time=Math.min(prior.time,s.time)
      yield shadow
    }
    if(prior.hold)replay.act()
    replay.step(dt)
  }
}
