import {BARK,NEEDLE,TWIG,bareTree,evergreen,kindOf} from './habits.js'
import {grainOf} from './timber.js'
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

/** The picture of a bare tree far away, `angle` round from the front. It has every twig of the tree nearby, so the sky
 * shows through as much. */
export function paintBare(c:CanvasRenderingContext2D,id:number,angle:number,snowy=true){
  const [tree]=bareTree(id),{attributes:{position,normal},index,userData}=tree,{radius,along,around}=grainOf(tree),cos=Math.cos(angle),sin=Math.sin(angle),kind=kindOf(id),width=widthOf(id)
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
  haze(twigs.filter(({z})=>z<0))
  boughs.sort((a,b)=>a.z-b.z)
  const bark=BARK[kind].slice(0,3).map(v=>v*(kind?.105:.48))
  for(const piece of boughs){
    const thick=Math.min(1,Math.max(0,(piece.r*15-.012)/.028)),own=[piece]
    draw(own,css(TWIG[kind].map((v,i)=>v+(bark[i]-v)*thick)))
    // It is round: dark on one side, with snow along the top.
    if(piece.r>.004)draw([{...piece,x:piece.x+piece.r*.5,u:piece.u+piece.r*.5}],'rgba(18,16,14,.35)',.45)
    if(snowy&&piece.lie>.3)draw(own,css(SNOW.map(v=>v*LIT*1.5)),.3,.75)
  }
  haze(twigs.filter(({z})=>z>=0))
  if(evergreen(id))brushes()
  c.restore()

  /** Needles from the back to the front, dark inside the crown and white where they see the sky in winter. */
  function brushes(){
    if(!index)return
    interface Needle extends Piece {tone:number;snow:boolean}
    const all:Needle[]=[],green=NEEDLE[id===2?2:3]
    for(let i=userData.wood;i<index.count;i+=3){
      const a=index.getX(i),b=index.getX(i+2),x=position.getX(a),z=position.getZ(a),p=position.getX(b),s=position.getZ(b),sky=along(a)
      all.push({x:x*cos+z*sin,y:position.getY(a),u:p*cos+s*sin,v:position.getY(b),z:z*cos-x*sin,r:radius(a)*.8,lie:0,
        tone:Math.min(3,Math.floor(sky*4)),snow:snowy&&normal.getY(a)*.55+sky>.87})
    }
    all.sort((a,b)=>a.z-b.z)
    const SLICES=7
    for(let k=0;k<SLICES;k++){
      const slice=all.slice(Math.floor(all.length*k/SLICES),Math.floor(all.length*(k+1)/SLICES))
      for(let tone=0;tone<4;tone++)draw(slice.filter(n=>!n.snow&&n.tone===tone),css(green.map(v=>v*(.3+.7*(tone+.5)/4)/BRIGHT)))
      draw(slice.filter(n=>n.snow),css(SNOW))
    }
  }
}
