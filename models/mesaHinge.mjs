// Quad IV. The outer panel is the insulated BACK of the MESA.
// Author in the stowed descent-stage frame so the agency mark keeps
// the same projection as the once-fixed panel. Dimensions in metres.
import {arc,polar,sides} from './kit.mjs'
import {hungHeight} from './lmHardware.mjs'
const mesaBay=7,caseDrop=.35 // which of the eight faces, and m the case sits below the frame it is drawn in

export function recessed(d,finish,y,r,h){
  // Keep the bus's octagonal section in the other seven quadrants.
  // Removing just the trim leaves the old closed tank skin across
  // the bay throat. Cut this recess through all three bus sections.
  const inset=1.063
  const z=Math.SQRT2*r*Math.cos(Math.PI/8)-inset
  const profile=[[inset,1.436],[inset,z]]
  for(let k=1;k<=6;k++){
    const [x,,z]=polar(22.5+k*45,r,0)
    profile.push([x,z])
  }
  profile.push([-inset,z],[-inset,1.436])
  d.frame([0,0,0],-45,()=>d.loft(finish,[[y-h*.5,profile],[y+h*.5,profile]]))
}
export function mesaSill(d){
  d.frame([0,0,0],-45,()=>{
    d.box('blanketBlack',[0,2.244,1.449],[2.129,1.845,.028],.009)
    for(const k of sides){
      d.box('foil',[k*1.077,2.219,1.977],[.042,1.804,1.122],.011)
      d.box('kapton',[k*1.081,2.164,2.556],[.051,1.756,.249],.01)
      d.rod('titanium',[k*1.063,3.024,2.613],[k*1.054,1.42,2.612],.018)
      d.rod('iron',[k*.734,1.491,2.193],[k*.734,1.389,2.973],.033,12)
      d.rod('aluminium',[k*.734,1.407,2.176],[k*.734,1.389,2.973],.017,9)
      d.rod('gold',[k*.734,1.448,2.214],[k*.734,1.511,2.832],.047,9)
      d.cyl('iron',[k*.734,1.389,2.973],.069,.107,18,[0,0,90])
      d.cyl('aluminium',[k*.797,1.389,2.973],.039,.024,16,[0,0,90])
      d.box('iron',[k*.906,3.078,2.119],[.088,.116,.238],.009)
      d.rod('titanium',[k*.906,3.078,2.121],[k*.906,3.183,2.014],.014)
    }
    for(const k of sides)d.rod('iron',[k*.958,3.128,2.187],[k*.958,3.043,2.64],.024)
    d.cyl('gold',[0,3.04,2.646],.039,2.037,18,[0,0,90])
    // The top deck is under the black blanket here as elsewhere (AS11-40-5927).
    d.box('lmBlanket',[0,3.139,1.815],[2.121,.112,.730],.021)
    d.box('gold',[0,3.153,2.156],[2.161,.071,.216],.024)
    d.box('blanket',[0,3.106,1.934],[2.041,.062,.427],.014)
  })
  // Fairlead and keeper on the port side of the forward porch.
  d.rod('steel',[-.467,3.234,2.628],[-.633,3.235,2.628],.022)
  d.rod('iron',[-.621,3.235,2.628],[-.611,3.579,2.574],.014)
  d.cyl('aluminium',[-.611,3.535,2.594],.036,.041,15,[0,0,90])
  d.tube('blanket',[[-.622,3.55,2.573],[-.702,3.424,2.547],[-.842,3.074,2.354],[-1.322,2.977,2.291]],.009)
}
export function mesaCase(d){
  d.frame([0,0,0],-45,()=>d.frame([0,-caseDrop,-.12],0,()=>{
    d.box('darkMetal',[0,1.969,2.825],[2.073,1.718,.053],.016)
    // Separate pressed seams on the thermal protection.
    for(const k of sides){
      d.box('foil',[k*1.012,1.987,2.842],[.056,1.727,.082],.014)
      d.box('kapton',[k*.957,2.016,2.783],[.148,1.617,.159],.018)
      d.rod('steel',[k*.712,1.739,3.093],[k*.712,1.241,2.789],.024)
      d.rod('aluminium',[k*.712,1.739,3.093],[k*.712,1.843,2.79],.019)
      d.cyl('iron',[k*.702,1.739,3.093],.058,.059,14,[0,0,90])
      for(const y of [1.228,1.739,2.324,2.715])d.cyl('iron',[k*.947,y,2.899],.016,.041,10,[90,0,0])
    }
    for(let j=0;j<4;j++){
      const y=1.114+j*.429
      // Crumpled like the bay blankets, but shallow enough to clear the flag.
      const film=j?'hungGold':'hungCopper'
      const rows=arc(13,v=>arc(58,u=>{
        const x=(u-.5)*1.959,h=y+.43*v
        return [x,h,2.872+hungHeight(film,mesaBay,x,h-caseDrop)]
      }))
      d.sheet(film,rows,.008)
    }
    // The flag sits on the half away from the ladder, about two fifths of
    // the way up, 0.56 m wide as measured against the ladder rails
    // (AS11-44-6574 and 6584, both taken from below and seen inverted).
    d.box('lmFlag',[-.5,2.55,2.929],[.56,.3,.017],.005)
    d.box('gold',[0,1.814,2.914],[1.268,.172,.034],.009)
    for(const y of [1.121,2.827])d.box('kapton',[0,y,2.871],[2.036,.028,.064],.007)
  }))
}
export function mesaPull(d){
  // Grip centre is the zero datum, with the straight bar along +Y.
  d.rod('steel',[0,-.071,0],[0,.071,0],.011,14)
  d.cyl('red',[0,0,0],.012,.112,14)
  const arc=Array.from({length:13},(_,i)=>[0,.071*Math.cos(i*Math.PI/12),-.046-.071*Math.sin(i*Math.PI/12)])
  d.tube('red',[[0,.071,0],...arc,[0,-.071,0]],.009,10)
  d.cyl('titanium',[0,0,-.117],.017,.031,10,[0,0,90])
}


// Folded upper strip. The outboard hem remains tucked behind the
// marked back panel until the release line takes the slack out.
export function mesaApron(d){
  d.box('blanketBlack',[0,-.5,0],[2.042,1,.019],.007)
  for(let j=0;j<3;j++){
    const y=-1+j/3
    d.box(['foil','kapton','brightGold'][j],[0,y+.164,.023],[2.027,.33,.022],.007)
    for(let i=0;i<3;i++)d.box('gold',[0,y+.048+.104*i,.039],[2.018,.009,.013],.002)
  }
  for(const x of [-.986,-.523,.504,.986])d.box('blanket',[x,-.49,.039],[.027,.981,.009],.002)
  d.box('gold',[0,-.97,.045],[2.034,.057,.02],.005)
}

