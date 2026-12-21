// Legend layer of Columbia's main display console, panels 1, 2 and 3, redrawn in mm from
// the Apollo Operations Handbook, figure 3-1. Switches, covers, knobs, pointers, digits and
// lit lamps are separate solids. The handbook's large area letters are not on the real panel.
import {writeFileSync,mkdirSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {outlines,switches,knobs,dials,tapes,poles,wheels,fdai,screws,dsky,dskyKeys,lamps,readouts,headings,texts,dialScale,place,scale} from '../models/console.mjs'
const ink='#f6f6ec',faint='#c3cbc6',paint='#6b7577',edge='#3b4448',black='#14191c'
const type=3.8,line=3.9 // letter size and line step
const width=6144,height=Math.round(width*920/2120),tones=64
let body='<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'" viewBox="-1060 -460 2120 920" preserveAspectRatio="none">'
const escape=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;')
function label(x,y,str,h=type,c=ink,align='middle',w=600){
  const rows=String(str).split('\n'),step=h*line/type
  rows.forEach((row,i)=>{
    body+='<text x="'+x.toFixed(2)+'" y="'+(-y+h*.36+(i-(rows.length-1)/2)*step).toFixed(2)+'" font-family="Arial" font-weight="'+w+'" text-anchor="'+align+'" font-size="'+h+'" fill="'+c+'">'+escape(row)+'</text>'
  })
}
const n=v=>v.toFixed(2)
function rect(x,y,w,h,fill,stroke='none',t=.5,r=0){
  body+='<rect x="'+n(x-w/2)+'" y="'+n(-y-h/2)+'" width="'+n(w)+'" height="'+n(h)+'" rx="'+r+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+t+'"/>'
}
function circle(x,y,r,fill,stroke='none',t=.5){body+='<circle cx="'+n(x)+'" cy="'+n(-y)+'" r="'+n(r)+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+t+'"/>'}
function path(points,stroke,t=.5,fill='none',close=false){
  body+='<path d="M'+points.map(([x,y])=>n(x)+' '+n(-y)).join('L')+(close?'Z':'')+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+t+'"/>'
}
const polar=(x,y,r,degrees)=>[x+r*Math.sin(degrees*Math.PI/180),y+r*Math.cos(degrees*Math.PI/180)]

rect(0,0,2120,920,edge)
for(const ring of outlines)path(ring,edge,2.4,paint,true)
// Panel numbers sit where the drawing has them.
for(const [panel,x,y] of [[1,1651,287],[2,2246,427],[3,136,385]])label(...place(panel,x,y),panel,15,ink,'middle',800)
// Bracketed group headings. The bracket breaks for its title.
for(const {x0,x1,y,text,side} of headings){
  const half=text.length*type*.335+1.5,mid=(x0+x1)/2,drop=2.6*side
  if(x1-x0>2*half+4){
    path([[x0,y-drop],[x0,y],[mid-half,y]],ink,.55)
    path([[mid+half,y],[x1,y],[x1,y-drop]],ink,.55)
  }
  label(mid,y,text)
}
for(const {x,y,text} of texts)label(x,y,text)
for(const s of switches){
  const big=s.state==='L'
  rect(s.x,s.y,big?40:25.2,big?50:30,'#5b6568',edge,.5,1)
  if(s.above)label(s.x,s.top+(s.above.split('\n').length-1)*line/2,s.above)
  if(s.below)label(s.x,s.bottom-(s.below.split('\n').length-1)*line/2,s.below)
}
for(const {x,y,r,marks,title} of knobs){
  circle(x,y,r,'#5b6568',ink,.5)
  for(const [a,text] of marks){
    path([polar(x,y,r,a),polar(x,y,r+3,a)],ink,.6)
    const [u,v]=polar(x,y,r+4.6,a),side=Math.sin(a*Math.PI/180)
    label(u,v+Math.cos(a*Math.PI/180)*(text.includes('\n')?line*.6:1.4),text,type,ink,side>.35?'start':side<-.35?'end':'middle')
  }
  if(title)label(x,y+r+14+(title.includes('\n')?3:0),title)
}
// Scale numbers on round faces. Cross-pointer meters show a fixed plausible reading.
const numerals={altimeter:{1000:'1',2000:'2',3000:'3',4000:'4',6000:'6',8000:'8',10000:'10',20000:'20',30000:'30',40000:'40',50000:'50',0:'0'},
  g:{0:'0',2:'2',4:'4',6:'6',8:'8',10:'10',12:'12',14:'14'},pc:{0:'0',25:'25',50:'50',75:'75',100:'100',125:'125',150:'150'},
  amps:{0:'0',20:'20',40:'40',60:'60',80:'80',100:'100'},volts:{20:'20',25:'25',30:'30',35:'35',40:'40',45:'45'},
  ac:{90:'90',100:'100',110:'110',120:'120',130:'130'},unbalance:{}}
const captions={altimeter:'ALT\n×1000 FT',g:'ACCEL\nG',pc:'%',amps:'DC\nAMPS',volts:'DC\nVOLTS',ac:'AC\nVOLTS',unbalance:'LBS\n×100'}
const minor={altimeter:500,g:1,pc:12.5,amps:10,volts:1,ac:5,unbalance:1}
export function bearing(kind,value){
  const scale=dialScale[kind]
  const j=Math.max(1,Math.min(scale.length-1,scale.findIndex(([v])=>v>=value)))
  const [a,p]=scale[j-1],[b,q]=scale[j]
  return p+(q-p)*(value-a)/(b-a)
}
for(const {x,y,r,kind} of dials){
  circle(x,y,r+2.4,'#8b9496',edge,.6)
  circle(x,y,r,black)
  if(kind==='cross'){
    for(const k of [-1,1]){
      path([[x+k*1,y],[x+k*r*.52,y+r*.52],[x+k*r*.62,y],[x+k*r*.52,y-r*.52]],'none',0,'#e9e6d8',true)
      for(let i=-2;i<=2;i++)path([polar(x,y,r*.46,90*k+i*19),polar(x,y,r*.56,90*k+i*19)],black,.6)
      path([[x+k*r*.9,y],[x+k*r*.24,y+k*2.2]],black,1.1)
    }
    continue
  }
  if(kind==='antenna'){
    for(let i=0;i<8;i++)path([polar(x,y,r*.7,45*i),polar(x,y,r*.88,45*i)],ink,.7)
    path([[x,y],polar(x,y,r*.68,58)],ink,1.2);circle(x,y,2,ink)
    continue
  }
  const scale=dialScale[kind],from=scale[0][0],to=scale.at(-1)[0]
  for(let v=from;v<=to+.001;v+=kind==='altimeter'&&v>=10000?2000:minor[kind]){
    const major=numerals[kind][Math.round(v*10)/10]!=null,a=bearing(kind,v)
    path([polar(x,y,r*(major?.79:.86),a),polar(x,y,r*.96,a)],ink,major?.7:.4)
    if(major)label(...polar(x,y,r*.63,a),numerals[kind][Math.round(v)],Math.min(4.2,r*.17))
  }
  label(x,y-(kind==='altimeter'?9:r*.36),captions[kind],2.9,faint)
}
// Moving pointers run in the light slots either side of a black scale.
for(const {x,y,w,h,kind} of tapes){
  rect(x,y,w+5,h+6,'#8b9496',edge,.7,1.5)
  rect(x,y,w,h,black)
  const launch=kind==='sii'||kind==='sivb'
  for(const k of [-1,1]){
    rect(x+k*w*.4,y,w*.12,h*.95,'#d9d8cb')
    if(launch){
      // Dual scales. Tank pressure during launch, gimbal degrees on
      // the way to the Moon (Apollo Operations Handbook, MDC-1).
      for(let j=0;j<=16;j++){
        const at=y+h*(j/16-.5)*.9,major=j%4===0
        path([[x+k*w*.32,at],[x+k*w*(major?.21:.268),at]],ink,major?.64:.35)
      }
    }else for(let j=0;j<=20;j++)path([[x+k*w*.32,y+h*(j/20-.5)*.9],[x+k*w*(j%5?.26:.2),y+h*(j/20-.5)*.9]],ink,j%5?.35:.6)
  }
  if(launch){
    label(x,y+h*.5+6.2,kind==='sii'?'PITCH':'YAW',3.7)
    for(let j=0;j<=4;j++){
      const at=y+h*(j/4-.5)*.9
      if(j%2===0)label(x-3.8,at,j*12.5,2.8,faint)
      label(x+2.5,at,['−4','−2','0','+2','+4'][j]+'°',3.7)
    }
    label(x-3.4,y+h*.37,'PSIA',2.1,faint)
    continue
  }
  const percent=kind.endsWith('Qty')&&kind!=='rcsQty'||kind==='rcsQty',rows=kind==='spsTemp'?['0','5','10','15','20']:percent?['0','25','50','75','100']:[]
  rows.forEach((s,j)=>s&&label(x,y+h*(j/4-.5)*.9,s,3.2))
  label(x,y+h*.5-1.4,({h2Qty:'%',o2Qty:'%',rcsQty:'%',spsTemp:'°F',spsPress:'PSIA',cabinPress:'PSIA',h2Press:'PSIA',o2Press:'PSIA',cabinTemp:'°F',co2:'MMHG'})[kind]??'',2.2,faint)
}
for(const {x,y} of poles){
  rect(x,y,15,15,'#9aa3a4',edge,.7,1.6)
  rect(x,y,10,10,'#8d9698',black,.8)
}
for(const {x,y} of screws){circle(x,y,3.3,'#4c5659');circle(x,y,2.1,'#a7afae');path([[x-1.2,y],[x+1.2,y]],black,.5);path([[x,y-1.2],[x,y+1.2]],black,.5)}
for(const {x,y} of fdai)circle(x,y,92,'#7d8789',edge,1)
// Entry monitor: function selector is a knob, so only the fixed faces are drawn here.
{
  const at=(x,y)=>place(1,x,y)
  const mode=at(1342,592);rect(...mode,32,32,'none',ink,.5,2)
  path([at(1388,573),at(1392,573),at(1392,611),at(1388,611)],ink,.5)
  rect(...at(1491,566),112,132,'#5b6568',edge,.8,4)
  rect(...at(1491,558),84,90,'#e9e6d8',black,1.6,3)
  for(let i=0;i<7;i++)path([at(1444,514+i*8),at(1540,507+i*(i<4?4:9))],'#4b4d49',.35)
  for(const k of [0,1,2])path([at(1448+k*38,503),at(1462+k*38,545),at(1492+k*24,575),at(1540,592+k*-9)],'#4b4d49',.35)
  for(let i=0;i<=9;i++)label(...at(1440,506+i*9.6),i,2.6,black)
  for(let i=0;i<=5;i++)label(...at(1445+i*18.4,602),35-i,2.8,black)
  for(let i=0;i<=50;i++)path([at(1445+i*1.84,612),at(1445+i*1.84,i%10?609:607)],black,.3)
  rect(...at(1491,642),74,11.5,'#39434a',ink,.4,1)
  const roll=at(1370,660)
  circle(...roll,27,'#8b9496',edge,.8);circle(...roll,24,black);circle(...roll,16,'#e9e6d8')
  path([[roll[0]-4,roll[1]-11],[roll[0],roll[1]+14],[roll[0]+4,roll[1]-11]],'none',0,black,true)
  rect(roll[0],roll[1]+20,13,4,'#e9e6d8');rect(roll[0],roll[1]-20,13,4,'#e9e6d8')
  rect(...at(1592,532),31,55,'#626d70',ink,.4,2)
  // Rate and deadband card above the attitude ball.
  const card=at(1364.5,730);rect(...card,79,25.5,'#e9e6d8',black,.5)
  for(const k of [-.28,0,.27])path([[card[0]+79*k,card[1]+12.7],[card[0]+79*k,card[1]-12.7]],black,.3)
  for(const v of [5.6,-4])path([[card[0]-39,card[1]+v],[card[0]+39,card[1]+v]],black,.3)
  ;['RATE','ATT DB MIN','ATT DB MAX','MANVR RATE'].forEach((t,i)=>label(card[0]+[-31,-11,10.5,30][i],card[1]+9,t,2.3,black))
  label(card[0]-31,card[1]+1,'LOW',2.4,black);label(card[0]-31,card[1]-8,'HIGH',2.4,black)
  // Scale headings left of the ball.
  path([at(1046,837),at(1046,872)],ink,.5)
  const set=at(999,1206);rect(...set,92,122,'#626d70',ink,.6,2)
  ;['ROLL','PITCH','YAW'].forEach((name,i)=>{
    const [x,y]=at(1033,1159+i*46.5)
    rect(x,y,24.5,16,black,ink,.4,1);label(x,y+4,name,3.3);label(x-2,y-3.6,'350',5);path([[x+10.5,y-3.6],[x+7,y-2],[x+7,y-5.2]],'none',0,ink,true)
  })
  const cluster=at(1562.5,897.5);rect(...cluster,57,82,'#4c565a',ink,.6,3)
  label(...at(1561,874),'LV ENGINES',3.5)
  rect(...at(1419,1005),117,43,'none')
  for(const [x,y] of [[1558,786],[1584,786]])label(...at(x,y-0),x===1558?'MIN':'SEC',2.8)
}
for(const {x,y} of wheels){rect(x,y,20,32,'#5b6568',ink,.5,6);rect(x,y,11,24,black)}
// Window faces of the two counters, the timers and the valve position dials.
for(const [id,{x,y,w,h}] of Object.entries(readouts)){
  rect(x,y,w+3,h+3,'#4c565a',ink,.4,1.6);rect(x,y,w,h,'#0e1416','none',0,1)
  if(id==='event'){const at=x=>place(1,x,786);label(...at(1557),'MIN',2.7);label(...at(1584),'SEC',2.7)}
}
for(const x of [187,226,264,302]){const [u,v]=place(3,x,694);circle(u,v,10,black,ink,.6);path([polar(u,v,7,-35),polar(u,v,7,145)],'#e9e6d8',1.8)}
{
  const at=(x,y)=>place(3,x,y)
  path([[181,868],[190,858],[190,757],[194,753],[306,753],[311,758],[311,862],[320,870],[320,932],[304,949],[201,949],[181,928]].map(p=>at(...p)),ink,.6,'none',true)
  for(const [a,b] of [[[449,948],[449,966]],[[566,948],[566,966]],[[674,1144],[669,1166]],[[721,1144],[709,1166]],[[765,1144],[743,1166]],[[738,1219],[738,1248]]])path([at(...a),at(...b)],ink,.6)
  for(const [x,y,r] of [[734,917,12]]){circle(...at(x,y),r*scale+3,'#5b6568');circle(...at(x,y),r*scale,black)}
}
for(const p of [place(1,1364,1252),place(2,2740,866)]){circle(...p,13,'#5b6568',edge,.6);circle(...p,9.5,black);circle(...p,6.5,'#5b6568')}
{ // Valve unlock handle at the right of the caution lamps.
  const [x,y]=place(2,2490,385);rect(x,y,36,96,'#5b6568',edge,.8,4)
}
path([[2091,767],[2227,767],[2227,911],[2091,911]].map(p=>place(2,...p)),ink,.5,'none',true)
// Caution and warning matrices, then all dark legends. A lit lens reads its words from here.
for(const [x,y,w,h] of [[2144,382,178,83],[2348,383,180,83]]){const [X,Y]=place(2,x,y);rect(X,Y,w*scale,h*scale,'#4c565a',ink,.7,2)}
for(const {id,x,y,w,h,text,round} of lamps){
  if(round)circle(x,y,w/2,'#20272a','#a3acab',.7)
  else rect(x,y,w,h,'#20272a','#8e9896',.6,1)
  const rows=text.split('\n'),long=Math.max(1,...rows.map(s=>s.length)),size=Math.min(round&&text.length<2?8.5:h/(rows.length*1.22),w*(round?.78:.94)/(long*.68),w<31&&h<9?4.4:round?3.4+5.1*Number(text.length<2):id==='abort'?8:4.8)
  if(text)label(x,y,text,+size.toFixed(2),'#7f8a88','middle',700)
}
// Display and keyboard.
{
  const {x,y}=dsky,at=(u,v)=>place(2,u,v)
  rect(x,y,177,206,'#646f73',edge,1,3)
  for(const [u,v,w,h] of [[1750,792,84,149],[1864,792,83,149]]){const p=at(u,v);rect(...p,w*scale+3,h*scale+3,'#0e1416',ink,.5,2)}
  ;[['UPLINK\nACTY','TEMP'],['NO ATT','GIMBAL\nLOCK'],['STBY','PROG'],['KEY REL','RESTART'],['OPR ERR','TRACKER'],['',''],['','']].forEach((pair,j)=>pair.forEach((s,i)=>{
    const p=at(1730+i*41.5,729+j*20.9);rect(...p,28.6,13.4,i?'#4b4636':'#39434a');if(s)label(...p,s,3.7,i?'#d8c88e':'#b9c6c3')
  }))
  const glow='#98fdbc'
  label(...at(1841,735),'COMP\nACTY',3.6,'#6fae8b');for(const [u,v,s] of [[1890,727,'PROG'],[1842,761,'VERB'],[1890,761,'NOUN']])label(...at(u,v),s,3.8,glow)
  for(const v of [786,812,838])path([at(1826,v),at(1904,v)],glow,.7)
  for(const [u,v,key] of dskyKeys){const s=key.replace(' ','\n');const p=at(u,v);rect(...p,22,21.5,'#1f2628','#b3bab0',.7,1.4);label(...p,s,s.length===1?9:s.length>3?5.2:6)}
}
body+='</svg>'
mkdirSync('artifacts/models',{recursive:true})
writeFileSync('artifacts/models/console.svg',body)
const out='public/assets/models/console.png'
execFileSync('rsvg-convert',['artifacts/models/console.svg','-o','artifacts/models/console.png'])
// Flat paint needs few tones, so an indexed picture keeps the download small.
execFileSync('magick',['artifacts/models/console.png','-dither','None','-colors',String(tones),'-strip','-define','png:compression-level=9','PNG8:'+out])
