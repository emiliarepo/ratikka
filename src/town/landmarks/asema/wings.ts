import {PI,cos,sin,stone,light,shade,plinth,brass,bronze,ink,slate,copper,edge,seam,cream,noise,type atelier,type Opening} from './atelier.js'

/** What opens in the long hall for the public: the way in, the lobbies and the line of the shops between them. */
interface Halls {arch:Opening;lobbies:readonly Opening[];front:number}

export function wings(g: ReturnType<typeof atelier>){
  const {face,panel,pierced,block,ring,wall}=g
  // Shallow sky reflections above a dark sill. Some panes retain warm light.
  function windowBay(x: number,w: number,y: number,h: number,z: number,i: number,cols=3,publicRoom=false){
    const c=noise(i*4.1+y),a=publicRoom||c>.58?'warm':c>.3?'dim':'cold'
    panel(x,w+.23,y-.12,h+.12,z,ink)
    panel(x,w,y,h,z+.027,c>.5?0x72919d:0x618092,a,.25+c*.21,1.08+c*.64)
    for(let j=1;j<cols;j++)panel(x+w*(j/cols-.5),.087,y,h,z+.065,bronze)
    panel(x-w*.5+.068,.073,y+.03,h-.04,z+.076,0xaac6c8)
    panel(x,w,h-(h-y)*.34,h-(h-y)*.34+.084,z+.071,bronze)
    panel(x,w+.16,y-.113,y-.015,z+.078,light)
    if(publicRoom){
      for(let j=0;j<cols;j++){
        const d=x+w*((j+.5)/cols-.5)
        panel(d,w/cols-.13,h-.36,h-.23,z+.084,cream,'opal')
        panel(d,w/cols-.1,y,y+.39,z+.099,bronze)
      }
    }
  }

  function roof(x: number,w: number,z: number,d: number,y: number,h: number,c: number=slate){
    const rows=[[z+.21,y],[z-d*.115,y+.59*h],[z-d*.27,y+.875*h],[z-d*.5,y+h],
      [z-d*.73,y+.875*h],[z-d*.88,y+.59*h],[z-d-.21,y]]
    for(let i=1;i<rows.length;i++){
      const [a,b]=rows[i-1],[u,v]=rows[i]
      const l=x-w/2,r=x+w/2
      face(c,[l,b,a],[r,b,a],[r,v,u],[l,v,u])
      for(const q of [l,r])face(c,[q,b,a],[q,v,u],[q,y,z-d*.5])
      const n=Math.ceil(w/1.07)
      for(let j=0;j<=n;j++){
        const t=l+j*w/n
        face(0x39404a,[t-.031,b+.033,a],[t+.031,b+.033,a],[t+.031,v+.033,u],[t-.031,v+.033,u])
      }
    }
    block(x,w+.24,y-.18,y+.068,z+.31,z-d-.31,seam,true)
    block(x,w,-.03+y+h,.24+y+h,z-d*.5+.33,z-d*.5-.33,slate,true)
    for(let j=0;j<w/17;j++){
      const t=x-w*.5+Math.min(w-2.1,4+j*17)
      block(t,1.35,y+.71*h,y+h+.69,z-d*.47,z-d*.53,slate,true)
      block(t,1.59,y+h+.64,y+h+.81,z-d*.47+.08,z-d*.53-.08,ink,true)
    }
  }
  function dormer(x: number,y: number,z: number,r: number){
    ring(x,y,0,r,z,z,0x8097a0,10,0,PI,'dim')
    ring(x,y,r,r+.16,z+.064,z+.064,ink,10,0,PI)
    ring(x,y,r+.16,r+.25,z+.071,z+.071,plinth,10,0,PI)
    panel(x,.081,y,y+r,z+.102,bronze)
    panel(x,r*1.9,y+.28*r,y+.28*r+.066,z+.11,bronze)
    for(let i=0;i<8;i++){
      const a=i*PI/8,b=a+PI/8,R=r+.25
      face(slate,[x+R*cos(a),y+R*sin(a),z],[x+R*cos(b),y+R*sin(b),z],
        [x+R*cos(b),y+R*sin(b),z-1.6],[x+R*cos(a),y+R*sin(a),z-1.6])
    }
  }

  function gallery(x: number,w: number,count: number,h: number,base: number,colour: number=stone,deep=false,open: readonly Opening[]=[]){
    const dx=w/count
    pierced(x-w/2,x+w/2,1.1,h,-.5,shade,open)
    block(x,w,1.1,base+.18,.15,-.52,plinth)
    block(x,w,h-3.32,h,.045,-.53,colour)
    block(x,w+.18,h-.44,h-.28,.24,-.02,shade)
    block(x,w+.18,h-.31,h-.17,.29,-.02,light)
    for(let i=0;i<=count;i++){
      const a=x-w/2+i*dx
      block(a,dx*.253,base,h,.21,-.54,colour)
      block(a,dx*.269,base,base+.44,.25,.16,plinth)
      block(a,dx*.28,h-.86,h-.36,.28,.16,light)
      for(let j=0;j<17;j++)panel(a,dx*.25,base+j*.65,base+.021+j*.65,.229,shade)
      if(!i)continue
      const k=a-dx/2
      panel(k,dx*.68,h-3.1,h-.8,.072,shade)
      panel(k,dx*.65,h-3,h-.85,.09,colour,undefined,.94,1.1)
      const z=deep?-.45:-.27
      if(!open.some(o=>Math.abs(o[0]-k)<dx/2))windowBay(k,dx*.69,base+.29,base+2.67,z,i,3,true)
      windowBay(k,dx*.68,base+3.46,h-3.56,z,i,3)
      block(k,dx*.76,base+2.87,base+3.39,z+.19,-.51,bronze)
      for(let j=-4;j<=4;j++)panel(k+j*dx*.078,.06,base+2.98,base+3.3,z+.206,brass)
      for(let j=-1;j<=1;j++){
        const d=k+j*dx*.226
        panel(d,.042,base+3.47,h-3.56,z+.12,brass)
        for(let l=0;l<4;l++){
          const y=base+3.73+l*.89
          panel(d,dx*.218,y,y+.047,z+.086,bronze)
          panel(d,.106,y-.035,y+.086,z+.14,brass)
        }
      }
    }
  }

  function hotel(x: number,w: number,count: number,h: number,base: number,colour: number,attic=false){
    const dx=w/count
    block(x,w,1.19,h,-.19,-.73,colour)
    block(x,w,1.13,base+.39,.063,-.32,plinth)
    const dy=(h-base-.9)/4
    for(const y of [base+dy*2+.16,h-.56,h-.31])
      block(x,w,y,y+.163,.111,-.22,y<h-.6?shade:light)
    for(let i=0;i<count;i++){
      const a=x-w/2+(i+.5)*dx
      for(let j=0;j<4;j++){
        const y=base+.71+j*dy
        windowBay(a,Math.min(2.01,dx*.56),y,y+dy*.663,-.14,i+j*count,3)
      }
      if(i%3===0)block(a-dx*.5,.34,base+.35,h-.35,.014,-.23,colour)
      if(attic)dormer(a,h+.16,.17,.85)
    }
  }

  function hotelEntrance(x: number){
    const c=0xe7c2a2
    block(x,5.64,1.41,19.02,.37,-.43,c)
    block(x,5.72,1.36,2.88,.5,-.41,plinth)
    for(const s of [-1,1]){
      block(x+s*2.56,.42,2.39,19.42,.58,.34,stone)
      block(x+s*2.56,.56,18.97,19.56,.66,.28,light)
    }
    for(let i=0;i<16;i++){
      const a=i*PI/16,b=(i+1)*PI/16
      const l=x+2.86*cos(a),r=x+2.86*cos(b),y=18.94+3.1*sin(a),h=18.94+3.1*sin(b)
      face(c,[l,18.87,.38],[r,18.87,.38],[r,h,.38],[l,y,.38])
      face(slate,[l,y,.68],[r,h,.68],[r,h,-3.69],[l,y,-3.69])
      face(light,[l,y,.69],[r,h,.69],[r,h-.27,.69],[l,y-.27,.69])
    }
    for(let i=0;i<3;i++){
      const y=6.76+i*4.08
      block(x,3.98,y-.31,y+.01,.69,.34,light)
      windowBay(x,3.46,y+.1,y+2.89,.43,i,4)
    }
    for(let i=-1;i<=1;i++)windowBay(x+i*1.04,.7,18.78,20.44,.45,i,1)
    windowBay(x,3.47,2.53,5.87,.55,2,4,true)
    block(x,4.59,5.55,5.83,2.15,.22,seam)
    block(x,4.68,5.78,5.93,2.22,.31,copper)
    for(const s of [-1,1]){
      block(x+s*1.94,.37,2.41,5.53,.92,.35,stone)
      block(x+s*1.94,.22,4.08,4.83,1.08,.88,bronze)
      panel(x+s*1.94,.14,4.14,4.77,1.11,cream,'opal')
    }
  }

  /** Shops and the open lobbies between them, in one glazed front under a dark roof. */
  function shopRow({lobbies,front}: Halls,half: number){
    const d=-53.3-front,ends=[-half,...[...lobbies].sort((a,b)=>a[0]-b[0]).flatMap(([x,w])=>[x-w-.2,x+w+.2]),half]
    for(let k=0;k<ends.length;k+=2){
      const l=ends[k],r=ends[k+1],w=r-l,x=(l+r)/2,n=Math.max(1,Math.round(w/2.6))
      block(x,w,3.25,7.9,d-.14,-.3,bronze)
      for(let j=0;j<n;j++){
        const a=l+(j+.5)*w/n
        windowBay(a,w/n-.14,4.28,7.2,d-.08,j+k*3,j%3===1?2:1,true)
        block(a-w/n*.5,.12,3.32,7.56,d+.02,d-.2,ink)
      }
      block(r,.12,3.32,7.56,d+.02,d-.2,ink)
      block(x,w,7.26,7.9,d+.06,d-.1,ink)
    }
    // The roof runs on across the lobbies.
    block(0,2*half+.4,7.9,8.22,d+.75,-.3,seam,true)
    block(0,2*half+.44,8.16,8.3,d+.8,d+.4,edge)
  }

  function platforms(halls?: Halls){
    wall(-47.5,-53.3,PI)
    const width=69.2
    if(halls){
      const plaster=0xb29983,half=width/2,[x,wide,sill,head]=halls.arch
      pierced(-half,half,1.2,14.6,-.39,plaster,halls.lobbies)
      pierced(-half,half,1.2,14.6,-14,plaster,[[-x,wide,sill,head]])
      block(0,width,14.6,15.03,-.39,-14,plaster)
    }else block(0,width,1.2,15.03,-.39,-14,0xb29983,true)
    for(let i=-9;i<=9;i++){
      const x=i*3.59
      if(!halls)windowBay(x,3.21,4.12,8.52,-.32,i,3,true)
      windowBay(x,3.2,9.24,14.42,-.33,i,3,true)
      block(x-1.796,.19,halls?8.7:4,14.81,.044,halls?-.38:-.45,seam)
      for(const y of halls?[10.22,11.8,13.34]:[6.8,10.22,11.8,13.34])panel(x,3.44,y,y+.069,-.13,bronze)
      if(i%3===0&&!halls){
        block(x,3.41,7.36,8.24,.23,-.34,0x2e414a)
        for(let j=-2;j<=2;j++)panel(x+j*.48,.29,7.71,7.84,.245,cream,'opal')
      }
    }
    for(const y of halls?[8.72,14.66]:[4,8.72,14.66])block(0,width,y,y+.31,.16,halls?-.38:-.46,seam)
    if(halls)shopRow(halls,width/2)
    // The four municipal outbuildings of the city model were the wind lobbies projecting onto
    // the concourse. Carry their glazing below the measured +4.10 m sill.
    else for(const [x,w,d,n] of [[-75.97,12.02,4.74,6],[-54.41,7.7,3.86,4],
      [-40.51,7.7,3.86,4],[-19.01,11.89,4.78,6]]){
      const z=-53.32-d
      wall(x,z,PI)
      block(0,w,3.25,7.81,-.19,-d,bronze,true)
      block(0,w+.39,7.57,7.87,.23,-d-.21,seam,true)
      block(0,w+.37,7.45,7.55,.16,-d,brass)
      for(let j=0;j<n;j++){
        const a=(j+.5-n/2)*w/n
        windowBay(a,w/n-.18,3.44,7.26,-.12,j,2,true)
        block(a-w/n*.5,.135,3.32,7.56,.078,-.23,bronze)
        for(const s of [-1,1]){
          const u=a+s*.134
          block(u,.043,4.83,5.62,.077,-.16,brass)
          panel(a+s*.462,.51,5.36,5.42,.03,cream)
        }
        panel(a,w/n,6.37,6.55,.023,bronze)
      }
      for(const s of [-1,1]){
        wall(x+s*w/2,z+d/2,-s*PI/2)
        windowBay(0,d-.45,3.59,7.26,.033,n,3)
        block(0,d,6.37,6.55,.19,-.13,bronze)
        for(const j of [-1,1])block(j*(d/2-.133),.21,3.23,7.57,.14,-.12,seam)
      }
    }
    const stucco=0xe6c6a5
    wall(-82,-110.1,-PI/2)
    block(0,113.2,1.46,9.92,-.34,-5,stucco,true)
    for(let i=0;i<32;i++){
      const x=(i-15.5)*3.53
      windowBay(x,2.88,4.27,8.61,-.28,i,3,true)
      block(x-1.764,.35,3.88,9.42,.053,-.36,stucco)
      block(x,3.36,8.57,9.15,-.012,-.36,bronze)
    }
    block(0,113.2,9.4,9.96,.14,-4.27,slate)
    wall(-86.1,-110.1,-PI/2)
    hotel(0,113.2,31,17.29,3.69,stucco)
    wall(-13,-134.55,PI/2)
    hotel(0,160.7,44,17.14,3.81,0xddbfa1,true)
    for(const y of [6.82,10.16,13.44])block(0,160.7,y,y+.14,.12,-.22,seam)
  }

  function west(passage=false){
    wall(-104.05,-110.1,PI/2)
    const colour=0xe9c5a5,half=113.2/2
    if(passage){
      // The passage from the west hall turns its first corner in the end of this wing.
      const end=51.2
      block((end-half)/2,half+end,1.45,14.52,-.56,-17.5,colour,true)
      block((end+half)/2,half-end,7.4,14.52,-.56,-17.5,colour,true)
      for(const z of [-.56,-17.5])panel((end+half)/2,half-end,1.45,7.4,z,colour)
    }else block(0,2*half,1.45,14.52,-.56,-17.5,colour,true)
    roof(0,113.2,0,18,14.61,6.34)
    for(const [x,w,n] of [[-33.8,45.6,11],[29.1,55,13]]){
      gallery(x,w,n,14.56,3.52,0xeac6a5)
      for(let j=0;j<n;j++)dormer(x-w*.5+(j+.5)*w/n,14.84,.17,1.05)
    }
    const a=-10.64
    block(a,16,2,16.04,.28,-1,0xe8c5a4)
    for(let j=-2;j<2;j++){
      const x=a+(j+.5)*3.89
      windowBay(x,2.48,3.76,7.22,.33,j,2,true)
      windowBay(x,2.48,8.01,13.17,.33,j,3)
      ring(x,16.22,0,1.04,.41,.41,0x687883,20,0,2*PI,'dim')
      ring(x,16.22,1.04,1.19,.47,.47,bronze,20)
      panel(x,.11,15.19,17.25,.51,bronze)
      panel(x,1.96,15.88,15.97,.51,bronze)
      for(const s of [-1,1])block(x+s*1.91,.37,3.4,17.74,.56,.27,light)
    }
    for(let i=0;i<24;i++){
      const x=a-8+i*2/3,X=x+2/3,h=18.5+cos(i*PI/12+PI),H=18.5+cos((i+1)*PI/12+PI)
      face(0xe8c5a4,[x,16,.29],[X,16,.29],[X,H,.29],[x,h,.29])
      face(slate,[x,h,.64],[X,H,.64],[X,H,-5],[x,h,-5])
      face(0xeed3b7,[x,h-.28,.64],[X,H-.28,.64],[X,H,.64],[x,h,.64])
    }
    block(a,12.4,7.47,7.75,2.27,.28,seam)
    for(const s of [-1,1]){
      block(a+s*2.15,.85,3.25,10.48,1.27,.21,stone)
      block(a+s*2.15,.91,9.95,10.47,1.34,.19,copper)
      block(a+s*2.15,.91,10.46,10.65,1.38,.19,edge)
      for(const t of [-1,1]){
        const x=a+s*2.15+t*.67
        block(x,.76,5.87,6.16,2.03,.29,seam)
        block(x,.68,5.39,5.85,1.98,.29,bronze)
        panel(x,.49,5.45,5.76,2,cream,'opal')
      }
    }
    wall(-96.9,-182.3,PI)
    block(0,13.22,1.4,17.36,-.34,-16,0xe0bda0,true)
    for(const s of [-1,1]){
      wall(-96.9+s*6.66,-174.45,-s*PI/2)
      hotel(0,15.62,4,17.33,3.52,0xe0bda0)
    }
    wall(-96.9,-182.3,PI)
    hotel(0,13.22,4,17.35,3.37,0xe0bda0)
    roof(0,13.22,0,15.63,17.37,3.51)
  }

  function east(open?: readonly Opening[]){
    const plaster=0xe1b690
    wall(8.67,-106.3,-PI/2)
    block(0,68.2,1.24,19.28,-.54,-21.24,plaster,true)
    // Two-storey granite colonnade below the hotel rooms.
    for(let i=0;i<16;i++){
      const x=(i-7.5)*4.25
      block(x-2.12,.93,2.38,13.04,.55,-.56,stone)
      block(x-2.12,1.22,2.17,4.3,.64,-.56,plinth)
      block(x-2.12,1.14,12.31,13.09,.65,-.56,light)
      windowBay(x,2.67,3.7,7.36,-.43,i,3,true)
      windowBay(x,2.67,8.35,12.18,-.43,i,3)
      windowBay(x,2.43,14.18,17.41,-.43,i,3)
      dormer(x,19.6,.19,1.04)
    }
    block(0,68.3,12.93,13.67,.61,-.58,stone)
    block(0,68.5,13.52,13.73,.72,-.55,light)
    block(0,68.4,18.5,19.28,.18,-.56,stone)
    block(0,68.46,18.96,19.19,.25,-.53,light)
    roof(0,68.2,0,21.6,19.32,4.29)
    wall(8.67,-63.15,-PI/2)
    block(0,18.3,1.38,21,-.62,-21.31,stone,true)
    gallery(0,14.52,4,18.62,3.24,stone,true)
    block(0,18.58,18.61,21.04,.02,-.58,stone)
    block(0,18.76,20.56,20.89,.26,-.1,copper)
    wall(-2.16,-54.12)
    roof(0,21.68,0,18.2,21.05,3.66)
    wall(5.96,-45,-PI/2)
    gallery(0,17.25,4,15.08,3.36,stone,true,open)
    wall(8.56,-19.98,-PI/2)
    gallery(0,15.46,4,15.86,3.1,stone,true)
    for(let i=0;i<6;i++)block(0,16.3,2.32+i*.192,2.512+i*.192,2.8-i*.44,-.64,plinth)
    for(const s of [-1,1]){
      block(8.13*s,.52,2.19,3.89,2.81,-.6,stone)
      block(8.13*s,.62,3.85,3.99,2.91,-.6,light)
    }
    // Panelled gable facing Rautatientori, at the end of the transverse hall.
    wall(8.59,-20.25,-PI/2)
    for(let j=0;j<18;j++){
      const a=j*PI/18,b=(j+1)*PI/18
      const x=7.8*cos(a),X=7.8*cos(b),h=15.95+4.42*sin(a),H=15.95+4.42*sin(b)
      face(slate,[x,15.95,0],[X,15.95,0],[X,H,0],[x,h,0])
      face(seam,[x,h,.086],[X,H,.086],[X,H-.16,.086],[x,h-.16,.086])
    }
    for(let i=-6;i<=6;i++){
      const h=15.96+4.17*Math.sqrt(1-(i/7.2)**2)
      block(i*1.04,.082,15.93,h,.079,-.04,0x7d8791)
    }
  }
  return {roof,gallery,platforms,west,east,hotel,hotelEntrance,windowBay}
}
