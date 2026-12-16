// A7L cabin gloves in the two sustained, supported grips. Dimensions
// are metres. The wrist remains on the forearm side of the disconnect.
// Unlike a free glove, the material along the palm is compressed flat.
function lmCuff(d){
  d.cyl('iron',[0,.016,0],.059,.039,32)
  d.cyl('blue',[0,.007,0],.062,.013,36)
  for(const y of [-.002,.018])d.ring('aluminium',[0,y,0],.059,.0038,38,7)
  d.cyl('blanket',[0,-.007,0],.047,.018,28)
  for(const y of [-.008,-.013])d.ring('cloth',[0,y,0],.045,.003,28,7)
}
function grip(d,t){
  const stitch='warmStitch'
  d.ball('cloth',[0,-.012,0],[.046,.036,.037],28,18)
  d.ball('suit',[0,-.052,.0006],[.051,.059,.025],26,18)
  d.ball('cloth',[-.031,-.057,.013],[.018,.036,.017],16,12,[-7,0,-14])
  d.box('blanket',[0,-.059,-.006],[.094,.073,.034],.016,undefined,4)
  d.ball('cloth',[.001,-.084,t?.01723:.01832],[.041,.019,.0144],22,14)
  // Molded knuckle reliefs, palm restraint and its stitched return.
  // NASA TN D-8093, fig. 15. The cable runs are under the wrist cover.
  for(const x of [-.039,.039])d.rod('cloth',[x,-.045,-.019],[x,-.08,-.019],.003,8)
  for(const y of [-.041,-.048,-.073])d.rod('cloth',[-.036,y,-.022],[.036,y,-.022],.0027,8)
  d.box('canvas',[0,-.054,-.025],[.088,.015,.004],.0015)
  for(const k of [-1,1]){
    d.tube('canvas',[[k*.041,-.054,-.025],[k*.049,-.055,-.012],[k*.051,-.056,.001],[k*.047,-.057,.015],[k*.035,-.059,.021]],.0055)
    d.rod(stitch,[-.044,-.054+.0055*k,-.0271],[.044,-.054+.0055*k,-.0271],.0004,8)
  }
  d.box('titanium',[.023,-.054,-.0268],[.016,.018,.003],.001)
  d.box('canvas',[.027,-.054,-.0281],[.013,.012,.002])
  // Pads are tangent to the part of the handle beneath each digit.
  // A flexion axis travels with its predecessor. The grip sections
  // at the ends of the tapered TTCA are smaller than in the middle.
  const cx=-.093,cz=.049
  function finger(a,b,r,last){
    d.rod('cloth',a,b,r,16,r*.942)
    d.ball('blanket',a,[r*.98,r,r],14,10)
    if(last)d.ball('blanket',b,[r*.948,r*.98,r*.986],16,11)
    const ring=f=>a.map((v,i)=>v+(b[i]-v)*f)
    for(const f of [.26,.42])d.rod(stitch,ring(f),ring(f+.047),r*(1.018-.063*f),14)
  }
  for(let i=0;i<4;i++){
    const x=(t?[-.041,-.0185,.0185,.041]:[-.0345,-.0115,.0115,.0345])[i]
    const y=[-.087,-.091,-.088,-.082][i]
    let a=[x,y,.011]
    const lengths=[[.042,.027,.022],[.046,.031,.023],[.044,.03,.022],[.036,.022,.02]][i]
    const local=t?[.01362,.01761,.01761,.01362]:[.01809,.01904,.01887,.01863]
    d.rod('cloth',[x*.81,-.052,.001],a,.0122,14,.0118)
    d.rod('blanket',[x*.87,-.067,-.014],[x,-.099,-.007],.0067,10,.0041)
    for(let j=0;j<3;j++){
      const r=[.0112,.0105,.0094][j],l=lengths[j]
      const end=Math.atan2(cx-a[1],cz-a[2])+Math.acos(Math.min(1,(local[i]+r)/Math.hypot(a[1]-cx,a[2]-cz)))
      const b=[x,a[1]-l*Math.cos(end),a[2]+l*Math.sin(end)]
      finger(a,b,r,j===2)
      a=b
    }
  }
  const thumb=[[-.038,-.033,.021],[-.053,-.047,.047],[-.038,-.057,.072],[-.016,t?-.07191:-.07172,.0694]]
  for(let i=0;i<3;i++)finger(thumb[i],thumb[i+1],.014-.001*i,i===2)
}
export const lmGloves={lmCuff,lmThrottleGlove:d=>grip(d,true),lmStickGlove:d=>grip(d,false)}

