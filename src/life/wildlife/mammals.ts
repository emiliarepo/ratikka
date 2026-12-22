import {Color,Vector3,Float32BufferAttribute} from 'three'
import {seed,shape,sides,type ShapeKit} from '../people/kit.js'
import {EYE,NOSE,mergeColored,spineLoft} from './geometry.js'
import type {AnimalRigDef,PartDef} from './models.js'

type Section=readonly [height:number,fore:number,width:number,depth:number,coat:number,belly?:number,back?:number]
const cream=0xefe5cd,umber=0x50342b

function coat(rows:readonly Section[],segments=10){
  return spineLoft(rows.map(([y,z,rx,ry,color,belly,top])=>({y,z,rx,ry,color,belly,top})),segments)
}

function legs(end:'F'|'B',offset:number,pivot:number,z:number,rows:readonly Section[]):PartDef[]{
  const limb=shape(k=>{
    const n=8
    const mesh=k.loft(0,rows.map(([y,d,w,r])=>[y-pivot,w,r,d]),n)
    for(const [j,row] of rows.entries()){
      const c=new Color(row[4])
      for(let i=0;i<n;i++)mesh.attributes.color.setXYZ(j*n+i,c.r,c.g,c.b)
    }
  })
  return [
    {name:'leg'+end+'L',parent:'body',pivot:[-offset,pivot,z],geometry:limb},
    {name:'leg'+end+'R',parent:'body',pivot:[offset,pivot,z],geometry:limb.clone()},
  ]
}

function eyes(k:ShapeKit,x:number,y:number,z:number,r:number,rim:number,iris=EYE){
  for(const s of sides){
    k.ball(rim,s*x,y,z,r*.77,r*1.35,r*1.5,0,-s*.55)
    k.ball(iris,s*(x+r*.23),y,z+r*.16,r*.79,r,r*1.11,0,-s*.55)
    if(iris!==EYE)k.ball(EYE,s*(x+r*.52),y,z+r*.36,r*.58,r*.64,r*.8,0,-s*.55)
    k.ball(0xebf0da,s*(x+r*.66),y+r*.4,z+r*.76,r*.19,r*.18,r*.19)
  }
}

function buildSquirrel():AnimalRigDef{
  const red=0xad4821,rust=0x803a22,ginger=0xce682b,bib=0xffeed1
  const body=coat([
    [.032,-.041,.024,.021,rust,bib],
    [.047,-.034,.046,.039,red,bib,rust],
    [.078,-.027,.049,.043,ginger,bib,red],
    [.111,-.013,.041,.039,ginger,bib,red],
    [.141,.008,.032,.031,red,bib,rust],
    [.164,.021,.022,.023,red,bib],
  ],12)
  const head=mergeColored([
    coat([
      [.003,-.022,.019,.018,rust],[.01,-.01,.032,.031,red,bib,rust],
      [.012,.014,.034,.032,ginger,bib,red],[.005,.034,.024,.021,ginger,bib],
      [-.001,.052,.011,.01,red,bib],
    ]),
    ...sides.map(s=>coat([
      [.0,0,.009,.006,red],[.017,-.003,.011,.007,red,0xda8b65,rust],
      [.029,-.006,.009,.005,rust,red],[.042,-.011,.003,.002,umber],
    ],7).rotateZ(-s*.22).translate(s*.018,.03,-.003)),
    shape(k=>{
      k.ball(NOSE,0,.001,.053,.007,.004,.004)
      eyes(k,.028,.018,.026,.008,0xe49e62)
      for(const s of sides){
        k.ball(bib,s*.009,-.005,.043,.01,.008,.01)
        k.rod(rust,new Vector3(s*.023,.052,-.007),new Vector3(s*.033,.071,-.02),.005,.0005,4)
      }
    }),
  ])
  const tail=coat([
    [0,0,.011,.012,rust],[.014,-.032,.02,.019,rust,ginger],
    [.05,-.05,.033,.032,red,ginger,rust],[.073,-.053,.038,.038,rust,red,0x542c26],
    [.096,-.052,.041,.042,rust,red,0x542c26],[.117,-.047,.042,.044,rust,red,0x693024],
    [.137,-.036,.041,.041,rust,ginger,0x693024],[.151,-.023,.037,.036,red,ginger,rust],
    [.162,-.006,.031,.032,red,ginger,rust],
    [.169,.018,.02,.021,ginger,red,rust],[.162,.041,.003,.004,red],
  ])
  const arms=mergeColored([
    ...sides.map(s=>spineLoft([
      {x:s*.021,y:.007,z:-.005,rx:.009,ry:.008,color:red},
      {x:s*.026,y:-.005,z:0,rx:.012,ry:.014,color:red},
      {x:s*.03,y:-.017,z:.008,rx:.012,ry:.014,color:red},
      {x:s*.029,y:-.022,z:.018,rx:.011,ry:.011,color:ginger},
      {x:s*.024,y:-.017,z:.031,rx:.009,ry:.01,color:ginger},
      {x:s*.016,y:-.009,z:.046,rx:.006,ry:.008,color:red},
      {x:s*.013,y:-.004,z:.054,rx:.006,ry:.008,color:rust},
      {x:s*.01,y:-.003,z:.062,rx:.005,ry:.006,color:rust},
      {x:s*.006,y:0,z:.067,rx:.003,ry:.003,color:umber},
    ],8)),
    shape(k=>{
      k.ball(0x9c5e30,0,-.005,.057,.013,.017,.013)
      k.ball(0x533c2a,0,.005,.057,.014,.007,.014)
      k.rod(umber,new Vector3(0,.009,.057),new Vector3(.003,.016,.053),.002,.001,4)
    }),
  ])
  return {species:'squirrel',name:'Red Squirrel (Orava)',habitat:'Parks & woods',category:'mammal',height:.24,parts:[
    {name:'body',pivot:[0,0,0],geometry:body},
    {name:'tail',parent:'body',pivot:[0,.048,-.054],geometry:tail},
    {name:'head',parent:'body',pivot:[0,.157,.021],geometry:head},
    {name:'arms',parent:'body',pivot:[0,.127,.014],geometry:arms},
    ...legs('B',.037,.057,-.016,[
      [0,.013,.01,.033,rust],[.007,.014,.013,.037,rust],[.015,-.006,.013,.019,red],
      [.037,.005,.02,.03,ginger],[.055,.003,.021,.031,red],[.067,-.002,.018,.024,red],[.078,-.008,.006,.011,rust],
    ]),
  ]}
}

function buildLeporid(species:'hare'|'rabbit'):AnimalRigDef{
  const hare=species==='hare'
  const brown=hare?0xa16836:0x877668,tan=hare?0xbc8549:0xa08c75,dark=hare?0x614130:0x594e49
  const buff=hare?0xd4a164:0xc2ae92,white=0xf2e9dc,tip=0x241e1d
  const body=coat(hare?[
    [.169,-.265,.046,.058,brown,white],[.175,-.245,.071,.089,brown,white,dark],[.183,-.214,.085,.103,brown,white,dark],
    [.196,-.125,.094,.111,tan,white,dark],[.199,-.035,.079,.094,brown,cream,dark],
    [.211,.074,.072,.089,tan,buff,brown],[.231,.107,.068,.086,tan,buff,brown],[.252,.132,.066,.075,brown,buff,dark],
    [.308,.163,.048,.05,brown,tan,dark],
  ]:[
    [.10,-.18,.042,.049,brown,white],[.105,-.162,.063,.078,brown,white,dark],[.113,-.133,.075,.09,brown,white,dark],
    [.117,-.061,.079,.093,tan,white,dark],[.115,.018,.066,.078,brown,cream,dark],
    [.129,.066,.062,.074,tan,cream,brown],[.149,.094,.056,.064,tan,cream,brown],[.181,.116,.044,.044,brown,buff],
  ],12)
  const tail=coat([
    [.006,-.039,.006,.006,white],[.011,-.022,.022,.021,white,white,hare?tip:dark],
    [.004,.003,.027,.027,white,white,hare?tip:brown],[0,.029,.016,.012,brown,white],
  ]).translate(0,hare?.157:.085,hare?-.274:-.184)
  const head=mergeColored([
    coat([
      [.001,-.034,.035,.038,brown,buff,dark],[.016,-.009,.053,.055,brown,buff,dark],
      [.014,.028,.05,.052,tan,cream,dark],[-.001,.062,.039,.037,brown,cream,tan],
      [-.014,.092,.03,.024,tan,white,brown],[-.013,.106,.017,.014,buff,white],
    ],12),
    shape(k=>{
      for(const s of sides)k.ball(cream,s*.014,-.021,.091,.017,.016,.019)
      k.ball(umber,0,-.009,.107,.013,.008,.006)
      eyes(k,.046,.026,.035,.012,buff,hare?0xab6d28:EYE)
    }),
  ])
  if(!hare)head.scale(.89,.88,.79)
  const ears=sides.map((s):PartDef=>{
    const ear=coat([
      [0,0,.012,.009,dark],[.035,-.007,.018,.011,brown,0xbc8065,dark],
      [.085,-.021,.026,.012,cream,0xac8068,dark],[.125,-.033,.021,.011,buff,0x725449,dark],
      [.141,-.039,.016,.008,hare?tip:brown,hare?tip:0xb17464,hare?tip:dark],
      [.157,-.043,.005,.003,hare?tip:dark],
    ])
    if(!hare)ear.scale(.81,.59,.65)
    return {name:s<0?'earL':'earR',parent:'head',pivot:[s*(hare?.024:.021),hare?.055:.048,-.005],
      geometry:ear.rotateZ(-s*(hare?.18:.1)).rotateX(s<0?-.09:.02)}
  })
  return {species,name:hare?'European Hare (Rusakko)':'European Rabbit (Villikani)',habitat:hare?'Parks & meadows':'Lawns & thickets',
    category:'mammal',height:hare?.525:.325,parts:[
      {name:'body',pivot:[0,0,0],geometry:mergeColored([body,tail])},
      {name:'head',parent:'body',pivot:hare?[0,.313,.178]:[0,.184,.131],geometry:head},
      ...ears,
      ...legs('F',hare?.046:.035,hare?.204:.129,hare?.116:.075,hare?[
        [0,.027,.013,.032,buff],[.013,.026,.017,.037,tan],[.028,.002,.013,.016,buff],
        [.086,-.005,.012,.013,tan],[.135,-.026,.016,.021,tan],[.18,-.011,.023,.031,brown],[.224,.004,.012,.017,brown],
      ]:[
        [0,.022,.013,.027,buff],[.012,.021,.015,.029,tan],[.025,0,.012,.015,tan],
        [.077,-.012,.013,.016,brown],[.109,-.008,.021,.027,tan],[.145,0,.019,.017,brown],
      ]),
      ...legs('B',hare?.069:.056,hare?.194:.12,hare?-.158:-.102,hare?[
        [0,.014,.017,.073,buff],[.014,.013,.021,.078,buff],[.027,-.038,.017,.029,tan],
        [.072,-.018,.021,.033,brown],[.117,.035,.033,.055,tan],[.166,.021,.044,.081,brown],
        [.205,.003,.042,.072,brown],[.245,-.016,.023,.049,brown],[.264,-.027,.007,.017,brown],
      ]:[
        [0,.015,.015,.052,buff],[.012,.015,.02,.056,buff],[.025,-.017,.02,.03,tan],
        [.064,.008,.032,.058,tan],[.109,.002,.037,.065,brown],[.147,-.008,.025,.049,brown],[.163,-.009,.012,.03,brown],
      ]),
    ]}
}

function buildHedgehog():AnimalRigDef{
  const quill=0x5b4639,mask=0x51392f,fawn=0xae8761
  const n=38
  const rows:Section[]=[
    [.069,-.13,.007,.008,mask],[.069,-.126,.03,.028,quill,fawn],
    [.07,-.115,.05,.042,quill,fawn],[.071,-.1,.06,.05,quill,fawn],
    [.071,-.084,.067,.057,quill,fawn],[.071,-.068,.072,.062,quill,fawn],
    [.07,-.051,.075,.064,quill,fawn],[.07,-.035,.076,.065,quill,fawn],
    [.07,-.019,.075,.064,quill,fawn],[.069,-.003,.073,.062,quill,fawn],
    [.068,.013,.07,.058,quill,fawn],[.066,.028,.064,.055,quill,fawn],
    [.065,.042,.06,.051,quill,fawn],[.064,.055,.056,.047,quill,fawn],
    [.064,.067,.049,.043,quill,fawn],[.062,.078,.035,.034,mask,fawn],
  ]
  const body=coat(rows,n)
  const pos=Array.from(body.attributes.position.array),rgb=Array.from(body.attributes.color.array)
  const tips=[0xf5ddb0,0x806044,0xb19065,0xd3ad75].map(hex=>new Color(hex))
  const faces:number[]=[]
  for(let j=1;j<rows.length;j++)for(let i=0;i<n;i++){
    const a=(j-1)*n+i,b=j*n+i,c=(j-1)*n+(i+1)%n,d=c+n
    const t=(i+.5)*Math.PI*2/n
    if(Math.cos(t)<-.42||j===rows.length-1){
      faces.push(a,b,c,c,b,d)
      continue
    }
    const tip=pos.length/3,pattern=seed(b)
    const r=.009+.009*(pattern&255)/255
    const angle=t+((pattern>>8&255)/255-.5)*.51
    const lean=.012*(pattern>>16&255)/255
    const midpoint=(k:number)=>(pos[3*a+k]+pos[3*b+k]+pos[3*c+k]+pos[3*d+k])*.25
    pos.push(midpoint(0)+r*Math.sin(angle),midpoint(1)+r*Math.cos(angle),midpoint(2)-.016+j*.001-lean)
    const shade=tips[pattern>>>30]
    rgb.push(shade.r,shade.g,shade.b)
    faces.push(a,b,tip,b,d,tip,d,c,tip,c,a,tip)
  }
  faces.push(...body.index!.array.slice((rows.length-1)*n*6))
  body.setAttribute('position',new Float32BufferAttribute(pos,3))
  body.setAttribute('color',new Float32BufferAttribute(rgb,3))
  body.setIndex(faces)
  body.computeVertexNormals()
  const head=mergeColored([
    coat([
      [.003,-.015,.043,.039,mask,fawn],[.004,.012,.043,.038,fawn,0xccab82,quill],
      [-.003,.036,.034,.027,mask,fawn,0x896046],[-.016,.057,.018,.016,mask,fawn],
      [-.023,.074,.009,.009,mask],
    ],12),
    shape(k=>{
      k.ball(NOSE,0,-.021,.078,.01,.009,.008)
      eyes(k,.029,.003,.035,.0065,0x795339)
      for(const s of sides){
        k.ball(0x714833,s*.038,.02,.016,.011,.014,.006,0,s*.48,-s*.4)
        k.ball(0xb77a58,s*.04,.021,.02,.007,.009,.003,0,s*.48,-s*.4)
      }
    }),
  ])
  const foot:Section[]=[
    [0,.006,.008,.015,mask],[.007,.007,.01,.017,mask],[.015,-.002,.007,.008,mask],
    [.035,0,.012,.012,0x75513b],[.059,0,.015,.017,fawn],
  ]
  return {species:'hedgehog',name:'European Hedgehog (Siili)',habitat:'Gardens & hedges',category:'mammal',height:.152,parts:[
    {name:'body',pivot:[0,0,0],geometry:body},
    {name:'head',parent:'body',pivot:[0,.061,.071],geometry:head},
    ...legs('F',.035,.051,.041,foot),
    ...legs('B',.04,.05,-.076,foot),
  ]}
}

function buildFox():AnimalRigDef{
  const red=0xc65b27,amber=0xde813e,sable=0x733727,soot=0x272221,white=0xf5ebd7
  const body=coat([
    [.34,-.278,.036,.042,sable,amber],[.338,-.241,.083,.086,red,amber,sable],
    [.339,-.165,.098,.11,red,amber,0x924226],[.343,-.064,.085,.097,red,cream,0xa34b25],
    [.334,.04,.092,.114,amber,cream,red],[.335,.123,.093,.122,red,white,red],
    [.352,.182,.087,.114,amber,white,sable],[.395,.233,.076,.084,amber,white,red],
    [.431,.274,.061,.067,red,cream,red],
  ],12)
  const head=mergeColored([
    coat([
      [.003,-.04,.048,.045,red,cream],[.01,-.015,.074,.066,red,white,sable],
      [.012,.024,.079,.065,red,white,red],[.004,.062,.059,.05,amber,white,red],
      [-.012,.094,.035,.032,red,white,amber],[-.024,.141,.024,.022,cream,white,red],
      [-.018,.162,.017,.015,cream,cream,sable],
    ],12),
    ...sides.map(s=>coat([
      [0,0,.033,.019,soot,amber],[.029,-.006,.032,.02,sable,cream,soot],
      [.066,-.013,.018,.012,soot,0xba8361,soot],[.092,-.021,.003,.002,soot],
    ],8).rotateZ(-s*.27).rotateY(s*.3).translate(s*.044,.048,-.008)),
    shape(k=>{
      k.ball(NOSE,0,-.014,.166,.019,.013,.012)
      eyes(k,.052,.022,.069,.011,0x472722,0xb86b26)
      for(const s of sides){
        k.ball(white,s*.054,-.02,.04,.025,.019,.043,0,-s*.53,s*.08)
        k.ball(sable,s*.043,.008,.087,.008,.006,.021,.39,-s*.5,0)
        k.ball(amber,s*.052,.04,.057,.012,.006,.023,.16,-s*.58,0)
      }
      k.ball(umber,0,-.039,.13,.021,.003,.026)
    }),
  ])
  const tail=coat([
    [0,0,.033,.036,red],[-.037,-.07,.052,.053,red,sable,amber],
    [-.105,-.161,.069,.071,red,sable,amber],[-.165,-.264,.073,.078,0xa54422,sable,amber],
    [-.198,-.34,.056,.063,sable,sable,red],[-.209,-.366,.05,.058,cream,0xe7d2ab,white],
    [-.219,-.422,.03,.035,white],[-.217,-.458,.006,.008,white],
  ])
  return {species:'fox',name:'Red Fox (Kettu)',habitat:'Forests & parks',category:'mammal',height:.573,parts:[
    {name:'body',pivot:[0,0,0],geometry:body},
    {name:'head',parent:'body',pivot:[0,.435,.273],geometry:head},
    {name:'tail',parent:'body',pivot:[0,.341,-.25],geometry:tail},
    ...legs('F',.059,.315,.131,[
      [0,.021,.017,.03,soot],[.018,.019,.023,.035,soot],[.038,.003,.015,.018,soot],
      [.092,-.003,.014,.014,soot],[.153,-.009,.016,.017,0x3e2721],[.178,-.013,.02,.022,sable],
      [.229,-.023,.026,.032,red],[.282,0,.035,.049,amber],[.346,0,.033,.044,red],[.375,0,.013,.018,red],
    ]),
    ...legs('B',.065,.322,-.178,[
      [0,-.018,.018,.034,soot],[.02,-.018,.023,.037,soot],[.038,-.038,.015,.017,soot],
      [.106,-.069,.016,.017,soot],[.13,-.072,.02,.02,sable],[.187,-.036,.025,.034,red],
      [.23,.009,.036,.052,amber],[.281,.009,.047,.07,red],[.337,0,.041,.067,red],[.38,-.006,.014,.028,red],
    ]),
  ]}
}

function antlers(k:ShapeKit,roe:boolean){
  for(const s of sides){
    const base=0x735341,bone=0xb79464,ivory=0xe6cf9d
    const p=(x:number,y:number,z:number)=>new Vector3(s*x,y,z)
    const root=p(.043,.071,.016),brow=p(.058,.148,0)
    k.rod(base,root,brow,.018,.014,7)
    if(roe){
      const fork=p(.078,.245,-.027)
      k.rod(bone,brow,fork,.015,.011,7)
      k.rod(ivory,fork,p(.073,.34,.003),.011,.001,6)
      k.rod(bone,brow,p(.077,.236,.069),.01,.001,6)
      k.rod(ivory,fork,p(.091,.302,-.074),.009,.001,6)
    }else{
      const beam=p(.197,.217,-.058),bend=p(.284,.273,.026),point=p(.24,.308,.162)
      k.rod(base,brow,beam,.016,.018,7)
      k.rod(bone,beam,bend,.018,.015,7)
      k.rod(bone,bend,point,.015,.011,7)
      k.rod(ivory,point,p(.136,.31,.267),.011,.001,6)
      k.rod(bone,brow,p(.037,.279,.082),.012,.002,6)
      for(const [a,b,c] of [
        [beam,p(.223,.337,-.085),p(.199,.427,-.048)],
        [bend,p(.301,.345,.013),p(.271,.416,.043)],
        [point,p(.242,.365,.155),p(.214,.39,.188)],
      ]){
        k.rod(bone,a,b,.012,.008,6)
        k.rod(ivory,b,c,.008,.001,5)
      }
    }
  }
}

function buildDeer(species:'roe_deer'|'whitetail_buck'|'whitetail_doe'):AnimalRigDef{
  const roe=species==='roe_deer',buck=species==='whitetail_buck'
  const scale=roe?.744:buck?1.055:.94
  const brown=roe?0xbb6638:buck?0x845d43:0x9f704d
  const dark=roe?0x824227:buck?0x543b31:0x714832
  const tan=roe?0xd88d56:buck?0xb58d66:0xc49163
  const light=roe?0xe6c893:0xe6d4ae,white=0xf5ebd6,hoof=0x302a27
  const body=coat([
    [.766,-.544,.073,.097,white],[.774,-.521,.115,.144,roe?white:tan,white,dark],
    [.781,-.467,.162,.193,brown,roe?light:white,dark],[.788,-.354,.183,.212,brown,light,dark],
    [.766,-.22,.161,.194,brown,light,dark],[.742,-.083,.165,.20,brown,cream,dark],
    [.734,.081,.176,.216,brown,cream,dark],[.732,.212,.176,.241,brown,light,dark],
    [.736,.315,.153,.231,tan,light,brown],[.736,.405,.113,.163,brown,cream,brown],
    [.748,.459,.067,.088,tan,cream],
  ],12)
  const neck=coat([
    [-.077,-.046,.134,.128,brown,light,dark],[.016,.005,.145,.158,brown,light,dark],
    [.13,.075,.132,.153,brown,light,dark],[.262,.154,.103,.119,brown,tan,dark],
    [.347,.21,.089,.097,brown,roe?light:white,dark],[.436,.273,.077,.082,brown,white,dark],
    [.487,.306,.054,.06,brown,white,dark],
  ],12)
  if(!buck)neck.scale(.82,1,1)
  const head=mergeColored([
    coat([
      [.017,-.052,.059,.068,brown,light,dark],[.018,-.005,.099,.098,brown,white,dark],
      [.011,.055,.098,.103,brown,white,dark],[-.008,.109,.081,.088,tan,light,brown],
      [-.049,.167,.06,.066,brown,cream,dark],[-.082,.233,.047,.05,tan,cream,brown],
      [-.095,.272,.048,.045,light,white,dark],[-.091,.293,.038,.03,cream,white,dark],
    ],12),
    ...sides.map(s=>coat([
      [0,0,.019,.016,brown],[.056,-.014,.042,.022,dark,light,brown],
      [.109,-.026,.05,.024,dark,cream,brown],[.157,-.012,.03,.019,dark,light,tan],
      [.195,.004,.004,.003,dark],
    ]).rotateZ(-s*(roe?.73:.97)).rotateY(s*.16).translate(s*.075,.052,-.014)),
    shape(k=>{
      k.ball(NOSE,0,-.08,.291,.042,.027,.023)
      k.ball(umber,0,-.116,.27,.043,.005,.031)
      eyes(k,.081,.021,.104,.018,roe?0xdbc39c:0xe5d1a9,0x56372b)
      for(const s of sides){
        k.ball(cream,s*.079,.048,.094,.008,.007,.036,.36,-s*.43,0)
        k.ball(0x55382e,s*.076,.006,.125,.007,.008,.027,.6,-s*.43,0)
      }
      if(roe||buck)antlers(k,roe)
    }),
  ])
  const tail=roe?coat([
    [0,0,.029,.031,cream],[-.036,-.02,.022,.023,white],[-.058,-.026,.006,.008,white],
  ]):coat([
    [0,0,.034,.033,brown,dark,white],[-.062,-.038,.052,.044,brown,dark,white],
    [-.138,-.058,.061,.041,cream,brown,white],[-.215,-.065,.044,.026,white,tan,white],
    [-.257,-.071,.009,.009,white],
  ])
  const parts:PartDef[]=[
    {name:'body',pivot:[0,0,0],geometry:body},
    {name:'neck',parent:'body',pivot:[0,.715,.365],geometry:neck},
    {name:'head',parent:'neck',pivot:[0,.46,.29],geometry:head},
    {name:'tail',parent:'body',pivot:[0,.837,-.524],geometry:tail},
    ...legs('F',.111,.704,.269,[
      [0,.03,.025,.048,hoof],[.026,.026,.028,.049,hoof],[.061,.014,.026,.03,hoof],
      [.065,.01,.024,.027,light],[.111,-.008,.024,.026,tan],[.16,-.009,.018,.021,tan],
      [.287,0,.025,.028,tan],[.327,0,.028,.031,brown],[.453,-.033,.038,.042,brown],
      [.532,-.056,.048,.061,tan],[.638,-.007,.065,.091,brown],[.742,.006,.068,.107,brown],
      [.841,-.012,.023,.04,brown],
    ]),
    ...legs('B',.122,.725,-.363,[
      [0,.001,.025,.047,hoof],[.024,-.002,.027,.051,hoof],[.059,-.015,.026,.028,hoof],
      [.064,-.017,.024,.028,light],[.114,-.042,.024,.025,tan],[.16,-.046,.019,.022,tan],
      [.298,-.084,.025,.027,brown],[.339,-.094,.027,.031,brown],[.378,-.069,.032,.04,tan],
      [.453,-.009,.044,.058,tan],[.538,.038,.062,.105,brown],[.635,.024,.077,.143,brown],
      [.735,-.003,.078,.147,brown],[.834,-.019,.059,.106,brown],[.911,-.018,.013,.042,brown],
    ]),
  ]
  for(const part of parts){
    const [x,y,z]=part.pivot
    part.pivot=[x*scale,y*scale,z*scale]
    part.geometry.scale(scale,scale,scale)
  }
  return {species,name:roe?'Roe Deer (Metsäkauris)':buck?'White-tailed Buck (Valkohäntäpeura)':'White-tailed Doe (Valkohäntäpeura)',
    habitat:roe?'Woodland edges':'Forests & clearings',category:'mammal',height:scale*(roe?1.515:buck?1.602:1.34),parts}
}

export const mammals={
  squirrel:{speed:1.55,rig:buildSquirrel},
  hare:{speed:1.85,rig:()=>buildLeporid('hare')},
  rabbit:{speed:1.4,rig:()=>buildLeporid('rabbit')},
  hedgehog:{speed:.48,rig:buildHedgehog},
  fox:{speed:2.35,rig:buildFox},
  roe_deer:{speed:2.55,rig:()=>buildDeer('roe_deer')},
  whitetail_buck:{speed:2.65,rig:()=>buildDeer('whitetail_buck')},
  whitetail_doe:{speed:2.6,rig:()=>buildDeer('whitetail_doe')},
}
