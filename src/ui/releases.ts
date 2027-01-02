type Release = {
  version:string
  date:string
  notes:readonly [string,...string[]]
}

export const releases:readonly [Release,...Release[]]=[
  {
    version:'3.18.1',
    date:'2027-01-02',
    notes:[
      'High and Ultra graphics run faster, with fewer stutters during rides.',
      'High is slightly softer than before.',
      'Some tram streets, such as Kamppi and Telakkakatu, have more cars by day. Many streets are still quiet.'
    ]
  },
  {
    version:'3.18.0',
    date:'2027-01-01',
    notes:[
      'Press G to rise out of your seat until all of Helsinki lies below you, out to the islands and the far towers. Point at any tram or commuter train to fall into it.',
      'Helsinki Central has its renovated halls, restaurants and west wing, full of travellers. The passages under the tracks have their real shape, and Pukinmäki has its covered ramp.',
      'Passengers have natural faces, hands and clothes on Ultra. They read, doze, look up from their phones and hold a child by the hand, and a late one may run to catch your tram.',
      'Every ride has one real day of its season, with a sky, sun, moon and shops to match. Rain wets each material in its own way, and now and then a snowstorm hides the end of the street.',
      'At night street lamps, shop windows and headlights throw real pools and beams of light on High and Ultra, and low sun turns only the walls gold that it can reach.',
      'Hold still in Photo mode and choose Real light, on High or Ultra, and the picture follows the light ray by ray until it looks like a photograph.',
      'Trams sway and trains lean into the bends. On wet leaves and snow a full lever makes the wheels slip, and you hear points, joints and footsteps one by one.',
      'Main streets have more cars, vans with their hazard lights on and waiting taxis. Roads under bridges keep their own colours, and 480 more street lamps are lit.',
      'On phones, the first ride after an update starts about a third sooner, and a ride on another tram line starts sooner too.'
    ]
  },
  {
    version:'3.17.2',
    date:'2026-12-31',
    notes:[
      'Drops that fall from the wires on a wet night no longer flash white beside street lamps, and none fall into the cab.'
    ]
  },
  {
    version:'3.17.1',
    date:'2026-12-31',
    notes:[
      'On Ultra, two short kerbs in the new map no longer keep the streets around them from loading.'
    ]
  },
  {
    version:'3.17.0',
    date:'2026-12-31',
    notes:[
      'Fences and garden walls stand where the real ones do, from the netting before the Kindergarten Museum to iron railings and the tall wire around football pitches. Gates and driveways are open.',
      'Dozens of houses around the centre no longer lean, granite kerbs follow the grass verges, cars park in marked strips in more neighbourhoods, and 600 missing street lamps are lit.',
      'Trams, cyclists and drivers no longer all wait for each other. Drivers leave room for bicycles to cross, and wait off the tracks when one stops just beyond them.',
      'Look up under a tree and see its own leaves: hearts on a lime, lobes on an oak and a maple. No two street trees have the same crown any more.',
      'From a seat, the cab or on foot, your view moves as a head does: back at a start, forward at the brake, and with every knock in the rails. Doors, straps and wipers tremble along.',
      'On Ultra, walls and trams show their age, rain draws rings on the sea, low sun throws bright patches from windows onto the street, and Metro halls are lit by their own lamps.',
      'Shops keep their own hours, so a street looks different at nine, at eleven and at three in the night. A flyer or an old newspaper may blow past behind a tram.',
      'You feel a tram round the corner before you see it. The three kinds of Metro trains sound like themselves, and grass, setts and bridges can be heard under the wheels.'
    ]
  },
  {
    version:'3.16.0',
    date:'2026-12-31',
    notes:[
      'On a phone, rides start much sooner, about ten seconds on the first ride after an update. The ride no longer stops for a moment when a street nearby gets its details.',
      'Streets are paved with red, grey and brown granite on Ultra, with straight kerbs all over the region. Tram rails are brown and worn, and wet streets draw long lines of light from every lamp.',
      'Winter looks like winter: snow settles on every bough, sign and wire, traffic wears it into brown slush, and a tram pulls a cloud of loose snow behind it. Ice drifts in the bays.',
      'Trees, lawns and hedges have real leaves and bark. October leaves whirl up behind trams, pigeons and gulls look for crumbs at the rails, and the sea has real waves on Ultra.',
      'Shops have rooms, goods and handwritten signs on Ultra, the cars are cars of today, and Metro stations have the floors, walls and lamps of the real ones.',
      'Now and then a summer thunderstorm comes over the city, northern lights hang over a clear winter night, and the houses put out the flag on flag days.',
      'You hear a tram come: the rails sing, the brakes squeal at some stops, and the doors warn before they open. The street hums as real recordings of Helsinki do.',
      'Choose A year in 30 seconds in Photo mode, on High or Ultra, to watch a stop from one midsummer to the next. The Valmet tram has the desk of the real one.'
    ]
  },
  {
    version:'3.15.0',
    date:'2026-12-30',
    notes:[
      'Trees down the street on Ultra have broken outlines, gaps with sky, and light and dark leaves.',
      'Sunny days are closer to a photo on Ultra. Paving in the shade is grey instead of violet, white trams are white, and faces and white shirts keep their shape in the midday sun.',
      'At night the ceiling lights of trams and trains shape the faces of passengers on Ultra. Jackets have raised collars and a zip that opens at the throat, and T-shirts fall in folds.',
      'On an iPhone the game no longer crashes when you reload it or open it a second time in the same tab. When you ride fast on a phone, the houses beside the line are there in time.',
      'Many paths and bridges are open or smoother. The bridges on Hakamäentie have railings past their ramps, you can walk and cycle under Veturitie both ways, and the path under Lentoasemantie meets Parkkitie level.',
      'The X34 tram has a new interior on Ultra, with woven seats and long lights in the ceiling. Rain no longer falls onto the seats and floors inside trams.'
    ]
  },
  {
    version:'3.14.0',
    date:'2026-12-30',
    notes:[
      'Winter streets on Ultra are cleared as in Helsinki. Pavements are dark, wet stone, wheels keep the road bare with brown slush between them, and a low bank of trodden snow lies along the kerb. Parks, roofs and parked cars stay white.',
      'Heavy rain fills the street on Ultra. Wheels throw up spray, water runs along kerbs and rails into the drains, lamps break up on the ripples, and autumn trees glow gold under the street lamps.',
      'The desk of the Artic looks like the real one on Ultra, with rows of small lit keys, toggles and deep screens behind glass. In every cab the driver’s fingers now close around the lever.',
      'Streets and house fronts look used on Ultra, with patches, sealed cracks, worn kerbs, soot under the sills and mended plaster. Bright fronts and distant windows no longer flicker as you pass.',
      'Passengers near you on Ultra cast fine shadows in the sun, down to a chin on a collar. Beards end in strands, and hair sweeps back into a bun or a ponytail.',
      'At Kauniainen the stairs have full handrails, and the way out of the lift is clear. On phones the yellow tram seats look like cloth, not wood.'
    ]
  },
  {
    version:'3.13.0',
    date:'2026-12-30',
    notes:[
      'Passengers near you on Ultra look like people you might really meet on a tram. They smile with their eyes, have proper haircuts and age gradually. They scroll on their phones, hold a coffee or lean towards the window.',
      'In heavy rain, rivers creep down the windows of a waiting tram on Ultra. Once it moves, they tremble and lean back. At the stops people stand under umbrellas, or in the shelter with a folded one that drips.',
      'A grey day has the soft, bright sky that one knows from Helsinki. Shops and some homes keep their lamps on under it, and cars and trams drive with theirs.',
      'Trees near you have real leaves on real twigs. Gusts run down the rows, and in autumn leaves gather along the kerbs until a tram stirs them up.',
      'You hear more of what you see: tyres hiss on wet streets and rattle with studs in winter, a tram sounds from the corner that it will come round, tunnels roar, and people murmur at the stop. On a quiet night a red light lets you hear the driver breathe.',
      'The Artic looks used on Ultra, with scratched steel, worn seats and wet floors by the doors. Windows on long house fronts, such as Unioninkatu 45, no longer lean.'
    ]
  },
  {
    version:'3.12.0',
    date:'2026-12-30',
    notes:[
      'Daylight on Ultra now travels through the street as it does outdoors. A sunlit wall lights the houses across, shade is blue under the open sky, and gateways, balconies and the ground below cars are dark.',
      'On a clear day Ultra exposes the picture like a camera, with deep shade beside warm walls and a sky that pales above the end of the street. Streets under a passing cloud are no longer almost black.',
      'Passengers on Ultra have more varied faces, and age shows in them. Wool coats have rolled lapels, down jackets puff out between the seams, and passengers keep their detailed faces under a headscarf or a rain hood. Faces and hands look natural in shade and under street lamps.',
      'The saloon of the Artic is bright by day on Ultra. Light from the windows spreads over seats and floor, steel hoops stand by the doors, maps show every stop of the line, and the driver sits behind a wall of black glass.',
      'Wheel tracks in the snow are there from the first moment of a ride. On the skerries the wind packs the snow into drifts, and spray freezes on the bare rock.',
      'Some winter nights are worth staying up for. Drive over midnight, and turn the sound up.'
    ]
  },
  {
    version:'3.11.0',
    date:'2026-12-30',
    notes:[
      'One winter ride in four has a deep frost on High and Ultra. Trees and wires turn white, the open sea smokes, ice flowers grow on the tram windows, and now and then a pantograph throws a small blue spark.',
      'On Ultra, the Artic has a new outside and houses have deep windows, mouldings and furnished rooms. Shop windows, cars and wet stone mirror the street that is really there.',
      'Streets are lit more softly at night on Ultra, and trams have a full beam that dips for others. On computers, real clouds drift over the city by day and darken the street below.',
      'Passengers have new faces and hair on Ultra. They look out of the window, talk and nod off, and trams and trains have a driver behind the glass.',
      'In the cab the bell no longer drowns everything else. The echo follows the walls, rain drums on the roof you stand under, and the sea and distant trams no longer crackle.',
      'Windows and shop fronts no longer change as you drive towards them, and on Ultra what is close blurs past a side window. Cars no longer pass through parked ones, and Ultra and the Metro run more smoothly.'
    ]
  },
  {
    version:'3.10.1',
    date:'2026-12-30',
    notes:[
      'The Metro no longer stops with an error when a train leaves its last station near you, such as Vuosaari, Mellunmäki or Kivenlahti.'
    ]
  },
  {
    version:'3.10.0',
    date:'2026-12-30',
    notes:[
      'The outside view on phones runs far smoother and no longer loses its graphics on a fast ride. Street lamps stay lit when you look down on them, and shop fronts no longer blink.',
      'Close your eyes: every tram, car, bicycle, footstep and bird is heard from where it is, and the walls answer with an echo. Trams click over joints, their motors climb with the speed, and in the cab rain hisses on the windscreen.',
      'People up close have calm faces, natural eyes, hair, clothes that fold and fingers that hold things, and everybody walks in their own way. Dogs wag, sniff and sit down when their owner waits.',
      'Bridges wear the same snow as the streets beside them, and snowy streets show worn lanes that wander and fade instead of even stripes.',
      'Cars have doors with real gaps, number plates and paint that mirrors the street. Parked bicycles, scooters and road signs are properly round.',
      'Sunlight slides over the seats and the passengers as a tram turns, commuter trains have new walls and fold-down tables, and every driver has a cup of coffee. Brake gently.'
    ]
  },
  {
    version:'3.9.0',
    date:'2026-12-29',
    notes:[
      'Watch a whole day of Helsinki in a minute. From the pause menu or photo mode the camera rises over the roofs, every tram, train and Metro of the timetable draws a trail of light, and you land back in your seat. You can save it as a film.',
      'Every tram, train and Metro has a new driver’s cab with its own desk, more of the street in view and hands that work the lever, doors, bell and wipers. Trams and trains lean in bends and nod when they brake, and a stop that ends with a jerk costs you smoothness.',
      'Clear days have bright sun, deep shade and white clouds. House walls are of rough granite, plaster, brick and concrete, and windows mirror the street by day and light up in the evening.',
      'Rain slants with the wind, lights up around the lamps and is wiped off the windscreen. Streets dry in patches afterwards. Winter has much more snow, with long wheel tracks and ploughed banks.',
      'People walk on planted feet, look about, step aside for you and open umbrellas when it rains. Shops and cafés have people in them.',
      'Trees have real branches with light through the leaves, lawns have worn corners, market stalls stand on the squares, and traffic lights show who really goes first.'
    ]
  },
  {
    version:'3.8.0',
    date:'2026-12-29',
    notes:[
      'Grass now runs between the rails on more of line 15, including stretches in Maunula, Vermo and Otaranta.',
      'Footpaths along paved quays stay above the water where the shoreline used to cut through the paving.',
      'Fewer bushes and tufts of grass grow through asphalt cycleways and cobbled roads.',
      'More retaining walls follow the corners of yards, paving meets them more cleanly and low banks have fewer unnecessary railings.',
      'Fewer spikes of earth stick out beside railway bridges and Metro tunnel mouths, and steep grass banks look smoother.',
      'Cars waiting at a fork leave the way clear if the driver in front loses the turn.'
    ]
  },
  {
    version:'3.7.0',
    date:'2026-12-29',
    notes:[
      'In summer, phones draw up to two fifths less in grassy places. Every blade you could see is still there.',
      'Phones leave out what stands behind the houses or is too fine to see, and draw long bridges such as Kruunuvuorensilta a stretch at a time.',
      'The game needs about a tenth less work to move the trams, cars and people around you.',
      'When two queues block each other, drivers take a clear way out, and two stopped drivers agree who goes first.',
      'At a merge before the tram tracks, cars no longer wait for each other when only one can cross. If the way ahead closes, the car behind makes room for another turn.',
      'Cars and bicycles leave room for trams moving around bends between trips.'
    ]
  },
  {
    version:'3.6.0',
    date:'2026-12-29',
    notes:[
      'In winter, trodden and gritted paths lead to shop doors, tram stops and crossings, polished wheel tracks run between ridges of loose snow, and ploughed snow lies in rough heaps along the kerb.',
      'You can walk between the Metro platforms and Espoonlahdenkatu through Espoonlahti E, and reach Jousenpuistonpolku through Urheilupuisto C.',
      'Phones draw about a sixth less in a busy street. Trams and people cast lighter shadows, and the far shore is drawn only where you look.',
      'Drivers check for a queue beyond the tram tracks while turning, so fewer cars end up waiting for each other in a circle.',
      'At Pohjois-Haaga and other train stations, handrails keep you on the stairs and leave room to turn on the landing.',
      'On phones, painted houses keep their warm colours at noon. From a window seat, daylight reaches the upper walls and the shop lamps recede behind the glass. The Metro screens have a proper back.'
    ]
  },
  {
    version:'3.5.1',
    date:'2026-12-29',
    notes:[
      'On an iPhone the game uses less graphics memory in busy streets, and the picture answers sooner to what you do.',
      'On clear days, small wisps of cloud drift across a bluer sky.',
      'At noon, light reflected from tall buildings brings out the road and shopfronts in narrow streets.',
      'Dry roads show pale wheel paths, darker patches, sealed cracks and grit along the kerb.',
      'Grass wears down to straw and earth along streets and park paths, and planting beds have soil between the plants.',
      'Tram stops have staggered paving with a darker row of stone beside the warning ribs, and the pale arc in tram windows is gone.'
    ]
  },
  {
    version:'3.5.0',
    date:'2026-12-29',
    notes:[
      'On phones, the street ahead loads in an even stream instead of in bursts, so a new street needs less memory at once.',
      'Each commuter train has its own driving desk. Tram and train seats show a finer weave, and the rubber floors have ribbed steps and wet footprints in winter.',
      'Upper windows reveal furnished rooms with lights coming on in the evening, and balconies change with the season. Nearby trees on phones have round trunks, and sheltered sea bays freeze over in winter.',
      'Drivers leave junctions clear while waiting for trams and let the car with a clear way across the tracks go first, so fewer queues lock up.',
      'At more than a dozen train stations you walk around walls, posts and glass railings instead of through them. At Huopalahti, lit passages connect the tram stop to the street and both sets of train stairs.',
      'Continue keeps your city bike, shift, score and the level you were walking on. Fifteen new posters and a wider choice of ticket inspector replies turn up along the way.'
    ]
  },
  {
    version:'3.4.0',
    date:'2026-12-28',
    notes:[
      'Ground-floor windows show rooms: stairwells, bikes, laundry, desks, lamps and plants. In the evening some are lit and some are dark.',
      'In winter, anglers sit by holes in the ice beside lakeside paths. In summer, watch for goslings near the shore.',
      'Little street scenes vary from trip to trip and leave more quiet stretches between them.',
      'There is sometimes an extra sofa at Lasipalatsi.',
      'On a computer, moving from the Metro cab to the saloon right after a ride starts no longer stops the picture for up to a second.'
    ]
  },
  {
    version:'3.3.1',
    date:'2026-12-28',
    notes:[
      'The game holds less memory on phones and computers, also on long walks.',
      'A side street that ended at a mound of asphalt is open, and fewer spikes stick up beside paths, ramps and tunnel mouths.',
      'You can walk from Itäkeskus Metro entrance A to tram 15 without catching on a crack in the pavement.',
      'Paving beside outdoor stairs follows the climb, and the cycle path on Kiviporanpolku no longer dips between the tunnel roofs.',
      'Steam rolls out over the sauna door in Kallio, and on winter mornings crews clear snow from the roofs above taped-off pavements.',
      'Distant winter trees have finer, lighter branches.'
    ]
  },
  {
    version:'3.3.0',
    date:'2026-12-28',
    notes:[
      'The streets have more people with somewhere to be: children walk to school together, others carry their shopping home, go running or sit down with a neighbour, and in winter someone pulls a child on a sled.',
      'Dogs trot on leads, sniff posts and sit while their people wait.',
      'In Kallio, sauna-goers cool off on the pavement in towels and robes, even in winter. On clear spring days, café guests in winter coats follow the last of the sun.',
      'In winter, a driver digs out a car, checks the number plate and starts again on the next one. At Hakaniemenranta, two rug washers have their eye on the same drying spot.',
      'Jackdaws flock over the street at autumn dusk, barnacle geese graze by the water in summer and rabbits come out on the lawns.',
      'Winter trees on phones have fine branches with snow on them. On higher graphics settings, a bare tree no longer shows twice as you walk up to it.'
    ]
  },
  {
    version:'3.2.1',
    date:'2026-12-28',
    notes:[
      'In Safari, the game holds less memory during long walks and rides.',
      'At Malmi you can walk from the south stairs onto the bridge and take the lift from Malmin asematie to the footway.',
      'The Pitäjänmäki footbridge meets the path without a hump of earth across its north end.',
      'Granite blocks with a worn lower course anchor the houses to the pavement.',
      'Departure boards at Pasila are easier to see past the overhead signs.',
      'The front-page trailer opens more smoothly over Helsinki and the sea.'
    ]
  },
  {
    version:'3.2.0',
    date:'2026-12-28',
    notes:[
      'Trees, piers and buildings reflect in the water all over the region, not only around line 12.',
      'Reflections fade in and out as you move, instead of appearing all at once.',
      'On Ultra, detailed trees, windows and lawns reach farther and come into focus gradually.',
      'Waves and gulls follow the shore, and traffic is quieter away from streets and houses.',
      'Short lamps beside park paths cast warm light in every district.',
      'The light on the houses stays steady as you travel between blocks.'
    ]
  },
  {
    version:'3.1.0',
    date:'2026-12-28',
    notes:[
      'South of Pasila on line 7, two flights of stairs climb the wall. At Suomenlahdentie, a spiral staircase reaches the footpath below.',
      'Under Hakamäentie, a false hill beside the railway is gone, and the path between the bridge piers is open.',
      'Footpaths and driveways stay level beside retaining walls, and nothing spikes through the railing on the waterfront.',
      'On phones, shop signs and street signs turn sharp when you come close again.'
    ]
  },
  {
    version:'3.0.0',
    date:'2026-12-28',
    notes:[
      'City bikes are here. Take a yellow bike from any of 542 stations in Helsinki, Espoo and Vantaa, ride where you like and return it at another station.',
      'Yellow dots on the map show the stations. Zoom in to see how many bikes each one has.',
      'Cross tram rails at a wide angle, or the front wheel slips. If a tram waits behind you, your rider pulls over to let it pass.',
      'Street trees have fuller, deeper crowns with loose leaves at the tips, and parked cars have tinted windows and real seats.',
      'Streets show asphalt repairs, tar seams, worn wheel paths and rain-dark gutters. The sea is blue-grey again and reflects the clouds.',
      'On a phone, buttons also answer after a long press.',
      'The front page has a new trailer, with bikes in it.'
    ]
  },
  {
    version:'2.43.0',
    date:'2026-12-28',
    notes:[
      'The game uses less memory on an iPhone, both when a ride starts and along the way, so Safari is less likely to close it.',
      'On phones, sun shadows and lamp light stay on when the game lowers the graphics to keep a ride smooth.',
      'More cars are on the move. Drivers use every lane where a main road widens and take turns where lanes merge.'
    ]
  },
  {
    version:'2.42.0',
    date:'2026-12-28',
    notes:[
      'New bridges on the map: Valkopaadentie crosses the Metro tracks in Vuosaari, and the cycle bridge on Ristiretkeläistenkatu joins both banks.',
      'Roads meet their bridges without a step on Linnanrakentajantie, and lane markings continue over the bridges there, on Mechelininkatu and at Malmi.',
      'At Malmi, stairs lead from the path under Kirkonkyläntie up to the bridge.',
      'A solid wall holds up the airport taxi road, and humps are gone from pavements and cycle paths.',
      'You can walk into Kulosaari Metro station through entrance A again.'
    ]
  },
  {
    version:'2.41.0',
    date:'2026-12-28',
    notes:[
      'On an iPhone, a ride shows its first picture about 14 seconds sooner. Phones also use less memory for buildings, bridges and stations.',
      'Drivers wait behind a cyclist until they can pass with a metre to spare.',
      'Cars in road tunnels no longer appear on the street above or hold up trams there.',
      'Snow lies deeper between the tram rails and rolls into soft white banks along the kerbs.',
      'Nearby trees have more light and shade between their branches, most of all in autumn.',
      'On an upright phone, the Metro cab keeps all its main instruments in sight.'
    ]
  },
  {
    version:'2.40.0',
    date:'2026-12-27',
    notes:[
      'On phones, trees beside the line have softer crowns, and the dark clumps are gone from the grass. Clear skies have long wisps of cloud.',
      'On an upright phone, the Metro cab shows more of the line ahead and less of the ceiling.',
      'Alexander II stands on Senate Square.',
      'The trip page shows the Metro from the start, and a Metro ride begins with a look down the train.',
      'Starting a trip takes less memory.',
      'On the front page, the trailer’s controls sit below the film.'
    ]
  },
  {
    version:'2.39.0',
    date:'2026-12-27',
    notes:[
      'Trams on lines 9 and 11 no longer get stuck behind cars that wait for people. People walk around a stopped car, and drivers let them cross.',
      'On phones, the trees beside the tram have separate leaves and gaps between the branches, and you can tell birch, lime and maple apart.',
      'The Metro stops for a moment less often on its way up to the street near Sörnäinen and Itäkeskus.',
      'The old Valmet tram has sharper gauges and switches, and at night their amber light falls on the desk.'
    ]
  },
  {
    version:'2.38.0',
    date:'2026-12-27',
    notes:[
      'Yellow city bikes stand in racks at 542 real stations, and yellow dots on the map show where they are. Riding them comes later.',
      'Neighbouring old houses have different plaster colours, and on phones they also have a dark stone ground floor and shaded ledges.',
      'On phones, windows look right all the way down the street, and the asphalt shows worn wheel tracks.',
      'Delivery vans now stand among the parked cars, in more colours and with tinted windows instead of bright blue ones.',
      'Leaves in bright sunlight stay green instead of turning white.',
      'The Metro stops for a moment less often, above all near Finnoo and Aalto-yliopisto.'
    ]
  },
  {
    version:'2.37.0',
    date:'2026-12-27',
    notes:[
      'Three times as many cars are parked along the kerbs and in the car parks, and they keep off the tram tracks.',
      'From the bridges you can now see the islands and the far neighbourhoods across the bay.',
      'Bridges follow their measured heights, the roads up to them climb more gently, and Ilmala has its deck and railings back.',
      'On phones, the street trees have fuller crowns and the grass between the rails looks freshly cut.',
      'Trips on the Metro and the commuter trains stop for a moment less often. If a new version is still arriving, the start page tries again by itself.'
    ]
  },
  {
    version:'2.36.0',
    date:'2026-12-27',
    notes:[
      'Rides on the A train and the Metro are smoother. The game gets grass, trees and buildings ready in smaller steps along the way.',
      'The Metro comes up from the tunnel after Sörnäinen with a much shorter pause, and arrives in Kamppi without a loading screen.',
      'Cars, buses and vans no longer vanish on the bridge in Pasila or jump ahead in long turns.',
      'A tram waits less when a bus ahead has already moved onto its tracks.',
      'The largest stores have shorter window displays around the entrance, with books, clothes and flowers.'
    ]
  },
  {
    version:'2.35.0',
    date:'2026-12-27',
    notes:[
      'The streets are busier. More cars drive on the main roads, and a queue in one place no longer empties the rest.',
      'About 150 shops outside the centre now have glazed fronts, signs and entrances, with lights on in the evening. Maunula has its supermarket.',
      'In the evening, offices in Viikki and the shopping centre in Leppävaara light up room by room.',
      'The desk in the Metro cab is easier to look at in bright sunlight.'
    ]
  },
  {
    version:'2.34.0',
    date:'2026-12-27',
    notes:[
      'Outside the centre, bushes now sit on the slopes beside the tracks, with gaps of tall grass between them.',
      'Grass and dry growth creep up to the edge of the track bed, where there used to be bare ground and paving.',
      'Coming up from the Metro is smoother. The street, its cars and its cyclists get ready while you are still below.',
      'The Metro passes stations with skylights, such as Aalto-yliopisto, with much shorter pauses.'
    ]
  },
  {
    version:'2.33.0',
    date:'2026-12-27',
    notes:[
      'The street stays sharp through the windscreen while the tram moves, and overhead wires are smooth lines.',
      'Trams are rarely held up by cars and cyclists any more, and a few more cars use the streets beside them.',
      'In daylight, houses further down the street reflect the sky and catch warm light.',
      'Fewer and shorter pauses on the way to Korkeasaari and Pasila, on the M1 through the centre and when you come up from a station.'
    ]
  },
  {
    version:'2.32.0',
    date:'2026-12-27',
    notes:[
      'Daylight falls into the cab. Sun moves across the controls as you turn, and street lamps light the desk after dark.',
      'On a phone held upright, trams show more of the street above the gauges.',
      'On phones, Helsinki starts loading while you choose a trip, so you can ride sooner.',
      'Brake dust gathers beside the rails, and wet rails reflect the street.'
    ]
  },
  {
    version:'2.31.0',
    date:'2026-12-27',
    notes:[
      'Flower shops, cafés and second-hand shops put flowers, tables and clothes out on the pavement, among bicycles, bins and grit boxes.',
      'Shops have deeper doorways, wider awnings and displays you can see from the pavement.',
      'Trams wait less behind other traffic. Cars and cyclists give each other room at crossings and rarely block one another.',
      'Cars crossing under a bridge no longer stop trams on the bridge.'
    ]
  },
  {
    version:'2.30.0',
    date:'2026-12-27',
    notes:[
      'On clear days, warm sunlight and cool shade fall across the houses, and windows sit deeper in their walls.',
      'Houses keep the wall colour that was measured from the real ones.',
      'Waves rise and fall near the bridges, with loose granite and reeds along natural shores.',
      'Rides pause less as trains, trams and large landmarks such as those at Hakaniemi come into view.',
      'On phones, the first street can appear sooner.'
    ]
  },
  {
    version:'2.29.0',
    date:'2026-12-27',
    notes:[
      'Daylight fills the halls of Helsinki Central and Pasila. Low sun falls through the arch, and on High and Ultra the stone floors reflect the windows and the people.',
      'Trips start sooner, most of all the first one on a phone, and rides pause less near Central Station and as you approach Metro platforms.',
      'Traffic flows better. Drivers use the side streets in the morning, and cyclists and cars make way for trams.',
      'Winter trees have finer branches, and tyres leave narrower tracks in the snow.',
      'On High and Ultra, tram windows reflect the pavement, stops have textured paving and neighbouring windows show different rooms.',
      'Wires, raindrops and fine edges look calmer as the tram moves.'
    ]
  },
  {
    version:'2.28.0',
    date:'2026-12-26',
    notes:[
      'Streets look better by day: houses have deeper windows, panels and roof ladders, sun and shade stand apart, and the paving shows wear.',
      'Trees have finer branches and leaves, and lamps light them at night. Wet paving and painted crossings reflect the lamps.',
      'Fresh snow shows tyre tracks and footprints, and you can see across a square while it snows.',
      'Sunlight falls through the high windows of Helsinki Central, and passing trains reflect in the platform at Kamppi.'
    ]
  },
  {
    version:'2.27.1',
    date:'2026-12-26',
    notes:[
      'The front page trailer is filmed again with the latest streets, light and traffic.'
    ]
  },
  {
    version:'2.27.0',
    date:'2026-12-26',
    notes:[
      'Helsinki has a new map. Paths and streets under the railways are open at Haaga, Ilmala, Laskumäki, Pasila and Tikkurila, and the path tunnel below Lahdenväylä runs from end to end.',
      'Trams on lines 1 and 8 climb Helsinginkatu on the street itself, not metres below it.',
      'Stairs beside bridges start at the bridge and reach the path below. More footbridges have steps, including the one to the shopping centre at Herttoniemi.',
      'The dip and the bank of earth in Itäväylä at Herttoniemi are gone.',
      'At Itäkeskus, Marjaniementie and the bus plaza lie on top of the Metro, and the Puotila branch passes below the Mellunmäki tracks. East of Kulosaari, the Metro crosses two streets on bridge decks.',
      'At Oulunkylä, the track bridges over line 15 reach their banks.',
      'Grass replaces paving on steep banks, and the grass around small houses is whole again.',
      'Cars and buses follow trams along shared streets, and wait before the tracks until there is room to clear them.',
      'More cars drive on the streets beside the tram lines, most of them at rush hour and few at night.',
      'Parked cars no longer stand in the lane on narrow streets.',
      'Tram wires end at walls or poles, even where the houses stand far apart.',
      'At Rautatientori, the Metro entrances E and S stand in the shop front behind wide glass doors, under one long canopy.',
      'The stone seats at Lentoasema and Aviapolis are polished granite, no longer plain black blocks.'
    ]
  },
  {
    version:'2.26.1',
    date:'2026-12-26',
    notes:[
      'On phones, the menu keeps its still picture and builds the city only when you start a journey or the screensaver. It uses far less memory.',
      'The menu picture matches the season, light and last known weather in Helsinki. On computers, the city fades in with the same view and the tram eases into motion.',
      'Starting the first trip uses less memory on phones.'
    ]
  },
  {
    version:'2.26.0',
    date:'2026-12-26',
    notes:[
      'Windows reflect the street across from them: houses, shops and trams by day, and lit windows at night.',
      'Passing trams, buses and Metro trains have real passengers in their seats, and more of them in the rush hour.',
      'Street detail fades in smoothly as you come closer, instead of as a cloud of dots.',
      'Metro and commuter train platforms are lit by their own lamps, with bright floors under them and softer light between.',
      'Commuter trains keep their colours when you step out of them, and at night only their windows glow.',
      'In the Pasila underpass the bicycle symbols, platform numbers and maps are lit.',
      'Near the shore you can see the bottom through the water, waves break on natural beaches and reeds grow in clumps.',
      'Pavements above underground halls have proper stone, and plain house walls have a stone base, drainpipes and vents.',
      'On phones, trees have more open crowns and the shaded side of a street is less grey.'
    ]
  },
  {
    version:'2.25.2',
    date:'2026-12-26',
    notes:[
      'On iPhones and other phones, sun shadows arrive a moment after the picture. This is meant to stop the game from closing by itself when the menu or a journey opens.',
      'Night work and errands no longer start at a tap. Choose one in the trip planner, then press Drive or Walk.',
      'All 24 Ring Rail stations have been looked over. At Pohjois-Haaga and Kannelmäki you wait behind glass walls instead of grey boards, and at Vehkala you can see the sky through the roof.',
      'Pukinmäki has an arched concrete roof, and the roofs at Pasila, Oulunkylä and Tikkurila show their beams from below.',
      'Louhela and Martinlaakso have maps of the line above the benches, and Kivistö’s exit signs are no longer hidden behind the departure boards.'
    ]
  },
  {
    version:'2.25.1',
    date:'2026-12-26',
    notes:[
      'What’s new, controls, credits, settings and the spotter’s notebook open at once from the main menu, while Helsinki is still loading.',
      'Choose a line and stop on the map while Helsinki loads, then start your journey as soon as the city is ready.'
    ]
  },
  {
    version:'2.25.0',
    date:'2026-12-26',
    notes:[
      'The main menu opens at once, even on a first visit from a phone. Choose a trip while Helsinki loads, and it opens as soon as the city is ready.',
      'The main menu is simpler: the spotter’s notebook and the screensaver are on the tram beside your trips and settings.',
      'At Rautatientori, the shops around the compass sit under the gallery with real windows, there is more room to walk, and adverts rotate on the big screen above the gates.',
      'Trees have finer leaves, bark and bare winter branches, and keep their shape as you come closer.',
      'At night, headlights and lit shop windows shine on wet streets.',
      'Metro platforms have pools of light and polished floors, and sunlight falls through the arched window of Helsinki Central.',
      'Passing trams have reflecting windows with riders behind them, wipers and door details, and buses have proper glass.',
      'Houses have recessed windows, sills and balcony railings. Suburban homes show painted boards, brick, render and concrete panels.',
      'Shopping streets have more signs, awnings and lit displays, and bicycles stand in street racks.',
      'Water darkens away from the shore, and beaches have rippled sand, pebbles and seaweed.',
      'In the cab, daylight moves across the dials and desk, and ceiling lights take over at dusk.',
      'People have fuller arms, sloping shoulders and clearer faces.'
    ]
  },
  {
    version:'2.24.0',
    date:'2026-12-26',
    notes:[
      'Rides start faster, most of all on the Metro and on a first visit from a phone.',
      'The main menu downloads less before it opens, and a second visit reuses what is already there.',
      'Sunlight moves across the seats and floor when a tram turns, and seats show their fabric.',
      'Drivers sit visibly behind the windscreens of cars. Seated passengers rest bags and hands on their laps.',
      'Roofs have seams, felt and tiles, and snow slides off the steep ones.',
      'Quays show worn stone and algae at the waterline, and beaches are wet at the edge.',
      'Trees in the distance differ in shape, and grass and gravel are clearer at walking height.',
      'Wet platforms are smooth instead of speckled. Lamps and trains light the platforms at Kamppi and Koivusaari.',
      'Morning mist, snowy twilight and sun after rain have their own light.'
    ]
  },
  {
    version:'2.23.0',
    date:'2026-12-26',
    notes:[
      'People nearby have real strands of hair, rounder faces and separate fingers. Their sleeves fold, and they shift their weight as they wait.',
      'In showers, people wear raincoats.',
      'Cars have rounder bodies, deeper wheels, new headlights and tail lights, and some are taxis.',
      'Trees have forked branches with sky between them, and their boughs carry snow. Bushes no longer break into dots up close.',
      'Clouds shade the streets as they pass. Bridges, ferries and buildings reflect in the water on phones too.',
      'Sunlight brings out the columns of Helsinki Cathedral and other pale stone.',
      'Rock cuttings look like cut granite, with drill marks and moss.',
      'Asphalt keeps its texture in the shade, and the undersides of road bridges show their concrete.',
      'Suburban blocks have recessed windows and balconies, joints between panels and rain streaks.',
      'Bikes, prams and litter bins have more detail.'
    ]
  },
  {
    version:'2.22.0',
    date:'2026-12-26',
    notes:[
      'Daylight follows the street: narrow streets and courtyards are darker, and open squares and upper floors brighter.',
      'Shadows get softer with distance, and low sun picks out leaves, paving and plaster.',
      'At night, shop windows light the pavement and bridge railings light the walkway. Tram shelters reflect the sky.',
      'Trams keep their green and yellow paint when they pass into the shade.',
      'Cafés have pastry cases, and clothes shops, grocers and salons each have their own look inside.',
      'Bushes by the tracks grow in uneven groups, with autumn leaves and snow on bare branches. Light comes through the gaps in the trees.',
      'The ground between the Metro tracks no longer shines like a puddle on dry days.',
      'Rock cuttings and concrete walls along the tracks show cracks, seams and rain streaks.',
      'Parked cars reflect the skyline in their windows.',
      'On a computer, the picture stops far less often when something new comes into view.',
      'The front page has a new trailer.'
    ]
  },
  {
    version:'2.21.0',
    date:'2026-12-26',
    notes:[
      'The spotter’s notebook in the menu fills with the vehicles, street scenes and stations you come across. What you have not found yet leaves a hint.',
      'As you come closer to a street, trees, windows, parked cars and shadows arrive gradually instead of all at once.',
      'Look through shop and café windows into lit rooms, by day and night and on phones too. The glass reflects the street.',
      'Wet streets and nearby tram windows reflect the houses around them from the second graphics setting upwards.',
      'Headlights follow the track around bends and over slopes.',
      'Rails and street detail stay visible in the shade, and people, benches and shelters stand on soft shadows.',
      'The granite at the Central Railway Station and the brickwork at Kamppi show their blocks and courses.',
      'Snow settles between the Metro rails from Kulosaari to Itäkeskus, and trackside shrubs carry snow and autumn colours.',
      'Busy tram streets run faster at the lower graphics settings.',
      'At Pasila, double-deck trains no longer touch the platform roof.'
    ]
  },
  {
    version:'2.20.0',
    date:'2026-12-26',
    notes:[
      'Streets have finer asphalt, worn stone setts and polished rails, and rain pools in uneven hollows. Windows sit deeper in the walls, with shadows and rain streaks below the sills, and line 12 bridges show their brushed concrete and joints.',
      'Daylight changed: blue skies are paler with finer clouds, grey days are evenly grey, and distant blocks and towers stand out against the sky. Helsinki Cathedral stays white, with real shade behind its columns.',
      'Nights are darker between the street lamps. Headlights reach farther, and lit shop windows shine on the pavement on every graphics setting.',
      'In winter, bare trees show forked twigs with snow on the branches, and pavements have trodden paths with deeper snow beside the walls. In the shade, snow shows soft drifts and footsteps.',
      'Choose Miniature in the screensaver to see Helsinki as a model railway, or Retro for the blocky clouds, glowing street lamps and coloured haze of an early console game.',
      'The picture no longer stops for a moment when your Metro train leaves a station, and the entrance signs at Huopalahti and Malmi stand clear of passing trains. Starting a train at Leppävaara no longer puts your cab inside a waiting train.'
    ]
  },
  {
    version:'2.19.0',
    date:'2026-12-26',
    notes:[
      'The Metro track at Kulosaari is clear again. Trains towards the city no longer pass through a stone bank at the tunnel.',
      'Views and new streets open more smoothly, and the picture stops less often as a Metro train nears a station.',
      'Window frames sit deeper in the walls, without blue patches around the glass. Drainpipes show on phones too.',
      'Stone and skin keep more colour in the shade.',
      'The walls beside Tapiola’s long escalators are clear of concrete edges.',
      'On commuter platforms you can walk closer to roof posts and glass shelters.'
    ]
  },
  {
    version:'2.18.0',
    date:'2026-12-26',
    notes:[
      'Run an errand: deliver sheet music, cinnamon buns or spare keys before time runs out. Pick one in the trip menu and choose your own way there.',
      'Work a night shift around Nihti. Sweep the snow or grind the rails, and see how much of the track you covered.',
      'Every so often someone needs a moment to cross the tracks. Ring the bell or wait for the way to clear.',
      'Sunlight catches tram paint, windows and steel differently, while seats and coats stay soft. Birches and lindens let more sky through.',
      'Metro rides need about half the graphics memory, most of all on phones.',
      'The ground is whole again beside Kontula C and Tapiola G, and Kaitaa A has its cycle stands and shelters.'
    ]
  },
  {
    version:'2.17.0',
    date:'2026-12-26',
    notes:[
      'One Graphics slider lets you choose between a faster ride and a more detailed city. A mark shows the best setting for your device, and changes no longer restart the game.',
      'Sunny days have warmer light, cooler shade and a little haze down long streets. Leaves glow where the sun shines through them.',
      'Rain collects in the joints between paving stones.',
      'On Ultra, wires, rails and the edges of buildings shimmer less as the tram moves.',
      'The shopping centre wall no longer stands in the Metro tunnels at Itäkeskus.',
      'The sea no longer shows through the ground under the stairs at Vuosaari and beside the Metro tracks in the east.'
    ]
  },
  {
    version:'2.16.0',
    date:'2026-12-26',
    notes:[
      'The streets are made of real stone: setts, slabs and asphalt have their own grain and joints, on phones too.',
      'Snow lies thick, trodden on pavements and shaped by wheels on the streets.',
      'Clear days have warm sun on one side of the street and cool shade on the other. In today’s season and weather, shadows have their real length.',
      'The sky follows the sun: clear blue by day, deep blue after sunset, and light all night around midsummer. Distant streets and shores take its colour.',
      'Autumn evenings bring warm windows and amber pools under old lamps.',
      'Brick, plaster and granite show their grain, and windows sit deeper in the walls.',
      'The sky reflects in paint, metal and stone, sharpest where they are polished.',
      'Sun glare fades gently when a mast crosses the windscreen, and long street decks stay lit in the middle.',
      'Music takes about 30 MB less memory while it plays.'
    ]
  },
  {
    version:'2.15.1',
    date:'2026-12-26',
    notes:[
      'Metro rides through deep stations ask much less of your phone or computer. The street above rests until you come near daylight.',
      'You hear your own steps in Metro stations.',
      'Turning with the arrow keys starts and stops softly.',
      'Your figure runs upright and no longer dips at the first step.'
    ]
  },
  {
    version:'2.15.0',
    date:'2026-12-26',
    notes:[
      'Walking feels natural: the view stays even, stairs and kerbs no longer jolt it, and a stop no longer creeps.',
      'Seen from behind, your figure plants its feet, turns and leans, and steps on the treads of a stair. The sound of your steps matches.',
      'The camera behind you is calmer at walls and doors, and glides when you change to first person and back.',
      'You no longer get stuck when you walk straight into a bench.',
      'East of Itäkeskus, where the two Metro lines part, no walls stand across the tracks any more, and the rails stay in sight.',
      'Grass no longer hangs down across the railway tunnel near Huopalahti.'
    ]
  },
  {
    version:'2.14.1',
    date:'2026-12-25',
    notes:[
      'The Metro no longer drives through earth and paving between Kulosaari, Vuosaari and Mellunmäki. Its tracks and tunnel mouths are open, and the bridge west of Herttoniemi shows its rails.',
      'The Metro no longer drives through a glass wall at Itäkeskus or two walls at Kontula.',
      'The streets no longer vanish for a moment when the Metro runs into or out of a covered station in the east.',
      'The walls beside the stairs and lifts at Huopalahti and Tikkurila reach all the way, so no bare rock shows.'
    ]
  },
  {
    version:'2.14.0',
    date:'2026-12-25',
    notes:[
      'The game opens faster and needs less memory, because the distant ground, houses and trees now load around you instead of for the whole region. The nearest houses appear first after a jump and on fast trains.',
      'The map is new. Bridges that were missing now stand, such as one carriageway each of Lahdenväylä and Mechelininkatu and Fredrikinkatu over Baana. About thirty path tunnels that were filled with earth are open, and about thirty paths through houses no longer end at a wall.',
      'Huopalahti and Tikkurila look like the real stations, with their tiled underpasses, bright halls, shops, signs and lifts. The cycle tunnel at Huopalahti is open to Angervotie, and lifts at Malmi, Koivukylä and Kauklahti let you in at every floor.',
      'Platforms at Kannelmäki, Vantaankoski, Malmi, Pukinmäki and other stations are longer, so I, K, P and T trains can have two units in the rush. You can wait for the next train wherever you step off, also at the far end.',
      'Streets look tidier. Houses reach the ground all round, pavements reach the walls, seventeen car parks have all their decks again, and spikes of ground at tunnels and beside walls are gone or much lower.',
      'Cars and buses get stuck behind each other less often at roundabouts and junctions, and trams wait less for cars that stand on their track. People walk straight across open squares such as Hakaniementori and Narinkka.'
    ]
  },
  {
    version:'2.13.2',
    date:'2026-12-25',
    notes:[
      'The picture stops less often on trams, trains and the Metro, because streets and houses now arrive a little at a time.',
      'Leaving a Metro tunnel is much smoother.',
      'Rides pause less when they come near a train station, above all Pasila and the airport.'
    ]
  },
  {
    version:'2.13.1',
    date:'2026-12-25',
    notes:[
      'The game needs about 12 MB less memory for the ground around you.',
      'The game starts a little sooner on a slow connection.'
    ]
  },
  {
    version:'2.13.0',
    date:'2026-12-25',
    notes:[
      'Riders and drivers can read why their tram waits between stops: for a free platform, for the signal or for traffic. Riders on every line also read when they have reached the last stop.',
      'The outside view stays inside tunnels and underpasses and out of trains and trams beside you, and it no longer passes through your own vehicle when you turn it.',
      'A bus no longer blocks the tram tracks for good behind a van in a side road. Early weekend trams to Länsiterminaali 2 wait for their platform at the stop before, with the doors open.',
      'The game needs about 35 MB less memory, and the road under distant buses and lorries no longer has a faint orange edge at night.'
    ]
  },
  {
    version:'2.12.0',
    date:'2026-12-25',
    notes:[
      'Watch Helsinki without driving. Screensaver, in the main menu, has two films that never end. In Cinematic ride the game rides through the city and films itself, and you can take over the tram or train you see. City of lights drifts over the city at night, with every tram, train and Metro as a small light.',
      'Stations look like the real ones. Pasila has its high hall with a departure board, lit shops and a balcony all round, and covered ways to every platform. Lentoasema and Aviapolis have rock behind steel arches, Kivistö has its coloured glass halls, and Asematunneli at Rautatientori has two floor levels and bronze walls.',
      'More trains run as in the real timetable. The green and white Sm4 is back, the old Sm2 runs in the weekday rush, and commuter trains are two or more units long at busy hours. You can board, ride and drive any unit.',
      'Lorries, vans, buses and moving cars near you have round bodies and turning wheels, and the cars have drivers. Lorries with a trailer bend in junctions, and buses are lit inside after dark.',
      'Houses have proper front doors with steps and a lamp that burns at night, window frames in several colours, and here and there old balconies and cellar windows. Spikes of ground no longer stick through the walls of underpasses.',
      'The game stops for a moment less often when trams, trains and parked cars come near, and long trips no longer use more and more memory. On phones, rain falls thickly and you can see into the trams. People stay clear of trams that come round a bend.'
    ]
  },
  {
    version:'2.11.1',
    date:'2026-12-24',
    notes:[
      'The front page shows a new trailer, with more stations, the streets of a rainy evening and a map you can hold in your hand.',
      'The entrances of the western Metro stations stay in the street after a Metro trip.',
      'The M100 Metro train has its real windows, with a wall beside each door, and the back of its bicycle sign no longer shows as loose white dots.'
    ]
  },
  {
    version:'2.11.0',
    date:'2026-12-24',
    notes:[
      'Helsinki has opened up. Hundreds of streets, paths and stairs that used to end at a wall now go through, about 3,600 more passages lead through houses to courtyards and side streets, and streets under bridges are clear.',
      'On phones, evenings look far better. Street lamps light the streets as far as you can see, shine on people, cars and snow, and lie in long streaks on wet ground. By day, people and cars near you have shadows.',
      'At Helsinki Central, 24 lit shops with staff and guests line the passage below the station, where people now walk between the exits. The hall has a darker, shining floor and adverts on its big screens, and posters hang by the long Metro escalators.',
      'Phones run more smoothly when you turn round or ride into new streets. If a phone takes the graphics away, the game starts again by itself and your journey goes on.',
      'Rain leaves its mark. Streets stay wet when the sky clears, and the puddles dry last. On High, rain and snow are much denser, and roofs, bridges and stop shelters keep them off you.',
      'On computers, lamps, headlights and shop windows light houses, trees and trams at night. On High you can look into the shops, clouds cast shadows and cars mirror the street, and on Ultra trees have single leaves. This uses WebGPU. Browsers without it still run the game.',
      'Cars look like cars now, with round bodies, wheel arches, lamps and mirrors, and stand in the city’s real parking bays. People with prams and in wheelchairs ride the Metro, commuter trains and Valmet trams too.'
    ]
  },
  {
    version:'2.10.0',
    date:'2026-12-24',
    notes:[
      'The grand halls of Helsinki Central are open. Walk in from the railway square under the great lamps, past the kiosks and the stairs to the Metro, and out to the trains.',
      'Adverts from companies you have never heard of fill the Metro stations, tram stops and railway stations, and the screens inside the Metro trains have something to say as well.',
      'Traffic flows better. Cars drive out of side streets, no longer appear or vanish in front of you, and are much less likely to block a junction or a tram for minutes. After dark, the trams you meet have lit windows.',
      'Metro lines M1 and M2 are out of Beta. Every open entrance has been walked both ways, and walls and glass are solid from the street too.',
      'The stations from Huopalahti to Kauklahti have signs with the real next trains, and most have a screen that lists the next five. Walls and fences there now stop you, and nothing hangs in your way.',
      'On phones, opening the big map during a ride no longer reloads the page, and rides at 4x and 8x speed run more smoothly without holes in the ground.'
    ]
  },
  {
    version:'2.9.1',
    date:'2026-12-23',
    notes:[
      'A walk along the platforms at Malminkartano no longer stops at something you cannot see.',
      'The front page has a new two-minute trailer, with 14 Metro stations, a dive from the railway square into the Metro, and Helsinki in all four seasons.'
    ]
  },
  {
    version:'2.9.0',
    date:'2026-12-23',
    notes:[
      'The big map is alive: trams, Metro trains and commuter trains keep moving on it while your trip is paused. Ride one, and you board it right where you see it.',
      'The wall across the road beside Kalasatama and the loose railings on the Kruunuvuori bridge are gone, platforms are free of grass, and every train at Pasila stops close to its platform.',
      'On phones, opening the map takes far less memory, the trip page fits all the new train lines, and the walls of a tram cab no longer shimmer in the sun.',
      'The band at Kaisaniemi plays under real stage lights in front of somebody’s living-room curtains, and people come to watch the winter light works.',
      'At Finnoo you can walk straight from entrance A onto the Meritie bridge, and at the eastern Metro stations nobody walks out through the glass any more.',
      'Ticket inspectors no longer vanish when the next station takes a moment to load, and the small map appears with its streets.'
    ]
  },
  {
    version:'2.8.0',
    date:'2026-12-23',
    notes:[
      'The map reaches Espoo and Kauklahti along the coast railway, and further north along the main line. You can get on and off the trains at eleven stations from Valimo to Kauklahti.',
      'InterCity trains, Pendolinos and night trains stand at Helsinki, Pasila and Tikkurila, and a chime warns you before one goes past at speed. Try to board one, and the ticket inspectors explain why not.',
      'Thousands of houses have straight, upright walls again, with their dormers and bay windows, and houses that hung in the air stand on a stone base.',
      'Many streets lie level where they used to sag or tilt. They cross pedestrian underpasses on a real slab, and straight concrete or granite walls hold the banks beside them.',
      'Platforms are clear of old earth banks and bushes, and guard rails stand on their bridges instead of in the way of trams and streets.',
      'Lakes, large parks and bare rock show where they should, on the map and on the shores. The front page’s map has the coast line too.'
    ]
  },
  {
    version:'2.7.1',
    date:'2026-12-23',
    notes:[
      'The game can load the larger map that comes with version 2.8.0.'
    ]
  },
  {
    version:'2.7.0',
    date:'2026-12-23',
    notes:[
      'One map does it all: open it with M or the minimap during a trip, then drive, ride or walk from any stop or spot. Tap a tram or train to see its next stops and free seats, and to board it on its way.',
      'While the game follows Helsinki, the I and P trains run as late as the real ones, and cancelled trains stay away.',
      'Cars no longer queue for minutes, drive into each other where roads join, or block a street or a tram by standing in each other’s way. Motorways keep their speed.',
      'Getting off the Metro at Vuosaari or Itäkeskus no longer leaves you behind a wall, the rails at Rautatientori’s ticket readers are solid, and stations with a street entrance open much sooner.',
      'The title screen has three clear buttons, every page has Back and Close in the same place, and everything is easier to hit on a phone. The front page has a dark mode.',
      'The game no longer sits silently at 0%. It fetches new files by itself when a new version comes out, and when it cannot start, it says so and offers to try again.'
    ]
  },
  {
    version:'2.6.0',
    date:'2026-12-23',
    notes:[
      'RATIKKA has a front page with the trailer, the news and a ride across the map. The game itself moved to /play/, with your saved journey and settings.',
      'The game looks much better on phones: a sharper picture, sun shadows, lit streets at night, and houses with their roofs, balconies and shopfronts.',
      'The city draws faster on a computer, most of all on busy streets, at night and in rain, and rides no longer catch for a moment after they start.',
      'Eight new pieces of music with accordion, strings, guitar and, on some winter days, a kantele. The Metro has music of its own.',
      'People with prams, walking sticks and wheelchairs are out in the city and ride on modern trams. Many more street scenes play, from a Lucia procession to a brass band.',
      'Aviapolis station has its concrete vault and wave-shaped lamps, Metro trains are red again by night, and a real ferry sails off Katajanokka.'
    ]
  },
  {
    version:'2.5.0',
    date:'2026-12-22',
    notes:[
      'Everybody in the city has a new body, face and pair of hands. People differ in age, height, build, skin, hair and clothes, and keep the same face all year.',
      'The new people also wait on Metro platforms, ride the trains and stand around Pasila’s hall, and lamps light them after dark.',
      'A minimap in the corner shows your line, the stops and the vehicles around you on computers and tablets. Click it for the full map, or turn it off under Graphics in Settings.',
      'The track signs of Helsinki Central show the time, line and destination of the next train.',
      'The departure board of Pasila no longer lists the same train three times.',
      'The inspectors finally hold their curling brooms, and nobody stands in the way of the stone.'
    ]
  },
  {
    version:'2.4.2',
    date:'2026-12-22',
    notes:[
      'With real-time trains on, I and P trains no longer go missing, and station boards list every departure in order.',
      'At Helsinki Central travellers wait by the train doors, step aboard and get off. Pasila’s hall has walkers, benches in use and a queue at the kiosk.',
      'Houses lost the dark bars and pale strips across their windows, and shops on steep streets no longer sink into the pavement.',
      'The Kruunuvuori and Merihaka bridges cast their own shadow on the sea.',
      'Birch trunks stay white in autumn and winter. They had been turning pink.',
      'Kerbs and stone edges along the tracks are smoother and no longer carry rows of dots.'
    ]
  },
  {
    version:'2.4.1',
    date:'2026-12-22',
    notes:[
      'Trams on line 15 and trains to the airport no longer lose the whole picture for a moment when they enter a tunnel.',
      'Roofs and signs at Myyrmäki, Pohjois-Haaga and Tapanila no longer reach into passing trains.',
      'The desktop previews also follow the real I and P trains.'
    ]
  },
  {
    version:'2.4.0',
    date:'2026-12-22',
    notes:[
      'Choose a trip on one page: pick a line by its colour, find it on the map, or search for a stop or place. Then Drive, Ride or Walk.',
      'While the game follows today’s Helsinki, the other I and P trains run as late as the real ones, and the station boards show their tracks, delays and cancellations.',
      'Kivistö station has its real look: three 40-metre glass halls with red, green and orange blades, painted concrete and a glass ceiling.',
      'The upper hall at Rautatientori Metro station is one open floor, with glass railings around the escalators instead of walls.',
      'The new green Sm7 waits at Helsinki Central. It is 106 metres long, so walking to the front counts as exercise.',
      'Passengers are no longer dark in the evening and in tunnels, and I and P trains no longer slow down for bends that are not there.'
    ]
  },
  {
    version:'2.3.0',
    date:'2026-12-22',
    notes:[
      'Drive a shift and get a score for timekeeping, smoothness, doors and speed. Stop time in photo mode with N. New trips follow the season, weather and clock in Helsinki right now.',
      'The whole region has roads with proper lanes and rush hours, bridges, granite outcrops, and houses, shops and schools that fit their neighbourhoods. Street lamps hang on wires above the streets of central Helsinki.',
      'Dusk glows after sunset, and winter brings deep snow, ploughs and steaming breath. High graphics has a richer light, and the new Ultra setting adds mirror-like windows and swaying grass for powerful computers.',
      'The outer Metro stations have finished halls and entrances. Pasila has its station hall, railway tracks join at real switches, and people wait for the I and P trains.',
      'Two very serious ticket inspectors may board, so press L to get a ticket. Stand on the tram track and the driver stops, rings the bell and helps you aside. Look out for the pigeon judges in Aviapolis.',
      'The new main menu opens sooner, rides on phones are smoother and need less memory, and you can download RATIKKA for macOS, Windows or Linux and play offline.'
    ]
  },
  {
    version:'2.2.1',
    date:'2026-12-21',
    notes:[
      'Look for the illuminated Christmas spruce in Tapulikaupunki and three new winter light installations around the region.',
      'The game uses less memory at startup and loads more station scenery as you approach, especially on phones.',
      'Fixed flickering Metro fleet numbers, Sm5 seats and passenger shadows.'
    ]
  },
  {
    version:'2.2.0',
    date:'2026-12-21',
    notes:[
      'Drive an Sm5 or ride the full Ring Rail loop through all 24 stations. Take the I train via Tikkurila or the P train via Myyrmäki to Helsinki Airport.',
      'Ride M1 from Kivenlahti to Vuosaari or take M2 to Mellunmäki. Change branches at Itäkeskus.',
      'Explore the new stations on foot. Try the four large lifts at Finnoo C, cross the tracks inside Dixi at Tikkurila or walk from Oulunkylä station to tram 15.'
    ]
  },
  {
    version:'2.1.1',
    date:'2026-12-20',
    notes:[
      'Lines 4 and 10 have left Beta. All tram lines are now out of Beta in both the driving menu and the Explore map.',
      'Cyclists approaching the bend at Korppaanmäki from opposite directions can now pass without getting stuck.'
    ]
  },
  {
    version:'2.1.0',
    date:'2026-12-20',
    notes:[
      'Explore the rebuilt AINOA shopping centre at Tapiola. Follow the new shopfronts through the mall, step out onto the plaza or fly above the rooftop gardens.',
      'Choose either destination inside a three-stop Metro lift. Tap a floor on screen or press E or L on the keyboard. You can now see when to step out.',
      'Tram lines 1, 1T, 6 and 9 have left Beta. Try the weekend trip from Käpylä to the West Terminal and stay aboard as 1T becomes 5T.'
    ]
  },
  {
    version:'2.0.1',
    date:'2026-12-19',
    notes:[
      'Reduced startup graphics work on phones. Metro stations load in smaller steps, and the game prepares shaders as it needs them instead of compiling the whole city at startup. Large map files load one at a time to reduce peak memory.',
      'Restored Continue and checkpoint saving after the Metro update.',
      'Hear a new female voice for Finnish and Swedish stop announcements on trams and throughout the Metro.'
    ]
  },
  {
    version:'2.0.0',
    date:'2026-12-19',
    notes:[
      'Walk between Helsinki’s streets, Metro ticket halls and platforms in the same city. The Tapiola–Itäkeskus corridor has new station details, entrance routes and bilingual signs.',
      'Board and drive M100, M200 and M300 trains. Metro and trams now share driving controls and the cab HUD.',
      'Find new encounters in Metro halls and on platforms, and more wildlife around the city.'
    ]
  },
  {
    version:'1.13.0',
    date:'2026-12-17',
    notes:[
      'Ride M1 and M2 between Tapiola and Itäkeskus. The playable corridor now has 16 stations, including Keilaniemi, Aalto-yliopisto, Herttoniemi and Siilitie.',
      'Explore rebuilt metro entrances, ticket halls and platforms, from the two distinct Aalto halls to the raised entrances at Itäkeskus. Follow public routes from the street, use working lifts where modeled, and board or step off at the correct platform.',
      'Try Metro Cab Practice to drive the M300, brake for stops and operate the doors. Practice stays on the modeled passenger line and is separate from timetable rides; it does not include depot moves.',
      'Restored Line 15 light rail service, between Keilaniemi and Itäkeskus.',
      'Korkeasaari’s Line 12 stops have glazed tram shelters and smoother ramps at both ends of each platform.',
      'The title screen shows steadier loading progress while assets download in parallel. Rear tram shadows flicker less in the opening scene, and the Tramdle link takes up less room on narrow screens.'
    ]
  },
  {
    version:'1.12.5',
    date:'2026-12-17',
    notes:[
      'Trees now blend between distant silhouettes and close-up crowns instead of visibly swapping as you approach.',
      'Repaired the folded facade at Kurvi using a more detailed city building survey and added a check for similar broken shells.',
      'Reduced flicker on moving trams by smoothing window reflections and fading fine interior textures before they shimmer.',
      'Clouds keep drifting forward through gusts instead of sliding backward or jumping when the sky timer wraps.',
      'Added wildlife around city squares, the waterfront and forests, and extended fine pavement edges to more streets away from tram routes.'
    ]
  },
  {
    version:'1.12.4',
    date:'2026-12-16',
    notes:[
      'Improved performance by 25–43% across desktop and mobile devices: paced horizon tile streaming and pre-warmed nearby horizon cells during load, eliminated per-frame Matrix4 heap allocations in pedestrian rendering, paced Light and Mobile pedestrian/car GPU instance updates to 30 Hz, merged mobile terrain tiles into single draw calls, added distance culling for heavy off-screen landmarks, trimmed High optics resolution/taps, and relaxed shadow and reflection redraw strides.'
    ]
  },
  {
    version:'1.12.3',
    date:'2026-12-16',
    notes:[
      'Upgraded off-route and distant city visuals across all ~1,800+ off-route tiles: added kerb gutter AO and sidewalk lip highlights on off-route streets, exposed natural Helsinki granite on steep paving and turf cliffs, blended coastal grass smoothly into shoreline granite, added autumn tinting and patina to distant horizon terrain, and added roof-cornice shadow, street-level plinth grounding and sky-tinted roof sheen to distant skyline buildings.',
      'Added compiler autofixes and automated QA checks for bridge material/shader parity, zebra kerb-twist prevention, bridge abutment shoreline notches, isolated 1-texel kerb/cycle specks, street-prop cliff/water grounding, speech lockfile integrity, and a 6-case all-tier/all-weather WebGL 2 shader and performance gate.'
    ]
  },
  {
    version:'1.12.2',
    date:'2026-12-16',
    notes:[
      'Made walking and running feel faster and more natural: raised brisk walking speed (1.76 → 2.2 m/s), jogging speed (4.67 → 5.6 m/s) and keyboard turn speed, with smoother start, braking and reversal momentum.',
      'Added stride-synced first-person head bobbing, lateral weight shift, subtle heel-strike pitch nod, gentle strafe horizon tilt, idle breathing and a smooth sprint FOV kick across on-foot street walking, tram aisles, and metro platforms/passages (automatically disabled under Reduced Motion).',
      'Polished walking and running character animations with livelier hip bounce, torso counter-rotation, forward run lean, expressive arm/elbow swing and ankle articulation, and fixed a gait phase reset at full sprint speed.',
      'Smoothed bridge-to-street road and cycleway material transitions (matching terrain asphalt grain, winter snow dusting, rain sheen, sunlit Fresnel and red cycleway colour across Merihaansilta and other bridges) and prevented fallback zebra stripes from twisting over kerbs.',
      'Cut frame times by ~20%+ across Light and High (~25% fewer draw calls): single-patch desktop level-0 terrain tiles, 150 m distance gating on coarse B-spline edge reconstruction, length-based culling for secondary bridges, tighter stop/wire/rail/AI-tram visibility ranges, trimmed High-tier optics AO/shaft/contact-shadow taps, and relaxed shadow/reflection update strides.'
    ]
  },
  {
    version:'1.12.1',
    date:'2026-12-16',
    notes:[
      'Improved rainy-weather performance on High: de-phased and right-sized wet-road and tram-glass planar reflection passes, trimmed wet-paving texture lookups and duplicate puddle ripples, reduced raindrop overdraw, and skipped the daytime rain point-light spill buffer.'
    ]
  },
  {
    version:'1.12.0',
    date:'2026-12-16',
    notes:[
      'Added 32 new street encounters and seasonal events across all 13 Helsinki tram lines, each with its own animated 3D prop and locally recorded Finnish, Swedish or English voice line with captions.',
      'Most new encounters appear only in matching seasons, times of day or weather: spring tulips, Vappu caps and picnics; summer berries, parasols, kayaks and sauna whisks; autumn opera nights, chanterelles, film reels and dark-evening reflectors; winter ice-swimming towels, glögi, ski bags, lanterns and snowglobes; and rainy-day harbour umbrellas.'
    ]
  },
  {
    version:'1.11.5',
    date:'2026-12-16',
    notes:[
      'Upgraded graphics across Light, Balanced and High at zero extra draw-call cost: buildings now show roof cornice AO, 3D interior room parallax, glazing sun-glints, rain-dampened facade sheen, metallic roof twilight reflections and warm street-level bounce light at all times of day.',
      'Added Baltic turquoise subsurface wave scatter, subtle wind-driven whitecap flecks on choppy water, richer sunlit cloud silver-lining, moving cloud-shadow dappling across all quality tiers, richer park turf variation and crystalline winter snow sparkle.'
    ]
  },
  {
    version:'1.11.4',
    date:'2026-12-16',
    notes:[
      'Eliminated major frame drops and stutters on phones at Light and Balanced settings: de-stacked tile builds, shadow redraws, water reflections, and AI tram spawns from heavy traffic-tick frames, pre-warmed and livery-pooled low-detail AI trams, and time-budgeted distant skyline streaming.',
      'Tuned mobile Balanced mode to render directly to the antialiased canvas with 1024×1024 shadows and tighter mobile tile distances instead of running desktop 4× MSAA HalfFloat post-processing.'
    ]
  },
  {
    version:'1.11.3',
    date:'2026-12-16',
    notes:[
      'Cut frame times by 30%+ across Light and High graphics settings on desktop and mobile: batched distant tree canopies into macro-cells, froze static scene matrices, added behind-camera AI tram culling and distant pose pacing, paced shadow and water reflection updates, and trimmed per-frame stop-board and street-life CPU work.',
      'Upgraded Light mode visuals at zero frame-time cost with sunlit asphalt and cobblestone sheen, wet-puddle grazing sky reflections, and warmer road stone tones.',
      'Included the recent startup speedups, High-tier cloud shadows, screen-space contact shadows, animated rain puddles, and smoother curved road edges.'
    ]
  },
  {
    version:'1.11.2',
    date:'2026-12-16',
    notes:[
      'Removed the dashed outline squares around water and missing terrain on the city map. The soft fade at the map edges stays.'
    ]
  },
  {
    version:'1.11.1',
    date:'2026-12-16',
    notes:[
      'The end-of-line scorecard now shows your grade, stops served, hard brakes, overspeed and wheel slip.',
      'Its continue button names the next duty at the terminus: round the loop, a new line number, or a change of cab and direction.'
    ]
  },
  {
    version:'1.11.0',
    date:'2026-12-16',
    notes:[
      'Drive mode now tracks your shift silently and shows a concise smoothness and stops-served summary when you reach the terminus.',
      'Seasonal rail adhesion changes braking and traction in rain, wet autumn leaves and winter snow, with wheel-slip feedback and dynamic seasonal wind for trees, waves and precipitation.',
      'Trams cast warm headlight pools ahead and ruby brake-light pools behind on night and wet streets, while distant glass facades shimmer less in motion.',
      'Fixed a two-tram opposing crossing deadlock verified by the formal traffic protocol checker.'
    ]
  },
  {
    version:'1.10.1',
    date:'2026-12-16',
    notes:[
      'Broke mutual courtesy-yield deadlocks in road traffic so opposing cyclists and mixed junctions clear without stalling.'
    ]
  },
  {
    version:'1.10.0',
    date:'2026-12-16',
    notes:[
      'Drive the M300 manually without automatic stops at intermediate platforms, using the same driving keys and minimal HUD as the trams, from a redesigned cab desk. You can now save and resume Metro sessions.',
      'Rebuilt Helsinki with 1-metre terrain detail, HSY 2024 land cover, nine seasonal tree species, maritime marks, red bridge cycleway aprons, smoother curved roads and organic natural edges, plus hundreds of newly grounded buildings and closed path gaps.',
      'Upgraded High graphics with wet-street and cobble specular highlights, 3D parallax building interiors, standing-seam metal roofs, softer shadows, Baltic aerial depth and faster rendering with lower flora memory.',
      'Added three new soundtrack pieces for rain, winter frost and evening harbour moods, and calibrated street and cyclist traffic demand from Helsinki volume data.'
    ]
  },
  {
    version:'1.9.0',
    date:'2026-12-15',
    notes:[
      'Explore station-specific metro ticket halls, redesigned street entrances and wider escalator banks. At Sörnäinen, the two platforms have their own yellow-lined tunnels.',
      'Find more neighbourhood scenes around Helsinki and Espoo, with new spoken lines. The original score and recorded stop calls are bundled.',
      'Trams can now clear specific traffic jams in Eira, the city centre and on Line 8. Cyclists can clear the Leppävaara bottleneck. Line 9 remains in Beta.'
    ]
  },
  {
    version:'1.8.4',
    date:'2026-12-15',
    notes:[
      'In Drive mode, you can now open the tram doors when stopped within 10 metres of the platform marker, up from 6.5 metres. The doors still open on the platform side.'
    ]
  },
  {
    version:'1.8.3',
    date:'2026-12-15',
    notes:[
      'New journeys use the current Helsinki time by default. Scheduled rides show the next departure when service is quiet. Continue keeps the saved time.'
    ]
  },
  {
    version:'1.8.2',
    date:'2026-12-15',
    notes:[
      'Tram-window reflections change more smoothly as the camera moves.',
      'Trams and road traffic leave more room to clear turns and crossings. Starting a ride between stops also avoids a backward jump.',
      'Line 9 stays in Beta while longer road queues are still being checked.'
    ]
  },
  {
    version:'1.8.1',
    date:'2026-12-15',
    notes:[
      'Trams and road traffic share tight turns and crossings more smoothly. Line 9 remains in Beta while some road queues can still get stuck.'
    ]
  },
  {
    version:'1.8.0',
    date:'2026-12-15',
    notes:[
      'Pick M1 or M2 alongside the trams on the map. The Metro Beta now runs between Koivusaari and Kulosaari, with ten stations including Lauttasaari.',
      'Walk through any of the 21 street entrances and keep right to ride the escalator. Follow the signs back to the street or press E to skip the walk.',
      'Look for the new coastline and bridge markings. Line numbers stay in place as you zoom, and the map shows just the stretch you can ride.',
      'Read speed and limits on the M300 desk with fewer controls covering the view. Platform signs fit their stripes, and station beams and columns flicker less.',
      'Listen for new Finnish and Swedish stop announcements and voices around the city.'
    ]
  },
  {
    version:'1.7.0',
    date:'2026-12-15',
    notes:[
      'Cross the water to Kulosaari / Brändö on the orange M300. Watch the light change as the train goes under the road and pulls up beside the covered island platform.',
      'At Kalasatama, press T to wait for the next train on your side. Choose Other platform or press R to cross by the concourse and head back.',
      'Find all 18 metro entrances on the map. Street names help you tell the two Kalasatama A doors apart and find your way around Kurvi.'
    ]
  },
  {
    version:'1.6.0',
    date:'2026-12-15',
    notes:[
      'Ride two more stops east. The M300 leaves the tunnel after Sörnäinen and climbs into daylight on the way to Kalasatama.',
      'Step off on the right at Kalasatama. Choose Change platforms or press T for the train back. The two street exits lead to opposite sides of the station.',
      'Find the five red M entrances around Kurvi. Watch for the Arena theatre in Hakaniemi and the Kansa tower on Hämeentie.',
      'Hear Sörnäinen and Kalasatama announced in Finnish and Swedish.',
      'On High, passing tunnel lights play across the seats and windows. Stepping off at a train door now leaves you facing the train.'
    ]
  },
  {
    version:'1.5.0',
    date:'2026-12-15',
    notes:[
      'Take the Helsinki Metro from Ruoholahti to Hakaniemi. Pick a window seat on an orange M300 or take the controls and drive through five stations.',
      'Choose an M on the city map. Ten entrances connect the street to the platforms. Check a departure board, listen for a busker or watch passengers step out before you board.',
      'Hear the next station in Finnish and Swedish. Adjust speech and captions in Sound settings.',
      'Lines 5, 5T, 7 and 8 have graduated from Beta. Line 9 still has traffic delays on some trips.',
      'Look for more hillside windows, steadier façades in Nihti and Pasila, and solid walls at Olympia Terminal. The game now releases street signs as you travel to keep long journeys running.'
    ]
  },
  {
    version:'1.4.0',
    date:'2026-12-15',
    notes:[
      'Take line 15 from Itäkeskus to Keilaniemi. Ride through the rock at Patterimäki, change ends at the coast or get off and explore the Aalto campus.',
      'Drive the shorter green and yellow Artic X34 on city streets. Look for the longer X54 on lines 4 and 5 as well as 12 and 15.',
      'Hear the next stop in Finnish and Swedish. Nearby performers speak Finnish, English or Swedish with English captions. Change speech and captions in Sound settings.',
      'Visit the same stop twice and you may catch a different performance. Explore 25 more street scenes across Helsinki and Espoo.',
      'Turn and stop more smoothly on foot. The city map now shows where you can walk, including the edges of the new districts.',
      'Line 11 and 13 trams take turns at Maistraatintori. Look for the new destination before staying aboard.',
      'Cars check for room beyond the tracks before entering a crossing. A tram waiting behind a vehicle no longer creeps through it after 30 seconds.',
      'Look for clearer reflections, softer tree transitions and more windows above the hillside. The game also releases distant rail and bridge models as you travel.'
    ]
  },
  {
    version:'1.3.1',
    date:'2026-12-15',
    notes:[
      'The game uses less memory when you start a journey. Closing the map also frees up space for the city.',
      'Share the game link to send a postcard of line 12 on the Helsinki waterfront.'
    ]
  },
  {
    version:'1.3.0',
    date:'2026-12-15',
    notes:[
      'Ride smoother curves on 5T, 7, 8 and 9, including the turns at Kampintori.',
      'Listen for four new pieces. Two opening themes take turns, and new music joins daytime and evening journeys.',
      'Look for eight new neighbourhood surprises. Watch for a lighthouse at Vyökatu, an otter at Saukonkatu and a pocket solar system at Kumpulan kampus.',
      'Explore six more stairways on foot. Hundreds of buildings now meet the ground more closely, including on side streets away from the tram.'
    ]
  },
  {
    version:'1.2.0',
    date:'2026-12-15',
    notes:[
      'Plan a new ride from Pause. Cancel to stay on your current tram. In Settings, choose Light, Dark or System to follow your device.',
      'Look for 21 new encounters. Choose winter for the Stockmann Christmas window and follow the lights of Lux Helsinki after 16:00. Try Simonkatu at different times of day.',
      'Walk the steps by Messukeskus, cross the glass walkways at Tripla and look for the Arabia factory chimney or the copper roof of Laajasalo Church.',
      'More windows follow the shape of the building. Stone paving, daylight and trees have more depth on High. The Valmet gangway and several landmarks flicker less.',
      'Watch three live views of Kruunuvuorensilta from the title screen and look for two new Helsinki prints while a journey loads.'
    ]
  },
  {
    version:'1.1.0',
    date:'2026-12-15',
    notes:[
      'Ride line 12 to Yliskylä for a closer look at Saari shopping centre and the glazed balconies along Koirasaarentie. On Mannerheimintie, look for the National Museum tower.',
      'Follow both cycle lanes across Gunillankallio. The path at Olympia now meets the waterfront pavement, and more gardens and woods appear between buildings.',
      'The Valmet dashboard, station clock and Cathedral steps flicker less as you move.',
      'Open What’s new on the title screen to read the release history.'
    ]
  },
  {
    version:'1.0.0',
    date:'2026-12-14',
    notes:[
      'Explore lines 1 to 13 across Helsinki. On weekends, catch 1T or 5T at West Terminal 2.',
      'Take the wheel of a Valmet or an Artic X54. In the passenger carriage, walk the aisle and choose a window seat.',
      'Step off at a stop and explore on foot. Open the city map to find your next tram or return to a saved journey with Continue.',
      'Try line 12 at sunset for a view across the bay. Bird mode pauses the journey while you fly over the city.'
    ]
  }
]
