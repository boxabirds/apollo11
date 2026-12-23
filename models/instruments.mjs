// EASEP • Apollo 11 press kit figures 147–150, Crew Handbook §3.2,
// NASM pallet survey (Allan Needell), AS11-40-5942, 5947, 5952, 5953.
// Both pallets lie in XY-facing elevations when on end. Their common +Z
// end carries the handgrip and their -Z edge is the tipping fulcrum.
import {bayFittings} from './seq.mjs'
import {arc,around,sides} from './kit.mjs'

const X=[0,0,90],Z=[90,0,0]
function pallet(d,pse){
  const w=pse?.61:.686,h=pse?.19:.065,l=pse?.667:.66
  d.box('cream',[0,h*.5+.023,0],[w-.036,h,l-.024],.008)
  for(const k of sides){
    const x=k*(w*.5-.014)
    d.box('chalk',[x,h*.5+.026,0],[.024,h+.022,l-.01],.004)
    d.box('aluminium',[0,h*.5+.023,k*(l*.5-.012)],[w-.057,h,.023])
    d.box('chalk',[0,.018,k*.187],[w-.014,.022,.035])
    for(const s of sides){
      d.box('steel',[x,.012,s*(l*.5-.025)],[.026,.024,.044])
      d.cyl('iron',[x,.009,s*.187],.013,.018,8)
      d.rod('iron',[x-.009*s,h+.026,.274*s],[x-.009*s,h+.026,.278*s],.008,6)
      for(let j=0;j<3;j++){
        d.cyl('steel',[k*(w*.5-.0015),h+.024,s*(.298-j*.092)],.005,.004,6,X)
      }
    }
    d.box('aluminium',[k*.13,.114,.327],[.025,.087,.023])
    d.rod('chalk',[k*.13,.146,.327],[k*.13,.146,.415],.013)
  }
  d.rod('aluminium',[-.142,.146,.415],[.142,.146,.415],.013)
  d.rod('blanket',[-.096,.146,.415],[.096,.146,.415],.018,12)
  d.box('chalk',[0,h+.023,0],[w-.062,.013,l-.034])
  if(pse){
    // Vertical fins at the bottom of the flanges visible during the carry.
    for(const k of sides){
      d.box('chalk',[0,.015,k*.196],[w-.021,.022,.042])
      for(let i=0;i<10;i++)d.cyl('iron',[(i-4.5)*.055,.003,k*.196],.009,.003,10)
    }
    d.box('cream',[0,.012,0],[.124,.022,.156],.003)
    for(const k of sides)for(let i=0;i<3;i++)d.box(i?'gray':'red',[k*.026,0,.05*(i-1)],[.032,.003,.037])
  }
}
function compass(d,x,y,z,pse=false){
  d.frame([x,y,z],pse?-90:0,()=>{
    d.box('cream',[0,-.003,0],[.106,.009,.109],.003)
    // The PSE compass rose casts three parallel shadows. The reflector
    // has a single alignment pin on a partial Sun compass.
    for(const dx of pse?[-.021,0,.021]:[0]){
      d.rod('titanium',[dx,0,-.037],[dx,.021,-.037],.0017)
      d.ball('chrome',[dx,.021,-.037],[.0022,.0022,.0022],8,4)
    }
    // 5° marks radiate from the foot of the pin.
    for(let i=-4;i<=4;i++){
      d.frame([0,0,-.037],i*5,()=>{
        const r=i%2?.008:.015
        d.box(i?'dark':'red',[0,.002,.08-r*.5],[.0013,.001,r])
      })
    }
    d.box('red',[0,.002,-.001],[.0015,.001,.069])
  })
}
function reflector(d){
  pallet(d,false)
  // Rear support and cross tube stand against the soil during unpacking.
  d.tube('chalk',[[-.282,.074,-.312],[-.282,.28,-.312],[-.226,.336,-.312],
    [.226,.336,-.312],[.282,.28,-.312],[.282,.074,-.312]],.012)
  for(const k of sides){
    const x=k*.272
    d.box('aluminium',[x,.099,-.281],[.058,.041,.071],.006)
    d.box('chalk',[x,.118,.197],[.047,.051,.077],.004)
    d.rod('steel',[x,.136,.213],[k*.209,.136,.213],.015,10)
    d.cyl('chrome',[x,.136,.213],.018,.011,8,X)
    d.rod('chalk',[x,.092,.166],[x,.129,.211],.016)
    d.rod('iron',[x,.092,-.201],[x,.118,-.255],.007)
    d.box('aluminium',[x,.102,-.112],[.013,.016,.119])
    d.box('chalk',[k*.299,.105,.026],[.033,.023,.144],.003)
    d.cyl('chrome',[k*.299,.12,.084],.006,.008,6)
    d.rod('gold',[k*.318,.124,-.297],[k*.318,.124,.131],.004)
    for(let i=0;i<7;i++)d.box(i===4?'red':'dark',[k*.3,.119,.06-i*.015],[.018,.008,.002])
  }
  d.box('chalk',[-.305,.143,.073],[.095,.056,.082],.004)
  d.cyl('steel',[-.305,.177,.073],.033,.027,24)
  d.cyl('window',[-.305,.192,.073],.029,.006,32)
  for(const r of [.014,.023])d.ring('cream',[-.305,.196,.073],r,.00085,32,4)
  compass(d,-.305,.184,-.067)
  d.box('aluminium',[-.305,.161,-.067],[.095,.041,.109])
  d.rod('steel',[-.316,.084,-.09],[-.316,.155,-.09],.009)
  d.box('chalk',[.055,.186,.277],[.024,.172,.029],.003)
  d.box('iron',[.055,.232,.262],[.017,.059,.005])
  for(let i=0;i<7;i++)d.box(i===3?'red':'pearl',[.055,.204+.008*i,.258],[.01,.002,.007])
}
function laserBubble(d){
  d.ball('cream',[0,0,0],[.0062,.0021,.0062],12,5)
  d.ring('mirror',[0,0,0],.006,.0012,12,5)
}
function laserPanel(d){
  // The front trunnion is the origin. The retainer inserts are instanced.
  d.box('chalk',[0,.001,-.216],[.47,.073,.468],.006)
  d.box('darkMetal',[0,.039,-.216],[.461,.005,.459],.001)
  for(const k of sides){
    d.box('aluminium',[k*.235,.009,-.216],[.009,.067,.469])
    d.rod('chalk',[k*.231,.044,.018],[k*.231,.044,-.45],.003)
    d.box('aluminium',[0,.009,k*.234-.216],[.47,.067,.009])
    d.cyl('chrome',[k*.239,0,0],.015,.014,12,X)
    for(let i=0;i<8;i++)d.cyl('iron',[k*.24,.006,-.035-i*.056],.004,.006,6,X)
  }
}
function laserCube(d){
  // 38 mm fused-silica aperture recessed inside an anodised aluminium
  // retainer. The small dark bevel at the mouth stays visible at a slant.
  d.pipe('aluminium',[0,.002,0],.0216,.019,.005,16)
  d.cyl('silica',[0,0,0],.019,.0018,16)
}
function laserCover(d){
  d.box('blanket',[0,0,0],[.483,.015,.478],.007)
  for(const k of sides){
    d.box('aluminium',[k*.234,0,0],[.014,.019,.464])
    d.box('aluminium',[0,0,k*.231],[.47,.019,.009])
    d.box('cream',[.0,.008,k*.13],[.413,.006,.034],0,[0,k*18,0])
  }
  d.box('gold',[-.088,.009,.168],[.047,.012,.09])
  d.rod('steel',[-.088,.012,.206],[-.088,.026,.21],.005)
}
function laserRing(d){
  // Rounded pull, long enough to take four insulated fingers. The
  // clear opening is fitted to the glove. Arc and webbing lengths
  // are reconstructions of the lanyard shown in the crew procedure.
  for(const k of sides){
    d.rod('red',[-.051,k*.038,0],[.051,k*.038,0],.005,10)
    d.tube('red',arc(12,u=>[k*(.051+.038*Math.sin(Math.PI*u)),.038*Math.cos(Math.PI*u),0]),.005)
  }
  d.box('cream',[0,-.038,0],[.015,.008,.012],.002)
}
function laserCrank(d){
  d.rod('aluminium',[0,0,-.091],[0,0,0],.011,10)
  d.rod('chalk',[-.072,0,0],[.072,0,0],.016,10)
  d.rod('caution',[-.056,0,0],[.056,0,0],.017,10)
  d.box('iron',[0,0,-.035],[.021,.029,.023])
}
function scienceLever(d){
  // Origin is the sliding grip. Inner sections and their retaining shoe
  // are drawn separately so the same pull can tip both pallets.
  d.cyl('chalk',[0,-.132,0],.013,.264,12)
  d.cyl('iron',[0,-.244,0],.014,.018,12)
  d.cyl('steel',[0,-.022,0],.018,.042,12)
  d.rod('chalk',[-.112,0,0],[.112,0,0],.016,10)
  d.rod('blanket',[-.089,0,0],[.089,0,0],.018,10)
}
// EASEP-MT-01 §3-13 identifies a release at the outboard side of
// the LRRR handle. The PSEP uses a quarter-turn lock instead. The
// two recessed plungers, clearance and trigger travel are estimated.
function laserTrigger(d){
  d.rod('red',[-.021,0,0],[.021,0,0],.0038,12)
  for(const k of sides){
    d.cyl('chrome',[.017*k,.008,0],.0023,.016,10)
    d.cyl('iron',[.017*k,.015,0],.0028,.002,10)
  }
}
function scienceTube(d){
  d.cyl('aluminium',[0,.5,0],.016,1,10)
  d.cyl('chrome',[0,.964,0],.019,.072,10)
}
function sciencePivot(d){
  d.box('chalk',[0,0,0],[.072,.057,.049],.006)
  d.cyl('iron',[0,0,0],.017,.094,10,X)
}
function scienceBoom(d){
  // Detachable hockey stick and spring catch.
  d.tube('aluminium',[[0,-.181,0],[0,.073,0],[0,.101,.023],[0,.101,.229]],.013)
  d.cyl('cream',[0,-.076,0],.016,.145,10)
  d.box('chalk',[0,.101,.212],[.049,.042,.055],.005)
  d.ball('chrome',[0,.099,.251],[.014,.014,.014],10,5)
  d.ring('red',[0,-.179,.028],.026,.004,14,5,Z)
}
function sciencePin(d){
  d.rod('steel',[0,-.079,0],[0,-.025,0],.004)
  d.ring('red',[0,0,0],.032,.004,16,6,Z)
}

// NASA SP-214 figs. 10-1 and 10-2 and EASEP Crew Handbook fig. 2.2.3-1.
// A horizontal plate carries three strips. The nickel thermometer sits
// on the north face. The housing clearances are scaled from the figures.
function detector(d){
  d.frame([-.119,.221,.257],0,()=>{
    d.box('chalk',[0,.009,0],[.124,.018,.072],.002)
    d.box('blanket',[0,.068,0],[.086,.103,.064],.004)
    d.box('dark',[0,.12,0],[.079,.002,.056])
    for(let j=-1;j<=1;j++){
      d.box(j<0?'solar':'solarBlue',[0,.122,j*.018],[.076,.002,.016])
      d.box('steel',[-.034,.1236,j*.018],[.001,.001,.016])
    }
    d.box('pearl',[0,.071,-.032],[.053,.081,.004],.001)
    for(const k of sides){
      d.cyl('iron',[k*.055,.018,0],.004,.005,6)
      d.cyl('steel',[0,.071+k*.033,-.035],.004,.003,8,Z)
    }
    d.tube('iron',[[.042,.029,0],[.057,.029,-.016],[.07,.018,-.04],[.094,.018,-.042]],.0035)
  })
}
// Reconstructed stowage seats. The boom head slides out of an
// open saddle, while the short release pin runs through the rim.
function releaseSeats(d){
  d.box('titanium',[.025,.224,.257],[.048,.012,.044],.003)
  for(const k of sides){
    d.cyl('steel',[.025+k*.018,.231,.257],.003,.004,8)
    d.rod('aluminium',[.025+k*.012,.228,.257],[.025+k*.012,.477,.189],.0045,10)
  }
  d.rod('steel',[.013,.23,.274],[.037,.47,.203],.0025,8)
  d.box('titanium',[.025,.481,.189],[.06,.009,.042],.002)
  d.box('blanket',[.025,.486,.189],[.046,.001,.04])
  for(const k of sides){
    d.box('titanium',[.025+k*.028,.497,.189],[.004,.031,.042],.001)
    d.cyl('steel',[.025+k*.03,.497,.189],.004,.003,8,X)
  }
  d.box('titanium',[.247,.094,.337],[.043,.039,.01],.002)
  for(const k of sides)d.cyl('steel',[.247+k*.016,.094,.344],.003,.005,8,Z)
  d.pipe('iron',[.247,.095,.35],.011,.006,.016,14,Z)
  d.pipe('aluminium',[.247,.095,.358],.012,.006,.004,14,Z)
}
function seismic(d){
  pallet(d,true)
  releaseSeats(d)
  detector(d)
  // Passive seismic experiment. The thermally isolated sensor is a
  // cylindrical copper shroud with folded top foil and a triple pin.
  d.cyl('titanium',[0,.238,-.036],.142,.026,28)
  d.frame([0,.249,-.036],0,()=>{
    const radius=(a,j)=>.1395+.0023*Math.sin(13*a+j*.179)+.0013*Math.cos(21*a+j*.42)
    const rows=arc(5,(t,j)=>[t*.222,Array.from({length:64},(_,i)=>{
      const a=i*Math.PI/32,r=radius(a,j)
      return [r*Math.cos(a),r*Math.sin(a)]
    })])
    d.loft('copperFilm',rows)
    for(const y of [.008,.219])d.ring('kapton',[0,y,0],.141,.004,36,5)
    d.cyl('gold',[0,.227,0],.137,.006,32)
    d.cyl('iron',[0,.231,0],.129,.004,32)
    d.cyl('aluminium',[0,.234,0],.122,.006,32)
    compass(d,0,.24,-.012,true)
    d.cyl('titanium',[0,.246,.067],.023,.009,20)
    d.cyl('chrome',[0,.251,.067],.019,.004,20)
    d.ball('steel',[0,.252,.067],[.019,.0032,.019],20,8)
    d.ring('cream',[0,.254,.067],.02,.0028,24,6)
  })
  for(const k of sides){
    d.cyl('chalk',[k*.165,.274,.137],.046,.102,16)
    d.cyl('gold',[k*.165,.326,.137],.047,.01,16)
    d.ring('steel',[k*.165,.237,.137],.049,.004,16,4)
    d.tube('cream',[[k*.16,.263,.174],[k*.117,.256,.21],[k*.067,.25,.206],[0,.272,.18],[0,.33,.101]],.008)
    d.box('iron',[k*.165,.237,-.239],[.079,.029,.113],.006)
    d.rod('chalk',[k*.165,.243,-.239],[k*.171,.276,-.104],.009)
    d.box('gold',[k*.08,.237,-.274],[.081,.026,.05],.004)
    d.tube('iron',[[k*.083,.235,-.258],[k*.094,.261,-.196],[k*.086,.326,-.142]],.004)
    d.rod('chalk',[k*.095,.221,-.29],[k*.095,.221,.298],.011)
    d.box('aluminium',[k*.225,.239,.048],[.02,.037,.476],.004)
    for(const end of sides){
      d.cyl('steel',[k*.224,.24,end*.139],.016,.039,8,Z)
      d.rod('iron',[k*.201,.257,end*.18],[k*.247,.257,end*.18],.005)
    }
  }
  d.box('chalk',[.164,.244,.244],[.078,.081,.055],.008)
  d.cyl('iron',[.164,.284,.244],.033,.022,14)
  d.tube('gap',[[.164,.284,.244],[.149,.306,.224],[.13,.301,.228],[.105,.277,.218],[.062,.265,.216]],.006)
}
function seismoBall(d){
  d.ball('chrome',[0,0,0],[.0047,.0047,.0047],16,8)
}
function seismoCatch(d){
  d.box('chalk',[0,-.033,0],[.021,.065,.024],.003)
  d.cyl('iron',[0,0,0],.012,.029,10,Z)
  d.box('aluminium',[.014,-.064,0],[.046,.019,.027])
  d.cyl('steel',[.028,-.064,0],.011,.029,8,Z)
  d.box('red',[0,.018,0],[.041,.025,.025],.003)
}
function seismoAntenna(d){
  d.cyl('steel',[0,.144,0],.012,.303,12)
  d.cyl('chalk',[0,.394,0],.018,.275,16)
  d.cyl('aluminium',[0,.237,0],.046,.038,16)
  d.cyl('gray',[0,.26,0],.039,.008,16)
  d.cyl('chalk',[0,.128,0],.019,.021,12)
  d.ball('chalk',[0,.529,0],[.018,.019,.018],16,8)
  d.tube('gap',[[0,0,0],[-.028,.034,.006],[-.026,.128,0],[-.015,.2,-.01],[0,.225,0]],.004)
}
function seismoStrap(d){
  // EASEP Crew Handbook p.32, steps c–d. The pull pin,
  // working loop and bracket come away together. The stand-off
  // leaves room for the pressure glove above the retaining rail.
  // The two shoes span the edges of all three folded leaves.
  d.box('cream',[0,.036,0],[.029,.034,.575],.003)
  for(let i=0;i<15;i++)d.cyl('iron',[0,.054,.034*(i-7)],.008,.003,10)
  for(const k of sides){
    d.box('aluminium',[0,.024,k*.269],[.096,.01,.029],.002)
    for(const s of sides){
      d.box('steel',[s*.031,.03,k*.269],[.024,.004,.015],.001)
      d.cyl('iron',[s*.031,.034,k*.269],.005,.005,10)
      d.rod('aluminium',[s*.029,.031,k*.269],[s*.012,.045,k*.269],.003,8)
    }
  }
  d.box('titanium',[0,.058,.19],[.043,.016,.027],.003)
  d.rod('steel',[-.097,.054,.19],[.097,.054,.19],.0045,12)
  for(const k of sides){
    const x=.096*k
    d.cyl('iron',[x,.054,.19],.007,.012,12,X)
    d.rod('steel',[x,.054,.19],[x,.122,.337],.0036,10)
    d.ball('red',[x,.122,.337],[.005,.005,.005],10,6)
    d.cyl('titanium',[x,.054,.19],.003,.015,8,X)
  }
  d.rod('red',[-.096,.122,.337],[.096,.122,.337],.005,14)
  d.cyl('steel',[0,.062,.19],.005,.019,10)
  d.pipe('red',[0,.072,.19],.008,.005,.003,14)
}
function solarWing(d){
  // NASM dimensions per segment. +X catches the sun. Each 420-cell
  // laminate has thirty rows, fourteen cells per row and two edge buses.
  d.box('chalk',[0,0,0],[.0127,.33,.603],.002)
  d.box('dark',[.0065,0,0],[.002,.299,.596])
  for(let i=0;i<30;i++){
    const z=(i-14.5)*.0198
    for(let j=0;j<14;j++){
      const y=(j-6.5)*.02115
      d.box((3*i+j*j)%7===1?'solar':'solarBlue',[.0083,y,z],[.0019,.0205,.0191])
    }
    d.box('steel',[.00945,0,z-.0081],[.00055,.296,.00049])
  }
  for(const k of sides){
    d.box('gold',[.007,k*.152,0],[.002,.004,.587])
    d.box('aluminium',[-.006,k*.161,0],[.009,.009,.609])
    d.box('aluminium',[-.006,0,k*.295],[.009,.328,.017])
    d.box('steel',[.009,0,k*.3],[.009,.316,.005])
    d.rod('aluminium',[-.008,k*.116,0],[-.008,k*.116,.291],.004,6)
    for(const end of sides)d.cyl('iron',[0,k*.126,end*.304],.008,.044,8)
  }
}
function seismoLink(d){
  d.box('chalk',[0,.5,0],[.024,1,.013])
  d.cyl('steel',[0,.98,0],.016,.029,8,Z)
  d.cyl('darkMetal',[0,.98,0],.007,.033,8,Z)
  for(let j=1;j<9;j++)d.cyl('titanium',[0,j*.106,0],.006,.014,8,Z)
}
function seqSide(d){
  d.box('copperFilm',[.126,0,0],[.252,1.026,.039],.008)
  d.box('blanketBlack',[.126,0,-.021],[.224,.968,.013],.004)
  d.box('foil',[.012,0,.02],[.024,1.025,.016])
  d.box('iron',[.223,0,.019],[.034,1.014,.017])
  for(const k of sides){
    d.cyl('steel',[0,k*.381,0],.016,.136,10)
    d.rod('steel',[.028,k*.405,-.037],[.215,k*.405,-.037],.009)
  }
  d.box('gold',[.216,-.343,.039],[.062,.127,.037],.004)
}
function seqLeaf(upper){
  return d=>{
    const w=1.34,h=.51
    d.box('blanketBlack',[0,-.255,0],[w,h,.023],.01)
    d.box('iron',[0,-.255,-.012],[w-.038,h-.039,.014],.005)
    d.rod('steel',[-.676,0,0],[.688,0,0],.014)
    d.loft('insulation',arc(6,(v,j)=>[-h+.012+(h-.025)*v,[
      ...arc(15,(u,i)=>[(u-.5)*(w-.013),.023+.0068*Math.sin(138.9*u+5*v)*Math.cos(j*2.91+i*.78)]),
      [.663,.012],[-.663,.012]]]))
    for(const k of sides){
      d.box('kapton',[k*(w*.5-.019),-.257,.025],[.022,.492,.015])
      for(let i=0;i<3;i++)d.cyl('steel',[k*.651,-.083-.172*i,.034],.008,.011,6,Z)
      d.box('aluminium',[k*.664,-.256,-.018],[.016,.486,.024])
      d.rod('aluminium',[k*.46,0,0],[k*.589,0,0],.021)
      d.rod('iron',[k*.644,-.461,-.024],[k*.531,-.056,-.023],.013)
    }
    for(const y of [-.044,-.473]){
      d.box('rubber',[0,y,.031],[1.273,.028,.013])
      d.rod('steel',[-.606,y,-.023],[.602,y,-.023],.013)
    }
    if(!upper){
      d.box('tape',[0,-.502,.023],[1.316,.017,.017])
      for(const k of sides){
        d.box('gold',[k*.391,-.488,.007],[.07,.061,.065],.003)
        d.cyl('chrome',[k*.391,-.489,.042],.016,.008,8,Z)
      }
    }
  }
}
function seqTape(d){
  d.box('cloth',[0,.5,0],[.022,1,.002])
}
function seqStripe(d){
  d.box('cream',[0,.5,0],[.022,1,.003])
  // One dark mark on each link: slack.ts draws a line in many short ones.
  d.box('gap',[0,.25,0],[.022,.5,.004])
}
function foilSleeve(d){
  // A hollow PTFE pouch with sealed seams and a reinforced open mouth.
  d.pipe('blanket',[0,.19,0],.036,.034,.38,20)
  d.cyl('cream',[0,.002,0],.036,.004,20)
  for(const k of sides){
    const seam=arc(16,t=>[.037*k,.374*t,.0036*Math.cos(24*t)])
    d.tube('cream',seam,.004)
  }
  d.ring('gray',[0,.354,0],.037,.002,20,4)
  d.pipe('cream',[0,.375,0],.038,.034,.021,20)
  d.box('chalk',[0,.112,.032],[.041,.067,.009],.002)
  for(let i=0;i<4;i++)d.box('dark',[0,.09+i*.012,.037],[.029,.003,.002])
}
export const instruments={...bayFittings,reflector,laserPanel,laserBubble,laserCube,laserCover,laserRing,laserCrank,seismic,seismoAntenna,seismoBall,seismoCatch,
  seismoStrap,solarWing,seismoLink,scienceLever,laserTrigger,sciencePivot,scienceTube,sciencePin,scienceBoom,seqSide,seqUpper:seqLeaf(true),
  seqLower:seqLeaf(false),seqTape,seqStripe,foilSleeve}

