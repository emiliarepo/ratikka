import {Batch,type Point,type Station} from '../../parts/platforms/frame.js'
import {batchArtwork} from '../../parts/platforms/finishes.js'
import {exitBoard,signSymbol,stationName,fitText} from '../../parts/platforms/wayfinding.js'
import type {Group} from 'three'

export const floorView=(source:string)=>'uniform vec2 deckAxis; varying vec3 eyeRay;\n'+source.replace(
  '#include <begin_vertex>',`
  #include <begin_vertex>
  vec3 delta = position + modelViewMatrix[3].xyz * mat3(modelViewMatrix);
  eyeRay = vec3(dot(delta.xz,deckAxis),delta.y,dot(delta.zx,deckAxis*vec2(1.,-1.)));
  `)

const hall=[
  '                  #     ',
  ' ################ # ### ',
  ' #          #     #     ',
  ' # ######## # ####### # ',
  ' # #      # #       # # ',
  ' # # #### # ####### # # ',
  ' # # #  # #       # # # ',
  ' # # #  # ####### # # # ',
  ' #   #  #       # #   # ',
  ' #####  ##### # # ##### ',
  '     #      # # #       ',
  ' ### ###### # # ####### ',
  ' # #      #   #       # ',
  ' # ###### ##### ##### # ',
  ' #      #     # #   # # ',
]
const turns=[
  '      #    #        #     #       ',
  ' #### # ## # ###### # ### # ##### ',
  '    #   #  # #    #   # #   #     ',
  ' ## ##### ## # ## ##### ##### ### ',
  '  #       #  #  #       #       # ',
  '# ####### # ### ####### # ##### # ',
  '#   #   # #   # #     #   #   #   ',
  '### # # # ### # # ### ##### # ### ',
  '  # # #   #   #   # #       #   # ',
  '# # # ##### ####### ####### ### # ',
  '#   #   #   #           #   #   # ',
  '####### # ### ######### # ### ### ',
  '      #   #   #       #   #       ',
  ' #### ##### ### ##### ##### ##### ',
  ' #          #   #   #       #   # ',
  ' # ########## ### # ######### # # ',
  '   #              #           #   ',
  '#### ######################## ####',
]
export function harbourFrieze(batch:Batch,x:number,y:number,centre:number,width:number,height:number,side:number){
  const upper=side<0,n=upper?60:51,pitch=width/n,m=Math.round(height/pitch),dy=height/m
  for(let i=0;i<n;i++)for(let j=0;j<m;j++){
    const col=Math.abs(i-25),row=m-j-1
    const stem=col<3?10:col<6?7:col<10?5:col<17?3:0
    const u=n-1-i
    const light=upper?u<12||u>45&&j<9||hall[Math.floor(row*hall.length/m)][(u-12)>>1]!=='#':
      stem&&j<stem+2?j>0&&j<stem:turns[row%turns.length][col]==='#'
    const rim=upper&&(i===0||u===0||j===0||j===m-1||u===11||u===46&&j<9||u>=46&&j===9)
    const z=centre+side*(i-n/2)*pitch,b=y+j*dy,t=b+dy-.002,r=z+side*(pitch-.002)
    const glint=.49+.052*Math.cos(4*i+j*3)**2+.19*Math.sin(i*.22)**12+
      (upper ? .18+.21*(u<12?1-u/12:0)-.16*Math.abs(j/m-.55):.01-.18*(j/m))
    const tint=upper?(rim?0x171719:light?0xeeeae4:0x233555):light?0xffebc8:0x12142c
    batch.quad([x,b,z],[x,b,r],[x,t,r],[x,t,z],tint,[glint,glint,glint+.04,glint+.04])
  }
}

export function landingBoard(group:Group,world:(p:Point)=>Point,station:Station,s:number,y:number,d:number){
  const map=batchArtwork(1024,308,c=>{
    stationName(c,0,77,station.fi,station.sv)
    c.fillStyle='#f7fbff'
    c.fillRect(0,77,1024,77)
    exitBoard(c,77,77,['A-B','',''],'←',0,512,77,true)
    signSymbol(c,'↑',948,77,76,77)
    c.fillStyle='#152539'
    c.textAlign='right'
    c.textBaseline='middle'
    c.font='bold 29px Arial'
    c.fillText('Ulos A-B',935,99)
    c.font='28px Arial'
    c.fillText('Ut  Exit',935,136)
    stationName(c,154,77,station.fi,station.sv)
    c.fillStyle='#f7fbff'
    c.fillRect(0,231,1024,77)
    signSymbol(c,'←',0,231,76,77)
    signSymbol(c,'→',948,231,76,77)
    c.textBaseline='middle'
    for(const [i,[fi,sv]] of [['Tapiola / Kivenlahti','Hagalund / Stensvik'],['Vuosaari / Mellunmäki','Nordsjö / Mellungsbacka']].entries()){
      c.fillStyle='#152539'
      c.textAlign=i?'right':'left'
      c.font='bold 31px Arial'
      fitText(c,fi,i?933:91,253,409)
      c.font='28px Arial'
      fitText(c,sv,i?933:91,289,409)
    }
  })
  const faces=new Batch(world,map)
  for(const k of [-1,1]){
    const a=s+.071*k,l=d+2.16*k,r=d-2.16*k
    faces.quad([a,y,l],[a,y,r],[a,y+.65,r],[a,y+.65,l],0xffffff,undefined,1,.496,k>0?.502:.002)
  }
  const release=faces.finish(group)
  return ()=>{release();map.dispose()}
}
