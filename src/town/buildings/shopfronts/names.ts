/** What a shop sells and what stands over its door. All of them are invented. */
export type Seller=readonly [kind:string,name:string]
/** The shops of the inner city where the map knows none. Neighbours in this list are neighbours in the street, so no two of a kind stand side by side in it. */
export const traders:readonly Seller[]=[
  ['cafe','Kultamuru'], ['clothes','Helma & Havu'], ['restaurant','Kattohaikara'], ['hairdresser','Kampalaine'],
  ['books','Lukuraita'], ['restaurant','Pikkukala'], ['craft','Kehystämö Kulmalista'], ['florist','Suvikimppu'],
  ['bakery','Kanelipiha'], ['clothes','Villakajo'], ['restaurant','Keittola Kauhanvarsi'], ['optician','Prismapaja'],
  ['cafe','Paahtopilvi'], ['hairdresser','Parturi Kahdet Sakset'], ['shoes','Askelpari'], ['restaurant','Nuudelibaari Pitkä Lanka'],
  ['second_hand','Toinen Takki'], ['pub','Olutkellari Vaahtoparta'], ['beauty','Hoitola Poskipuna'], ['clothes','Nappi & Neppari'],
  ['cafe','Kahvila Hidas Kuppi'], ['restaurant','Ravintola Savuhauki'], ['hairdresser','Kampaamo Otsatukka'], ['books','Divari Koirankorva'],
  ['restaurant','Ravintola Tilliholvi'], ['florist','Varsi ja Lehti'], ['craft','Kelloseppä Tasatunti'], ['bakery','Leipomo Aamuviisi'],
  ['clothes','Pukimo Ryhti'], ['restaurant','Keittiö Kolme Kattilaa'], ['pub','Kapakka Viimeinen Vuoro'], ['cafe','Kahvila Nojatuoli'],
  ['hairdresser','Parturi Takaraivo'], ['music','Levykauppa Raitavika'], ['restaurant','Nyyttibaari Höyry'], ['optician','Optikko Lähi & Kauko'],
  ['clothes','Vaatturi Ristipisto'], ['cafe','Nisu ja Lusikka'], ['beauty','Kynsistudio Kymppi'], ['restaurant','Ravintola Hella & Halko'],
  ['shoes','Kenkäkauppa Vasen ja Oikea'], ['second_hand','Mummon Kaappi'], ['hairdresser','Hiushuone Suortuva'], ['books','Kirjakauppa Loppukaneetti'],
  ['restaurant','Meze Pitkäpöytä'], ['cafe','Espresso Pikkusormi'], ['craft','Lankakauppa Neljä Puikkoa'], ['pub','Baari Kulmapöytä'],
  ['clothes','Hattukauppa Leveä Lieri'], ['restaurant','Pizzeria Kuuma Kivi'], ['florist','Kukkakauppa Kolme Ruusua'], ['bakery','Konditoria Kermaruusu'],
  ['hairdresser','Parturi Siisti Niska'], ['restaurant','Kasviskeittiö Juurakko'], ['cafe','Kahvila Sadepäivä'], ['clothes','Sukkapuoti Pariton'],
  ['second_hand','Kirpputori Yläkomero'], ['restaurant','Ravintola Lipeäkivi'], ['beauty','Hoitola Peilikuva'], ['craft','Lukkoseppä Vara-avain'],
  ['cafe','Kahvihuone Toinen Kuppi'], ['shoes','Kenkäpaja Paksupohja'], ['hairdresser','Kampaamo Latvapiiri'], ['restaurant','Keittobaari Syvä Lautanen'],
  ['pub','Baari Kadonnut Hanska'], ['books','Sarjakuvakauppa Ruutu'], ['clothes','Takkitalo Vetoketju'], ['optician','Optikko Tarkkarivi'],
  ['cafe','Kahvila Kello Kolme'], ['restaurant','Curryhuone Kardemumma'], ['florist','Kukkahuone Multasormi'], ['bakery','Leipomo Ruiskuori'],
]
/** Metres between two places where the next shop of the list may stand. */
const CELL=10
/** Which of the traders has the shop at a place in the city. The same one is eighty metres away at least, so a street does not show a name on both of its sides. */
export const traderAt=(x:number,z:number)=>((Math.floor(x/CELL)+56*Math.floor(z/CELL))%72+72)%72

/** At the foot of a block in a suburb are other shops than in the middle of the town, and one of them has stood empty for a while. */
export const corner=[
  ['convenience','Kulmakioski'],['restaurant','Pizzeria Uunilintu'],['hairdresser','Parturi Saksiniekka'],['empty','Vapaa liiketila'],
  ['second_hand','Kierrätyskellari'],['restaurant','Lounas-Lempi'],['convenience','Lähikauppa Eväsreppu'],['hairdresser','Kampaamo Kiharakulma'],
  ['restaurant','Kebab Lyhtypiha'],['craft','Suutari Kantapää'],['pub','Baari Peräpöytä'],['florist','Kukka-Orvokki'],
  ['restaurant','Pizzeria Kivijalka'],['empty','Vapaa liiketila'],['convenience','Kioski Karkkipussi'],['beauty','Jalkahoitola Askel'],
  ['pet_grooming','Trimmaamo Tassu'],['craft','Ompelimo Neulansilmä'],['restaurant','Grilli Nakkipiha'],['hairdresser','Hiushuone Latva'],
] as const
/** Among offices and workshops people buy lunch, and little else. */
export const lunch=[
  ['restaurant','Lounas-Lempi'],['cafe','Kahvila Vuorotauko'],['restaurant','Lounasravintola Tarjotin'],['cafe','Aamukahvio Termos'],['restaurant','Henkilöstöravintola Kauha'],
] as const
