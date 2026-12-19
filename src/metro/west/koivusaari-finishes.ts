import {polished} from '../central/university-finishes.js'
import type {Group} from 'three'
import {exitBoard,fitText,signSymbol,stationName} from '../stations/wayfinding.js'
import {paint,signPanels} from '../stations/finishes.js'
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
        const tide=6*v+u+.29*Math.sin(7*u+v)+.17*vein+.81*curl
        const a=.43*Math.cos(tide)+.23*Math.sin(tide*3)+.21*vein+.27*curl
        const value=Math.floor(2*Math.min(2,Math.max(0,1+a)))/4
        const glow=17*Math.cos(u-2*v)+6*Math.sin(4*v)
        im.data[i]=238-132*value+glow
        im.data[i+1]=246-86*value+glow
        im.data[i+2]=252-42*value+glow
      }else{
        const col=(x+(y%128<64?64:0))%512
        const joint=col%128<1||y%64<1
        const striae=10*Math.sin(48*v+4*u+8*vein)+9*Math.cos(21*v+7*curl)
        const sparkle=(rand()-.5)*38+17*cells[(col>>7)+4*(y>>6)]
        const a=Math.max(0,vein-.45)
        const tone=joint?wall?39:112:wall?71+striae*.49+sparkle+3*a:84+striae*.46+sparkle+2*curl+6*vein
        im.data[i]=tone+12*a+6
        im.data[i+1]=tone+6*a+1
        im.data[i+2]=tone+(wall?4:-3)
      }
      im.data[i+3]=255
    }
    c.putImageData(im,0,0)
  })
}

export function sotkatieMaterials(world:(q:Point)=>Point,exit:Parameters<typeof exitBoard>[3],
  aisle:{floor:number;liftWall:number;liftToe:number}){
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
  const tile=typeof document==='undefined'?undefined:paint(256,256,c=>{
    c.fillStyle='#e7e5df';c.fillRect(0,0,256,256)
    c.fillStyle='#c2c0be';c.fillRect(0,0,256,1);c.fillRect(0,0,1,256)
  })
  const porcelain=new Batch(world,tile,undefined,([s,,d])=>[(s-aisle.liftToe)/1.13,d/.93])
  const enamel=new Batch(world,tile,undefined,([s,y])=>[(s-aisle.liftToe)/1.28,(y-aisle.floor)/1.25])
  type Plate='landing'|'exit'|'lift'|'pair'|'street'|'fare'|'bank'
  const directions=signPanels<Plate>((c,row,h)=>{
    const half=h/2
    if(row==='fare'){
      c.fillStyle='#005488';c.fillRect(0,0,1024,h)
      c.fillStyle='#fff'
      c.textBaseline='middle'
      c.font='bold '+h*.45+'px Arial';fitText(c,'Laiturialue',32,h*.35,968)
      c.font=h*.33+'px Arial';fitText(c,'Plattformsområde    Platform area',32,h*.78,968)
      return
    }
    c.fillStyle='#f9fbff';c.fillRect(0,0,1024,h)
    stationName(c,0,half,'Koivusaari','Björkholmen',1024,1024/half,row==='street')
    if(row==='pair'){
      c.fillStyle='#484a47';c.fillRect(0,half,1024,half)
      for(const x of [18,1024-18-5*half]){
        c.fillStyle='#f9fbff';c.fillRect(x,half,5*half,half)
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
    }else if(row==='exit'||row==='lift'){
      const emergency=h<150
      exitBoard(c,half,half,exit,'↑',0,1024-(emergency?h:0),half,row==='lift'||(emergency?'escalator':false))
      if(emergency){
        signSymbol(c,'escapeUp',1024-h,half,half)
        signSymbol(c,'escape',1024-half,half,half)
      }
    }else if(row!=='street'){
      const icons=['↑','M'] as const
      icons.forEach((v,j)=>signSymbol(c,v,j*half,half,half))
      const x=icons.length*half+22
      c.fillStyle='#142332';c.font='bold '+half*.46+'px Arial';c.textBaseline='middle'
      fitText(c,'Laituri    Plattform    Platform',x,half*1.54,1004-x)
    }
  })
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
    const reflected=(wall:boolean)=>polished(wall?enamel:porcelain,group,axis,`
      vec2 p = vMapUv * ${wall?'vec2(1.28,1.25)':'vec2(1.13,.93)'};
      float t = -(p.x+.29)/max(.06,eyeRay.x);
      float lateral = ${wall?'eyeRay.z*t':'p.y-eyeRay.z*t+'+(-aisle.liftWall).toFixed(2)};
      float h = ${wall?'p.y+eyeRay.y*t':'-eyeRay.y*t'};
      float fade = smoothstep(.1,.55,eyeRay.x)*(1.-smoothstep(3.9,4.3,lateral))*smoothstep(-.18,.15,lateral);
      float blur = .05+.009*abs(p.x);
      vec3 fascia = vec3(.79,.80,.83)*(1.-smoothstep(.055,.107+blur,abs(h-2.56)));
      fascia += vec3(.84,.018,.02)*(1.-smoothstep(.053,.108+blur,abs(h-2.8)));
      float factor = 1.-abs(normalize(eyeRay).${wall?'z':'y'});
      float strip = step(.03,h)*step(h,2.4)*(.15+.08*cos(lateral*15.));
      float ceiling = (3.96-${wall?'p.y':'0.'})/max(.04,${wall?'eyeRay.y':'-eyeRay.y'});
      vec2 at = vec2(p.x,${wall?'0.':'p.y+'+(-aisle.liftWall).toFixed(2)})+vec2(eyeRay.x,${wall?'eyeRay.z':'-eyeRay.z'})*ceiling;
      vec2 lamp = abs(fract(at/vec2(1.28,1.04))-.5);
      float light = (1.-smoothstep(.20,.33,lamp.x))*(1.-smoothstep(.015,.085,lamp.y));
      float side = smoothstep(.01,.12,min(at.y,4.16-at.y));
      float visible = step(at.x,.0)*step(-23.,at.x)*step(ceiling,40.)*side*factor;
      outgoingLight += visible*(.28*light+vec3(.11,.11,.08));
      outgoingLight *= .8+.19*smoothstep(.04,.74,${wall?'min(p.y,3.96-p.y)':'min(p.y+7.84,-3.68-p.y)'});
      float edge = smoothstep(.0,.6,abs(lateral-2.08));
      outgoingLight = outgoingLight * (.92-factor*fade*strip)+factor*fade*fascia*(.45+.22*edge);
    `)
    const surfaces=[stone.finish(group),water.finish(group,.87),directions.finish(group,world),grille.finish(group),reflected(true),reflected(false),free]
    return ()=>{for(const f of surfaces)f();floor?.dispose();wall?.dispose();wave?.dispose();screen?.dispose();tile?.dispose()}
  }
  return {paving,stone,water,grille,porcelain,enamel,sign:directions.face,finish}
}
