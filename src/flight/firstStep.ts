import {padStep} from './bootSoil.ts'
import {firstPad,dropAt,exitCrawl,topRung} from './ladder.ts'
import {clamp,smooth,smoother} from './math.ts'
import type {State} from './state.ts'
import type {Callout} from './pilot.ts'
import {footWidth} from './locomotion.ts'

// Apollo Lunar Surface Journal 109:16:34–109:25:30. The two checks
// are interactive holds. Shorten the camera setup and conversation,
// while preserving the six seconds from firm contact to the transmission.
// Start the approach to the porch as the pilot helps line up the PLSS.
export const porchTime=393394
export const pullAt=topRung+1.79
export const deployedAt=topRung+5.57
export const mesaPause=6.75
export const resumeAt=topRung+mesaPause
export const padAt=firstPad+mesaPause
export function stepTime(t:number){return t-clamp(t-topRung,0,mesaPause)}
export const testAt=padAt+6.4
export const leftAt=testAt+5
export const lineAt=leftAt+6
export const rightAt=lineAt+6.65
// 109:25:30. "Neil lets go of the ladder for the first time", then
// "turns to his right and faces the spacecraft", "gets both hands on parts
// of the spacecraft and appears to do some slight knee bends", lets go
// and backs away. He was moving about freely by 109:25:46.
export const freeAt=rightAt+1.25
export const bothAt=freeAt+1.25
export const offAt=bothAt+3.2
export const footSite=4.962
export const facingEagle=-Math.PI/2
export const printDuration=5.6
export const firstClearance=.71
// The walk adapter backs clear on planted boots before handing over.
export const firstView=(s:State)=>{
  const a=s.astronaut
  return a.firstPrint&&a.ladder>=1&&!a.done&&!a.work&&a.printAt>=0&&s.age<a.printAt+printDuration
}

// ALSJ 109:18:51 offer, 109:18:53 acceptance, on the porch by
// 109:19:16. The drop itself is not timed in the recording.
export const bagOffer=8.223,bagTaken=8.753,bagRelease=9.811
const exitEvents=[
  [bagOffer,393531],[bagTaken,393533],
  [exitCrawl,393556], // 109:19:16, on the porch
  [pullAt,393669], // 109:21:09, announces the pull
  [deployedAt,393678], // 109:21:18, down and confirmed
  [resumeAt,393768], // 109:22:48, resume descent
  [padAt,393777] // estimated, first return check reported 109:22:59
]
export function initialClock(t:number){
  let x=0,y=porchTime
  for(const [end,get] of exitEvents){
    if(t<end)return y+(get-y)*(t-x)/(end-x)
    x=end;y=get
  }
  if(t<testAt)return y+(t-padAt)+(393852-y-6.4)*smooth(padAt+2,testAt,t)
  return 393852+(t-testAt)
}
export function egress(s:State,dt:number,call:Callout){
  const a=s.astronaut,last=a.exitTime
  const stop=last<padAt?padAt:last<testAt?testAt:offAt
  let t=clamp(last+dt,0,stop)
  // Converting a GET seek back to elapsed animation seconds can land
  // a few ulps before a contact. Fire on the intended frame.
  for(const at of [padAt,testAt,leftAt,lineAt,rightAt,offAt]){
    if(Math.abs(t-at)<1e-8){t=at;break}
  }
  a.exitTime=t
  a.ladder=t/offAt
  if(t===stop&&stop!==offAt)s.hold=true
  // Houston saw him on the ladder once the TV came on and he resumed the descent.
  if(last<resumeAt&&t>=resumeAt)call('eva')
  if(last<padAt+1.84&&t>=padAt+1.84)call('backUp')
  if(last===testAt&&t>last)call('stepOff')
  if(last<leftAt&&t>=leftAt){
    a.firstPrint=true
    a.prints.push(firstContact(s,1,s.age-t+leftAt))
  }
  if(last<lineAt&&t>=lineAt)call('smallStep')
  if(last<rightAt&&t>=rightAt){
    a.prints.push(firstContact(s,-1,s.age-t+rightAt))
    call('firstDust')
  }
  if(t===offAt){
    a.x=footSite;a.z=0;a.heading=facingEagle
    a.printAt=s.age+firstClearance
    a.landedAgo=1
  }
}
function firstContact(s:State,k:number,time:number){
  // Positive local X is the wearer's left when facing local +Z.
  const goal={x:footSite,z:k*footWidth}
  const duration=k===1 ? leftAt-testAt-.62 : 1.97
  const contact=padStep(goal,k,time,duration,false,s.descent.impact?.sink)
  return {...goal,yaw:facingEagle+.075*k,foot:k,crew:0,time,impact:k===1?.74:.59,contact}
}
// Seconds the line about the first picture stays up once he climbs on.
const tvNote=3
export function egressGuide(s:State):[string,string,boolean?]{
  const t=s.astronaut.exitTime
  if(t<padAt){
    const prompt=t>bagOffer-.35&&t<bagTaken?'The pilot passes the rubbish bag through the hatch.':
      t>=bagTaken&&t<bagRelease+.65?'The commander drops the bag over the rail.':
      t<exitCrawl?'Back through the hatch. Keep your pack below the frame.':
      t<topRung?'Step onto the top rung. Keep one hand on the rail.':
      t<pullAt+.65?'Pull the D-ring. The equipment bay swings down with the TV camera.':
      t<deployedAt?'Check the equipment bay has swung down clear of the ladder.':
      // ALSJ 109:21:42 Houston asks Buzz to verify the TV circuit breaker
      // in, 109:21:54 he confirms, 109:22:06 Houston has a picture.
      t<resumeAt+tvNote?'Buzz closes the TV circuit breaker. Houston sees the ladder on television.':
      stepTime(t)<dropAt-.6?'Keep a hand on the rail and feel for each tread.':'Drop from the last rung onto the footpad.'
    return [s.hold?'Continue down':'Pause on ladder',prompt]
  }
  if(t===padAt)return ['Test the bottom rung','Jump back up to check you can get aboard again.']
  if(t<testAt)return ['','Back to the pad. Check your footing.']
  if(t===testAt)return ['Take the first step','Keep your right hand on the ladder. Lower your left boot.']
  if(t<leftAt)return ['','Reaching past the rim of the footpad.']
  if(t<rightAt)return ['','']
  if(t<freeAt)return ['','Check your balance before releasing the ladder.']
  return ['','Face Eagle, both hands on the ladder. Try a few knee bends.']
}
export function firstFocus(s:State){
  const t=s.astronaut.printAt<0?-1:s.age-s.astronaut.printAt
  return smoother(0,1.91,t)*(1-smoother(3.67,printDuration,t))
}
