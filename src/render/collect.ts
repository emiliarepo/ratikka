// Safari collects what a page no longer uses once the page has asked for about as much memory again as it held after the
// last time. With a city loaded that is more than an iPhone gives to a page, so it closes the page first. A block that
// nobody writes to takes no memory, but Safari counts it as asked for.
const ASK=700*2**20,PAUSE=40

const wide=ArrayBuffer as new(bytes:number,options:{maxByteLength:number})=>ArrayBuffer
function ask(){
  try{return new wide(ASK,{maxByteLength:ASK+1}).byteLength}
  catch{return 0}
}

/** A quick collection looks only at what is new since the last one. So let go of a thing that is no longer new, and see
 * when it goes. */
interface Mark {held?:object;old:boolean;gone:boolean}
const watch=new FinalizationRegistry<()=>void>(tell=>tell())
function mark():Mark{
  const it:Mark={held:{},old:false,gone:false}
  watch.register(it.held!,()=>{it.gone=true})
  watch.register({},()=>{it.old=true})
  return it
}
let last=mark()

/** Have Safari look through everything now, and wait until it has. At most `longest` milliseconds. Says whether it did. */
let under:Promise<boolean>|undefined
export function collect(...[longest,wait,now]:Parameters<typeof look>){
  // Who asks while one is under way waits for one that begins after it.
  const mine=(under??Promise.resolve(false)).then(()=>look(longest,wait,now))
  under=mine
  return mine
}
async function look(longest=2000,wait=(ms:number)=>new Promise<void>(done=>setTimeout(done,ms)),now=()=>performance.now()){
  const it=last,end=now()+longest
  // Safari returns the empty blocks a few at a time in the seconds afterwards, and starts over at every collection.
  // Asking while one is under way only orders the next. So wait for it to end, and ask again if it was a quick one.
  while(!it.gone&&now()<end){
    if(it.old)it.held=undefined
    if(!ask())break
    const round=mark()
    while(!round.old&&now()<end)await wait(PAUSE)
    // The word about the older one comes in the same turn or the next.
    if(round.old&&!it.gone)await wait(PAUSE)
  }
  last=mark()
  return it.gone
}
