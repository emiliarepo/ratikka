import {lampShader} from '../../render/lamplight.js'
import * as T from 'three'
import {edgeGLSL} from './edges/index.js'
import {SIZE,bytes,type Shift,type Tile} from './spatial.js'
import {facetHead,facetVertex,facets} from './rock/facets.js'
import {rockFragment,rockPaint,rockResolve,rockVertex} from './rock/shader.js'

type HeightField=Pick<Tile,'x'|'z'|'h'>&{shift?:Shift}
type SurfaceTile=Pick<Tile,'x'|'z'|'ground'|'dim'|'factor'> & {height?:number; edgePixels?:Tile['edgePixels']}
type Bounds={cells?:readonly string[]; bounds:readonly [number,number,number,number]}
type Horizon={step:number; h:string|Int16Array<ArrayBuffer>; ground:string|Uint8Array<ArrayBuffer>}
type RockSkin={map:T.IUniform<T.DataTexture>;at:T.IUniform<T.Vector3>;facets?:boolean}
type Uniforms=Record<string,T.IUniform<unknown>>
type TerrainLevel=0|1|2
type NearTileOptics=Readonly<{fragment:string;activeIn:(scene:T.Scene)=>boolean}>
type TerrainMesh=T.Mesh<T.BufferGeometry,T.MeshLambertMaterial>
type Patch={submerged?:boolean; surveyed?:boolean; sample:HeightField|null; col:number; row:number; origin:[number,number]; dx:number; dz:number; mesh:TerrainMesh|null}

// Material identities come from the compiler. These are colour swatches in sRGB,
// not orthophotography. All procedural detail is in world metres across seams.
const palette=[
  0x818e70,0x788761,0x566e50,0x70825a,0x8e8983,0xd4ba8a,0xb7b3aa,0x75726d,
  0x995646,0xb8a790,0xbbafa4,0x998e85,0xc0b7ad,0x888684,0x957641,0x8c7661,
  0xb7aba0,0x8e837c,0xc8c3b9,0xa7a39a,0x786e62,0xa89176,0x807d79,
  0x92918e,0x84827f,0x938f89
]
const indices=new Map<string,Uint16Array<ArrayBuffer>|Uint32Array<ArrayBuffer>>()
function arrayTexture(data:Uint8Array<ArrayBuffer>,w:number,h:number,format:T.PixelFormat=T.RedFormat){
  const map=new T.DataTexture(data,w,h,format)
  map.needsUpdate=true
  return map
}
const vertexHead=`varying vec3 worldPos;`
const rockVaryings='varying vec3 rcFace,rcPattern;\nvarying float rcLoose;\n'
const vertexGrain='uniform sampler2D grains;\n'
const head=`
  varying vec3 worldPos;
  uniform sampler2D rcLand, grains, rcTint;
  uniform vec3 rcOrigin;
  uniform bool rcHigh;
  uniform float t, night, rain, falling, snow, autumn, sunBright, cloud, wind;
  uniform vec3 skyMid,skyTop,sunDir,sunlight;
  float rcRough=.88, rcSpec=0.;
  float rcGGX(vec3 n,vec3 v,vec3 l,float rough){
    vec3 h=normalize(v+l);
    float nh=max(dot(n,h),0.),nv=max(dot(n,v),.001),nl=max(dot(n,l),0.);
    float a=max(rough*rough,.012),a2=a*a;
    float d=nh*nh*(a2-1.)+1.;
    float D=a2/(3.14159*d*d);
    float k=(rough+1.)*(rough+1.)*.125;
    float G=(nv/(nv*(1.-k)+k))*(nl/(nl*(1.-k)+k));
    return min(D*G/(4.*nv*nl+.001),6.);
  }
  float grain(vec2 p){return texture2D(grains,p/256.).x;}
  // The compiler marks ponds and upper rivers with 255, outside the palette.
  bool inlandWater(float id){return id>254.5;}
  vec3 swatch(float id){return inlandWater(id)?vec3(.055,.098,.088):texture2D(rcTint,vec2((id+.5)/32.,.5)).rgb;}
  float rcBed(ivec2 at){float m=floor(texelFetch(rcLand,at,0).r*255.+.5);return m<3.5||m==14.||m==15.?1.:0.;}
  vec3 perimeter(){
    float variation=grain(worldPos.xz*.012)*.35+.82;
    vec3 base=mix(vec3(.167,.208,.126)*variation,vec3(.77,.8,.82),snow*.64);
    return base*(.78+grain(worldPos.xz*.08)*.36);
  }
  float rcHash(vec2 uv){return texture2D(grains,(floor(uv)+.5)/256.,-4.).y;}
  vec2 rcRipple(vec2 p,float time){
    vec2 g=p*1.65;
    vec2 cell=floor(g),f=fract(g)-.5;
    float h=rcHash(cell),h2=rcHash(cell+vec2(37.,17.));
    float phase=fract(time*1.35+h);
    vec2 d=f-vec2(h-.5,h2-.5)*.45;
    float r=length(d);
    float ring=sin((r-phase*.48)*44.)*exp(-r*10.)*(1.-phase)*smoothstep(.0,.08,phase);
    return (r>.001?d/r:vec2(0.))*ring;
  }
  float stoneJoint(vec2 p,vec2 dims,float width){
    vec2 g=p/dims;
    vec2 dd=fwidth(g);
    g.x+=.5*mod(floor(g.y),2.);
    vec2 edge=min(fract(g),1.-fract(g))*dims;
    vec2 seam=1.-smoothstep(vec2(width*.42),max(vec2(width),dims*dd),edge);
    return max(seam.x,seam.y)*(1.-smoothstep(.055,.4,max(dd.x,dd.y)));
  }
  float rcSunRim=0.;
  // Filter each joint across its projected pixel width. The stone colour
  // also needs filtering when several rows fit in one pixel.
  vec3 paving(vec2 cell,vec2 size,vec2 pixel,float width,float grainValue,float variation,float nearFade,
              out float stoneTone,out float recess){
    vec2 footprint=pixel/size;
    float span=max(footprint.x,footprint.y);
    vec3 meanStone=vec3(1.-width*.82*(1./size.x+1./size.y));
    if(span>=1. || nearFade==0.){
      stoneTone=.5;
      recess=0.;
      return meanStone;
    }
    vec2 face=fract(cell)-.5;
    vec2 margin=(.5-abs(face))*size;
    vec2 edge=margin+width*.28*(grainValue-.5);
    vec2 aa=max(pixel,.001);
    vec2 joint=clamp((width*.62-edge)/aa+.5,vec2(0.),min(width*1.24/aa,1.));
    vec2 rim=(1.-smoothstep(vec2(0.),width+aa,edge))*min(width/aa,1.);
    float resolved=1.-smoothstep(.14,1.,span);
    // A pixel straddling a joint should not flip between two full stone colours.
    vec2 coverage=min(margin*2./aa,1.);
    float toneWeight=coverage.x*coverage.y;
    vec2 tone=texelFetch(grains,ivec2(mod(floor(cell),256.)),0).gb-.5;
    stoneTone=.5+resolved*toneWeight*tone.x;
    recess=resolved*max(joint.x,joint.y);
    rcSunRim=.32*nearFade*resolved*dot(sign(face)*rim,sunDir.xz);
    vec3 stone=vec3(1.+variation*tone.x)+tone.y*vec3(.115,.029,-.074);
    stone=mix(vec3(1.),stone,toneWeight);
    return mix(meanStone,stone*(1.-.68*max(joint.x,joint.y)),resolved);
  }
`
const transition=4
// Ask about distant ground this much before it is laid, in metres past its limit.
const SURVEY=350
const fragment=`
  vec2 rawUV=(worldPos.xz-rcOrigin.xy)*rcOrigin.z;
  vec2 dim=vec2(textureSize(rcLand,0));
  vec2 groundUV=clamp(rawUV,vec2(0.),dim-2.);
  vec2 st=(groundUV+1.)/dim;
  float id=floor(texture2D(rcLand,st).r*255.+.5);
  #ifdef RC_EDGES
    float rcAO,rcBevel,edgeSecond,edgeBlend;
    rcResolve(groundUV,id,rcAO,rcBevel,edgeSecond,edgeBlend);
  #else
    // Reconstruct smooth diagonal/organic edges on coarse (factor=1) off-route tiles
    // instead of 1-metre nearest-neighbour staircases.
    vec2 cellP=groundUV+.5;
    ivec2 i0=clamp(ivec2(floor(cellP)),ivec2(0),ivec2(dim)-2);
    vec2 f=fract(cellP);
    float id00=floor(texelFetch(rcLand,i0,0).r*255.+.5);
    float id10=floor(texelFetch(rcLand,i0+ivec2(1,0),0).r*255.+.5);
    float id01=floor(texelFetch(rcLand,i0+ivec2(0,1),0).r*255.+.5);
    float id11=floor(texelFetch(rcLand,i0+ivec2(1,1),0).r*255.+.5);
    float edgeSecond=id, edgeBlend=0., coarseAO=0., coarseBevel=1.;
    if(id00!=id10||id00!=id01||id00!=id11){
      // Organic domain warp on natural boundaries (grass/woods/rock/gravel); keep
      // paved/road-to-road edges crisp and straight.
      bool nat00=id00<5.5||id00==9.||id00==14.||id00==15.;
      bool nat10=id10<5.5||id10==9.||id10==14.||id10==15.;
      bool nat01=id01<5.5||id01==9.||id01==14.||id01==15.;
      bool nat11=id11<5.5||id11==9.||id11==14.||id11==15.;
      bool allNatural=nat00&&nat10&&nat01&&nat11;
      vec2 fw=f;
      if(allNatural){
        vec2 warp=(texture2D(grains,worldPos.xz*(.42/256.)).gb-.5)*.34+
                  (texture2D(grains,worldPos.xz*(1.7/256.)).rg-.5)*.12;
        fw=clamp(f+warp,0.,1.);
      }
      vec4 acc=vec4(0.);
      float dist2=dot(cameraPosition.xz-worldPos.xz,cameraPosition.xz-worldPos.xz);
      if(dist2<22500.){
        vec2 g1=1.-fw, g2=fw*fw, g3=g2*fw;
        vec4 wx=vec4(g1.x*g1.x*g1.x,3.*g3.x-6.*g2.x+4.,-3.*g3.x+3.*g2.x+3.*fw.x+1.,g3.x)/6.;
        vec4 wy=vec4(g1.y*g1.y*g1.y,3.*g3.y-6.*g2.y+4.,-3.*g3.y+3.*g2.y+3.*fw.y+1.,g3.y)/6.;
        // C2 cubic B-spline over the 4x4 neighbourhood turns discrete 1 m grid steps
        // on curved off-route roads and paths into smooth continuous curves.
        ivec2 lim=ivec2(dim)-1;
        for(int dy=-1;dy<=2;dy++){
          float ky=wy[dy+1];
          for(int dx=-1;dx<=2;dx++){
            float k=wx[dx+1]*ky;
            float m=floor(texelFetch(rcLand,clamp(i0+ivec2(dx,dy),ivec2(0),lim),0).r*255.+.5);
            if(m==id00)acc.x+=k;
            else if(m==id10)acc.y+=k;
            else if(m==id01)acc.z+=k;
            else if(m==id11)acc.w+=k;
          }
        }
      }else{
        // Beyond 150 m a 1 m texel is near sub-pixel; 4-corner bilinear weights
        // save 12 texelFetches per edge pixel with identical distant silhouette.
        acc.x=(1.-fw.x)*(1.-fw.y);
        float w10=fw.x*(1.-fw.y), w01=(1.-fw.x)*fw.y, w11=fw.x*fw.y;
        if(id10==id00)acc.x+=w10; else acc.y+=w10;
        if(id01==id00)acc.x+=w01; else if(id01==id10)acc.y+=w01; else acc.z+=w01;
        if(id11==id00)acc.x+=w11; else if(id11==id10)acc.y+=w11; else if(id11==id01)acc.z+=w11; else acc.w+=w11;
      }
      float best=acc.x, runner=0.; id=id00; edgeSecond=id00;
      if(acc.y>best){runner=best;edgeSecond=id;best=acc.y;id=id10;}
      else if(acc.y>runner){runner=acc.y;edgeSecond=id10;}
      if(acc.z>best){runner=best;edgeSecond=id;best=acc.z;id=id01;}
      else if(acc.z>runner){runner=acc.z;edgeSecond=id01;}
      if(acc.w>best){runner=best;edgeSecond=id;best=acc.w;id=id11;}
      else if(acc.w>runner){runner=acc.w;edgeSecond=id11;}
      // Feather the narrow transition band so coarse boundaries read smoothly.
      if(edgeSecond!=id){
        float feather=allNatural?.18:.06;
        edgeBlend=(1.-smoothstep(0.,feather,best-runner))*.5;
        // Synthesize subtle kerb gutter AO and raised sidewalk lip on off-route streets.
        bool idRoad=id==7.||id==8.||id==24.;
        bool idWalk=id==6.||id==10.||id==11.||id==12.||id==13.||id==19.||id==23.;
        bool secRoad=edgeSecond==7.||edgeSecond==8.||edgeSecond==24.;
        bool secWalk=edgeSecond==6.||edgeSecond==10.||edgeSecond==11.||edgeSecond==12.||edgeSecond==13.||edgeSecond==19.||edgeSecond==23.;
        if(idRoad&&secWalk)coarseAO=edgeBlend*.28;
        else if(idWalk&&secRoad)coarseBevel=1.+edgeBlend*.08;
      }
    }
  #endif
${rockResolve}  vec2 p=worldPos.xz;
  float reach=distance(cameraPosition,worldPos);
  vec2 q=mat2(.998,.055,-.055,.998)*p;
  vec2 pixel=fwidth(q);
  vec3 base=edgeBlend>0.?mix(swatch(id),swatch(edgeSecond),edgeBlend):swatch(id);
  float nearBlend=1.-smoothstep(27.,155.,reach);
  bool vegetation=id<3.5 || id==14.;
  vec3 mineral=texture2D(grains,p*(.293/256.)).rgb;
  float speck=grain(p*6.2), patina=mineral.r, scatter=grain(p*.049);
  // Bend the repeating aggregate with metre-scale noise. Keep derivatives
  // continuous across material boundaries, including grass alongside roads.
  vec2 fineUV=p*(83./256.);
  if(rcHigh)fineUV+=(mineral.gb-.5)*(12./256.);
  vec2 dx=dFdx(fineUV),dy=dFdy(fineUV);
  float scale=rcHigh && vegetation ? 26./83. : 1.;
  vec3 fines=textureGrad(grains,fineUV*scale,dx*scale,dy*scale).rgb;
  float g=fines.r;
  float wear=mix(mix(.71,1.31,g),mix(.795,1.23,speck),.39);
  float stain=clamp(scatter*.5+patina*.5,.0,1.);
  vec3 albedo=base;
  float stoneTone=.5,recess=0.;
  float moisture=.0;
  if(rcHigh){
    wear=1.+.38*(g-.5)+.095*(speck-.5);
    albedo*=1.+.11*(scatter-.5);
  }
  // Gentle moving cloud-shadow dappling on partly cloudy daylight frames (all tiers).
  float partly=smoothstep(.08,.45,cloud)*(1.-smoothstep(.72,.96,cloud))*sunBright;
  if(partly>.01){
    vec2 drift=p*.0016+vec2(t*.0028*max(.35,wind),t*.0011*max(.35,wind));
    float dapple=smoothstep(.34,.68,texture2D(grains,drift).r);
    albedo*=1.-partly*.13*dapple;
  }
  if(vegetation){
    float m=rcHigh ? mineral.g : grain(p*.71+speck*.22);
    // Unclassified verges should read as one surface from the tram.
    // Avoid metre-wide patches of bare soil and sub-pixel grain at a distance.
    float turf=rcHigh ? fines.r : grain(p*26.);
    if(id==0.){
      albedo=base*mix(vec3(.77,.90,.68),vec3(1.08,1.11,.84),stain);
      albedo*=1.+(.16*(m-.5)+.28*(turf-.5))*nearBlend;
    }else{
      albedo=mix(base*vec3(.77,.84,.71),base*vec3(1.33,1.15,.88),stain);
      albedo*=mix(.80,1.17,m)*mix(1.,mix(.72,1.26,turf),nearBlend);
    }
    float dry=smoothstep(.35,.76,m*.48+patina*.32+speck*.20);
    albedo*=mix(vec3(.77,.91,1.01),vec3(1.07,1.01,.86),dry);
    if(rcHigh){
      albedo*=1.+nearBlend*(.11*(turf-.5)+.24*(fines.g-.5));
    }
    albedo=mix(albedo,albedo*vec3(1.55,.88,.68),autumn);
    albedo=mix(albedo,vec3(.865,.89,.93)*(.87+patina*.23),snow);
  }else{
    albedo*=mix(.83,1.16,stain)*wear;
    float a=1.;
    bool slab=id==6.||id==10.||id==12.||id==16.||id==19.;
    bool sett=id==11.||id==22.||id==13.||id==20.||id==17.;
    if(slab||sett){
      vec2 size=slab?(id==10.?vec2(.72,.36):id==6.?vec2(.42,.42):vec2(.45,.3))
                    :(id==13.?vec2(.206,.115):vec2(.163,.129));
      vec2 cell=q/size;
      cell.x+=.5*mod(floor(cell.y),2.);
      if(rcHigh){
        vec3 stone=paving(cell,size,pixel,slab?.012:.008,g,slab?.20:.36,nearBlend,stoneTone,recess);
        albedo*=mix(vec3(1.),stone,nearBlend);
      }else{
        stoneTone=rcHash(cell);
        recess=stoneJoint(q,size,slab?.012:.008);
        a=slab?(.861+.267*stoneTone)*(1.-recess*.6):(.68+.54*stoneTone)*(1.-.53*recess);
      }
      moisture=slab?.22:.27;
    }else if(id==7.||id==8.||id==23.||id==24.){
      if(rcHigh){
        float aggregate=smoothstep(.56,.86,fines.b)-smoothstep(.57,.84,fines.g);
        float repair=smoothstep(.43,.50,patina*.65+scatter*.29+speck*.06);
        a=(.92+.135*repair)*(1.+.34*aggregate);
        albedo*=vec3(1.04,1.015,.97);
      }else{
        float filling=grain(p*.5+grain(p*1.63)*.2);
        float aa=max(fwidth(filling),.001);
        float stainline=(1.-smoothstep(.003,.022+aa,abs(filling-.32)))/(1.+aa*27.);
        // Rolled asphalt has aggregate and repaired edges rather than paver
        // joints. Preserve the compiled colour and foot/cycle distinction.
        float grit=mix(.85+.36*g,1.,smoothstep(.015,.056,max(fwidth(p.x),fwidth(p.y))));
        float clumps=(.87+.28*speck)*(.9+.21*patina);
        a=(.85+.22*filling)*mix(1.,grit*clumps,nearBlend)*(1.-.17*stainline);
        albedo*=vec3(1.03,1.01,.975);
      }
      albedo*=id==23.?vec3(1.09,1.05,1.):vec3(.99,1.,1.02);
      moisture=.67;
    }else if(id==25.){
      // A cast track bed gets broad aggregate mottling and a small paste sheen.
      float particles=mix(.935,1.055,speck);
      a=particles*mix(.89,1.07,patina);
      if(rcHigh)a*=1.+.21*(fines.b-.5);
      moisture=.42;
    }else if(rcHigh && id==9.){
      a=.92+.35*smoothstep(.49,.76,fines.g)+.24*(speck-.5);
    }
    albedo*=mix(1.,a,nearBlend);
    if(id==5.||id==9.||id==15.)albedo*=mix(.83,1.14,patina);
    float cover=smoothstep(.16,.71,stain*.84+speck*.16);
    float snowCover=(id==7.||id==13.||id==8.||id==24.||id==25.)?.12:.66;
    albedo=mix(albedo,vec3(.796,.839,.914),snow*cover*snowCover);
  }
  float snowLies=vegetation?snow:snow*.2;
  if(snow>.5&&reach<120.&&!inlandWater(id)){
    // Snow lies thicker than the kerb, so its rim wanders over the hard edge.
    vec2 g4=groundUV+.5+(mineral.gb-.5)*2.4,g5=floor(g4),h4=g4-g5;
    h4=h4*h4*(3.-2.*h4);
    vec4 beds=vec4(rcBed(ivec2(g5)),rcBed(ivec2(g5)+ivec2(1,0)),rcBed(ivec2(g5)+ivec2(0,1)),rcBed(ivec2(g5)+ivec2(1,1)));
    float bed=mix(mix(beds.x,beds.y,h4.x),mix(beds.z,beds.w,h4.x),h4.y);
    if(vegetation)albedo*=1.-.2*(1.-smoothstep(.55,1.,bed))*(1.-smoothstep(60.,120.,reach));
    else if(id!=16.&&id!=13.){
      float torn=grain(p*1.35)*.5+grain(p*4.3)*.3+speck*.2-.5;
      float spill=smoothstep(.5,1.02,bed+.55*torn)*.85;
      if(spill>.01){
        // The square of earth round a street tree is too small to spill over.
        // A verge also has a bed further along its edge.
        ivec2 g6=ivec2(g5);float along=0.;
        for(int i=0;i<4;i++){
          ivec2 side=ivec2(i%2==0?3:-3,i<2?9:-9);
          along+=rcBed(g6+side)+rcBed(g6+side.yx);
        }
        spill*=min(1.,along);
      }
      albedo=mix(albedo,vec3(.80,.835,.89)*(.86+patina*.2),spill);
      snowLies=max(snowLies,spill*snow);
    }
  }
${rockPaint}  // Diffuse, warm/dark flecks and lower contrast at long range.
  if(!rcHigh)albedo*=mix(.77,1.17,grain(p*.135+patina*.3));
  vec3 reflected=reflect(normalize(worldPos-cameraPosition),vec3(0,1,0));
  // After rain the raised parts dry first, and water stays longest in the hollows.
  float water=smoothstep(0.,.35,rain),dried=.45*(1.-rain);
  float reflectivity=water*(.16+moisture)*smoothstep(.28,.65,patina+speck*.24-dried);
  albedo=mix(albedo,albedo*.4+skyMid*.35,reflectivity);
  albedo*=1.-rain*.18;
  bool pond=inlandWater(id);
  if(pond){
    // Still water: a dark body under broken sky colour. Ice carries snow.
    float drift=grain(p*.31+vec2(t*.05,-t*.03));
    albedo=mix(mix(base,skyMid*.30,.36)*(.90+.20*drift),vec3(.74,.79,.84)*(.9+.12*patina),snow*.85);
    moisture=1.;
  }
  // Saturated shoreline band and a narrow, wet granite edge.
  float wet=1.-smoothstep(.21,.89,worldPos.y);
  #ifndef RC_EDGES
    if(vegetation&&wet>.01&&rockCover<.5){
      albedo=mix(albedo,swatch(4.)*(.82+.24*patina),wet*.72);
    }
  #endif
  albedo*=1.-wet*.44;
  if(rcHigh){
    bool slabM=id==6.||id==10.||id==12.||id==16.||id==19.;
    bool settM=id==11.||id==22.||id==13.||id==20.||id==17.;
    bool asphaltM=id==7.||id==8.||id==23.||id==24.;
    if(pond){
      rcRough=mix(.14,.8,snow);rcSpec=1.;
    }else if(rockCover>.5){
      rcRough=rcStone;rcSpec=.12;
    }else if(vegetation){
      rcRough=.95;rcSpec=0.;
    }else if(asphaltM){
      rcRough=clamp(.54+.20*(.5-fines.b),.34,.78);
      rcSpec=.34;
    }else if(settM){
      rcRough=mix(.40,.90,recess);
      rcSpec=.46*(1.-recess*.85);
    }else if(slabM){
      rcRough=mix(.50,.90,recess);
      rcSpec=.34*(1.-recess*.8);
    }else if(id==25.){
      rcRough=.52;rcSpec=.30;
    }else{
      rcRough=.86;rcSpec=.06;
    }
    if((!vegetation||rockCover>.5)&&!pond){
      float puddle=water*smoothstep(.26,.62,patina+speck*.22-dried)*(1.-snow);
      float damp=max(puddle,wet*.85);
      rcRough=mix(rcRough,.09,damp);
      rcSpec=mix(rcSpec,.92,damp);
    }
    rcSpec*=(1.-snow*.85)*(.35+.65*nearBlend);
  }
  #ifdef RC_EDGES
    albedo*=(1.-rcAO)*mix(1.,rcBevel,nearBlend);
  #else
    albedo*=(1.-coarseAO)*mix(1.,coarseBevel,nearBlend);
  #endif
  if(any(notEqual(rawUV,groundUV))){
    float reachOutside=length(rawUV-groundUV)/rcOrigin.z;
    albedo=mix(albedo,perimeter(),smoothstep(0.,${transition}.,reachOutside));
  }
  diffuseColor.rgb=albedo;
`

const fadeDistance=96
const perimeterReach=SIZE*1.5
const farFragment=`
  vec2 uv=(worldPos.xz-rcOrigin.xy);
  vec2 beyond=abs(uv-clamp(uv,vec2(0.),extent));
  float outside=length(beyond);
  // Two exterior axes meet beyond both detail strips. Keep the corner.
  if(outside<${transition}.&&min(beyond.x,beyond.y)==0.&&texture2D(excluded,uv/extent).r>.5)discard;
  float id=floor(texture2D(rcLand,(uv/8.+.5)/vec2(textureSize(rcLand,0))).r*255.+.5);
  vec3 base=inlandWater(id)?vec3(.09,.127,.10):swatch(id);
  if(id<3.5||id==14.)base=mix(base,base*vec3(1.42,.90,.70),autumn);
  base=mix(base,vec3(.77,.8,.82),snow*.64);
  float macro=.88+grain(worldPos.xz*.018)*.24;
  diffuseColor.rgb=outside>0.?perimeter():base*macro*(.78+grain(worldPos.xz*.08)*.36);
`

function surface(shared:Uniforms,tile:SurfaceTile,mask:T.DataTexture|null=null,extent:T.Vector2|null=null,cut='',tileOptics?:NearTileOptics,rock?:RockSkin,
  map=arrayTexture(tile.ground,tile.dim,tile.height||tile.dim)){
  const far=!!mask
  const mat=new T.MeshLambertMaterial(rock?.facets?{polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2}:{side:T.FrontSide})
  const origin=new T.Vector3(tile.x,tile.z,tile.factor)
  const pixels=rock?.facets?undefined:tile.edgePixels
  const edgeMap=pixels?arrayTexture(pixels.data,pixels.width,pixels.height,T.RGBAFormat):null
  const art=!far&&tileOptics, rcTileOptics={value:false}
  if(art)mat.onBeforeRender=(_renderer,scene)=>{rcTileOptics.value=art.activeIn(scene)}
  mat.customProgramCacheKey=()=>(far?'horizon-4':edgeMap?'city-ground-edges-5':'city-ground-7')+(rock?.facets?'facets':'')+cut+
    (art?'\nrcTileOptics:'+art.fragment:'')
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,shared,{rcLand:{value:map},rcOrigin:{value:origin}})
    if(edgeMap)shader.uniforms.rcEdges={value:edgeMap}
    if(art)shader.uniforms.rcTileOptics=rcTileOptics
    if(far)Object.assign(shader.uniforms,{excluded:{value:mask},extent:{value:extent}})
    if(rock)Object.assign(shader.uniforms,{rcRock:rock.map,rcRockAt:rock.at})
    shader.vertexShader=(rock?.facets?'#define RC_FACETS\n':'')+vertexHead+'\n'+(far?'':rockVaryings+facetHead+(rock?.facets?vertexGrain+rockVertex:''))+
      shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n'+(far?'':facetVertex)+'worldPos=transformed;')
    shader.fragmentShader=(shared.lampMap?lampShader:'')+head+(far?'':rockFragment)+(far?'uniform vec3 horizon; uniform vec2 extent; uniform sampler2D excluded;\n':edgeMap?'\n#define RC_EDGES\n'+edgeGLSL:'')+
      (art?'uniform bool rcTileOptics;\n':'')+shader.fragmentShader.replace('#include <color_fragment>',
        cut+(art?'if(rcTileOptics){'+art.fragment+'}\n':'')+(far?farFragment:fragment))
    if(!far)shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      if(rcBent)normal=normalize((viewMatrix*vec4(rcNormal,0.)).xyz);`).replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
      reflectedLight.directDiffuse*=1.+rcSunRim;${shared.lampMap?'\n      reflectedLight.indirectDiffuse+=diffuseColor.rgb*lamplight(worldPos,vec3(0.,1.,0.));':''}
      if(rcHigh && rcSpec>.001){
        vec3 viewDir=normalize(cameraPosition-worldPos);
        vec3 surfN=normalize(cross(dFdx(worldPos),dFdy(worldPos)));
        if(surfN.y<0.)surfN=-surfN;
        if(rcBent)surfN=rcNormal;
        vec2 micro=(texture2D(grains,worldPos.xz*(41./256.)).gb-.5)*(.085*rcRough*nearBlend);
        if(falling>.0&&rcRough<.26&&nearBlend>.05){
          vec2 rip=rcRipple(worldPos.xz,t);
          micro+=rip*(.085*rain*nearBlend*(1.-rcRough*3.2));
        }
        surfN=normalize(surfN+vec3(micro.x,0.,micro.y));
        float litMask=smoothstep(0.,.045,dot(reflectedLight.directDiffuse,vec3(.333)));
        float fresnel=.04+.96*pow(1.-max(dot(surfN,viewDir),0.),5.);
        float spec=rcGGX(surfN,viewDir,sunDir,rcRough);
        vec3 skyRefl=mix(skyMid,skyTop,clamp(viewDir.y*.5+.25,0.,1.));
        totalEmissiveRadiance+=sunlight*sunBright*litMask*spec*rcSpec*(.16+.34*fresnel);
        totalEmissiveRadiance+=skyRefl*fresnel*rcSpec*(1.-rcRough*.84)*(.18+.22*(1.-night));
      }else if(moisture>.15||wet>.05){
        vec3 viewDir=normalize(cameraPosition-worldPos);
        float damp=max(water*smoothstep(.28,.64,patina-dried)*(1.-snow),wet*.75);
        float sheen=mix(moisture*.32,.82,damp)*(1.-snow*.85)*(.35+.65*nearBlend);
        float fresnel=.04+.96*pow(1.-max(viewDir.y,0.),4.);
        vec3 halfV=normalize(viewDir+sunDir);
        float spec=pow(max(halfV.y,0.),mix(18.,72.,damp));
        float litMask=smoothstep(0.,.045,dot(reflectedLight.directDiffuse,vec3(.333)));
        vec3 skyRefl=mix(skyMid,skyTop,clamp(viewDir.y*.5+.25,0.,1.));
        totalEmissiveRadiance+=sunlight*sunBright*litMask*spec*sheen*(.14+.26*fresnel);
        totalEmissiveRadiance+=skyRefl*fresnel*sheen*(.12+.16*(1.-night));
      }
      if(snowLies>.2&&sunBright>.1&&nearBlend>.05&&rockCover<.5){
        // Single crystals, smaller than a pixel beyond a few metres. Each one
        // flashes only from its own direction, so they twinkle as the eye moves.
        vec2 crystal=worldPos.xz*31.,own=floor(crystal);
        float seed=rcHash(own),span=max(fwidth(crystal.x),fwidth(crystal.y));
        vec3 eye=normalize(cameraPosition-worldPos);
        float facet=fract(seed*61.+dot(eye,vec3(17.,9.,23.)));
        float spark=(1.-smoothstep(.12,.42,length(crystal-own-.5)))*smoothstep(.962,.99,seed)*smoothstep(.86,1.,facet);
        totalEmissiveRadiance+=sunlight*sunBright*spark*snowLies*(1.-smoothstep(.35,1.1,span))*.5;
      }`)
    if(far)shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      outgoingLight=mix(outgoingLight,horizon,smoothstep(0.,${fadeDistance}.,outside));
      #include <opaque_fragment>
    `)
  }
  // The compiler maps live in custom uniforms, outside the standard
  // material texture slots. Also release them on a WebGL context reset.
  if(!rock?.facets)mat.addEventListener('dispose',()=>{map.dispose();edgeMap?.dispose()})
  mat.userData.dispose=()=>mat.dispose()
  return mat
}

/** How far detail steps can part along a tile edge. A deeper skirt hangs into rooms below. */
export function skirtDrop(h:ArrayLike<number>,edge:number){
  const at=(i:number)=>h[[i,192+i*193,i+192*193,i*193][edge]]
  let worst=0
  for(const step of [2,4])for(let i=0;i<=192;i++){
    const a=i-i%step
    if(i>a)worst=Math.max(worst,Math.abs(at(i)-T.MathUtils.lerp(at(a),at(a+step),(i-a)/step)))
  }
  // Either side of the edge may err by this much.
  return worst*.02+.05
}

function geometry(tile:HeightField,step:number,nx=192/step,nz=nx,far=false,col=0,row=0,
  boundary?:readonly (number|null)[],coarseStep=8){
  const width=nx+1,height=nz+1
  const count=width*height
  const end=SIZE/step,limitX=far?nx:end,limitZ=far?nz:end
  const edges=far?[]:[row===0,col+nx===end,row+nz===end,col===0]
  const extra=edges.filter(Boolean).length*width
  const pos=new Float32Array(3*(count+extra))
  const norm=new Float32Array(pos.length)
  const pitch=far?width:193
  const h=tile.h
  const stride=far?1:step
  let idx=0,lo=Infinity,hi=-Infinity
  for(let k=0;k<height;k++){
    for(let i=0;i<width;i++){
      const n=((k+row)*pitch+i+col)*stride
      const x=tile.x+(i+col)*step,z=tile.z+(k+row)*step
      lo=Math.min(lo,h[n]);hi=Math.max(hi,h[n])
      pos[idx]=x;pos[idx+1]=h[n]*.01;pos[idx+2]=z
      const dx=(h[n+(i+col<limitX?stride:0)]-h[n-(i+col?stride:0)])*.005/step
      const dz=(h[n+(k+row<limitZ?pitch*stride:0)]-h[n-(k+row?pitch*stride:0)])*.005/step
      const inv=1/Math.sqrt(1+dx*dx+dz*dz)
      norm[idx]=-dx*inv;norm[idx+1]=inv;norm[idx+2]=-dz*inv
      idx+=3
    }
  }
  // The points beside a wall stand on its line, one row at the top and one at the foot.
  if(!far)tile.shift?.points.forEach(([sx,sz],n)=>{
    const x=n%193,z=(n-x)/193,i=x/step-col,k=z/step-row
    if(!Number.isInteger(i)||!Number.isInteger(k)||i<0||k<0||i>nx||k>nz)return
    const j=3*(i+k*width)
    pos[j]+=sx
    pos[j+2]+=sz
    // Light them as the ground they belong to: leave the drop of the wall out of the slope.
    const slope=(stride:number,first:boolean,last:boolean)=>{
      const rises=[first?null:h[n]-h[n-stride],last?null:h[n+stride]-h[n]]
      const own=rises.filter(rise=>rise!==null&&Math.abs(rise)<60)
      return own.reduce<number>((sum,rise)=>sum+rise!,0)*.01/(own.length||1)
    }
    const dx=slope(1,x===0,x===192),dz=slope(193,z===0,z===192),inv=1/Math.sqrt(1+dx*dx+dz*dz)
    norm[j]=-dx*inv;norm[j+1]=inv;norm[j+2]=-dz*inv
  })
  const key=width+'x'+height+'x'+edges.map(Number).join('')
  const cached=indices.get(key)
  const Index=count+extra>65535?Uint32Array:Uint16Array
  const faces=cached||new Index((nx*nz+extra/width*nx)*6)
  let p=0,skirtDepth=0
  if(!cached){
    for(let k=0;k<nz;k++){
      for(let i=0;i<nx;i++){
        const a=i+k*width,b=a+1,c=a+width,d=c+1
        faces[p++]=a;faces[p++]=c;faces[p++]=b;faces[p++]=b;faces[p++]=c;faces[p++]=d
      }
    }
  }
  if(!far){
    // Downward skirts cover the height differences between adjacent LOD steps.
    let skirt=0
    for(let e=0;e<4;e++){
      if(!edges[e])continue
      const start=count+skirt++*width
      const reach=boundary?.[e],drop=skirtDrop(h,e)
      skirtDepth=Math.max(skirtDepth,drop)
      let prev=0
      for(let i=0;i<=nx;i++){
        const j=[i,nx+i*width,count-i-1,(nx-i)*width][e]
        const a=start+i
        pos[3*a]=pos[3*j];pos[3*a+1]=pos[3*j+1]-drop;pos[3*a+2]=pos[3*j+2]
        // Join the 1/2/4 m edge to the actual coarse profile. A downward
        // skirt alone leaves a slit when that profile is above the detail.
        if(reach!=null){
          pos[3*a]+=[0,reach,0,-reach][e]
          pos[3*a+2]+=[-reach,0,reach,0][e]
          const span=coarseStep/step,offset=i%span
          const delta=[1,width,-1,-width][e]
          const first=j-offset*delta
          pos[3*a+1]=offset?T.MathUtils.lerp(pos[3*first+1],pos[3*(first+span*delta)+1],offset/span):pos[3*j+1]
        }
        norm[3*a+1]=1
        if(!cached&&i){
          faces[p++]=prev;faces[p++]=j;faces[p++]=a;faces[p++]=a;faces[p++]=a-1;faces[p++]=prev
        }
        prev=j
      }
    }
  }
  if(!cached)indices.set(key,faces)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(pos,3))
  g.setAttribute('normal',new T.BufferAttribute(norm,3))
  g.setIndex(new T.BufferAttribute(faces,1))
  // We already visited every height. Avoid two more vertex scans per patch.
  const centre=new T.Vector3(tile.x+(col+nx*.5)*step,(hi+lo)*.005-skirtDepth*.5,tile.z+(row+nz*.5)*step)
  g.boundingSphere=new T.Sphere(centre,Math.hypot(nx*step,nz*step,(hi-lo)*.01+skirtDepth)*.5+.001+(boundary?.includes(transition)?transition:0))
  return g
}

export function terrainKit(meta:Bounds,horizon:Horizon,weather:{u:Uniforms},cut?:(x:number,z:number,size:number,tile?:HeightField)=>string,farCut:string|((x:number,z:number,size:number)=>string)='',
  nearFragment?:(x:number,z:number,size:number)=>string,rockTier:()=>number=()=>1,
  /** Told of distant ground some time before its cuts are asked for. */
  survey?:(x:number,z:number,size:number)=>void){
  const [x,z,x1,z1]=meta.bounds
  const cells=meta.cells&&new Set(meta.cells)
  const nx=(x1-x)/horizon.step,nz=(z1-z)/horizon.step
  const ints=new Uint8Array(32*4)
  palette.forEach((v,i)=>{
    const c=new T.Color(v)
    ints.set([Math.round(c.r*255),Math.round(c.g*255),Math.round(c.b*255),255],i*4)
  })
  const shared={...weather.u,rcTint:{value:arrayTexture(ints,32,1,T.RGBAFormat)},autumn:{value:0},rcHigh:{value:false},rcRockTier:{value:1}}
  const skins=new WeakMap<T.Material,RockSkin&{ground:T.DataTexture}>()
  // Tiles without rock share one empty texel.
  const noRock:RockSkin={map:{value:arrayTexture(new Uint8Array(2),1,1,T.RGFormat)},at:{value:new T.Vector3()}}
  // Don't bind the optional reflection as a material input for ordinary terrain.
  const maskW=(x1-x)/SIZE,maskH=(z1-z)/SIZE
  const maskData=new Uint8Array(maskW*maskH)
  const mask=arrayTexture(maskData,maskW,maskH)
  const data={x,z,ground:typeof horizon.ground==='string'?bytes(horizon.ground):horizon.ground,dim:nx+1,height:nz+1,factor:1}
  // A single continuous mesh defeats frustum culling for the 8 km extent.
  // Partition it on identical grid corners, excluding entirely submerged slabs.
  const distant=new T.Group()
  const horizonMap=arrayTexture(data.ground,data.dim,data.height)
  const materials=new Map<string,T.MeshLambertMaterial>()
  function distantMaterial(sample:HeightField,size:number){
    const cuts=typeof farCut==='string'?farCut:farCut(sample.x,sample.z,size)
    let material=materials.get(cuts)
    if(!material){
      material=surface(shared,data,mask,new T.Vector2(x1-x,z1-z),cuts,undefined,undefined,horizonMap)
      materials.set(cuts,material)
    }
    return material
  }
  distant.name='Maa • far'
  const stride=72,step=horizon.step,patches:Patch[]=[]
  const grid=typeof horizon.h==='string'?null:horizon.h
  if(grid&&(grid.length!==(nx+1)*(nz+1)||data.ground.length!==grid.length))throw Error('Invalid horizon.rc dimensions')
  function patchHeights(heights:Int16Array,col:number,row:number,dx:number,dz:number){
    const h=new Int16Array((dx+1)*(dz+1))
    for(let b=0;b<=dz;b++){
      const i=col+(row+b)*(nx+1)
      h.set(heights.subarray(i,i+dx+1),b*(dx+1))
    }
    return h
  }
  // Legacy packs decode a strip at a time. With a binary grid, copy only
  // nearby patches and let their samples go once geometry has been built.
  for(let row=0;row<nz;row+=stride){
    const dz=Math.min(nz-row,stride)
    const start=row*(nx+1)/3*8,end=Math.ceil((row+dz+1)*(nx+1)/3)*8
    const strip=typeof horizon.h==='string'?bytes(horizon.h.slice(start,end),Int16Array):null
    for(let col=0;col<nx;col+=stride){
      const dx=Math.min(nx-col,stride)
      const h=strip?patchHeights(strip,col,0,dx,dz):null
      if(h&&!h.some(t=>t>=18))continue
      const origin:[number,number]=[x+(col+dx*.5)*step,z+(row+dz*.5)*step]
      const sample=h?{x:x+col*step,z:z+row*step,h}:null
      patches.push({sample,origin,col,row,dx,dz,mesh:null})
    }
  }
  // The coarse grid spans omitted and inactive detail cells too. Only its
  // outside perimeter needs a fade, including corners crossed by whole roofs.
  function patchGeometry(sample:HeightField,dx:number,dz:number){
    const left=Number(sample.x===x),right=Number(sample.x+dx*step===x1)
    const top=Number(sample.z===z),bottom=Number(sample.z+dz*step===z1)
    if(!(left||right||top||bottom))return geometry(sample,step,dx,dz,true)
    const w=dx+left+right,h=dz+top+bottom
    const heights=new Int16Array((w+1)*(h+1))
    for(let j=0;j<=h;j++){
      const row=Math.min(dz,Math.max(0,j-top))*(dx+1)
      for(let i=0;i<=w;i++)heights[j*(w+1)+i]=sample.h[row+Math.min(dx,Math.max(0,i-left))]
    }
    const grid={x:sample.x-left*step,z:sample.z-top*step,h:heights}
    const g=geometry(grid,step,w,h,true)
    const p=g.attributes.position
    for(let j=0;j<=h;j++){
      if(left)p.setX(j*(w+1),x-perimeterReach)
      if(right)p.setX(j*(w+1)+w,x1+perimeterReach)
    }
    for(let i=0;i<=w;i++){
      if(top)p.setZ(i,z-perimeterReach)
      if(bottom)p.setZ(h*(w+1)+i,z1+perimeterReach)
    }
    g.computeBoundingSphere()
    return g
  }
  // Keep the 16-bit heights for recovery and return trips. Expand only
  // nearby patches, with a margin on either side of the original cutoff.
  function cull(cx:number,cz:number,radius:number){
    const limit=radius+410
    for(const patch of patches){
      const {origin,col,row,dx,dz}=patch
      const d2=(origin[0]-cx)**2+(origin[1]-cz)**2
      if(patch.mesh&&d2>(limit+192)**2){
        patch.mesh.removeFromParent()
        patch.mesh.geometry.dispose()
        patch.mesh=null
      }
      if(survey&&!patch.surveyed&&d2<(limit+SURVEY)**2){
        patch.surveyed=true
        survey(x+col*step,z+row*step,step*Math.max(dx,dz))
      }
      if(!patch.mesh&&!patch.submerged&&d2<(limit+48)**2){
        let sample=patch.sample
        if(!sample&&grid){
          const h=patchHeights(grid,col,row,dx,dz)
          if(!h.some(t=>t>=18)){patch.submerged=true;continue}
          sample={x:x+col*step,z:z+row*step,h}
        }
        if(!sample)continue
        const mesh=patch.mesh=new T.Mesh(patchGeometry(sample,dx,dz),distantMaterial(sample,step*Math.max(dx,dz)))
        mesh.renderOrder=10
        mesh.userData.origin=origin
        mesh.updateMatrixWorld(true)
        mesh.matrixAutoUpdate=false
        distant.add(mesh)
      }
      if(patch.mesh)patch.mesh.visible=d2<limit**2
    }
  }
  // Compute a 1 m resolution nearby surface, relaxing to 2 or 4 m farther out.
  function create(tile:SurfaceTile & HeightField & Pick<Tile,'key'|'fineTerrain'|'shift'> & Partial<Pick<Tile,'bedrock'>>,level:TerrainLevel,retained?:TerrainMesh['material'],tileOptics?:NearTileOptics){
    const opening=cut?.(tile.x,tile.z,SIZE,tile)
    // A fragment-only finish on an existing shaft must not force a new
    // mesh LOD or alter any shared Ground heights around it.
    const bed=tile.bedrock
    const cuts=(opening??'')+(nearFragment?.(tile.x,tile.z,SIZE)??'')
    let material=retained
    if(!material){
      const ground=arrayTexture(tile.ground,tile.dim,tile.height||tile.dim)
      let skin=noRock
      if(bed){
        const map=arrayTexture(bed.map,193,193,T.RGFormat)
        map.minFilter=map.magFilter=T.LinearFilter
        skin={map:{value:map},at:{value:new T.Vector3(tile.x,tile.z,1)}}
      }
      material=surface(shared,tile,null,null,cuts,tileOptics,skin,ground)
      if(bed){
        skins.set(material,{...skin,ground})
        material.addEventListener('dispose',()=>skin.map.value.dispose())
      }
    }
    // Coarser triangles can cross the track beyond the retaining wall.
    if(opening||tile.fineTerrain)level=0
    const nearStep=[1,2,4][level]
    const span=SIZE/nearStep
    const i=tile.x/SIZE,k=tile.z/SIZE
    // Keep interior shorelines at the surveyed edge. Outside the survey
    // spread the height difference over a short strip rather than a cliff.
    function reach(outer:boolean,a:number,b:number){
      if(outer)return transition
      return cells&&!cells.has(a+'_'+b)?0:null
    }
    const boundary=[reach(tile.z===z,i,k-1),reach(tile.x+SIZE===x1,i+1,k),
      reach(tile.z+SIZE===z1,i,k+1),reach(tile.x===x,i-1,k)]
    const field=new T.Mesh(geometry(tile,nearStep,span,span,false,0,0,boundary,step),material)
    field.receiveShadow=true
    field.name='maa '+tile.key
    // Broken faces and boulders near the camera, in the ground's own finish.
    const tier=shared.rcRockTier.value=rockTier(),own=skins.get(material)
    let relief:TerrainMesh|null=null
    if(bed&&own&&level<2&&(tier>0||bed.boulders.length)){
      const finish=surface(shared,tile,null,null,cuts,undefined,{...own,facets:true},own.ground)
      relief=facets(tile,bed,level===0&&tier>0,[4,4,7,10][tier],finish,field.geometry.boundingSphere)
      if(relief)field.add(relief)
      else finish.dispose()
    }
    field.userData.dispose=(keepMaterial?:boolean)=>{
      field.geometry.dispose()
      if(relief){relief.geometry.dispose();relief.material.dispose()}
      if(!keepMaterial)material.userData.dispose()
    }
    return field
  }
  function mark(tile:Pick<Tile,'i'|'k'>,value:boolean){
    const i=tile.i-x/SIZE,k=tile.k-z/SIZE
    maskData[i+k*maskW]=value?255:0
    mask.needsUpdate=true
  }
  const opening=(x:number,z:number)=>cut?.(x,z,SIZE)??''
  return {distant,create,mark,shared,cull,opening}
}
