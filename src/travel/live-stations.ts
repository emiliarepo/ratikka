// Fintraffic's codes of stations.
type Name=readonly [fi:string,sv:string]

/** The stations in the game. */
export const stationCodes:Partial<Record<string,string>>={
  Helsinki:'HKI',Pasila:'PSL',Käpylä:'KÄP',Oulunkylä:'OLK',Pukinmäki:'PMK',Malmi:'ML',Tapanila:'TNA',Puistola:'PLA',
  Tikkurila:'TKL',Hiekkaharju:'HKH',Koivukylä:'KVY',Rekola:'RKL',Leinelä:'LNÄ',Lentoasema:'LEN',Aviapolis:'AVP',Kivistö:'KTÖ',
  Vehkala:'VEH',Vantaankoski:'VKS',Martinlaakso:'MRL',Louhela:'LOH',Myyrmäki:'MYR',Malminkartano:'MLO',Kannelmäki:'KAN',
  'Pohjois-Haaga':'POH',Huopalahti:'HPL',Ilmala:'ILA',Valimo:'VMO',Pitäjänmäki:'PJM',Mäkkylä:'MÄK',Leppävaara:'LPV',Kilo:'KIL',
  Kera:'KEA',Kauniainen:'KNI',Koivuhovi:'KVH',Tuomarila:'TRL',Espoo:'EPO',Kauklahti:'KLH',
  // Night trains load cars here, beside the main line.
  'Pasila autojuna-asema':'PSLT'
}

/** Where trains from Helsinki end, and where others begin. */
export const towns:Partial<Record<string,Name>>={
  HNK:['Hanko','Hangö'],HL:['Hämeenlinna','Tavastehus'],IMR:['Imatra','Imatra'],JNS:['Joensuu','Joensuu'],JY:['Jyväskylä','Jyväskylä'],
  KAJ:['Kajaani','Kajana'],KLH:['Kauklahti','Köklax'],EPO:['Espoo','Esbo'],KE:['Kerava','Kervo'],KEM:['Kemi','Kemi'],
  KJÄ:['Kemijärvi','Kemijärvi'],KKN:['Kirkkonummi','Kyrkslätt'],KLI:['Kolari','Kolari'],KOK:['Kokkola','Karleby'],KUO:['Kuopio','Kuopio'],
  KR:['Karjaa','Karis'],KV:['Kouvola','Kouvola'],LH:['Lahti','Lahtis'],LPV:['Leppävaara','Alberga'],LR:['Lappeenranta','Villmanstrand'],
  MI:['Mikkeli','S:t Michel'],OL:['Oulu','Uleåborg'],PM:['Pieksämäki','Pieksämäki'],PRI:['Pori','Björneborg'],PSL:['Pasila','Böle'],
  RI:['Riihimäki','Riihimäki'],ROI:['Rovaniemi','Rovaniemi'],SK:['Seinäjoki','Seinäjoki'],SLO:['Salo','Salo'],STI:['Siuntio','Sjundeå'],
  TKL:['Tikkurila','Dickursby'],TKU:['Turku','Åbo'],TPE:['Tampere','Tammerfors'],TUS:['Turku satama','Åbo hamn'],VS:['Vaasa','Vasa'],
  YV:['Ylivieska','Ylivieska']
}
