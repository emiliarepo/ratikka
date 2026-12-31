// node qa/read_tiles.mjs CITY [--part 1/8] [KEY…]
// Reads every tile of a city as Ultra does, with its kerbs traced. A tile that throws or gives no answer in 20 seconds fails.
import {readFileSync,readdirSync} from 'node:fs'
import {availableParallelism} from 'node:os'
import {gunzipSync} from 'node:zlib'
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads'
import {SIZE,hydrate} from '../web/town/ground/spatial.js'
import {trackFinder} from '../web/town/streets/signals/tracks.js'

const LIMIT=20000
type Answer={lines:boolean}|{error:string}
function unpack(path:string):unknown{
  const bytes=readFileSync(path)
  return JSON.parse((bytes[0]===31?gunzipSync(bytes):bytes).toString())
}
if(isMainThread){
  const args=process.argv.slice(2),city=args.shift(),at=args.indexOf('--part')
  if(!city)throw Error('Expected a city')
  const [part,parts]=at<0?[1,1]:args.splice(at,2)[1].split('/').map(Number)
  const keys=args.length?args:readdirSync(city+'/tiles').filter(name=>name.endsWith('.rc')).map(name=>name.slice(0,-3)).sort().filter((_,i)=>i%parts===part-1)
  if(!keys.length)throw Error('No tiles in '+city)
  const faults:string[]=[],began=performance.now()
  let next=0,traced=0,slowest:[string,number]=['',0]
  /** One thread that takes tile after tile. Nothing else stops a thread that never answers, so it is replaced. */
  const reader=()=>new Promise<void>(done=>{
    const open=()=>{
      const worker=new Worker(new URL(import.meta.url),{workerData:city})
      let key='',since=0,late:ReturnType<typeof setTimeout>|undefined
      const fail=(why:string)=>{
        clearTimeout(late)
        worker.removeAllListeners()
        void worker.terminate()
        faults.push(key+': '+why)
        open()
      }
      const ask=()=>{
        clearTimeout(late)
        if(next===keys.length){void worker.terminate();done();return}
        key=keys[next++]
        since=performance.now()
        late=setTimeout(()=>fail(`no answer in ${LIMIT/1000} seconds`),LIMIT)
        worker.postMessage(key)
      }
      worker.on('error',error=>fail(String(error)))
      worker.on('message',(answer:Answer)=>{
        const took=performance.now()-since
        if(took>slowest[1])slowest=[key,took]
        if('error' in answer)faults.push(key+': '+answer.error)
        else if(answer.lines)traced++
        ask()
      })
      ask()
    }
    open()
  })
  await Promise.all(Array.from({length:Math.min(4,availableParallelism())},reader))
  console.log(`${keys.length} tiles, ${traced} with kerbs or seams, the slowest ${slowest[0]} in ${Math.round(slowest[1])} ms, ${faults.length} faults, ${Math.round((performance.now()-began)/1000)} s`)
  for(const fault of faults)console.log(fault)
  if(faults.length)process.exitCode=1
}else{
  const city=workerData as string,{routes}=unpack(city+'/paths.rc') as {routes:Parameters<typeof trackFinder>[0]},find=trackFinder(routes,SIZE)
  parentPort?.on('message',(key:string)=>{
    let answer:Answer
    try{
      const [i,k]=key.split('_').map(Number)
      answer={lines:!!hydrate(unpack(`${city}/tiles/${key}.rc`),true,find(i*SIZE,k*SIZE),true).lines}
    }catch(error){answer={error:error instanceof Error?error.stack??error.message:String(error)}}
    parentPort?.postMessage(answer)
  })
}
