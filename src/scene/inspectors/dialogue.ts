import type {Notice} from './patrol.js'

/** Excuse spoken by the passenger and the inspector's paired reply. */
export interface Pair {
  readonly id:string
  readonly excuse:string
  readonly reply:string
  readonly situation?:Situation
}
export type Situation='fined'|'expiredRecent'|'expiredOld'|'wrongZone'|'winter'|'nextStop'
export type SimpleKey=Exclude<Notice,'caught'|'pockets'>|'launch'|'slide'|'metroSlide'|'landed'|'snowLanded'|'seaLanded'|'stone'|'sorry'|'indeed'|'running'|'finedAsk'

/** C-zone commuter rail stations where an AB ticket is no longer valid. */
const cZone=new Set([
  'Aviapolis','Kivistö','Vehkala','Vantaankoski','Martinlaakso','Louhela',
  'Leinelä','Lentoasema','Koivukylä','Rekola','Tuomarila','Espoo','Kauklahti',
])
export const inCZone=(stop:string|undefined)=>!!stop&&cZone.has(stop)

export interface CheckContext {
  readonly fined?:boolean
  readonly expiredFor?:number
  readonly stop?:string
  readonly train?:boolean
  readonly season?:string
  readonly nearStop?:boolean
}

export const pairs:readonly Pair[]=[
  {
    id:'fined',situation:'fined',
    excuse:'Eikö tämä käy päivälipusta? / Räcker inte den här som dagsbiljett?',
    reply:'Se on muisto, ei matkalippu. / Det är ett minne, inte en biljett.',
  },
  {
    id:'expiredRecent',situation:'expiredRecent',
    excuse:'Se oli voimassa vielä pysäkillä. / Den gällde ännu vid hållplatsen.',
    reply:'Hyvä pysäkki. Tämä vaunu elää nykyhetkessä. / Bra hållplats. Den här vagnen lever i nuet.',
  },
  {
    id:'expiredOld',situation:'expiredOld',
    excuse:'Ostin eilen lipun, jäi 70 minuuttia yli. / Jag köpte biljett i går, 70 minuter blev över.',
    reply:'Aika ei valitettavasti säily taskussa yön yli. / Tiden håller tyvärr inte i fickan över natten.',
  },
  {
    id:'wrongZone',situation:'wrongZone',
    excuse:'En huomannut, että raja meni jo. / Jag märkte inte att vi korsade zongränsen.',
    reply:'Tervetuloa C-vyöhykkeelle, ja ulos. / Välkommen till zon C, och ut.',
  },
  {
    id:'winter',situation:'winter',
    excuse:'Tulin vain lämmittelemään yhden välin. / Jag steg bara på för att värma mig.',
    reply:'Lämpö kuuluu hintaan. Matka myös. / Värmen ingår i priset. Resan också.',
  },
  {
    id:'nextStop',situation:'nextStop',
    excuse:'Olinkin jäämässä juuri tässä pois. / Jag skulle ändå stiga av just här.',
    reply:'Miten kätevää. Autamme teidät perille asti. / Så praktiskt. Vi hjälper er hela vägen fram.',
  },
  {
    id:'battery',
    excuse:'Akku loppui juuri nyt. Sekunti sitten. / Batteriet tog slut just nu. För en sekund sedan.',
    reply:'Meillä on kynä, joka ei koskaan tyhjene. / Vi har en penna som aldrig laddar ur.',
  },
  {
    id:'coat',
    excuse:'Väärä takki. Lippu on kotona eteisessä. / Fel jacka. Biljetten är hemma i tamburen.',
    reply:'Eteinen matkustaa siis laillisesti. Te ette. / Tamburen reser alltså lagligt. Inte ni.',
  },
  {
    id:'buying',
    excuse:'Ostan sen ihan juuri nyt, sekunti! / Jag köper den precis nu, ett ögonblick!',
    reply:'Ostohalu on kiitettävä. Ajoitus on taiteenlaji. / Köpviljan är berömvärd. Tajmingen är en konstform.',
  },
  {
    id:'pocket',
    excuse:'Se oli ihan varmasti tässä taskussa. / Den var alldeles säkert i den här fickan.',
    reply:'Tasku on tyhjä. Matka jatkuu ulkona. / Fickan är tom. Resan fortsätter utanför.',
  },
  {
    id:'otherPhone',
    excuse:'Ostin sen ihan varmasti. Toisella puhelimella. / Jag köpte den helt säkert. På den andra telefonen.',
    reply:'Toinen puhelin saa jäädä. Te poistutte nyt. / Den andra telefonen får stanna. Ni stiger av nu.',
  },
  {
    id:'receipt',
    excuse:'Hetki vain. Tässä on kuitti viime kuulta. / Ett ögonblick. Här är ett kvitto från förra månaden.',
    reply:'Historiallisesti kiinnostava. Ei kelpaa tänään. / Historiskt intressant. Gäller inte i dag.',
  },
]

export const lines:Readonly<Record<SimpleKey,readonly string[]>>={
  hello:['Hyvää päivää. Matkalippujen tarkastus. / God dag. Biljettkontroll.'],
  ask:['Matkalippu, kiitos. / Biljetten, tack.'],
  finedAsk:['Huomaan, että olemme jo tavanneet tänään. / Jag märker att vi redan har träffats i dag.'],
  running:['Juokseminen kertoo kaiken tarpeellisen. Pysähdytäänpä hetkeksi. / Springandet säger allt som behövs. Vi stannar ett ögonblick.'],
  thanks:[
    'Kiitos. Hyvää matkaa. / Tack. Trevlig resa.',
    'Kiitos. Kaikki kunnossa. / Tack. Allt i sin ordning.',
    'Voimassa. Oikea vyöhyke. Olette harvinaisuus. / Giltig. Rätt zon. Ni är en sällsynthet.',
  ],
  goodbye:[
    'Kiitos. Hyvää päivänjatkoa. / Tack. Ha en bra dag.',
    'Kiitos. Jatkamme seuraavaan vaunuun. / Tack. Vi fortsätter till nästa vagn.',
  ],
  launch:[
    'Matkustaja poistuu vaunusta. / En passagerare lämnar vagnen.',
    'Matka päättyy tähän. Kaari on maksuton. / Resan slutar här. Bågen ingår.',
    'Matkustaja siirtyy jatkoyhteydelle. / En passagerare byter förbindelse.',
  ],
  slide:[
    'Varokaa matkustajaa. / Se upp för passageraren.',
    'Laituri on vapaa. Melkein. / Plattformen är fri. Nästan.',
    'Harjatkaa vasemmalta. / Sopa från vänster.',
  ],
  metroSlide:[
    'Harjaa, harjaa. Kevyt vasen. / Sopa, sopa. Lätt vänster.',
    'Hyvä vauhti. Pysähtyy penkin eteen. / Bra fart. Stannar framför bänken.',
    'Varokaa matkustajaa. / Se upp för passageraren.',
  ],
  landed:[
    'Kiitos, että matkustitte kanssamme. / Tack för att ni reste med oss.',
    'Saapumisaika oli arvio. / Ankomsttiden var en uppskattning.',
    'Lippu on edelleen maksuton. / Biljetten är fortfarande gratis.',
  ],
  snowLanded:[
    'Pehmeä lasku. Suosittelemme lämmintä takkia. / Mjuk landning. Vi rekommenderar en varm jacka.',
    'Kiitos, että matkustitte kanssamme. / Tack för att ni reste med oss.',
  ],
  seaLanded:[
    'Uimavesi on tänään virkistävää. Lippu olisi ollut kuivempi. / Badvattnet är uppfriskande i dag. En biljett hade varit torrare.',
    'Saapumisaika oli arvio. / Ankomsttiden var en uppskattning.',
  ],
  stone:[
    'Hyvä heitto. / Bra sten.',
    'Pisteet lasketaan vielä. / Poängen räknas fortfarande.',
    'Tarkka pysähtyminen. / Snyggt stopp.',
  ],
  sorry:[
    'Tämä juna menee kauemmas kuin lippunne. / Det här tåget går längre än er biljett.',
    'Tähän junaan tarvitaan toinen lippu. Se ei ole ilmainen. / Det här tåget kräver en annan biljett. Den är inte gratis.',
  ],
  indeed:[
    'Lippunne on erinomainen. Se ei kelpaa tässä junassa. / Er biljett är utmärkt. Den gäller inte på det här tåget.',
    'Tämä juna menee Rovaniemelle. Pasilan kohdalla emme neuvottele. / Det här tåget går till Rovaniemi. Vid Böle förhandlar vi inte.',
    'Hieno lippu. Väärä juna. / Fin biljett. Fel tåg.',
  ],
}

export const caughtNotices=[
  'No ticket. The inspectors will see you out.',
  'No ticket. The inspectors will show you the door.',
  'No ticket. Paperwork first, then the exit.',
] as const

export const escapedNotices=[
  'Off the hook. This time.',
  'Just in time. The doors agree.',
  'They noticed. They just didn’t follow.',
] as const

/** Draws inspector lines and excuse/reply pairs from its own RNG, without repeating until a pool is exhausted. */
export class InspectorDialogue {
  private readonly seenPairs=new Set<string>()
  private readonly seenLines=new Map<string,Set<number>>()
  private lastPair?:string

  constructor(private readonly random:()=>number=Math.random){}

  /** Pick an excuse/reply pair matching the current situation when unseen, otherwise from the general pool. */
  pair(ctx:CheckContext):Pair{
    const matching=this.situations(ctx)
    const freshSituational=pairs.filter(p=>p.situation&&matching.includes(p.situation)&&!this.seenPairs.has(p.id))
    if(freshSituational.length){
      const chosen=freshSituational[0]
      this.seenPairs.add(chosen.id)
      this.lastPair=chosen.id
      return chosen
    }
    const eligible=pairs.filter(p=>!p.situation||matching.includes(p.situation))
    let pool=eligible.filter(p=>!this.seenPairs.has(p.id))
    if(!pool.length){
      for(const p of eligible)this.seenPairs.delete(p.id)
      pool=eligible.length>1?eligible.filter(p=>p.id!==this.lastPair):eligible
    }
    const chosen=pool[Math.floor(this.random()*pool.length)%pool.length]
    this.seenPairs.add(chosen.id)
    this.lastPair=chosen.id
    return chosen
  }

  /** Pick one line from a named pool without repeating until all lines in that pool have been seen. */
  line(key:SimpleKey):string{
    return this.from('line:'+key,lines[key])
  }

  caught():string{return this.from('caught',caughtNotices)}
  escaped():string{return this.from('escaped',escapedNotices)}

  private from(bucket:string,pool:readonly string[]):string{
    if(pool.length<=1)return pool[0]
    let seen=this.seenLines.get(bucket)
    if(!seen)this.seenLines.set(bucket,seen=new Set())
    let available=pool.map((_,i)=>i).filter(i=>!seen.has(i))
    if(!available.length){seen.clear();available=pool.map((_,i)=>i)}
    const index=available[Math.floor(this.random()*available.length)%available.length]
    seen.add(index)
    return pool[index]
  }

  private situations(ctx:CheckContext):Situation[]{
    const out:Situation[]=[]
    if(ctx.fined)out.push('fined')
    if(ctx.expiredFor!==undefined&&ctx.expiredFor>=0){
      out.push(ctx.expiredFor<=600?'expiredRecent':'expiredOld')
    }
    if(ctx.train&&inCZone(ctx.stop))out.push('wrongZone')
    if(ctx.season==='winter')out.push('winter')
    if(ctx.nearStop)out.push('nextStop')
    return out
  }
}
