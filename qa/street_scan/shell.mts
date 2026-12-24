// Steep, so that it does not matter that a plain block has no floor.
const RAYS=[[.1,1,.2],[.5,.8,-.3],[-.6,.7,.4],[.8,.5,.6],[-.3,.9,-.7],[-.9,.4,-.2],[.2,.6,.9]]
/** Whether a point is within a house, whichever way its walls face and even when one is missing. */
export function encloses(triangles:ArrayLike<number>,at:number[]){
  return within(triangles,at)&&RAYS.filter(ray=>crossings(triangles,at,ray)&1).length>RAYS.length/2
}
function within(t:ArrayLike<number>,at:number[]){
  for(let c=0;c<3;c++){
    let low=Infinity,high=-Infinity
    for(let i=c;i<t.length;i+=3){low=Math.min(low,t[i]);high=Math.max(high,t[i])}
    if(at[c]<low||at[c]>high)return false
  }
  return true
}
function crossings(t:ArrayLike<number>,[x,y,z]:number[],[u,v,w]:number[]){
  let n=0
  for(let i=0;i<t.length;i+=9){
    const ax=t[i+3]-t[i],ay=t[i+4]-t[i+1],az=t[i+5]-t[i+2],bx=t[i+6]-t[i],by=t[i+7]-t[i+1],bz=t[i+8]-t[i+2]
    const px=v*bz-w*by,py=w*bx-u*bz,pz=u*by-v*bx,det=ax*px+ay*py+az*pz
    if(!det)continue
    const sx=x-t[i],sy=y-t[i+1],sz=z-t[i+2],a=(sx*px+sy*py+sz*pz)/det
    const qx=sy*az-sz*ay,qy=sz*ax-sx*az,qz=sx*ay-sy*ax,b=(u*qx+v*qy+w*qz)/det
    if(a>=0&&b>=0&&a+b<=1&&(bx*qx+by*qy+bz*qz)/det>0)n++
  }
  return n
}
