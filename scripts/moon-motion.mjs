// Geometric geocentric vectors, DE441. No light-time or aberration.
// Re-run from the project root. The game only needs the shipped JSON.
import {execFileSync} from 'node:child_process'
import {readFileSync,writeFileSync,existsSync,mkdirSync} from 'node:fs'
function vectors(name,id){
  const file='scripts/inputs/ephemeris/'+name+'-vector.csv'
  if(!existsSync(file)){
    mkdirSync('scripts/inputs/ephemeris',{recursive:true})
    const options=new URLSearchParams({
      format:'text',COMMAND:id,OBJ_DATA:'NO',MAKE_EPHEM:'YES',EPHEM_TYPE:'VECTORS',CENTER:"'500@399'",
      START_TIME:"'1969-07-16 12:00'",STOP_TIME:"'1969-07-25 00:00'",TIME_TYPE:'UT',STEP_SIZE:"'3 h'",
      VEC_TABLE:'2',VEC_CORR:'NONE',CSV_FORMAT:'YES'
    })
    const url='https://ssd.jpl.nasa.gov/api/horizons.api?'+options
    execFileSync('curl',['--retry','7','--retry-all-errors','--connect-timeout','5','--max-time','22','-fsSL',url,'-o',file])
  }
  const records=readFileSync(file,'utf8').split('$$SOE')[1].split('$$EOE')[0].trim().split('\n')
  const points=records.map(line=>line.split(',').slice(2,8).map(v=>Number(v)*1000))
  if(points.length!==69||!points.every(row=>row.length===6&&row.every(Number.isFinite)))throw Error('Horizons query failed')
  return points
}

// J2000 ecliptic → J2000 equator → mean equator of launch, using IAU
// 1976 precession. Rotate velocities and positions by the same *fixed*
// matrix so no rotating-frame acceleration appears in the integration.
const sec=Math.PI/(180*3600)
const t=(2440419+5520/86400-2451545)/36525
const eps=84381.448*sec
const zeta=(2306.2181+.30188*t+.017998*t*t)*t*sec
const z=(2306.2181+1.09468*t+.018203*t*t)*t*sec
const theta=(2004.3109-.42665*t-.041833*t*t)*t*sec
const {cos,sin}=Math
const east=([x,y,z],a)=>[x*cos(a)-y*sin(a),x*sin(a)+y*cos(a),z]
function ofDate([x,y,w]){
  const a=east([x,y*cos(eps)-w*sin(eps),y*sin(eps)+w*cos(eps)],zeta)
  return east([a[0]*cos(theta)-a[2]*sin(theta),a[1],a[0]*sin(theta)+a[2]*cos(theta)],z)
}
for(const [name,id] of [['moon','301'],['sun','10']]){
  const data=vectors(name,id).map(v=>[...ofDate(v),...ofDate(v.slice(3))]
    .map((x,j)=>+x.toFixed(j<3?3:8)))
  writeFileSync('src/data/'+name+'Motion.json','[\n'+data.map(p=>'  '+JSON.stringify(p)).join(',\n')+'\n]\n')
}
