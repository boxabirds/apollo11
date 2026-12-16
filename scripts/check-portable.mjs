// Verify that the standalone archive starts from a path with spaces, that
// its page matches the packed assets and that uncached audio can be sought.
import {mkdtempSync,readFileSync,rmSync,statSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {createHash} from 'node:crypto'
import {execFileSync,spawn} from 'node:child_process'
import {once} from 'node:events'
import {createInterface} from 'node:readline'
import assert from 'node:assert/strict'

const file=resolve('artifacts/Apollo-11-local.zip')
const tmp=mkdtempSync(join(tmpdir(),'Apollo test '))
const cwd=join(tmp,'Apollo 11')
let server
try{
  assert.equal(createHash('sha256').update(readFileSync(file)).digest('hex'),readFileSync(file+'.sha256','utf8').split(' ')[0])
  execFileSync('unzip',['-q',file,'-d',tmp])
  assert(statSync(join(cwd,'Play Apollo 11.command')).mode&0o100)
  server=spawn(process.execPath,['scripts/serve.mjs'],{cwd,env:{...process.env,PORT:'0'},stdio:['ignore','pipe','inherit']})
  const line=createInterface({input:server.stdout})
  const [hello]=await once(line,'line',{signal:AbortSignal.timeout(4500)})
  const base=hello.match(/http:\/\/127\.0\.0\.1:\d+\//)[0]
  const get=(path,init)=>fetch(new URL(path,base),init)
  const version=readFileSync(join(cwd,'VERSION.txt'),'utf8').trim()
  const html=await (await get('')).text()
  assert(html.includes('data-bundle="'+version+'"'))
  assert.equal((await get('mission.webmanifest')).headers.get('Content-Type'),'application/manifest+json')
  assert.equal((await get('..%2Fscripts/serve.mjs')).status,404)
  assert.equal((await get('assets/missing')).status,404)
  assert.equal((await get('listen.html')).status,200)
  const checks=JSON.parse((await (await get('sw.js')).text()).match(/checks=(.+)/)[1])
  const files=Object.keys(checks)
  const audio=files.find(p=>p.endsWith('.mp3'))
  const data=Buffer.from(await (await get(audio)).arrayBuffer())
  const head=await get(audio,{method:'HEAD'})
  assert.equal(head.headers.get('Accept-Ranges'),'bytes')
  assert.equal(Number(head.headers.get('Content-Length')),data.length)
  assert.equal((await head.arrayBuffer()).byteLength,0)
  const range=part=>get(audio,{headers:{Range:'bytes='+part}})
  for(const [part,from,to] of [['0-1',0,2],['188-191',188,192],['-55',data.length-55,data.length],['7-',7,data.length],['1-99999999',1,data.length]]){
    const response=await range(part)
    assert.equal(response.status,206)
    assert.equal(response.headers.get('Content-Range'),'bytes '+from+'-'+(to-1)+'/'+data.length)
    assert.deepEqual(Buffer.from(await response.arrayBuffer()),data.subarray(from,to))
  }
  for(const part of ['42-9','-0',data.length+'-']){
    const r=await range(part)
    assert.equal(r.status,416)
    assert.equal(r.headers.get('Content-Range'),'bytes */'+data.length)
  }
  for(const name of files){
    const hash=createHash('sha256').update(readFileSync(join(cwd,'dist',name))).digest('base64')
    assert.equal('sha256-'+hash,checks[name],name)
  }
  console.log('Independent loopback server, byte ranges and',files.length,'asset digests verified for',version)
}finally{
  if(server&&server.exitCode===null){server.kill();await once(server,'close')}
  rmSync(tmp,{recursive:true,force:true})
}
