"""The exact private pilot set, shared by normal browser QA."""
COMBINED_FLAGS=('central-street','central-kaivotalo','central-tram-island','central-sokos',
    'central-lasipalatsi','central-simonkatu','central-east-k','central-forum-gh',
    'koivusaari-street','lauttasaari-street','lauttis-upper-qa','hakaniemi-north',
    'ruoholahti-street','university-street','university-kaisa')
COMBINED_QUERY='/?qa&'+'&'.join(COMBINED_FLAGS)
EXTENDED_QUERY=COMBINED_QUERY+'&central-east-l&university-vuori&ruoholahti-lifts'
JOINED_QUERY=EXTENDED_QUERY+'&central-east-j&university-opintoputki&kalasatama-street-a&university-kaisaniemenkatu-east'
KAMPPI_WEST_QUERY=JOINED_QUERY+'&kamppi-west-street'
FENNIA_QUERY=KAMPPI_WEST_QUERY+'&university-fennia'
KAMPPI_EAST_QUERY=FENNIA_QUERY+'&kamppi-east-street'
KAMPPI_EAST_DOOR='n256267084'
FENNIA_DOORS=('n176233847','n317565814')
KAMPPI_WEST_DOORS=('n14258325022','n14258325010','n14258325016')
DOORS_BY_STATION={
    '1000103':('n189437356','n2261292458','n1003278927','n1110731829','n664317439',
        'n189438734','n4642650077','n296044102','n315285956','n256258041','n316414443','n256203377'),
    '1000119':('n4107592801',),
    '1000118':('n4169114696','n4709018766','n4418310984','n3407718427'),
    '1000105':('n189412266','n10719145719'),
    '1000101':('n2399857026','n4734044267'),
    '1000104':('n4435014124','n2246154380'),
}

PACKAGED_CITY='94502ad0b5e020614a641bb619455f70d4bdb2a607d143bacd3e9e990abdbfe7'

def require_packaged_revision(page):
    got=page.locator('meta[name="ratikka-city"]').get_attribute('content',timeout=2500)
    assert got==PACKAGED_CITY,(got,'Use the exact archive-pinned local HTML, not the raw web/ directory')

def verify_combined_registry(page,extended=False,joined=False,kamppi=False,fennia=False,kamppi_east=False,central_q=False):
    fennia=fennia or kamppi_east
    kamppi=kamppi or fennia
    joined=joined or kamppi
    extended=extended or joined
    found=page.evaluate("""([extended,joined,kamppi,west,fennia,cg,kamppiEast,east,centralQ])=>{
      const registry=ratikka.stage.streetAccess.portals
      const outside=ids=>ids.map(id=>registry.doors.find(d=>d.entrance===id))
      const shared=ids=>{
        const ds=outside(ids),d=ds[0]
        return !!d&&ds.every(x=>x&&x.group===d.group&&x.contact===d.contact)
      }
      const groups=registry.components.map(d=>d.group)
      return {doors:Object.fromEntries(registry.doors.map(d=>[d.entrance,d.station])),
        sharedForum:shared(['n256258041','n316414443','n256203377']),
        sharedUniversity:shared(['n4435014124','n2246154380',...(extended?['n3083184147']:[]),...(joined?['n189427137','n1110723793']:[]),...(fennia?cg:[])]),
        sharedRuoholahti:shared(['n2399857026','n4734044267']),
        sharedK1:!extended||shared(['n315285956','n189440704',...(joined?['n315279614','n315279616']:[]),...(centralQ?['n4733960685']:[])]),
        sharedKalasatama:!joined||(shared(['n1110673069','n1721173720'])&&
          outside(['n1110673069','n1721173720']).every(d=>d?.aboveGround===true)),
        liftContact:outside(['n2399857026','n4734044267']).every(d=>d&&typeof d.contact.advanceSupport==='function'&&
          typeof d.contact.interaction==='function'&&typeof d.additionalStationRoomCuts==='function'),
        sharedKamppi:!kamppi||(shared(west)&&outside(west).every(d=>typeof d.contact.advanceSupport==='function'&&
          typeof d.contact.interaction==='function'&&d.additionalStationRoomCuts().length===1)&&
          ratikka.subway.points.some(p=>p.station==='1000102'&&p.entrance===east)===kamppiEast),
        separateKamppiEast:!kamppiEast||outside([east]).some(d=>d&&!d.contact.advanceSupport&&
          outside(west).every(w=>d.contact!==w.contact&&d.group!==w.group)),
        uniqueComponents:new Set(groups).size===groups.length}
    }""",[extended,joined,kamppi,KAMPPI_WEST_DOORS,fennia,FENNIA_DOORS,kamppi_east,KAMPPI_EAST_DOOR,central_q])
    expected={door:station for station,doors in DOORS_BY_STATION.items() for door in doors}
    if extended: expected.update({'n189440704':'1000103','n3083184147':'1000104'})
    if joined: expected.update({'n315279614':'1000103','n315279616':'1000103','n189427137':'1000104','n1110723793':'1000104',
                               'n1110673069':'1000107','n1721173720':'1000107'})
    if central_q: expected['n4733960685']='1000103'
    if kamppi: expected.update({key:'1000102' for key in KAMPPI_WEST_DOORS})
    if fennia: expected.update({key:'1000104' for key in FENNIA_DOORS})
    if kamppi_east: expected[KAMPPI_EAST_DOOR]='1000102'
    assert found['liftContact']==extended,found
    assert found['doors']==expected and all(v for k,v in found.items() if k not in ('doors','liftContact')),found
    return found

def watch_exit(page, door):
    """Observe the selected exit without changing the selected route or pose."""
    page.evaluate("""id=>{
      const door=ratikka.stage.streetAccess.portals.doors.find(d=>d.entrance===id)
      const {point:[x,y,z],outward:bearing,halfWidth}=door.threshold
      Object.assign(streetQA.e,{entrance:id,x,y,z,bearing,halfWidth})
    }""",door)
