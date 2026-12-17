// Validate a full set before replacing any of the working intercom.
import {copyFileSync,mkdirSync,statSync,readFileSync} from 'node:fs'
import {dirname} from 'node:path'
const lines=JSON.parse(readFileSync('src/data/radio.json','utf8'))
// Further wordings of a call (src/data/variants.json) are installed as line-2.mp3, line-3.mp3 and so on.
for(const [id,words] of Object.entries(JSON.parse(readFileSync('src/data/variants.json','utf8'))))
  words.slice(1).forEach((text,i)=>lines[id+'-'+(i+2)]=[lines[id][0],text])
const copies=[]
for(const [id,[who]] of Object.entries(lines)){
  const accents=who==='LMP'?['us','gb','ca','de','fr','es','it','nl','pt']:who==='CMP'?['us','gb']:['us']
  for(const accent of accents){
    const src='.source/takes/'+accent+'/'+id+'.mp3'
    const dest='public/assets/radio/'+(accent==='us'?'':accent+'/')+id+'.mp3'
    if(statSync(src).size<1200)throw Error('Short recording '+src)
    copies.push({src,dest})
  }
}
for(const {src,dest} of copies){
  mkdirSync(dirname(dest),{recursive:true});copyFileSync(src,dest)
}
console.log(copies.length+' dialogue takes installed')
