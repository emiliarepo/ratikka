// Loopback-only static server. Keep connections alive while the ES module
// graph loads, and hold no asset in the browser across a local build swap.
import {createServer,type IncomingMessage,type ServerResponse} from 'node:http'
import {stat,realpath} from 'node:fs/promises'
import {createReadStream} from 'node:fs'
import {extname,resolve,sep} from 'node:path'
import {fileURLToPath} from 'node:url'

const root=resolve(process.argv[3]??fileURLToPath(new URL('../web',import.meta.url)))
const port=Number(process.argv[2]??8123)
const mime:ReadOnlyMimes={
  '.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8',
  '.html':'text/html; charset=utf-8','.json':'application/json','.webp':'image/webp','.ktx2':'image/ktx2',
  '.png':'image/png','.jpeg':'image/jpeg','.jpg':'image/jpeg','.svg':'image/svg+xml',
  '.ttf':'font/ttf','.woff2':'font/woff2','.glb':'model/gltf-binary','.rc':'application/octet-stream',
  '.mp3':'audio/mpeg','.wasm':'application/wasm','.txt':'text/plain; charset=utf-8'
}
type ReadOnlyMimes=Readonly<Partial<Record<string,string>>>

export async function serve(req:IncomingMessage,res:ServerResponse):Promise<void>{
  const skip=(code:number)=>{res.writeHead(code,{'Cache-Control':'no-store'});res.end()}
  if(req.method!=='GET'&&req.method!=='HEAD')return skip(405)
  const host=req.headers.host?.split(':')[0]
  if(host!=='127.0.0.1'&&host!=='localhost')return skip(403)
  try {
    if(req.url===undefined)return skip(404)
    let path=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname)
    // The published site has the front page at / and the game at /play/. Here the game keeps /.
    if(path==='/'||path==='/play/')path='/index.html'
    else if(path.endsWith('/'))path+='index.html'
    if(path.includes('\\')||path.split('/').some(s=>s.startsWith('.')))return skip(404)
    const folder=await realpath(root),name=resolve(folder,'.'+path)
    if(!name.startsWith(folder+sep))return skip(404)
    const file=await realpath(name)
    if(!file.startsWith(folder+sep))return skip(404)
    const info=await stat(file)
    if(!info.isFile())return skip(404)
    res.writeHead(200,{'Cache-Control':'no-store','Content-Length':info.size,
      'Content-Type':mime[extname(file)]??'application/octet-stream','X-Content-Type-Options':'nosniff'})
    if(req.method==='HEAD'){res.end();return}
    const stream=createReadStream(file)
    res.on('close',()=>stream.destroy())
    stream.on('error',()=>res.destroy()).pipe(res)
  } catch {
    if(!res.headersSent)skip(404)
    else res.destroy()
  }
}
createServer(serve).listen({host:'127.0.0.1',port,backlog:512},()=>{
  console.log('RATIKKA running at http://127.0.0.1:'+port+'/')
})
