import {BARK,NEEDLE,TWIG,WHITE_FROM,WHITE_TO,bareTree,evergreen,grainOf,kindOf} from './habits.js'
import {FAR_FULL,toneOf} from './timber.js'
import {FULL,LATE,fullness,leafColour} from './seasons.js'
import type {Season} from './atlas.js'
import {widthOf} from './trees.js'

/** Wood in a picture is lit at this share of its colour. */
const LIT=.6
const css=(rgb:readonly number[],snow=0)=>'rgb('+rgb.map((v,i)=>{
  const x=Math.min(1,(v+(SNOW[i]-v)*snow)/LIT)
  return Math.round(255*(x<=.0031308?x*12.92:1.055*x**(1/2.4)-.055))
}).join(' ')+')'
const SNOW=[.5,.53,.57] as const
/** Needles are painted darker than wood, because the light of the distant picture is stronger on them. */
const BRIGHT=1.6
/** Pieces of wood that are drawn at once. Where two of them cross, the later ones cover more of the sky. */
const PART=260

/** The picture of a tree far away, `angle` round from the front. It has every twig and leaf of the tree nearby, so the sky
 * shows through as much. */
export function paintGrown(c:CanvasRenderingContext2D,id:number,angle:number,season:Season){
  const snowy=season==='winter'
  const [tree]=bareTree(id),{attributes:{position,normal},index,userData}=tree,{radius,rank,along,around}=grainOf(tree),cos=Math.cos(angle),sin=Math.sin(angle),kind=kindOf(id),width=widthOf(id)
  interface Piece {x:number;y:number;u:number;v:number;z:number;r:number;lie:number}
  const twigs:Piece[]=[],boughs:Piece[]=[]
  if(!index)return
  for(let i=0;i<userData.wood;i+=6){
    const a=index.getX(i),round=around(a),b=index.getX(i+(round<-.95?1:2))
    // One line for each piece of a stem: the first side of round wood, and one edge of flat wood.
    if(round>-.89)continue
    const x=position.getX(a),y=position.getY(a),z=position.getZ(a),p=position.getX(b),q=position.getY(b),s=position.getZ(b)
    const u=p*cos+s*sin,from=x*cos+z*sin,long=Math.hypot(p-x,q-y,s-z)||1
    const piece={x:from,y,u,v:q,z:z*cos-x*sin,r:(radius(a)+radius(b))/2,lie:1-Math.abs(q-y)/long}
    ;(round>-.95?boughs:twigs).push(piece)
  }
  c.save()
  c.translate(256,497)
  c.scale(481/width,-481)
  c.lineCap='round'
  const draw=(list:readonly Piece[],colour:string,thick=1,rise=0)=>{
    for(let i=0;i<list.length;i+=PART){
      const part=list.slice(i,i+PART)
      c.beginPath()
      for(const {x,y,u,v,r} of part){c.moveTo(x,y+r*rise);c.lineTo(u,v+r*rise)}
      c.lineWidth=2*thick*part.reduce((sum,{r})=>sum+r,0)/part.length
      c.strokeStyle=colour
      c.stroke()
    }
  }
  /** Twigs of about the same thickness and slope go together. */
  const haze=(list:readonly Piece[])=>{
    for(const lying of [false,true]){
      const some=list.filter(({lie})=>lie>.42===lying).sort((a,b)=>a.r-b.r)
      draw(some,css(TWIG[kind],snowy?lying?.18:.03:0))
    }
  }
  green(true)
  haze(twigs.filter(({z})=>z<0))
  boughs.sort((a,b)=>a.z-b.z)
  const bark=BARK[kind].slice(0,3).map(v=>v*(kind?.105:.48))
  for(const piece of boughs){
    const thick=Math.min(1,Math.max(0,kind?(piece.r*15-.012)/.028:(piece.r*15-WHITE_FROM)/(WHITE_TO-WHITE_FROM))),own=[piece]
    draw(own,css(TWIG[kind].map((v,i)=>v+(bark[i]-v)*thick)))
    // It is round: dark on one side, with snow along the top.
    if(piece.r>.004)draw([{...piece,x:piece.x+piece.r*.5,u:piece.u+piece.r*.5}],'rgba(18,16,14,.35)',.45)
    if(snowy&&piece.lie>.3)draw(own,css(SNOW.map(v=>v*LIT*1.5)),.3,.75)
  }
  haze(twigs.filter(({z})=>z>=0))
  green(false)
  c.restore()

  /** Needles or leaves behind the trunk or in front of it, from the back to the front. They are dark inside the crown, and
   * needles that see the sky are white in winter. */
  function green(behind:boolean){
    if(!index||!evergreen(id)&&snowy)return
    const needles=evergreen(id),step=needles?3:12,size=needles?1:FULL[season][1]*FAR_FULL,own=needles?NEEDLE[id===2?2:3]:leafColour(id,season)
    interface Blade {at:number;z:number;tone:number}
    const all:Blade[]=[]
    for(let i=userData.wood;i<index.count;i+=step){
      const a=index.getX(i),z=position.getZ(a)*cos-position.getX(a)*sin,sky=along(a)
      if(z<0!==behind||!needles&&rank(a)>fullness(season,position.getY(a)))continue
      const snow=needles&&snowy&&normal.getY(a)*.55+sky>.87
      all.push({at:i,z,tone:snow?-1:Math.min(3,Math.floor((needles?sky:sky*.7+toneOf(around(a)/6*32767)*.3)*4))})
    }
    all.sort((a,b)=>a.z-b.z)
    const SLICES=5
    for(let k=0;k<SLICES;k++)for(let tone=-1;tone<4;tone++){
      c.beginPath()
      let some=false
      for(let n=Math.floor(all.length*k/SLICES);n<Math.floor(all.length*(k+1)/SLICES);n++){
        const blade=all[n]
        if(blade.tone!==tone)continue
        some=true
        const corner=(j:number)=>{
          const v=needles?index.getX(blade.at+j):index.getX(blade.at)+j,long=needles?0:radius(v)*size
          return [(position.getX(v)+(needles?0:normal.getX(v)*long))*cos+(position.getZ(v)+(needles?0:normal.getZ(v)*long))*sin,position.getY(v)+(needles?0:normal.getY(v)*long)] as const
        }
        c.moveTo(...corner(0))
        if(needles)c.lineTo(...corner(2))
        // A leaf goes by its widest places on both sides and its tip.
        else for(const j of [7,1,6])c.lineTo(...corner(j))
      }
      if(!some)continue
      const colour=tone<0?css(SNOW):css(own.map((v,i)=>(season==='autumn'&&!needles?v+(LATE[i]-v)*Math.max(0,.75-tone*.4):v)*(.3+.7*(tone+.5)/4)*(needles?1:1.25)/BRIGHT))
      if(needles){
        c.lineWidth=1.6*radius(index.getX(userData.wood))
        c.strokeStyle=colour
        c.stroke()
      }else{
        c.fillStyle=colour
        c.fill()
      }
    }
  }
}
