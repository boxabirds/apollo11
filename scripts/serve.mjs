// No npm packages or external services required.
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {resolve,extname} from 'node:path'
const root=fileURLToPath(new URL('../dist/',import.meta.url))
const types={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.mp3':'audio/mpeg','.svg':'image/svg+xml','.woff2':'font/woff2','.png':'image/png','.gif':'image/gif','.jpg':'image/jpeg','.jpeg':'image/jpeg','.woff':'font/woff','.ttf':'font/ttf','.webp':'image/webp','.webmanifest':'application/manifest+json','.txt':'text/plain; charset=utf-8'}
const port=Number(process.env.PORT||4196)

// First play can precede the service worker, especially on mobile. Support
// its same single-range requests for streaming, pausing and seeking.
function sendAudio(req,res,body){
  const size=body.length
  res.setHeader('Accept-Ranges','bytes')
  const pair=/^bytes=(\d*)-(\d*)$/i.exec(req.headers.range||'')
  if(!pair||!(pair[1]||pair[2])||req.method==='HEAD')return body
  const start=pair[1]?Number(pair[1]):Math.max(0,size-Number(pair[2]))
  const end=pair[1]&&pair[2]?Math.min(Number(pair[2]),size-1):size-1
  if(start>end){
    res.statusCode=416
    res.setHeader('Content-Range','bytes */'+size)
    return body.subarray(0,0)
  }
  res.statusCode=206
  res.setHeader('Content-Range','bytes '+start+'-'+end+'/'+size)
  return body.subarray(start,end+1)
}
const server=createServer(async(req,res)=>{
  try{
    const pathname=decodeURIComponent(new URL(req.url,'http://localhost/').pathname)
    const file=resolve(root,'.'+(pathname==='/'?'/index.html':pathname))
    if(!file.startsWith(root)||req.method!=='GET'&&req.method!=='HEAD')throw Error()
    const extension=extname(file)
    const data=await readFile(file)
    const body=extension==='.mp3'?sendAudio(req,res,data):data
    res.writeHead(res.statusCode,{'Content-Type':types[extension]||'application/octet-stream','Content-Length':body.length,'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'})
    res.end(req.method==='HEAD'?undefined:body)
  }catch{res.writeHead(404);res.end('Asset unavailable')}
})
server.on('error',e=>{if(e.code==='EADDRINUSE'){console.error('Port in use. Check http://127.0.0.1:'+port+'/ in Chrome.');process.exitCode=1}else throw e})
server.listen(port,'127.0.0.1',()=>console.log('Apollo 11 is running locally at http://127.0.0.1:'+server.address().port+'/'))
