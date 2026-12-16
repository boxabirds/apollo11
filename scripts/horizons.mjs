import {execFileSync} from 'node:child_process'
import {readFileSync,writeFileSync,existsSync}from'node:fs'
for(const [body,target,origin] of [['moon',301,399],['earth',399,301]]){
const args=new URLSearchParams({format:'text',COMMAND:String(target),OBJ_DATA:'NO',MAKE_EPHEM:'YES',EPHEM_TYPE:'OBSERVER',CENTER:"'500@"+origin+"'",START_TIME:"'1969-07-16 12:00'",STOP_TIME:"'1969-07-25 00:00'",STEP_SIZE:"'3 h'",QUANTITIES:"'14,15,17,20,32'",RANGE_UNITS:"'KM'",CSV_FORMAT:'YES'})
const url='https://ssd.jpl.nasa.gov/api/horizons.api?'+args
console.log(url)
if(!existsSync('scripts/inputs/ephemeris/'+body+'.csv'))execFileSync('curl',['--retry','7','--retry-all-errors','--connect-timeout','5','--max-time','22','-fsSL',url,'-o','scripts/inputs/ephemeris/'+body+'.csv'])
}
// Cartographic sub-observer and sub-Sun positions in the mean Earth
// lunar frame (Moon) and terrestrial frame (Earth). Positive east.
const rows=body=>readFileSync('scripts/inputs/ephemeris/'+body+'.csv','utf8').split('$$SOE')[1]
.split('$$EOE')[0].trim().split('\n').map(line=>line.split(',').map(Number))
const earth=rows('earth')
const points=rows('moon').map((m,i)=>[...m.slice(3,7),m[9],...earth[i].slice(3,7)].map(x=>+x.toFixed(5)))
if(points.length!==69||!points.every(row=>row.length===9&&row.every(Number.isFinite)))throw Error('Horizons query failed')
writeFileSync('src/data/horizons.json','[\n'+points.map(p=>'  '+JSON.stringify(p)).join(',\n')+'\n]\n')
