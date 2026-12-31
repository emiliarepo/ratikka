/** What stands on the shelves of a shop. Every shop follows this one rule, whoever draws it. */
export type Pack='bottle'|'jar'|'tin'|'box'|'bag'|'book'
export interface Good {
  kind:Pack
  /** Its middle and its foot along the shelf, and its size. */
  x:number;wide:number;tall:number;deep:number
  /** Metres that it stands behind the edge. */
  back:number
  colour:number;label:number
  /** It has tipped over and lies on its side. */
  lies:boolean
}
/** A strip with the price before a row of one kind. */
export interface Price {x:number;wide:number;sale:boolean}
const paper=[0xf4efe2,0xe9d9a8,0x2b2d33,0xf4efe2,0xd9e2e6] as const
/** Width, height and depth of one pack, in metres, and how much both sizes vary from one maker to the next. */
const sizes:Record<Pack,readonly [wide:number,tall:number,deep:number,by:number]>={
  bottle:[.074,.29,.074,.2],jar:[.082,.12,.082,.25],tin:[.076,.105,.076,.2],box:[.125,.2,.08,.45],bag:[.15,.22,.07,.35],book:[.032,.22,.15,.3]}
const kinds=Object.keys(sizes) as Pack[]

/**
 * Fills a shelf from `from` to `to`, under a board `room` metres higher up.
 * One kind stands in a row of its own, two to seven beside each other. Now and then a row has a hole where somebody
 * took the first one, the row ends early, or a pack lies on its side. `bold` is for shelves that are seen from far away.
 */
export function stocked(from:number,to:number,room:number,colours:readonly number[],chance:()=>number,bold=false):{goods:Good[];prices:Price[]}{
  const goods:Good[]=[],prices:Price[]=[],pick=<T,>(list:readonly T[])=>list[Math.floor(chance()*list.length)]
  // Packs of one sort keep together on a shelf.
  const main=pick(kinds.filter(kind=>kind!=='book')),second=pick(kinds.filter(kind=>kind!=='book'))
  for(let x=from+.02+.05*chance();x<to-.12;){
    const kind=chance()<.6?main:second,[w,t,z,by]=sizes[kind],vary=1+by*(chance()*2-1),scale=bold?1.7:1
    const wide=w*scale*(1+by*.5*(chance()*2-1)),tall=Math.min(room*.94,t*vary*(room>.4?1.15:1)),deep=z*(1+by*.4*chance()),colour=pick(colours),label=pick(paper)
    const facings=bold?1+Math.floor(chance()*3):2+Math.floor(chance()*6),start=x
    for(let i=0;i<facings&&x+wide<to-.02;i++){
      const luck=chance()
      // Taken: nothing stands here, and the shelf shows.
      if(luck>.1){
        const lies=!bold&&luck<.125&&kind!=='tin'&&x+tall<to-.02
        goods.push({kind,x:x+(lies?tall:wide)/2,wide,tall,deep,back:.012+.03*chance()+(luck>.86?.07:0),colour,label,lies})
        if(lies)x+=tall-wide
      }
      x+=wide+.004+.008*chance()
    }
    if(x-start>.08)prices.push({x:(start+x)/2,wide:Math.min(.07,(x-start)*.7),sale:chance()<.12})
    // Between two kinds is a finger's breadth, and sometimes a hand's.
    x+=chance()<.14?.1+.16*chance():.012+.03*chance()
  }
  return {goods,prices}
}
