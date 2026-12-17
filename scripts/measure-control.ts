// How often control changes hands in a whole flight, without graphics.
// node --import tsx scripts/measure-control.ts [easy|medium|hard]
// Each frame does what main.ts does: the leash reads the director's tension,
// control.ts decides who has control, and the mission waits while it holds.
// Players: idle does nothing; esc gives every job back at once; flies does each
// of his own steps as the crew would and ignores offers; takes also takes them
// and then misses the moment, so the crew covers it; watch is Auto play.
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {crewCommand} from '../src/flight/checklist.ts'
import {timed} from '../src/flight/handsOn.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {neutral,type Difficulty} from '../src/flight/state.ts'
import {Leash} from '../src/world/leash.ts'
import {Control} from '../src/ui/control.ts'
setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)
const level=(process.argv[2]??'easy') as Difficulty
const frame=1/30,short=5,limit=3*3600 // s of wall time
type Player='idle'|'esc'|'flies'|'takes'|'watch'
function fly(player:Player){
  const m=Mission.start('arm',level),leash=new Leash(),control=new Control()
  m.setAutoPlay(player==='watch')
  let wall=0,since=0,changes=0,under=0,last='',stalled=0
  const time={key:0,quiet:0,free:0,task:0}
  while(m.s.phase!=='complete'&&!m.s.failure&&wall<limit){
    leash.update([],m.s,frame,m.speedFactor,false)
    const before=control.step
    const owner=control.cue.owner
    // This player's own step: what the crew would do, done by the player.
    const mine=player!=='idle'&&player!=='esc'&&player!=='watch'&&!m.autoPlay&&(owner==='player'||owner==='offer'&&player==='takes')
    const cue=control.update(m,leash.tension,frame,mine,leash.until)
    if(player==='esc'&&(cue.step==='given'||cue.step==='yours')&&control.cede(m))m.setAutoPlay(true)
    if(!control.ceded&&m.autoPlay&&player!=='watch')m.setAutoPlay(false)
    if(mine&&owner==='offer'){if(m.s.phase==='final')m.s.descent.pilot=true;else m.proceed()}
    else if(mine&&!timed(m.s))crewCommand(m)
    time[cue.mode]+=frame
    const who=cue.yours?'yours':'crew'
    if(who!==last){if(process.env.LOG)console.log(player,(wall/60).toFixed(2),m.s.phase,cue.label,'|',cue.line)
      if(last){changes++;if(wall-since<short)under++}last=who;since=wall}
    const t=m.s.time
    if(!cue.holding)m.advance(frame,neutral())
    stalled=m.s.time===t&&before===control.step?stalled+frame:0
    if(player==='idle'&&stalled>600)break
    wall+=frame
  }
  const watching=(time.key+time.quiet)/wall
  return {player,end:m.s.phase,failure:m.s.failure||undefined,minutes:+(wall/60).toFixed(1),changes,under5s:under,
    watching:+watching.toFixed(3),...Object.fromEntries(Object.entries(time).map(([k,v])=>[k,+(v/wall).toFixed(3)]))}
}
for(const p of (process.argv[3]??'idle,esc,flies,takes,watch').split(',') as Player[])console.log(JSON.stringify(fly(p)))
