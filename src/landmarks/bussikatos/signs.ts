import * as T from 'three'

// HSL December 2026 service week. Empty rows retain mapped bay numbers.
export const services=[
  ['Saapuvat','Ankommande'],[],
  ['200 Espoon keskus','202N  227N  231N  235N'],
  ['345 Rinnekoti','345K  345N'],['321 Vanhakartano'],['300 Myyrmäki'],[],[],
  ['415N Lentoasema','436N Kalajärvi'],['431 Kivistö','431B  431N'],['40 Kannelmäki']
]

// One sheet for backlit flags, departure panels, terminal directory and lamps.
export function signage(){
  if(typeof document==='undefined')return null
  const canvas=document.createElement('canvas')
  canvas.width=2048
  canvas.height=1024
  const g=canvas.getContext('2d')
  if(!g)throw new TypeError('Canvas 2D context unavailable')
  const ctx=g
  function rect(x: number,y: number,w: number,h: number,c: string){ctx.fillStyle=c;ctx.fillRect(x,y,w,h)}
  function label(x: number,y: number,size: number,text: string,max: number,c='#fff'){
    ctx.font='bold '+size+'px Arial, sans-serif'
    ctx.fillStyle=c
    ctx.fillText(text,x,y,max)
  }
  rect(0,0,2048,1024,'#1b2529')
  services.forEach((rows,i)=>{
    const x=i%4*512,y=Math.floor(i/4)*256
    rect(x+2,y+2,208,156,'#008ac5')
    rect(x+2,y+123,208,35,'#ffd12a')
    g.textAlign='center'
    label(x+106,y+104,111,String(20+i),180)
    label(x+106,y+149,24,'Elielinaukio',188,'#20211a')
    rect(x+2,y+160,208,78,'#f3f5ef')
    if(rows.length){
      const ids=i?rows.map(r=>r.split(' ')[0]).join('   '):'Saapuvat'
      label(x+106,y+211,34,ids,188,'#142d40')
    }
    g.textAlign='left'
    rows.forEach((row,j)=>label(x+229,y+43+j*39,30,row,265,'#ffc156'))
    rect(x+224,y+107,278,129,'#edf2f2')
    label(x+232,y+135,22,'Elielinaukio  /  '+(20+i),255,'#0071a3')
    for(let j=0;j<7;j++)for(let k=0;k<4;k++)
      rect(x+233+k*66,y+146+j*12,43+12*Math.sin(k*21+j),4,'#607784')
  })
  label(28,825,42,'E L I E L I N A U K I O     /     E L I E L P L A T S E N',944)
  services.forEach(([row],i)=>{
    if(!row)return
    const n=[0,2,3,4,5,8,9,10].indexOf(i)
    label(25+490*(n%2),872+Math.floor(n/2)*42,32,(i+20)+'    '+row,465,'#ffcc6d')
  })
  rect(1060,798,200,200,'#fff2cd')
  // The three directory inserts group the actual destinations by bay.
  const directory: [number,...string[]][][]=[
    [[22,'200 Espoon keskus','202N Leppävaara','227N Jorvi','231N Vanhakartano','235N Espoon keskus']],
    [[23,'345  345K  345N','Rinnekoti'],[24,'321 Vanhakartano'],[25,'300 Myyrmäki']],
    [[28,'415N Lentoasema','436N Kalajärvi'],[29,'431 Kivistö','431B Vantaanlaakso','431N Lentoasema']]
  ]
  for(const [column,entries] of directory.entries()){
    const x=1290+column*240
    rect(x,777,228,240,'#e5eceb')
    let y=783
    for(const [number,...rows] of entries){
      rect(x+5,y,218,30,'#007aaf')
      label(x+12,y+23,22,'Laituri  '+number,195)
      y+=32
      for(const row of rows){
        label(x+10,y+20,19,row,205,'#243942')
        y+=27
      }
      y+=6
    }
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return map
}
