// What the Director shows, and how fast, follows from what kind of thing is
// happening. Something new gets real time. Of a repeated job we see the first
// two and the last. The rest is played fast (docs/decisions.md, 13).
export type Kind='first'|'mishap'|'event'|'work'|'repeat'|'travel'|'wait'
export type Who='commander'|'pilot'|'both'
export type Activity={from:number,to:number,who:Who,kind:Kind,what:string
  /** For a repeat: which one this is, from 0, and how many there are. */
  nth?:number,of?:number}
export type Framing='task'|'wide'|'pair'|'pilot'
export type Shot={from:number,framing:Framing,rate:number,why:string}

const shownAtStart=2
const speeds:Record<Kind,number>={first:1,mishap:1,event:1,work:3,repeat:20,travel:8,wait:20}
export const speedOf=(a:Activity)=>
  a.kind==='repeat'&&(a.nth!<shownAtStart||a.nth===a.of!-1)?1:speeds[a.kind]
/** Above this speed hands and tools cannot be followed: stand back. */
const standBack=6
const framingOf=(a:Activity):Framing=>
  speedOf(a)>=standBack?'wide':a.who==='both'?'pair':a.who==='pilot'?'pilot':'task'
/** Flying out and back for less screen time than this only makes the picture restless. */
const worthMoving=4.5 // s
/** The shots for a set of activities that may overlap. The most novel one has the picture. */
export function direct(activities:readonly Activity[]):Shot[]{
  const edges=[...new Set(activities.flatMap(a=>[a.from,a.to]))].sort((a,b)=>a-b)
  const cuts:(Shot&{to:number})[]=[]
  for(let i=0;i+1<edges.length;i++){
    const t=(edges[i]+edges[i+1])/2
    // Between two equally new things, the one that has just begun.
    const top=activities.filter(a=>a.from<=t&&t<a.to).sort((a,b)=>speedOf(a)-speedOf(b)||b.from-a.from)[0]
    if(!top)throw Error('Nothing is happening at '+t+' s')
    const shot={from:edges[i],to:edges[i+1],framing:framingOf(top),rate:speedOf(top),why:top.what},last=cuts.at(-1)
    // A run of repeats is one shot, whichever repeat it is.
    if(last&&last.framing===shot.framing&&last.rate===shot.rate&&(last.why===shot.why||shot.rate>=standBack))last.to=shot.to
    else cuts.push(shot)
  }
  cuts.forEach((c,i)=>{
    const before=cuts[i-1]
    if(before&&c.rate>1&&(c.to-c.from)/c.rate<worthMoving&&i+1<cuts.length)c.framing=before.framing
  })
  return cuts.map(({to,...shot})=>shot)
}
