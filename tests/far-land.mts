import {FarGround,SQUARE,type Land} from '../web/town/ground/far-ground.js'

type Bounds=readonly [x0:number,z0:number,x1:number,z1:number]

/** A map without distant ground. */
export const noLand=(bounds:Bounds)=>new FarGround(bounds,8,new Set(),()=>Promise.reject(Error('No land')))

/** The squares of an 8 m grid, as the compiler cuts them. */
export function squaresOf([x0,z0,x1,z1]:Bounds,h:Int16Array,ground:Uint8Array=new Uint8Array(h.length)){
  const count=SQUARE/8,wide=(x1-x0)/8+1,deep=(z1-z0)/8+1,[left,top]=[x0/8,z0/8],squares=new Map<string,Land>()
  if(h.length!==wide*deep)throw Error('Wrong grid')
  for(let i=Math.floor(left/count);i*count<left+wide;i++)for(let k=Math.floor(top/count);k*count<top+deep;k++){
    const a=Math.max(left,i*count)-left,b=Math.max(top,k*count)-top
    const c=Math.min(wide,(i+1)*count-left),d=Math.min(deep,(k+1)*count-top),side=c-a
    const land={side,h:new Int16Array(side*(d-b)),ground:new Uint8Array(side*(d-b))}
    for(let row=b;row<d;row++){
      land.h.set(h.subarray(row*wide+a,row*wide+c),(row-b)*side)
      land.ground.set(ground.subarray(row*wide+a,row*wide+c),(row-b)*side)
    }
    squares.set(i+'_'+k,land)
  }
  return squares
}

/** Distant ground from one grid, loaded around the middle of the map. */
export async function landOf(bounds:Bounds,h:Int16Array,ground?:Uint8Array<ArrayBuffer>){
  const squares=squaresOf(bounds,h,ground),far=new FarGround(bounds,8,new Set(squares.keys()),async id=>squares.get(id)!)
  far.want((bounds[0]+bounds[2])/2,(bounds[1]+bounds[3])/2,2000)
  await far.ready()
  return far
}
