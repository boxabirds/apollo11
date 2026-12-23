// LM-5 instrument face artwork. Dimensions in mm, origin at the centre
// line and reference eye height. Levers, meters and needles are meshes.
import layout from '../models/lm-layout.json' with {type:'json'}
import {writeFileSync,mkdirSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
const ink='#dad8c4',dark='#13191b',field='#484f50',dim='#9caca9'
let svg='<svg xmlns="http://www.w3.org/2000/svg" width="4096" height="2048" viewBox="-780 -195 1560 890" preserveAspectRatio="none">'
const label=(x,y,str,h=5.35,c=ink)=>{
  svg+='<text x="'+x+'" y="'+(-y+h*.34)+'" font-family="Arial" font-weight="bold" text-anchor="middle" font-size="'+h+'" fill="'+c+'">'+str+'</text>'
}
function rect(x,y,w,h,color,outline='none',t=1,r=0){
  svg+='<rect x="'+(x-w/2)+'" y="'+(-y-h/2)+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+color+'" stroke="'+outline+'" stroke-width="'+t+'"/>'
}
rect(0,-250,1560,890,field)
for(const k of [-1,1]){
  rect(k*179,-131,318,247,field,dim,.8,4)
  rect(k*181,115,302,63,dark,dim,.8,4)
  label(k*97,-15,'X-POINTER')
  label(k*552,-564,'LUNAR CONTACT',7)
  rect(k*567,-640,264,34,'#373e42',ink,1,5)
  label(k*567,-629,k<0?'DESCENT ENGINE':'COMMUNICATIONS',6)
  label(k*567,-645,k<0?'START      STOP       MODE CONTROL      ATT HOLD':'VOICE      VOLUME      AUDIO     INTERCOM',6)
  rect(k*301,-13,46,16,dark,ink)
  label(k*301,-13,k<0?'PANEL  1':'PANEL  2',6.65)
}
for(const [x,y,pitch,names,type] of layout.switches){
  const group=names.split('|')
  const h=type==='guard'?62:67
  rect(x,y,group.length*pitch,h,field,'#cbcfbc',.91,4)
  group.forEach((name,i)=>{
    const p=x+(i+.5-group.length/2)*pitch
    label(p,y+24,name,5.9)
    if(type==='selector'){
      for(let k=-3;k<=3;k++)label(p+Math.sin(k*.76)*16,y+Math.cos(k*.76)*16,k+4,4.36)
    }else{
      label(p,y+15,['AUTO','ON','PGNS','PRIM'][i%4],4.67)
      label(p,y-21,['MAN','OFF','AGS','SEC'][i%4],4.67)
    }
  })
}
for(const [x,y,names] of layout.alerts)names.split('|').forEach((name,i)=>{
  const p=x+(i-2.5)*47
  rect(p,y,44,24,'#171b1d','#6a7374',.91,2.3)
  rect(p,y+2,41,15,i===0?'#57372a':'#273235')
  label(p,y+3,name,5.74,'#c8c9af')
})
for(const [x,y] of layout.fdai){
  rect(x,y,120,168,dark,dim,1.24,5)
  for(let i=0;i<36;i++)label(x+Math.sin(i*Math.PI/18)*64,y+Math.cos(i*Math.PI/18)*64,i%3?'·':10*i,6.05)
  label(x,y+80,'FLIGHT DIRECTOR',6.8)
  label(x,y-79,'ATTITUDE',5.9)
}
rect(-260,-117,96,181,'#262e2e',dim,.78,3)
label(-285,-39,'ALT')
label(-258,-39,'ALT RATE')
label(-285,-46,'FT',4.7)
label(-258,-46,'FPS',4.7)
label(-227,-39,'T/W',6.6)
for(const k of [-1,1]){
  rect(k*88,-173,62,26,dark,ink,.76,3)
  label(k*88,-173,k<0?'ABORT':'STAGE',7.62,'#ff9462')
}
rect(0,-450,157,191,'#526063',dim,1,3)
rect(0,-418,143,108,dark,ink,1.3,4)
// The lamps of Apollo 11 to 14, white on the left and yellow on the right, with two tiles left blank:
// drawings 2003994-091 and 1005025-001, as read by Virtual AGC (ibiblio.org/apollo/yaDSKY.html).
const {lamps,activity}=layout.computer
lamps.names.forEach((row,j)=>row.forEach((tag,i)=>{
  const x=lamps.x[i],y=lamps.top-j*lamps.pitch,words=tag.length>7?tag.split(' '):[tag]
  rect(x,y,...lamps.size,i?'#554d40':'#4b5356')
  words.forEach((word,k)=>label(x,y+((words.length-1)/2-k)*4.7,word,4.47,i?'#bcb396':'#abb5b3'))
}))
label(...activity.at,'COMP ACTY',5.1,'#6fae8b')
for(const [x,y,name] of [[59,100,'PROG'],[5,70,'VERB'],[59,70,'NOUN']])label(x*.78,-450+y*.78,name,5.77,'#98fdbc')
for(const k of [-1,1])rect(25,-441+k*8.58,77,.985,'#98fdbc')
const rows=[['VERB','+','7','8','9','CLR','ENTR'],['NOUN','−','4','5','6','PRO','RSET'],['','0','1','2','3','KEY REL','']]
rows.forEach((row,j)=>row.forEach((name,i)=>{
  if(!name)return
  const x=(i-3)*20,y=-486-j*20
  rect(x,y,18.4,18.6,'#12181b',dim,.8,2)
  label(x,y,name,name.length===1?9.72:name.length>4?4.4:6.52)
}))
label(0,-540,'DISPLAY AND KEYBOARD',5.5)
svg+='</svg>'
mkdirSync('artifacts/models',{recursive:true})
writeFileSync('artifacts/models/lander-console.svg',svg)
execFileSync('rsvg-convert',['artifacts/models/lander-console.svg','-o','public/assets/models/lander-console.png'])
