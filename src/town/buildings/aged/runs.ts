import type {Work} from '../../../core/works.js'

/** What a hundred years of rain leave below the edges of a house. Drops run down a wall one by one: each keeps to the wet path of those before it,
 * takes soot along, slows down and leaves the soot at the rim of its path when it dries. So the paths join, wander and end like real ones.
 * One picture for each kind of edge, `WIDE` by `HIGH` points, holds four things from 0 to 255: soot, water, what is washed pale, and a last one that
 * is rust below ledges and sills, algae beside a pipe and broken edges at the foot. */
export const WIDE=1024,HIGH=512
export const LEDGE=0,SILL=1,PIPE=2,FOOT=3
/** Metres along and down that a picture covers. Only those of sills and pipes stand beside each other, `lots` in a row. */
export const SPANS=[{along:8,down:4,lots:1},{along:7.2,down:2.4,lots:8},{along:5.2,down:3.1,lots:4},{along:8,down:1.2,lots:1}] as const

/** The same numbers in every city and on every computer. */
export function dice(seed:number){
  let n=seed|0
  return ()=>{n=n+0x6d2b79f5|0;let t=Math.imul(n^n>>>15,1|n);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}
}

class Wall {
  readonly soot=new Float32Array(WIDE*HIGH);readonly water=new Float32Array(WIDE*HIGH);readonly pale=new Float32Array(WIDE*HIGH);readonly last=new Float32Array(WIDE*HIGH)
  private rough=new Float32Array(WIDE*HIGH)
  private from=0
  private wide=WIDE
  /** From here on drops stay between these points. */
  part(from:number,wide:number){Object.assign(this,{from,wide});return this}
  constructor(readonly roll:()=>number){
    for(let i=0;i<this.rough.length;i++)this.rough[i]=roll()
  }
  /** A path draws the next drop to it until it is full, and then the water finds a way beside it.
   * One drop from a place on the edge. `volume` is how many rows it reaches before it has dried, `load` the soot in it. */
  drop(x:number,y:number,volume:number,load:number,rust=0){
    const {roll,rough,water,soot,pale,last,from,wide}=this
    const at=(px:number)=>from+((px-from)%wide+wide)%wide
    let left=volume,drift=0
    for(;y<HIGH&&left>0;y++){
      const row=y*WIDE,here=row+at(x)
      water[here]+=.05
      // The middle of a run is rinsed. What it carried stays at its rim, most of it where it dries.
      const dry=1-left/volume,rim=load*(.35+1.3*dry*dry)
      soot[row+at(x-1)]+=rim*(.6+.4*rough[here]);soot[row+at(x+1)]+=rim*(.6+.4*rough[here]);soot[here]+=rim*.55
      pale[here]+=load*(1-dry)*.35
      if(rust)last[here]+=rust*(1-dry)**2
      if(y+1<HIGH){
        const below=row+WIDE,want=(step:number)=>{const i=below+at(x+step);return Math.min(water[i],.6)*.9-Math.max(0,water[i]-1.1)*.16+rough[i]+(step?0:.66)+step*drift}
        const a=want(-1),b=want(0),c=want(1),step=b>=a&&b>=c?0:a>c?-1:1
        x+=step
        drift=drift*.7+step*.02
      }
      left-=.6+rough[here]*.8+(roll()<.01?volume*.05:0)
    }
  }
}
/** The plaster beside a run draws in its water, and dirt goes with that. So a stain is as wide as a hand, with fine threads in it. */
function spread(list:Float32Array,wide:number,share:number,lots:number){
  const out=new Float32Array(list.length),lot=WIDE/lots
  for(let y=0;y<HIGH;y++)for(let k=0;k<lots;k++){
    // Two passes from each side leave a soft bell.
    const from=y*WIDE+k*lot,keep=Math.exp(-1/wide),row=out.subarray(from,from+lot)
    let a=0,b=0
    for(let turn=0;turn<2;turn++)for(let x=0;x<lot;x++){a=a*keep+list[from+x]*(1-keep);if(turn||lots>1)row[x]+=a*.5}
    for(let turn=0;turn<2;turn++)for(let x=lot-1;x>=0;x--){b=b*keep+list[from+x]*(1-keep);if(turn||lots>1)row[x]+=b*.5}
    if(lots>1)for(let x=0;x<lot;x++)row[x]*=.5*Math.min(1,x/6,(lot-1-x)/6)
  }
  for(let i=0;i<list.length;i++)list[i]=list[i]*(1-share)+out[i]*share*wide*.75
}
const log=(roll:()=>number)=>Math.exp((roll()+roll()+roll()-1.5)*1.6)

/** Under a cornice, a band or a coping. Water comes over at the joints of its sheet metal, two metres apart, and at a few of them much of it. Between
 * them the wall stays quiet. */
function* ledge(wall:Wall):Work{
  const {roll}=wall,row=HIGH/SPANS[LEDGE].down
  for(let x=0;x<WIDE;x+=20+roll()*70){
    const joint=roll()<.2,much=log(roll)*(joint?3.2:.3),rust=joint&&roll()<.3?.02:0,start=row*(.02+.1*roll())
    for(let n=Math.min(230,40*much);n>0;n--)
      wall.drop(Math.round(x+(roll()+roll()-1)*(joint?9:4)),Math.round(start+roll()*row*.1),row*(.18+.75*much*(.35+roll())),.012,rust)
    yield
  }
}
/** Below the end of a sill, whose own middle is the 57th of 128 points: the water of the whole window leaves it here, and a little seeps out under it. */
function* sills(wall:Wall):Work{
  const {roll}=wall,row=HIGH/SPANS[SILL].down,wide=WIDE/SPANS[SILL].lots
  for(let lot=0;lot<SPANS[SILL].lots;lot++){
    wall.part(lot*wide,wide)
    const end=lot*wide+wide/2,much=.55+roll()*1.1,rust=roll()<.25?.014:0
    for(let n=260*much;n>0;n--)wall.drop(Math.round(end+(roll()+roll()-1.1)*9),Math.round(roll()*row*.05),row*(.25+1.35*much*roll()),.0115,rust)
    for(let k=2+roll()*4;k>0;k--){
      const x=end-6-roll()*50,own=log(roll)*.5
      for(let n=26*own;n>0;n--)wall.drop(Math.round(x+(roll()-.5)*2),Math.round(roll()*row*.04),row*(.08+.55*own*roll()),.012)
    }
    yield
  }
}
/** Beside a rain pipe, from one of its joints down to the next. The wall below a leak never dries, so that it is black in the middle and green around it. */
function* pipes(wall:Wall):Work{
  const {roll}=wall,row=HIGH/SPANS[PIPE].down,wide=WIDE/SPANS[PIPE].lots
  for(let lot=0;lot<SPANS[PIPE].lots;lot++){
    wall.part(lot*wide,wide)
    const middle=lot*wide+wide/2
    for(let n=900;n>0;n--){
      const far=(roll()+roll()+roll()-1.5)
      wall.drop(Math.round(middle+far*30),Math.round(Math.abs(far)*row*.35+roll()*row*.12),row*(.5+2.2*roll()*(1-Math.abs(far)*.5)),.0062)
      if(n%150===0)yield
    }
    const rag=Float32Array.from({length:WIDE/8*HIGH/8},()=>Math.max(0,roll()*1.7-.5))
    // Algae need the water that others leave them, and no strong stream.
    for(let y=0;y<HIGH;y++)for(let x=0;x<wide;x++){
      const i=y*WIDE+lot*wide+x,off=Math.abs(x-wide/2)/wide,spread=.05+.2*Math.min(1,y/row/1.6)
      const u=x/9,v=y/14,a=Math.floor(u),b=Math.floor(v),cell=(i:number,k:number)=>rag[(b+k)*WIDE/8+a+i],lump=(cell(0,0)*(1-u+a)+cell(1,0)*(u-a))*(1-v+b)+(cell(0,1)*(1-u+a)+cell(1,1)*(u-a))*(v-b)
      wall.last[i]+=lump*Math.exp(-(((off-spread)/.055)**2))*(.35+.65*roll())*(1-y/HIGH)*.8
    }
    yield
  }
}
/** The foot of a wall, upside down: `HIGH` is the pavement. Wheels and boots throw up drops of dirt, water climbs in the stone and leaves its salt where
 * it ends, and bicycles and ploughs break pieces out. */
function* foot(wall:Wall):Work{
  const {roll,soot,water,pale,last}=wall,row=HIGH/SPANS[FOOT].down,high=wave(roll,5),busy=wave(roll,9)
  const spot=(x:number,y:number,r:number,much:number,into:Float32Array)=>{
    for(let v=Math.floor(-r);v<=r;v++)for(let u=Math.floor(-r);u<=r;u++){
      const d=Math.hypot(u,v)/r
      if(d<1&&y+v>=0&&y+v<HIGH)into[(y+v)*WIDE+((x+u)%WIDE+WIDE)%WIDE]+=much*(1-d*d)
    }
  }
  for(let n=0;n<52000;n++){
    const x=Math.floor(roll()*WIDE),up=-Math.log(1-roll()*.995)*(.07+.13*busy(x/WIDE))
    spot(x,Math.floor(HIGH-1-up*row),.8+roll()**5*4.2,.1+.16*roll(),soot)
    if(n%6000===0)yield
  }
  for(let x=0;x<WIDE;x++){
    const line=.12+.5*high(x/WIDE),wide=.02+.05*busy(x/WIDE+.3)
    for(let y=0;y<HIGH;y++){
      const up=(HIGH-1-y)/row,i=y*WIDE+x,grain=roll()
      water[i]+=1.25*Math.max(0,1-(up/(line+.04))**4)
      pale[i]+=Math.exp(-(((up-line)/wide)**2))*(.35+grain*.9)*busy(x/WIDE+.55)
    }
  }
  yield
  for(let n=0;n<34;n++){
    const x=Math.floor(roll()*WIDE),y=Math.floor(HIGH-1-roll()**2.2*.95*row),size=1.4+roll()**3*7
    for(let k=0;k<5;k++)spot(x+Math.round((roll()-.5)*size*1.6),Math.min(HIGH-1,y+Math.round((roll()-.5)*size*1.6)),Math.max(1,size*(.35+.6*roll())),2,last)
  }
}
/** A slow line that ends where it began. */
function wave(roll:()=>number,parts:number){
  const list=Array.from({length:parts},(_,i)=>[i+1,roll()*6.283,roll()/Math.sqrt(i+1)] as const),sum=list.reduce((a,[,,s])=>a+s,0)
  return (t:number)=>.5+.5*list.reduce((a,[n,p,s])=>a+s*Math.sin(6.283185307*n*t+p),0)/sum*1.5
}

/** All four pictures, one after the other. */
export function* rain():Work<Uint8Array<ArrayBuffer>>{
  const out=new Uint8Array(WIDE*HIGH*4*SPANS.length)
  for(const kind of SPANS.keys()){
    const wall=new Wall(dice(1907+kind))
    yield* [ledge,sills,pipes,foot][kind](wall)
    const lots=SPANS[kind].lots
    if(kind!==FOOT)for(const [wide,share] of [[3,.5],[11,.35]] as const){
      for(const list of [wall.soot,wall.water,wall.last])spread(list,wide,share,lots)
      yield
    }
    const start=kind*WIDE*HIGH*4
    // Much of anything only covers what is there already.
    const parts=[wall.soot,wall.water,wall.pale,wall.last]
    for(let i=0;i<WIDE*HIGH;i++)for(let c=0;c<4;c++)out[start+4*i+c]=Math.round(255*(1-Math.exp(-parts[c][i])))
    yield
  }
  return out
}
