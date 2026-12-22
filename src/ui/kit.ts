import {trial} from '../flight/trueClock.ts'
import type {CabinHelp} from './cabinGuide.ts'
import {discardPractice} from './practiceStore.ts'
import { User, Hand, Ruler, GraduationCap, Sun, ZoomIn, ZoomOut, Volume2, VolumeX, Settings, Maximize, Minimize, Rocket, Pause, Play, BookOpen, Layers3, Orbit, Flag, Check, ChevronDown, ChevronRight, ChevronLeft, ChevronsRight, ArrowRight, X, RotateCcw, House, Camera, Gauge, SlidersHorizontal, ListChecks, FastForward, Rewind, Menu, SkipForward, ArrowUp, ArrowDown, ArrowLeft, Search, Headphones, Radio, TriangleAlert, MousePointer2, CircleHelp, Footprints, MapPin, Moon, Earth, Clock, Signal, Crosshair, CircleCheck, AudioLines, Scan, PanelTop, BatteryCharging, Zap, Disc, Satellite, Eye, EyeOff, Projector, Keyboard, Move, ScrollText, Link, Grid3X3, RotateCw, Download, Plus, Minus, type IconNode } from 'lucide'
import {signedGET} from '../flight/missionTime.ts'
import {trainingPoint} from '../flight/mission.ts'
import {chapters,type Difficulty,type Phase} from '../flight/state.ts'
import {packSave,unpackSave,type Save} from '../flight/snapshot.ts'
export type {FlightPoint,Save} from '../flight/snapshot.ts'
import {baseUrl} from '../gpu/geometry.ts'
import flags from '../data/flags.json'
export const icons={User,Hand,Ruler,GraduationCap,Sun,ZoomIn,ZoomOut,Volume2,VolumeX,Settings,Maximize,Minimize,Rocket,Pause,Play,BookOpen,Layers3,Orbit,Flag,Check,ChevronDown,ChevronRight,ChevronLeft,ChevronsRight,ArrowRight,X,RotateCcw,House,Camera,Gauge,SlidersHorizontal,ListChecks,FastForward,Rewind,Menu,SkipForward,ArrowUp,ArrowDown,ArrowLeft,Search,Headphones,Radio,TriangleAlert,MousePointer2,CircleHelp,Footprints,MapPin,Moon,Earth,Clock,Signal,Crosshair,CircleCheck,AudioLines,Scan,PanelTop,BatteryCharging,Zap,Disc,Satellite,Eye,EyeOff,Projector,Keyboard,Move,ScrollText,Link,Grid3X3,RotateCw,Download,Plus,Minus}
export type Icon=keyof typeof icons
export function icon(name:Icon,size=20,style=''){
  const children=(icons[name] as IconNode).map(([tag,attrs])=>'<'+tag+' '+Object.entries(attrs).map(([k,v])=>k+'="'+v+'"').join(' ')+'/>').join('')
  return '<svg viewBox="0 0 24 24" width="'+size+'" height="'+size+'" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="ico '+style+'">'+children+'</svg>'
}
export function tool(action:string,label:string,name:Icon,size=19,cls=''){
  return '<button class="tool '+cls+'" data-do="'+action+'" title="'+label+'" aria-label="'+label+'">'+icon(name,size)+'</button>'
}
export const modes=['easy','medium','hard'] as Difficulty[]
export const levels={easy:'Easy',medium:'Medium',hard:'Hard'}
export const hints={easy:'Guided flight with automated assists.',medium:'Manual timing with crew tips and guardrails.',hard:'Manual flight. Ask for help with ?.'}
export const two=(v:number)=>String(Math.floor(v)).padStart(2,'0')
export function met(t:number,sign=true) {
  const text=signedGET(t)
  return sign?text:text.slice(2)
}
export function duration(t:number){
  const n=Math.ceil(Math.max(0,t))
  return n>=3600?two(n/3600)+':'+two(n%3600/60)+':'+two(n%60):two(n/60)+':'+two(n%60)
}
export {esc} from './html.ts'
export const flagName=(code:string)=>flags.find(f=>f.code===code)?.name??'United States'
export const flagImage=(code:string,lazy=false)=>'<img alt="" class="flag-image" '+(lazy?'loading="lazy" ':'')+'src="'+baseUrl+'flags/'+code+'.png">'
export const app=document.querySelector<HTMLElement>('#app')!
export const overlay=document.querySelector<HTMLElement>('#overlay')!
export const canvas=document.querySelector<HTMLCanvasElement>('#viewport')!
export const $=<T extends HTMLElement=HTMLElement>(selector:string)=>document.querySelector<T>(selector)!
export const put=(el:HTMLElement|undefined|null,value:string)=>{if(el&&el.textContent!==value)el.textContent=value}
export const markup=(el:HTMLElement|undefined|null,value:string)=>{if(el&&el.dataset.markup!==value){el.innerHTML=value;el.dataset.markup=value}}
export function load<T>(key:string,fallback:T):T{
  try{return JSON.parse(localStorage.getItem('apollo11:'+key)??'null')??fallback}catch{return fallback}
}
export function store(key:string,value:unknown){
  try{if(value===null)localStorage.removeItem('apollo11:'+key);else localStorage.setItem('apollo11:'+key,JSON.stringify(value))}catch{ /* session-only in private browsers */ }
}
// Default music levels of earlier versions, by version. Raise the version
// whenever the default changes.
const oldMusic:Record<number,number>={1:.42,2:.252,3:.1764,4:.33}
const defaultMusic=.09,mixVersion=5
// Cabin and suit sound starts off until the owner has listened to it.
export const defaultAmbience=.3
export const defaults=()=>({level:'easy' as Difficulty,flag:'us',cabinControls:false,cabinSkill:0,cabinHelp:'Automatic' as CabinHelp,voice:'auto',autoPlay:false,flightBriefing:true,walkBriefing:true,music:true,musicVolume:defaultMusic,volume:.77,audio:true,radio:true,authentic:true,generated:true,jumpLaugh:false,realisticSound:true,ambience:false,ambienceVolume:defaultAmbience,keys:true,tones:true,mixVersion,captions:true,presentCaptions:false,quality:'auto',shake:true,sensitivity:1,fps:false,learn:false,technical:false,
  // The player has dragged the picture once, so "Drag to look around" has done its job.
  looked:false,
  // The pointer at the Learn button has been seen, or Learn opened (learnHint.ts).
  learnHint:false})
export type Prefs=ReturnType<typeof defaults>
const storedPrefs=load<Partial<Prefs>>('settings',{})
export const prefs:Prefs={...defaults(),...storedPrefs}
// Prior versions wrote all defaults to disk. Only migrate an exact old
// default. Once the current version is saved, any slider setting is a
// user choice.
const storedMix=storedPrefs.mixVersion??1
if(storedMix<mixVersion){
  if(storedPrefs.musicVolume===oldMusic[storedMix])prefs.musicVolume=defaultMusic
  // Mixed voice choices and a manually selected accent are intentional.
  if(storedMix<3&&storedPrefs.authentic===false&&storedPrefs.generated===false&&prefs.voice==='auto'){
    prefs.authentic=true;prefs.generated=true
  }
  prefs.mixVersion=mixVersion
}
export const percent=(n:number)=>Number((100*n).toFixed(1))+'%'
export const settingsChanged=()=>store('settings',prefs)
const flightKey='apollo11:flight.v1'
let durableSession:string|undefined
let inTab:string|null|undefined
export function saveFlight(save:Save|null){
  const serialized=save&&JSON.stringify(packSave(save))
  try{
    if(serialized===null)localStorage.removeItem(flightKey)
    else localStorage.setItem(flightKey,serialized)
    inTab=undefined
    if(durableSession&&durableSession!==save?.session)void discardPractice(durableSession)
    durableSession=save?.session
  }catch{
    // Preserve the last durable checkpoint and make the newer one
    // available from Resume in the current tab while the disk is full.
    inTab=serialized
  }
  document.documentElement.classList.toggle('tab-save',!!inTab)
}
export function resumeFlight():Save|null{
  try{
    const encoded=inTab===undefined?localStorage.getItem(flightKey):inTab
    const saved=encoded?unpackSave(JSON.parse(encoded)):null
    if(inTab===undefined)durableSession=saved?.session
    return saved
  }catch{return null}
}
const point=new URLSearchParams(location.search).get('eva')
export let fieldStart=trainingPoint(point)
const query=new URLSearchParams(location.search)
const checkpoint=query.get('chapter')
const level=query.get('level')
if(level==='easy'||level==='medium'||level==='hard')prefs.level=level
// The bulk sample on one clock, for comparison (docs/decisions.md, 13).
trial.on=query.get('clock')==='1'
if(query.has('cabin'))prefs.cabinControls=query.get('cabin')==='1'
const checkpoints:readonly Phase[]=[...chapters.map(c=>c[0]),'outward','inward','mains','drogue','splash']
export let selected:Phase=fieldStart?'eva':checkpoints.find(p=>p===checkpoint)??'arm'
export function selectChapter(p:Phase,field:typeof fieldStart=null){selected=p;fieldStart=field}
export const learnTool=()=>'<button class="tool learn-tool" data-do="learn" title="Learn about this scene (K)" aria-label="Learn about this scene (K)" aria-keyshortcuts="K">'+icon('GraduationCap',21)+'<span>Learn</span></button>'
export const tools=()=>learnTool()+tool('sound','Sound settings',prefs.audio&&prefs.volume?'Volume2':'VolumeX')+tool('settings','Settings','Settings')+(document.fullscreenEnabled?tool('fullscreen',document.fullscreenElement?'Exit full screen':'Full screen',document.fullscreenElement?'Minimize':'Maximize'):'')
