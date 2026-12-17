import {esc} from './html.ts'
import {newTab} from './links.ts'
import type {Library} from '../learn/types.ts'

/** The credits, kept as data in src/data/credits.json. No DOM here, so
 * tests can render them. Learn's own references are listed at the end,
 * read from the library itself so that nothing is copied by hand. */
export const groupNames=['Mission record','Imagery and data','Models and voices','Music','Software']
export interface CreditRow{name:string,use:string,licence:string,url?:string,notice?:string,assets?:string[]}
export interface Credits{creator:{name:string,url:string},groups:{name:string,rows:CreditRow[]}[]}

/** An asset pattern, relative to public/assets: a folder ending in "/",
 * a name with "*" for any run of characters but "/", or a file. */
export function covers(pattern:string,file:string){
  if(pattern.endsWith('/'))return file.startsWith(pattern)
  if(!pattern.includes('*'))return file===pattern
  const parts=pattern.split('*').map(p=>p.replace(/[.+?^${}()|[\]\\]/g,'\\$&'))
  return new RegExp('^'+parts.join('[^/]*')+'$').test(file)
}
/** The project has no record of this licence. Say so, never guess. */
export const notRecorded=(r:CreditRow)=>/not recorded/.test(r.licence)
function licence(r:CreditRow){
  if(r.licence.startsWith('not recorded'))return 'Licence '+r.licence
  return notRecorded(r)?r.licence[0].toUpperCase()+r.licence.slice(1):'Licence: '+r.licence
}
const link=(url:string,text:string)=>'<a href="'+esc(url)+'"'+newTab+'>'+text+'</a>'

/** base: where public/assets is served, for the licence notices shipped with the game. */
export function creditsBody(c:Credits,base:string){
  const row=(r:CreditRow)=>'<li><strong>'+(r.url?link(r.url,esc(r.name)):esc(r.name))+'</strong>'+
    '<span>'+esc(r.use)+'</span><small'+(notRecorded(r)?' class="unknown"':'')+'>'+esc(licence(r))+
    (r.notice?' · '+link(base+r.notice,'licence text'):'')+'</small></li>'
  return '<p class="credits-by">Created by '+link(c.creator.url,esc(c.creator.name))+'.</p>'+
    '<p>Everything the game draws on, and what it was used for. Where the project has no record of a licence, the entry says so.</p>'+
    c.groups.map(g=>'<h3>'+esc(g.name)+'</h3><ul class="credits-list">'+g.rows.map(row).join('')+'</ul>').join('')+
    '<h3>Sources and photographs in Learn</h3><div id="learn-sources"><p>Loading the list…</p></div>'
}
/** Every reference and photograph cited in Learn, once each, by title. */
export function learnSources(lib:Library){
  const seen=new Map<string,{label:string,url:string}>()
  for(const a of Object.values(lib)){
    for(const s of a.sources)if(!seen.has(s.url))seen.set(s.url,{label:s.label,url:s.url})
    for(const p of [a.photo,...a.alternatives??[]])if(p&&!seen.has(p.url))seen.set(p.url,{label:p.credit+' · '+(p.label??a.title),url:p.url})
  }
  return [...seen.values()].sort((a,b)=>a.label.localeCompare(b.label))
}
export function learnList(lib:Library){
  const all=learnSources(lib)
  return '<p>'+all.length+' entries, as cited in Learn.</p><ul class="credits-list compact">'+all.map(s=>'<li>'+link(s.url,esc(s.label))+'</li>').join('')+'</ul>'
}
