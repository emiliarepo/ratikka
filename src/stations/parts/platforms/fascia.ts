import {bandRed,bandWhite} from './symbols.js'
import type {Point} from './frame.js'
import type {PlatformInterior} from './interior.js'

// Offsets increase towards the train. Keep the low sign box on the island
// side of the edge, with the higher soffit spanning the running envelope.
export function platformFascia({frame:{length,half},solid,boards}:Pick<PlatformInterior,'frame'|'solid'|'boards'>,
  side:number,top:number,colour:number,landing:number){
  const edge=(x:number,y:number,d:number):Point=>[x,y,side*(half(x)+d)]
  function strip(y:number,d:number,h:number,e:number,tint:number){
    solid.quad(edge(0,y,d),edge(length,y,d),edge(length,h,e),edge(0,h,e),tint)
  }
  const dark=0x202126
  strip(3.92,4.7,3.92,-.26,dark)
  strip(3.92,-.26,2.4,-.26,dark)
  strip(2.4,-.26,2.4,-.34,0x53545a)
  strip(2.4,-.34,2.72,-.34,bandWhite)
  strip(2.72,-.34,3.04,-.34,bandRed)
  strip(3.04,-.34,3.04,-.27,dark)
  strip(3.04,-.27,top,-.27,colour)
  for(let i=0;i<7;i++){
    const m=(i+.5)*length/7
    boards.face(edge(m+side*3,2.4,-.37),edge(m-side*3,2.4,-.37),.64,boards.ribbon(side,m,landing))
  }
}
