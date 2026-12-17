import archive from '../data/archive.json'
import pack from '../data/guidance.json'
import radio from '../data/radio.json'
import type {Line,RadioEntry} from '../flight/state.ts'
import {clip} from './voices.ts'
import {variantFile,variantsOf} from './variants.ts'
import {isUplink} from './quindar.ts'

type Mode='archive'|'guidance'|'game'|'caption'
export type Recording=keyof typeof archive
type Preferences={voice:string,authentic:boolean,generated:boolean,jumpLaugh?:boolean}
const guidance=new Set<string>(pack)
const ground=new Set(['Houston','Recovery','Launch','McCandless','Duke','Evans','Hornet','Public affairs','Nixon'])
// Ground voices that reach the crew without the keyed ground-loop tones.
const patched=new Set(['Public affairs','Hornet','Nixon'])

const reactions={woo:'Woo!',chuckle:'[Chuckles]',whoa:'Whoa!'}
type Reaction='laugh'|keyof typeof reactions

export interface Transmission{
  reaction?:Reaction
  line:Line
  role:string
  words:string
  mode:Mode
  remote:boolean
  tones:boolean
  file?:string
  tape?:Recording
  /** Which wording of a call with several (variants.ts), when not the first. */
  variant?:number
}
export function source(key:Recording){
  const {reel,start,end,met}=archive[key]
  const folder=reel.startsWith('a11a')?'alsj/a11/':'afj/ap11fj/audio/'
  return {met,url:'https://www.apollojournals.org/'+folder+reel+'.mp3#t='+start+','+end}
}
export function original(tape:Recording,line:Line):Transmission {
  const {voice:role,words}=archive[tape]
  const remote=ground.has(role)
  return {line,role,words,...(tape==='jumpLaugh'?{reaction:'laugh' as const}:{}),mode:'archive',tape,remote,tones:remote&&!patched.has(role),file:'radio/archive/'+tape+'.mp3'}
}
/** `variant`: which wording of the call (variants.ts), picked by the mixer. */
export function selectCall(line:Line,flag:string,p:Preferences,variant=0):Transmission {
  if(p.authentic&&Object.hasOwn(archive,line))return original(line as Recording,line)
  // A call with only a tape has no scripted line, in either kind of voice.
  if(!Object.hasOwn(radio,line))return {line,role:'',words:'',mode:'caption',remote:false,tones:false}
  const role=radio[line as keyof typeof radio][0]
  const n=variant>0&&variant<variantsOf(line).length?variant:0
  const words=variantsOf(line)[n],which=n?{variant:n}:{}
  const remote=ground.has(role),tones=isUplink(role)
  if(!p.authentic)return {line,role,words,mode:'game',remote,tones,file:variantFile(clip(line,flag,p.voice),n),...which}
  if(p.generated&&guidance.has(line)){
    return {line,role,words,mode:'guidance',remote,tones,file:variantFile('radio/guidance/'+line+'.mp3',n),...which}
  }
  // Never present an invented sentence as dialogue spoken in July 1969.
  return {line,role:'Guide',words,mode:'caption',remote,tones:false,...which}
}
function generatedReaction(id:keyof typeof reactions):Transmission{
  return {line:'jump',reaction:id,role:'CDR',words:reactions[id],mode:'guidance',remote:false,tones:false,
    file:'radio/reactions/ai-cdr-'+id+'.mp3'}
}
// The laugh was recorded at the hatch, not on a jump. Keep the reel's
// original time in the log, separately from the player's takeoff time.
// Jump two already has the pilot's line. Leave most later leaps quiet.
export function jumpReaction(jumps:number,p:Preferences):Transmission|undefined{
  if(!p.authentic)return
  // Off by default: the laugh belongs to the hatch exchange, not to a jump.
  if(jumps===1)return p.jumpLaugh?original('jumpLaugh','jump'):undefined
  if(!p.generated||jumps<3)return
  const n=jumps-3
  if(n%9===0)return generatedReaction('woo')
  if(n%9===2)return generatedReaction('chuckle')
  if(n%9===5)return generatedReaction('whoa')
}
export function originLabel(call:Transmission) {
  if(call.tape==='jumpLaugh')return 'Tape replay · '+call.role
  switch(call.mode){
    case 'archive':return 'Tape · '+call.role
    case 'guidance':return 'AI · '+call.role
    case 'game':return 'Simulated · '+call.role
    case 'caption':return 'Guide'
  }
}
// Ground elapsed time belongs to each historic transmission, even when
// the player reached the event early or skipped there from another chapter.
export function exchange(line:Line,flag:string,p:Preferences,variant=0):Transmission[]{
  const first=selectCall(line,flag,p,variant)
  if(line==='landed'&&p.authentic)return [first,original('base','base'),original('copyBase','base')]
  return [first]
}

/** Whether an entry belongs to the kind of voice now in use. */
export const audible=(entry:RadioEntry,authentic:boolean)=>!entry.only||(entry.only==='tape')===authentic

// Record the source at dispatch to the HUD. Skipping a coast, cutting a
// queued transmission or changing sound settings must not invent a tape.
// Store stable IDs only so replayed checkpoints carry no external URLs.
// The wording heard (variant) is kept so that the log shows the words that were said.
export type RadioDelivery=Pick<Transmission,'line'|'mode'|'tape'|'reaction'|'variant'>
export function noteDelivery(entry:RadioEntry,call:Transmission,seconds:number){
  const {line,tape,reaction,variant}=call
  // Reactions carry no instructions. A silent one is never a flight cue.
  if(reaction&&!(seconds>0))return
  const mode=seconds>0||tape?call.mode:'caption'
  const items=entry.delivered??=[]
  if(!items.some(i=>i.line===line&&i.tape===tape&&i.mode===mode&&i.reaction===reaction&&i.variant===variant))
    items.push({line,mode,tape,...(reaction?{reaction}:{}),...(variant?{variant}:{})})
}
export function logMessages(entry:RadioEntry):Transmission[]{
  // The other half of a split call. It was never heard on this flight.
  if(entry.only&&!entry.delivered?.length)return []
  // A flight reconstructed from a jump, or an older save with no source
  // metadata, retains its game cue without attribution to the archive.
  const list=entry.delivered?.length?entry.delivered:[{line:entry.line,mode:'caption' as const}]
  return list.map(({line,mode,tape,reaction,variant}:RadioDelivery)=>{
    if(mode==='guidance'&&reaction&&reaction!=='laugh'&&Object.hasOwn(reactions,reaction))return generatedReaction(reaction)
    if(tape&&mode==='archive'&&Object.hasOwn(archive,tape))return original(tape,line)
    if(!Object.hasOwn(radio,line))return {line,role:'',words:'',mode,remote:false,tones:false}
    const role=radio[line as keyof typeof radio][0],words=variantsOf(line)
    const n=variant&&variant<words.length?variant:0
    return {line,role,words:words[n],mode,remote:ground.has(role),tones:false,...(n?{variant:n}:{})}
  })
}
