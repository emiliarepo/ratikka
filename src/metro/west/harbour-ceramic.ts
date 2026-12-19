import type {Batch} from '../stations/frame.js'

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
  const n=51,pitch=width/n,m=Math.round(height/pitch),dy=height/m
  for(let i=0;i<n;i++)for(let j=0;j<m;j++){
    const col=Math.abs(i-25),row=m-j-1
    const stem=col<2?9:col<6?6:col<17?3:0
    const light=stem&&j<stem+2?j>0&&j<stem:turns[row%turns.length][col]==='#'
    const z=centre+side*(i-n/2)*pitch,b=y+j*dy,t=b+dy-.002,r=z+side*(pitch-.002)
    const glint=.56+.07*Math.cos(4*i+j*3)**2+.21*Math.sin(i*.22)**12
    batch.quad([x,b,z],[x,b,r],[x,t,r],[x,t,z],light?0xffedc4:0x101329,[glint,glint,glint+.1,glint+.1])
  }
}
