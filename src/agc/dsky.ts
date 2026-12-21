import {BlockII,cyclesPerSecond} from './blockII.ts'

/** The two spacecraft share the keypad wiring. PRO goes to a separate
 * discrete input. All other keys raise KEYRUPT1 on channel 015. */
export const keyCodes={
  '0':16,'1':1,'2':2,'3':3,'4':4,'5':5,'6':6,'7':7,'8':8,'9':9,
  VERB:17,RSET:18,'KEY REL':25,'+':26,'−':27,ENTR:28,CLR:30,NOUN:31,PRO:0
}
export type Key=keyof typeof keyCodes
export const keys=Object.keys(keyCodes) as Key[]
export const isKey=(v:string):v is Key=>Object.hasOwn(keyCodes,v)
export function keyDown(cpu:BlockII,key:Key){
  if(key==='PRO')cpu.input(0o32,cpu.channels[0o32]&~0o20000)
  else cpu.input(0o15,keyCodes[key])
}
export function keyUp(cpu:BlockII,key:Key){
  if(key==='PRO')cpu.input(0o32,cpu.channels[0o32]|0o20000)
}

const digits=Array<string>(32).fill(' ')
for(const [i,code] of [21,3,25,27,15,30,28,19,29,31].entries())digits[code]=String(i)
export type Panel={
  program:string,verb:string,noun:string,registers:string[],
  flash:boolean,hidden:boolean,lights:string[]
}
/** Decode the physical display relays. Blanks and leading zeros matter.
 * The ninth and tenth rows share one flash line. Keep their underlying
 * digits available to the trainer even in the dark half of the cycle. */
export function display(cpu:BlockII):Panel{
  const r=cpu.relays,ch=cpu.channels
  const pair=(n:number)=>digits[(r[n]>>5)&31]+digits[r[n]&31]
  const sign=(n:number)=>r[n-1]&1024?'−':r[n]&1024?'+':' '
  const data=pair(8).slice(1)+pair(7)+pair(6)+pair(5)+pair(4)+pair(3)+pair(2)+pair(1)
  const registers=[0,1,2].map(i=>sign([7,5,2][i])+data.slice(i*5,i*5+5))
  const lamps=r[12],flags=ch[0o11],test=!!(ch[0o13]&512)
  const lights:string[]=[]
  const show=(name:string,on:number)=>{if(on||test)lights.push(name)}
  show('COMP ACTY',flags&2)
  show('UPLINK ACTY',flags&4)
  show('TEMP',flags&8)
  show('KEY REL',flags&16)
  show('OPR ERR',flags&64)
  show('STBY',ch[0o13]&1024)
  // Channel 13 bit 10 also tests the hardware RESTART lamp. A software
  // executive recovery (1201/1202) alone does not drive this indicator.
  show('RESTART',0)
  show('NO ATT',lamps&8)
  show('GIMBAL LOCK',lamps&32)
  show('TRACKER',lamps&128)
  show('PROG',lamps&256)
  show('PRIO DISP',lamps&1)
  show('NO DAP',lamps&2)
  show('VEL',lamps&4)
  show('ALT',lamps&16)
  const flash=!!(flags&32)
  const hidden=flash&&Math.floor(cpu.cycles*2/cyclesPerSecond)%2===1
  return {program:pair(11),verb:pair(10),noun:pair(9),registers,flash,hidden,lights}
}
