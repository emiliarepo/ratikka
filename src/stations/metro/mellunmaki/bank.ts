import type {Batch,Point} from '../../parts/platforms/frame.js'

/** The cutting of Myllypuro behind its panes: courses of rough grey stone that lean back, with tufts of grass between them near the top. */
export function stoneBank(solid:Batch,from:number,to:number,at:number,roof:number){
  const luck=(i:number,k:number)=>{const s=Math.sin(i*127.1+k*311.7)*43758.5453;return s-Math.floor(s)}
  const low=-1.6,high=roof-.75,rows=21,rise=(high-low)/rows,stones=[0xc3c5c2,0xd2d3cf,0xadb0af,0xdddcd6,0xb7b8b2],grass=[0x87a04e,0x9aae5a,0x758f49]
  for(const side of [-1,1]){
    // Dark earth in the joints.
    const back=(y:number)=>side*(at+.42+(y-low)*.32)
    solid.quad([from,low,back(low)],[to,low,back(low)],[to,high,back(high)],[from,high,back(high)],0x3e4242,[.6,.6,1,1])
    for(let k=0;k<rows;k++){
      let x=from+luck(k,side+3)*.5
      for(let i=0;x<to;i++){
        const w=.2+luck(i,k+side*20)*.42,l=x+.012,r=Math.min(to,x+w-.012),y=low+k*rise+(luck(i,k+31)-.5)*.07,b=y+.01,t=y+rise*(.86+luck(i+2,k)*.22),out=side*(.03+luck(i+7,k)*.11)
        x+=w
        if(r-l<.05)continue
        const tufted=k>rows*.55&&luck(i,k+77)<(k/rows-.55)*.9,color=(tufted?grass:stones)[Math.floor(luck(i+3,k+side)*(tufted?3:5))]
        const s=.66+k/rows*.36+luck(i,k)*.4,p=(u:number,v:number,o:number):Point=>[u,v,back(v)-o]
        // A stone bulges: its upper half looks at the sky, its lower half at the tracks.
        const m=b+(t-b)*(.4+luck(i,k+5)*.2)
        solid.quad(p(l,b,out*.4),p(r,b,out*.4),p(r,m,out),p(l,m,out),color,[s*.6,s*.66,s*.88,s*.82])
        solid.quad(p(l,m,out),p(r,m,out),p(r,t,out*.4),p(l,t,out*.4),color,[s*1.05,s*1.1,s*1.18,s*1.14])
      }
    }
    // The kerb on top.
    solid.box((from+to)/2,high-.02,back(high)+side*.15,to-from,.12,.5,0x9da3a1)
  }
}
