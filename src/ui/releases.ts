type Release = {
  version:string
  date:string
  notes:readonly [string,...string[]]
}

export const releases:readonly [Release,...Release[]]=[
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
