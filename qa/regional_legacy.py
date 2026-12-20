"""Generate checkpoints from the pinned V2 timetable and resume them in V3."""


def check_legacy(page, url):
    page.wait_for_function('window.player?.subway?.cityJourney')
    result = page.evaluate("""async()=>{
      const a=window.player,j=a.subway.cityJourney
      a.loading=true
      const {releasedEast,releaseHash}=await import('/metro/east-access/release.js')
      const {decodeEastAsset}=await import('/metro/east-access/contract.js')
      const {readReleasedEastService}=await import('/metro/data.js')
      const {metroService}=await import('/metro/service.js')
      const {MetroJourney}=await import('/metro/journey.js')
      const revision=document.querySelector('meta[name="ratikka-city"]').content
      const read=async name=>(await fetch('/city/r/'+revision+'/trunk/'+name)).arrayBuffer()
      const bytes=await read('metro.rc')
      if(await releaseHash(bytes)!==releasedEast.metro)throw Error('Wrong V2 timetable')
      const data=readReleasedEastService(await decodeEastAsset(bytes),{
        manifestSha256:releasedEast.manifest,inventorySha256:releasedEast.world,fitSha256:releasedEast.branchFit
      },await releaseHash(await read('tiles/-41_-3.rc')))
      const old=new MetroJourney(metroService(data),j.obstacles,undefined,j.mappedWalks)
      const failures=[]
      let count=0,example
      for(const direction of [0,1]){
        const route=old.service.routes[direction]
        for(let index=0;index<route.stops.length-1;index++)for(const mode of ['ride','drive']){
          old.start({direction,index,mode,time:30600})
          const save=old.save()
          if(!save?.train)throw Error('No V2 checkpoint at '+old.station.fi)
          if(!j.restore(save,true)||j.station.id!==save.station||j.stockFor(j.train)!==old.stockFor(old.train)||
             j.train.run.id!==save.train.runId||j.clock!==save.time||j.mode!==mode||
             j.route.stops[j.train.stop]?.station!==save.station||!j.restore(j.save(),true))
            failures.push([save.stationName,direction,mode,save.train.runId])
          if(direction===1&&index===0&&mode==='ride')example=save
          count++
        }
      }
      localStorage.setItem('ratikka.v1.session-east-trunk',JSON.stringify(example))
      return {count,failures,example}
    }""")
    print(result['count'], 'V2 checkpoints, failed', result['failures'], flush=True)
    assert not result['failures']
    page.goto(url, wait_until='commit')
    page.wait_for_function('window.player?.subway?.cityJourney')
    assert page.evaluate('player.saved') == result['example']
    page.click('#menu [data-do=continue]')
    page.wait_for_function('player.playing && player.subway.cityJourney.train')
    page.evaluate('player.save()')
    saved = page.evaluate("""()=>['trunk','both'].map(key=>
        JSON.parse(localStorage.getItem('ratikka.v1.session-east-'+key)))""")
    assert saved[0] == result['example']
    assert saved[1]['train']['runId'] == saved[0]['train']['runId']
    assert saved[1]['train']['origin'] != saved[0]['train']['origin']
