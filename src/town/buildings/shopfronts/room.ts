import {SRGBColorSpace} from 'three'
import type {Node,TextureNode} from 'three/webgpu'
import {If,abs,clamp,floor,fract,max,min,mix,mod,select,sin,smoothstep,step,texture,vec2,vec3,float} from 'three/tsl'
import {drawnPicture} from '../../../render/drawn.js'
import {initialLevel} from '../../../render/levels.js'
import {speck} from '../../../render/gpu/grain.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>

/** What a shop sells, in the order of the drawings. */
export const TRADES=['cafe','clothes','food','books','flowers','salon','pub','pharmacy','glasses'] as const
export type Trade=typeof TRADES[number]
/** Houses without a mapped shop pick from this many of the first trades. */
export const COMMON=8
/** The drawings stand in rows of four. */
const ROWS=Math.ceil(TRADES.length/4)
const KINDS:Readonly<Record<string,Trade>>={
  cafe:'cafe',bakery:'cafe',restaurant:'pub',pub:'pub',bar:'pub',casino:'pub',
  supermarket:'food',convenience:'food',kitchen:'food',greengrocer:'food',
  florist:'flowers',hairdresser:'salon',beauty:'salon',pet_grooming:'salon',
  pharmacy:'pharmacy',optician:'glasses',nutrition_supplements:'pharmacy',
  books:'books',music:'books',craft:'books',second_hand:'clothes',clothes:'clothes',shoes:'clothes',party:'clothes'
}
/** The trade of a mapped shop. One of an unknown kind sells clothes or books. */
export const tradeOf=(kind:string,seed=0)=>TRADES.indexOf(KINDS[kind]??(seed%2?'books':'clothes'))

/** A drawing is this many metres wide and high, and stands on the floor. */
const DRAWN=2.5
/** The way into a shop window, by trade: things that stand there, on nothing. */
function paint(c:CanvasRenderingContext2D){
  let state=1
  const rand=()=>((state=Math.imul(state,48271)%2147483647)&65535)/65536
  const pick=(...list:string[])=>list[Math.floor(rand()*list.length)]
  const rect=(x:number,y:number,w:number,h:number,ink:string)=>{c.fillStyle=ink;c.fillRect(x,y,w,h)}
  const disc=(x:number,y:number,rx:number,ink:string,ry=rx)=>{c.fillStyle=ink;c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fill()}
  const shape=(ink:string,...points:[number,number][])=>{
    c.fillStyle=ink
    c.beginPath()
    points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y))
    c.fill()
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
    disc(x,y+14,7,'#fff6cf',4)
  }
  const plant=(x:number,y:number,r:number,...blooms:string[])=>{
    for(let i=0;i<34;i++){
      const a=rand()*Math.PI*2,d=Math.sqrt(rand())*r
      disc(x+Math.cos(a)*d,y+Math.sin(a)*d*.9,3.4+rand()*2.6,i%3||!blooms.length?pick(leaf,'#36603a','#6c9656'):pick(...blooms))
    }
  }
  const bottle=(x:number,y:number,ink:string)=>{rect(x-3,y-17,6,17,ink);rect(x-1.3,y-25,2.6,9,ink);rect(x-3,y-11,6,6,cream)}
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
        disc(x+27,174,3,'#ffd98a',5)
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
    // The last three cells of the sheet are alternate displays.
    ()=>{
      // Bakery case with sloping glass and two rows of rolls.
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
      lampOver(96,46,'#416c61')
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
    }
  ]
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
}
/**
 * The room behind a shop window, without any geometry. The look meets a floor, a
 * ceiling or one of three walls, and passes two rows of goods on its way. The
 * colour holds the light of the lamps in the room as well.
 */
export function shopRoom({at,width,height,slope,trade,seed,pixel}:Shop):V3{
  const {x,y}=slope,go=(s:F)=>select(abs(s).lessThan(.0001),float(.0001),s)
  const deep=seed.mul(1.7).add(2.7).toVar()
  const side=max(0,select(x.greaterThan(0),width,0).sub(at.x).div(go(x))).toVar()
  const flat=max(0,select(y.greaterThan(0),height,0).sub(at.y).div(go(y))).toVar()
  const z=min(deep,min(side,flat)).toVar(),hit=at.add(slope.mul(z)).toVar(),wide=pixel.mul(z.mul(.35).add(1)).toVar()
  const is=(i:number)=>trade.equal(i)
  // The wall of each trade.
  const wall=vec3(.52,.43,.32).toVar()
  If(is(1).or(is(5)),()=>{wall.assign(vec3(.66,.60,.53))}).ElseIf(is(2),()=>{wall.assign(vec3(.62,.66,.58))})
    .ElseIf(is(4),()=>{wall.assign(vec3(.38,.47,.36))}).ElseIf(is(6),()=>{wall.assign(vec3(.175,.115,.075))}).ElseIf(is(7),()=>{wall.assign(vec3(.74,.79,.77))})
    .ElseIf(is(8),()=>{wall.assign(vec3(.27,.36,.40))})
  wall.mulAssign(mix(vec3(.64,.83,.88),vec3(1.16,.94,.73),seed))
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
  colour.mulAssign(pool(hit,z).add(.055).mul(smoothstep(0,.42,corner).mul(.52).add(.48)))
  const shows=(far:number,shift:F,light:number)=>{
    const p=at.add(slope.mul(far)).toVar()
    If(float(far).lessThan(z).and(p.y.greaterThan(.01)).and(p.y.lessThan(DRAWN)),()=>{
      // Each bay keeps a single drawing, even when two panes look into it.
      const bay=p.x.div(DRAWN).add(shift).toVar(),index=floor(bay)
      const alternate=mod(index.add(floor(seed.mul(4))),2).equal(1)
      const kind=select(alternate.and(trade.lessThan(3)),trade.add(9),trade).toVar()
      const flip=fract(index.mul(.381966).add(seed)).lessThan(.5).and(is(8).not())
      const cell=vec2(select(flip,float(1).sub(fract(bay)),fract(bay)),p.y.div(DRAWN)).clamp(.006,.994)
      const uv=vec2(mod(kind,4).add(cell.x).mul(.25),float(ROWS-1).sub(floor(kind.div(4))).add(cell.y).div(ROWS))
      const lod=pixel.mul((far*.35+1)/DRAWN)
      const thing=(goodsSheet().sample(uv) as unknown as TextureNode).grad(vec2(lod.mul(.25),0),vec2(0,lod.div(ROWS))) as unknown as Node<'vec4'>
      const seen=thing.toVar()
      colour.assign(mix(colour,seen.rgb.mul(pool(p,far).mul(light).add(.12)),clamp(seen.a.sub(.25).mul(2),0,1)))
    })
  }
  if(!initialLevel.compact)shows(1.75,seed.mul(3.7).add(.45),1)
  shows(.5,seed,1.7)
  return colour
}
/** Whether a detail of this many to a pixel can still be seen. */
const one=(perPixel:F)=>float(1).sub(smoothstep(.25,.9,perPixel))
