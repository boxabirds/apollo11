// Allton, JSC-23454 figs. 40–42 and 101–103. Local +Z is the mouth of
// the pan and +Y the removable T handle. The handle is the same physical
// Sculta assembly used later with both core tubes.
import {sides} from './kit.mjs'
export function bulkPan(d){
  // 6061 aluminum, 390 mm with spigot. Faithful to the 93 × 152 × 152
  // envelope. The thin walls, stiffening flutes and rake are estimates.
  d.box('aluminium',[0,.001,-.002],[.092,.002,.148])
  d.box('steel',[0,.0011,.073],[.093,.0022,.006])
  d.box('aluminium',[0,.076,-.075],[.093,.152,.002])
  d.box('aluminium',[0,.151,-.023],[.093,.002,.104])
  d.box('steel',[0,.149,.028],[.093,.004,.004])
  d.box('steel',[0,.002,.072],[.092,.002,.006])
  for(const k of sides){
    d.rod('aluminium',[.024*k,.021,-.075],[.024*k,.131,-.075],.0023,10)
    d.box('aluminium',[.024*k,.003,-.01],[.003,.003,.103])
    for(const h of [.012,.141]){
      d.cyl('iron',[k*.038,h,-.076],.0027,.002,12,[90,0,0])
      d.cyl('steel',[k*.038,h,-.077],.0016,.002,10,[90,0,0])
    }
  }
  for(const k of sides){
    d.box('aluminium',[k*.0455,.076,-.023],[.002,.152,.104])
    // A diagonal front edge, with the lower corner extended as a lip.
    const end=.074
    d.loft('aluminium',[[.002,end],[.15,.029]].map(([y,z])=>[y,
      [[k*.0445,.027],[k*.0465,.027],[k*.0465,z],[k*.0445,z]]]))
    d.rod('steel',[k*.045,.001,.075],[k*.045,.15,.029],.0015,8)
    for(const y of [.03,.075,.119]){
      d.rod('aluminium',[k*.046,y,-.053],[k*.046,y,.025],.0021,10)
    }
    for(const j of [-1,1])d.cyl('iron',[k*.0464,.077+.044*j,-.059],.0028,.001,10,[0,0,90])
    d.rod('aluminium',[k*.039,.151,-.019],[k*.009,.182,-.019],.0035,10)
  }
  d.box('steel',[0,.155,-.019],[.042,.006,.045])
  d.cyl('aluminium',[0,.2475,-.019],.012,.181,18)
  d.cyl('steel',[0,.339,-.019],.0132,.033,16)
  d.cyl('titanium',[0,.372,-.019],.0119,.036,18)
  d.rod('steel',[-.0131,.373,-.019],[.0131,.373,-.019],.0024,8)
  for(const y of [.163,.324,.348])d.ring('iron',[0,y,-.019],.013,.001,16,6)
}
export function bulkClamp(d){
  // MESA support for the rectangular hoop. Tether on the outboard rail.
  for(const k of sides){
    const x=k*.113
    d.rod('steel',[x,0,.18],[x,0,.086],.0056,10)
    d.rod('aluminium',[x,0,.086],[x,.010,.086],.005,10)
    d.rod('steel',[x,-.038,.184],[x,-.019,.083],.0038,8)
    d.tube('titanium',[[x,.009,.094],[x,.012,.083],[x,.001,.077],[x,-.014,.076],[x,-.014,.063],[x,0,.062]],.003,8)
    d.box('iron',[x,-.011,.186],[.026,.045,.019],.003)
  }
}
// Two independent film hoops. The bulk bag gets two short handles so the
// entire folded frame fits sideways between the hard vacuum seals.
export function bulkRim(d){
  for(const k of sides){
    d.rod('aluminium',[k*.11,0,-.075],[k*.11,0,.075],.0024)
    d.rod('aluminium',[-.11,0,k*.075],[.11,0,k*.075],.0024)
    d.rod('blanket',[k*.11,-.003,-.07],[k*.11,-.003,.07],.0038)
    d.rod('blanket',[-.108,-.003,k*.075],[.108,-.003,k*.075],.0038)
    for(const l of sides)d.box('steel',[k*.11,0,l*.074],[.009,.009,.009],.002)
    d.tube('steel',[[k*.109,0,-.053],[k*.114,.008,-.038],[k*.114,.008,.038],[k*.109,0,.053]],.0032)
    d.rod('blanket',[k*.114,.008,-.041],[k*.114,.008,.041],.006,10)
  }
}
// Allton p. 69 lists a 70 g tether hook. Its folding, swivelling
// connection and glove-sized bail are inferred for this reconstruction.
export function bulkHook(d){
  d.rod('steel',[-.066,0,-.091],[.066,0,-.091],.0037)
  d.rod('blanket',[-.055,0,-.091],[.055,0,-.091],.0078,12)
  d.ball('steel',[0,0,0],[.007,.007,.007],16,9)
  d.rod('steel',[0,0,-.004],[0,0,-.014],.004)
  d.ring('steel',[0,0,-.01],.005,.0018,12,6,[90,0,0])
  for(const k of sides){
    d.tube('titanium',[[0,0,-.014],[k*.056,0,-.017],[k*.068,0,-.027],[k*.068,0,-.08],[k*.065,0,-.091]],.0029)
  }
  d.tube('iron',[[.066,0,-.083],[.068,0,-.067],[.079,0,-.059],[.085,0,-.066],[.081,0,-.075]],.002)
  d.rod('steel',[.081,0,-.074],[.068,0,-.079],.0012)
}
export function bulkBase(d){
  for(const k of sides){
    d.rod('aluminium',[k*.11,0,-.075],[k*.11,0,.075],.0024)
    d.rod('aluminium',[-.11,0,k*.075],[.11,0,k*.075],.0024)
    d.rod('blanket',[k*.11,-.003,-.07],[k*.11,-.003,.07],.0038)
    d.rod('blanket',[-.108,-.003,k*.075],[.108,-.003,k*.075],.0038)
  }
}
// One mass-bearing clod of fines. Its irregular central core and
// angular attached grains rotate as a unit until material breaks off.
// Drawing units are multiples of the equivalent contact radius.
function chip(d,x,y,z,r,rand){
  const polygon=(size)=>Array.from({length:4},(_,i)=>{
    const a=(i+.61*rand())*Math.PI/2,v=r*size*(.85+.31*rand())
    return [x+Math.sin(a)*v,z+Math.cos(a)*v]
  })
  d.loft('lunarRock',[[y-r*.86,polygon(.51)],[y,polygon(1)],[y+r*.84,polygon(.61)]])
}
export function looseGrain(d){
  let seed=143164
  chip(d,0,0,0,1,()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296))
}
export function soilCharge(d){
  let seed=691011
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  chip(d,0,0,0,.88,rnd)
  for(let i=0;i<15;i++){
    const a=(2.399963*i+.3*rnd()),y=(2*i+1)/15-1
    const w=Math.sqrt(1-y*y),r=.53+.25*rnd()
    chip(d,r*w*Math.cos(a),r*y,r*w*Math.sin(a),.284+.135*rnd(),rnd)
  }
}
// NASA still photography report, 500EL data camera with 60 mm Biogon.
// Film magazine envelope estimated from the silver companion back R,
// Smithsonian A19980007000. The detached magazine carries the tether.
export function filmBody(d){
  d.box('aluminium',[0,-.001,.001],[.09,.088,.096],.009)
  d.box('steel',[0,-.062,.008],[.091,.045,.105],.006)
  d.box('aluminium',[0,-.063,.003],[.087,.04,.109],.003)
  d.box('black',[0,0,-.048],[.084,.082,.004])
  d.box('darkMetal',[0,0,.049],[.083,.084,.009],.004)
  d.cyl('steel',[0,0,.077],.035,.052,28,[90,0,0])
  for(const [z,r,m] of [[.055,.037,'iron'],[.066,.038,'aluminium'],[.079,.035,'aluminium'],[.093,.036,'iron'],[.098,.037,'aluminium']]){
    d.cyl(m,[0,0,z],r,.006,28,[90,0,0])
  }
  d.cyl('gap',[0,0,.104],.03,.003,30,[90,0,0])
  d.cyl('glass',[0,0,.106],.022,.002,30,[90,0,0])
  d.box('black',[0,.046,.001],[.035,.003,.037])
  d.cyl('darkMetal',[-.047,.009,-.019],.014,.01,14,[0,0,90])
  for(const k of sides){
    d.rod('aluminium',[k*.029,0,.078],[k*.052,0,.078],.0046)
    d.box('aluminium',[k*.053,0,.078],[.004,.023,.015])
    d.cyl('darkMetal',[k*.044,-.063,.011],.013,.008,16,[0,0,90])
  }
}
export function filmBack(d){
  d.box('aluminium',[0,-.006,0],[.088,.088,.067],.006)
  d.box('iron',[0,-.005,.034],[.089,.084,.004],.002)
  d.box('dark',[0,-.005,.036],[.069,.063,.002])
  d.box('black',[0,-.003,-.034],[.044,.034,.004])
  d.box('chalk',[0,-.003,-.037],[.043,.031,.003])
  // Magazine S, AS11-40. Stencil picked out in raised black metal.
  for(const y of [-.012,-.003,.006])d.box('black',[0,y,-.039],[.012,.002,.001])
  for(const k of sides){
    d.box('black',[k*.005,-.003+k*.0045,-.039],[.002,.01,.001])
    d.cyl('aluminium',[k*.043,-.011,.003],.025,.01,24,[0,0,90])
    d.cyl('iron',[k*.049,-.011,.003],.017,.002,24,[0,0,90])
    d.cyl('aluminium',[k*.051,-.011,.003],.011,.003,12,[0,0,90])
    d.rod('steel',[k*.036,.007,-.035],[k*.036,.028,-.035],.003)
  }
  d.box('titanium',[0,.039,-.004],[.032,.008,.023],.002)
  // Spring snap on the back. Pivot, gate and sliding collar are separate
  // meshes so the first slip and second positive lock remain visible.
  d.tube('steel',[[0,.039,.005],[0,.053,.018],[0,.09,.018],[0,.096,.01],[0,.094,-.005],[0,.086,-.009]],.0033,10)
  d.cyl('iron',[0,.061,.018],.0048,.012,12,[0,0,90])
  d.tube('steel',[[-.035,-.041,-.032],[-.035,-.045,-.047],[.035,-.045,-.047],[.035,-.041,-.032]],.0027,8)
}
export function filmSnap(d){
  d.rod('titanium',[0,0,0],[0,.026,-.025],.0026,10)
  d.cyl('steel',[0,.025,-.024],.003,.008,12,[0,0,90])
}
export function filmLock(d){
  d.cyl('aluminium',[0,0,0],.006,.009,14)
  d.rod('iron',[0,0,0],[.014,0,0],.0027,10)
  d.box('black',[.013,0,0],[.006,.007,.008])
}
