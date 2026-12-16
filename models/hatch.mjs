// Apollo Spacecraft News Reference, Command module pp. 45–47. Envelope
// 34 x 29 in, 9 in window. Local +Z looks toward the launch umbilical tower.
import {around,sides} from './kit.mjs'
const normal=[90,0,0]
const outline=[[-.386,-.3683],[.386,-.3683],[.4318,-.316],[.355,.312],[.312,.3683],[-.312,.3683],[-.355,.312],[-.4318,-.316]]
function edge(d,c,z,width,extend=0){
  const length=outline.length
  const loop=outline.map(([x,y])=>[x*(1+extend),y*(1+extend),z])
  for(let j=0;j<length;j++){
    d.rod(c,loop[j],loop[(j+1)%length],width,10)
    d.ball(c,loop[j],[width,width,width],10,6)
  }
}
function catches(fn) {
  for(const k of sides){
    for(let i=0;i<3;i++){
      const t=(i-1)*.214
      fn(t,k*.342,0)
      fn(k*(.368-.115*t),t,k*96.7)
    }
  }
}
export function hatchFrame(d){
  // Underside of the capsule around the unified hatch and the rings of
  // flexible bellows that seal the clean room to the white outer cover.
  for(const k of sides) {
    d.box('iron',[k*.493,0,-.057],[.103,.931,.192],.013)
    d.box('porcelain',[k*.493,0,.014],[.127,.923,.089],.024)
    d.box('porcelain',[0,k*.418,.013],[.96,.132,.077],.013)
    d.box('insulation',[0,k*.402,-.089],[.977,.106,.145],.014)
    d.panel('porcelain',[[k*.3,.367],[k*.365,.367],[k*.478,.416],[k*.478,-.37],[k*.419,-.371]],.029,.074)
    for(let i=0;i<10;i++){
      d.cyl('steel',[k*.487,.342-i*.076,.062],.009,.009,8,normal)
      d.cyl('steel',[(i-4.5)*.091,k*.429,.061],.009,.008,8,normal)
    }
  }
  for(const [i,c] of ['black','titanium','rubber','aluminium','iron'].entries())edge(d,c,-.131+i*.041,.023,.018)
  edge(d,'oxide',.054,.017,.016)
  edge(d,'cream',.059,.014,.099)
  catches((x,y,r)=>d.frame([x*1.19,y*1.19,.075],[0,0,r],()=>{
    d.box('steel',[0,0,0],[.066,.047,.023],.004)
    d.box('gap',[0,0,.013],[.041,.023,.006])
    for(const k of sides)d.cyl('chrome',[.026*k,0,.013],.004,.006,6,normal)
  }))
}
export function unifiedHatch(d,glazed=false){
  function plate(name,loop,z,h){
    if(!glazed)return d.panel(name,loop,z,h)
    const polygon=loop.map(([x,y])=>'('+x.toFixed(6)+','+y.toFixed(6)+')').join(',')
    d.add(name,'extrude2d(['+polygon+'],'+(-h*.5)+','+(h*.5)+') | cut(cyl(.1143,.5,segs=56) | move(0,.073,0))',[0,0,z],normal)
  }
  plate('insulation',outline,0,.134)
  edge(d,'oxide',-.052,.013)
  edge(d,'cream',-.069,.009)
  plate('porcelain',outline.map(([x,y])=>[x*.936,y*.923]),-.072,.012)
  plate('blanket',outline,.071,.026)
  if(!glazed){
    d.box('steel',[0,.073,.085],[.333,.334,.028],.013)
    d.box('rubber',[0,.073,.107],[.293,.29,.022],.01)
  }
  for(const k of sides){
    d.pipe('titanium',[0,.073,k*(glazed?.083:.113)],.145,.115,.042,48,normal)
    if(!glazed)d.cyl('glass',[0,.073,k*.123],.115,.003,48,normal)
    d.ring('brass',[0,.073,k*(glazed?.109:.139)],.142,.011,48,8,normal)
    around(24,a=>d.cyl('iron',[.138*Math.cos(a*Math.PI/180),.073+.138*Math.sin(a*Math.PI/180),k*(glazed?.119:.149)],.0045,.007,6,normal))
  }
  // External pull handle, purge port and inspection covers.
  d.box('rubber',[.245,.063,.095],[.061,.311,.026],.009)
  d.tube('chrome',[[.245,-.036,.097],[.245,-.038,.147],[.245,.168,.147],[.245,.168,.097]],.014,12)
  for(const [x,y] of [[-.231,.025],[-.231,-.059],[.196,-.22]]){
    d.cyl('aluminium',[x,y,.09],.038,.021,20,normal)
    d.cyl('darkMetal',[x,y,.108],.024,.019,8,normal)
    d.cyl('gap',[x,y,.119],.012,.003,6,normal)
  }
  for(const k of sides)for(let j=0;j<7;j++){
    const y=(j-3)*.096
    d.cyl('steel',[k*(.344-.12*y),y,.085],.01,.006,8,normal)
    d.cyl('iron',[.093*(j-3),k*.312,.085],.011,.005,8,normal)
  }
  // The cabin face has a linked train of twelve latches and a ratchet.
  edge(d,'darkMetal',-.113,.009,-.181)
  catches((x,y,r)=>d.frame([x*.951,y*.92,-.118],[0,0,r],()=>{
    d.box('titanium',[0,0,0],[.076,.053,.034],.005)
    d.box('steel',[0,0,-.016],[.026,.084,.031],.005)
    d.cyl('iron',[0,0,-.032],.013,.014,12,normal)
    for(const k of sides)d.cyl('chrome',[k*.029,0,-.019],.005,.012,6,normal)
  }))
  for(const k of sides){
    d.box('dark',[k*.088,-.176,-.081],[.158,.079,.009],.003)
    for(let i=0;i<8;i++)d.box('aluminium',[k*.088,-.146-.0084*i,-.086],[.133-i%3*.022,.0021,.002])
  }
  d.cyl('iron',[.229,.018,-.128],.061,.082,24,normal)
  d.cyl('steel',[.229,.018,-.176],.047,.038,18,normal)
  d.tube('chrome',[[.227,.02,-.188],[.238,.041,-.205],[.238,.249,-.205]],.011,12)
  d.cyl('black',[.238,.182,-.205],.018,.139,14)
  d.box('porcelain',[-.239,-.114,-.131],[.11,.224,.094],.019)
  d.box('red',[-.241,-.12,-.182],[.024,.099,.016],.005)
  for(const k of sides){
    d.box('steel',[-.369,k*.193,.025],[.151,.071,.152],.016)
    d.cyl('aluminium',[-.445,k*.193,.061],.043,.136,18)
  }
}
export function groundCollar(d){
  for(let i=0;i<5;i++){
    const z=.038+i*.041
    for(const k of sides){
      d.box(i%2?'gap':'rubber',[k*.873,0,z],[.144,2.194,.062],.024)
      d.box(i%2?'gap':'rubber',[0,1.051*k,z],[1.671,.129,.063],.021)
    }
  }
  for(const k of sides){
    d.box('porcelain',[k*.69,0,.035],[.399,2.09,.065],.022)
    d.box('porcelain',[0,k*.727,.026],[1.052,.572,.055],.021)
    for(let j=0;j<13;j++){
      d.cyl('steel',[k*.776,(j-6)*.148,.071],.011,.017,6,normal)
    }
  }
}
