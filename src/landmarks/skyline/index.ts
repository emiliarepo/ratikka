import * as T from 'three'
import {footprints} from './footprints.js'
import {masonry, type Point2} from './masonry.js'

const gold=0xf5bd50, copper=0x407873, seam=0x285652, granite=0xa79a8d
const signs=[-1,1]
const pi=Math.PI

type Masonry = ReturnType<typeof masonry>

function cross({box,round}: Pick<Masonry,'box'|'round'>,base: number,h: number,orthodox=false){
  round(0,base,0,.135*h,.21*h,gold,.06*h,8)
  box(0,base+.56*h,0,.058*h,.88*h,.06*h,gold)
  box(0,base+.69*h,0,.47*h,.061*h,.065*h,gold)
  if(orthodox){
    box(0,base+.87*h,0,.26*h,.042*h,.065*h,gold)
    box(0,base+.42*h,0,.32*h,.05*h,.065*h,gold,-.3)
  }
}

function ribbedDome({profile,around,place,box}: Pick<Masonry,'profile'|'around'|'place'|'box'>,base: number,cap: readonly Point2[],color: number){
  profile(base,cap,color,48)
  around(24,0,()=>{
    for(let j=1;j<cap.length;j++){
      const [r,y]=cap[j-1], [s,h]=cap[j]
      place(0,(r+s)/2,pi/2,()=>box(0,base+(y+h)/2,0,Math.hypot(r-s,h-y),.093,.1,seam,Math.atan2(h-y,r-s)))
    }
  })
}

function uspenski(m: Masonry){
  const {foundation,place,around,round,profile,plate,window,box,gable}=m
  const brick=0xab5338, terra=0xd27c4c, dark=0x743c30, roof=0x679486
  foundation(footprints.b743682,14.21,19.37,dark)
  function onion(y: number,r: number){
    profile(y,[[.54*r,0],[.88*r,.16*r],[r,.56*r],[.89*r,.94*r],[.4*r,1.31*r],[0,1.79*r]],gold,16)
    cross(m,y+1.49*r,2.24*r,true)
  }
  function pinnacle(y: number,w: number){
    box(0,y-3,0,w,6,w,brick)
    around(4,0,()=>{
      window(0,y-4.9,w/2,w*.43,3.8,terra,true,dark)
      for(const x of [-.35,0,.35])box(x*w,y-.52,w/2,.22,.46,.32,terra)
    })
    box(0,y,0,w+.34,.31,w+.34,dark)
    place(0,0,pi/4,()=>round(0,y+.15,0,w*.81,2.55,roof,.12,4))
    onion(y+2.67,.43)
  }
  place(773.18,151.25,.071,()=>{
    box(0,25,0,23.5,12.5,23.6,brick)
    for(const y of [20.1,25.45,30.65,31.12])box(0,y,0,24,.29,24,y===30.65?dark:terra)
    round(0,31,0,12.04,4.1,roof,6.1,16)
    around(4,0,i=>{
      box(0,25.1,11,13,12.7,3.5,brick)
      for(const x of [-9,9]){
        for(const y of [21.1,26.35])window(x,y,11.8,1.28,3.2,terra)
        box(x,30.23,11.86,5,.23,.46,dark)
      }
      for(const side of signs){
        for(const y of [22.88,28.2]){
          box(side*6.28,y,13.43,1.18,4.3,.19,dark)
          box(side*6.28,y,13.56,.86,4.1,.19,brick)
          for(const j of [-1,1])box(side*6.28+j*.68,y,13.51,.19,4.36,.32,terra)
        }
        for(let j=0;j<12;j++)box(side*(j+.45)*.49,36.57-.42*j,13.21,.24,.41,.35,terra)
        for(let j=0;j<10;j++)box(side*(j+.6)*.53,30.29,12.93,.29,.45,.28,terra)
        for(const x of [7.4,10.82])box(side*x,25.61,11.86,.42,9.78,.44,terra)
      }
      for(const x of [-4.6,-2.8,0,2.8,4.6]){
        if(!i && !x)continue
        window(x,26.1,12.76,x?1.09:2.1,3.84,terra)
        window(x,20.6,12.76,x?1.09:2.1,3.91,terra)
      }
      for(const y of [20,25.27,25.65,30.67,31.2])box(0,y,12.76,13.4,.24,.46,y===25.27?dark:terra)
      gable(13.5,31.42,5.87,12.99,9,brick,roof)
      window(0,31.63,13,2.43,4.15,terra)
      for(const s of signs){
        plate(s*3.47,32.66,13.07,1.21,terra)
        plate(s*3.47,32.66,13.1,.94,dark)
        plate(s*3.47,32.66,13.13,.77,brick)
        box(s*6.28,25.2,12.32,1.74,12.51,2.05,brick)
        for(const y of [21,25.4,30.91])box(s*6.28,y,12.32,2,.34,2.37,terra)
        place(s*6.28,12.32,0,()=>pinnacle(36.42,1.69))
      }
      place(0,11.34,0,()=>{
        round(0,35.63,0,1.04,2.82,brick,1.04,10)
        round(0,38.45,0,1.22,1.42,roof,.54,10)
        onion(39.8,.66)
      })
    })
    // Sanctuary at the east end, with the larger central conch.
    for(const z of [-5.64,0,5.64])place(z?13:15.41,z,0,()=>{
      const r=z?3.11:4.48, y=z?26.4:28.2
      round(0,18,0,r,y-18,brick,r,20)
      for(const h of [20,y-.63,y-.21])round(0,h,0,r+.18,.22,terra,r+.18,20)
      around(10,r,()=>window(0,21.32,0,1.04,3.05,terra))
      round(0,y,0,r+.27,2.9,roof,.1,20)
    })
    round(0,34,0,6.08,6.44,brick,6.08,32)
    around(12,5.95,()=>{
      round(0,35.12,-.98,1.39,5.46,brick,1.39,10)
      box(0,38,-.49,2.77,5.61,1.18,brick)
      plate(0,40.44,.14,1.41,terra)
      plate(0,40.44,.16,1.23,dark)
      window(0,35.44,.16,1.77,6.01,terra)
      for(const h of [36.6,39.7])box(0,h,.42,1.92,.1,.11,terra)
      round(1.48,35,-.11,.26,5.08,dark,.24,8)
      round(1.48,39.6,-.11,.28,.46,terra,.44,8)
    })
    for(const y of [34.4,35])round(0,y,0,6.32,.29,terra,6.32,32)
    profile(40.44,[[6.09,0],[4.42,2.95],[4.5,3.21],[3.3,3.46],[1.68,6.33],[1.44,7.51],[0,7.53]],roof,12)
    around(12,3.88,()=>{
      plate(0,43.72,.23,.7,roof)
      plate(0,43.72,.25,.49,copper)
      place(0,-1.34,pi/2,()=>box(0,45.34,0,3.52,.13,.14,copper,1.07))
    },pi/12)
    onion(47.91,1.1)
    // Southern connecting passage drops towards the detached belfry.
    box(0,21,17.72,5.27,6.02,10.36,brick)
    gable(5.83,24.01,1.75,23,11,brick,roof)
    for(const s of signs)place(s*2.65,18,s*pi/2,()=>{
      for(const x of [-2,1.7])window(x,19.66,0,1.5,3.1,terra)
    })
    place(0,25.14,0,()=>{
      box(0,25,0,6.25,18.3,6.29,brick)
      for(const y of [20,27.58,28.17,33.66,34.19])box(0,y,0,6.9,.34,6.94,terra)
      around(4,0,i=>{
        for(const x of [-2.84,2.84]){
          box(x,23.91,3.16,.45,6.91,.37,terra)
          round(x,28.23,3.18,.27,5.38,terra,.24,8)
        }
        for(let j=-5;j<=5;j++)box(j*.55,33.27,3.23,.26,.38,.28,terra)
        for(const x of [-1.34,1.34])window(x,28.97,3.16,1.55,3.8,terra)
        if(i)window(0,21.45,3.16,2.32,4.82,terra)
        else{
          window(0,16.33,3.16,3.21,5.32,terra,true,0x564738)
          for(let j=0;j<12;j++)box(0,16-j*.21,3.48+j*.39,4.7,.74,.44,granite)
        }
      })
      round(0,34.19,0,4.4,.28,dark,4.4,8)
      profile(34.36,[[4.39,0],[3.16,1.02],[2.67,2.36],[1,4.26],[0,4.28]],roof,8)
      onion(38.55,.86)
    })
  })
}

const sites: [string,(m: Masonry)=>void][]=[['b743682',uspenski]]
export const replacedIds=sites.map(([id])=>id)

export function createSkyline(){
  const group=new T.Group()
  group.name='Helsinki skyline'
  const panes=sites.map(([,build])=>{
    const m=masonry(group,build.name)
    build(m)
    return m.finish()
  })
  return {
    group,
    update({night=0}: {night?: number}={}){
      for(const material of panes)material.emissive.setHex(0xffaf55).multiplyScalar(.54*night)
    },
    dispose(){
      group.removeFromParent()
      for(const mesh of group.children){
        if(!(mesh instanceof T.Mesh))continue
        const geometry: unknown=mesh.geometry,material: unknown=mesh.material
        if(geometry instanceof T.BufferGeometry)geometry.dispose()
        if(material instanceof T.Material)material.dispose()
      }
      group.clear()
    },
  }
}
