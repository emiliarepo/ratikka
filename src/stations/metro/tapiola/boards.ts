import {Texture} from 'three'
import {islandLobby} from './layout.js'
import {batchArtwork} from '../../parts/platforms/finishes.js'
import type {Batch,Point} from '../../parts/platforms/frame.js'
import {signPaper} from '../../parts/platforms/symbols.js'
import {exitBoard,fitText,signSymbol,stationName} from '../../parts/platforms/wayfinding.js'

const rows=['west','east','westSide','eastSide','name','north','south','fire','escape','helma','terminal','hallLift','shaft','islandLift','escapeEnd','westGate','eastGate','toMetro','toTerminal','westArrival','eastArrival'] as const
const west=['A–D','AINOA · Heikintori','Laiturit / Plattformar 1–7'] as const
const east=['E–I','Itätuulenkuja · Helmakuja','Laiturit / Plattformar 10–11'] as const
const rowHeight=192,panelHeight=1408,total=rows.length*rowHeight+panelHeight
export function printSigns(){
  if(typeof document==='undefined')return new Texture()
  return batchArtwork(1024,total,function*(c){
    const rect=(x:number,y:number,w:number,h:number,tint:string)=>{c.fillStyle=tint;c.fillRect(x,y,w,h)}
    const text=(s:string,x:number,y:number,h:number,w:number,tint='#ffffff')=>{
      c.textBaseline='middle';c.textAlign='left';c.fillStyle=tint
      c.font='bold '+h+'px Arial';fitText(c,s,x,y,w)
    }
    for(const [i,row] of rows.entries()){
      const y=i*rowHeight
      yield
      if(row==='westArrival'||row==='eastArrival'){
        const cell=1024*.278/5.38
        stationName(c,y,96,'Tapiola','Hagalund',1024,1024/cell)
        rect(0,y+96,1024,96,'#fcfdff')
        for(const right of [false,true]){
          const westbound=right===(row==='eastArrival')
          signSymbol(c,right?'→':'←',right?1024-cell:0,y+96,cell,96)
          c.fillStyle='#19232c';c.textBaseline='middle';c.textAlign=right?'right':'left'
          const x=right?1011-cell:13+cell
          for(const [i,name] of (westbound?['Kivenlahti','Stensvik']:['Mellunmäki / Vuosaari','Mellungsbacka / Nordsjö']).entries()){
            c.font=(i?'':'bold ')+'39px Arial';fitText(c,name,x,y+121+i*46,426)
          }
        }
      }else if(row==='islandLift'||row==='escapeEnd'){
        const lift=row==='islandLift',cell=lift?52:62
        stationName(c,y,96,'Tapiola','Hagalund',1024,1024/cell)
        rect(0,y+96,1024,96,'#fcfdff')
        if(lift){
          signSymbol(c,'access',1024-cell*2,y+96,cell,96)
          signSymbol(c,'lift',1024-cell,y+96,cell,96)
        }
        signSymbol(c,'escapeUp',0,y+96,cell,96)
        signSymbol(c,'escape',cell,y+96,cell,96)
      }else if(row==='toMetro'||row==='toTerminal'){
        const inward=row==='toMetro',cell=1024*.271/6.34
        stationName(c,y,96,'Tapiola','Hagalund',1024,1024/cell)
        rect(0,y+96,1024,96,'#f8fbff')
        exitBoard(c,y+96,96,inward?west:east,inward?'←':'↑',0,471,cell)
        text(inward?'1–7':'10, 11',486,y+145,58,139,'#152230')
        const glyphs=inward?['access','lift','M','↑'] as const:['access','lift','bus','↑'] as const
        for(const [i,s] of glyphs.entries())signSymbol(c,s,1024-(4-i)*cell,y+96,cell,96)
      }else if(row==='hallLift'){
        stationName(c,y,96,'Tapiola','Hagalund')
        rect(0,y+96,1024,96,signPaper)
        for(const [j,glyph] of (['access','lift','bus'] as const).entries())
          signSymbol(c,glyph,204+j*97,y+96,96)
        text('Ulos E-I',515,y+122,43,412,'#101419')
        text('Ut   Exit',515,y+166,40,412,'#101419')
      }else if(row==='helma'){
        exitBoard(c,y,192,['H','Helmakuja','Fållgränden'],'←')
      }else if(row==='terminal'){
        exitBoard(c,y,192,['G','Laiturit 10–11','Plattformar 10–11',['bus']],'→')
      }else if(row==='shaft'){
        stationName(c,y,192,'Tapiola','Hagalund',1024,2.48/.312,true)
      }else if(row==='escape'){
        for(const [j,glyph] of (['escapeUp','escape','escapeUp'] as const).entries()){
          c.save()
          c.translate(1024*(j+.5)/3,y+96)
          c.rotate((j-1)*Math.PI/2)
          if(j===1)signSymbol(c,glyph,-171,-96,342,192)
          else signSymbol(c,glyph,-96,-171,192,342)
          c.restore()
        }
      }else if(row==='fire'){
        rect(0,y,1024,192,'#be2027');text('Hätäpuhelin    Nödtelefon',23,y+97,85,961)
      }else{
        const side=row==='westSide'||row==='eastSide',end=row==='west'||row==='east'
        const gate=row==='westGate'||row==='eastGate'
        const w=gate?4.14:end?islandLobby.half*2:islandLobby.depth+5.1
        const aspect=row==='name'?5.2:end||side||gate?w/.278:20.13
        stationName(c,y,row==='name'?192:96,'Tapiola','Hagalund',1024,aspect)
        const cell=1024/aspect
        if(row==='north'||row==='south'){
          const forward=row==='north'
          exitBoard(c,y+96,96,forward?west:east,'←',0,512,cell)
          exitBoard(c,y+96,96,forward?east:west,'→',512,512,cell)
        }else if(end||side||gate){
          const a=row==='west'||row==='westSide'||row==='westGate'
          const exit=a?['A–D','Länsituulenkuja','Västanvindsgränden'] as const:
            ['E–I','Itätuulenkuja','Östanvindsgränden'] as const
          rect(0,y+96,1024,96,'#f8fbff')
          exitBoard(c,y+96,96,exit,'↑',0,437,cell,gate?false:'escalator')
          c.save()
          c.translate(0,y+96)
          c.scale(1,96/cell)
          signSymbol(c,'escapeUp',518-cell,0,cell)
          signSymbol(c,'escape',518,0,cell)
          c.textAlign='right';c.textBaseline='middle';c.fillStyle='#19232c'
          c.font='bold '+cell*.4+'px Arial'
          fitText(c,'Bussiterminaali     Laiturit',1024-cell*4.32,cell*.29,Math.min(cell*6.33,495-cell*5.32))
          c.font=cell*.4+'px Arial'
          fitText(c,'Bussterminal     Plattformar',1024-cell*4.32,cell*.74,Math.min(cell*6.33,495-cell*5.32))
          c.font=cell*.71+'px Arial'
          fitText(c,a?'1–7':'10, 11',1024-cell*2.15,cell*.52,cell*2.02)
          signSymbol(c,'bus',1024-cell*2,0,cell)
          signSymbol(c,'↑',1024-cell,0,cell)
          c.restore()
        }
      }
    }
    const y=total-panelHeight
    rect(0,y,1024,panelHeight,'#e1efff')
    rect(0,y,1024,228,'#006bae')
    text('Tapiola',51,y+73,104,803);text('Hagalund',56,y+170,67,765)
    signSymbol(c,'M',810,y+22,184,184)
    for(const [i,entry] of [west,east].entries()){
      const at=y+265+i*224
      rect(32,at,956,209,'#fff')
      signSymbol(c,'bus',46,at+15,177,177)
      text(entry[0],262,at+54,67,334,'#19364d')
      text(entry[1],262,at+119,50,680,'#19364d')
      text(entry[2],262,at+176,44,680,'#076ba8')
    }
    rect(31,y+747,961,112,'#204493')
    text('M    Reitti    Rutt',57,y+808,51,905)
    rect(148,y+922,23,448,'#ea452e')
    for(const [i,title] of ['Matinkylä   Mattby','Niittykumpu   Ängskulla','Tapiola   Hagalund',
      'Aalto-yliopisto   Aalto-universitetet','Keilaniemi   Kägeludden'].entries()){
      const h=y+922+i*112
      if(i===2)rect(210,h-47,753,94,'#bbd9ef')
      c.beginPath();c.arc(159,h,i===2?39:28,0,Math.PI*2);c.fillStyle=i===2?'#142742':'#ea452e';c.fill()
      text(title,238,h,49,711,'#243845')
    }
  })
}
type Board=typeof rows[number]|'guide'

export function boardRow(row:Board){
  const guide=row==='guide'
  const v=guide?0:1-(rows.indexOf(row)+1)*rowHeight/total
  return {v:v+2/total,height:((guide?panelHeight:rowHeight)-4)/total}
}

export function board(batch:Batch,a:Point,b:Point,h:number,row:Board){
  const uv=boardRow(row)
  const width=Math.hypot(a[0]-b[0],a[2]-b[2])
  const height=row==='guide'?Math.min(h,width*(panelHeight-4)/1024):h
  const bottom=(h-height)/2
  const at=(p:Point,d:number):Point=>[p[0],p[1]+bottom+d,p[2]]
  batch.quad(at(a,0),at(b,0),at(b,height),at(a,height),0xffffff,undefined,
    1,uv.height,uv.v)
}
