import {readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'

// Writes src/data/radioLengths.json: how long every radio recording lasts, for captions while the sound is off.
// Run after adding or changing a recording: node --import tsx scripts/radio-lengths.ts
const assets='public/assets/',folders=['radio/','radio/archive/','radio/guidance/','radio/reactions/']

/** Seconds of sound in an MPEG audio layer III file, from its frame headers. */
export function seconds(path:string){
  const b=readFileSync(path)
  let i=b.toString('latin1',0,3)==='ID3'?10+((b[6]&127)<<21|(b[7]&127)<<14|(b[8]&127)<<7|(b[9]&127)):0
  let samples=0,rate=0
  while(i+4<=b.length){
    const version=b[i+1]>>3&3,layer=b[i+1]>>1&3,bits=b[i+2]>>4,index=b[i+2]>>2&3
    if(b[i]!==0xff||(b[i+1]&0xe0)!==0xe0||layer!==1||version===1||!bits||bits===15||index===3){i++;continue}
    const one=version===3
    const kbps=(one?[0,32,40,48,56,64,80,96,112,128,160,192,224,256,320]:[0,8,16,24,32,40,48,56,64,80,96,112,128,144,160])[bits]
    rate=[[11025,12000,8000],[],[22050,24000,16000],[44100,48000,32000]][version][index]
    samples+=one?1152:576
    i+=Math.floor((one?144:72)*kbps*1000/rate)+(b[i+2]>>1&1)
  }
  return samples/rate
}
/** The length of every recording. An accent uses that of the American one with the same words. */
export const measure=()=>Object.fromEntries(folders.flatMap(folder=>readdirSync(assets+folder).filter(n=>n.endsWith('.mp3')).sort()
  .map(n=>[folder+n,+seconds(assets+folder+n).toFixed(2)])))
if(import.meta.url===pathToFileURL(process.argv[1]??'').href)
  writeFileSync('src/data/radioLengths.json','{\n'+Object.entries(measure()).map(([k,v])=>'  '+JSON.stringify(k)+': '+v).join(',\n')+'\n}\n')
