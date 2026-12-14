import type {Matrix4} from 'three'

let enabled=false
export function setCostumes(on:boolean):void { enabled=on }
export function costumesEnabled():boolean { return enabled }

type Place=(parent:Matrix4,colour?:number,...pose:number[])=>void
type Shape={
  ball:(colour:number,...pose:number[])=>void
  loft:(colour:number,rows:number[][],segments:number,...pose:number[])=>void
}
type Part=(capacity:number,build:(shape:Shape)=>void)=>Place
const cream=0xf1e4ce,ink=0x211f25,white=0xfffdfa,rose=0xb87570
const pelts=[
  {kind:'fox',fur:0xb5522c,trim:0x452d29,iris:0x80bca2},
  {kind:'hare',fur:0x9d9398,trim:0x514752,iris:0x698897},
  {kind:'lynx',fur:0xcb9458,trim:0x51382a,iris:0x8caa75},
  {kind:'raccoon',fur:0x687985,trim:0x2a303a,iris:0xc7984b}
]
type Pelt=typeof pelts[number]
const sides=[-1,1]

// One rigid batch per mask, looking down local -Z. Nest the eye layers on
// the sloping cheeks so the catchlights read from the side as well.
function mask({ball,loft}:Shape,{kind,fur,trim,iris}:Pelt){
  const hare=kind==='hare',cat=kind==='lynx',ring=kind==='raccoon'
  const nose=hare?.181:cat?.19:ring?.204:.232
  loft(fur,[[-.012,.071,.089],[.055,.144,.137],[.115,.164,.151],[.175,.152,.142],[.234,.117,.112],[.26,.058,.063]],14)
  ball(cream,0,.053,-.061,.117,.069,.096)
  for(const s of sides){
    const roll=-s*(hare?(s>0?.36:.12):ring?.65:.44)
    if(hare||ring){
      const h=hare?.132:.058
      ball(fur,s*.092,.195+h*.86,.019,.058,h,.045,.12,0,roll)
      ball(hare?rose:trim,s*.092,.195+h*.86,-.003,.039,h*.83,.029,.12,0,roll)
    }else{
      loft(trim,[[0,.079,.053],[.068,.063,.042],[.143,.006,.007]],8,s*.088,.199,0,0,0,roll)
      loft(rose,[[0,.055,.025],[.095,.003,.004]],8,s*.098,.227,-.03,0,0,roll)
      if(cat)loft(ink,[[0,.02,.018],[.06,.002,.001]],5,s*.144,.315,0,0,0,roll)
    }
    ball(cream,s*.104,.074,-.068,cat?.078:.062,.054,.059,0,0,s*.38)
    if(cat||kind==='fox'){
      loft(cat?trim:cream,[[0,.046,.039],[.089,.002,.002]],6,s*.125,.079,-.048,0,0,-s*1.14)
    }
    if(cat)for(let i=0;i<2;i++)
      ball(trim,s*.136,.118+i*.039,.024,.021,.011,.043,0,0,s*.22)
    const eye=(c:number,x:number,y:number,z:number,w:number,h:number,d:number)=>
      ball(c,s*x,y,z,w,h,d,0,-s*.43,-s*.11)
    if(ring)eye(trim,.079,.129,-.106,.084,.055,.036)
    eye(ink,.069,.139,-.132,.038,.029,.018)
    eye(cream,.069,.137,-.136,.034,.024,.017)
    eye(iris,.065,.137,-.142,.026,.023,.015)
    eye(ink,.063,.14,-.149,.019,.02,.012)
    eye(white,.057,.148,-.16,.006,.007,.004)
    ball(ring?cream:trim,s*.074,.184,-.114,.029,.008,.01,0,-s*.43,s*(cat?.16:-.12))
    ball(trim,s*.022,.055,-nose+.038,.032,.006,.029,0,0,s*.12)
    ball(cream,s*.029,.079,-nose+.045,.045,.029,.049,0,0,s*.11)
    if(cat||kind==='fox')for(let i=0;i<3;i++)
      eye(trim,.091+i*.014,.075+(i%2)*.012,-.123+i*.002,.004,.004,.005)
  }
  ball(fur,0,.109,-.133,.053,.043,nose-.139)
  ball(hare||cat?rose:ink,0,.099,-nose,.029,.019,.017)
  ball(white,-.008,.107,-nose-.014,.008,.004,.003)

  if(cat)for(const s of sides)ball(trim,s*.048,.237,-.043,.013,.016,.047,.39,0,s*.36)
}

export function wardrobe(part:Part){
  const heads=new Map<Pelt,Place>()
  const paw=part(64,({ball})=>{
    ball(white,0,-.051,0,.052,.067,.059)
    for(const s of [-1,0,1])ball(cream,0,-.092+.01*Math.abs(s),.038*s,.041,.038,.026)
    ball(cream,0,-.028,-.052,.03,.042,.024,-.48)
  })
  const foot=part(48,({ball,loft})=>{
    loft(white,[[-.09,.074,.132,-.048],[-.046,.083,.132,-.048],[.047,.062,.074]],9)
    for(const s of [-1,0,1])ball(cream,s*.049,-.041,-.16+.014*Math.abs(s),.035,.048,.057)
  })
  const cuff=part(48,({loft})=>{
    loft(white,[[-.279,.049,.048],[-.186,.057,.061],[-.17,.055,.057]],9)
  })
  const body=part(32,({loft})=>loft(white,[
    [-.092,.133,.108],[-.027,.179,.137],[.116,.176,.144],[.295,.193,.154],
    [.394,.214,.141],[.454,.179,.113],[.501,.106,.091]
  ],12))
  const bib=part(32,({ball})=>{
    ball(cream,0,.272,-.132,.107,.223,.053,-.08)
    ball(cream,0,.47,-.014,.149,.08,.134)
  })
  const spots=part(24,({ball})=>{
    for(const s of sides){
      ball(white,s*.071,.339,.113,.039,.025,.014,0,s*.27,s*.45)
      ball(white,s*.053,.272,.116,.025,.016,.012,0,s*.24,s*.45)
    }
  })
  const plume=part(48,({loft})=>{
    loft(0xb5522c,[[-.36,.091,.092,.13],[-.24,.104,.098,.091],[-.12,.071,.073,.042],[0,.041,.041]],9)
    loft(cream,[[-.523,.012,.014,.217],[-.428,.074,.076,.172],[-.36,.091,.092,.13]],9)
  })
  const rings=part(24,({loft})=>{
    for(let i=0;i<5;i++)loft(i%2?0x677982:0x2a303a,
      [[-.1,i===4?.031:.076,i===4?.032:.076,.032],[0,i?.076:.049,i?.076:.049]],9,0,-i*.1,i*.032)
  })
  const puff=part(32,({ball})=>ball(cream,0,-.04,.037,.086,.099,.085))
  return {paw,foot,cuff,body,bib,spots,draw(a:number,b:number,head:Matrix4,hips:Matrix4,compact:boolean,sitting:boolean,sway:number,swing:number){
    const p=pelts[(a>>>4)%pelts.length]
    let draw=heads.get(p)
    if(!draw){draw=part(24,shape=>mask(shape,p));heads.set(p,draw)}
    const scale=compact?.84:.94
    draw(head,white,0,0,0,0,0,0,scale,compact&&p.kind==='hare'?.74:scale,scale)
    // Tuck tails out of the seat back and the closing door envelope.
    if(!sitting){
      const tail=compact||p.kind==='hare'?puff:p.kind==='raccoon'?rings:plume
      const length=p.kind==='lynx'?.47:1
      tail(hips,white,0,.004,.11,compact?0:-.24,0,.17*sway-.39*swing,1,length,length)
    }
    return {fur:p.fur,trim:p.trim,full:b%3===1,spotted:p.kind==='lynx'}
  }}
}
