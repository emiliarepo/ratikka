import {Color,SRGBColorSpace} from 'three'
import type {Node,TextureNode} from 'three/webgpu'
import {If,abs,clamp,floor,fract,luminance,max,min,mix,mod,select,sin,smoothstep,step,texture,vec2,vec3,vec4,float} from 'three/tsl'
import {drawnPicture} from '../../../render/drawn.js'
import {initialLevel} from '../../../render/levels.js'
import {speck} from '../../../render/gpu/grain.js'
import {daylightAt} from '../glass.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>

/** What a shop sells, in the order of the drawings. */
export const TRADES=['cafe','clothes','food','books','flowers','salon','pub','pharmacy','glasses'] as const
export type Trade=typeof TRADES[number]
/** Houses without a mapped shop pick from this many of the first trades. */
export const COMMON=8
/** The drawings stand in rows of four. The people in the shops have the last row, and phones do without them. */
const PEOPLED=!initialLevel.compact
const ROWS=Math.ceil(TRADES.length/4)+(PEOPLED?1:0)
const KINDS:Readonly<Record<string,Trade>>={
  cafe:'cafe',bakery:'cafe',fast_food:'cafe',kiosk:'cafe',ice_cream:'cafe',restaurant:'pub',pub:'pub',bar:'pub',casino:'pub',
  supermarket:'food',convenience:'food',kitchen:'food',greengrocer:'food',
  florist:'flowers',hairdresser:'salon',beauty:'salon',pet_grooming:'salon',massage:'salon',tattoo:'salon',nails:'salon',
  pharmacy:'pharmacy',optician:'glasses',nutrition_supplements:'pharmacy',
  books:'books',music:'books',craft:'books',second_hand:'clothes',clothes:'clothes',shoes:'clothes',party:'clothes'
}
/** The trade of a mapped shop. One of an unknown kind sells clothes or books. */
export const tradeOf=(kind:string,seed=0)=>TRADES.indexOf(KINDS[kind]??(seed%2?'books':'clothes'))

/** The wall of each trade, and a second paint that a shop may have over it. */
const WALLS:readonly (readonly [number,number,number])[]=[[.52,.43,.32],[.66,.60,.53],[.62,.66,.58],[.52,.43,.32],[.38,.47,.36],[.66,.60,.53],[.175,.115,.075],[.74,.79,.77],[.27,.36,.40]]
const SECOND:readonly (readonly [number,number,number])[]=[[.16,.27,.25],[.55,.30,.20],[.60,.45,.20],[.22,.29,.40],[.70,.67,.60],[.45,.24,.26]]
/** How much of the second paint covers the first. Chemists and grocers keep their white. */
const OVER=[.62,.5,.12,.6,.45,.55,.4,.06,.5]
const COLD=[.64,.83,.88] as const,WARM=[1.16,.94,.73] as const
/** The paint on the walls of a shop, the same as in its shader. `chance` runs from 0 to 1. */
export function wallOf(trade:number,chance:number){
  const second=SECOND[Math.floor(chance*11%1*SECOND.length)],over=OVER[trade]
  const [r,g,b]=WALLS[trade].map((v,i)=>v*(COLD[i]+(WARM[i]-COLD[i])*chance)*(1-over)+second[i]*over)
  return new Color(r,g,b)
}

/** A drawing is this many metres wide and high, and stands on the floor. */
const DRAWN=2.5
/** The way into a shop window, by trade: things that stand there, on nothing. */
function paint(c:CanvasRenderingContext2D,house=false){
  let state=1
  const rand=()=>((state=Math.imul(state,48271)%2147483647)&65535)/65536
  const pick=(...list:string[])=>list[Math.floor(rand()*list.length)]
  /** Lamps above and to the left give every solid thing a light and a dark side. */
  const round=(over:CanvasGradient,ink:string,fill:()=>void)=>{
    c.fillStyle=ink
    fill()
    if(ink.length>7)return
    over.addColorStop(0,'#ffffff30')
    over.addColorStop(.38,'#ffffff00')
    over.addColorStop(.55,'#00000000')
    over.addColorStop(1,'#00000078')
    c.fillStyle=over
    fill()
  }
  const rect=(x:number,y:number,w:number,h:number,ink:string)=>
    round(w>h?c.createLinearGradient(x,y,x,y+h):c.createLinearGradient(x,y,x+w,y),ink,()=>c.fillRect(x,y,w,h))
  const oval=(x:number,y:number,rx:number,ry:number)=>{c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fill()}
  const disc=(x:number,y:number,rx:number,ink:string,ry=rx)=>{
    const r=Math.max(rx,ry)
    round(c.createRadialGradient(x-rx*.3,y-ry*.4,0,x,y,r),ink,()=>oval(x,y,rx,ry))
  }
  const bulb=(x:number,y:number,rx:number,ink:string,ry:number)=>{c.fillStyle=ink;oval(x,y,rx,ry)}
  const shape=(ink:string,...points:[number,number][])=>{
    const across=points.map(([x])=>x),left=Math.min(...across)
    round(c.createLinearGradient(left,0,Math.max(left+1,...across),0),ink,()=>{
      c.beginPath()
      points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y))
      c.fill()
    })
  }
  const wood='#8a5a35',dark='#2b2522',steel='#8b9396',cream='#efe2c4',leaf='#4c7a45'
  // One metre is 102 pixels, and the floor is at the bottom.
  const table=(x:number,cloth?:string)=>{
    rect(x-3,184,6,68,dark)
    disc(x,252,17,dark,3)
    if(cloth){
      shape(cloth,[x-36,181],[x+36,181],[x+40,214],[x-40,214])
      disc(x,181,36,cream,5)
    }else disc(x,181,35,wood,5)
  }
  const chair=(x:number,way:number,ink:string)=>{
    rect(x-13,205,26,5,ink)
    for(const s of [-11,9])rect(x+s,208,3,44,ink)
    rect(x+way*12-2,160,4,48,ink)
    c.strokeStyle=ink
    c.lineWidth=3
    c.beginPath()
    c.arc(x+way*5,164,9,Math.PI,0)
    c.stroke()
  }
  const lampOver=(x:number,y:number,ink:string)=>{
    rect(x-.7,0,1.4,y,dark)
    shape(ink,[x-5,y],[x+5,y],[x+16,y+14],[x-16,y+14])
    bulb(x,y+14,7,'#fff6cf',4)
  }
  const plant=(x:number,y:number,r:number,...blooms:string[])=>{
    for(let i=0;i<34;i++){
      const a=rand()*Math.PI*2,d=Math.sqrt(rand())*r
      disc(x+Math.cos(a)*d,y+Math.sin(a)*d*.9,3.4+rand()*2.6,i%3||!blooms.length?pick(leaf,'#36603a','#6c9656'):pick(...blooms))
    }
  }
  const bottle=(x:number,y:number,ink:string)=>{rect(x-3,y-17,6,17,ink);rect(x-1.3,y-25,2.6,9,ink);rect(x-3,y-11,6,6,cream)}
  const head=(x:number,y:number,hair:string,skin:string)=>{
    disc(x,y-4,10,hair,11)
    disc(x-1,y+1,8,skin,10)
    shape(hair,[x-10,y-4],[x-6,y-13],[x+6,y-13],[x+10,y-3],[x+4,y-7],[x-5,y-7])
  }
  /** Somebody 1.7 m tall, perhaps in an apron. */
  const standing=(x:number,coat:string,hair:string,skin:string,apron?:string)=>{
    shape('#2b2f38',[x-13,164],[x+13,164],[x+11,249],[x+3,249],[x,186],[x-4,249],[x-12,249])
    for(const s of [-8,8])disc(x+s,250,7,'#1d1a19',3)
    rect(x-4,102,8,12,skin)
    shape(coat,[x-8,110],[x+8,110],[x+19,117],[x+17,176],[x-17,176],[x-19,117])
    for(const s of [-1,1]){
      shape(coat,[x+s*13,116],[x+s*20,118],[x+s*25,164],[x+s*18,165])
      disc(x+s*21,168,3.6,skin,4.5)
    }
    if(apron)shape(apron,[x-9,126],[x+9,126],[x+14,150],[x+13,206],[x-13,206],[x-14,150])
    head(x,93,hair,skin)
  }
  /** Somebody on a chair, who looks to the right for 1 and to the left for -1. */
  const seated=(x:number,way:number,coat:string,hair:string,skin:string)=>{
    chair(x-way*6,-way,dark)
    shape('#2b2f38',[x-way*12,194],[x+way*34,194],[x+way*37,202],[x+way*36,249],[x+way*27,249],[x+way*26,208],[x-way*12,208])
    disc(x+way*36,250,9,'#1d1a19',3)
    rect(x-4,134,8,12,skin)
    shape(coat,[x-10,143],[x+8,142],[x+14,160],[x+13,205],[x-13,205],[x-15,160])
    shape(coat,[x+way*4,150],[x+way*11,152],[x+way*22,172],[x+way*42,173],[x+way*42,180],[x+way*17,181])
    disc(x+way*45,176,4,skin,3.4)
    head(x+way*3,125,hair,skin)
  }
  if(house){
    // Twelve rooms. The top half of the sheet holds the far walls, the
    // bottom half the furniture and things standing on the window ledge.
    for(let i=0;i<24;i++){
      const kind=i%12,pair=Math.floor(kind/2),other=kind%2
      c.save()
      c.translate(i%4*256,Math.floor(i/4)*256)
      c.beginPath()
      c.rect(0,0,256,256)
      c.clip()
      if(i<12){
        // Ivory plaster is common. Painted accent walls, side doors
        // and broad patches of shade still read across the street.
        const plaster=['#fffaf0','#94b1bb','#efeae1','#d3ac83','#fcfaf2','#8da298',
          '#84919b','#bdad93','#e3ded2','#b77d69','#efece7','#b8c2cb']
        const x=other?76:173
        const light=c.createRadialGradient(x,97,8,x,97,189)
        light.addColorStop(0,plaster[kind])
        light.addColorStop(.58,plaster[kind])
        light.addColorStop(1,'#394047')
        c.fillStyle=light
        c.fillRect(0,0,256,256)
        rect(0,0,256,27,'#403e39')
        rect(0,197,256,59,'#5b4538')
        rect(0,194,256,4,dark)
        if(pair===3){
          // Stair stringer, landing and iron balusters.
          for(let j=0;j<13;j++){
            const x=j*21,y=213-j*12
            rect(x,y,22,44,'#4e433d')
            rect(x,y,22,3,cream)
            rect(x+7,y-56,2,57,dark)
          }
          shape(dark,[0,159],[256,13],[256,19],[0,165])
        }else{
          if(kind===1||kind===8||kind===10){
            // Shelves occupy a whole wall, or just one side of it.
            const left=kind===8?132:8,right=kind===1?238:left+115
            rect(left,46,right-left,150,dark)
            for(let y=81;y<194;y+=36){
              for(let j=left+4;j<right-9;j+=10){
                const h=13+rand()*19
                rect(j,y-h,9,h,pick('#827157','#425556','#b15b3b','#bcab8c','#594333'))
                rect(j+1,y-6,7,2,cream)
              }
              rect(left,y,right-left,4,wood)
            }
          }else if(kind===2||kind===9){
            // An open doorway into an unlit hall, with a bright jamb.
            const left=kind===2?24:147
            rect(left,39,89,158,cream)
            rect(left+6,45,77,152,'#303a3e')
            rect(left+9,53,51,144,'#4e585a')
            rect(left+14,60,41,131,'#424a50')
          }else if(kind===3||kind===4||kind===11){
            const left=kind===3?39:73,w=kind===11?67:142
            rect(left,57,w,81,dark)
            rect(left+4,61,w-8,73,cream)
            if(kind===4){
              rect(left+11,68,w-22,59,'#638994')
              shape('#314546',[84,104],[112,83],[147,106],[181,92],[204,104],[204,127],[84,127])
            }else if(kind===3){
              disc(left+37,87,20,'#b85940')
              rect(left+14,110,114,15,'#2f525e')
            }else{
              rect(left+10,68,22,57,'#ad5938')
              rect(left+34,68,23,57,'#28444d')
            }
          }
          if(kind===0||kind===5||kind===10){
            const left=kind===10?132:25
            rect(left,146,112,51,wood)
            rect(left,143,112,4,cream)
            for(let j=0;j<3;j++)rect(left+8+j*35,151,28,40,'#b08155')
          }
          if(kind%3!==1)lampOver(x,kind===5?87:49,other?'#894f37':'#3b4545')
        }
      }else{
        if(pair===0){
          // A monitor, its stand, a desk lamp and a bent plywood chair.
          rect(86,128,63,41,'#20272b')
          rect(89,131,57,34,other?'#557482':'#303d45')
          rect(114,168,6,12,dark)
          rect(101,178,31,3,dark)
          rect(185,126,3,53,steel)
          shape('#a65736',[160,135],[176,116],[188,122],[186,140])
          bulb(173,138,11,'#ffecb3',3)
          rect(51,181,165,8,wood)
          for(const x of [57,206])rect(x,189,6,67,dark)
          chair(96,1,dark)
          rect(73,154,45,33,'#49362e')
        }else if(pair===1){
          for(let j=0;j<(other?5:12);j++)rect(j*8,0,8,256,j%2?'#87958c':'#b9c5b9')
          if(other)shape('#764a3f',[185,0],[256,0],[256,256],[164,256],[198,133])
          rect(52,208,156,7,wood)
          rect(77,139,4,69,dark)
          shape('#cca05e',[62,118],[95,118],[110,153],[47,153])
          bulb(78,153,29,'#ffe7b3',3)
          rect(71,215,5,41,dark)
          rect(188,215,5,41,dark)
        }else if(kind===4){
          for(let j=0;j<2;j++){
            const x=56+35*j,y=144+j*4
            rect(x,y,31,43,j?'#cec9b7':'#e7deca')
            rect(x+10,y-2,11,4,'#b29975')
          }
        }else if(kind===5){
          for(const x of [18,128]){
            rect(x,139,106,116,'#b7b9b1')
            rect(x+4,143,98,19,cream)
            disc(x+88,152,6,steel)
            disc(x+53,205,40,dark)
            disc(x+53,205,32,'#53656a')
            disc(x+53,214,24,'#8e9ca1',12)
          }
          rect(13,134,226,6,wood)
          for(let j=0;j<4;j++)rect(37,126-j*8,59,7,j%2?'#86a5a3':cream)
        }else if(kind===7){
          rect(15,86,109,91,'#29393e')
          for(let row=0;row<5;row++)for(const x of [18,70]){
            const y=90+row*17
            rect(x,y,50,15,'#83918c')
            rect(x+4,y+3,42,3,dark)
            rect(x+6,y+9,15,4,cream)
          }
        }else if(kind===8){
          for(const x of [67,185]){
            disc(x,109,42,'#ad8452',58)
            disc(x,109,38,'#91afb2',54)
            rect(x-49,163,98,6,wood)
            for(let j=0;j<4;j++)bottle(x+7+j*10,163,pick('#87392a',cream,'#3b6065'))
            rect(x-4,212,8,43,steel)
            disc(x,250,27,steel,5)
            rect(x-30,180,60,35,dark)
            disc(x,213,34,dark,8)
          }
        }else if(kind===9){
          for(const x of [52,191]){
            chair(x,1,wood)
            rect(x-26,146,52,40,'#854134')
          }
          table(123)
          for(let j=0;j<4;j++)rect(100,175-j*6,39,5,j%2?cream:'#376761')
        }else if(kind===10){
          c.lineWidth=5
          c.strokeStyle=dark
          for(const x of [55,200]){
            c.beginPath()
            c.arc(x,203,44,0,Math.PI*2)
            c.stroke()
            disc(x,203,5,steel)
          }
          c.strokeStyle='#a44929'
          c.beginPath()
          c.moveTo(55,203)
          for(const [x,y] of [[99,149],[124,203],[55,203],[99,149],[178,142],[124,203],[178,142],[200,203]])c.lineTo(x,y)
          c.stroke()
          rect(85,143,32,7,dark)
          rect(173,117,6,29,dark)
          rect(160,113,36,6,dark)
        }else if(kind===11){
          for(let j=0;j<32;j++)rect(j*8,0,8,256,j%2?'#936858':'#c69778')
          rect(125,0,5,256,'#ffe0ae')
        }
        if(other&&kind<6){
          const end=pair===2?60:108
          for(let y=0;y<end;y+=7){
            rect(0,y,256,5,'#c4b8a0')
            rect(0,y+5,256,1,'#5c564e')
          }
          rect(204,0,1,end+37,cream)
          disc(205,end+38,2,dark,5)
        }
        const x=pair===1?157:kind===0?47:198,y=pair===1?208:247
        if(kind===2||kind===0||kind===6){
          c.translate(x,y)
          const scale=kind===2?.86:kind===0?.67:1
          c.scale(scale,scale)
          c.translate(-x,-y)
          shape('#9c5334',[x-20,y-33],[x+20,y-33],[x+15,y],[x-15,y])
          rect(x-22,y-36,44,7,'#bf714a')
          rect(x-2,y-87,4,52,'#394d33')
          plant(x,y-86,31)
          plant(x+13,y-56,19)
          plant(x-15,y-60,15)
        }
      }
      c.restore()
    }
    return
  }
  const goods:readonly (()=>void)[]=[
    ()=>{
      for(const [x,cup] of [[66,'#d9e6e2'],[190,'#e7c6a7']] as const){
        chair(x-46,-1,wood)
        chair(x+46,1,wood)
        table(x)
        disc(x-12,178,6,'#fff',2)
        rect(x-16,170,8,7,cup)
        disc(x+13,178,8,'#fff',2)
        disc(x+13,174,6,'#b9763a',3.5)
        lampOver(x,64,x<99?'#b5492f':'#d9a441')
      }
      plant(128,232,15)
      rect(119,240,18,12,'#a8623f')
    },
    ()=>{
      const figure=(x:number,coat:string,legs:string,long:number)=>{
        disc(x,72,8,cream,10)
        rect(x-3,81,6,8,cream)
        shape(coat,[x-19,94],[x-7,88],[x+7,88],[x+19,94],[x+22,146],[x+15,146],[x+15,long],[x-15,long],[x-15,146],[x-22,146])
        rect(x-1,94,2,long-94,'#00000055')
        rect(x-15,128,30,4,'#00000066')
        rect(x-12,long,10,236-long,legs)
        rect(x+2,long,10,236-long,legs)
        disc(x,250,22,'#d8d4cc',3)
        rect(x-1.5,232,3,18,steel)
      }
      figure(44,'#b4452f','#20293b',178)
      figure(98,'#d7b26a','#4b3a30',196)
      rect(146,104,102,3,steel)
      for(const x of [148,244])rect(x,104,3,148,steel)
      for(let i=0;i<11;i++){
        const x=153+i*8.3,ink=pick('#23405e','#8d2f3a','#e6dcc8','#3e5b46','#b98b4a','#5a4a69','#1f2226')
        shape(ink,[x-4,113],[x+4,113],[x+7,122],[x+7,176+(i*29)%27],[x-5,176+(i*29)%27],[x-5,122])
      }
    },
    ()=>{
      for(let r=0;r<3;r++)for(let k=0;k<4;k++){
        const x=10+k*62,y=226-r*36-(k%2)*3,ink=pick('#d2502c','#e6a52b','#7fa03a','#c8332f','#e8d26a','#6b3f6d')
        rect(x,y,54,25,wood)
        rect(x,y+8,54,2,'#6b4426')
        for(let j=0;j<16;j++)disc(x+5+(j%8)*6.3,y-1-Math.floor(j/8)*5+(j%3),4,ink)
      }
      rect(8,86,240,13,'#2e6b46')
      for(let i=0;i<9;i++)rect(16+i*26,89,17,7,cream)
    },
    ()=>{
      for(const [y,n] of [[122,26],[166,24],[210,25]] as const){
        rect(14,y,228,4,wood)
        let x=18
        for(let i=0;i<n&&x<232;i++){
          const w=5+rand()*6,h=22+rand()*14,ink=pick('#a93f2c','#214e5f','#d5b25e','#e9dfc9','#5b7350','#2f2c3a','#c9793e','#7b3b55')
          rect(x,y-h,w-.8,h,ink)
          rect(x,y-h*.75,w-.8,2.4,'#ffffff88')
          x+=w
        }
      }
      for(const x of [14,238])rect(x,84,4,168,wood)
      for(let i=0;i<4;i++)rect(96+i*3,244-i*7,58-i*7,6,pick('#a93f2c','#214e5f','#d5b25e'))
    },
    ()=>{
      for(let k=0;k<6;k++){
        const x=22+k*42,y=k%2?206:222
        plant(x,y-24,19,...[['#e4536a','#f4a3b2'],['#f2c53d','#f7e9a0'],['#fff','#e7e2f5'],['#8a5bb0','#c8a4dd'],['#e8743b','#f5b98f'],['#c92f3f','#fff']][k])
        shape('#9aa5a5',[x-13,y-10],[x+13,y-10],[x+9,y+30],[x-9,y+30])
      }
      for(const x of [52,128,206]){
        rect(x-.6,0,1.2,60,dark)
        plant(x,76,17)
      }
    },
    ()=>{
      for(const x of [62,188]){
        disc(x,112,34,'#c69a55',44)
        disc(x,112,31,'#b9cdd2',41)
        shape('#dbe7ea',[x-16,142],[x-3,78],[x+9,78],[x-4,146])
        rect(x-42,166,84,5,cream)
        for(let i=0;i<5;i++)rect(x-34+i*9,154-(i%2)*4,5,12+(i%2)*4,pick('#e0a6b2','#6aa3a0','#e9c56a','#fff'))
        rect(x-17,196,34,26,'#2a2c30')
        rect(x+11,168,8,40,'#2a2c30')
        rect(x-2.5,222,5,24,steel)
        disc(x,248,17,steel,3.4)
      }
    },
    ()=>{
      for(const x of [58,194]){
        chair(x-48,-1,dark)
        chair(x+48,1,dark)
        table(x,'#8d2b2b')
        bottle(x-12,180,'#274a33')
        for(const s of [2,16]){
          disc(x+s,168,4,'#e9f1f0cc',5)
          rect(x+s-.6,172,1.2,8,'#e9f1f0')
        }
        bulb(x+27,174,3,'#ffd98a',5)
        lampOver(x,78,'#22513f')
      }
    },
    ()=>{
      for(const y of [112,150,188,226]){
        rect(20,y,216,3,'#f4f7f5')
        for(let i=0;i<13;i++){
          const h=13+(i*7+y)%13,ink=pick('#4f9d86','#e9eef0','#5b8dbb','#e7b7a0','#cfe3da')
          rect(25+i*16,y-h,12,h,ink)
          rect(25+i*16,y-h*.55,12,3,'#ffffffcc')
        }
      }
      for(const x of [17,235])rect(x,84,3,168,'#dfe6e4')
      rect(120,34,16,44,'#1f9d68')
      rect(106,48,44,16,'#1f9d68')
    },
    ()=>{
      const pair=(x:number,y:number,ink:string,size=1)=>{
        c.strokeStyle=ink
        c.lineWidth=2.4*size
        for(const s of [-1,1]){
          disc(x+s*7*size,y,5.4*size,'#dcebf0aa',4.4*size)
          c.beginPath()
          c.ellipse(x+s*7*size,y,5.4*size,4.4*size,0,0,Math.PI*2)
          c.stroke()
          c.beginPath()
          c.moveTo(x+s*12*size,y-1)
          c.lineTo(x+s*14*size,y-4*size)
          c.stroke()
        }
        rect(x-2*size,y-2*size,4*size,2*size,ink)
      }
      for(const y of [118,150,182,214]){
        rect(16,y,146,3,'#f6f3ea')
        for(let i=0;i<4;i++)pair(35+i*36,y-6,pick('#20242a','#7a3b1f','#254a6b','#9b2f3a','#b08a3c'))
      }
      for(const x of [13,162])rect(x,92,3,160,'#c9c4b8')
      // The chart for testing eyes, over a small table with a mirror.
      rect(182,56,54,84,'#fbfaf4')
      const row=['E','F P','T O Z','L P E D']
      c.fillStyle='#1c1f22'
      c.textAlign='center'
      row.forEach((letters,i)=>{
        c.font=`bold ${[26,17,12,9][i]}px sans-serif`
        c.fillText(letters,209,[82,102,117,130][i])
      })
      rect(182,206,54,5,wood)
      for(const x of [185,230])rect(x,211,3,41,dark)
      disc(209,180,15,steel,19)
      disc(209,180,13,'#cfe0e6',17)
      rect(207,198,4,8,steel)
    },
    // The rest of the third row holds other displays of the first three trades.
    ()=>{
      lampOver(96,46,'#416c61')
      // Bakery case with sloping glass and two rows of rolls, low enough to see who stands behind it.
      c.translate(0,26)
      rect(16,177,192,75,wood)
      rect(16,114,192,64,'#94b7bbaa')
      for(const y of [145,174]){
        rect(16,y,192,4,cream)
        for(let x=32;x<200;x+=28){
          disc(x,y-7,12,pick('#b36b32','#e6ac58','#deb879'),7)
          for(const d of [-4,1,6])rect(x+d,y-11,2,6,cream)
        }
      }
      for(const x of [16,204])rect(x,111,4,67,steel)
      rect(13,110,198,5,dark)
      rect(12,178,200,7,dark)
      for(let x=25;x<206;x+=12)rect(x,186,3,65,'#593e2e')
      plant(218,129,24)
      rect(208,144,20,108,'#704125')
    },
    ()=>{
      // A rail of coats with shoes displayed underneath.
      for(const x of [26,226])rect(x,68,5,184,dark)
      rect(26,68,205,5,steel)
      for(let x=45;x<222;x+=22){
        rect(x,72,2,14,steel)
        const coat=pick('#274656','#b78555','#964738','#dbcfb3'),hem=151+rand()*39
        shape(coat,[x-13,92],[x,83],[x+13,92],[x+10,hem],[x-11,hem])
        rect(x-9,94,4,hem-94,'#171b2544')
        disc(x,211,12,dark,5)
      }
      rect(25,216,205,6,wood)
    },
    ()=>{
      // A low produce stand and a tall potted plant.
      rect(34,176,154,76,'#523723')
      for(const y of [151,183,215]){
        for(let i=0;i<16;i++)disc(45+i*9,y-rand()*12,7,pick('#c55231','#d9aa41','#87ad4e'))
        rect(31,y,160,20,wood)
        rect(38,y+7,146,4,dark)
      }
      rect(205,196,31,56,'#9b5736')
      rect(219,110,4,89,wood)
      plant(214,124,33)
      plant(220,162,20)
    },
    // The people. Two at a table.
    ()=>{
      seated(62,1,'#39465a','#3c2a1e','#d9a88a')
      seated(194,-1,'#8a4b3a','#b48a55','#e6bfa3')
      table(128)
      for(const x of [112,146]){
        disc(x,180,7,'#ffffff',2)
        rect(x-4,172,8,7,cream)
      }
    },
    // The one behind the counter, and one who pays.
    ()=>{
      standing(92,'#2f4a43','#2a211c','#dcae90',cream)
      rect(28,170,148,82,wood)
      rect(22,164,160,7,dark)
      rect(118,140,34,20,'#2a2d31')
      rect(131,159,8,6,dark)
      standing(208,'#6d6a62','#8c6a45','#e2b89c')
      rect(219,170,15,24,'#b8a27a')
    },
    // One looks through the coats.
    ()=>{
      rect(20,100,136,3,steel)
      for(const x of [22,152])rect(x,100,3,152,steel)
      for(let i=0;i<12;i++){
        const x=30+i*10.4,hem=170+(i*31)%26
        shape(pick('#2b3f55','#7d3a3c','#cfc4ae','#4a5b46','#a37f4c','#2a2b2f'),[x-4,108],[x+4,108],[x+7,117],[x+7,hem],[x-5,hem],[x-5,117])
      }
      standing(184,'#a5563c','#4a3222','#deb095')
    },
    // A haircut.
    ()=>{
      rect(119,226,6,20,steel)
      disc(122,249,20,steel,4)
      rect(98,196,48,30,'#2a2c30')
      shape('#31586a',[106,146],[138,146],[156,214],[90,214])
      rect(118,136,8,11,'#e2b89c')
      head(122,125,'#8a5a34','#e2b89c')
      standing(176,'#26282c','#c79a5b','#e6c0a6')
      shape('#26282c',[156,116],[164,124],[142,140],[136,132])
      disc(137,133,4,'#e6c0a6')
    }
  ].slice(0,ROWS*4)
  c.clearRect(0,0,1024,ROWS*256)
  goods.forEach((draw,i)=>{
    c.save()
    c.translate(i%4*256,Math.floor(i/4)*256)
    c.beginPath()
    c.rect(2,2,252,252)
    c.clip()
    draw()
    c.restore()
  })
}

let sheet:TextureNode|undefined
function goodsSheet(){
  if(sheet)return sheet
  const scale=initialLevel.compact?.5:1
  const map=drawnPicture(1024*scale,ROWS*256*scale,c=>{
    c.scale(scale,scale)
    paint(c)
  })
  map.colorSpace=SRGBColorSpace
  map.anisotropy=4
  return sheet=texture(map)
}

/** What a look into a room meets: how much of the light of the street it gives back, and its own light by the lamps there. */
export interface Seen {day:V3;lamps:V3}
export interface Shop {
  /** Where the look goes through the glass, in metres from the left wall and the floor. */
  at:V2
  width:F
  height:F
  /** How far that place moves for each metre into the room. */
  slope:V2
  trade:F
  /** From 0 to 1, for what differs between two shops of one trade. */
  seed:F
  /** Metres to a pixel at the glass. */
  pixel:F
  /** Whether it is open now, and so has people in it. */
  open:Node<'bool'>
  /** Seconds, for whoever moves in there. */
  time:F
}
/** The drawings of people follow three rows of goods. */
const TABLE=12,COATS=14
/** How far people have moved at a place in their drawing, as a share of it. Their feet, the table and the goods stay.
 * Each of the two leans one way for a while and then the other, and moves the head more often. */
export function stir(cell:V2,who:F,own:F,time:F):V2{
  const right=smoothstep(.5,.6,cell.x).toVar(),sits=who.lessThan(TABLE+.5)
  const held=(rate:F,late:F)=>smoothstep(-.4,.4,sin(time.mul(rate).add(late))).mul(2).sub(1)
  const lean=held(own.mul(.13).add(right.mul(.09)).add(.37),own.mul(29).add(right.mul(2.3)))
  const turn=held(own.mul(.2).add(right.mul(-.17)).add(.93),own.mul(47).add(right.mul(4)))
  // They bend above the table or the counter. Coats, and whoever has a haircut, stay where they are.
  const waist=smoothstep(select(sits,.24,.44),select(sits,.5,.62),cell.y),head=smoothstep(select(sits,.45,.57),select(sits,.49,.61),cell.y)
  const moves=max(right,step(who,COATS-.5))
  return vec2(lean.mul(waist).mul(.034).add(turn.mul(head).mul(.011)),turn.mul(head).mul(.006)).mul(moves)
}
/**
 * The room behind a shop window, without any geometry. The look meets a floor, a
 * ceiling or one of three walls, and passes two rows of goods on its way.
 */
export function shopRoom({at,width,height,slope,trade,seed,pixel,open,time}:Shop):Seen{
  const {x,y}=slope,go=(s:F)=>select(abs(s).lessThan(.0001),float(.0001),s)
  const deep=seed.mul(1.7).add(2.7).toVar()
  const side=max(0,select(x.greaterThan(0),width,0).sub(at.x).div(go(x))).toVar()
  const flat=max(0,select(y.greaterThan(0),height,0).sub(at.y).div(go(y))).toVar()
  const z=min(deep,min(side,flat)).toVar(),hit=at.add(slope.mul(z)).toVar(),wide=pixel.mul(z.mul(.35).add(1)).toVar()
  const is=(i:number)=>trade.equal(i)
  // The wall of each trade.
  const pick=<const V extends readonly (readonly [number,number,number])[]>(list:V,at:F)=>list.slice(1).reduce<V3>((out,rgb,i)=>select(at.equal(i+1),vec3(...rgb),out),vec3(...list[0]))
  const over=OVER.slice(1).reduce<F>((out,share,i)=>select(is(i+1),share,out),float(OVER[0]))
  const wall=mix(pick(WALLS,trade).mul(mix(vec3(...COLD),vec3(...WARM),seed)),pick(SECOND,floor(fract(seed.mul(11)).mul(SECOND.length))),over).toVar()
  const colour=wall.toVar()
  If(z.equal(flat),()=>{
    // Boards below, plaster and lamps above.
    const across=vec2(hit.x,z)
    const board=speck(vec2(floor(across.x.mul(7)),floor(across.y.mul(.8).add(floor(across.x.mul(7)).mul(.37))))).sub(.5).mul(one(wide.mul(7)))
    const boards=mix(vec3(.27,.165,.09),vec3(.34,.33,.31),step(.5,fract(seed.mul(7)))).mul(board.mul(.5).add(1))
    const spot=vec2(fract(across.x.div(1.3)).sub(.5).mul(1.3),z.sub(1.4))
    const bulb=smoothstep(.13,.07,spot.length())
    colour.assign(select(y.lessThan(0),boards,vec3(.72,.70,.66).add(vec3(5,4.3,3.1).mul(bulb))))
  }).Else(()=>{
    const alongWall=select(z.equal(deep),hit.x,z).toVar()
    // Shelves, or clothes on a rail, or a counter below a board with the menu.
    const row=hit.y.mul(2.4).toVar(),run=alongWall.mul(select(is(1),11,8)).toVar(),fine=one(wide.mul(11)).toVar()
    const own=speck(vec2(floor(run),floor(row).add(trade.mul(17)))).toVar(),tone=speck(vec2(floor(run).add(61),floor(row).add(trade.mul(17)))).toVar()
    const paintOf=mix(mix(vec3(.50,.13,.08),vec3(.09,.20,.27),step(.35,own)),mix(vec3(.62,.44,.17),vec3(.60,.57,.49),step(.55,tone)),step(.62,own))
    const tint=mix(paintOf,mix(vec3(.18,.34,.14),vec3(.55,.18,.25),step(.7,tone)),select(is(4),.85,0)).toVar()
    // Cups, jars and bottles stand where others have books and boxes.
    tint.assign(mix(tint,mix(vec3(.47,.43,.36),vec3(.17,.12,.075),step(.6,own)),select(is(0).or(is(6)),.86,0)))
    const tall=fract(row).lessThan(own.mul(.35).add(.5)),gap=smoothstep(.02,.14,fract(run))
    const stocked=hit.y.greaterThan(.35).and(hit.y.lessThan(2.1)).and(tall)
    const things=mix(wall,mix(wall.mul(.75).add(tint.mul(.25)),tint,fine),select(stocked,gap.mul(.92),0)).toVar()
    things.mulAssign(float(1).sub(smoothstep(.1,.02,fract(row)).mul(.4).mul(fine)))
    If(is(0).or(is(5)).or(is(6)),()=>{
      // One menu over the counter per room, with a timber cupboard beside it.
      const centre=select(z.equal(deep),width,deep).mul(seed.mul(.46).add(.27)),along=alongWall.sub(centre)
      const board=hit.y.greaterThan(1.39).and(hit.y.lessThan(2.24)).and(abs(along).lessThan(.94))
      const words=step(.62,fract(hit.y.mul(13))).mul(step(.4,speck(vec2(floor(alongWall.mul(23)),floor(hit.y.mul(13)))))).mul(step(.07,fract(hit.y.mul(13).div(4)).sub(.2))).mul(one(wide.mul(18)))
      const panel=mix(vec3(.035,.05,.045),vec3(.62,.60,.52),words.mul(.42))
      const mirror=mix(vec3(.19,.28,.3),vec3(.64,.71,.72),smoothstep(-.75,.65,along.add(hit.y).sub(1.8)))
      const shelves=abs(along).greaterThan(1.27).and(hit.y.lessThan(2.42))
      things.assign(select(board,select(is(5),mirror,panel),select(shelves,things.mul(.72),wall)))
      things.assign(select(hit.y.lessThan(1.06),mix(vec3(.20,.105,.055),vec3(.55,.50,.42),step(1,hit.y)),things))
    }).ElseIf(is(1),()=>{
      const hung=hit.y.greaterThan(speck(vec2(floor(run),5)).mul(.35).add(.62)).and(hit.y.lessThan(1.62))
      const folds=sin(run.mul(6.28)).mul(.16).mul(fine).add(.92)
      things.assign(select(hung,mix(wall.mul(.55),tint,fine.mul(.7).add(.3)).mul(folds),wall))
      things.assign(select(abs(hit.y.sub(1.65)).lessThan(max(.014,wide.mul(.5))),vec3(.10),things))
    })
    // The glasses stand before a plain wall.
    colour.assign(select(is(8),wall,things))
  })
  // Lamps in a row along the window, 1.4 m inside.
  const pool=(p:V2,far:F|number)=>{
    const away=fract(p.x.div(1.3)).sub(.5).mul(1.3),down=height.sub(p.y),back=(typeof far==='number'?float(far):far).sub(1.4)
    return float(1.05).div(away.mul(away).mul(.5).add(back.mul(back).mul(.33)).add(down.mul(down).mul(.16)).add(1))
  }
  // Shade the inside corners and the junction between the floor and wall.
  const edge=min(min(hit.x,width.sub(hit.x)),min(hit.y,height.sub(hit.y)))
  const corner=select(z.equal(deep),edge,min(deep.sub(z),select(z.equal(flat),min(hit.x,width.sub(hit.x)),min(hit.y,height.sub(hit.y)))))
  colour.mulAssign(smoothstep(0,.42,corner).mul(.52).add(.48))
  const day=min(colour,1).mul(daylightAt(z)).toVar(),lamps=colour.mul(pool(hit,z).add(.055)).toVar()
  const shows=(far:number,shift:F,light:number)=>{
    const p=at.add(slope.mul(far)).toVar()
    If(float(far).lessThan(z).and(p.y.greaterThan(.01)).and(p.y.lessThan(DRAWN)),()=>{
      // Each bay keeps a single drawing, even when two panes look into it.
      const bay=p.x.div(DRAWN).add(shift).toVar(),index=floor(bay)
      const alternate=mod(index.add(floor(seed.mul(4))),2).equal(1)
      const kind=select(alternate.and(trade.lessThan(3)),trade.add(9),trade).toVar()
      // Behind the first row somebody sits, pays or chooses in every other bay or so, evenly spread.
      if(PEOPLED&&light===1){
        const who=select(is(0).or(is(6)),select(alternate,13,12),select(is(1),14,select(is(5),15,13)))
        kind.assign(select(open.and(fract(index.mul(.618034).add(seed.mul(7.3))).lessThan(.55)),who,kind))
      }
      const flip=fract(index.mul(.381966).add(seed)).lessThan(.5).and(is(8).not())
      const cell=vec2(select(flip,float(1).sub(fract(bay)),fract(bay)),p.y.div(DRAWN)).toVar()
      if(PEOPLED&&light===1)If(kind.greaterThan(TABLE-.5),()=>{cell.subAssign(stir(cell,kind,fract(index.mul(.7549).add(seed.mul(3.1))),time))})
      cell.assign(cell.clamp(.006,.994))
      const uv=vec2(mod(kind,4).add(cell.x).mul(.25),float(ROWS-1).sub(floor(kind.div(4))).add(cell.y).div(ROWS))
      const lod=pixel.mul((far*.35+1)/DRAWN)
      const thing=(goodsSheet().sample(uv) as unknown as TextureNode).grad(vec2(lod.mul(.25),0),vec2(0,lod.div(ROWS))) as unknown as Node<'vec4'>
      const seen=thing.toVar()
      // The drawings have the plain colours of paint in a box.
      seen.rgb.assign(mix(vec3(luminance(seen.rgb)),seen.rgb,.76))
      const there=clamp(seen.a.sub(.25).mul(2),0,1).toVar()
      day.assign(mix(day,seen.rgb.mul(daylightAt(far)),there))
      lamps.assign(mix(lamps,seen.rgb.mul(pool(p,far).mul(light).add(.12)),there))
    })
  }
  if(!initialLevel.compact)shows(1.75,seed.mul(3.7).add(.45),1)
  shows(.5,seed,1.35)
  return {day,lamps}
}
/** Whether a detail of this many to a pixel can still be seen. */
const one=(perPixel:F)=>float(1).sub(smoothstep(.25,.9,perPixel))

/** Step five places around twelve pictures, so the two offices cannot
 * repeat side by side. A papered window appears only in some houses. */
export function streetRoomKind(house:F,bay:F,business:Node<'bool'>){
  const n=mod(floor(house.mul(11.99)).add(bay.mul(5)),12).toVar()
  const use=select(business,select(n.equal(5),2,n),select(n.lessThan(2),n.add(10),n))
  return select(n.equal(4).and(house.greaterThan(.16)),select(business,0,9),use)
}

/** The same fraction lights the room on both sides of a detail change. */
export function roomLights(house:F,bay:F){
  return floor(fract(house.add(bay.div(3))).mul(3))
}

// Upstairs the same sheet supplies desks, bookcases and curtains.
export function upstairsKind(seed:F,office:Node<'bool'>){
  const pair=step(.5,seed)
  const home=select(seed.lessThan(.13),11,select(seed.greaterThan(.77),9,pair.add(2)))
  return select(office,pair,home)
}

/** The row seed changes by floor. Stepping three bays through ten
 * back walls visits each once, skipping the two stair landings. */
export function backWall(row:F,bay:F){
  const n=mod(floor(row.mul(9.99)).add(bay.mul(3)),10).toVar()
  return select(n.lessThan(6),n,n.add(2))
}

let rooms:TextureNode|undefined
/** How deep the back wall and the things before it lie, as shares of the window. */
const BACK=.31,FRONT=.069
/** Reuse the shop drawings and their two depths. */
export function streetRoom(at:V2,slope:V2,house:F,bay:F,business:Node<'bool'>,pixel:F,upper?:Node<'bool'>,seed:F=house):Seen{
  if(!rooms){
    const map=drawnPicture(576,864,c=>{c.scale(.5625,.5625);paint(c,true)})
    map.colorSpace=SRGBColorSpace
    rooms=texture(map)
  }
  const sheet=rooms,street=streetRoomKind(house,bay,business)
  const kind=(upper?select(upper,upstairsKind(seed,business),street):street).toVar()
  const wall=upper?select(upper,backWall(house,bay),kind).toVar():kind
  const flip=fract(bay.mul(.38).add(house)).lessThan(.5)
  function layer(depth:number,row:number,index:F){
    const origin=vec2(mod(index,4),float(row).sub(floor(index.div(4))))
    const p=at.sub(slope.mul(depth)).toVar()
    const q=vec2(select(flip,float(1).sub(p.x),p.x),p.y)
    const uv=origin.add(q.clamp(.015,.985)).div(vec2(4,6))
    return ((sheet.sample(uv) as unknown as TextureNode).grad(vec2(pixel.mul(.25),0),vec2(0,pixel.div(6))) as unknown as Node<'vec4'>).toVar()
  }
  const back=layer(BACK,5,wall),front=layer(FRONT,2,kind)
  // The same dining set comes in brick red and slate blue. The wall
  // chooses the finish without another drawing or texture sample.
  const furniture=upper?select(kind.equal(9).and(wall.lessThan(5)),front.bgr,front.rgb):front.rgb
  // From the street a high window shows little more than its ceiling.
  const ceiling=smoothstep(.94,1.05,at.y.sub(slope.y.mul(BACK))).toVar(),plaster=vec3(.74,.71,.65)
  back.assign(vec4(mix(back.rgb,plaster.mul(back.rgb.length().mul(.2).add(.6)),ceiling),1))
  const colour=mix(back.rgb,furniture,front.a).toVar()
  const state=(upper?select(upper,roomLights(seed,bay),roomLights(house,bay)):roomLights(house,bay)).toVar()
  const lamp=smoothstep(.72,.99,colour.r)
  const bulb=upper?select(upper.and(seed.greaterThan(.66)),vec3(.88,.91,1),vec3(1,.51,.19)):vec3(1,.51,.19)
  const warm=bulb.mul(select(state.equal(2),2.65,select(state.equal(1),lamp.mul(1.7).add(.29),.044)))
  return {day:mix(back.rgb.mul(daylightAt(2.4)),furniture.mul(daylightAt(.5)),front.a),lamps:colour.mul(warm)}
}
