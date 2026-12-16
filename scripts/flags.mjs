// Requires librsvg (rsvg-convert) to regenerate. Static textures are included.
import { readFileSync, writeFileSync, copyFileSync, mkdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
const source = 'node_modules/flag-icons'
const out = 'public/assets/flags'
mkdirSync(out,{recursive:true})
const countries = JSON.parse(readFileSync(source+'/country.json')).filter(c=>c.iso || c.code==='xk')
// Maintain ISO alpha-3 values alongside the flag source's alpha-2 keys.
const atlas=JSON.parse(readFileSync('src/data/flags.json','utf8'))
for(const c of countries)if(!atlas.find(a=>a.code===c.code&&a.alpha3?.length===3))throw Error('Missing three-letter code for '+c.name)
writeFileSync('src/data/flags.json',JSON.stringify(countries.map(({name,code})=>({name,code,alpha3:atlas.find(a=>a.code===code).alpha3})),null,2)+'\n')
copyFileSync(source+'/LICENSE',out+'/LICENSE')
for (const c of countries) execFileSync('rsvg-convert',['-w','512','-o',out+'/'+c.code+'.png',source+'/'+c.flag_4x3])
