import {BufferAttribute,MeshBasicMaterial,type Group} from 'three'
import {drawnPicture} from '../../render/drawn.js'
import {Batch,xyz,type LinePose,type Point} from '../../render/mesh.js'
import {stationPrint} from './slabs.js'

export type Arrow='up'|'left'|'right'|'down'
export interface Sign {arrow:Arrow,name:readonly [fi:string,sv:string],tracks?:string,lift?:boolean,exit?:boolean}
const WIDE=1024,HIGH=160
/** Metres of a sign that hangs from the ceiling. */
export const SIGN=[2.56,.4] as const
const keyOf=({arrow,name,tracks='',lift,exit}:Sign)=>[arrow,...name,tracks,!!lift,!!exit].join('|')

function paintSign(c:CanvasRenderingContext2D,top:number,{arrow,name:[fi,sv],tracks,lift,exit}:Sign){
  c.fillStyle=exit?'#0c7a45':'#17408b';c.fillRect(0,top,WIDE,HIGH)
  c.strokeStyle=c.fillStyle='#f6f7f4';c.lineCap='butt';c.lineJoin='miter';c.lineWidth=15
  const right=arrow==='right'&&!lift,x=right?WIDE-82:82,y=top+HIGH/2
  c.save();c.translate(x,y);c.rotate({up:0,right:Math.PI/2,down:Math.PI,left:-Math.PI/2}[arrow])
  c.beginPath();c.moveTo(0,50);c.lineTo(0,-44);c.moveTo(-36,-6);c.lineTo(0,-46);c.lineTo(36,-6);c.stroke()
  c.restore()
  let from=right?46:164
  if(lift){
    // Two people in a car.
    c.lineWidth=7;c.strokeRect(from,y-50,92,100)
    for(const d of [27,65]){c.beginPath();c.arc(from+d,y-26,9,0,7);c.fill();c.fillRect(from+d-10,y-13,20,52)}
    from+=124
  }
  if(exit){
    c.beginPath();c.arc(from+44,y-42,12,0,7);c.fill()
    c.lineWidth=13;c.beginPath();c.moveTo(from+40,y-26);c.lineTo(from+30,y+12);c.lineTo(from+52,y+30);c.lineTo(from+44,y+56)
    c.moveTo(from+30,y+12);c.lineTo(from+8,y+40);c.moveTo(from+12,y-6);c.lineTo(from+38,y-22);c.lineTo(from+66,y-2);c.stroke()
    from+=110
  }
  c.textAlign='left'
  if(tracks){
    c.font='700 112px Arial';c.fillText(tracks,from,y+40,250)
    from+=Math.min(250,c.measureText(tracks).width)+44
  }
  const room=(right?WIDE-150:WIDE-30)-from
  c.font='600 62px Arial';c.fillText(fi,from,y-8,room)
  c.font='400 54px Arial';c.fillText(sv,from,y+54,room)
}

/** Printed boards of the tunnels. They share one picture, one mesh and one draw. */
export class Boards {
  private faces=new Batch()
  private uv:number[]=[]
  private signs=new Map<string,{sign:Sign,row:number}>()
  readonly placed:{sign:Sign,at:Point}[]=[]
  /** Hang a sign on a pose, facing the way of the pose. */
  put(p:LinePose,h:number,sign:Sign,ahead=0,[w,t]:readonly [number,number]=SIGN){
    const key=keyOf(sign),known=this.signs.get(key),row=known?.row??this.signs.size
    if(!known)this.signs.set(key,{sign,row})
    // Whoever faces the board has the negative side of the pose on the right.
    this.faces.quad(xyz(p,w/2,h-t/2,ahead),xyz(p,-w/2,h-t/2,ahead),xyz(p,-w/2,h+t/2,ahead),xyz(p,w/2,h+t/2,ahead),0xffffff)
    this.uv.push(0,row+1,1,row+1,1,row,0,row)
    this.placed.push({sign,at:xyz(p,0,h,ahead)})
  }
  add(root:Group){
    const signs=[...this.signs.values()],n=signs.length
    if(!n)return ()=>{}
    const map=stationPrint(drawnPicture(WIDE,HIGH*n,c=>{for(const {sign,row} of signs)paintSign(c,row*HIGH,sign)}))
    const material=new MeshBasicMaterial({map}),mesh=this.faces.add(root,material,'Tunneleiden opasteet')
    mesh?.geometry.setAttribute('uv',new BufferAttribute(new Float32Array(this.uv.map((t,i)=>i%2?1-t/n:t)),2))
    return ()=>{map.dispose();material.dispose()}
  }
}
