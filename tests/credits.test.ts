import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readdirSync,existsSync} from 'node:fs'
import {join,relative} from 'node:path'
import credits from '../src/data/credits.json'
import {creditsBody,covers,groupNames,learnSources,notRecorded,type CreditRow} from '../src/ui/credits.ts'
import {brandIcon,discordUrl,externalLink,ownerUrl,repoUrl} from '../src/ui/links.ts'
import {library} from '../src/learn/library.ts'

const assets='public/assets'
const files=readdirSync(assets,{recursive:true,withFileTypes:true}).filter(d=>d.isFile()&&!d.name.startsWith('.'))
  .map(d=>relative(assets,join(d.parentPath,d.name)).split('\\').join('/'))
const rows:CreditRow[]=credits.groups.flatMap(g=>g.rows)

test('every file under public/assets is credited, so every asset family has a row',()=>{
  const notices=new Set(rows.flatMap(r=>r.notice?[r.notice]:[]))
  const missing=files.filter(f=>!notices.has(f)&&!rows.some(r=>r.assets?.some(p=>covers(p,f))))
  assert.deepEqual(missing,[])
  const families=new Set(files.map(f=>f.split('/')[0]))
  for(const family of families)assert(rows.some(r=>r.assets?.some(p=>p.split('/')[0]===family))||[...notices].some(n=>n.startsWith(family+'/')),family)
})
test('every licence notice shipped is linked from its credit, and every link points at a file that exists',()=>{
  for(const f of files.filter(f=>f.startsWith('licenses/')))assert(rows.some(r=>r.notice===f),f)
  for(const r of rows)if(r.notice)assert(existsSync(join(assets,r.notice)),r.notice)
  // Asset patterns that match nothing would hide a typo.
  for(const r of rows)for(const p of r.assets??[])assert(files.some(f=>covers(p,f)),p)
})
test('the five groups, in order, and each row says what it is, what it was for and its licence',()=>{
  assert.deepEqual(credits.groups.map(g=>g.name),groupNames)
  for(const r of rows){
    assert(r.name.trim()&&r.use.trim()&&r.licence.trim(),r.name)
    if(r.url)assert.match(r.url,/^https?:\/\/[^ ]+$/,r.name)
  }
  // An unknown licence is said, never guessed.
  assert(rows.filter(notRecorded).length>0)
  for(const r of rows.filter(notRecorded))assert.match(r.licence,/not recorded/)
})
test('the creator and his GitHub profile come from the repository address',()=>{
  assert.equal(credits.creator.name,'Julian Harris')
  assert.equal(repoUrl,'https://github.com/boxabirds/apollo11/')
  assert.equal(ownerUrl,'https://github.com/boxabirds')
  assert.equal(credits.creator.url,ownerUrl)
})
test('the dialog says who made it, lists every row and opens every link in a new tab',()=>{
  const html=creditsBody(credits,'/assets/')
  assert.match(html,/Created by <a [^>]*href="https:\/\/github.com\/boxabirds"[^>]*>Julian Harris<\/a>/)
  for(const r of rows)assert(html.includes(r.name.replaceAll('&','&amp;')),r.name)
  assert.match(html,/Licence not recorded/)
  const links=html.match(/<a [^>]*>/g)!
  assert(links.length>=rows.filter(r=>r.url).length)
  for(const a of links)assert.match(a,/target="_blank" rel="noopener noreferrer"/,a)
  // Notices are shipped with the game, so they open offline too.
  assert.match(html,/href="\/assets\/licenses\/three.txt"/)
})
test('the end of the credits lists every source and photograph cited in Learn, once each',()=>{
  const listed=learnSources(library)
  const urls=new Set(listed.map(s=>s.url))
  assert.equal(urls.size,listed.length,'no duplicates')
  for(const a of Object.values(library)){
    for(const s of a.sources)assert(urls.has(s.url),s.url)
    for(const p of [a.photo,...a.alternatives??[]])if(p)assert(urls.has(p.url),p.url)
  }
})
test('the home screen links are real links that open in a new tab, with names that say where they go',()=>{
  assert.equal(discordUrl,'https://discord.com/channels/1583158147839823904/1583158149668405329')
  const a=externalLink(repoUrl,'GitHub','GitHub: the source code',brandIcon('GitHub',18))
  assert.match(a,/^<a /)
  assert.match(a,/href="https:\/\/github.com\/boxabirds\/apollo11\/"/)
  assert.match(a,/target="_blank" rel="noopener noreferrer"/)
  // The accessible name starts with the words on the screen and says it opens a new tab.
  assert.match(a,/aria-label="GitHub: the source code \(opens in a new tab\)"/)
  // The brand marks take the size and colour of the text, as lucide's icons do.
  for(const name of ['GitHub','Discord'] as const){
    const svg=brandIcon(name,18)
    assert.match(svg,/width="18" height="18"/)
    assert.match(svg,/fill="currentColor"/)
    assert.match(svg,/aria-hidden="true"/)
    assert.match(svg,/class="ico/)
  }
})
