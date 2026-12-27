import * as T from 'three'
import {masonry} from '../skyline/masonry.js'
import {sites} from './sites.js'

type Walls=ReadonlyMap<string,{buildings:readonly ({id:string}&Record<string,unknown>)[]}>
type Box=ReturnType<typeof masonry>['box']
type Front=(box:Box,edge:number,width:number,base:number,height:number,detail:boolean)=>void
const ink=0x263540,steel=0xa7b4b8,red=0xc82c2d

function entrance(box:Box,x:number,y:number,trim:number){
  box(x,y+1.48,.21,3.38,2.96,.14,ink)
  for(const s of [-1,1]){
    box(x+s*.81,y+1.28,.3,1.51,2.42,.06,0x557683,0,true)
    box(x+s*.17,y+1.14,.36,.065,.69,.08,steel)
    box(x+s*1.64,y+1.53,.28,.13,3.06,.22,trim)
  }
  box(x,y+2.72,.3,3.15,.31,.06,0x93abb1,0,true)
  box(x,y+3.06,.32,3.42,.16,.62,trim)
}

function grille(box:Box,w:number,y:number,h:number,pitch:number,color:number,detail:boolean){
  const n=Math.ceil(w/pitch)
  for(let i=0;i<=n;i++){
    const x=(i/n-.5)*(w-.12)
    box(x,y+h/2,.116,.10,h,.14,color)
    if(detail&&i<n)box(x+w/n*.5,y+h/2,.075,.038,h,.06,color)
  }
}

function ogeliLetters(box:Box,y:number){
  // Raised capitals on the directory wall beside the atrium.
  const strokes=[
    [[0,0,0,1],[0,1,1,1],[1,1,1,0],[1,0,0,0]],
    [[1,1,0,1],[0,1,0,0],[0,0,1,0],[1,0,1,.46],[1,.46,.53,.46]],
    [[0,0,0,1],[0,1,1,1],[0,.5,.83,.5],[0,0,1,0]],
    [[0,1,0,0],[0,0,1,0]],
    [[.5,1,.5,0]],
  ]
  for(const [i,letter] of strokes.entries()){
    for(const [x1,y1,x2,y2] of letter)
      box((i-2)*1.12+(x1+x2-1)*.36,y+(y1+y2)*.49,.18,
        Math.abs(x1-x2)*.72+.16,Math.abs(y1-y2)*.98+.16,.17,red)
  }
}

const fronts:Record<keyof typeof sites,Front>={
  tower(box,i,w,y,h,detail){
    const glass=i===34||i===2||i===29
    box(0,y+h/2,.027,w,h,.064,glass?ink:0xa2553c)
    const span=glass?w-1.1:w-.44
    for(let row=0;row<15;row++){
      const level=y+row*3.27
      box(0,level+1.82,.072,span,glass?2.99:1.75,.045,row%3===1?0x567475:0x395861,0,true)
      if(detail)box(0,level+2.28,.11,span,.067,.07,ink)
      if(glass)box(0,level+.25,.13,span,.16,.17,steel)
    }
    if(glass){
      grille(box,span,y+.28,48.95,1.87,ink,detail)
      for(const s of [-1,1])box(s*(w/2-.28),y+h/2,.14,.56,h,.3,0xa6583d)
    }else{
      for(let x=1.6;x<w-.4;x+=1.6)box(x-w/2,y+24.7,.1,.057,48.8,.048,ink)
    }
    box(0,y+h-.84,.117,w,1.68,.22,0x697984)
    if(i===2)entrance(box,0,9.55,steel)
  },
  ogeli(box,i,w,y,h,detail){
    const tile=0xe5e2dc
    box(0,y+h/2,.03,w,h,.07,tile)
    if(i===4){
      box(0,y+h/2,.081,w,h-.15,.065,0x60818c,0,true)
      grille(box,w,y,h,1.55,steel,detail)
      for(let j=1;j<=6;j++)box(0,y+j*1.67,.14,w,.09,.13,steel)
      entrance(box,-.36,20.95,red)
    }else{
      for(const level of [5.04,8.52]){
        box(0,y+level,.075,w-.12,1.58,.06,0x375369,0,true)
        grille(box,w-.12,y+level-.79,1.58,2.2,ink,detail)
      }
      box(0,y+1.57,.076,w,3.14,.06,0x354956,0,true)
      grille(box,w,y,3.1,2.55,tile,detail)
      box(0,y+3.19,.25,w,.14,.52,red)
      if(i===3){
        ogeliLetters(box,y+9.13)
        for(const [j,color] of [ink,0x13688f,0x855840].entries())
          box(0,y+8.29-j*1.36,.14,4.7-j*.47,.55,.18,color)
      }
    }
  },
  bio(box,i,w,y,h,detail){
    const atrium=i===0||i===2||i>=61
    box(0,y+h/2,.03,w,h,.07,atrium?0x405963:0x363a40)
    for(let row=0;row<6;row++){
      const level=y+.28+row*3.27
      // Each pair of mullions frames one room. Draw only the rooms
      // still in use into the emissive batch, leaving the others cool.
      const count=Math.ceil(w/(atrium?2.65:1.53)),pitch=w/count
      for(let j=0;j<count;j+=2){
        const span=Math.min(2,count-j)*pitch,x=j*pitch+span*.5-w*.5
        const seed=(i*17+row*23+j*7+row*j*3)%37,lit=seed<8
        const tint=atrium?[0x35505d,0x597786,0x435f70,0x76909b][seed%4]:0x212e36
        box(x,level+1.62,.077,span-.045,atrium?3.12:1.77,.054,lit?0x746e5f:tint,0,lit)
        if(detail&&span>1.3){
          const blind=.25+seed%5*.19
          box(x,level+(atrium?3.13:2.46)-blind/2,.112,span-.09,blind,.016,lit?0xa9a392:0x68818a)
          if(lit)box(x,level+1.97,.127,span*.48,.065,.028,0xffedcc,0,true)
          if(seed%3===0)box(x,level+1.03,.12,span*.68,.29,.035,0x303f44)
        }
      }
      box(0,level+.11,.13,w,.105,.17,atrium?steel:0x686b69)
    }
    grille(box,w,y,h,atrium?2.65:1.53,atrium?steel:ink,detail)
    if(atrium&&w>2){
      for(let x=1.4;x<w;x+=5.3)box(x-w/2,y+h/2,.214,.16,h,.36,steel)
    }
    box(0,y+h-.21,.14,w,.42,.29,0x86929b)
    if(i===0)entrance(box,-3.78,8.24,steel)
    if(i===46)entrance(box,0,6.21,steel)
    if(i===56)entrance(box,0,5.95,steel)
    if(i===65)entrance(box,0,5.77,steel)
  },
  clinic(box,i,w,y,h,detail){
    const inset=i===3||i===7||i===11||i===15||i===19
    box(0,y+h/2,.027,w,h,.07,inset?0x777369:0xd3cbbc)
    box(0,y+1.8,.074,w,3.6,.06,0x958779)
    box(0,y+3.59,.12,w,.14,.23,ink)
    box(0,y+7.13,.078,w,.047,.068,0x8a857a)
    box(0,y+h-.18,.11,w,.36,.19,0xa69e90)
    if(detail)for(let x=1.3;x<w;x+=1.3)box(x-w/2,y+h/2,.069,.027,h,.028,0x70695e)
    if(inset||i===34){
      box(0,y+2.03,.115,w-.48,2.79,.05,0x304048,0,true)
      grille(box,w-.48,y+.64,2.79,1.36,ink,detail)
    }else{
      for(let x=1.8;x<w-1;x+=4.4){
        box(x-w/2,y+1.95,.107,.82,2.62,.06,ink,0,true)
        box(x-w/2,y+1.95,.156,.085,2.63,.085,steel)
      }
    }
    if(i===34)entrance(box,-7.1,7.7,ink)
  },
}

export function createJokeriNeighbours(expanded:boolean,quality:number,stream=false){
  const group=new T.Group()
  group.name='Jokeri neighbours'
  const keys=Object.keys(sites) as (keyof typeof sites)[]
  function build(key:keyof typeof sites){
    const {base,top,edges,id}=sites[key]
    const node=new T.Group()
    node.name=id
    group.add(node)
    const m=masonry(node,id)
    for(const [edge,x,z,u,v] of edges){
      m.place((x+u)/2,(z+v)/2,Math.atan2(v-z,x-u),()=>{
        fronts[key](m.box,edge,Math.hypot(u-x,v-z),base,top-base,quality>0)
      })
    }
    const [,x,z]=edges[0]
    return {node,x,z,glass:m.finish()}
  }
  const models=expanded?keys.map(key=>{
    const [,x,z]=sites[key].edges[0]
    return {key,x,z,live:stream?undefined:build(key)}
  }):[]
  return {
    group,
    update({night}:{night:number},p:{x:number,z:number},tiles?:Walls){
      for(const item of models){
        const {x,z}=item,d=Math.hypot(x-p.x,z-p.z)
        if(!item.live&&d<400)item.live=build(item.key)
        if(!item.live)continue
        const {node,glass}=item.live
        if(stream&&d>550){
          node.removeFromParent()
          node.traverse(release)
          item.live=undefined
          continue
        }
        // A stepped roof can leave the old upper windows suspended over the podium.
        const site=sites[item.key]
        node.visible=d<330
        if(node.visible&&item.key==='tower'&&tiles){
          const house=tiles.get(site.cell)?.buildings.find(b=>b.id===site.id)
          node.visible=house?.top===site.top&&house.base===site.base
        }
        if(node.visible)glass.emissive.setHex(0xffc580).multiplyScalar(night*.16)
      }
    },
    dispose(){
      group.removeFromParent()
      group.traverse(release)
      models.length=0
      group.clear()
    },
  }
}

function release(child:T.Object3D){
  if(child instanceof T.Mesh){
    child.geometry.dispose()
    child.material.dispose()
  }
}
