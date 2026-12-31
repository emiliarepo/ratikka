import {random} from '../core/random.js'

/** Texels along the picture of crushed snow. */
export const CRUSHED=512
/** The heights of crushed snow: crumbs of all sizes that lie on and between each other on a trodden floor. Two bytes to a texel: the height,
 * and how open the place is to the sky, where 128 is level ground. It goes on over its own edges. Noise has no crumbs, and a limit cut
 * through it looks like the print on cloth. */
export function crushedPicture(side=CRUSHED){
  const rand=random(9173),high=new Float32Array(side*side),wrap=(v:number)=>(v%side+side)%side
  // A floor that feet pressed, in soft hollows.
  const floor=new Float32Array(high.length)
  for(const [cells,share] of [[7,.5],[17,.3],[41,.2]]){
    const knots=Float32Array.from({length:cells*cells},rand),soft=(t:number)=>t*t*(3-2*t)
    for(let y=0;y<side;y++){
      const v=y/side*cells,j=Math.floor(v),b=soft(v-j)
      for(let x=0;x<side;x++){
        const u=x/side*cells,i=Math.floor(u),a=soft(u-i),at=(m:number,n:number)=>knots[(j+n)%cells*cells+(i+m)%cells]
        floor[y*side+x]+=share*((at(0,0)*(1-a)+at(1,0)*a)*(1-b)+(at(0,1)*(1-a)+at(1,1)*a)*b)
      }
    }
  }
  for(let i=0;i<high.length;i++)high[i]=floor[i]*15
  // Broken lumps with a few flat sides, many small and few large. They gather where the floor is high, and the rest is trodden flat.
  const sides=new Float32Array(10)
  for(let n=0;n<5200;n++){
    const x=rand()*side,y=rand()*side,r=1.6+15*rand()**6,here=floor[Math.floor(y)*side+Math.floor(x)]
    if(here+.22*rand()<.62)continue
    const count=4+Math.floor(rand()*2),turn=rand()*7
    for(let i=0;i<count;i++){
      const angle=turn+(i+.55*rand())*Math.PI*2/count,near=1/r/(.62+.38*rand())
      sides[2*i]=Math.cos(angle)*near
      sides[2*i+1]=Math.sin(angle)*near
    }
    const foot=here*15-.25*r,tall=r*(.42+.3*rand()),tip=(rand()-.5)*.5/r,slant=(rand()-.5)*.5/r,reach=Math.ceil(r*1.3),x0=Math.floor(x),y0=Math.floor(y)
    for(let v=-reach;v<=reach;v++)for(let u=-reach;u<=reach;u++){
      // How near the closest side is: 0 in the middle and 1 there. Two sides meet in a worn edge.
      let away=0
      for(let i=0;i<count;i++){
        const d=u*sides[2*i]+v*sides[2*i+1]
        if(d>0)away+=d**5
      }
      if(away>=1)continue
      const k=wrap(y0+v)*side+wrap(x0+u),h=foot+tall*(1-Math.sqrt(away)+tip*u+slant*v)
      if(h>high[k])high[k]=h
    }
  }
  // Frost and thaw left nothing smooth.
  for(let i=0;i<high.length;i++)high[i]+=rand()*.5
  let low=Infinity,top=-Infinity
  for(const h of high){low=Math.min(low,h);top=Math.max(top,h)}
  // How far a place lies above the mean of what is round it.
  const mean=high.slice(),row=new Float32Array(side),R=7
  for(const [step,next] of [[1,side],[side,1],[1,side],[side,1]])for(let line=0;line<side;line++){
    let sum=0
    for(let i=-R;i<=R;i++)sum+=mean[line*next+wrap(i)*step]
    for(let i=0;i<side;i++){
      row[i]=sum/(2*R+1)
      sum+=mean[line*next+wrap(i+R+1)*step]-mean[line*next+wrap(i-R)*step]
    }
    for(let i=0;i<side;i++)mean[line*next+i*step]=row[i]
  }
  const data=new Uint8Array(2*high.length)
  for(let i=0;i<high.length;i++){
    data[2*i]=255*(high[i]-low)/(top-low)
    data[2*i+1]=Math.min(255,Math.max(0,128+(high[i]-mean[i])*16))
  }
  return data
}
