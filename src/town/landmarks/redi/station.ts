import type {Kit} from './detail.js'

const graphite=0x29383e,steel=0x5c6e74,aluminium=0xadb9b9,white=0xe0ded2
const gold=0xc89943,concrete=0xafa79a,brick=0x713b33

export function stationDetail({wall,part,flush}:Kit,daylight=false,streetA=false,northLift=false,southLift=false,extended=false){
  // West pavilion under the elevated station. Door centres taken from
  // w95841047 and w159206278 at the clipped public path endpoints.
  const west=wall(-21,0,0,-1),liftShoulder=22.48
  for(const [a,b] of [[2,8.02],[13.1,14.36],[19.44,24]]){
    const u=(a+b)/2,w=b-a
    if(southLift&&a===2){
      // Leave the east pavement brick exterior where it is. Relieve only
      // the deep inboard back enclosing the south car and return jamb.
      const shoulder=3.65
      west.panel((a+shoulder)/2,shoulder-a,-.01,10.495,0,.70,brick)
      west.panel((shoulder+b)/2,b-shoulder,-.01,10.495,0,2.4,brick)
    }else if(northLift&&a===19.44){
      // Preserve the original x=-21 exterior; the unusually deep legacy
      // panel's back at x=-23.4 otherwise runs straight through the car.
      west.panel((a+liftShoulder)/2,liftShoulder-a,-.01,10.495,0,2.4,brick)
      west.panel((liftShoulder+b)/2,b-liftShoulder,-.01,10.495,0,1.58,brick)
    }else west.panel(u,w,-.01,10.495,0,2.4,brick)
    if(w>2){
      west.panel(u,w-.72,4.07,9.98,.035,.15,graphite)
      west.pane(u,w-.89,4.22,9.83,.08,.04,0x70929a)
      for(let y=4.2;y<10;y+=1.38)west.panel(u,w-.75,y,y+.07,.11,.14,steel)
    }
  }
  if(northLift){
    west.panel(((southLift?3.65:2)+liftShoulder)/2,liftShoulder-(southLift?3.65:2),9.9,10.44,.42,3.11,graphite)
    west.panel((liftShoulder+24)/2,24-liftShoulder,9.9,10.44,.42,1.96,graphite)
  }else if(southLift)west.panel((3.65+24)/2,24-3.65,9.9,10.44,.42,3.11,graphite)
  else west.panel(13,21.94,9.9,10.44,.42,3.11,graphite)
  if(southLift)west.panel((2+3.65)/2,3.65-2,9.9,10.44,.42,1.11,graphite)
  west.lamp(13,21.6,9.85,9.91,.36,.15,0xffe6be)
  west.label(13.71,1.05,7.99,9.04,.22,'metro')
  for(const [z,d] of [[-24,-1],[-2,1]]){
    const end=wall(-28.5,z,d,0)
    // The permanent core and the west piers already fill the return.
    if(northLift&&z===-24){
      // Same brick face except for a small return outside the new glass
      // shaft. Close its ends; the building never becomes a walk-in.
      const a=-5.88,b=-4.10
      end.panel((-7.5+a)/2,a+7.5,-.01,10.495,.04,.04,brick)
      end.panel((a+b)/2,b-a,-.01,10.495,.285,.04,brick)
      if(extended){
        end.panel((b+3.4)/2,3.4-b,-.01,10.495,.04,.04,brick)
        end.panel(4.7,2.6,6.42,10.495,.04,.04,brick)
        end.panel(6.75,1.5,-.01,10.495,.04,.04,brick)
      }else end.panel((b+7.5)/2,7.5-b,-.01,10.495,.04,.04,brick)
      for(const u of [a,b])part(-28.5-u,5.2425,-24.141,.019,10.505,.246,brick)
    }else end.panel(0,15.08,-.01,10.495,.04,.04,brick)
    end.panel(0,5.1,4,10.38,.09,.13,graphite)
    end.pane(0,4.82,4.23,10.22,.14,.04,0x79a0b7)
    for(let i=0;i<5;i++)end.panel(0,5.04,4+i*1.31,4.07+i*1.31,.18,.11,steel)
    if(!extended||z!==-24)end.label(4.93,2.12,6.57,8.69,.2,'metro')
  }
  // Two long glass screens, with full sight lines through the train space.
  for(const side of [-1,1]){
    const z=side<0?-22.57:-4.3
    const outer=wall(-28.5,z,side,0),inner=wall(-28.5,z,-side,0)
    const northMouth=streetA&&side<0,southMouth=streetA&&southLift&&side>0
    const mouth=northMouth?[-5.42,extended?2.08:-3.08]:southMouth?[extended?-2.49:3.45,4.67]:undefined
    const runs=mouth?[[-48.54,mouth[0]],[mouth[1],48.54]]:[[-48.54,48.54]]
    for(const [a,b] of runs){
      const u=(a+b)/2,w=b-a
      outer.pane(u,w,13.43,17.92,.025,.048,0x73a5ad)
      outer.panel(u,w,13.18,13.67,.17,.48,graphite)
      outer.panel(u,w,13.67,14.19,.02,.08,steel)
      outer.panel(u,w,14.17,14.23,.12,.19,graphite)
    }
    if(mouth)outer.pane((mouth[0]+mouth[1])/2,mouth[1]-mouth[0],16.08,17.92,.025,.048,0x73a5ad)
    outer.panel(0,97.08,17.72,17.92,.31,.53,white)
    const sillRuns=extended?runs:[[-48.54,48.54]]
    for(const [a,b] of sillRuns){
      outer.panel((a+b)/2,b-a,11.86,13.21,.17,.39,0xbcb2a2)
      outer.panel((a+b)/2,b-a,11.84,12.02,.24,.34,steel)
    }
    for(const [a,b] of runs)outer.panel((a+b)/2,b-a,13.19,13.31,.35,.37,aluminium)
    outer.panel(0,97.08,17.91,18.05,1.45,1.55,aluminium)
    for(let i=0;i<=48;i++){
      const u=97*(i/48-.5)
      const openOuter=!!mouth&&u>=mouth[0]-.06&&u<=mouth[1]+.05
      const openInner=!!mouth&&u>=-mouth[1]-.05&&u<=-mouth[0]+.06 // the two faces have opposite local axes
      if(!openOuter||southMouth)outer.panel(u,.082,openOuter?16.08:13.32,17.91,.12,.19,graphite)
      if(i%2===0){
        if(!openInner){
          inner.panel(u,.23,13.25,17.88,.62,.47,steel)
          inner.panel(u,.35,13.25,13.47,.69,.59,aluminium)
        }else if(southMouth)inner.panel(u,.23,16.08,17.88,.62,.47,steel)
        outer.panel(u,.105,17.82,18.13,1.52,2.13,white)
        if(!openOuter)outer.panel(u,.036,12.02,13.19,.183,.027,steel)
      }
    }
    const sign=side<0? -21:21
    outer.label(sign,2.82,13.48,16.3,.48,'metro')
    outer.label(sign+9,13.95,14.1,15.46,.38,'station')
    if(!daylight){
      for(const x of [-68,-46,-22,4]){
        const u=-(x+28.5)*side
        inner.label(u,10.4,14.82,15.67,.78,'station')
        inner.panel(u,10.45,14.72,14.81,.8,.25,white)
        inner.panel(u,4.6,13.62,13.76,1.15,.59,0xb28456)
        for(const d of [-1.85,0,1.85])inner.panel(u+d,.1,13.25,13.62,1.07,.42,steel)
        for(const d of [-1.41,1.41])part(x,17.41,z-side*2.15+d,.055,.94,.055,graphite)
        for(const dir of [-1,1]){
          const board=wall(x,z-side*2.15,0,dir)
          board.label(0,3.36,16.25,16.93,.11,side<0?'west':'east')
        }
      }
      // Platform safety band and ribbed tactile strip.
      const edge=side<0?-17.95:-10.07
      for(const [offset,w,color] of [[.12,.24,white],[.5,.13,0xecc13c],[.87,.39,0xa49e8c]]){
        part(-13,13.265,edge+side*offset,128,.026,w,color)
      }
      for(let j=0;j<4;j++)part(-13,13.286,edge+side*(.72+j*.098),128,.024,.038,white)
      for(let x=-76;x<51;x+=3.8)part(x,13.258,edge+side*2.3,.026,.014,4.5,steel)
    }
    inner.lamp(0,96.7,17.51,17.58,2.25,.13,0xfff0d7)
    for(const u of [-43.7,43.7]){
      outer.panel(u,9.42,11.92,13.35,.45,.69,brick)
    }
  }
  // Twin brick cheeks and the light grille on the west portal. All work
  // remains inside the slab and outside both running clearances.
  for(const z of [-20.25,-7.77]){
    const end=wall(-76.94,z,0,1)
    end.panel(0,4.55,11.94,17.78,0,1.25,brick)
    end.panel(0,4.69,17.76,17.91,.09,1.42,aluminium)
    end.panel(0,2.6,13.25,16.45,.07,.26,graphite)
    end.panel(0,2.31,13.31,16.31,.1,.07,0x49616c)
    end.panel(0,.09,13.25,16.43,.17,.13,steel)
    end.panel(0,2.86,16.49,16.62,.35,.61,white)
    end.label(0,.97,16.7,17.67,.16,'metro')
    const inside=wall(-75.63,z,0,-1)
    inside.panel(0,4.55,13.26,17.78,.09,.16,brick)
    if(!daylight)inside.label(0,3.28,14.61,15.14,.28,'exit')
  }
  for(const x of [-77.18,-75.12,-73.06]){
    for(const h of [17.71,18.48])part(x,h,-13.6,.14,.12,19.54,white)
    for(let j=0;j<=16;j++)part(x,18.08,-23.32+j*1.215,.107,.82,.113,aluminium)
  }
  for(let x=-76;x<20;x+=4.04){
    part(x,17.71,-13.6,.17,.29,19.15,white)
    for(const z of [-20.95,-6.59])part(x,17.42,z,.14,.31,3.06,steel)
  }
  for(const z of [-19.45,-8.25])part(-28.5,17.47,z,96.8,.22,.21,graphite)
  for(let z=-17.68;z<-10.12;z+=.52)part(-28.5,17.8,z,96.8,.18,.41,0x808689)
  for(let x=-77;x<21;x+=2.8)part(x,12.93,-14.03,.065,1.94,.075,graphite)
  for(const y of [12.51,13.35,13.88])part(-28.5,y,-14.03,97,.046,.048,graphite)
  flush('Metroasema – laiturit',390)

  // Gold ceramic pier infill, pale arrises, bearing plates and service ducts.
  for(const x of [-23,14]){
    for(const z of [1,16,31]){
      for(const side of [-1,1]){
        const p=wall(x+.775+side*.775,z+1.5,0,-side)
        p.panel(0,2.37,4.27,10.16,.045,.086,gold)
        for(const d of [-1.29,1.29])p.panel(d,.32,3.1,10.55,.105,.19,white)
        for(let y=4.27;y<10.15;y+=.84)p.panel(0,2.37,y,y+.025,.053,.025,0x685135)
        p.panel(0,2.35,6.85,7.13,.089,.09,white)
        const end=wall(x+.775,z+1.5+1.5*side,side,0)
        end.panel(0,1.18,4.26,10.17,.04,.06,gold)
        for(let y=4.26;y<10.16;y+=.84)end.panel(0,1.2,y,y+.025,.055,.035,0x735b39)
        end.panel(0,1.2,6.85,7.13,.08,.09,white)
      }
      part(x+.775,4.04,z+1.5,1.79,.45,3.29,concrete)
      part(x+.775,10.43,z+1.5,2.27,.25,3.72,steel)
      part(x+.775,10.57,z+1.5,3.36,.16,4.51,white)
    }
  }
  // North pier at the metro crossing.
  for(const side of [-1,1]){
    const face=wall(14.9,-13.5+side*2.5,side,0)
    face.panel(0,1.39,4.1,10.15,.04,.1,gold)
    face.label(0,1.18,7.38,8.56,.14,'metro')
    const pier=wall(14.9+side*.9,-13.5,0,-side)
    pier.panel(0,4.54,4.18,10.2,.06,.085,gold)
    for(let y=4.18;y<10.2;y+=.77)pier.panel(0,4.54,y,y+.027,.075,.05,0x72583c)
    pier.label(0,3.6,6.19,6.74,.19,'exit')
  }
  for(const [a,b,h] of [[-22.58,-3.18,10.495],[-2,35,11.415]]){
    const count=Math.floor((b-a)/1.45)
    for(let j=0;j<count;j++){
      const pitch=(b-a)/count,z=a+pitch*(j+.5)
      part(-2,h-.036,z,37.5,.07,pitch-.045,j%2?0x797977:0x85837e)
    }
    for(const x of [-18,-11,-5,3,11,17]){
      part(x,h-.055,(a+b)/2,.095,.106,b-a,graphite)
    }
    for(const z of [a+.42,b-.51]){
      if(a< -3)continue
      part(-1,h-.6,z,39,.2,.29,steel)
      part(-1,h-.83,z,39,.14,.14,0x563e33)
      for(let x=-20;x<=18;x+=3.5)part(x,h-.51,z,.077,.96,.46,graphite)
    }
  }
  for(const z of [-20,-14,-8,2,8,14,20,26,32]){
    const y=z<0?10.495:11.415
    for(const x of [-16,-10,-4,2,8,14]){
      part(x,y-.044,z,4.99,.088,.45,graphite)
      wall(x,z,1,0).lamp(0,4.65,y-.11,y-.088,.13,.26,0xffeac7)
    }
  }
  // Crash parapet, drainage shadow, expansion joints and acoustic screen.
  const fascia=wall(-9,35,1,0)
  for(const [y,h,out,color] of [[10.49,.18,.04,steel],[10.67,.745,.19,concrete],[11.41,.2,.27,white],[12.52,.17,.31,steel],[13.61,.14,.18,white],[15.18,.09,.05,graphite]]){
    fascia.panel(.02,58.04,y,y+h,out,.38,color)
  }
  fascia.pane(0,58,13.73,15.18,.03,.05,0x6a8b90)
  for(let i=0;i<=24;i++){
    const u=58*(i/24-.5)
    fascia.panel(u,.082,13.56,15.27,.12,.18,graphite)
    if(i%2===0)fascia.panel(u,.042,10.66,13.69,.33,.41,steel)
  }
  fascia.label(14,9.54,11.62,12.49,.39,'station')
  fascia.label(8.43,1.54,11.29,12.83,.43,'metro')
  flush('Junatie – pilarit ja palkit',350)
}
