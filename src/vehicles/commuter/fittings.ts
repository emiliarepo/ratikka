import type {Batch,Vertex} from './batch.js'
import type {Trim} from './saloon.js'

const steel=0xb9c0c2,joint=0x77797a,dark=0x25282b,white=0xf4f4ef,red=0xc4252b,green=0x0d7f50,blue=0x24459c
/** The inner face of a side wall. */
const WALL=1.434

type Sheet=ReturnType<typeof sheet>
/** Draws on an upright wall. `across` runs to the right along it and `out` into the room, each along an axis. Layers lie 2 mm apart. */
function sheet(b:Batch,at:Vertex,across:Vertex,out:Vertex){
  const point=(u:number,v:number,layer:number):Vertex=>[at[0]+across[0]*u+out[0]*layer*.002,at[1]+v,at[2]+across[2]*u+out[2]*layer*.002]
  const rim=(u:number,v:number,r:number,n:number,layer:number)=>Array.from({length:n+1},(_,i)=>{
    const a=i*2*Math.PI/n
    return point(u+r*Math.cos(a),v+r*Math.sin(a),layer)
  })
  return {
    rect(u:number,v:number,w:number,h:number,ink:number,layer=1,lean=0){
      const c=Math.cos(lean),s=Math.sin(lean),corner=(x:number,y:number)=>point(u+x*c-y*s,v+x*s+y*c,layer)
      b.quad(corner(-w/2,-h/2),corner(w/2,-h/2),corner(w/2,h/2),corner(-w/2,h/2),ink)
    },
    disc(u:number,v:number,r:number,ink:number,layer=1,n=14){
      const middle=point(u,v,layer),edge=rim(u,v,r,n,layer)
      for(let i=0;i<n;i++)b.quad(middle,edge[i],edge[i+1],edge[i+1],ink)
    },
    ring(u:number,v:number,r:number,inner:number,ink:number,layer=1,n=14){
      const edge=rim(u,v,r,n,layer),hole=rim(u,v,inner,n,layer)
      for(let i=0;i<n;i++)b.quad(hole[i],edge[i],edge[i+1],hole[i+1],ink)
    },
    block(u:number,v:number,w:number,h:number,depth:number,ink:number){
      const wide=(k:0|2)=>Math.abs(across[k])*w+Math.abs(out[k])*depth
      b.box(at[0]+across[0]*u+out[0]*depth/2,at[1]+v,at[2]+across[2]*u+out[2]*depth/2,wide(0),h,wide(2),ink)
    },
  }
}

type Mark=readonly [u:number,v:number,w:number,h:number,lean?:number]
// Every picture is a few strokes on a disc of radius 1.
const pictures={
  smoke:[[-.1,-.1,.95,.17],[.46,.2,.08,.34]],
  dog:[[-.05,-.02,.72,.3],[-.32,-.33,.12,.42],[.24,-.33,.12,.42],[.42,.22,.32,.26],[-.46,.2,.1,.34,.5]],
  bottle:[[0,-.18,.34,.7],[0,.34,.14,.4]],
  pram:[[.04,.12,.85,.34],[.26,.36,.36,.3],[-.26,-.36,.24,.24],[.3,-.36,.24,.24],[-.54,.36,.1,.4,.5]],
  waves:[[0,-.42,.2,.2],[-.24,-.06,.44,.13,.6],[.24,-.06,.44,.13,-.6],[-.34,.3,.62,.13,.6],[.34,.3,.62,.13,-.6]],
  seat:[[-.2,.46,.26,.26],[-.2,.02,.26,.6,.12],[.1,-.3,.62,.2],[.34,-.56,.18,.4]],
} satisfies Record<string,readonly Mark[]>
type Picture=keyof typeof pictures
const banned:readonly Picture[]=['smoke','dog','bottle']
function badge(on:Sheet,u:number,v:number,r:number,picture:Picture){
  const no=banned.includes(picture)
  on.disc(u,v,r,no?white:picture==='seat'?blue:green)
  for(const [x,y,w,h,lean] of pictures[picture] as readonly Mark[])on.rect(u+x*r*.8,v+y*r*.8,w*r*.8,h*r*.8,no?dark:white,2,lean)
  if(no){
    on.ring(u,v,r,r*.8,red,2)
    on.rect(u,v,r*1.7,r*.17,red,3,-Math.PI/4)
  }
}

/** The box with the hammer for the windows. */
function hammer(on:Sheet,u:number,v:number){
  on.block(u,v,.125,.235,.05,white)
  on.rect(u,v,.072,.072,green,26)
  for(let i=0;i<4;i++)on.rect(u,v+.004,.052,.012,white,27,i*Math.PI/4)
  on.rect(u+.012,v-.013,.03,.013,green,28,-.7)
}

interface Bay {side:number;left:number;right:number;base:number;top:number;from:number;to:number}
/** Rounded corners in the seal of a window, inside and out, and the joints of the panels around it. */
export function windowBay(b:Batch,{side,left,right,base,top,from,to}:Bay,{wall,frame,strips}:Trim,first:boolean){
  const n=5,x=side*WALL
  for(const [z,d] of [[left,1],[right,-1]])for(const [y,e] of [[base,1],[top,-1]]){
    for(const [cz,cy,r,ink,at] of [[z+d*.037,y+e*.033,.09,frame,x],[z-d*.012,y-e*.033,.13,wall,x-side*.001]]){
      const arc=(i:number,x:number):Vertex=>{
        const a=i/n*Math.PI/2
        return [x,cy+e*r*(1-Math.sin(a)),cz+d*r*(1-Math.cos(a))]
      }
      for(let i=0;i<n;i++){
        b.quad([at,cy,cz],arc(i,at),arc(i+1,at),arc(i+1,at),ink)
        if(ink===frame)b.quad(arc(i,at),arc(i,side*1.53),arc(i+1,side*1.53),arc(i+1,at),ink)
      }
    }
  }
  const on=sheet(b,[side*1.4385,0,0],[0,0,1],[-side,0,0])
  if(!first)on.rect(from,(base+3.2)/2-.04,.006,3.2-base-.08,joint)
  on.rect((from+to)/2,top+.105,to-from,.005,joint)
  on.rect((from+to)/2,3.178,to-from,.017,dark)
  on.rect((from+to)/2,3.164,to-from,.008,steel)
  if(!first){
    const y=base+(top-base)*.8
    b.rod([side*1.44,y,from],[side*1.4,y,from],.009,steel,6)
    b.rod([side*1.408,y,from],[side*1.394,y,from],.017,steel,8)
  }
  // The heater runs along the foot of the wall behind a sloping grille.
  if(strips){
    const floor=base-.74,z=(from+to)/2,l=to-from,row=(t:number,z:number,lift=0):Vertex=>[side*(1.34+.09*t-lift),floor+.03+.23*t+lift*.4,z]
    b.quad(row(0,from),row(0,to),row(1,to),row(1,from),0xbfc2bf)
    for(let i=0;i<5;i++){
      const t=.3+i*.13
      b.quad(row(t,z-l*.47,.002),row(t,z+l*.47,.002),row(t+.06,z+l*.47,.002),row(t+.06,z-l*.47,.002),joint)
    }
  }
}

/** The table between seats that face each other. It hangs under the window until somebody folds it out. */
export function table(b:Batch,side:number,z:number,base:number,out:boolean){
  const pale=0xb4bab4
  if(out){
    for(const d of [-1,1])b.box(side*1.09,base-.026,z+d*.101,.69,.022,.198,pale)
    b.box(side*1.09,base-.028,z,.69,.018,.006,dark)
    b.rod([side*1.42,base-.34,z],[side*.98,base-.045,z],.014,steel,6)
  }else{
    b.box(side*1.4,base-.27,z,.034,.35,.4,pale)
    b.box(side*1.381,base-.27,z,.004,.35,.006,dark)
  }
  b.box(side*1.4,base-.092,z,.05,.024,.43,steel)
}

/** Two round notes about the seats, below a window. */
export function seatNotes(b:Batch,side:number,z:number,base:number){
  const on=sheet(b,[side*1.4425,base-.2,z],[0,0,-side],[-side,0,0])
  badge(on,-.05,0,.041,'seat')
  badge(on,.05,0,.041,'seat')
  on.rect(0,-.07,.17,.036,blue)
}

/** What hangs on a wall across the car, from its middle at `x`. `facing` is the way along the car that it looks. */
export function bulkhead(b:Batch,x:number,z:number,width:number,facing:number,{strips,partition}:Trim){
  const on=sheet(b,[x,0,z],[facing,0,0],[0,0,facing])
  if(strips&&partition<0x800000){
    // Ribbed panels, coarse ones over fine ones.
    for(let i=0;i<9;i++)on.block(-width*.23,2.17+i*.112,width*.44,.052,.012,i%2?0x2c4d46:0x31403e)
    for(let i=0;i<34;i++)on.rect(width*.23,2.14+i*.03,width*.44,.011,0x16211f)
    if(x<0){
      on.block(0,2.6,.46,.27,.035,dark)
      const row:readonly Picture[]=['pram','waves','smoke','bottle']
      for(const [i,picture] of row.entries())badge(sheet(b,[x,2.79,z+facing*.014],[facing,0,0],[0,0,facing]),(i-1.5)*.085,0,.035,picture)
      return
    }
    hammer(sheet(b,[x,0,z+facing*.012],[facing,0,0],[0,0,facing]),0,2.62)
    return
  }
  const y=2.52,w=Math.min(.52,width*.62),h=.74
  for(const s of [-1,1]){
    on.rect(s*w/2,y,.006,h-.05,joint)
    on.rect(0,y+s*h/2,w-.05,.006,joint)
    for(const t of [-1,1])on.rect(s*(w/2-.0125),y+t*(h/2-.0125),.036,.006,joint,1,-s*t*Math.PI/4)
  }
  on.disc(w/2-.05,y,.013,steel,2,8)
  hammer(on,-.03,y+.02)
}

/** The emergency handle in the pillar beside a door, a grab rail and notes. `v` is the middle of the pillar. */
export function doorPillar(b:Batch,side:number,v:number){
  const on=sheet(b,[side*1.3695,0,v],[0,0,-side],[-side,0,0])
  on.block(0,2.42,.09,.17,.022,white)
  on.block(0,2.425,.062,.125,.034,red)
  on.block(0,2.4,.046,.018,.05,white)
  on.rect(0,2.27,.075,.075,white)
  for(let i=0;i<4;i++)on.rect(-.004,2.294-i*.014,.052-i%2*.014,.005,joint,2)
  on.rect(0,2.18,.075,.06,blue)
  for(let i=0;i<4;i++)on.rect(.045,.86+i*.19,.026,.15,joint)
  for(const y of [.95,1.33])b.rod([side*1.3695,y,v+.02],[side*1.325,y,v+.02],.011,steel,6)
  b.rod([side*1.325,.9,v+.02],[side*1.325,1.38,v+.02],.014,steel,8)
}

/** Pictures on both sides of the glass beside a door. */
export function glassNotes(b:Batch,x:number,z:number,strips:boolean){
  const row:readonly Picture[]=strips?['pram','waves','smoke','bottle']:banned
  for(const facing of [-1,1]){
    const on=sheet(b,[x,2.29,z+facing*.003],[facing,0,0],[0,0,facing])
    for(const [i,picture] of row.entries())badge(on,(i-(row.length-1)/2)*.084,0,.035,picture)
  }
}

/** A bucket on the pole beside a door, or a cabinet for sorted waste. */
export function wasteBin(b:Batch,x:number,z:number,inward:number,{strips,partition}:Trim){
  const {box,rod,quad}=b
  if(strips&&partition<0x800000){
    const u=x+.42,v=z+inward*.105
    box(u,1.03,v,.56,.86,.17,0x1f6b50)
    box(u,1.475,v,.58,.03,.19,steel)
    for(const k of [-1,0,1]){
      const a=u+k*.175
      quad([a-.06,1.4915,v-.06],[a+.06,1.4915,v-.06],[a+.06,1.4915,v+.06],[a-.06,1.4915,v+.06],dark)
      quad([a-.03,1.493,v+inward*.02-.012],[a+.03,1.493,v+inward*.02-.012],[a+.03,1.493,v+inward*.02+.012],[a-.03,1.493,v+inward*.02+.012],0x4fb35a)
    }
    return
  }
  const u=x+.13,v=z+inward*.09
  rod([u,.74,v],[u,1.03,v],.1,steel,14)
  rod([u,.985,v],[u,1.05,v],.108,dark,14)
  rod([u,1.05,v],[u,1.066,v],.098,steel,14)
  rod([u,1.066,v],[u,1.068,v],.046,dark,10)
}
