// Safari collects what a page no longer uses once the page has asked for about as much memory again as it held after the
// last time. With a city loaded that is more than an iPhone gives to a page, so it closes the page first. A block that
// nobody writes to takes no memory, but Safari counts it as asked for.
// What has just been asked for still counts as in use at a collection and raises the limit for the next one. So ask for a
// little at a time.
const ASK=64*2**20,PAUSE=20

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
  // So stop asking once one has ended, and go on only if it was a quick one.
  while(!it.gone&&now()<end){
    if(it.old)it.held=undefined
    const round=mark()
    while(!round.old&&now()<end){
      if(!ask()){last=mark();return it.gone}
      await wait(PAUSE)
    }
    // The word about the older one comes in the same turn or the next.
    if(!it.gone)await wait(PAUSE)
  }
  last=mark()
  return it.gone
}

/** Ask at this pace, in milliseconds, without waiting for an answer. Between two collections nothing is reused, so the page
 * grows by all that it throws away meanwhile, and keeps much of that afterwards. */
export function keepTidy(pace:()=>number,later=(work:()=>void,ms:number)=>{setTimeout(work,ms)},hidden=()=>document.hidden){
  const turn=()=>{
    if(!hidden())ask()
    later(turn,pace())
  }
  later(turn,pace())
}

/** Have Safari look through everything again and again, this many milliseconds after the last time. Quick collections leave
 * what has grown old, and on a phone more than 200 MB of it can come together before Safari looks by itself.
 * The picture stops for a quarter of a second meanwhile, so it waits up to half as long again for a moment when that is `calm`. */
export function sweep(every:number,all:()=>Promise<unknown>=collect,later=(work:()=>void,ms:number)=>{setTimeout(work,ms)},hidden=()=>document.hidden,calm=()=>true){
  let waited=0
  const turn=()=>{
    if(!hidden()&&!calm()&&waited<every/2){
      waited+=LOOK
      later(turn,LOOK)
      return
    }
    waited=0
    void (hidden()?Promise.resolve():all()).then(()=>{later(turn,every)})
  }
  later(turn,every)
}
/** Milliseconds between two looks for a calm moment. */
const LOOK=500
