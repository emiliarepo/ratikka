import {DataTexture,LinearFilter,LinearMipmapLinearFilter,RGFormat,RepeatWrapping,UnsignedByteType} from 'three'

/** Texels along each side of the sheet of ice, and the metres of glass that it covers. */
export const SIDE=768,SHEET=.6
/** Pairs of barbs come this many steps apart, on a stem and on a barb. */
const APART=[7,5] as const
/** Steps after which nothing counts as young ice any more. */
const YOUNG=560
/** A tip that still grows. `kind` counts how often its stem has forked, and `plant` is the stem that it belongs to. */
interface Tip {x:number;y:number;turn:number;curl:number;left:number;kind:0|1|2;plant:number;since:number;next:number}
const wrap=(n:number)=>((n%SIDE)+SIDE)%SIDE

/** Ice flowers: ferns that spring up one after another, fork at about the angle of a snow crystal and stop where they meet each other. The first
 * number of a texel is how much ice there is, the second how early it froze. The sheet has no edges, so it can be laid side by side. */
export function grow(){
  let state=7
  const random=()=>{
    state=(Math.imul(state,1664525)+1013904223)|0
    return (state>>>0)/4294967296
  }
  const owner=new Uint16Array(SIDE*SIDE),ice=new Uint8Array(SIDE*SIDE),early=new Uint8Array(SIDE*SIDE)
  let tips:Tip[]=[],plant=0
  for(let n=0;n<74;n++){
    const x=random()*SIDE,y=random()*SIDE,stems=2+Math.floor(random()*2.6),upwards=Math.PI/2+(random()-.5)*2.6
    for(let k=0;k<stems;k++)tips.push({x,y,turn:upwards+(k-(stems-1)/2)*.75,curl:(random()-.5)*.014,left:(170+random()*300)*(1-n/110),kind:0,plant:++plant,since:n*6,next:3+random()*6})
  }
  for(let clock=0;tips.length;clock++){
    const next:Tip[]=[]
    for(const tip of tips){
      if(clock<tip.since){next.push(tip);continue}
      const {kind}=tip
      tip.turn+=tip.curl+(random()-.5)*(kind?.05:.035)
      tip.x=wrap(tip.x+Math.cos(tip.turn))
      tip.y=wrap(tip.y+Math.sin(tip.turn))
      const u=Math.floor(tip.x),v=Math.floor(tip.y),cell=v*SIDE+u,steps=clock-tip.since
      if(--tip.left<0||owner[cell]&&owner[cell]!==tip.plant)continue
      owner[cell]=tip.plant
      early[cell]=Math.max(early[cell]!,255*Math.max(.03,1-clock/YOUNG))
      const strong=[255,205,145][kind]!*Math.min(1,.4+tip.left/(kind?16:60))
      for(let q=v-1;q<=v+2;q++)for(let p=u-1;p<=u+2;p++){
        const at=wrap(q)*SIDE+wrap(p)
        ice[at]=Math.max(ice[at]!,strong*(1-((p-tip.x)**2+(q-tip.y)**2)/2.6))
      }
      next.push(tip)
      if(kind===2||steps<tip.next)continue
      tip.next=steps+APART[kind]*(.6+random()*.8)
      for(const side of [1,-1])if(random()<.94)next.push({x:tip.x,y:tip.y,turn:tip.turn+side*(kind?.72:.9)*(.85+random()*.3),curl:kind?0:-side*.012*random(),
        left:Math.min(kind?12:72,tip.left*(kind?.45:.36)+4)*(.45+random()*.55),kind:kind?2:1,plant:tip.plant,since:clock+1,next:4+random()*3})
    }
    tips=next
  }
  // The film between the needles is as old as they are, and ends softly.
  const row=new Uint8Array(SIDE)
  const spread=(line:number,step:number,of:(i:number)=>number)=>{
    for(let n=0;n<SIDE;n++){
      for(let i=0;i<SIDE;i++)row[i]=early[n*line+i*step]!
      for(let i=0;i<SIDE;i++)early[n*line+i*step]=of(i)
    }
  }
  const most=(i:number)=>{
    let top=0
    for(let d=-4;d<=4;d++)top=Math.max(top,row[wrap(i+d)]!)
    return top
  }
  const mean=(i:number)=>(row[wrap(i-2)]!+row[wrap(i-1)]!+row[i]!+row[wrap(i+1)]!+row[wrap(i+2)]!)/5
  for(const of of [most,mean]){
    spread(SIDE,1,of)
    spread(1,SIDE,of)
  }
  const both=new Uint8Array(SIDE*SIDE*2)
  for(let i=0;i<ice.length;i++){both[i*2]=ice[i]!;both[i*2+1]=early[i]!}
  return both
}
let sheet:DataTexture|undefined
/** The same sheet for all windows, laid anew on each. */
export function flowers(){
  if(sheet)return sheet
  sheet=new DataTexture(grow(),SIDE,SIDE,RGFormat,UnsignedByteType,undefined,RepeatWrapping,RepeatWrapping,LinearFilter,LinearMipmapLinearFilter,4)
  sheet.name='Ice flowers'
  sheet.generateMipmaps=true
  sheet.needsUpdate=true
  return sheet
}
