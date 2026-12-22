import type {Object3D} from 'three'
import {createStop,type StopOptions} from '../../src/town/stops/index.js'
import type {Route,Stop} from '../../src/core/route.js'

declare const layer:Object3D, route:Route, stop:Stop
const sign:StopOptions={
  name:stop.name,nameSV:stop.name_sv,code:stop.code,platform:stop.platform,side:stop.side,
  line:route.line,destination:route.destination,destinationSV:route.destinationSV,scale:.5
}
const fixture=createStop(sign)
layer.add(fixture.group)
fixture.update({time:300,night:.75,clock:'00:05',departures:t=>[
  {line:route.line,destination:route.destination,destinationSV:route.destinationSV,minutes:Math.floor(t/60)}
]})
fixture.dispose()
