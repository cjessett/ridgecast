import http from 'node:http'
import {execFileSync} from 'node:child_process'
const args=process.argv.slice(2)
const port=Number(process.env.PORT||args[args.indexOf('--port')+1]||3000)
const server=http.createServer(async(req,res)=>{
 try {
  if(!req.url.startsWith('/api/')||!server.app){
    execFileSync(process.execPath,['scripts/bundle.mjs'])
    server.app=(await import('../worker/index.js?t='+Date.now())).default
  }
  const response=await server.app.fetch(new Request(new URL(req.url,'http://localhost')))
  res.writeHead(response.status,Object.fromEntries(response.headers))
  res.end(Buffer.from(await response.arrayBuffer()))
 } catch(e){console.error(e);res.writeHead(500);res.end('Build failed')}
})
server.listen(port,'0.0.0.0')
