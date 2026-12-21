// Cylindrically projected stencil and mission insignia atlas. Save the
// vector master alongside the other procedural build outputs.
import {writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
const star=(x,y,r)=>'<polygon fill="white" points="'+Array.from({length:10},(_,j)=>[x+Math.sin(.2*j*Math.PI)*r*(j%2?.39:1),y-Math.cos(.2*j*Math.PI)*r*(j%2?.39:1)].join(',')).join(' ')+'"/>'
function us(){
  let a='<rect width="512" height="512" fill="#fcfcf9"/>'
  for(let i=0;i<13;i+=2)a+='<rect y="'+i*512/13+'" width="512" height="'+512/13+'" fill="#b62320"/>'
  a+='<rect width="205" height="276" fill="#173376"/>'
  for(let i=0;i<9;i++)for(let j=0;j<(i%2?5:6);j++)a+=star((j+.5+.5*(i%2))*34.16,15.32+i*30.67,8.6)
  return a
}
function type(str,h,w,y=501,colour='#bf201c'){
  return '<text x="256" y="'+y+'" text-anchor="middle" fill="'+colour+'" font-family="Arial" font-size="'+h+'" font-weight="bold" transform="translate('+(256-256*w)+' 0) scale('+w+' 1)">'+str+'</text>'
}

let atlas='<svg xmlns="http://www.w3.org/2000/svg" width="2048" height="2048" viewBox="0 0 4096 4096">'
const items=['U','S','A','N','I','T','E','D'].map(s=>type(s,619,s==='I'?1.32:.96,478))
items.push(us(),type('UNITED',240,.53,232,'#16191a')+type('STATES',240,.53,477,'#16191a'),
  type('SA-506',270,.50,270,'#272629')+type('S-IC-6',206,.51,475,'#272629'),
  '<circle cx="256" cy="256" r="224" fill="#154591"/>'+Array.from({length:52},(_,i)=>star(256+Math.cos(i*19.5)*Math.sqrt(i)*28,256+Math.sin(i*19.5)*Math.sqrt(i)*28,i%3?3:7)).join('')+'<ellipse rx="230" ry="79" transform="translate(256 256) rotate(36)" stroke="white" stroke-width="6" fill="none"/>'+type('NASA',147,1,313,'white')+'<path d="M0 362 Q290 300 502 58 Q296 300 102 322" fill="#e03721"/>',
  type('39',640,.71,486,'#090b0e'),type('A',620,.95,483,'#090b0e'),type('EAGLE',256,.506,343,'#100f0e'),
  '<rect width="512" height="512" fill="#fafaf7"/><path d="M0 0H512V512H0Z" stroke="#151618" stroke-width="50" fill="none"/>'+type('APOLLO',159,.65,235,'#141213')+type('11',267,1.27,463,'#141213'))
for(const letter of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'){
  const width=letter==='W'?.756:letter==='M'?.818:letter==='I'?1.35:.973
  items.push(type(letter,601,width,479))
}
// Cloth name tape on a pressure suit (KSC-69PC-399, NASA 69-H-1131). The
// commander is the player's own character, so his tape carries his post.
const tape=name=>'<rect y="128" width="512" height="256" fill="#f1efe8"/><rect x="8" y="136" width="496" height="240" fill="none" stroke="#c9c5b8" stroke-width="6"/>'+type(name,190,Math.min(.82,3.4/name.length),322,'#1d1c20')
// Tiles 42 to 54 once held invented arm signs and PSIG dial legends that no
// photograph shows (realism audit L25, L32). They stay blank so that the
// later tiles keep their places. Tile 47 is a name tape, 49 an Eagle placard,
// 52 and 54 the magazine S labels and 53 the White Room clock face.
function sign(title,detail,bottom,warning='#b22b20'){
  return '<rect width="512" height="512" fill="#e6e2d7"/><path d="M18 18H494V494H18Z" fill="none" stroke="#16191c" stroke-width="10"/><rect x="28" y="28" width="456" height="174" fill="'+warning+'"/>'+type(title,146,Math.min(.98,5/title.length),168,'white')+type(detail,121,Math.min(.98,5.8/detail.length),335,'#18202b')+type(bottom,108,Math.min(1.03,6.41/bottom.length),453,'#18202b')
}
items.push('','','','','',tape('COMMANDER'),'',sign('LM 5','EAGLE','AS 506','#101b25'),'','')
function clock(){
  let panel=''
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6
    const x=256+138*Math.sin(a),y=256-138*Math.cos(a)
    panel+='<text x="'+x+'" y="'+(y+10)+'" text-anchor="middle" fill="#1e2428" font-family="Arial" font-size="41" font-weight="bold">'+(i||12)+'</text>'
  }
  return panel+type('KENNEDY',17,1,205,'#16171a')
}
// The White Room gauges in KSC-69PC-338 have no legible scale, so their faces are plain.
// Magazine S as seen by the wearer. The opaque slide stayed in Eagle.
function exposureChart(){
  const ink='#352308'
  const label=(value,x,y,size=30)=>'<text x="'+x+'" y="'+y+'" text-anchor="middle" font-family="Arial" font-size="'+size+'" font-weight="bold" fill="'+ink+'">'+value+'</text>'
  return '<rect x="5" y="4" width="502" height="504" rx="18" fill="#ec922a"/>'+
    '<rect x="5" y="4" width="502" height="119" rx="10" fill="#bc5209"/>'+
    type('REMOVE DARKSLIDE',49,.91,58,'#fff9e9')+type('BEFORE INSTALLING MAGAZINE',32,.88,105,'#fff9e9')+
    '<g fill="none" stroke="'+ink+'" stroke-width="5"><path d="M169 142L256 302L343 142M62 343L256 302L450 343M432 265V195L425 214M432 195L440 214"/>'+
    '<path d="M221 237Q256 192 291 237M53 253H112"/><circle cx="256" cy="376" r="16"/>'+
    '<path d="M256 348V355M256 397V404M228 376H235M277 376H284M237 357L242 362M270 390L275 395M237 395L242 390M270 362L275 357"/></g>'+
    label('HCEX',75,170,26)+label('EVA',421,170,26)+label('1',82,244,25)+label('250',82,280,26)+label('W',432,294,26)+
    label('11',256,187)+label('8',256,265,25)+label('5.6',173,259)+label('5.6',341,259)+label('5.6',256,336,24)+
    label('FULL SHADOW 5.6',130,438,24)+label('LM IN SHADOW 5.6',372,438,24)+label('CREW IN SUN 11',130,481,24)+label('LM IN SUN 11',372,481,24)
}
items.push(type('Mag. S',248,.58,345,'#322117'),clock(),exposureChart())
// Face legends follow the actual surface dimensions in the RCU model.
// Top view looks straight down, with the collar nearest the observer.
if(items.length!==55)throw Error('Check RCU tile offsets')
function legend(t,x,z,mm=4.5,scale=1){
  const u=256-x*512/164,v=(282.5-z)*512/61
  return '<text transform="translate('+u+' '+v+') scale('+(.372*scale)+' 1)" y="'+(mm*2.86)+'" text-anchor="middle" fill="#24222a" font-family="Arial" font-weight="bold" font-size="'+(mm*512/61)+'">'+t+'</text>'
}
const top=[
  legend('O₂',70.5,276.5),legend('PRESS',51,276.5,4,.9),legend('VENT',31.5,276.5,4),
  legend('H₂O',70.5,256),legend('CO₂',31.5,256),legend('OFF',69,228,4.8),
  legend('FAN',51,228,4.9),legend('ON',33,228,4.8),legend('O₂',-17.1,251,5.5),
  legend('MODE SEL',-56,228,5),legend('0',-6.2,236.5,3.8),
  legend('1/2',-6.65,247.5,3.25),legend('F',-13,256.2,3.5)
].join('')
const black='#262429'
const talk=type('OFF',103,1,146,black)+type('MAIN  MOM',95,.8,292,black)+type('TALK',105,.99,434,black)
const mode=['B','A','AR','O'].map((str,i)=>{
  const x=[106,196,316,406][i],y=i===0||i===3?159:103
  return '<g transform="translate('+(x-256)+' '+y+')">'+type(str,57,1,17,black)+'</g>'
}).join('')
const bottom=legend('VOL',-59,256,7)+legend('INCR',-59,248,6)
items.push(top,talk,mode,bottom,type('CDR',348,.59,384,'#862122'),type('LMP',348,.59,384,black))
// The crew patch, worn on the left breast.
const patch=execFileSync('magick',['public/assets/patch.webp','-resize','448x448','png:-'],{maxBuffer:1<<24}).toString('base64')
items.push('<image x="32" y="32" width="448" height="448" href="data:image/png;base64,'+patch+'"/>',tape('COLLINS'),tape('ALDRIN'))
if(items.length>64)throw Error('The marking atlas holds 64 tiles')
for(let i=0;i<items.length;i++)atlas+='<g transform="translate('+(i%8*512)+' '+Math.floor(i/8)*512+')">'+items[i]+'</g>'
atlas+='</svg>'
writeFileSync('artifacts/models/stencils.svg',atlas)
execFileSync('rsvg-convert',['artifacts/models/stencils.svg','-o','public/assets/models/inscriptions.png'])
// The 4:3 icon set crops the fly. Keep the whole US flag on the 3 by 5 ft cut.
const fabric='<svg xmlns="http://www.w3.org/2000/svg" width="640" height="384" viewBox="0 0 512 512" preserveAspectRatio="none">'+us()+'</svg>'
writeFileSync('artifacts/models/us.svg',fabric)
execFileSync('rsvg-convert',['artifacts/models/us.svg','-o','public/assets/flags/us.png'])
