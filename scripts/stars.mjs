// The sky's stars and planets, in the flight's inertial frame: the mean
// equator and equinox of launch day (see scripts/moon-motion.mjs).
// Stars: the Yale Bright Star Catalogue, 5th revised edition (Hoffleit and
// Warren 1991), J2000 positions, every star to V 6.0, about the naked-eye limit.
// Planets: JPL Horizons astrometric (ICRF) places from the Earth's centre,
// every six hours from 1969-07-16 12:00 UT, with apparent magnitude.
// Re-run from the project root. The game only needs the shipped outputs.
import {execFileSync} from 'node:child_process'
import {readFileSync,writeFileSync,existsSync,mkdirSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'

const folder='scripts/inputs/stars/'
mkdirSync(folder,{recursive:true})
function fetch(url,file){
  if(!existsSync(folder+file))execFileSync('curl',['--retry','7','--retry-all-errors','--connect-timeout','5','--max-time','60','-fsSL',url,'-o',folder+file])
  return readFileSync(folder+file)
}

// IAU 1976 precession from J2000 to the launch epoch, as for the Moon and Sun.
const sec=Math.PI/(180*3600)
const t=(2440419+5520/86400-2451545)/36525
const zeta=(2306.2181+.30188*t+.017998*t*t)*t*sec
const z=(2306.2181+1.09468*t+.018203*t*t)*t*sec
const theta=(2004.3109-.42665*t-.041833*t*t)*t*sec
const {cos,sin}=Math
const east=([x,y,w],a)=>[x*cos(a)-y*sin(a),x*sin(a)+y*cos(a),w]
const ofDate=v=>{
  const a=east(v,zeta)
  return east([a[0]*cos(theta)-a[2]*sin(theta),a[1],a[0]*sin(theta)+a[2]*cos(theta)],z)
}
const direction=(ra,dec)=>[cos(dec)*cos(ra),cos(dec)*sin(ra),sin(dec)]
const years=t*100 // from J2000 back to launch, negative

const faintest=6
const catalogue=gunzipSync(fetch('http://tdc-www.harvard.edu/catalogs/bsc5.dat.gz','bsc5.dat.gz')).toString('latin1').split('\n')
const stars=[]
for(const line of catalogue){
  const field=(a,b)=>line.slice(a-1,b).trim()
  if(!field(76,77)||!field(103,107)||+field(103,107)>faintest)continue // novae and galaxies kept by number only
  const ra=(+field(76,77)+field(78,79)/60+field(80,83)/3600)*15*Math.PI/180
  const dec=(field(84,84)==='-'?-1:1)*(+field(85,86)+field(87,88)/60+field(89,90)/3600)*Math.PI/180
  // The catalogue's motion in RA is projected on the sky (cos δ dα/dt).
  const pmRa=+(field(149,154)||0),pmDec=+(field(155,160)||0)
  const v=ofDate(direction(ra+pmRa*years*sec/Math.max(.01,cos(dec)),dec+pmDec*years*sec))
  const bv=field(110,114)===''?.6:+field(110,114)
  stars.push([...v,+field(103,107),bv])
}
stars.sort((a,b)=>a[3]-b[3])
// Unit vector to 1/32767, about 6 arcseconds; magnitude and colour to 0.001.
const out=new Int16Array(stars.length*5)
stars.forEach((s,i)=>out.set([...s.slice(0,3).map(x=>Math.round(x*32767)),Math.round(s[3]*1000),Math.round(s[4]*1000)],i*5))
writeFileSync('public/assets/world/stars.bin',out)
console.log(stars.length,'stars, brightest',stars[0][3],'faintest',stars.at(-1)[3])

const planets={}
for(const [name,id] of [['Mercury',199],['Venus',299],['Mars',499],['Jupiter',599],['Saturn',699]]){
  const options=new URLSearchParams({format:'text',COMMAND:`'${id}'`,OBJ_DATA:"'NO'",MAKE_EPHEM:"'YES'",EPHEM_TYPE:"'OBSERVER'",CENTER:"'500@399'",
    START_TIME:"'1969-07-16 12:00'",STOP_TIME:"'1969-07-25 00:00'",STEP_SIZE:"'6 h'",TIME_TYPE:"'UT'",QUANTITIES:"'1,9'",ANG_FORMAT:"'DEG'",CSV_FORMAT:"'YES'",EXTRA_PREC:"'YES'"})
  const text=fetch('https://ssd.jpl.nasa.gov/api/horizons.api?'+options,name.toLowerCase()+'.txt').toString()
  const rows=text.split('$$SOE')[1].split('$$EOE')[0].trim().split('\n').map(l=>l.split(',').map(x=>x.trim()))
  if(rows.length!==35)throw Error('Horizons query failed for '+name)
  planets[name]=rows.map(r=>[...ofDate(direction(r[3]*Math.PI/180,r[4]*Math.PI/180)).map(x=>+x.toFixed(6)),+r[5]])
}
writeFileSync('src/data/planets.json',JSON.stringify(planets).replace(/\],"/g,'],\n"')+'\n')
