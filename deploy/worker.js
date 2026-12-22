// Cloudflare sends static files whole. Safari asks for sound in byte ranges and
// may refuse to play without them, so answer those here. Only .mp3 files come
// through this Worker (run_worker_first in wrangler.toml).
export default {
  async fetch(request,env){
    const range=/^bytes=(\d*)-(\d*)$/i.exec(request.headers.get('Range')??'')
    const headers=new Headers(request.headers)
    headers.delete('Range')
    const whole=await env.ASSETS.fetch(new Request(request,{headers}))
    if(whole.status!==200)return whole
    const out=new Headers(whole.headers)
    out.set('Accept-Ranges','bytes')
    if(!range||!(range[1]||range[2])||request.method!=='GET')return new Response(whole.body,{status:200,headers:out})
    const body=await whole.arrayBuffer(),size=body.byteLength
    const start=range[1]?Number(range[1]):Math.max(0,size-Number(range[2]))
    const end=range[1]&&range[2]?Math.min(Number(range[2]),size-1):size-1
    if(start>end)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}})
    out.set('Content-Range','bytes '+start+'-'+end+'/'+size)
    out.set('Content-Length',String(end+1-start))
    return new Response(body.slice(start,end+1),{status:206,headers:out})
  }
}
