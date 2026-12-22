/** Where the shelter, sign and display of a stop stand. Depth is measured in from the platform edge. */
export const sheltered=(width:number)=>width>=2.85
export const isIsland=(code?:string)=>code==='H0872'||code==='H0873'
export const shelterBack=(width:number)=>width-.15
export const shelterFront=(width:number,island:boolean)=>Math.max(1.53,shelterBack(width)-(island?2.85:1.94))
export const flagWidth=(width:number)=>Math.min(.91,width-1.42)
export const signDepth=(width:number)=>1.41+flagWidth(width)/2
export const signAlong=(island:boolean)=>island?7.6:5.25
export const displayPost=1.16

/** The benches under the shelters and the display posts of plain stops, as lines for `town/ground/solids.ts`. */
export function stopSolids(stops:readonly {origin:{x:number;y:number;z:number;tx:number;tz:number};sign:{width?:number;side?:number;code?:string}}[]){
  return stops.flatMap(({origin:{x,y,z,tx,tz},sign:{width=3.8,side=1,code}})=>{
    if(width<2)return []
    const full=sheltered(width),depth=side*(full?shelterBack(width)-.38:signDepth(width))
    const row=!full?[[-displayPost*side,0]]:isIsland(code)?[[-4.8,1.15],[4.8,1.15]]:[[-.12*side,1.6]]
    return row.map(([along,half])=>({x:x+tx*along-tz*depth,y,z:z+tz*along+tx*depth,r:full?.23:.06,dx:tx*half,dz:tz*half}))
  })
}

/** Whether a person can stand here without touching the furniture. The ground blocks the kerb post itself. */
export function clearOfStop(width:number,code:string|undefined,depth:number,along:number){
  const full=sheltered(width),island=isIsland(code),a=Math.abs(along)
  if(full&&a<(island?6.45:4.15)+.4&&depth>shelterFront(width,island)-.35)return false
  if(width<2)return true
  return (full?[signAlong(island)]:[0,displayPost]).every(z=>Math.hypot(depth-signDepth(width),a-z)>.45)
}

/** Whether something of radius `r` can pass here. Under the roof of a shelter only the bench is in the way. */
export function passesStop(width:number,code:string|undefined,depth:number,along:number,r:number){
  const full=sheltered(width),island=isIsland(code),a=Math.abs(along)
  if(width<2)return true
  if(!full)return [0,displayPost].every(z=>Math.hypot(depth-signDepth(width),a-z)>r+.06)
  const [middle,long]=island?[4.8,1.15]:[0,1.72]
  return Math.hypot(a-signAlong(island),depth-signDepth(width))>r+.06&&
    Math.hypot(Math.max(0,Math.abs(a-middle)-long),depth-shelterBack(width)+.38)>r+.23
}
