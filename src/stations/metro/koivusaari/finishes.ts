import type {Group} from 'three'
import {random} from '../../../core/random.js'
import {signPaper} from '../../parts/platforms/symbols.js'
import {exitBoard,fitText,hallStrip,signSymbol,stationName} from '../../parts/platforms/wayfinding.js'
import {batchArtwork,signPanels,polished} from '../../parts/platforms/finishes.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'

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
  aisle:{floor:number;liftWall:number;liftToe:number;landing:number;upper:number;liftBack:number;apronEnd:number;wcWall:number;wcSide:number;liftR:number}){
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
    const free=polished(paving,group,axis,`
      float floorLevel = step(10.,vMapUv.y);
      vec2 p = (vMapUv.yx-vec2(16.*floorLevel,0.))*vec2(3.6,4.2);
      vec2 ray = vec2(eyeRay.x,-eyeRay.z)/max(.07,-eyeRay.y);
      float noise = texture2D(map,vMapUv).g;
      float shine = .24+.65*pow(1.-abs(normalize(eyeRay).y),2.);
      float landing = mix(.61,2.82,step(-9.89,p.y));
      float covered = (1.-floorLevel)*smoothstep(landing-1.6,landing+1.6,p.x);
      vec2 hit = p+ray*(3.46+noise*.36);
      vec2 uv = (hit-vec2(landing,mix(-19.58,-9.89,step(-9.89,p.y))))/vec2((8.5-landing)/mix(6.,4.,step(-9.89,p.y)),1.08);
      vec2 lamp = abs(fract(uv)-.5);
      float lamps = (1.-smoothstep(.01,.19,lamp.x))*(1.-smoothstep(.3,.51,lamp.y));
      lamps *= (1.-floorLevel)*step(landing,hit.x)*step(hit.x,8.5)*step(.5,mod(floor(uv.y)+2.*floor(uv.x),4.))*step(mod(floor(uv.y)+2.*floor(uv.x),4.),1.5);
      float paneD = clamp(-.29*(p.x+12.37)-17.5,-19.94,-17.47);
      float rise = (p.y-paneD)/max(.02,-ray.y);
      float viewX = p.x+ray.x*rise;
      float frame = smoothstep(.034,.12+rise*.07,abs(mod(viewX+1.15,1.53)-.76));
      float glass = smoothstep(.13,.74,-ray.y)*(1.-smoothstep(8.7,14.,abs(viewX+3.4)));
      glass *= (1.-smoothstep(5.5,9.,rise+floorLevel*4.32))*(.66+.34*frame);
      float entry = (1.-smoothstep(-19.,-14.,hit.x))*(1.-smoothstep(.6,2.,abs(hit.y+12.72)));
      float east = (8.5-p.x)/max(.02,ray.x);
      float doors = abs(p.y+east*ray.y+13.6);
      float metal = (1.-smoothstep(.04,.13+.07*east,abs(mod(doors,1.1)-.55)));
      metal *= (1.-smoothstep(2.01,2.4,doors))*(1.-smoothstep(2.4,3.8,east));
      vec2 kiosk = abs(p-vec2(-6.07,-11.06))-vec2(6.18,1.03);
      float base = smoothstep(.02,.76,length(max(vec2(0.),kiosk)));
      float col = min(length(p-vec2(3.52,-5.43)),length(p-vec2(3.52,2.1)));
      col = min(col,min(length(p-vec2(2.12,-10.51)),length(p-vec2(6.04,-18.96))));
      col = min(col,length(p-vec2(-13.11,-12.1)));
      col = mix(col,length(p-vec2(6.07,-12.1)),floorLevel);
      float reader = min(abs(p.y-1.83),min(abs(p.y),min(abs(p.y+1.8),abs(p.y+3.52))));
      float stand = smoothstep(.14,.55,length(vec2(p.x-1.23,reader)));
      vec2 lift = max(abs(p-vec2(${((aisle.upper+aisle.liftBack)/2).toFixed(2)},-5.76))-vec2(${((aisle.upper-aisle.liftBack)/2).toFixed(2)},2.1),vec2(0.));
      vec2 ticket = max(abs(p-vec2(-9.81,-12.46))-vec2(.52,.38),vec2(0.));
      float shade = min(stand,min(base,smoothstep(.19,.89,col)));
      shade = min(shade,smoothstep(.01,.85,min(length(lift),length(ticket))));
      float wc = min(p.y-(${aisle.liftR.toFixed(2)}),${aisle.wcSide.toFixed(2)}-p.y);
      float end = mix(8.5,${aisle.wcWall.toFixed(2)},(1.-floorLevel)*smoothstep(.0,.32,wc));
      shade = min(shade,smoothstep(.01,.72,end-p.x));
      vec2 stair = max(abs(p-vec2(-3.71,-16.95))-vec2(4.31,1.1),vec2(0.));
      float shadow = smoothstep(.02,.34,length(stair));
      float dots = pow(.5+.5*cos(p.x*19.635),4.);
      float seaLight = 1.-smoothstep(-19.8,-13.1,p.y);
      float sun = smoothstep(.03,.13,abs(mod(p.x-.54*p.y,1.51)-.755));
      sun *= smoothstep(.1,.37,p.y-paneD)*(1.-smoothstep(-15.3,-12.1,p.y));
      sun *= smoothstep(.08,.38,abs(p.y-paneD-2.37));
      float pool = 1.-smoothstep(.25,1.62,abs(p.x-(${(aisle.upper+.55).toFixed(2)})));
      pool *= 1.-smoothstep(1.84,2.47,abs(p.y+5.76));
      float spot = 1.-smoothstep(.12,1.74,abs(p.y+12.07));
      spot *= 1.-smoothstep(4.75,6.12,abs(p.x+6.07));
      vec2 reflected = p+ray*(2.62+noise*.32);
      float liftSign = (1.-smoothstep(.05,.81,abs(reflected.x-(${(aisle.upper+.29).toFixed(2)}))))*(1.-smoothstep(1.7,2.34,abs(reflected.y+5.76)));
      float wallSign = (1.-smoothstep(.04,.54,abs(reflected.y+12.07)))*(1.-smoothstep(2.34,2.75,abs(reflected.x+5.66)));
      outgoingLight *= .65+.71*covered;
      outgoingLight += vec3(.019,.028,.046)*seaLight+vec3(.079,.067,.041)*sun;
      outgoingLight += vec3(.14,.117,.072)*(pool+spot*.52);
      outgoingLight += shine*(.39+noise)*(vec3(.23,.39,.66)*glass+vec3(.89,.82,.59)*lamps+vec3(.63,.58,.49)*entry);
      outgoingLight += vec3(.18,.18,.16)*shine*metal;
      outgoingLight += .145*shine*vec3(1.,.51,.44)*(liftSign+wallSign);
      outgoingLight *= (.19+.81*shade)*mix(.39+.17*dots,1.,shadow);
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
      float visible = step(at.x,.0)*step(${(aisle.apronEnd-aisle.liftToe).toFixed(2)},at.x)*step(ceiling,40.)*side*factor;
      outgoingLight += visible*(.28*light+vec3(.11,.11,.08));
      outgoingLight *= .8+.19*smoothstep(.04,.74,${wall?'min(p.y,3.96-p.y)':'min(p.y+7.84,-3.68-p.y)'});
      float edge = smoothstep(.0,.6,abs(lateral-2.08));
      outgoingLight = outgoingLight * (.92-factor*fade*strip)+factor*fade*fascia*(.38+.24*edge);
    `)
    const frosted=polished(cabinet,group,axis,`
      vec2 p = vMapUv*vec2(1.225,2.79)-vec2(12.19,0.);
      vec2 hit = p+eyeRay.xy*(6.35/max(.1,-eyeRay.z));
      float side = abs(normalize(eyeRay).z);
      float panes = smoothstep(.015,.16,abs(mod(hit.x,1.52)-.76))*smoothstep(-18.,-17.5,hit.x);
      float clear = (1.-smoothstep(6.7,7.3,hit.y))*smoothstep(.0,2.6,hit.y);
      float stepY = clamp((hit.x+8.)*.5,.0,4.32);
      float stair = step(-8.,hit.x)*step(hit.x,.61)*(1.-smoothstep(.0,.29,abs(stepY-hit.y)));
      float down = 1.-smoothstep(.08,1.58,2.78-p.y);
      float wash = 1.-smoothstep(.04,.57,abs(mod(p.x+12.19,1.225)-.61));
      float red = (1.-smoothstep(.05,.46,abs(hit.x+17.9)))*(1.-smoothstep(.09,.28,abs(hit.y-2.88)));
      outgoingLight *= .43+.39*side;
      outgoingLight += vec3(.68,.02,.02)*red;
      outgoingLight += vec3(.38,.29,.12)*down*(.29+wash);
      outgoingLight += vec3(.31,.43,.58)*clear*panes*(1.-stair)*(.97-.85*side);
    `)
    const surfaces=[posters.finish(group),frosted,stone.finish(group),water.finish(group,.87),directions.finish(group,world),grille.finish(group),reflected(true),reflected(false),free]
    return ()=>{for(const f of surfaces)f();floor?.dispose();wall?.dispose();wave?.dispose();screen?.dispose();tile?.dispose()}
  }
  return {paving,stone,water,grille,porcelain,enamel,screen:cabinet,notice:posters.face,sign:directions.face,finish}
}
