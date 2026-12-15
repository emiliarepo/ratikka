type Release = {
  version:string
  date:string
  notes:readonly [string,...string[]]
}

export const releases:readonly [Release,...Release[]]=[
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
