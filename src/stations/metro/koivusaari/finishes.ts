import type {Group} from 'three'
import {random} from '../../../core/random.js'
import {signPaper} from '../../parts/platforms/symbols.js'
import {exitBoard,fitText,hallStrip,signSymbol,stationName} from '../../parts/platforms/wayfinding.js'
import {batchArtwork,signPanels,polished} from '../../parts/platforms/finishes.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {frostedGleam,liftSurround,pavingGleam,type Aisle} from './gleam.js'

export const sotkatieConnections=[
  ['22','Punavuori','H1036/H1038'],['22','Katajaharju','H1037/H1039'],
  ['105','Hietalahti','H1066'],['105','Mankkaa','H1067'],
  ['21N','Asema-aukio','H1036/H1038'],['21N','Katajaharju','H1037/H1039'],
  ['102N','Kamppi','H1066'],['102N','Teekkarikylä','H1067'],
  ['112N','Kamppi','H1066'],['112N','Friisilä','H1067'],
] as const

function notices(world:(q:Point)=>Point){
  const sheet=typeof document==='undefined'?undefined:batchArtwork(1024,736,c=>{
    c.fillStyle='#aba9a4';c.fillRect(394,642,88,88)
    c.save()
    c.beginPath();c.arc(438,686,43,0,Math.PI*2);c.clip()
    signSymbol(c,'lift',395,643,86)
    c.restore()
    c.fillStyle='#252828';c.fillRect(901,558,120,164)
    c.fillStyle=signPaper;c.font='bold 34px Arial';c.textAlign='center'
    fitText(c,'AED',961,697,101)
    c.beginPath();c.arc(943,607,25,0,Math.PI*2);c.arc(979,607,25,0,Math.PI*2);c.fill()
    c.beginPath();c.moveTo(922,620);c.lineTo(961,658);c.lineTo(1000,620);c.fill()
    c.fillStyle='#252828';c.font='bold 56px Arial';fitText(c,'ϟ',961,631,29)
    c.fillStyle='#007ac9';c.fillRect(776,0,248,555)
    c.fillStyle='white';c.textAlign='center';c.textBaseline='middle'
    for(const [i,title] of ['Liput','Biljetter','Tickets'].entries()){
      c.font=(i?'':'bold ')+'40px Arial';fitText(c,title,900,49+i*49,221)
    }
    for(const [i,key] of (['bus','tram','rail','M'] as const).entries())signSymbol(c,key,865,184+i*78,70)
    c.font='bold 33px Arial';fitText(c,'HSL  HRT',900,523,209)

    c.fillStyle='#007ac9';c.fillRect(0,644,368,90)
    c.fillStyle='#f9fcff';c.font='bold 34px Arial';fitText(c,'Laiturialue',184,667,334)
    c.font='27px Arial';fitText(c,'Plattformsområde',184,709,334)
    c.fillStyle='#b91618';c.fillRect(0,548,249,84)
    c.fillStyle='#fcf7ed'
    c.fillRect(25,579,28,40);c.fillRect(34,565,9,16);c.fillRect(39,563,23,5)
    c.fillRect(60,567,5,39);c.fillRect(106,570,39,39)
    c.fillRect(191,579,31,37);c.fillRect(196,566,8,16);c.fillRect(211,566,8,16)
    c.fillStyle='#b91618'
    c.beginPath();c.arc(125,590,11,0,2*Math.PI);c.fill()

    c.fillStyle='#007ac9';c.fillRect(255,548,211,84)
    signSymbol(c,'←',255,548,84)
    c.fillStyle='white';c.font='bold 59px Arial';fitText(c,'WC',397,591,115)
    c.fillStyle='#007ac9';c.fillRect(684,557,211,81)
    signSymbol(c,'→',814,557,81)
    c.fillStyle='white';fitText(c,'WC',748,599,115)
    signSymbol(c,'escape',576,548,84)
    c.save();c.translate(576,632);c.rotate(Math.PI)
    signSymbol(c,'escapeUp',0,0,84);c.restore()

    c.fillStyle='#d93a20';c.fillRect(0,0,768,536)
    c.fillStyle='#fcfbf7';c.fillRect(12,65,363,426);c.fillRect(389,65,365,426)
    c.textAlign='left';c.font='bold 28px Arial';fitText(c,'Koivusaari   Björkholmen',19,32,545)
    c.font='bold 19px Arial';fitText(c,'Vyöhyke   Zon   A',557,31,195)
    fitText(c,'HSL    HRT',16,515,230)
    c.fillStyle='#00689c';fitText(c,'Bussit   Bussar   Buses',26,93,330)
    for(const [i,[line,destination,stop]] of sotkatieConnections.entries()){
      const y=131+i*35
      c.fillStyle=i%2?'#f6f7f9':'#e5f1fc';c.fillRect(16,y-16,355,32)
      c.font='bold 16px Arial';c.fillStyle='#007ac9';fitText(c,line,26,y,52)
      c.font='16px Arial';c.fillStyle='#31516a';fitText(c,destination,85,y,145)
      fitText(c,stop,244,y,118)
    }
    c.fillStyle='#b5e4f2';c.fillRect(402,216,337,263)
    c.fillStyle='#e7e5df';c.fillRect(402,232,96,226);c.fillRect(589,216,150,263)
    c.fillStyle='#c2dfb6';c.fillRect(630,367,109,91)
    c.fillStyle='#fff';c.fillRect(646,219,8,256);c.fillRect(609,282,7,167)
    c.fillStyle='#fac958';c.beginPath();c.moveTo(405,246);c.lineTo(738,339)
    c.lineTo(738,357);c.lineTo(405,262);c.closePath();c.fill()
    signSymbol(c,'M',583,318,32)
    c.fillStyle='#264961';c.font='bold 14px Arial';fitText(c,'Sotkatie',618,353,120)
    fitText(c,'Länsiväylä',489,260,116)
    c.fillStyle='#d64026';c.fillRect(421,137,123,24);c.fillRect(632,90,81,35)
    c.beginPath();c.moveTo(540,137);c.lineTo(632,90);c.lineTo(632,125);c.lineTo(540,161);c.closePath();c.fill()
    c.fillStyle='#24486a';fitText(c,'Laituri  -1',423,184,100);fitText(c,'Sotkatie  A',632,149,110)
    signSymbol(c,'lift',557,143,32);signSymbol(c,'escalator',592,128,32)
  })
  const paper=new Batch(world,sheet)
  const cuts={machine:[778,2,244,551],map:[2,2,764,532],fire:[2,550,245,80],floor:[2,646,364,86],
    wc:[257,550,207,80],wcReturn:[686,558,207,78],escape:[494,550,164,80],aed:[903,560,116,160],pair:[395,643,86,86]}
  function face(a:Point,b:Point,h:number,kind:keyof typeof cuts){
    const [x,y,w,height]=cuts[kind]
    const top=([x,y,z]:Point):Point=>kind==='floor'?[x-h,y,z]:[x,y+h,z]
    paper.quad(a,b,top(b),top(a),0xffffff,undefined,(x+w)/1024,height/736,1-(y+height)/736,x/1024)
  }
  return {face,finish(group:Group){
    const dispose=paper.finish(group)
    return ()=>{dispose();sheet?.dispose()}
  }}
}

function pattern(surface:'water'|'gneiss'|'floor'){
  if(typeof document==='undefined')return
  const size=512,water=surface==='water',wall=surface==='gneiss'
  return batchArtwork(size,size,function*(c){
    const rand=random(341)
    const cells=Array.from({length:64},rand)
    const im=c.createImageData(size,size)
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      if(!x&&y%8===0)yield
      const i=4*(y*size+x),u=2*Math.PI*x/size,v=2*Math.PI*y/size
      const curl=Math.sin(4*u-2*v)+Math.cos(5*v-3*u)+Math.sin(7*u+v)*.6
      const vein=Math.sin(3*u+6*v+curl)+Math.cos(6*u-8*v+curl)
      if(water){
        const tide=6*v+u+.29*Math.sin(7*u+v)+.17*vein+.81*curl
        const a=.43*Math.cos(tide)+.23*Math.sin(tide*3)+.21*vein+.27*curl
        const spray=(rand()-.5)*.49+.12*Math.sin(37*u+16*v+9*curl)
        const value=Math.min(1,Math.max(0,.76*(a+spray-.23)))
        const glow=12*Math.cos(u-2*v)+4*Math.sin(4*v)
        im.data[i]=209-82*value+glow
        im.data[i+1]=226-56*value+glow
        im.data[i+2]=228-27*value+glow
      }else{
        const col=(x+(y%128<64?64:0))%512
        const joint=col%128<1||y%64<1
        const striae=10*Math.sin(48*v+4*u+8*vein)+9*Math.cos(21*v+7*curl)
        const sparkle=(rand()-.5)*38+17*cells[(col>>7)+4*(y>>6)]
        const a=Math.max(0,wall?vein-.45:Math.abs(vein+.6*curl)-1.48)
        const tone=joint?39:wall?65+striae*.49+sparkle+3*a:63+striae*.43+sparkle*.49+3*curl+2.3*vein
        im.data[i]=tone+(wall?12:19)*a+(wall?8:9)
        im.data[i+1]=tone+6*a+1
        im.data[i+2]=tone+(wall?4:-3)
      }
      im.data[i+3]=255
    }
    c.putImageData(im,0,0)
  })
}

export function sotkatieMaterials(world:(q:Point)=>Point,exit:Parameters<typeof exitBoard>[3],
  aisle:Aisle){
  const floor=pattern('floor'),wall=pattern('gneiss'),wave=pattern('water')
  const paving=new Batch(world,floor,undefined,([s,y,d])=>[d/4.2,s/3.6+(y===aisle.landing?16:0)])
  const stone=new Batch(world,wall,undefined,([s,y,d])=>[(s+d)/3.3,y/3.3])
  const water=new Batch(world,wave,undefined,([s,y])=>[s/10.8,(y-s*.56)/3.43])
  const screen=typeof document==='undefined'?undefined:batchArtwork(256,256,c=>{
    c.fillStyle='#484642';c.fillRect(0,0,256,256)
    c.fillStyle='#141216'
    for(let i=0;i<32;i++)for(let j=0;j<32;j++)c.fillRect(i*8,j*8,6.1,5.9)
    c.fillStyle='#19181a';c.fillRect(0,0,256,3);c.fillRect(0,0,3,256)
    c.fillStyle='#7f7974';c.fillRect(0,4,256,1);c.fillRect(4,0,1,256)
  })
  const grille=new Batch(world,screen)
  const tile=typeof document==='undefined'?undefined:batchArtwork(256,256,c=>{
    c.fillStyle='#e7e5df';c.fillRect(0,0,256,256)
    c.fillStyle='#c2c0be';c.fillRect(0,0,256,1);c.fillRect(0,0,1,256)
  })
  const porcelain=new Batch(world,tile,undefined,([s,,d])=>[(s-aisle.liftToe)/1.13,d/.93])
  const cabinet=new Batch(world,tile,undefined,([s,y])=>[(s+12.19)/1.225,y/2.79])
  const enamel=new Batch(world,tile,undefined,([s,y])=>[(s-aisle.liftToe)/1.28,(y-aisle.floor)/1.25])
  const posters=notices(world)
  type Plate='landing'|'exit'|'lift'|'pair'|'street'|'fare'|'bank'|'turn'|'left'|'door'
  const directions=signPanels<Plate>((c,row,h)=>{
    const half=h/2
    if(row==='street')return hallStrip(c,0,h,'Koivusaari','Björkholmen','A')
    if(row==='fare'){
      c.fillStyle='#005488';c.fillRect(0,0,1024,h)
      c.fillStyle='#fff'
      c.textBaseline='middle'
      c.font='bold '+h*.45+'px Arial';fitText(c,'Laiturialue',32,h*.35,968)
      c.font=h*.33+'px Arial';fitText(c,'Plattformsområde    Platform area',32,h*.78,968)
      return
    }
    c.fillStyle=signPaper;c.fillRect(0,0,1024,h)
    stationName(c,0,half,'Koivusaari','Björkholmen',1024,1024/half)
    if(row==='pair'){
      c.fillStyle='#484a47';c.fillRect(0,half,1024,half)
      for(const x of [18,1024-18-5*half]){
        c.fillStyle=signPaper;c.fillRect(x,half,5*half,half)
        signSymbol(c,'lift',x,half,half)
        signSymbol(c,'access',x+half,half,half)
        c.fillStyle='#162d40';c.font='bold '+half*.32+'px Arial';c.textBaseline='middle'
        fitText(c,'Hissi',x+2.2*half,half*1.28,half*2.7)
        c.font=half*.3+'px Arial'
        fitText(c,'Hiss    Lift',x+2.2*half,half*1.74,half*2.7)
      }
    }else if(row==='landing'){
      signSymbol(c,'←',0,half,half);signSymbol(c,'→',1024-half,half,half)
      c.fillStyle='#162d40';c.textBaseline='middle'
      for(const [side,fi,sv] of [[-1,'Vuosaari · Mellunmäki','Nordsjö · Mellungsbacka'],[1,'Tapiola · Kivenlahti','Hagalund · Stensvik']] as const){
        c.textAlign=side===1?'right':'left'
        const x=side===1?1012-half:half+12
        c.font='bold '+half*.42+'px Arial';fitText(c,fi,x,half*1.27,484-half)
        c.font=half*.4+'px Arial';fitText(c,sv,x,half*1.74,484-half)
      }
    }else if(row==='exit'||row==='lift'||row==='door'){
      const emergency=row!=='door'&&h<150
      exitBoard(c,half,half,exit,'↑',0,1024-(emergency?h:0),half,row==='lift'||(emergency?'escalator':false))
      if(emergency){
        signSymbol(c,'escapeUp',1024-h,half,half)
        signSymbol(c,'escape',1024-half,half,half)
      }
    }else{
      const icons=[row==='turn'?'→':row==='left'?'←':'↑','M'] as const
      icons.forEach((v,j)=>signSymbol(c,v,j*half,half,half))
      const x=icons.length*half+22
      c.fillStyle='#142332';c.font='bold '+half*.46+'px Arial';c.textBaseline='middle'
      fitText(c,'Laituri    Plattform    Platform',x,half*1.54,1004-x)
    }
  })
  function finish(group:Group,axis:number[]){
    const free=polished(paving,group,axis,pavingGleam(aisle))
    const reflected=(wall:boolean)=>polished(wall?enamel:porcelain,group,axis,liftSurround(aisle,wall))
    const frosted=polished(cabinet,group,axis,frostedGleam)
    const surfaces=[posters.finish(group),frosted,stone.finish(group),water.finish(group,.87),directions.finish(group,world),grille.finish(group),reflected(true),reflected(false),free]
    return ()=>{for(const f of surfaces)f();floor?.dispose();wall?.dispose();wave?.dispose();screen?.dispose();tile?.dispose()}
  }
  return {paving,stone,water,grille,porcelain,enamel,screen:cabinet,notice:posters.face,sign:directions.face,finish}
}
