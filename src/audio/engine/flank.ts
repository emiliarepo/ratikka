import {BLOCK,Low,ease} from './dsp.js'

/** Metres a second at which sound travels, and seconds until a wall that comes nearer has bent the comb of its echo. */
const SOUND=343,SLIDE=.35
/** How much of the wheels a wall throws back into a car, next to what the shell lets in of the street. The windows let in more of what comes from the side than the
 * steel around them does. */
const PASS=5.5

/** The own wheels, thrown back by a wall beside the car: a house rushes past, a gap between two of them opens, a tunnel roars. */
export class Flank{
  private readonly line=new Float32Array(8192)
  private readonly lags:[number,number]=[400,400]
  private readonly loud:[number,number]=[0,0]
  private readonly glass:readonly (readonly [Low,Low])[]
  private at=0
  constructor(private readonly rate:number){this.glass=[0,1].map(()=>[new Low(rate,2100),new Low(rate,2100)] as const)}
  /** `near` is how much of a wall there is on each side, and `gap` the metres to it. */
  run(input:Float32Array,left:Float32Array,right:Float32Array,near:readonly [number,number],gap:readonly [number,number],shell:number){
    const {line,lags,loud,glass,rate}=this,mask=line.length-1,dt=BLOCK/rate
    for(let i=0;i<BLOCK;i++)line[this.at+i&mask]=input[i]
    for(const side of [0,1] as const){
      const goal=near[side]/Math.max(3,2*gap[side])*shell*PASS,was=loud[side],[a,b]=glass[side],out=side?right:left,other=side?left:right
      loud[side]+=(goal-was)*ease(dt,.09)
      if(loud[side]<1e-6&&was<1e-6)continue
      const from=lags[side],wish=Math.min(line.length-BLOCK-4,2*gap[side]/SOUND*rate)
      // Slowly enough that no pitch bends far.
      lags[side]+=Math.max(-.02*BLOCK,Math.min(.02*BLOCK,(wish-from)*ease(dt,SLIDE)))
      const step=(lags[side]-from)/BLOCK,rise=(loud[side]-was)/BLOCK
      for(let i=0;i<BLOCK;i++){
        const p=this.at+i-from-step*(i+1),n=Math.floor(p),u=p-n
        const s=b.run(a.run(line[n&mask]*(1-u)+line[n+1&mask]*u))*(was+rise*(i+1))
        out[i]+=s
        other[i]+=.35*s
      }
    }
    this.at=this.at+BLOCK&mask
  }
}
