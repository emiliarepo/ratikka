/** Where the shelter, sign and display of a stop stand. Depth is measured in from the platform edge. */
export const sheltered=(width:number)=>width>=2.85
export const isIsland=(code?:string)=>code==='H0872'||code==='H0873'
export const shelterBack=(width:number)=>width-.15
export const shelterFront=(width:number,island:boolean)=>Math.max(1.53,shelterBack(width)-(island?2.85:1.94))
export const flagWidth=(width:number)=>Math.min(.91,width-1.42)
export const signDepth=(width:number)=>1.41+flagWidth(width)/2
export const signAlong=(island:boolean)=>island?7.6:5.25
export const displayPost=1.16

/** Whether a person can stand here without touching the furniture. The ground blocks the kerb post itself. */
export function clearOfStop(width:number,code:string|undefined,depth:number,along:number){
  const full=sheltered(width),island=isIsland(code),a=Math.abs(along)
  if(full&&a<(island?6.45:4.15)+.4&&depth>shelterFront(width,island)-.35)return false
  if(width<2)return true
  return (full?[signAlong(island)]:[0,displayPost]).every(z=>Math.hypot(depth-signDepth(width),a-z)>.45)
}
