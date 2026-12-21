// AGC erasable memory. Octal addresses in the listings refer to a
// 256-word window. A double precision value has two signed 14-bit parts.
export const bank=(n:number,offset:number)=>n*256+(offset&255)
export function put(words:number[],start:number,data:number[],scale:number){
  for(const number of data){
    const mag=Math.round(Math.abs(number)*2**(28-scale))
    if(!Number.isFinite(mag)||mag>=2**28)throw Error('Guidance computer input outside scale')
    const negative=number<0?32767:0
    words[start++]=(mag>>14)^negative
    words[start++]=(mag&16383)^negative
  }
}
