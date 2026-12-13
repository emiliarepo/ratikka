import * as T from 'three'
import {footprints} from './footprints.js'
import {masonry} from './masonry.js'

export const replacedIds=Object.keys(footprints)
const gold=0xf5bd50, copper=0x407873, seam=0x285652, granite=0xa79a8d
const signs=[-1,1]
const pi=Math.PI

function cross({box,round},base,h,orthodox=false){
  round(0,base,0,.135*h,.21*h,gold,.06*h,8)
  box(0,base+.56*h,0,.058*h,.88*h,.06*h,gold)
  box(0,base+.69*h,0,.47*h,.061*h,.065*h,gold)
  if(orthodox){
    box(0,base+.87*h,0,.26*h,.042*h,.065*h,gold)
    box(0,base+.42*h,0,.32*h,.05*h,.065*h,gold,-.3)
  }
}

function ribbedDome({profile,around,place,box},base,cap,color){
  profile(base,cap,color,48)
  around(24,0,()=>{
    for(let j=1;j<cap.length;j++){
      const [r,y]=cap[j-1], [s,h]=cap[j]
      place(0,(r+s)/2,pi/2,()=>box(0,base+(y+h)/2,0,Math.hypot(r-s,h-y),.093,.1,seam,Math.atan2(h-y,r-s)))
    }
  })
}

function cathedral(m){
  const {foundation,place,around,round,profile,plate,window,box,gable}=m
  const ivory=0xf7edd7, plaster=0xe6dfd0, shade=0xbeb9b0, zinc=0x61716d
  foundation(footprints.b740432,9.93,18.55,granite)
  place(345.15,-56.18,.054,()=>{
    // Senate Square rises westward. Keep the wide flight above the sampled slope.
    for(let i=0;i<42;i++)
      box(0,16.79-i*.181,39.2+i*.465,60,.94,.49,i%2?0xb7ab9e:0xbdb1a4)
    box(0,16.82,34,60,1,10.25,0xc0b4a8)
    box(0,26,0,33.2,15,33.2,plaster)
    box(0,34,0,34,1,34,ivory)
    round(0,34,0,16,5.6,seam,13,32)
    round(0,38.8,0,13,5.4,plaster,13,32)
    around(4,13,()=>{
      for(let j=-3;j<=3;j++)box(j*.79,41.25,-j*j*.024,.56,1.43,.2,0x626963)
      for(const y of [40.41,42.09])box(0,y,0,6.47,.25,.49,ivory)
    })
    for(const y of [39,43.4,44.1])round(0,y,0,13.4,.4,ivory,13.4,32)
    round(0,44.5,0,13.4,1.8,copper,7.3,32)
    around(4,0,()=>{
      box(0,26,19,23,15,10,plaster)
      for(let j=0;j<7;j++)box(0,18.15-.18*j,29+j*.38,23.5,.9,.42,shade)
      box(0,18.55,26,23,.4,6,ivory)
      for(const s of signs){
        box(7*s,26.8,24.09,9.05,.27,.39,shade)
        box(7*s,27.05,24.09,9.05,.22,.46,ivory)
        for(const x of [4,8])box(s*x,26.27,24.15,2.55,.29,.55,ivory)
      }
      for(const x of [-8,-4,4,8]){
        window(x,21,24,1.55,4.9,ivory,false)
        window(x,28,24,1.55,1.65,ivory,false)
      }
      box(0,22.2,24.1,5,7.3,.28,ivory)
      box(0,21.8,24.3,3.8,6.4,.2,0x51483e)
      box(0,26.2,24.36,5.8,.52,.73,ivory)
      for(const x of [-10,-6,-2,2,6,10]){
        round(x,18.7,28,.99,.52,ivory)
        round(x,19.22,28,.83,11.52,ivory,.66,12)
        round(x,30.74,28,.72,.72,shade,1)
        box(x,31.54,28,2,.34,2,ivory)
      }
      for(const s of signs){
        place(s*11.5,20.2,s*pi/2,()=>{
          window(0,21,0,2,5,ivory,false)
          window(0,28,0,2,1.85,ivory,false)
          for(const x of [-3,3])box(x,25,0,1.35,13,.63,ivory)
        })
      }
      for(const [y,w,h,c] of [[31.9,23.1,.46,shade],[32.8,23,1.36,plaster],[33.65,23.7,.35,shade],[34.1,24,.55,ivory]])
        box(0,y,21.4,w,h,15.7,c)
      gable(24,34.36,4.72,29.3,17,plaster,copper)
      gable(23.95,34.35,4.68,29.67,.43,shade,ivory)
      gable(20.3,34.56,3.79,29.76,.12,plaster,ivory)
      for(let j=-17;j<=17;j++)box(j*.65,33.83,29.42,.27,.32,.39,ivory)
      for(const x of [-11.4,0,11.4]){
        const y=x?34.75:39.2
        box(x,y+.35,28.6,1.3,.8,1.25,ivory)
        round(x,y+.75,28.6,.61,1.88,zinc,.39,7)
        round(x,y+2.63,28.6,.39,.56,zinc,.52,8)
        box(x-.46,y+2.69,28.65,.32,1.15,.42,zinc,-.49)
        box(x-.66,y+2.43,28.75,.43,.84,.35,zinc,.27)
        round(x,y+3.15,28.6,.28,.54,zinc,.21,7)
        box(x+.43,y+2.34,28.6,.27,1.4,.38,zinc,.49)
      }
      // Four square corner lanterns with gilt stars.
      place(13.9,13.9,0,()=>{
        box(0,39.9,0,5.55,11.1,5.55,plaster)
        around(4,0,()=>{
          window(0,38,2.78,1.85,4.6,ivory,true,0xb5b6ab)
          gable(5.8,43.2,1.2,2.94,1.25,plaster,ivory)
        })
        for(const y of [36,43,45.25])box(0,y,0,5.96,.4,5.96,ivory)
        profile(45.45,[[2.86,0],[2.8,.66],[2.47,1.43],[1.9,2.1],[1.1,2.62],[0,2.86]],copper)
        for(let j=1;j<=3;j++)around(12,2.88*Math.cos(j*.33),()=>{
          round(0,45.34+2.86*Math.sin(j*.33),0,.115,.25,gold,.075,5)
        },j*.23)
        cross(m,48.26,3.75)
      })
    })
    round(0,45.6,0,7.22,12.25,plaster,7.22,48)
    around(16,7.19,i=>{
      window(0,46.6,0,1.44,4.13,ivory,false)
      if(i%4)window(0,52.3,0,1.34,1.82,ivory,false)
      else{
        plate(0,53.35,.17,1.25,ivory)
        plate(0,53.35,.2,1.04,0x507578)
        box(0,53.7,.24,.1,.76,.1,gold)
        box(.23,53.24,.24,.58,.1,.1,gold,-.48)
      }
      round(1.38,46,-.08,.29,8.52,ivory,.24,10)
      round(1.38,54.52,-.08,.26,.54,ivory,.44,10)
    })
    for(const [y,r,h,c] of [[45.5,7.84,.61,ivory],[55,7.48,.57,shade],[55.57,7.95,.49,ivory],[56.06,7.57,1.87,plaster],[57.93,7.91,.54,ivory]])
      round(0,y,0,r,h,c,r,48)
    const cap=[[7.37,0],[7.24,1.32],[6.79,2.81],[6.06,4.2],[5.01,5.51],[3.57,6.69],[1.3,7.63]]
    ribbedDome(m,58.47,cap,0x39716e)
    profile(66,[[1.42,0],[.95,.76],[.82,1.85],[.42,2.3],[0,2.31]],seam)
    cross(m,68.21,3.83)
  })
}

function uspenski(m){
  const {foundation,place,around,round,profile,plate,window,box,gable}=m
  const brick=0xab5338, terra=0xd27c4c, dark=0x743c30, roof=0x679486
  foundation(footprints.b743682,14.21,19.37,dark)
  function onion(y,r){
    profile(y,[[.54*r,0],[.88*r,.16*r],[r,.56*r],[.89*r,.94*r],[.4*r,1.31*r],[0,1.79*r]],gold,16)
    cross(m,y+1.49*r,2.24*r,true)
  }
  function pinnacle(y,w){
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

function kallio(m){
  const {foundation,place,around,round,window,box,gable}=m
  const rock=0x92857a, sandstone=0xc6b7a3, smoke=0x554b44, green=0x588579
  foundation(footprints.b740965,26.55,31,rock)
  place(189.84,-1590.13,.054,()=>{
    box(0,34.6,-19.5,27.8,8.85,29.88,rock)
    box(0,40,-20.47,19.9,11.6,30,rock)
    gable(20.3,45.8,5.24,-5.34,30.44,rock,smoke)
    for(const s of signs){
      place(s*10,-20,s*pi/2,()=>{
        for(let x=-12;x<=12;x+=4)window(x,39.2,0,1.7,5.44,sandstone)
        box(0,38.92,1.93,29,.46,5.1,green)
      })
      place(s*14,-19.5,s*pi/2,()=>{
        for(let x=-12;x<=12;x+=4)window(x,31.94,0,1.45,4.75,sandstone)
      })
      place(s*18,0,0,()=>{
        box(0,35,0,12.58,13,12.87,rock)
        box(0,41.51,0,12.79,.52,13.05,sandstone)
        box(0,42,0,12,.54,12,smoke)
        around(4,0,()=>{
          for(const x of [-1.52,0,1.52])window(x,34.36,6.46,.86,3.48,sandstone,false)
        })
      })
      box(s*9,34.4,0,6.04,9.3,12.71,rock)
      box(s*9,39.14,0,6.16,.5,13,green)
      for(const x of [7.23,9,10.77])window(s*x,31.21,6.37,1.06,5.13,sandstone,false)
    }
    place(0,-35.64,pi,()=>{
      box(0,35.41,2,10,10.9,7.57,rock)
      for(const x of [-9.55,-6.42,-5.24,5.24,6.42,9.55])
        box(x,40,.16,.57,11.8,.66,sandstone)
      for(const x of [-5.07,-3.04,-1.01,1.01,3.04,5.07])
        box(x,43.92,.48,.59,7.44,1.03,sandstone)
      box(0,40.86,2,10.55,.48,7.89,sandstone)
      window(0,31.1,5.8,4.21,6.49,sandstone,true,smoke)
      for(let j=0;j<5;j++)box(0,30.72-j*.21,6+j*.4,7,.6,.48,granite)
      for(let x=-4;x<=4;x+=2)window(x,41,.63,1.06,5.4,sandstone,false)
    })
    box(0,54.2,0,12.08,47.8,12.07,rock)
    around(4,0,()=>{
      // Staggered split-face granite courses on both shoulders.
      for(const s of signs)for(let j=0;j<47;j++){
        const w=1.54+.71*Math.sin(13.71*j+s)
        for(const [x,width] of [[6-w/2,w],[4.5-w/2,3-w]]){
          const c=[0x998e81,0x92857a,0x9f9386,0x897d72][Math.floor(8+7.82*Math.sin(j*9.39+x*s*3.1))%4]
          box(s*x,44.39+j*.716,6.06,width-.034,.68,.16,c)
        }
      }
      for(const y of [54,61.65,70.43,77.13])box(0,y,6.11,12.13,1.01,.26,sandstone)
      for(const x of [-1.92,0,1.92]){
        box(x,64.9,6.28,1.29,22.58,.33,smoke)
        for(const y of [55.42,61.7,70.44,76.4])
          box(x,y,6.51,1.35,.86,.35,y===55.42?green:rock)
        for(const y of [57.87,65.94,73.43])box(x,y,6.48,.79,3.6,.15,0x514b41,0,true)
        for(const y of [74.6,76.12,77.3])box(x,y,6.65,.85,.85,.51,sandstone,pi/4)
      }
      for(const x of [-2.95,-.96,.96,2.95])box(x,66,6.55,.58,25.91,.73,sandstone)
    })
    box(0,79.18,0,9.64,2.42,9.65,smoke)
    box(0,82.33,0,7.94,5.43,7.97,rock)
    around(4,0,()=>{
      for(const x of [-2.44,-1.22,0,1.22,2.44])window(x,82.3,4,.54,1.76,sandstone,false)
      for(let i=-3;i<=3;i++)box(i*1.16,79.52,4.81,.69,2.66,.25,rock)
    })
    for(const s of signs)for(const x of [-1,1]){
      box(s*4.76,79.48,x*4.76,1.06,2.92,1.06,rock)
      box(s*4.76,81.03,x*4.76,1.24,.24,1.24,sandstone)
    }
    box(0,85,0,8.41,.4,8.42,smoke)
    for(const [y,w,h] of [[85.2,7.96,1.6],[86.8,7.15,1.48],[88.28,5.68,1.15]])
      place(0,0,pi/4,()=>round(0,y,0,w/Math.SQRT2,h,green,(y>88?2.68:y>86?5.68:7.15)/Math.SQRT2,4))
    box(0,89.41,0,2.7,.11,2.7,green)
    round(0,89.43,0,1.84,1.37,smoke,1.04,8)
    box(0,92.4,0,.78,3.76,.86,smoke)
    box(0,92.81,0,2.36,.74,.8,smoke)
    place(0,8.98,0,()=>{
      round(0,29,0,6.04,15.36,rock,6.04,32)
      for(const y of [31,34,42,44.22])round(0,y,0,6.25,.45,sandstone,6.25,32)
      around(12,5.97,()=>{
        window(0,34.6,0,1.61,6.95,sandstone,false,0x97632d)
        round(1.48,31,-.1,.44,13.54,sandstone,.44,8)
      })
      round(0,44.62,0,5.94,1.94,green,5.89,24)
      around(16,5.89,()=>{
        box(0,45.49,0,.52,.65,.13,smoke)
        box(0,45.54,0,.32,.45,.19,0x82948b)
      })
      ribbedDome(m,46.56,[[6.12,0],[5.84,1.59],[4.72,3.64],[3.06,5.1],[1.48,5.79],[0,5.93]],green)
    })
  })
}

export function createSkyline(){
  const group=new T.Group()
  group.name='Helsinki skyline'
  const panes=[cathedral,uspenski,kallio].map(build=>{
    const m=masonry(group,build.name)
    build(m)
    return m.finish()
  })
  return {
    group,
    update({night=0}={}){
      for(const material of panes)material.emissive.setHex(0xffaf55).multiplyScalar(.54*night)
    },
    dispose(){
      group.removeFromParent()
      for(const mesh of group.children){mesh.geometry.dispose();mesh.material.dispose()}
      group.clear()
    },
  }
}
