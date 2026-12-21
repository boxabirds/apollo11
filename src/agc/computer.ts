import {BlockII,cyclesPerSecond,type Core} from './blockII.ts'
import {display,keyDown,keyUp,type Key} from './dsky.ts'
import {program,type Craft} from './programs.ts'

export interface Computer{
  craft:Craft
  core:Core
  fraction:number
  queue:Key[]
  pressed?:Key
  release:number
  next:number
}
const processors=new WeakMap<Core,BlockII>()
export function processor(c:Computer){
  let cpu=processors.get(c.core)
  if(!cpu){
    cpu=new BlockII(program(c.craft),c.core)
    processors.set(c.core,cpu)
  }
  return cpu
}
export const readDisplay=(c:Computer)=>display(processor(c))
/** NOUT counts DSPTAB words still waiting to go out to the relays.
 * Both flight programs put this counter at the same erasable address. */
export function displayReady(c:Computer){
  const n=c.core.ram[0o1016]
  return n===0||n===0o77777
}
export function computer(craft:Craft):Computer{
  const cpu=new BlockII(program(craft))
  processors.set(cpu.core,cpu)
  return {craft,core:cpu.core,fraction:0,queue:[],release:0,next:0}
}

// A keystroke is an interrupt, not a string pushed into a program.
// Space queued key presses so fast typing cannot overwrite a waiting key.
// PRO is sampled on a clock interrupt. Its contact stays closed longer.
function press(c:Computer,key:Key){
  const cpu=processor(c)
  keyDown(cpu,key)
  c.pressed=key
  c.release=cpu.cycles+Math.round((key==='PRO'?.18:.055)*cyclesPerSecond)
  c.next=c.release+Math.round(.05*cyclesPerSecond)
}
export function key(c:Computer,k:Key){
  if(!c.queue.length&&c.core.cycles>=c.next)press(c,k)
  else if(c.queue.length<24)c.queue.push(k)
  else return false
  return true
}
export function advanceComputer(c:Computer,dt:number){
  const cpu=processor(c)
  const budget=dt*cyclesPerSecond+c.fraction
  const end=cpu.cycles+Math.floor(budget)
  c.fraction=budget-Math.floor(budget)
  while(cpu.cycles<end){
    if(c.pressed&&cpu.cycles>=c.release){
      keyUp(cpu,c.pressed)
      c.pressed=undefined
    }
    if(c.queue.length&&cpu.cycles>=c.next)press(c,c.queue.shift()!)
    const until=c.pressed?c.release:c.queue.length?c.next:end
    cpu.run(Math.min(end,until)-cpu.cycles)
  }
}
/** Crew entries use the same key contacts and instruction stream. */
export function enter(c:Computer,sequence:Key[]){
  for(const k of sequence){key(c,k);advanceComputer(c,.3)}
}
export function startComputer(craft:Craft){
  const c=computer(craft)
  advanceComputer(c,2)
  // The uninitialised phase table produces a normal cold-start alarm.
  // Acknowledge it and bring up the idle program.
  enter(c,['RSET','VERB','3','7','ENTR','0','0','ENTR'])
  advanceComputer(c,1)
  return c
}
