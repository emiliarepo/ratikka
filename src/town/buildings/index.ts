import {lampShader} from '../../render/lamplight.js'
import {surroundingsShader} from '../streets/furniture/index.js'
import {exposedBase,groundLine,pavement,uphillSill,wallCoverage,openingMap,openingShader,type Triangle} from './solid/openings.js'
import {frontRows,occupiedBays,type BayPlane,type FrontRow} from './solid/fronts.js'
import {alignSashes,sashFlag} from './stone/survey.js'
import * as T from 'three'
import {clamp} from '../../core/route.js'
import {distantCity,type BuildingColour,type BuildingFinish} from '../ground/distant.js'
import {roofFinish,sheet,setback,soffit,type WallExtent} from './roof.js'
import {windowLight} from './windows.js'
import {hall,unglazed} from './halls.js'
import {finite,list,record} from '../../core/rc.js'
import {dress,neighbours,outlines,skylineRows,type Finish} from './residential/dress.js'
import {blankGable,frontScore,registerFacts} from './residential/typology.js'
import {stationShells} from './residential/stations.js'
import type {Ring} from './solid/outline.js'
import type {PitchedRoof} from './solid/pitched.js'
import type {Sky} from '../../render/weather.js'

interface Building extends BuildingFinish,Finish {
  rings?:unknown
  tri:Int16Array|Int32Array
  renderTri?:Float64Array
  renderSource?:Uint32Array
  mesh?:boolean
  landmark?:string|null
  ratu?:number|null
  year?:number|null
  sompa?:{fronts?:unknown}|null
}
interface BuildingTile {
  h?:Int16Array
  x:number
  z:number
  key?:string
  buildings:readonly unknown[]
}
type WeatherUniforms=Partial<Pick<Sky,'u'>>
interface Plane extends WallExtent,BayPlane {
  finish:number;occupied:number;offset:number
  // Ground heights follow the window cells of this wall.
  grounded:boolean
  triangles:Triangle[]
  nx:number;ny:number;nz:number;distance:number
}
interface Face {q:number;nx:number;ny:number;nz:number;plane:Plane|undefined}
interface Attributes {
  pos:Float32Array;rgb:Float32Array;norm:Float32Array
  field:Float32Array;type:Float32Array
}
type Mesh=T.Mesh<T.BufferGeometry,T.MeshLambertMaterial>
interface BuildingKit {
  build(tile:BuildingTile,suppressed:ReadonlySet<number|string|null|undefined>):Mesh|null
  plaster:T.MeshLambertMaterial
  fronts?:unknown
}
const unrestricted:ReadonlySet<string>=new Set()

function colourTuple(value:unknown):value is BuildingColour {
  if(!list(value)||value.length!==4)return false
  const [wall,w,roof,r]=value
  const color=(item:unknown)=>item===null||finite(item)||typeof item==='string'
  return color(wall)&&color(roof)&&finite(w)&&finite(r)
}

// The shared hydrator owns triangle decoding. This pass consumes only the
// renderer hints it actually understands, without changing the stored tile.
function building(value:unknown):value is Building {
  if(!record(value))return false
  const {id,kind,base,top,seed,tri,mesh,facade,floors,ratu,year,landmark,colour,sompa}=value
  return typeof id==='string'&&typeof kind==='string'&&finite(base)&&finite(top)&&finite(seed)
    &&(tri instanceof Int16Array||tri instanceof Int32Array)&&tri.length%9===0
    &&((value.renderTri===undefined&&value.renderSource===undefined)||
      (value.renderTri instanceof Float64Array&&value.renderSource instanceof Uint32Array&&
       value.renderTri.length===value.renderSource.length*9))
    &&(value.postwar===undefined||typeof value.postwar==='boolean')
    &&(mesh===undefined||typeof mesh==='boolean')
    &&(facade==null||typeof facade==='string')&&(floors==null||finite(floors))
    &&(ratu==null||finite(ratu))&&(year==null||finite(year))
    &&(landmark==null||typeof landmark==='string')
    &&(value.register===undefined||registerFacts(value.register))
    &&(colour==null||colourTuple(colour))&&(sompa==null||record(sompa))
}


const palette:Readonly<Partial<Record<string,readonly number[]>> & {apartment:readonly number[]}>={
  small:      [0x9e9783,0xafaba0,0x897462,0x777d78],
  works:      [0x938982,0xb6b8ae,0x995640,0x919a9f],
  campus:     [0xa25239,0xb36a4c,0x854633,0xb98265],
  civic:      [0xe8ddbf,0xe6c78a,0xc0ad9a,0xcfa77a],
  timber:     [0x985139,0xd3c08e,0x7d978f,0xebe4ce,0xc3ac6f],
  classic:    [0xeac690,0xf1dfbd,0xd8b098,0xebe5ce,0xabbbb0,0xd5a275,0xe9ce90],
  jugend:     [0xe0ab70,0xd6956e,0xdcb77d,0xcaae89,0xb7b680,0xf2dfa8,0xbe8160],
  functional: [0xdad7c8,0xf0e3c2,0xdfc79e,0xd3d1ba,0xca9e7a],
  apartment:  [0xd5d0ba,0xb29980,0xe2daca,0xc5c7bf,0xe4c69e,0xbdaa96],
  waterfront: [0xe5e2d9,0xc2bdb2,0xc78558,0xdfdfdf,0x965840,0x414c4b],
  modern:     [0xd8d6cb,0xe6ded4,0xc8bcac,0xe1e0d5,0xa08273,0x9da2a0],
  office:     [0x9a9287,0x737f86,0xc7b99b,0x727677,0xaaa79c,0xddd4c3],
  garage:     [0x919a9c,0xb8b8b2,0x737e83,0xc0bcb1],
  station:    [0x8d9294,0xa9aaa6,0x6f777b],
  mall:       [0xa79b8c,0x9a9287,0xb3aca0],
  hall:       [0xb7bdbe],
}
const roof=[0x595b5e,0x797676,0x697373,0x525b60,0x6d7476,0x815b4b,0x535e5c,0x455258]
const kind=Object.keys(palette)
const hash=(v:number)=>{
  v=(Math.imul(v^v>>>16,0x7feb352d))
  v=(Math.imul(v^v>>>15,0x846ca68b))
  return (v^v>>>16)>>>0
}
const color=new T.Color()
// A masonry frame does not imply a bare red facade. Plaster and pale
// brick are common in the inner city and the contemporary harbour blocks.
function bareBrick(b:BuildingFinish){
  if(b.facade!=='brick')return false
  if(['classic','jugend','functional','civic'].includes(b.kind))return b.seed%6===0
  return true
}
function gradeSwatch(b:BuildingFinish,fallback:number,offset:0|2=0){
  const c=b.colour
  if(!c)return fallback
  const sample=c[offset]
  if(!sample)return fallback
  const support=offset===0?c[1]:c[3]
  const weight=support>=.65?.87:support>=.45?.59:.22
  return color.setHex(fallback).lerp(new T.Color(sample),weight).getHex()
}
// Geometry 20 predates the OSM use finishes. Keep the same swatches on rebuilt tiles.
type TapiolaFinish='office'|'modern'|'apartment'|'works'
const tapiola:ReadonlyMap<string,TapiolaFinish>=new Map<string,TapiolaFinish>([
  ['bw45768233','office'],['bw45768241','office'],['bw542372266','office'],
  ['bw713901958','office'],['bw791123148','office'],['bw1175012008','office'],
  ['bw83631650','modern'],['bw129693726','modern'],['bw147105346','modern'],
  ['bw496361774','modern'],['bw496361775','modern'],['bw496361776','modern'],
  ['bw713901959','modern'],['bw713901960','modern'],['bw713901961','modern'],
  ['bw931664030','modern'],['bw1012764543','modern'],['bw1012764544','modern'],
  ['bw1012764545','modern'],['bw1012764546','modern'],['bw1177599780','modern'],
  ['bw45768278','apartment'],['bw408585872','apartment'],['br384628','apartment'],
  ['bw537343831','works'],
])
function tapiolaFinish(b:BuildingFinish & Pick<Building,'year'|'ratu'|'landmark'>){
  if(b.year||b.ratu||b.landmark||b.facade||b.postwar)return
  const finish=tapiola.get(b.id)
  if(b.kind==='classic'||b.kind===finish)return finish
}

// The two wings facing Tapuliaukio share a brick arcade and commercial glazing.
const tapuli:ReadonlySet<string>=new Set(['br1326897','bw37791445'])
// Plain extrusions take their type from the packed use, size and neighbourhood.
// Surveyed shells and buildings with their own finish keep it.
export const ordinary=(b:{id:string})=>!hall(b.id)&&!stationShells.has(b.id)&&!tapiola.has(b.id)&&!tapuli.has(b.id)

function swatch(b:BuildingFinish & Finish){
  const own=hall(b.id)
  if(own)return own.wall
  if(b.tint)return gradeSwatch(b,b.tint.wall)
  const finish=tapiolaFinish(b)
  if(finish==='office')return gradeSwatch(b,0xe3e2da)
  if(finish==='modern')return gradeSwatch(b,0xeeede7)
  const k=finish??b.kind
  const brick=k==='campus'||k==='works'?
    [0x9a6050,0x9e5945,0xa26b58,0xb78064,0xa57462,0x934c40]:
    [0xd6c6b1,0xa86c57,0xb6977a,0xe1d8ce,0x98675b,0x856659,0xb78665,0xcbac8f,0xaa8268,0x977263,0xd3c6b5]
  const a=bareBrick(b)?brick:palette[k]||palette.apartment
  return gradeSwatch(b,a[hash(b.seed)%a.length])
}
function metal(b:BuildingFinish & Finish){
  const own=hall(b.id)
  if(own)return own.roof
  if(b.tint)return gradeSwatch(b,b.tint.roof,2)
  if(b.kind==='jugend'&&b.seed%5===1)return 0x507d70
  if(b.kind==='timber'&&b.seed%3===0)return 0x98452c
  return gradeSwatch(b,roof[hash(b.seed+17)%roof.length],2)
}

const vary=`
  varying vec4 vField;
  flat varying vec4 vType;
  flat varying int vOffset;
  varying vec3 vSurface, vRealNormal;
`
const head=vary+openingShader+`
  uniform sampler2D grains;
  uniform vec2 wallGrain;
  uniform vec3 skyMid,cloudShade,skyTop,sunlight,sunDir;
  uniform float t,night,rain,snow,sunBright,high,lowSun,closed;
  float hash(vec2 p){return texelFetch(grains,ivec2(mod(floor(p),256.)),0).r;}
  float noise(vec2 p){return texture2D(grains,p/256.).x;}
  // Each shop closes at its own time and leaves a dim light on.
  float trading(vec2 shop){return mix(1.,.2,step(hash(shop)+.004,closed));}
  float line(float d,float w,float aa){return 1.-smoothstep(w-aa,w+aa,d);}
  // Render, stone and brick as weather leaves them. P is metres along and up
  // the wall. Octaves are turned against each other to hide the noise grid,
  // and each one fades into its own average before it reaches a pixel.
  vec3 weathered(vec3 wall,vec2 p,vec3 n,float seed,float dist,float fromTop,float rise,bool smoothWall){
    const mat2 turn=mat2(.8,.6,-.6,.8);
    vec2 q=turn*p+seed*3.7;
    float amount=smoothWall?.55:1.;
    float broad=noise(q*.31)*.55+noise(turn*q*.83+9.)*.45-.5;
    float patchy=noise(turn*p*2.3+seed*41.)*.6+noise(q*5.1)*.4-.5;
    wall*=1.+amount*(.30*broad+.13*patchy);
    // Old repairs dried a slightly different colour.
    float repair=smoothstep(.70,.76,noise(q*.21+31.)*.8+noise(q*1.9)*.2);
    wall=mix(wall,wall*vec3(1.07,1.055,1.02),repair*amount);
    // Rain draws soot down from the eaves in long narrow runs.
    float runs=smoothstep(.50,.86,noise(vec2(p.x*3.3+seed*11.,p.y*.11))*.62+noise(vec2(p.x*9.1,p.y*.23+seed))*.38);
    float reach=exp(-max(0.,fromTop)*.42)*.8+.2;
    wall*=1.-amount*.34*runs*reach*vec3(.92,1.,1.12);
    // Splash and road dust at the foot of the wall.
    float splash=(1.-smoothstep(.0,.62+.5*patchy,rise))*(.55+.45*noise(q*3.7));
    wall=mix(wall,wall*vec3(.70,.66,.60),splash*.62);
    float close=1.-smoothstep(14.,52.,dist);
    if(close>0.){
      // Trowelled relief, lit from the side the sun is on.
      vec2 side=vec2(dot(sunDir.xz,vec2(-n.z,n.x)),sunDir.y);
      side*=.42/max(.3,length(side));
      float relief=noise(p*31.-side)-noise(p*31.+side)+.7*(noise(q*13.-side)-noise(q*13.+side));
      float grit=noise(q*67.)-.5;
      wall*=1.+close*amount*(relief*.16*(.35+.65*sunBright)+grit*.10);
    }
    return wall;
  }
  // Coated sheet in metres along and up the wall: upright profile, wide flat
  // panels, or shallow horizontal profile. Detail fades before it can shimmer.
  vec3 clad(vec3 wall,vec2 p,float pattern,float dist){
    vec2 size=pattern<.5?vec2(1.15,99.):pattern<1.5?vec2(6.,1.2):vec2(6.,99.);
    vec2 q=p/size,aa=max(fwidth(p),vec2(.002));
    float tone=.95+.1*hash(floor(q)+7.);
    vec2 gap=min(fract(q),1.-fract(q))*size;
    vec2 joint=(1.-smoothstep(vec2(.012),vec2(.012)+aa,gap))*min(vec2(1.),.03/aa);
    float along=pattern<.5?p.x*4.:p.y*5.;
    float fold=pattern>.5&&pattern<1.5?0.:cos(6.2831853*along)*(1.-smoothstep(.18,.5,fwidth(along)));
    float dust=noise(vec2(p.x*.9,p.y*.12)+3.)-.5;
    return wall*mix(1.,tone,1.-smoothstep(60.,180.,dist))*(1.+.09*fold+.10*dust)*(1.-.38*max(joint.x,joint.y));
  }
  vec3 halls(vec3 wall,vec2 p,float rise,float headRoom,vec3 n,vec3 v,vec3 refl,float dist,float seed,out vec3 glow){
    glow=vec3(0.);
    vec3 base=wall;
    // Long walls change shade from one building phase to the next.
    if(mod(seed,5.)<3.)wall*=mix(1.,.72,step(.6,hash(vec2(floor(p.x/12.),seed))));
    wall=clad(wall,p,mod(seed,3.),dist);
    vec2 wp=vField.xy,cell=floor(wp),uv=wp-cell,dd=max(fwidth(wp)*.68,vec2(.0002));
    // A darker or lighter band under the roof edge.
    if(mod(seed,4.)<2.)wall=mix(wall,mod(seed,8.)<4.?base*.45:mix(base,vec3(.8),.6),line(headRoom,.13,dd.y));
    float kerb=max(.04,wp.y-rise+.10),concrete=1.-smoothstep(kerb-dd.y,kerb+dd.y,wp.y);
    wall=mix(wall,vec3(.36,.355,.34)*(.88+.24*noise(p*1.9)),concrete);
    if(vOffset<=0||cell.x<0.||cell.x>=vField.w||wp.y<0.||wp.y>=vField.z)return wall;
    vec4 bay=openingAt(vOffset+int(cell.x)*int(vField.z+.5)+int(cell.y));
    if(bay.x==0.)return wall;
    float x=abs(uv.x-.5),reach=bay.x>.49?.6:bay.x;
    float inner=smoothstep(-dd.x,dd.x,reach-x)*smoothstep(-dd.y,dd.y,min(uv.y-bay.y,bay.z-uv.y));
    if(bay.w>.9){
      // Sectional door with a row of small lights.
      float slat=line(abs(fract((uv.y-bay.y)*8.)-.5),.44,dd.y*8.);
      vec3 door=mix(vec3(.50,.52,.53),base,mod(seed,2.)*.4)*(.7+.3*slat);
      float lights=line(abs(uv.y-bay.y-(bay.z-bay.y)*.62),.028,dd.y)*line(abs(fract(uv.x*7.)-.5),.36,dd.x*7.)*line(x,bay.x*.86,dd.x);
      door=mix(door,vec3(.07,.09,.10),lights);
      float rim=smoothstep(-dd.x,dd.x,reach+.02-x)*smoothstep(-dd.y,dd.y,bay.z+.02-uv.y)*step(bay.y,uv.y);
      return mix(mix(wall,vec3(.12),rim),door,inner);
    }
    bool shop=bay.w>.5;
    float fres=.12+.7*pow(1.-max(0.,dot(n,v)),3.);
    vec3 reflected=mix(vec3(.05,.08,.09),mix(skyMid,skyTop,.27),smoothstep(.08,.16,refl.y));
    #ifdef STREET_MIRROR
      if(inner>.01&&dist<120.)reflected=streetSeen(vSurface+n*.2,refl);
    #endif
    float mullion=line(abs(fract(uv.x*4.+.5)-.5),.022,dd.x*4.);
    if(shop)mullion=max(mullion,line(abs(uv.y-bay.z+.13),.007,dd.y));
    mullion*=1.-smoothstep(.02,.12,dd.x);
    float shelf=noise(vec2(floor(uv.x*8.)+cell.x*8.,floor(uv.y*9.))+seed);
    vec3 glass=(shop?vec3(.13,.12,.10):vec3(.05,.06,.065))*(.6+.8*shelf);
    float pane=inner*(1.-mullion);
    glow=(reflected*fres+vec3(1.,.82,.55)*night*(shop?.75*trading(vec2(seed,91.)):.25*step(.5,hash(cell+seed))))*pane;
    return mix(mix(wall,vec3(.10,.105,.11),inner),glass,pane);
  }
  vec3 windows(vec3 wall,out vec3 glow){
    float style=vType.x,seed=mod(vType.y,256.);
    bool grounded=vType.y>255.5;
    bool ground=vField.y<1.;
    bool civic=style==3.;
    bool wood=style==4.;
    bool historic=style>=5.&&style<=6.;
    bool jugend=style==6.;
    bool classic=style==5.||civic;
    bool funz=style==7.;
    bool mall=style==14.;
    bool office=style==11.||mall;
    bool works=style==1.;
    bool newbuild=style>=9.;
    bool tower=office||newbuild;
    bool shop=ground&&vField.w>1.5&&(historic||funz||office||style==9.);
    int flags=int(vType.z);
    bool brick=(flags&1)!=0;
    bool balcony=(style==8.||style==9.||style==10.)&&!ground&&mod(floor(vField.x)+seed,3.)<.1;
    vec2 wp=vField.xy;
    vec2 dd=max(fwidth(wp)*.68,vec2(.0002));
    vec2 cell=floor(wp);
    vec2 uv=wp-cell;
    float glassID=hash(cell+seed);
    float fullRow=hash(vec2(seed,cell.y));
    vec3 n=normalize(vRealNormal);
    vec3 eye=cameraPosition-vSurface;
    float dist=length(eye);
    vec3 v=eye/dist;
    vec3 refl=reflect(-v,n);
    float fade=smoothstep(.04,.44,dd.x+dd.y);
    float close=1.-smoothstep(40.,149.,dist);
    float x=abs(uv.x-.5),y=uv.y;
    float floorNo=max(.1,vField.z);
    float headRoom=floorNo-wp.y;
    // Grounding and the separate, often rusticated granite plinth.
    // Dressed buildings carry the ground line outside each wall.
    float soil=0.;
    if(grounded&&vField.w>.9){
      float at=clamp(wp.x,0.,vField.w-.001);
      vec4 line=openingAt(vOffset+int(vField.w+.5)*int(floorNo+.5)+int(at));
      float part=fract(at)*3.;
      soil=(part<1.?mix(line.x,line.y,part):part<2.?mix(line.y,line.z,part-1.):mix(line.z,line.w,part-2.))*2.5-1.25;
    }
    float rise=wp.y-soil;
    wall*=mix(high>0.?.42:.46,1.,smoothstep(-.05,high>0.?.42:.36,rise));
    wall*=1.-.11*smoothstep(.24,.0,headRoom);
    wall*=wallGrain.x+wallGrain.y*noise(vSurface.xz*.19+vSurface.y*.11);
    vec2 metres=vec2(dot(vSurface.xz,vec2(-n.z,n.x)),vSurface.y);
    if(high>0.&&style!=11.)wall=weathered(wall,metres,n,seed,dist,headRoom*3.2,rise*3.2,brick||wood||newbuild);
    // Continuous folded sheet on parking garages. Window bays
    // otherwise restart on each small facet of the surveyed cylinder.
    if(vType.z<-.5){
      glow=vec3(0.);
      if(vType.z<-2.5)return clad(wall,vec2(dot(vSurface.xz,vec2(-n.z,n.x)),vSurface.y),1.,dist)
        *mix(vec3(.62,.64,.66),vec3(1.),smoothstep(.10,.18,wp.y));
      vec2 rib=vSurface.xz*4.;
      vec2 wave=cos(6.2831853*rib)*(1.-smoothstep(vec2(.20),vec2(.52),fwidth(rib)));
      float fold=dot(wave,n.zx*n.zx);
      float seam=line(abs(y-.08),.018,dd.y);
      float vent=line(abs(y-.76),.105,dd.y);
      float light=.89+.11*fold-.24*seam-.36*vent;
      return wall*light*mix(vec3(.58,.61,.64),vec3(.86,.95,1.),smoothstep(.10,.18,wp.y));
    }
    // Station cladding uses large sheets in metres, whatever the storey height.
    if(style==13.){
      vec2 along=vec2(vSurface.x*n.z-vSurface.z*n.x,vSurface.y)/vec2(1.45,2.6);
      vec2 joint=min(fract(along),1.-fract(along))*vec2(1.45,2.6);
      vec2 aa=max(fwidth(along)*vec2(1.45,2.6),vec2(.003));
      vec2 gap=(1.-smoothstep(vec2(.008),vec2(.008)+aa,joint))*min(vec2(1.),.02/aa);
      float sheet=mix(.93,1.08,hash(floor(along)+seed));
      float edge=1.-max(0.,dot(n,v));
      // Seen along its length the anodised sheet turns silver.
      glow=mix(skyMid,skyTop,.4)*(.03+.62*edge*edge*edge)*(1.-night*.8);
      return wall*mix(1.,sheet,close)*(1.-.45*max(gap.x,gap.y));
    }
    if(mall&&cell.y>=2.){
      glow=vec3(0.);
      float strip=hash(vec2(floor(wp.x*2.),seed));
      float seam=line(min(fract(wp.x*2.),1.-fract(wp.x*2.)),.02,dd.x*2.);
      float weave=.5+.5*sin(vSurface.y*42.)*(1.-smoothstep(.02,.09,fwidth(vSurface.y)));
      vec3 pale=vec3(.70,.70,.68),perforated=vec3(.27,.255,.235)*(.82+.3*weave);
      vec3 panel=mix(perforated,pale,step(.5,strip));
      float soffit=smoothstep(.0,.05,wp.y-2.);
      return panel*(1.-.35*seam)*mix(.45,1.,soffit)*(1.-.3*line(headRoom,.05,dd.y));
    }
    if(style==15.)return halls(wall,metres,rise,headRoom,n,v,refl,dist,seed,glow);
    float footed=grounded?max(.05,soil+.11):.168;
    if(grounded){
      if(wp.y<footed){
        // Cast concrete from the soil up to just above the floor.
        vec3 slab=vec3(.33,.325,.31)*(.9+.2*noise(metres*vec2(1.7,2.9)+seed));
        slab*=1.-.35*(1.-smoothstep(.0,.05,rise));
        slab*=1.-.4*line(footed-wp.y,.012,dd.y);
        glow=vec3(0.);
        wall=slab;
      }
    }else if(wp.y<.21&&!office){
      vec3 plinth=mix(wall,vec3(.236,.209,.179),.65);
      vec2 block=vec2(wp.x*2.35,wp.y*6.5+.22);
      block.x+=.5*mod(floor(block.y),2.);
      float join=1.-smoothstep(.0,.038,min(fract(block.x),fract(block.y)));
      plinth*=.76+.31*hash(block);
      wall=mix(plinth*(1.-close*.49*join),wall,smoothstep(.156,.18,wp.y));
    }
    if(brick&&wp.y>(grounded?footed:.17)){
      vec2 tile=vec2(wp.x*10.,vSurface.y*11.);
      tile.x+=.5*mod(floor(tile.y),2.);
      vec2 d=min(1.-fract(tile),fract(tile));
      float grout=1.-smoothstep(.01,.079,min(d.x*2.4,d.y));
      grout=mix(grout,.12,smoothstep(.003,.019,max(dd.x,dd.y)));
      wall*=mix(1.,.82+.37*hash(tile)+.33*grout,close*(1.-smoothstep(.005,.04,max(dd.x,dd.y))));
    }else if(wood&&wp.y>(grounded?footed:-99.)){
      wall*=1.-.21*close*line(abs(fract(wp.x*12.)-.5),.05,dd.x*5.);
    }else if(!newbuild&&(historic||civic||funz)){
      if(ground||classic){
        float band=fract(wp.y*(ground?7.:5.));
        wall*=1.-(ground?.26:.09)*(1.-fade)*line(abs(band-.08),.043,dd.y*5.);
      }
      float course=abs(wp.y-1.024);
      wall*=1.-.31*line(course,.033,dd.y);
      wall=mix(wall,vec3(.86,.77,.60),line(abs(wp.y-1.068),.021,dd.y)*.71);
      wall*=1.-.22*line(abs(headRoom-.145),.032,dd.y);
      if(historic||civic){
        float crown=line(abs(headRoom-.079),.044,dd.y);
        float dental=mix(step(.51,fract(uv.x*6.)),.49,smoothstep(.02,.09,dd.x));
        wall*=1.+crown*(.15+.22*dental);
      }
    }else if(style>=8.&&style<11.){
      wall*=1.-.14*line(min(uv.y,1.-uv.y),.004,dd.y);
      wall*=1.-.086*line(min(uv.x,1.-uv.x),.006,dd.x);
    }
    glow=vec3(0.);
    if(style==.0||wp.y<0.||wp.y>=floorNo||vField.w<.91||headRoom<.05)return wall;
    if(cell.x<0.||cell.x>=vField.w)return wall;
    if(ground&&flags>1&&cell.x<23.&&
       (flags&(2<<int(cell.x)))!=0)return wall;
    float halfW=shop?.417:office?.441:works?.348:historic?.244:funz?.301:tower?.319:wood?.242:civic?.258:.284;
    float sill=shop?.103:balcony?.13:works?.40:office?.205:.225;
    float lintel=shop?.85:civic?.812:jugend?.824:historic?.777:office?.871:.766;
    if(vType.w<-.5){halfW*=.80;sill+=.057;}
    bool entry=ground&&!grounded&&abs(cell.x-floor(vField.w*.51))<.1;
    if(entry){sill=.012;halfW=shop?.32:.284;}
    float rhythm=0.;
    bool plainPane=false;
    if(vOffset>0){
      vec4 bay=openingAt(vOffset+int(cell.x)*int(floorNo+.5)+int(cell.y));
      if(bay.x==0.)return wall;
      // A raised sill or a wall cut can leave room only for the glass.
      plainPane=bay.w>.25&&bay.w<.4;
      if(plainPane)shop=false;
      if(bay.y>sill+.005||plainPane)balcony=false;
      halfW=bay.x;sill=bay.y;lintel=bay.z;rhythm=bay.w;
      // A door starts within a few centimetres of the soil. Windows do not.
      if(grounded&&ground)entry=sill<soil+.1&&sill<.2;
    }
    // Water leaves the ends of each sill and streaks the render below.
    if(high>0.&&!ground&&!balcony&&uv.y<sill){
      float ends=line(abs(x-halfW-.012),.022+.02*noise(metres*vec2(7.,.9)),dd.x+.012);
      float below=(sill-uv.y)*3.2;
      float dirt=noise(vec2(metres.x*13.,metres.y*.35)+seed);
      wall*=1.-(1.-fade)*(.26*ends+.13*step(x,halfW)*dirt)*exp(-below*2.1)*(tower?.5:1.);
    }
    bool arched=(civic||historic)&&(ground||jugend&&headRoom<1.01);
    if(arched){
      float a=clamp(x/halfW,.0,1.);
      lintel-=.175*(1.-sqrt(max(0.,1.-a*a)));
    }
    vec2 edge=vec2(halfW-x,min(y-sill,lintel-y));
    float inner=smoothstep(-dd.x,dd.x,edge.x)*smoothstep(-dd.y,dd.y,edge.y);
    float rimW=historic?.051:rhythm>.8?.036:.021;
    float outer=smoothstep(-dd.x,dd.x,edge.x+rimW)*smoothstep(-dd.y,dd.y,edge.y+rimW*.71);
    float crown=max(.0,outer-inner);
    // Keep stair bays aligned from floor to floor. All finishes stay on
    // the admitted wall, including the return beside a recessed balcony.
    float facade=mod(seed,7.);
    bool landing=rhythm>.5&&rhythm<.8;
    if(landing){
      vec3 tile=facade<3.?vec3(.105,.181,.177):facade<5.?vec3(.257,.14,.091):vec3(.258,.279,.268);
      float strip=line(x,halfW+.039,dd.x);
      wall=mix(wall,tile*(.74+.4*y),strip*(1.-fade)*.79);
      wall*=1.-.26*strip*line(abs(y-lintel-.028),.02,dd.y);
    }else if(!ground&&office&&!plainPane){
      float backing=line(x,halfW+.018,dd.x);
      vec3 metal=facade<3.?vec3(.095,.145,.16):vec3(.226,.217,.207);
      wall=mix(wall,metal,backing*(1.-fade)*.79);
      wall*=1.+.26*line(abs(y-sill+.021),.012,dd.y)*backing;
    }else if(balcony){
      float recess=line(x,.425,dd.x)*line(abs(y-.494),.448,dd.y);
      float returnSide=smoothstep(.29,.419,x);
      wall*=1.-recess*(.31+.25*returnSide+.18*y)*(1.-fade);
    }
    // Moulded lintels and sill caps. Relief is dark on the underside.
    vec3 trim=brick?vec3(.555,.465,.37):mix(vec3(.94,.895,.807),wall,.37);
    if(classic||jugend||civic||wood){
      float cap=line(abs(y-sill+.038),.015,dd.y)*line(x,halfW+.071,dd.x);
      float shadow=line(abs(y-sill+.065),.016,dd.y)*line(x,halfW+.058,dd.x);
      wall=mix(wall,trim*.91,max(cap,crown*.88));
      wall*=1.-.29*shadow;
      if(classic&&!ground){
        float over=lintel+.071-(x*.132);
        if(facade<3.)over=lintel+.054;
        if(facade>=5.)over-=x*x*.41;
        float capWidth=line(x,halfW+.054,dd.x);
        wall=mix(wall,trim,line(abs(y-over),.024,dd.y)*capWidth);
        wall*=1.-.19*capWidth*line(abs(y-over+.028),.012,dd.y);
      }
      if(arched&&headRoom>.4){
        float key=line(x,.039+.048*max(y-lintel,0.),dd.x)*line(abs(y-lintel-.042),.044,dd.y);
        wall=mix(wall,trim*1.17,key*(1.-fade)*.75);
      }
    }else wall*=1.-.29*crown;
    vec2 ang=vec2(dot(v,vec3(n.z,0.,-n.x)),v.y)/max(.21,dot(v,n));
    vec2 inset=vec2(uv.x,y)-ang*vec2(.034,.025);
    vec2 reveal=vec2(halfW-abs(inset.x-.5),min(inset.y-sill,lintel-inset.y));
    float pane=smoothstep(-dd.x,dd.x,reveal.x-.016)*smoothstep(-dd.y,dd.y,reveal.y-.015);
    float room=hash(cell+seed+27.);
    float tint=hash(cell+seed+53.);
    vec2 inside=inset-ang*.094;
    vec3 interior=mix(vec3(.035,.045,.054),vec3(.166,.128,.09),tint*.84);
    if(close>.01){
      // Single-ray box-room parallax behind glass for authentic architectural depth.
      float roomD=.42+.34*room;
      vec2 back=inset-ang*(.11+roomD*.38);
      float ceiling=smoothstep(lintel-.06,lintel+.02,back.y);
      float floorBand=1.-smoothstep(sill-.02,sill+.08,back.y);
      float shelf=smoothstep(.25,.75,sin(back.x*22.+seed*3.1))*smoothstep(.3,.7,back.y);
      vec3 backWall=mix(interior*.78,interior*1.28,shelf*.45);
      backWall=mix(backWall,vec3(.58,.54,.47),ceiling*.55);
      backWall=mix(backWall,vec3(.11,.09,.08),floorBand*.55);
      interior=mix(interior,backWall,close*.85);
    }
    // Homes and offices draw curtains and blinds. Shops show their goods.
    float curtain=shop?0.:(1.-smoothstep(.07,.14,abs(abs(inside.x-.5)-halfW+.03)))*step(.32,room);
    interior=mix(interior,vec3(.41,.37,.31),curtain*.74);
    float blind=shop?0.:step(.72,room)*smoothstep(.3+glassID*.44,.33+glassID*.44,y);
    interior=mix(interior,vec3(.63,.59,.488),blind*.85);
    float skyRise=.1+.14*hash(vec2(floor(atan(refl.x,refl.z)*24.),seed));
    float skyFade=smoothstep(skyRise-.019,skyRise+.019,refl.y);
    vec3 reflected=mix(vec3(.045,.078,.092),mix(skyMid,skyTop,.27),skyFade);
    float specAA=1.-smoothstep(.05,.36,dd.x+dd.y);
    float specExp=mix(18.,56.,specAA);
    #ifdef STREET_MIRROR
      // Old panes sit a little out of true, so each shows its own slice.
      vec3 lean=(vec3(hash(cell+seed+71.),hash(cell+seed+83.),hash(cell+seed+97.))-.5)*.03;
      if(inner*pane*(1.-fade)>.01)reflected=streetSeen(vSurface+n*.2,normalize(refl+lean));
    #endif
    reflected+=sunlight*pow(max(0.,dot(refl,sunDir)),specExp)*sunBright*mix(.38,.92,specAA);
    reflected+=sunlight*pow(max(0.,dot(refl,sunDir)),150.)*sunBright*.95*specAA;
    float fres=.25+.63*pow(1.-max(.0,dot(n,v)),3.);
    vec3 glass=interior*.40+vec3(.007,.027,.039);
    if(shop)glass=mix(glass,vec3(.051,.077,.081),.58);
    float lamp=shop?1.:step(office?.65:.54,glassID);
    vec3 warmth=mix(vec3(1.,.43,.13),vec3(1.,.78,.41),tint);
    // Three neighbouring bays belong to the same shop.
    float lit=lamp*(shop?(.24*step(.12,glassID)+night)*trading(vec2(floor(cell.x/3.)+seed,91.)):night)*(1.-curtain*.44)*(.42+.37*room);
    ${windowLight}
    if(entry){
      float timber=(1.-smoothstep(.30,.31,y));
      glass=mix(glass,vec3(.129,.058,.027),timber*.86);
      lit*=1.-timber;
    }
    float rail=historic||wood?.013:office?.009:.011;
    float vertical=line(abs(inset.x-.5),rail,dd.x);
    if(!shop&&!office&&!historic&&glassID>.33)vertical=line(abs(inset.x-.372),.013,dd.x);
    float transom=line(abs(inset.y-(shop?.727:.61)),.011,dd.y);
    if(newbuild&&!shop||works)transom*=.24;
    if(office||works)vertical=max(vertical,line(abs(abs(inset.x-.5)-.238),.009,dd.x));
    bool postwar=rhythm>.1&&rhythm<.25;
    if(postwar){
      // A narrow opening light beside the fixed picture window.
      vertical=line(abs(inset.x-.5-halfW*.49),.017,dd.x);
      transom*=smoothstep(.15,.19,inset.x-.5);
    }else if(rhythm>.8){
      // A paired casement with a masonry pier and a common recessed head.
      float pier=line(x,.041,dd.x);
      // The pier stops at the frame instead of running up the whole storey.
      wall=mix(wall,trim,pier*.26*outer);
      inner*=1.-pier;
      vertical=line(abs(abs(inset.x-.5)-.194),.011,dd.x);
    }else if(rhythm>.5){
      vertical=line(abs(inset.x-.5),.016,dd.x);
      transom=line(abs(inset.y-.52),.019,dd.y);
    }
    float muntins=clamp(max(vertical,transom),.0,1.)*(1.-fade);
    float aperture=inner*pane*(1.-muntins);
    vec3 frame=wood||classic?vec3(.62,.54,.42):(funz||style==8.?vec3(.54,.51,.46):vec3(.064,.062,.06));
    vec3 setIn=mix(wall*.36,frame,pane);
    vec3 result=mix(wall,setIn,inner);
    result=mix(result,glass,aperture);
    glow=(reflected*fres*(.67+.26*fullRow)+warmth*lit)*aperture;
    float streetBounce=1.-smoothstep(.0,2.2,wp.y);
    glow+=(sunlight*sunBright*.032+vec3(1.,.68,.36)*night*.028)*streetBounce*(1.-aperture)*wall;
    if(rain>.01){
      float dampFres=.03+.18*pow(1.-max(0.,dot(n,v)),4.);
      glow+=mix(skyMid,skyTop,.3)*dampFres*rain*(1.-aperture)*(1.-snow)*.42;
    }
    // A passing tram sees fascia, painted metal mullions and recessed shop glass.
    if(shop){
      float sign=line(abs(y-.919),.044,dd.y)*line(x,.487,dd.x);
      vec3 enamel=mod(seed,3.)<1.?vec3(.045,.148,.135):mod(seed,3.)<2.?vec3(.24,.062,.031):vec3(.034,.062,.088);
      result=mix(result,enamel,sign);
    }
    if(balcony){
      float width=line(x,.434,dd.x);
      float rail=line(abs(y-.412),.015,dd.y)*width;
      float ledge=line(abs(y-.086),.023,dd.y)*width;
      float lower=line(x,.423,dd.x)*line(abs(y-.25),.15,dd.y);
      float posts=line(abs(fract(uv.x*13.)-.5),.11,dd.x*10.);
      float grille=posts*(1.-smoothstep(.012,.066,dd.x));
      vec3 screen=vec3(.168,.187,.178);
      if(postwar){
        vec3 enamel=facade<3.?vec3(.052,.185,.185):facade<5.?vec3(.32,.107,.061):vec3(.19,.254,.318);
        screen=enamel*(.79+.61*y+.15*grille);
        grille=1.;
      }else if(newbuild&&facade<5.){
        grille=.58+.39*line(abs(x-.205),.009,dd.x);
        screen=mix(vec3(.103,.166,.154),reflected,.42);
      }else if(facade>=5.){
        grille=.97;
        screen=mix(trim,wall,.4)*(.72+.62*y);
      }
      grille=max(max(ledge,rail),grille*lower);
      result=mix(result,mix(screen,trim,max(rail,ledge)),grille);
      glow*=1.-grille;
    }
    return mix(result,wall*.79,fade*.75);
  }
`

const finish=`
  #include <color_fragment>
  vec3 glowWindow=vec3(0.);
  if(vType.x>=0.){
    vec3 walls=windows(diffuseColor.rgb,glowWindow);
    diffuseColor.rgb=walls;
  }else if(vType.x< -2.5){
    // Matt plaster. A ceiling sees the ground and never mirrors the sky.
    diffuseColor.rgb*=mix(.93,1.04,noise(vSurface.xz*.8));
  }else{
    vec2 uvRoof=vSurface.xz;
    float fade=1.-smoothstep(75.,255.,length(cameraPosition-vSurface));
    float pitch=max(fwidth(vField.x),.005);
    float seam=abs(fract(vField.x)-.5);
    float rib=line(seam,.028,pitch*.55)*(1.-smoothstep(.08,.56,pitch));
    float wear=noise(uvRoof*.62+vSurface.y*.11);
    diffuseColor.rgb*=mix(.90,1.08,wear)*(1.-.24*rib*fade*vField.w);
    if(vType.x< -1.5){
      // Small elevated casings have a folded cap and a shadow at the foot.
      float base=smoothstep(.0,.32,vField.y);
      float cap=1.-smoothstep(.08,.16,vField.z);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.183,.19,.19),.38)
                       *(.67+.33*base+.18*cap);
    }
    float cover=smoothstep(.47,.78,vRealNormal.y)*snow;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.744,.81,.865),cover*.91);
    if(cover<.85){
      vec3 rn=normalize(vRealNormal);
      vec3 rv=normalize(cameraPosition-vSurface);
      vec3 rh=normalize(rv+sunDir);
      float rfres=.06+.94*pow(1.-max(dot(rn,rv),0.),4.5);
      float rspec=pow(max(dot(rn,rh),0.),42.)*sunBright*max(dot(rn,sunDir),0.);
      float metalMask=(1.-cover*.92)*(1.-.35*rib*fade);
      glowWindow+=(sunlight*rspec*.55+mix(skyMid,skyTop,.35)*rfres*(.20+.18*(1.-night)))*metalMask;
    }
  }
  totalEmissiveRadiance+=glowWindow;
`

function material(weather:WeatherUniforms,map:T.DataTexture|null=null){
  const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  mat.userData.panes=true
  mat.customProgramCacheKey=()=> 'helsinki-facade-12'
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,weather.u,{openings:{value:map}})
    shader.vertexShader=vary+'attribute vec4 fieldInfo; attribute vec4 houseInfo;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vSurface=position;
      vRealNormal=normal;
      vField=fieldInfo;
      vType=houseInfo;
      vOffset=int(abs(houseInfo.w))/4;
      vType.w=sign(houseInfo.w)*mod(abs(houseInfo.w),4.);
    `)
    shader.fragmentShader=surroundingsShader+alignSashes(head)+shader.fragmentShader.replace('#include <color_fragment>',finish)
    if(weather.u&&'lampMap' in weather.u)shader.fragmentShader=lampShader+shader.fragmentShader.replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
      reflectedLight.indirectDiffuse+=diffuseColor.rgb*lamplight(vSurface,normalize(vRealNormal));`)
  }
  return mat
}

// An underside above the datum can be a through passage or a split floor.
// Require a horizontal floor just inside the existing door as well.
function supportedFloor(b:Building,x:number,z:number){
  if(b.renderTri)return false
  const a=b.tri,base=Math.round(b.base*100)
  let supported=false
  for(let i=0;i<a.length;i+=9){
    const u=a[i+3]-a[i],v=a[i+5]-a[i+2],w=a[i+6]-a[i],t=a[i+8]-a[i+2]
    const area=u*t-v*w
    if(area<=0)continue
    if(a[i+1]!==base||a[i+4]!==base||a[i+7]!==base)return false
    const dx=x*100-a[i],dz=z*100-a[i+2]
    const r=dx*t-dz*w,s=u*dz-v*dx
    if(r>=0&&s>=0&&r+s<=area)supported=true
  }
  return supported
}

interface Entry {
  x:number;z:number;nx:number;nz:number
  floor:number;before:number;after:number;low:number;high:number
}

// Bound every triangle under the door and the first half metre outside.
// Using all enclosing grid vertices overestimates relief on a diagonal,
// which is preferable to treating a bank or a ramp as a level landing.
function threshold(building:Building,h:Int16Array,p:Plane,center:number,radius:number,floor:number,step:number,
                   head:number,cx:number,cz:number,inspect?:(entry:Entry)=>void){
  const det=p.dx*p.nz-p.dz*p.nx
  if(!(Math.abs(det)>.99&&radius>0&&radius<4&&h.length===193**2))return 3
  const d=p.distance*.01
  const x=(center*p.nz-d*p.dz)/det,z=(d*p.dx-center*p.nx)/det
  const a=Math.abs(radius*p.nz/det),b=Math.abs(radius*p.nx/det)
  const left=Math.floor(96+x-a+Math.min(0,.5*p.nx)),right=Math.ceil(96+x+a+Math.max(0,.5*p.nx))
  const start=Math.floor(96+z-b+Math.min(0,.5*p.nz)),end=Math.ceil(96+z+b+Math.max(0,.5*p.nz))
  let low=NaN,high=NaN
  if(left>=0&&right<=192&&start>=0&&end<=192){
    low=Infinity;high=-Infinity
    for(let k=start;k<=end;k++)for(let i=left;i<=right;i++){
      const cm=h[k*193+i]
      low=Math.min(low,cm);high=Math.max(high,cm)
    }
  }
  // Keep the original sill byte (3) unless the whole width is
  // slightly buried. Round up to leave the glass clear of the landing.
  let byte=3
  if(low>=Math.round(floor*100)+10&&high<=Math.round(floor*100)+22&&high-low<=8&&
     supportedFloor(building,x-.1*p.nx,z-.1*p.nz)){
    const raised=Math.ceil(((high+2)*.01-floor)*255/step)
    if((head-raised/255)*step>=2.05)byte=raised
  }
  inspect?.({x:cx+x,z:cz+z,nx:p.nx,nz:p.nz,floor,before:floor+3*step/255,
    after:floor+byte*step/255,low:low*.01,high:high*.01})
  return byte
}

export function inspectEntries(tile:BuildingTile,fronts:unknown,visit:(id:string,entry:Entry)=>void){
  const front=(b:Building)=>record(fronts)?fronts[b.id]:undefined
  for(const {b} of dressTile(tile.buildings.filter(building),tile.x+96,tile.z+96,front)){
    const rows=frontRows(front(b))
    layout(b,tile.x+96,tile.z+96,[0,0,0,0],rows,tile.h,e=>visit(b.id,e))
  }
}

type Ground=ReturnType<typeof groundLine>
type Doors=ReadonlyMap<Plane,ReadonlySet<number>>

// Put front doors in bays where the floor is close to the ground outside. A
// house gets one or two, a terrace one per home, and a block one per wall.
function doorways(b:Building,planes:readonly Plane[],soil:ReadonlyMap<Plane,Ground>,longest:number,storey:number):Doors{
  const rows:{p:Plane;bays:{i:number;miss:number}[]}[]=[]
  for(const p of planes){
    const line=soil.get(p)
    if(!line||p.spans<1||p.bottom>b.base+.2||p.top<b.base+2.2)continue
    const pitch=(p.hi-p.lo)/p.spans,bays:{i:number;miss:number}[]=[]
    for(let i=0;i<p.spans;i++){
      const u=p.lo+(i+.5)*pitch,heights=[line(u-.28*pitch),line(u),line(u+.28*pitch)].map(y=>y-b.base)
      const low=Math.min(...heights),high=Math.max(...heights)
      if(low<-.6||high>Math.min(.5,storey-2.35))continue
      bays.push({i,miss:Math.max(-low,high*1.5)+Math.abs((i+.5)/p.spans-.5)*.3+hash(b.seed+i*13+Math.round(p.lo*5))%16*.01})
    }
    if(bays.length)rows.push({p,bays:bays.sort((a,c)=>a.miss-c.miss)})
  }
  const doors=new Map<Plane,Set<number>>()
  if(b.type==='block'||b.type==='pavilion'){
    for(const {p,bays} of rows)if(p.hi-p.lo>longest*.45)doors.set(p,new Set([bays[0].i]))
    return doors
  }
  rows.sort((a,c)=>a.bays[0].miss-(a.p.hi-a.p.lo)/longest-(c.bays[0].miss-(c.p.hi-c.p.lo)/longest))
  if(b.type==='row'&&rows.length){
    const [{p,bays}]=rows
    doors.set(p,new Set(bays.filter(({i})=>i%2===b.seed%2||p.spans===1).map(({i})=>i)))
    return doors
  }
  for(const {p,bays} of rows.slice(0,b.type==='hall'?4:2))doors.set(p,new Set([bays[0].i]))
  return doors
}

// Cells of a sheet-clad wall. The last byte says what fills the opening:
// 170 is shop glazing, 255 a loading door and 85 a high window.
function hallBays(b:Building,p:Plane,levels:number,storey:number,shopfront:boolean,doors:Doors|undefined,line:Ground,atlas:number[]){
  // Without a strip, tall narrow lights break up the sheet, on some short walls too.
  const pitch=(p.hi-p.lo)/p.spans,fits=wallCoverage(p.triangles),strip=hash(b.seed+3)%5<3
  for(let i=0;i<p.spans;i++)for(let j=0;j<levels;j++){
    const center=p.lo+(i+.5)*pitch,y=b.base+j*storey,top=j===levels-1
    const place=(half:number,low:number,high:number,code:number)=>{
      const reach=Math.min(half,.495)*pitch
      let sill=low
      if(line)sill=Math.max(low,(Math.max(line(center-reach),line(center),line(center+reach))+(code===85?.6:.06)-y)/storey)
      if((high-sill)*storey<(code===85?.5:1.9)||!fits(center-reach,center+reach,y+sill*storey,y+high*storey))return false
      atlas.push(Math.round(half*255),Math.round(sill*255),Math.round(high*255),code)
      return true
    }
    if(j===0&&shopfront&&place(.5,.02,.6,170))continue
    // Loading doors need the ground, so the skyline leaves them out.
    if(j===0&&line&&(b.type==='hall'&&hash(b.seed+i*11+Math.round(p.lo))%3===0||doors?.get(p)?.has(i))&&
       Math.abs(line(center)-b.base)<.5&&place(Math.min(.4,1.9/pitch),0,Math.min(.8,3.7/storey),255))continue
    // Shops keep a tall window here and there on their other sides.
    if(j===0&&b.type==='shop'&&line&&!shopfront&&hash(b.seed+i*7+Math.round(p.lo*3))%4===0&&place(.3,.12,.6,170))continue
    if(top&&strip&&place(.5,.66,.84,85))continue
    if(top&&!strip&&(p.spans>2?i%3===hash(b.seed+5)%3:i===0&&hash(b.seed+Math.round(p.lo*7))%2===0)&&place(.16,.3,.84,85))continue
    atlas.push(0,0,0,0)
  }
}

// Surveyed shells without a mapped use are all filed as small, sports halls
// too. Read the size off the roof, which the skyline shares.
function unmapped(b:Building):number{
  if(!b.mesh||b.type||b.landmark||!ordinary(b))return 0
  const a=b.tri
  let area=0
  for(let i=0;i<a.length;i+=9)area+=Math.max(0,(a[i+5]-a[i+2])*(a[i+6]-a[i])-(a[i+3]-a[i])*(a[i+8]-a[i+2]))/2e4
  return area>300?15:area>75?4:0
}

function layout(b:Building,cx:number,cz:number,atlas:number[],rows?:readonly FrontRow[],h?:Int16Array,inspect?:(entry:Entry)=>void){
  const a=b.tri
  const fitted=sashFlag(b)===2
  const street=!b.landmark&&!b.sompa&&!fitted?h:undefined
  const grade=rows?.length?undefined:street
  const base=b.base
  const use=hall(b.id)?.kind??tapiolaFinish(b)??b.kind
  const id=kind.indexOf(use),surface=id===-1?8:id
  // The glazed podium of a mall keeps the office bays.
  const mall=use==='mall',typ=mall?11:surface||unmapped(b)
  const height=b.top-base
  const floorH=(typ===3||typ===5?4.05:typ===6||typ===11?3.7:typ===1?4.6:typ===15?5:3.18)
  const estimated=b.mesh&&height>7?height*.865:height
  const num=clamp(Number(b.floors)||Math.round(estimated/floorH),1,55)
  const stories=clamp(estimated/num,floorH*.90,floorH*1.14)
  const bay=(b.bay??[3.65,4.4,2.93,3.54,2.33,2.97,2.79,3.1,3.35,3.15,3.42,2.72,3.2,3.2,3.2,5][typ])*(.964+hash(b.seed+4)%12*.007)

  // Collect triangles on the same facade plane before setting out window bays.
  // This keeps mullions aligned across triangulation diagonals.
  const source:Face[]=[],planes:Plane[]=[]
  for(let q=0;q<a.length;q+=9){
    const ux=a[q+3]-a[q],uy=a[q+4]-a[q+1],uz=a[q+5]-a[q+2]
    const vx=a[q+6]-a[q],vy=a[q+7]-a[q+1],vz=a[q+8]-a[q+2]
    let nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx
    const l=Math.sqrt(nx*nx+ny*ny+nz*nz)
    if(l<1)continue
    nx/=l;ny/=l;nz/=l
    source.push({q,nx,ny,nz,plane:undefined})
  }
  // Start with the broad faces. All vertices must fit the candidate plane.
  // A rounded bearing and a single vertex can split a long diagonal or
  // merge a recessed wall with the street front.
  const walls=source.filter(f=>Math.abs(f.ny)<=.29)
  const span=(q:number)=>Math.max(a[q],a[q+3],a[q+6])-Math.min(a[q],a[q+3],a[q+6])
    +Math.max(a[q+2],a[q+5],a[q+8])-Math.min(a[q+2],a[q+5],a[q+8])
  walls.sort((a,b)=>span(b.q)-span(a.q)||a.nx-b.nx||a.nz-b.nz)
  for(const f of walls){
    const {q,nx,ny,nz}=f
    let p=planes.find(p=>{
      const dot=nx*p.nx+ny*p.ny+nz*p.nz
      if(dot<.9995)return false
      const tolerance=dot>1-1e-12?.001:1.6
      for(let j=q;j<q+9;j+=3)
        if(Math.abs(a[j]*p.nx+a[j+1]*p.ny+a[j+2]*p.nz-p.distance)>tolerance)return false
      return true
    })
    if(!p){
      const theta=Math.round(Math.atan2(nx||0,nz)*38)/38
      p={x:a[q]*.01,z:a[q+2]*.01,dx:Math.cos(theta),dz:-Math.sin(theta),lo:Infinity,hi:-Infinity,
        bottom:Infinity,top:-Infinity,area:0,finish:0,spans:0,occupied:0,offset:0,grounded:false,triangles:[],
        nx,ny,nz,distance:a[q]*nx+a[q+1]*ny+a[q+2]*nz}
      planes.push(p)
    }
    f.plane=p
    const point=(j:number):[number,number]=>[(a[j]*p.dx+a[j+2]*p.dz)*.01,a[j+1]*.01]
    const tri:Triangle=[point(q),point(q+3),point(q+6)]
    if(!b.renderTri)p.triangles.push(tri)
    const [u,v,w]=tri
    p.area+=.5*Math.abs((v[0]-u[0])*(w[1]-u[1])-(w[0]-u[0])*(v[1]-u[1]))
    for(const [x,y] of tri){
      p.lo=Math.min(p.lo,x);p.hi=Math.max(p.hi,x)
      p.bottom=Math.min(p.bottom,y);p.top=Math.max(p.top,y)
    }
  }
  // Keep the original survey for floor heights and bay numbers. Only the
  // visible part of each wall can hold a window after a party-wall cut.
  let faces=source
  if(b.renderSource&&b.renderTri){
    faces=[]
    const positions=b.renderTri
    let cursor=0
    for(let i=0;i<b.renderSource.length;i++){
      const original=b.renderSource[i]*9,q=i*9
      while(cursor<source.length&&source[cursor].q<original)cursor++
      const face=source[cursor]
      if(!face||face.q!==original)continue
      faces.push({...face,q})
      const p=face.plane
      if(!p)continue
      const point=(j:number):[number,number]=>[(positions[j]*p.dx+positions[j+2]*p.dz)*.01,positions[j+1]*.01]
      p.triangles.push([point(q),point(q+3),point(q+6)])
    }
  }
  // Estimate the occupied envelope from the dominant lengths of vertical faces.
  let highest=base+estimated,longest=0
  for(const p of planes){
    const width=p.hi-p.lo
    p.finish=b.mesh?roofFinish(p,base,height,stories):0
    if(p.finish<0)continue
    if(p.finish!==setback&&(width>longest||width===longest&&p.top>highest)&&p.top>base+estimated*.63){longest=width;highest=p.top}
    p.spans=width<1.36?0:Math.max(1,Math.round(width/bay))
    p.occupied=occupiedBays(p,rows,cx,cz)
  }
  const storeys=clamp((highest-base)/num,stories*.9,stories*1.11)
  const levels=clamp(Math.round((highest-base)/storeys),1,60)
  const storey=clamp((highest-base)/levels,2.64,5.25)
  // Dressed buildings stand on their own ground line. Pick doors where the
  // floor meets it.
  const soil=b.type&&grade?new Map(planes.map(p=>[p,p.finish===0&&Math.abs(p.ny)<1e-6?groundLine(grade,p):undefined])):undefined
  const doors=soil?doorways(b,planes,soil,longest,storey):undefined
  let front=-Infinity
  if(b.type==='shop')for(const p of planes)if(p.hi-p.lo>longest*.55)front=Math.max(front,frontScore(b.seed,p.dx,p.dz))
  const describe=(p:Plane)=>{
    const line=soil?.get(p)
    if(!line)return
    p.grounded=true
    // Four heights across each bay, within 1.25 storeys of the floor.
    for(let i=0;i<p.spans;i++)for(let k=0;k<4;k++)
      atlas.push(Math.round(clamp((line(p.lo+(i+k/3)*(p.hi-p.lo)/p.spans)-base)/storey/2.5+.5,0,1)*255))
  }
  for(const p of planes){
    if(!p.spans||!typ||unglazed(use))continue
    const line=soil?.get(p)
    if(typ===15){
      p.offset=atlas.length/4
      const shopfront=b.type==='shop'&&p.hi-p.lo>longest*.55&&frontScore(b.seed,p.dx,p.dz)>front-.03
      hallBays(b,p,levels,storey,shopfront,doors,line,atlas)
      describe(p)
      continue
    }
    const pitch=(p.hi-p.lo)/p.spans
    const step=p.finish===setback?p.top-p.bottom:storey
    const datum=p.finish===setback?p.bottom-step*(levels-1):base
    const fits=wallCoverage(p.triangles)
    p.offset=atlas.length/4
    if(blankGable(b,p.hi-p.lo,longest)){
      for(let i=0;i<p.spans*levels;i++)atlas.push(0,0,0,0)
      describe(p)
      continue
    }
    for(let i=0;i<p.spans;i++)for(let j=0;j<levels;j++){
      if(mall&&j>1){
        atlas.push(0,0,0,0)
        continue
      }
      const ground=j===0,top=j===levels-1
      const historic=typ===5||typ===6,office=typ===11
      const shop=ground&&p.spans>1&&(historic||typ===7||office||typ===9)
      const entranceBay=i===Math.floor(p.spans*.51)
      const entry=ground&&(doors?!!doors.get(p)?.has(i):entranceBay)
      // Homes leave part of each wall blank instead of repeating every bay.
      if(b.bay&&!entry&&p.spans>1&&hash(b.seed+i*37+j*101+Math.round(p.lo*7))%4===0){
        atlas.push(0,0,0,0)
        continue
      }
      const balcony=typ>=8&&typ<=10&&!ground&&(i+b.seed%251)%3===0
      let width=shop?.417:b.type==='pavilion'?.43:office?.441:typ===1?.348:historic?.244:typ===7?.301:typ>=9?.319:typ===4?.242:typ===3?.258:.284
      let sill=shop?.103:balcony?.13:typ===1?.40:office?.205:.225
      let head=shop?.85:b.type==='pavilion'?.8:typ===3?.812:typ===6?.824:historic?.777:office?.871:.766
      let rhythm=0
      if(pitch<2.06){width*=.8;sill+=.057}
      if(entry){sill=.012;width=shop?.32:.284}
      // Near fitted frames retain their measured dimensions. The skyline
      // lacks address metadata, so test the same envelope for both variants.
      const plainWidth=width,plainSill=sill,plainHead=head
      if(!ground&&pitch>=2.4){
        const phase=(i+b.seed%251)%5
        if(b.postwar){
          if(entranceBay){width=.173;sill=.16;head=.868;rhythm=170}
          else{width=balcony?.354:.384;rhythm=42}
        }else if(typ>=7&&typ<=10&&!balcony){
          if(phase===0){width=.172;sill=.16;head=.868;rhythm=170}
          else if(phase===2||phase===3){width=.372;rhythm=255}
          else if(top){sill=.306;head=.738}
        }else if(office){
          if(phase===0){width=.268;sill=.144;rhythm=170}
          else if(top){sill=.316;head=.802}
        }else if(historic||typ===3){
          if(top&&levels>2){width*=.91;sill=.294;head=.71}
          else if(phase===2){width=.328;rhythm=255}
        }
      }
      const center=p.lo+(i+.5)*pitch,y=datum+j*step
      if(line){
        // Leave wall between the soil and the sill, or drop the window.
        const reach=width*pitch,high=Math.max(line(center-reach),line(center),line(center+reach))
        const least=(high+(entry?.03:.45)-y)/step
        if(least>sill){
          sill=least
          if(!entry&&(head-sill)*step<.6||entry&&(head-sill)*step<1.9){
            atlas.push(0,0,0,0)
            continue
          }
        }
      }
      const trim=historic||typ===3||typ===4
      const jamb=Math.max(shop?.493:balcony?.46:0,Math.max(width,plainWidth)+(trim?.075:.04))*pitch
      const left=center-jamb,right=center+jamb
      const bottom=y+(entry?0:(line?sill:Math.min(sill,plainSill))-(trim?.085:.03))*step
      const above=trim?.1:.045
      let lintel=y+Math.max(shop?.97:0,Math.max(head,plainHead)+above)*step
      // Low eaves over a wing leave less wall than a storey. Homes have lower windows there.
      if(line&&!entry&&(b.type==='house'||b.type==='row')&&!fits(left,right,bottom,lintel))
        for(let lower=head-.06;(lower-sill)*step>.6;lower-=.06)if(fits(left,right,bottom,y+(lower+above)*step)){
          head=lower;lintel=y+(lower+above)*step
          break
        }
      if(!fits(left,right,bottom,lintel)){
        // Keep the grid and try a single smaller sash under a rake or beside a cut.
        const radius=(.225+(trim?.075:.04))*pitch
        // A low screen can fit the glass without enclosing a storey.
        const low=y+(.28-(trim?.085:.03))*step
        if(entry||fitted||b.landmark||b.sompa||
           !fits(center-radius,center+radius,low,y+(ground?1:.64+(trim?.1:.045))*step)||
           ground&&(!!line||!grade||p.finish!==0||Math.abs(p.ny)>=1e-6||
                    !exposedBase(grade,p,center,radius,y,low))){
          atlas.push(0,0,0,0)
          continue
        }
        width=.225;sill=.28;head=.64;rhythm=85
      }else if(fitted){
        width=plainWidth;sill=plainSill;head=plainHead;rhythm=0
      }
      if(grade&&!line&&p.finish===0&&Math.abs(p.ny)<1e-6){
        if(entry&&b.mesh){
          const clearance=Math.round(head*255)/255-(historic||typ===3?.175:0)
          sill=threshold(b,grade,p,center,jamb,y,step,clearance,cx,cz,inspect)/255
        }else if(!entry)sill=uphillSill(grade,p,center,width*pitch,y,step,sill,head,trim)
      }
      // Where the street climbs past the ground floor, a shop front would
      // show little more than its sign at pavement height. Leave a cellar
      // window there, or plain wall. Surveyed walls lean a little.
      if(shop&&street&&rhythm!==85&&p.finish===0&&Math.abs(p.ny)<.02){
        const soil=(pavement(street,p,center,width*pitch)-y)/step
        if((head-soil)*step<1.95){
          if((.8-soil)*step<.75){
            atlas.push(0,0,0,0)
            continue
          }
          width=.225;sill=Math.max(sill,soil+.3/step);head=.8;rhythm=85
        }
      }
      // The recess extends above and below the glass. Byte 85 keeps a
      // plain pane in this bay without changing the balcony phase next door.
      if(balcony&&sill<=plainSill+.005&&
         !fits(center-.425*pitch,center+.425*pitch,y+.046*step,y+.942*step))rhythm=85
      atlas.push(Math.round(width*255),Math.round(sill*255),Math.round(head*255),rhythm)
    }
    describe(p)
  }
  return {faces,levels,storey,typ:surface||typ}
}

export interface Opening {left:number;right:number;bottom:number;top:number}
export interface PaintedWall {
  lo:number;hi:number;bottom:number;pitch:number;spans:number
  // Outward direction of the frame that puts trim on this wall.
  dx:number;dz:number
  upright:boolean
  openings:readonly Opening[]
  covers:(left:number,right:number,bottom:number,top:number)=>boolean
  at:(u:number,y:number)=>{x:number;z:number}
}

// The shell of a tile is built just before its trim. Keep the layout of that one tile.
const recent=new Map<object,{shape:ReturnType<typeof layout>;atlas:readonly number[]}>()

// The walls, floors and windows that the shell paints, for trim that has to
// miss the glass. Distances along a wall and heights are in metres.
export function paintedWalls(b:unknown,cx:number,cz:number,fronts?:unknown,h?:Int16Array){
  if(!building(b))return
  const known=recent.get(b),own=[0,0,0,0]
  const {faces,storey,levels,typ}=known?.shape??layout(b,cx,cz,own,frontRows(fronts??b.sompa?.fronts),h)
  const atlas=known?.atlas??own
  const walls:PaintedWall[]=[]
  for(const p of new Set(faces.map(f=>f.plane))){
    if(!p||p.finish!==0||!p.spans||!p.offset)continue
    const pitch=(p.hi-p.lo)/p.spans,openings:Opening[]=[]
    for(let i=0;i<p.spans;i++)for(let j=0;j<levels;j++){
      const cell=(p.offset+i*levels+j)*4,width=atlas[cell]/255,sill=atlas[cell+1]/255,head=atlas[cell+2]/255
      if(!width)continue
      const balcony=typ>=8&&typ<=10&&j>0&&(i+b.seed%251)%3===0&&atlas[cell+3]!==85
      const middle=p.lo+(i+.5)*pitch,half=(balcony?Math.max(width,.425):width)*pitch
      openings.push({left:middle-half,right:middle+half,
        bottom:b.base+(j+(balcony?Math.min(sill,.046):sill))*storey,top:b.base+(j+(balcony?Math.max(head,.942):head))*storey})
    }
    const run=Math.hypot(p.nx,p.nz),det=p.dx*p.nz-p.dz*p.nx
    walls.push({lo:p.lo,hi:p.hi,bottom:p.bottom,pitch,spans:p.spans,dx:p.nz/run,dz:-p.nx/run,
      upright:Math.abs(p.ny)<.005,openings,covers:wallCoverage(p.triangles),
      at:(u,y)=>{
        const d=p.distance*.01-y*p.ny
        return {x:cx+(u*p.nz-d*p.dz)/det,z:cz+(d*p.dx-u*p.nx)/det}
      }})
  }
  return {walls,storey,levels}
}

const ceilingPaint=new T.Color(0xc9c4b8)
function fillBuilding(b:Building,cx:number,cz:number,dst:Attributes,slot:number,atlas:number[],rows:readonly FrontRow[]|undefined,h?:Int16Array,roof?:PitchedRoof,plant?:Int32Array){
  if(tapuli.has(b.id)&&!b.facade&&!b.landmark)
    b={...b,kind:'office',facade:'brick',colour:[0x984933,1,0x514f50,1]}
  const sash=sashFlag(b)
  const shape=layout(b,cx,cz,atlas,rows,h),{faces,levels,storey,typ}=shape
  recent.set(b,{shape,atlas})
  const a=b.renderTri??b.tri,base=b.base
  const facade=swatch(b),cap=metal(b)
  const random=b.seed%251
  const brick=bareBrick(b)
  const garage=b.kind==='garage'||b.ratu===66515
  for(const f of faces){
    const {q,nx,ny,nz,plane}=f
    const p=plane&&plane.finish>=0?plane:undefined
    // A flat face that looks down is a ceiling, not the back of a roof.
    const under=!plane&&ny<-.95
    if(under)color.setHex(facade).lerp(ceilingPaint,.6)
    else color.setHex(p?facade:cap)
    const finish=under?soffit:plane?.finish||sheet
    // Fold from eave to ridge. Quantise the run across the slope to keep
    // near-coplanar centimetre survey triangles on the same seam grid.
    const ribbed=!p&&Math.abs(ny)<.993
    const angle=ribbed?Math.round(Math.atan2(nx,nz)*32)/32:0
    const acrossX=ribbed?Math.cos(angle):0,acrossZ=ribbed?-Math.sin(angle):0
    const ambient=under?.72:ny<-.32?.45:1
    for(let j=0;j<9;j+=3){
      const v=q+j,x=a[v]*.01,y=a[v+1]*.01,z=a[v+2]*.01
      const ip=slot*3,it=slot*4
      dst.pos[ip]=x+cx;dst.pos[ip+1]=y;dst.pos[ip+2]=z+cz
      dst.norm[ip]=nx;dst.norm[ip+1]=ny;dst.norm[ip+2]=nz
      dst.rgb[ip]=color.r*ambient;dst.rgb[ip+1]=color.g*ambient;dst.rgb[ip+2]=color.b*ambient
      if(p){
        const width=Math.max(.001,p.hi-p.lo)
        dst.field[it]=p.spans*((x*p.dx+z*p.dz)-p.lo)/width
        // Fit one full course to a rectangular recessed attic. Keep the
        // main elevation's shop and apartment rows on their original datum.
        dst.field[it+1]=p.finish===setback?levels-1+(y-p.bottom)/(p.top-p.bottom):(y-base)/storey
        dst.field[it+2]=levels
        dst.field[it+3]=p.spans
        // Preserve the signed narrow and fitted flags in the low two bits.
        dst.type[it+3]=(p.offset*4+sash)*(width/(p.spans||1)<2.06?-1:1)
      }else{
        dst.field[it]=(x*acrossX+z*acrossZ)*1.83
        dst.field[it+1]=plane?y-plane.bottom:0
        dst.field[it+2]=plane?plane.top-y:0
        dst.field[it+3]=ribbed?1:0
      }
      dst.type[it]=p?typ:finish
      dst.type[it+1]=random+(p?.grounded?256:0);dst.type[it+2]=garage?b.facade==='metal'?-3:-2:(brick?1:0)+2*(p?.occupied||0)
      slot++
    }
  }
  if(roof){
    slot=sheets(roof.roof,cap,dst,slot,cx,cz,random,1)
    slot=sheets(roof.fascia,b.tint?.fascia??cap,dst,slot,cx,cz,random,0)
  }
  if(plant)slot=sheets(plant,cap,dst,slot,cx,cz,random,0)
  return slot
}

// Roof slopes carry seams from eave to ridge. Fascia boards stay plain.
function sheets(tri:Int32Array,tone:number,dst:Attributes,slot:number,cx:number,cz:number,random:number,rib:0|1){
  color.setHex(tone)
  for(let q=0;q<tri.length;q+=9){
    const ux=tri[q+3]-tri[q],uy=tri[q+4]-tri[q+1],uz=tri[q+5]-tri[q+2]
    const vx=tri[q+6]-tri[q],vy=tri[q+7]-tri[q+1],vz=tri[q+8]-tri[q+2]
    const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx,l=Math.hypot(nx,ny,nz)
    const angle=Math.round(Math.atan2(nx,nz)*32)/32,ax=Math.cos(angle),az=-Math.sin(angle)
    for(let v=q;v<q+9;v+=3){
      const x=tri[v]*.01,z=tri[v+2]*.01,ip=slot*3,it=slot*4
      dst.pos[ip]=x+cx;dst.pos[ip+1]=tri[v+1]*.01;dst.pos[ip+2]=z+cz
      dst.norm[ip]=nx/l;dst.norm[ip+1]=ny/l;dst.norm[ip+2]=nz/l
      dst.rgb[ip]=color.r;dst.rgb[ip+1]=color.g;dst.rgb[ip+2]=color.b
      dst.field[it]=(x*ax+z*az)*1.83;dst.field[it+3]=rib
      dst.type[it]=sheet;dst.type[it+1]=random
      slot++
    }
  }
  return slot
}

const parts=(rings:unknown)=>list(rings)?rings as readonly (readonly Ring[])[]:[]
// Type every plain extrusion of a tile, with party walls found between them.
function dressTile(blocks:readonly Building[],cx:number,cz:number,fronts:(b:Building)=>unknown,all=blocks){
  const near=neighbours(blocks.map(b=>({id:b.id,ring:parts(b.rings)[0]?.[0]??[]})),cx,cz)
  const shape=outlines(skylineRows(all.map(b=>({...b,rings:parts(b.rings)}))),cx,cz)
  return blocks.map((b):{b:Building;roof?:PitchedRoof;plant?:Int32Array}=>{
    if(b.mesh!==false||b.landmark||b.sompa||fronts(b)||!ordinary(b))return {b}
    const styled=dress(b,cx,cz,shape(b.id),near(b.id))
    if(!styled)return {b}
    // The walls under a pitched roof are new, so a cut of the old ones no longer
    // fits. The skyline leaves such cuts out too.
    return {b:styled.roof?{...styled.finish,renderTri:undefined,renderSource:undefined}:styled.finish,roof:styled.roof,plant:styled.plant}
  })
}

export function buildingKit(weather:WeatherUniforms,builtSites:ReadonlySet<string>=unrestricted):BuildingKit{
  const plaster=material(weather)
  function build(tile:BuildingTile,suppressed:ReadonlySet<number|string|null|undefined>){
    const all=tile.buildings.filter(building),blocks=all.filter(b=>!builtSites.has(b.id)&&b.landmark!=='paanu'&&!suppressed.has(b.ratu)&&!suppressed.has(b.id))
    const fronts=record(kit.fronts)?kit.fronts:undefined
    const front=(b:Building)=>fronts?.[b.id]??b.sompa?.fronts
    const dressed=dressTile(blocks,tile.x+96,tile.z+96,front,all)
    let count=0
    for(const {b,roof,plant} of dressed)count+=((b.renderTri??b.tri).length+(roof?roof.roof.length+roof.fascia.length:0)+(plant?.length??0))/3
    if(!count)return null
    const dst={pos:new Float32Array(count*3),rgb:new Float32Array(count*3),norm:new Float32Array(count*3),
      field:new Float32Array(count*4),type:new Float32Array(count*4)}
    const atlas=[0,0,0,0]
    recent.clear()
    let i=0
    for(const {b,roof,plant} of dressed)i=fillBuilding(b,tile.x+96,tile.z+96,dst,i,atlas,frontRows(front(b)),tile.h,roof,plant)
    const g=new T.BufferGeometry()
    for(const [name,data,size] of [['position',dst.pos,3],['normal',dst.norm,3],['color',dst.rgb,3],['fieldInfo',dst.field,4],['houseInfo',dst.type,4]] as const)
      g.setAttribute(name,new T.BufferAttribute(data.subarray(0,i*size),size))
    const map=openingMap(g,atlas)
    const surface=material(weather,map)
    surface.onBeforeRender=()=>{surface.depthFunc=plaster.depthFunc}
    g.addEventListener('dispose',()=>{map.dispose();surface.dispose()})
    const mesh=new T.Mesh(g,surface)
    // Draw the shell before its trim regardless of tile material creation order.
    mesh.renderOrder=-1
    mesh.castShadow=mesh.receiveShadow=true
    mesh.name='talot '+tile.key
    mesh.userData.dispose=()=>g.dispose()
    return mesh
  }
  const kit:BuildingKit={build,plaster}
  return kit
}

type HorizonInput=Parameters<typeof distantCity>
export const makeHorizon=(data:HorizonInput[0],weather:HorizonInput[1],flora:HorizonInput[2],
  stream=false,builtSites:ReadonlySet<string>=unrestricted,compact=stream):ReturnType<typeof distantCity>=>distantCity(data,weather,flora,swatch,metal,stream,builtSites,layout,compact,ordinary)
