// Engraved legend layer in millimetres. The actual levers, bezels, guarded
// handles, status lamps, scales and moving instruments are independent solids.
import {writeFileSync,readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
const a=JSON.parse(readFileSync('models/console-layout.json'))
const ink='#f0f0d8',dark='#192329'
let body='<svg xmlns="http://www.w3.org/2000/svg" width="4096" height="2048" viewBox="-1060 -460 2120 920" preserveAspectRatio="none">'
const label=(x,y,str,h=8,c=ink,w=600)=>{
  body+='<text x="'+x+'" y="'+(-y+h*.34)+'" font-family="Arial" font-weight="'+w+'" text-anchor="middle" font-size="'+h+'" fill="'+c+'">'+str+'</text>'
}
function rect(x,y,w,h,color,outline='none',t=1.5,r=0){
  body+='<rect x="'+(x-w/2)+'" y="'+(-y-h/2)+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+color+'" stroke="'+outline+'" stroke-width="'+t+'"/>'
}
rect(0,0,2120,920,'#718084')
for(const [x,width,title,id] of [[-745,527,'FLIGHT CONTROL',1],[-337,228,'GUIDANCE AND NAVIGATION',2],[60,517,'STABILIZATION AND CONTROL',3],[583,471,'ELECTRICAL POWER',4],[937,185,'FUEL CELLS',5]]){
  rect(x,-50,width,721,'#727e80','#c4d0cb',1.32,9)
  rect(x,274,width-26,19,'#465159')
  label(x,274,title,10)
  label(x-width/2+29,274,'P'+id,9,'#ffdc8b')
}
for(const [x,y,pitch,text,kind] of a.switches){
  const names=text.split('|')
  rect(x,y-1,names.length*pitch+3,81,'none','#d4ddd4',1.14,8)
  names.forEach((s,i)=>{
    const p=x+pitch*(i+.5-names.length/2)
    label(p,y+30,s,7.4)
    if(kind==='knob'){
      for(let k=-4;k<=4;k++)label(p+Math.sin(k*.6)*18,y+Math.cos(k*.6)*18,k+5,5.1)
    }else{
      label(p,y+19,i%3?'ON':'AUTO',5.52)
      label(p,y-29,i%3?'OFF':'MAN',5.52)
    }
  })
}
for(const [x,y] of a.fdai){
  label(x,y+138,'FLIGHT DIRECTOR ATTITUDE',9)
  label(x,y+124,'ROLL  •  PITCH  •  YAW',6)
  rect(x,y,243,235,'#657377','#bec6bf',1,8)
  for(let t=0;t<36;t++){
    const X=x+Math.sin(t*.174533)*107,Y=y+Math.cos(t*.174533)*107
    label(X,Y,t%3?'·':t*10,7)
  }
}
for(const [x,y,w,title] of a.meters){
  rect(x,y,w,132,'#dadbd1','#273333',2,3)
  label(x,y+55,title,8.2,dark)
  for(const k of [-1,1]){
    rect(x+w*.211*k,y-2,w*.355,90,'#1d242a')
    for(let j=0;j<21;j++){
      rect(x+w*.211*k+w*.096*k,y-41+j*3.89,j%5?4:8,1.1,ink)
      if(!(j%5))label(x+w*.211*k-w*.054*k,y-41+j*3.89,j*5,5.4)
    }
    label(x+w*.211*k,y-53,k===1?'B':'A',6,dark)
  }
}
for(const [x,y,text] of a.annunciators) {
  rect(x,y+22,390,65,'#364248',ink,1.25,4)
  text.split('|').forEach((name,i)=>{
    const dx=x+(i-2.5)*63
    rect(dx,y+21,61,43,'#111c1e','#617175',1,3)
    rect(dx,y+21,56,22,'#3a4848')
    label(dx,y+21,name,7.1,'#cdd2be')
  })
}
function dsky(x,y){
  rect(x,y,202,243,'#526063','#a9b6ad',1.7,7)
  rect(x,y+41,184,135,dark,ink,1.7,4)
  const tags=['UPLINK','TEMP','NO ATT','GIMBAL','STBY','PROG','KEY REL','RESTART','OPR ERR','TRACK','PRIO','ALT','VEL','RANGE']
  for(let i=0;i<tags.length;i++){
    const p=x-70+(i%2)*34,q=y+90-Math.floor(i/2)*17
    rect(p,q,32.4,15.4,i%2?'#5d5241':'#374549')
    label(p,q,tags[i],5.43,i%2?'#ecd591':'#c1d4d1')
  }
  for(const [k,m,str] of [[5,100,'COMP ACTY'],[59,100,'PROG'],[5,70,'VERB'],[59,70,'NOUN']])label(x+k,y+m,str,7,'#98fdbc')
  for(const k of [-1,1])rect(x+32,y+12+k*11,101,1.2,'#98fdbc')
  const rows=[['VERB','+','7','8','9','CLR','ENTR'],['NOUN','−','4','5','6','PRO','RSET'],['','0','1','2','3','KEY REL','']]
  rows.forEach((row,j)=>row.forEach((name,i)=>{
    if(!name)return
    const p=x+(i-3)*26,q=y-47-j*26
    rect(p,q,25,24,'#202825','#adb4a8',1,2)
    label(p,q,name,name.length===1?13:name.length>4?5.8:7.85)
  }))
  label(x,y-117,'DISPLAY AND KEYBOARD',6)
}
dsky(-337,92)
for(const [x,y,name] of [[-928,-168,'MASTER ALARM'],[-925,-253,'ABORT'],[928,-132,'MASTER ALARM'],[925,-214,'CAUTION'],[926,-297,'WARNING']]){
  rect(x,y,117,65,'#384250',ink,1.7,5)
  label(x,y+24,name,8.2)
  // The MASTER ALARM and ABORT lenses glow only when triggered (CSM News Reference p. 86A). They are dark here and the cabin lights them.
  const lit=name==='MASTER ALARM'||name==='ABORT'
  rect(x,y-4,89,32,lit?'#2b2421':'#663628',dark,2,2)
  label(x,y-4,name,8.5,lit?'#6d5f58':'#ffdcba')
}
body+='</svg>'
writeFileSync('artifacts/models/console.svg',body)
execFileSync('rsvg-convert',['artifacts/models/console.svg','-o','public/assets/models/console.png'])
