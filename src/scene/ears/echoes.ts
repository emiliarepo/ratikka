import type {Outlines} from './outlines.js'
import type {Spot} from './survey.js'

/** Directions in which the ears look for walls, and metres that they look. */
export const AROUND=96
const FAR=150
/** Rays that leave the ears for one answer, how many of them in a step, and how often each is thrown back at most, by stone and by all there is. */
const RAYS=480,SLICE=16,BOUNCES=14,HITS=36
/** What a front with its windows returns of the energy, and how much of that goes anywhere and not as from a mirror. */
const STONE=.9,ROUGH=.3
/** Metres of way that one step of the decay covers, and how many steps. */
const BIN=3.43,BINS=150
/** How wide apart two walls may lie in depth and turn to count as one front. */
const FLUSH=.9,TURNED=.985
export interface Front {x:number;z:number;gap:number;share:number;/** From where to where along it, in metres to the left of its foot, as seen from the ears. */from:number;until:number}

/** Lets rays run between the real houses until nothing of them is left, and finds how a street answers a clap at the ears. */
export class Echoes{
  /** Metres to the first wall in each direction, clockwise from the north, and how far its top is above the ears. */
  readonly gaps=new Float32Array(AROUND).fill(FAR)
  readonly tops=new Float32Array(AROUND)
  private readonly hit=new Int32Array(AROUND).fill(-1)
  /** Corners past which a sound can bend. */
  readonly corners:number[]=[]
  readonly fronts:Front[]=[]
  /** Energy of everything after the first echoes against the source at one metre, seconds in which it falls by 60 dB, and whether these are known yet. */
  late=0
  tail=.3
  known=false
  private readonly decay=new Float64Array(BINS)
  private sent=0
  private round=0
  private readonly eye={x:0,y:0,z:0}
  private seed=1
  constructor(private readonly walls:Outlines){}
  private random(){this.seed=Math.imul(this.seed,1664525)+1013904223|0;return (this.seed>>>0)/4294967296}
  /** Looks around at once. The rays of the tail go on from here, so whoever walks hears the mean of a few steps. */
  look(eye:Spot,most:number){
    const {gaps,tops,hit,walls,corners}=this,turn=2*Math.PI/AROUND
    Object.assign(this.eye,{x:eye.x,y:eye.y,z:eye.z})
    for(let i=0;i<AROUND;i++){
      gaps[i]=walls.cast(eye.x,eye.z,Math.sin(i*turn),-Math.cos(i*turn),FAR,eye.y+1)
      hit[i]=walls.wall
      tops[i]=walls.wall<0?0:walls.side(walls.wall,4)-eye.y
    }
    corners.length=0
    const met=new Set(hit)
    for(const w of met)if(w>=0)for(const [k,l] of [[0,1],[2,3]] as const){
      const x=walls.side(w,k),z=walls.side(w,l),far=Math.hypot(x-eye.x,z-eye.z)
      // A step away from the stone, or the wall itself would stand in the way.
      const ox=walls.side(w,5),oz=walls.side(w,6),out=ox*(eye.x-x)+oz*(eye.z-z)>0?.12:-.12,tx=-oz,tz=ox
      const mx=walls.side(w,2-k)-x,mz=walls.side(w,3-k)-z,along=mx*tx+mz*tz>0?-.12:.12
      const cx=x+ox*out+tx*along,cz=z+oz*out+tz*along
      if(far<FAR&&walls.clear(eye.x,eye.y,eye.z,cx,eye.y,cz))corners.push(cx,cz)
    }
    this.front(most)
    if(!this.known)this.forget()
  }
  /** Houses in a row make one front. */
  private front(most:number){
    const {fronts,hit,walls,eye,tops}=this
    fronts.length=0
    const done=new Set<number>()
    for(const [i,w] of hit.entries()){
      if(w<0||done.has(w))continue
      done.add(w)
      let nx=walls.side(w,5),nz=walls.side(w,6),gap=(walls.side(w,0)-eye.x)*nx+(walls.side(w,1)-eye.z)*nz
      if(gap<0){nx=-nx;nz=-nz;gap=-gap}
      if(gap<.3)continue
      const ends=[0,2].map(k=>(walls.side(w,k)-eye.x)*-nz+(walls.side(w,k+1)-eye.z)*nx),from=Math.min(...ends),until=Math.max(...ends),high=Math.min(1,tops[i]/6)
      const same=fronts.find(f=>f.x*nx+f.z*nz>TURNED&&Math.abs(f.gap-gap)<FLUSH&&from<f.until+3&&until>f.from-3)
      if(same){
        const old=same.until-same.from,now=until-from,all=old+now
        same.gap=(same.gap*old+gap*now)/all
        same.share=(same.share*old+.8*high*now)/all
        same.from=Math.min(same.from,from)
        same.until=Math.max(same.until,until)
      }else fronts.push({x:nx,z:nz,gap,share:.8*high,from,until})
    }
    // How much a front matters: how loudly it sends back what passes the ears, and in how many directions.
    const worth=({share,gap,from,until}:Front)=>share*(Math.atan((until+1)/gap)-Math.atan((from-1)/gap))/(gap+3)
    fronts.sort((a,b)=>worth(b)-worth(a))
    if(fronts.length>most)fronts.length=most
    // A front keeps its place in the row while the head turns.
    fronts.sort((a,b)=>Math.atan2(a.x,a.z)-Math.atan2(b.x,b.z))
  }
  /** Begins again, for the ears went under a roof or came out from under one. */
  forget(){
    this.known=false
    this.sent=0
    this.decay.fill(0)
  }
  /** Some more rays. `soft` is how much of the ground is grass or snow. `over` tells how high stone hangs above a place, and `ceiling` how high above the ears. */
  trace(soft:number,rays=SLICE,all=RAYS,ceiling=Infinity,over?:(x:number,z:number)=>number){
    const {eye,walls,decay}=this,n=Math.min(rays,all-this.sent),floor=eye.y-1.65,ground=.94-.5*soft
    for(let r=0;r<n;r++){
      const k=this.sent++,az=2*Math.PI*((k*.6180339887+this.round*.137)%1),up=1-2*((k+.5)/all),flat=Math.sqrt(1-up*up)
      let x=eye.x,z=eye.z,y=eye.y,ux=Math.sin(az),uz=-Math.cos(az),rise=up/Math.max(.02,flat),way=0,energy=1/all,met=0
      for(let b=0;b<HITS&&met<BOUNCES&&way<BINS*BIN&&energy>1e-4/all;b++){
        // What goes down comes up from the ground again, and what goes up from the underside of a bridge.
        const flatly=rise<0?(floor-y)/rise:rise>0?(ceiling-y)/rise:Infinity,d=walls.cast(x,z,ux,uz,Math.min(FAR,flatly),y,rise),w=walls.wall
        const level=w<0&&flatly<FAR
        if(level&&rise>0&&over!(x+ux*flatly,z+uz*flatly)===Infinity||!level&&w<0)break
        x+=ux*d;z+=uz*d;y+=rise*d
        way+=d*Math.hypot(1,rise)
        if(level&&rise<0){energy*=ground;y=floor;rise=-rise;continue}
        const nx=level?0:(walls.side(w,5)*ux+walls.side(w,6)*uz>0?-1:1)*walls.side(w,5),nz=level?0:(walls.side(w,5)*ux+walls.side(w,6)*uz>0?-1:1)*walls.side(w,6),ny=level?-1:0
        x+=nx*.03;z+=nz*.03;y+=ny*.03
        energy*=STONE
        // The first echo of each wall has a place of its own in the street. A ceiling has none, so it counts from the first.
        if(met||level){
          const dx=eye.x-x,dy=eye.y-y,dz=eye.z-z,far=Math.sqrt(dx*dx+dy*dy+dz*dz),facing=(dx*nx+dy*ny+dz*nz)/far
          if(facing>0&&walls.clear(x,y,z,eye.x,eye.y,eye.z)){
            const bin=Math.floor((way+far)/BIN)
            if(bin<BINS)decay[bin]+=4*energy*facing/Math.max(1,far*far)
          }
        }
        met++
        const strays=this.random()<ROUGH
        if(strays){
          // Anywhere, but rather straight out of the stone.
          const s=Math.sqrt(this.random())*(this.random()<.5?-1:1),a=2*Math.PI*this.random(),c=Math.sqrt(1-s*s),side=s*Math.cos(a),high=s*Math.sin(a)
          if(level){const long=Math.max(.02,Math.abs(s));ux=Math.cos(a);uz=Math.sin(a);rise=-c/long}
          else{const long=Math.hypot(c,side);ux=(nx*c-nz*side)/long;uz=(nz*c+nx*side)/long;rise=high/long}
        }else if(level)rise=-rise
        else{const twice=2*(ux*nx+uz*nz);ux-=twice*nx;uz-=twice*nz}
      }
    }
    if(this.sent<all)return false
    this.settle()
    return true
  }
  /** Reads the tail off the energy that came back. */
  private settle(){
    const {decay}=this
    let sum=0,n=0,sx=0,sy=0,sxx=0,sxy=0
    for(const e of decay)sum+=e
    let left=sum
    for(let i=0;i<BINS&&sum>0;i++){
      left-=decay[i]
      const down=10*Math.log10(left/sum+1e-12)
      if(down<-25)break
      if(down<-2){const t=(i+1)*BIN/343;n++;sx+=t;sy+=down;sxx+=t*t;sxy+=t*down}
    }
    const slope=n>2?(n*sxy-sx*sy)/(n*sxx-sx*sx):-400,tail=Math.max(.1,Math.min(3,-60/slope)),k=this.known?.35:1
    this.late+=(sum-this.late)*k
    this.tail+=(tail-this.tail)*k
    this.known=true
    this.round++
    this.sent=0
    decay.fill(0)
  }
}
