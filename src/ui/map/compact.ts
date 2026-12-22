import {bounds as assertBounds,type Bounds} from './data.js'

// The map file unpacks to 89 MB of text, and to several times that as objects. This
// reads its bytes straight into whole metres of two bytes each and makes no garbage.
export interface Batch {kind:string;points:Int16Array;ends:Uint32Array;boxes:Int16Array}
const NUMBERS=65536,WAYS=4096
const areas=new Set(['green','buildings','water'])

export class CompactWays {
  private points=new Int16Array(NUMBERS)
  private readonly ends=new Uint32Array(WAYS)
  private readonly boxes=new Int16Array(4*WAYS)
  private kind='';private ways=0;private from=0;private at=0
  constructor(readonly batches:Batch[]=[]){}
  /** Next point of the shape being read. */
  point(x:number,z:number){
    if(!(Math.abs(x)<32768&&Math.abs(z)<32768))throw Error('Map point out of range')
    if(this.at+2>this.points.length){
      // Pack the finished shapes, and make room only for a shape that is longer than all of it.
      if(this.ways)this.pack()
      else{
        const longer=new Int16Array(2*this.points.length)
        longer.set(this.points);this.points=longer
      }
    }
    this.points[this.at++]=x;this.points[this.at++]=z
  }
  /** Ends the shape. Points closer than `gap` metres to the last one kept go, but never an end. */
  end(kind:string,gap:number){
    if(this.at<this.from+4)throw Error('Invalid way in '+kind)
    if(kind!==this.kind){this.pack();this.kind=kind}
    const p=this.points,last=this.at-2
    let to=this.from,a=p[to],b=p[to+1],l=a,r=a,t=b,m=b
    to+=2
    for(let i=to;i<=last;i+=2){
      const x=p[i],z=p[i+1]
      if(i<last&&Math.hypot(x-a,z-b)<gap)continue
      a=p[to++]=x;b=p[to++]=z
      if(x<l)l=x
      if(x>r)r=x
      if(z<t)t=z
      if(z>m)m=z
    }
    const j=4*this.ways
    this.boxes[j]=l;this.boxes[j+1]=t;this.boxes[j+2]=r;this.boxes[j+3]=m
    this.ends[this.ways++]=this.from=this.at=to
    if(this.ways===WAYS)this.pack()
  }
  /** Stores the finished shapes at their exact size and keeps the one being read. */
  pack(){
    if(!this.ways)return
    const {from,at,ways}=this
    this.batches.push({kind:this.kind,points:this.points.slice(0,from),ends:this.ends.slice(0,ways),boxes:this.boxes.slice(0,4*ways)})
    this.points.copyWithin(0,from,at)
    this.at=at-from;this.from=this.ways=0
  }
  /** Names every shape of these kinds that touches the box: its numbers lie in points[from..to).
   * Areas smaller than `least` metres both ways stay out. */
  near([l,t,r,b]:Bounds,kinds:ReadonlySet<string>,take:(kind:string,points:Int16Array,from:number,to:number)=>void,least=0){
    for(const {kind,points,ends,boxes} of this.batches)if(kinds.has(kind))for(let i=0;i<ends.length;i++){
      const j=4*i
      if(boxes[j]>r||boxes[j+2]<l||boxes[j+1]>b||boxes[j+3]<t)continue
      if(least&&areas.has(kind)&&boxes[j+2]-boxes[j]<least&&boxes[j+3]-boxes[j+1]<least)continue
      take(kind,points,i?ends[i-1]:0,ends[i])
    }
  }
}

/** Draws one stored shape without points closer than `gap` metres to the last one. With a box,
 * stretches wholly to one side of it become straight, which looks the same inside. */
export function trace(path:Pick<Path2D,'moveTo'|'lineTo'>,points:Int16Array,from:number,to:number,gap:number,box?:Bounds){
  const side=(i:number)=>box?+(points[i]<box[0])|+(points[i]>box[2])<<1|+(points[i+1]<box[1])<<2|+(points[i+1]>box[3])<<3:0
  let x=points[from],z=points[from+1],last=side(from),own=to>from+2?side(from+2):0
  path.moveTo(x,z)
  for(let i=from+2;i<to;i+=2){
    const next=i<to-2?side(i+2):0
    if(!(i<to-2&&(last&own&next||Math.abs(points[i]-x)<gap&&Math.abs(points[i+1]-z)<gap))){
      path.lineTo(x=points[i],z=points[i+1])
      last=own
    }
    own=next
  }
}

const QUOTE=34,COMMA=44,MINUS=45,DOT=46,ZERO=48,COLON=58,BACKSLASH=92

/** Keeps the shapes of the kinds in `gaps`, and the sea as the kind `sea`. Everything else passes by. */
export class AtlasReader {
  private bounds:number[]=[]
  private depth=0;private quoted=false;private escaped=false
  private word='';private field='';private layer=''
  // How deep the numbers of a point lie in the value being read, or 0.
  private deep=0
  private digits=false;private value=0;private sign=1;private scale=0
  private n=0;private x=0;private z=0
  // The small file stores each point after the first of a shape as a step from the last one.
  private steps=false;private a=0;private b=0
  private enough=false
  private readonly missing:Set<string>
  constructor(private readonly ways:CompactWays,private readonly gaps:Readonly<Record<string,number>>){
    this.missing=new Set(['bounds',...Object.keys(gaps)])
  }
  private invalid():never{throw Error('Invalid map atlas')}
  private number(){
    if(!this.digits)return
    const v=this.sign*this.value
    if(this.field==='bounds')this.bounds.push(v)
    else if(this.n===0)this.x=v
    else this.z=v
    this.n++
    this.digits=false;this.value=this.scale=0;this.sign=1
  }
  /** Reads on, and says whether everything asked for has passed. */
  feed(bytes:Uint8Array){
    for(let i=0;i<bytes.length&&!this.enough;i++){
      const c=bytes[i]
      if(this.quoted){
        // Only names of fields and layers matter. The rest can be megabytes long.
        if(this.escaped)this.escaped=false
        else if(c===BACKSLASH)this.escaped=true
        else if(c===QUOTE)this.quoted=false
        else if(this.word.length<32)this.word+=String.fromCharCode(c)
        continue
      }
      if(this.deep&&this.depth===this.deep){
        if(c>=ZERO&&c<ZERO+10){
          this.digits=true
          if(this.scale){this.value+=(c-ZERO)*this.scale;this.scale/=10}
          else this.value=this.value*10+c-ZERO
          continue
        }
        if(c===MINUS){this.sign=-1;continue}
        if(c===DOT){this.scale=.1;continue}
        if(c===COMMA){this.number();continue}
      }
      switch(c){
        case QUOTE:this.quoted=true;this.word='';break
        case COLON:
          if(this.depth===1){
            this.field=this.word;this.layer=''
            if(this.field==='steps')this.steps=true
            this.deep=this.field==='bounds'?2:this.field==='sea'?4:0
          }else if(this.depth===2&&this.field==='layers'){
            this.layer=this.word
            this.deep=this.layer in this.gaps?6:0
          }
          break
        case 91:case 123:
          this.depth++
          if(this.depth===this.deep)this.n=0
          else if(this.depth===this.deep-1)this.a=this.b=0
          break
        case 93:case 125:
          if(this.deep){
            if(this.depth===this.deep){
              this.number()
              if(this.field!=='bounds'){
                if(this.n!==2)this.invalid()
                if(this.steps){this.x=this.a+=this.x;this.z=this.b+=this.z}
                this.ways.point(this.x,this.z)
              }
            }else if(this.depth===this.deep-1&&this.field!=='bounds'){
              const kind=this.layer||this.field
              this.ways.end(kind,this.gaps[kind])
            }
          }
          if(--this.depth<0)this.invalid()
          // The end of a field or a layer.
          if(this.deep&&this.depth===(this.layer?2:1)){
            this.missing.delete(this.layer||this.field)
            this.deep=0
            this.enough=!this.missing.size
          }
      }
    }
    return this.enough
  }
  /** The city's bounds, once everything needed has passed. */
  finish():Bounds{
    this.ways.pack()
    const found:unknown=this.bounds
    if(!this.enough||!assertBounds(found))return this.invalid()
    return found
  }
}
