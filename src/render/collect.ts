// Safari collects what a page no longer uses once the page has asked for about as much memory again as it held after the
// last time. With a city loaded that is more than an iPhone gives to a page, so it closes the page first. A block that
// nobody writes to takes no memory, but Safari counts it as asked for.
const ASK=700*2**20,PAUSE=150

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
export async function collect(longest=2000,wait=(ms:number)=>new Promise<void>(done=>setTimeout(done,ms)),now=()=>performance.now()){
  const it=last,end=now()+longest
  for(;;){
    if(it.old)it.held=undefined
    if(it.gone||now()>=end||!ask())break
    await wait(PAUSE)
  }
  last=mark()
  return it.gone
}
