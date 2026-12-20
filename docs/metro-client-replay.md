# Replay metro passenger journeys

Start with a prepared web tree. Its city manifest must list `metro.rc` in
`extras`. Install the matching Finnish and Swedish stop recordings under
`web/audio/speech`. Run each browser separately from the repository root.

```sh
npm ci
for hz in 15 60
do
  nice -n 10 .venv/bin/python qa/metro_client.py --hz "$hz" --out ".local/captures/metro-$hz" desktop phone short
done
nice -n 10 .venv/bin/python qa/metro_client.py --links desktop phone short landscape
nice -n 10 .venv/bin/python qa/metro_client.py --webkit --links --hz 60 phone
nice -n 10 .venv/bin/python qa/metro_speech.py
```

[This replay](../qa/metro_client.py) accepts the three-station route and the five- through twelve-station routes. For Tapiola to Itäkeskus, use the [16-station checks](metro.md#reproduce-the-checks).

Omit `--hz` for normal frame
timing. With a fixed rate each metro frame advances by one requested step.
The Sörnäinen departure runs to the first open doors at Kalasatama with
intermediate draws skipped. The screenshots before and after the trip use
the game renderer. Check that the train opens on the left at Sörnäinen and
on the right at both Kalasatama platforms. Step off. On routes continuing past Kalasatama,
press R to change platforms before pressing T to wait. Board the return train
and step off again. The seven-stop route uses T for the return. The replay inspects the door mesh weights on all
four cars and checks the walking position on each deck.

`--links` positions the walker at each packed landing. It uses the exit
button, checks the street coordinates, then enters on foot with E or touch.
The ten-stop run covers 21 links including Sörnäinen A through E, both
REDI A exits, Kulosaari A and the three western approaches. The first transfer also checks that the saved street journey
resumes at the same place and time after a metro ride.

The speech replay checks each station against the installed index, the MP3
request, the bilingual caption and the Web Audio signal at 15 and 60 Hz.
It also checks muting, pause, driving and a response held across exit.

## Camera regression

On `2671f5d`, the 390 × 844 phone view faced a bench and station sign after
stepping off. After T it looked through the exterior windows while the Board
train button was active. Compare `17-east-deck.png` and `18-west-deck.png`
at the default zoom. On `656dca2` the platform view faces the open doorway.


## Five exits on a phone

Test the complete list of entrances on narrow screens. The shorter trip through REDI misses the shared landing at Sörnäinen. On a 390 px WebKit viewport the walk from Kurvi placed Exit A 35 px off the left edge and the wait button 35 px off the right edge. The exit buttons now form one group. When the group and the train action cannot fit side by side, the action wraps below it and the departure time moves up with the controls. At 320 × 568 all five exits fit on one row with 44 px tap targets.
