import {portFrames,commandPanes,hatchDoor,boostMasks} from './ports.mjs'
import {lmCabin} from './lmCabin.mjs'
// Apollo CSM, Spacecraft News Reference, vol. H, pp. 71–73, 83–96.
// The main console is almost 7 ft wide x 3 ft high. Its plane is separate
// from the couches and cabin, and has its own millimetre layout.
import {sides,around,arc} from './kit.mjs'
import layout from './console-layout.json' with {type:'json'}
const normal=[90,0,0],lateral=normal,across=[0,0,90]
function fastener(d,x,y,z,r=.0045){
  d.cyl('aluminium',[x,y,z],r,.0042,9,normal)
  d.box('iron',[x,y,z+.0021],[r*1.46,.001,.0007],0,[0,0,(x+y)*813])
}
function toggle(d){
  d.cyl('black',[0,0,.002],.011,.006,12,normal)
  d.cyl('chrome',[0,0,.006],.008,.005,6,normal)
  d.ball('iron',[0,0,.01],[.005,.005,.006],10,6)
  d.rod('chrome',[0,0,.008],[0,.011,.025],.0021,8)
  d.rod('cream',[0,.01,.023],[0,.019,.034],.0036,8,.0048)
}
function guard(d){
  toggle(d)
  for(const k of sides)d.tube('aluminium',[[.015*k,-.021,.002],[.015*k,-.021,.024],[.015*k,-.018,.027],[.015*k,.017,.027],[.015*k,.021,.023],[.015*k,.021,.002]],.0016,7)
}
function selector(d){
  d.cyl('titanium',[0,0,.003],.015,.006,24,normal)
  d.cyl('black',[0,0,.01],.013,.015,14,normal)
  d.box('black',[0,0,.022],[.011,.031,.015],.004)
  d.box('cream',[0,.009,.029],[.0026,.014,.002])
}
function flightBall(d){
  d.cyl('black',[0,0,.008],.1,.023,48,normal)
  d.pipe('consoleRim',[0,0,.023],.103,.093,.028,48,normal)
  d.pipe('black',[0,0,.027],.094,.085,.033,48,normal)
  d.ring('darkMetal',[0,0,.037],.09,.005,48,8,normal)
  d.ball('scaleBall',[0,0,.018],[.087,.087,.056],48,26)
  for(const k of sides){
    d.box('caution',[k*.023,0,.075],[.025,.002,.003])
    d.box('caution',[k*.01,-.002,.075],[.002,.006,.003])
    d.box('dark',[0,k*.08,.047],[.103,.006,.009])
    d.box('dark',[k*.081,0,.049],[.005,.092,.009])
    for(let j=-5;j<=5;j++){
      d.box('cream',[j*.008,k*.081,.053],[.0015,j%2===0?.006:.003,.002])
      d.box('cream',[k*.081,j*.008,.054],[j%2===0?.006:.003,.0014,.003])
    }
  }
  around(12,t=>fastener(d,.096*Math.cos(t*Math.PI/180),.096*Math.sin(t*Math.PI/180),.04))
}
function meterNeedle(d){
  d.box('cream',[0,.002,.009],[.021,.003,.002])
  d.box('orange',[.007,.002,.011],[.006,.003,.002])
}
function instrumentPanel(d){
  const w=2.12
  d.box('dark',[0,0,-.066],[w,.92,.119],.016)
  d.box('face',[0,0,-.008],[2.105,.908,.016],.005)
  for(const k of sides){
    d.box('consoleRim',[0,k*.441,.005],[2.108,.023,.017],.004)
    d.box('consoleRim',[1.036*k,0,.011],[.024,.867,.028],.006)
    for(let i=0;i<15;i++)fastener(d,(i-7)*.144,.441*k,.015)
    d.tube('aluminium',[[.769*k,-.409,0],[.769*k,-.409,.065],[.774*k,-.409,.073],[.967*k,-.409,.073],[.975*k,-.409,.066],[.975*k,-.409,0]],.008,12)
  }
  for(const x of [-.476,-.217,.333,.824]){
    d.box('steel',[x,0,.004],[.008,.91,.009])
    for(let i=-4;i<=4;i++)fastener(d,x,i*.101,.01,.0034)
  }
  for(const [X,Y] of layout.fdai) {
    for(const k of sides)for(const j of sides)fastener(d,X/1000+.111*k,Y/1000+.109*j,.0035)
  }
  for(const [X,Y,W] of layout.meters){
    const x=X/1000,y=Y/1000,w=W/1000
    for(const k of sides){
      d.box('dark',[x+k*w*.49,y,.009],[.004,.134,.018])
      d.box('consoleRim',[x,y+k*.065,.008],[w,.003,.016])
      d.box('dark',[x,y+k*.046,.006],[w,.004,.012])
      fastener(d,x+.004+k*w*.387,y-.054,.0024,.0031)
    }
    d.box('consoleRim',[x,y,.005],[.005,.107,.011])
  }
  // Vent slots and the two banks of recessed caution and warning lights.
  for(let j=0;j<8;j++){
    d.box('dark',[-.516,.001-j*.046,.004],[.045,.003,.009])
    for(const k of sides)d.box('gap',[.904*k,.292+j*.012,.001],[.124,.005,.004])
  }
  for(const [x,y] of layout.annunciators){
    for(const k of sides)d.box('aluminium',[x/1000,(y+22+30*k)/1000,.005],[.385,.003,.012])
    for(let j=0;j<7;j++)d.box('dark',[(x+(j-3)*63)/1000,(y+22)/1000,.007],[.003,.054,.016])
  }
  for(const k of sides) {
    const x=-.337,y=.092
    d.box('darkMetal',[x+.101*k,y,.004],[.005,.243,.008])
    d.box('darkMetal',[x,y+.123*k,.004],[.206,.006,.008])
    for(const s of sides)fastener(d,x+.095*k,y+.116*s,.003)
  }
  for(let j=0;j<3;j++)for(let i=0;i<7;i++){
    if(j===2&&(i===0||i===6))continue
    const x=-.337+(i-3)*.026,y=.045-.026*j
    for(const k of sides){
      d.box('darkMetal',[x+.012*k,y,.002],[.0015,.024,.004])
      d.box('steel',[x,y+.012*k,.002],[.024,.0015,.004])
    }
    d.box('face',[x,y,.003],[.022,.021,.005],.0015)
  }
  for(const [x,y] of [[-.928,-.168],[-.925,-.253],[.928,-.132],[.925,-.214],[.926,-.297]]){
    d.box('face',[x,y-.004,.006],[.097,.035,.011],.003)
    for(const k of sides)d.box('aluminium',[x+k*.051,y-.004,.01],[.003,.043,.024])
  }
  for(let i=0;i<7;i++){
    const x=-.401+i*.132
    d.box('black',[x,.401,.005],[.108,.039,.015],.005)
    d.box('darkMetal',[x,.401,.014],[.091,.024,.009])
    d.box('aluminium',[x,.398,.02],[.088,.003,.003])
  }
}
function dskyDigit(d){d.box('greenDigits',[0,0,0],[.012,.016,.002])}
function warningLight(d){d.box('annunciator',[0,0,.003],[.052,.006,.004])}
// Heat-shield datum. +Y is the launch axis, +Z the unified-hatch side.
// Armalon pans span steel tubing. The restraint and side supports follow
// the three folding couches illustrated on p.72.
function couch(d){
  for(const k of sides){
    const x=k*.247
    d.tube('steel',[[x,.426,.979],[x,.46,.733],[x,.53,-.051],[x,.582,-.146],[x,.892,-.192],[x,.952,-.236],[x,.948,-.564],[x,.894,-.621]],.021,12)
    d.box('consoleRim',[x,.527,-.088],[.044,.134,.185],.022)
    for(const z of [-.114,.619]){
      d.cyl('darkMetal',[x,.517,z],.049,.065,18,across)
      d.cyl('aluminium',[x,.517,z],.026,.079,12,across)
    }
  }
  d.box('cabinCloth',[0,.528,.331],[.465,.046,.871],.018,[5.2,0,0])
  for(const s of sides)d.box('rubber',[s*.185,.569,.378],[.057,.069,.592],.026,[5.2,0,0])
  d.box('rubber',[0,.492,.844],[.348,.086,.312],.038)
  d.box('cabinCloth',[0,.533,.868],[.32,.065,.286],.029,[6,0,0])
  d.box('cabinCloth',[0,.748,-.188],[.459,.416,.064],.023,[-7,0,0])
  d.box('cabinCloth',[0,.928,-.393],[.45,.058,.376],.017)
  d.box('interior',[0,.967,-.676],[.479,.226,.063],.023)
  for(const z of [.745,.04,-.13,-.624])d.cyl('titanium',[0,z<-.3?.901:.471,z],.019,.534,12,across)
}
// Only the outer two couches carry controller armrests. The shoulder
// webbing and lap belt meet at a common lever-operated release.
function armrests(d) {
  for(const k of sides){
    const x=k*.247
    d.cyl('steel',[x,.619,.168],.029,.225,12)
    d.box('cabinCloth',[x,.736,.126],[.084,.067,.301],.026)
    d.box('consoleRim',[x,.738,-.068],[.079,.13,.09],.025)
    d.cyl('iron',[x,.863,-.067],.022,.194,16)
    d.box('rubber',[x,.949,-.065],[.061,.141,.067],.027,[12,0,0])
    d.box('red',[x,.997,-.024],[.029,.029,.024],.009)
  }
}
function harness(d){
  for(const k of sides){
    const across=(points,width,axis)=>d.sheet('webbing',points.map(([x,y,z])=>sides.map(i=>[k*x+(axis?0:i*width),y,z+(axis?i*width:0)])),.006)
    across([[.145,.528,.594],[.161,.611,.602],[.189,.733,.588],[.18,.836,.525],[.179,.89,.456],[.186,.927,.332],[.179,.964,.232],[.111,.979,.161],[.037,.963,.089]],.022,false)
    across([[.239,.567,.019],[.267,.696,.024],[.236,.865,.053],[.192,.921,.066],[.132,.943,.073],[.032,.961,.076]],.027,true)
    d.box('aluminium',[.174*k,.85,.533],[.061,.016,.027],.002,[32,0,0])
    d.box('iron',[.174*k,.859,.533],[.041,.011,.013],.003,[32,0,0])
    d.box('aluminium',[.047*k,.966,.097],[.046,.012,.029],.004)
    d.pipe('darkMetal',[.094*k,.952,.076],.015,.009,.014,14)
  }
  d.box('darkMetal',[0,.967,.082],[.104,.026,.071],.006)
  d.cyl('aluminium',[0,.981,.082],.032,.018,16)
  d.box('red',[0,.996,.074],[.074,.014,.029],.006)
}
function cabinHull(d){
  d.cyl('dark',[0,.248,0],1.74,.04,48)
  d.cyl('interior',[0,.283,0],1.685,.034,48)
  for(const k of sides){
    d.cyl('iron',[0,.376,.715*k],.038,2.164,16,across)
    for(const j of sides){
      d.rod('steel',[k*.994,.42,j*.68],[k*1.433,.389,j*.763],.044)
      d.rod('chrome',[k*.93,.42,j*.669],[k*1.221,.40,j*.731],.028)
      d.rod('darkMetal',[k*.95,.448,j*.691],[k*.975,.277,j*.691],.042)
    }
    d.box('interior',[k*1.208,.85,-.192],[.297,1.08,1.203],.044)
    for(let j=0;j<4;j++){
      const z=-.641+.293*j
      d.box('consoleRim',[k*1.055,.823,z],[.037,.979,.279],.009)
      for(let l=0;l<3;l++){
        d.box('interior',[k*1.024,.518+.298*l,z],[.049,.278,.245],.017)
        d.box('dark',[k*.999,.58+.298*l,z],[.025,.039,.127],.011)
        d.cyl('aluminium',[k*.976,.581+.298*l,z],.008,.124,9,lateral)
        d.box('steel',[k*.995,.521+.298*l,z],[.018,.019,.071])
      }
    }
    // Wings and remote breaker banks wrap around the outer crew.
    d.box('consoleRim',[k*.988,1.137,-.251],[.094,.462,1.026],.028,[0,0,11*k])
    for(let j=0;j<6;j++)for(let i=0;i<9;i++){
      const y=1.021+j*.053,z=-.643+i*.055
      d.cyl('steel',[(.949-.01*j)*k,y,z],.014,.043,10,across)
      d.cyl((i+j)%7?'black':'cream',[(.918-.01*j)*k,y,z],.009,.031,10,across)
    }
    d.cyl('iron',[k*.982,.79,.425],.019,.923,12)
    d.box('interior',[k*.738,.816,-.974],[.52,.993,.336],.061)
    d.box('consoleRim',[k*.739,.947,-.775],[.429,.579,.082],.036)
    for(let i=0;i<7;i++)d.box('dark',[k*.734,.721+i*.069,-.732],[.38,.029,.019])
    for(let j=-1;j<=1;j++)d.cyl('steel',[k*.724+j*.122,.617,-.798],.052,.056,20,normal)
    // Curved cabin insulation and side window recesses.
    d.box('porcelain',[k*.767,.681,1.143],[.396,.879,.15],.051,[-15,0,0])
    d.box('consoleRim',[k*.779,.713,1.035],[.325,.414,.034],.016)
    for(let j=0;j<10;j++){
      d.box('dark',[k*.779,.567+j*.033,1.014],[.287,.012,.044])
    }
    d.rod('consoleRim',[k*.854,1.274,.979],[k*.857,1.24,.594],.027,12)
    d.rod('lamp',[k*.838,1.201,.928],[k*.839,1.201,.653],.009,12)
    d.rod('steel',[k*1.079,1.243,.01],[k*1.091,1.893,.013],.022,10)
    d.box('interior',[k*.901,1.213,.654],[.184,.13,.467],.031)
  }
  for(let j=-2;j<=2;j++)d.cyl('aluminium',[j*.401,.368,.137],.015,1.835,8,lateral)
  d.box('interior',[0,1.394,-.67],[1.764,.403,.388],.062)
  d.box('iron',[0,.91,-1.254],[1.139,1.3,.319],.043)
  d.box('consoleRim',[0,.857,-1.069],[.91,.913,.158],.012)
  for(const k of sides){
    d.pipe('steel',[k*.124,1.056,-.908],.085,.056,.202,24,normal)
    d.pipe('rubber',[k*.124,1.056,-.79],.074,.043,.068,24,normal)
    d.cyl('glass',[k*.124,1.056,-.817],.043,.017,24,normal)
    for(let i=0;i<8;i++)d.box('dark',[.201*k,.494+i*.041,-.979],[.343,.017,.013])
  }
  d.cyl('interior',[0,2.306,0],.736,.211,32)
  d.pipe('steel',[0,2.182,0],.543,.398,.062,40)
  d.cyl('porcelain',[0,2.182,0],.392,.048,40)
  d.ring('dark',[0,2.154,0],.355,.012,32,6)
  d.circle(8,()=>d.cyl('iron',[0,2.147,.321],.018,.026,8))
}
function coverLiner(d) {
  // Hollow pressure shell. The cut follows the side hatch. Keep this mesh
  // separate so the external tower can be omitted in the onboard camera.
  let layer='cone(1.821,.676,2.273,segs=56) | cut(cone(1.792,.641,2.287,segs=56)) | cut(box(1.039,1.5,.961) | rot(-26.5,0,0) | move(0,-1.496,-.275))'
  for(const k of sides){
    layer+=' | cut(box(.504,.725,1.122) | move('+(k*.635)+',-.914,.397))'
    layer+=' | cut(box(1.03,.57,.612) | move('+(k*1.55)+',-.673,-.487))'
  }
  d.add('interior',layer,[0,1.4,0])
  // Each reveal is closed against the conical pressure shell. Without
  // the intersection a nearby aperture can leak a sightline *behind*
  // the opposite window, or vignette the 35° index on the near pane.
  const trim=' | intersect(cone(1.809,.667,2.276,segs=56))'
  for(const k of sides){
    d.add('consoleRim','box(.552,.774,1.174) | cut(box(.485,.701,1.201)) | move('+(k*.635)+',-.914,.435)'+trim,[0,1.4,0])
    d.add('consoleRim','box(1.141,.612,.652) | cut(box(1.171,.54,.593)) | move('+(k*1.563)+',-.673,-.487)'+trim,[0,1.4,0])
  }
  d.add('interior','box(1.12,.359,1.055) | cut(box(.852,.51,.758))',[0,1.05,1.412],[-28.8,0,0])
  d.pipe('interior',[0,.282,0],1.832,1.661,.055,64)
}
export const cabin={...lmCabin,portFrames,commandPanes,hatchDoor,boostMasks,toggle,guard,selector,flightBall,meterNeedle,instrumentPanel,dskyDigit,warningLight,couch,armrests,harness,cabinHull,coverLiner}
