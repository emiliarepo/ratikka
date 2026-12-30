/** Metres of track between two places that remember light. A vehicle is longer than that. */
export const PACE=12
/** How near a place of another line has to be to be the same one, along the track, beside it and in height. */
const ALONG=PACE*.55,BESIDE=1.1,ABOVE=1.5
/** How long the shutter stays open, in seconds of the picture: for the streak behind a vehicle, and for the glow of a busy line. */
const QUICK=.1,SLOW=.8
/** How long the line of a single vehicle takes to fade, at its head and behind it. */
const HEAD=.35,LINE=5
/** The same for one that has gone in for the night. */
const GONE=.5

const square=(x:number)=>x>0?x*x:0

export interface Spot {x:number;y:number;z:number;tx:number;tz:number}
export interface Way {
  /** The place every so many metres. */
  readonly nodes:Int32Array
  readonly step:number
}

/** What a camera with an open shutter keeps of vehicles on their tracks. Each place on the track holds the share of the
 * time for which a vehicle covered it. A tram that waits is there for long, so stops and junctions grow bright by themselves,
 * and one that runs leaves the thinner a streak the faster it is. Lines that share a track share its places. */
export class Exposure {
  count=0
  /** x, y, z and the bearing of every place. */
  spots=new Float32Array(4*4096)
  /** Pairs of places with track between them. */
  readonly links:number[]=[]
  /** The kind of vehicle on each of those. */
  readonly kinds:number[]=[]
  /** The streak and the glow at each place. */
  light=new Float32Array(0)
  private fresh=new Float32Array(0)
  private readonly grid=new Map<number,number[]>()
  private readonly joined=new Set<number>()

  private cell(x:number,z:number){return Math.floor(x/PACE)*1000003+Math.floor(z/PACE)}
  private find({x,y,z,tx,tz}:Spot){
    for(let a=-1;a<2;a++)for(let b=-1;b<2;b++)for(const i of this.grid.get(this.cell(x+a*PACE,z+b*PACE))??[]){
      const [u,v,w,bearing]=this.spots.subarray(4*i,4*i+4),dx=x-u,dz=z-w
      if(Math.abs(v-y)<ABOVE&&Math.abs(dx*tx+dz*tz)<ALONG&&Math.abs(dz*tx-dx*tz)<BESIDE&&Math.sin(bearing)*tx-Math.cos(bearing)*tz>.8)return i
    }
  }
  private place(spot:Spot){
    const known=this.find(spot)
    if(known!==undefined)return known
    const i=this.count++,{x,y,z,tx,tz}=spot
    if(4*i>=this.spots.length){
      const more=new Float32Array(2*this.spots.length)
      more.set(this.spots)
      this.spots=more
    }
    this.spots.set([x,y,z,Math.atan2(tx,-tz)],4*i)
    const key=this.cell(x,z),row=this.grid.get(key)
    if(row)row.push(i)
    else this.grid.set(key,[i])
    return i
  }
  /** Lay a track of this length. */
  lay(length:number,kind:number,at:(s:number)=>Spot):Way{
    const n=Math.max(1,Math.round(length/PACE)),nodes=new Int32Array(n+1)
    for(let i=0;i<=n;i++){
      nodes[i]=this.place(at(i*length/n))
      if(!i||nodes[i]===nodes[i-1])continue
      const link=nodes[i-1]*16777216+nodes[i]
      if(this.joined.has(link))continue
      this.joined.add(link)
      this.links.push(nodes[i-1],nodes[i])
      this.kinds.push(kind)
    }
    return {nodes,step:length/n}
  }
  /** All tracks are there. */
  open(){
    this.grid.clear()
    this.joined.clear()
    this.light=new Float32Array(2*this.count)
    this.fresh=new Float32Array(this.count)
  }
  /** A vehicle went from one place to another in this share of the picture's time. It reaches `half` metres to each side of its middle. */
  pass({nodes,step}:Way,from:number,to:number,share:number,half:number){
    const low=Math.min(from,to),high=Math.max(from,to),long=high-low,wide=half+step/2,flat=half-step/2
    // How much of the stretch of a place the vehicle covers, summed up over all positions of the vehicle before `x`.
    const upTo=(x:number)=>(square(x+wide)-square(x+flat)-square(x-flat)+square(x-wide))/(2*step)
    const last=Math.min(nodes.length-1,Math.floor((high+wide)/step))
    for(let i=Math.max(0,Math.ceil((low-wide)/step));i<=last;i++){
      const s=i*step
      this.fresh[nodes[i]]+=share*(long<.05?upTo(high-s+.5)-upTo(high-s-.5):(upTo(high-s)-upTo(low-s))/long)
    }
  }
  /** The picture is taken, `seconds` after the last one. */
  take(seconds:number){
    const {light,fresh}=this,quick=1-Math.exp(-seconds/QUICK),slow=1-Math.exp(-seconds/SLOW)
    for(let i=0;i<fresh.length;i++){
      const now=fresh[i]
      light[2*i]+=(now-light[2*i])*quick
      light[2*i+1]+=(now-light[2*i+1])*slow
    }
    fresh.fill(0)
  }
  /** Instead, every place that a vehicle has touched keeps a line that fades very slowly, with a bright head. When it has gone in, all of the line goes out. */
  draw(seconds:number,working=true){
    const {light,fresh}=this,head=Math.exp(-seconds/HEAD),line=Math.exp(-seconds/(working?LINE:GONE))
    for(let i=0;i<fresh.length;i++){
      const now=fresh[i]>0?1:0
      light[2*i]=Math.max(now,light[2*i]*head)
      light[2*i+1]=Math.max(now,light[2*i+1]*line)
    }
    fresh.fill(0)
  }
}
