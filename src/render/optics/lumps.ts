import {growTree,inkOf,layShapes} from './tree.js'

/* What a worker does for the light of the street. It knows nothing of Three, which no worker here can load. */

/** A triangle without a colour of its own takes that of the ground from above. */
export const GROUND=-1
/** Crowns of trees let a part of the light through. */
export const LEAF=-2,NEEDLE=-3
/** Metres between the corners of the ground, and samples along a side of the heights of a tile. */
const STEP=4,TILE=192
/** Triangles below this many square metres, the bolts and beads of a house, throw no light that anyone could see. */
const SMALL=.0015
/** Triangles of one house at most. A landmark can have twice as many, and only its largest ones stay. */
const MOST=300_000
export type Numbers=Float32Array|Int8Array|Uint8Array|Uint8ClampedArray|Int16Array|Uint16Array|Int32Array|Uint32Array
/** Some numbers for each corner, as they lie in a buffer. */
export interface Rows {array:Numbers;stride:number;offset:number;scale:number}
/** One mesh, once or many times. */
export interface Piece {at:Rows;index?:Numbers;colour?:Rows;first:number;end:number;both:boolean;places:Float32Array;tints:Float32Array;/** It takes the colour of the ground or of the wall there, as seen from above. */bare?:boolean;/** Its small triangles count too, as a body has hardly any others. */fine?:boolean}
export interface Heights {x:number;z:number;h:Int16Array}
/** Trees of a tile, five numbers for each: the middle of the crown, half its width and its colour. */
export type Crowns=Float32Array
/** What the worker turns into a tree: the meshes of a house or a bridge, or the ground of a tile. */
export type Lump={name:string;pieces:readonly Piece[]}|{name:string;ground:Heights;crowns:Crowns}
export interface Grown {name:string;count:number;rows:Float32Array;shapes:Float32Array;low:readonly number[];high:readonly number[]}

const G=.5257,H=.8507
const CORNERS=[[-G,H,0],[G,H,0],[-G,-H,0],[G,-H,0],[0,-G,H],[0,G,H],[0,-G,-H],[0,G,-H],[H,0,-G],[H,0,G],[-H,0,-G],[-H,0,G]] as const
/** Twenty faces, seen from outside. */
const BALL=[[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],[3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]] as const

/** The tree over one lump, with its places counted from zero. */
export function growLump(lump:Lump,most=MOST):Grown{
  let corners:number[]=[],colours:number[]=[]
  const low=[Infinity,Infinity,Infinity],high=[-Infinity,-Infinity,-Infinity],p=new Float64Array(9)
  const put=(ink:number,both:boolean)=>{
    for(let i=0;i<9;i++){
      const k=i%3
      if(p[i]<low[k])low[k]=p[i]
      if(p[i]>high[k])high[k]=p[i]
      corners.push(p[i])
    }
    colours.push(ink)
    if(!both)return
    corners.push(p[0],p[1],p[2],p[6],p[7],p[8],p[3],p[4],p[5])
    colours.push(ink)
  }
  if('ground' in lump){
    const {x,z,h}=lump.ground,corner=(n:number,i:number,k:number)=>{p[n*3]=x+i;p[n*3+1]=h[k*(TILE+1)+i]*.01;p[n*3+2]=z+k}
    for(let k=0;k<TILE;k+=STEP)for(let i=0;i<TILE;i+=STEP){
      corner(0,i,k);corner(1,i,k+STEP);corner(2,i+STEP,k);put(GROUND,false)
      corner(0,i+STEP,k);corner(1,i,k+STEP);corner(2,i+STEP,k+STEP);put(GROUND,false)
    }
    for(let i=0;i<lump.crowns.length;i+=5){
      const [cx,cy,cz,r,ink]=lump.crowns.subarray(i,i+5)
      for(const face of BALL){
        face.forEach((v,n)=>{const [bx,by,bz]=CORNERS[v];p[n*3]=cx+bx*r;p[n*3+1]=cy+by*r*1.15;p[n*3+2]=cz+bz*r})
        put(ink,false)
      }
    }
  }else for(const {at,index,colour,first,end,both,places:m,tints,bare,fine} of lump.pieces){
    for(let n=0;n*16<m.length;n++){
      const o=n*16
      for(let i=first;i+2<end;i+=3){
        for(let c=0;c<3;c++){
          const v=(index?index[i+c]:i+c)*at.stride+at.offset,x=at.array[v]*at.scale,y=at.array[v+1]*at.scale,z=at.array[v+2]*at.scale
          for(let k=0;k<3;k++)p[c*3+k]=m[o+k]*x+m[o+4+k]*y+m[o+8+k]*z+m[o+12+k]
        }
        const ax=p[3]-p[0],ay=p[4]-p[1],az=p[5]-p[2],bx=p[6]-p[0],by=p[7]-p[1],bz=p[8]-p[2]
        if(Math.hypot(ay*bz-az*by,az*bx-ax*bz,ax*by-ay*bx)<(fine?1e-9:2*SMALL))continue
        const v=colour?(index?index[i]:i)*colour.stride+colour.offset:0,part=(k:number)=>tints[n*3+k]*(colour?colour.array[v+k]*colour.scale:1)
        put(bare?GROUND:inkOf(part(0),part(1),part(2)),both)
      }
    }
  }
  if(colours.length>most){
    const size=(_:number,i:number)=>{
      const [x,y,z,a,b,c,d,e,f]=corners.slice(i*9,i*9+9),[ux,uy,uz,vx,vy,vz]=[a-x,b-y,c-z,d-x,e-y,f-z]
      return Math.hypot(uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx)
    }
    const sizes=colours.map(size),stay=colours.map((_,i)=>i).sort((a,b)=>sizes[b]-sizes[a]).slice(0,most),all=corners,inks=colours
    corners=stay.flatMap(i=>all.slice(i*9,i*9+9))
    colours=stay.map(i=>inks[i])
  }
  const count=colours.length,all=new Float32Array(corners),{rows,order}=growTree(all,count)
  return {name:lump.name,count,rows:rows.slice(),shapes:layShapes(all,new Float32Array(colours),order),low,high}
}
