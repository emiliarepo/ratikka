import {polished} from '../central/university-finishes.js'
import type {Group} from 'three'
import {exitBoard,signSymbol,stationName} from '../stations/wayfinding.js'
import {paint} from '../stations/finishes.js'
import {Batch,type Point} from '../stations/frame.js'

function pattern(surface:'water'|'gneiss'|'floor'){
  if(typeof document==='undefined')return
  const size=512,water=surface==='water',wall=surface==='gneiss'
  return paint(size,size,c=>{
    let seed=341
    const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
    const cells=Array.from({length:64},rand)
    const im=c.createImageData(size,size)
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const i=4*(y*size+x),u=2*Math.PI*x/size,v=2*Math.PI*y/size
      const curl=Math.sin(4*u-2*v)+Math.cos(5*v-3*u)+Math.sin(7*u+v)*.6
      const vein=Math.sin(3*u+6*v+curl)+Math.cos(6*u-8*v+curl)
      if(water){
        const tide=7*v-2*u+.36*Math.sin(10*u+v)+.17*vein+1.15*curl
        const a=.43*Math.cos(tide)+.23*Math.sin(tide*3)+.21*vein+.27*curl
        const value=Math.floor(2*Math.min(2,Math.max(0,1+a)))/4
        const glow=13*Math.cos(u-2*v)+6*Math.sin(4*v)
        im.data[i]=241-112*value+glow
        im.data[i+1]=247-70*value+glow
        im.data[i+2]=253-27*value+glow
      }else{
        const col=(x+(y%128<64?64:0))%512
        const joint=col%128<1||y%64<1
        const striae=10*Math.sin(48*v+4*u+8*vein)+9*Math.cos(21*v+7*curl)
        const sparkle=(rand()-.5)*38+17*cells[(col>>7)+4*(y>>6)]
        const a=Math.max(0,vein-.45)
        const tone=joint?wall?39:112:wall?61+striae+sparkle+7*a:84+striae*.46+sparkle+2*curl+6*vein
        im.data[i]=tone+(wall?19:12)*a+6
        im.data[i+1]=tone+6*a+1
        im.data[i+2]=tone+(wall?4:-3)
      }
      im.data[i+3]=255
    }
    c.putImageData(im,0,0)
  })
}

export function sotkatieMaterials(world:(q:Point)=>Point,exit:Parameters<typeof exitBoard>[3]){
  const floor=pattern('floor'),wall=pattern('gneiss'),wave=pattern('water')
  const paving=new Batch(world,floor,undefined,([s,,d])=>[d/4.2,s/3.6])
  const stone=new Batch(world,wall,undefined,([s,y,d])=>[(s+d)/3.3,y/3.3])
  const water=new Batch(world,wave,undefined,([s,y])=>[s/6.3,y/4.4])
  const screen=typeof document==='undefined'?undefined:paint(256,256,c=>{
    c.fillStyle='#484642';c.fillRect(0,0,256,256)
    c.fillStyle='#141216'
    for(let i=0;i<32;i++)for(let j=0;j<32;j++)c.fillRect(i*8,j*8,6.1,5.9)
    c.fillStyle='#19181a';c.fillRect(0,0,256,3);c.fillRect(0,0,3,256)
    c.fillStyle='#7f7974';c.fillRect(0,4,256,1);c.fillRect(4,0,1,256)
  })
  const grille=new Batch(world,screen)
  const rows=['landing','exit','lift','hall','street','wc','fare','tickets','bank'] as const
  type Plate=typeof rows[number]
  const board=typeof document==='undefined'?undefined:paint(1024,128*rows.length,c=>{
    for(const [i,row] of rows.entries()){
      c.save()
      c.translate(0,128*(rows.length-1-i))
      c.fillStyle='#f9fbff';c.fillRect(0,0,1024,128)
      c.textBaseline='middle'
      if(row==='fare'||row==='wc'){
        c.fillStyle='#005488';c.fillRect(0,0,1024,128)
        c.fillStyle='#fff'
        if(row==='wc'){
          signSymbol(c,'access',12,0,128);c.font='bold 92px Arial';c.fillText('WC',189,66)
          c.font='58px Arial';c.fillText('Esteetön   Tillgänglig',387,65,602)
        }else{
          c.font='bold 58px Arial';c.fillText('Laiturialue',32,46)
          c.font='43px Arial';c.fillText('Plattformsområde    Platform area',32,100)
        }
      }else if(row==='tickets'){
        signSymbol(c,'tickets',0,0,128)
        c.fillStyle='#102330';c.font='bold 74px Arial';c.fillText('Liput',161,66)
        c.font='66px Arial';c.fillText('Biljetter    Tickets',412,66,585)
      }else{
        stationName(c,0,64,'Koivusaari','Björkholmen',1024,16,row==='street')
        if(row==='landing'){
          signSymbol(c,'←',0,64,64);signSymbol(c,'→',960,64,64)
          c.fillStyle='#162d40';c.textBaseline='middle'
          c.textAlign='left';c.font='bold 28px Arial';c.fillText('Vuosaari · Mellunmäki',76,81)
          c.font='25px Arial';c.fillText('Nordsjö · Mellungsbacka',76,112)
          c.textAlign='right';c.font='bold 28px Arial';c.fillText('Tapiola · Kivenlahti',948,81)
          c.font='25px Arial';c.fillText('Hagalund · Stensvik',948,112)
        }else if(row==='exit'||row==='lift'){
          exitBoard(c,64,64,exit,'↑',0,1024,64,row==='lift')
        }else if(row!=='street'){
          const icons=row==='bank'?['↑','M'] as const:['↑','M','lift','access'] as const
          icons.forEach((v,j)=>signSymbol(c,v,j*65,64,64,64))
          c.fillStyle='#142332';c.font='bold 32px Arial'
          c.fillText('Laituri    Plattform    Platform',icons.length*65+27,108)
        }
      }
      c.restore()
    }
  })
  const directions=new Batch(world,board)
  function sign(a:Point,b:Point,h:number,row:Plate){
    const up=([x,y,z]:Point):Point=>[x,y+h,z]
    directions.quad(a,b,up(b),up(a),0xffffff,undefined,1,.985/rows.length,(rows.indexOf(row)+.0075)/rows.length)
  }
  function finish(group:Group,axis:number[]){
    const free=polished(paving,group,axis,`
      vec2 p = vMapUv.yx*vec2(3.6,4.2);
      vec2 ray = vec2(eyeRay.x,-eyeRay.z)/max(.07,-eyeRay.y);
      float noise = texture2D(map,vMapUv).g;
      vec2 hit = p+ray*(3.25+noise*.29);
      float bay = abs(mod(hit.x-3.1,2.4)-1.2);
      float bar = abs(mod(hit.y+6.1,2.18)-1.09);
      float lamps = (1.-smoothstep(.08,.38,bay))*(1.-smoothstep(.32,.68,bar))*step(3.,hit.x)*step(hit.x,15.)*step(-6.1,hit.y);
      float glass = (1.-smoothstep(-18.,-13.,hit.y))+(1.-smoothstep(-20.,-14.,hit.x));
      float mullions = smoothstep(.01,.27,abs(mod(hit.x+1.15,1.53)-.76));
      float shine = .29+.56*pow(1.-abs(normalize(eyeRay).y),2.);
      outgoingLight += shine*(.37+noise)*(vec3(.11,.18,.27)*glass*(.39+.61*mullions)+vec3(.34,.32,.28)*lamps);
      vec2 dist = abs(p-vec2(3.07,-12.12))-vec2(4.16,.85);
      float base = smoothstep(.04,.77,length(max(vec2(0.),dist)));
      float col = min(length(p-vec2(3.21,-5.91)),length(p-vec2(3.21,2.39)));
      col = min(col,min(length(p-vec2(-10.02,-12.1)),length(p-vec2(17.98,-12.1))));
      float reader = min(abs(p.y-1.83),min(abs(p.y),min(abs(p.y+1.8),abs(p.y+3.52))));
      float stand = smoothstep(.14,.55,length(vec2(p.x-1.23,reader)));
      vec2 lift = max(abs(p-vec2(-9.9,-5.76))-vec2(4.14,2.1),vec2(0.));
      vec2 wc = max(abs(p-vec2(13.71,-1.71))-vec2(2.62,4.35),vec2(0.));
      float shade = min(stand,min(base,smoothstep(.19,.89,col)));
      shade = min(shade,smoothstep(.01,.85,min(length(lift),length(wc))));
      float doors = smoothstep(-8.,-7.5,p.y)*(1.-smoothstep(-4.,-3.5,p.y));
      float liftPool = doors*(1.-smoothstep(.15,1.56,abs(p.x+5.25)));
      float soft = smoothstep(-1.,1.,p.x)*smoothstep(-7.,-4.,p.y);
      outgoingLight *= .96-.37*soft;
      outgoingLight += vec3(.145,.118,.074)*liftPool;
      vec2 reflected = p+ray*(2.62+noise*.32);
      float liftSign = (1.-smoothstep(.05,.81,abs(reflected.x+5.54)))*(1.-smoothstep(1.7,2.34,abs(reflected.y+5.76)));
      float combSign = (1.-smoothstep(.05,.78,abs(reflected.x-2.))) * (1.-smoothstep(1.71,2.39,abs(reflected.y+.8)));
      outgoingLight += .145*shine*vec3(1.,.51,.44)*(liftSign+combSign);

      outgoingLight *= .24+.76*shade;
    `)
    const surfaces=[stone.finish(group),water.finish(group,.87),directions.finish(group),grille.finish(group),free]
    return ()=>{for(const f of surfaces)f();floor?.dispose();wall?.dispose();wave?.dispose();screen?.dispose();board?.dispose()}
  }
  return {paving,stone,water,grille,sign,finish}
}
