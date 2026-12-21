import comanche from './Comanche055.json' with {type:'json'}
import luminary from './Luminary099.json' with {type:'json'}

// Read-only core rope memory. Octal listings and provenance in
// scripts/agc-programs.mjs. There are 36 banks of 1,024 15-bit words.
export type Craft='cm'|'lm'
const images:Partial<Record<Craft,Uint16Array>>={}
export function program(craft:Craft){
  const saved=images[craft]
  if(saved)return saved
  const words=new Uint16Array(36*1024)
  let k=0
  for(const bank of (craft==='cm'?comanche:luminary).banks){
    const data=atob(bank)
    for(let j=0;j<data.length;j+=2)words[k++]=(data.charCodeAt(j)<<8)|data.charCodeAt(j+1)
  }
  images[craft]=words
  return words
}
