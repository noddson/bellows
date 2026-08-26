# Bellows

Bellows is a local-first, browser-only practice coach for a McNeela Wren 30-button C/G Anglo concertina. It turns ABC melody notation into Coover-inspired button cues, shows push/draw direction on a top-down concertina, and compares live microphone pitch against the tune.

Try the public browser build at [noddson.github.io/bellows](https://noddson.github.io/bellows/). Tune data, microphone audio, and optional camera video remain in the browser and are not sent to an application server.

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Microphone and camera access work on localhost and remain on the device.

## Included prototype features

- Built-in lessons for The Kesh Jig, Morrison's Jig, Drowsy Maggie, Cooley's Reel, The Swallowtail Jig, and Becalmed, including G major, E Dorian, A Dorian, rests, accidentals, and tied-note timing
- ABC text and `.abc` file import with live notation preview and links to ABCnotation.com and The Session for finding additional tunes
- Wheatstone/Lachenal fingering map for the McNeela Wren's 30 sounding buttons
- Explicit right-thumb air/bellows button and bellows-reset coaching
- Coover-inspired hand, button, push, and draw tablature
- Collision-free, hand-aligned falling-note practice cues, phrase looping, adjustable tempo, repeated-note emphasis, and full-tune or phrase playback synchronized with the button and bellows display
- Browser-synthesized reference audio generated with the Web Audio API; playback requires no downloaded recording or remote audio service
- Local microphone pitch detection, timing feedback, scoring, and note heat maps
- Optional local camera view behind the expected button overlay
- Browser `localStorage` tune library; no accounts, uploads, database, or application server

## Open-source browser libraries

- [abcjs](https://github.com/paulrosen/abcjs) renders and parses ABC music notation (MIT)
- [Pitchy](https://github.com/ianprime0509/pitchy) performs real-time pitch detection with the McLeod Pitch Method (0BSD)

The current fingering selector is deterministic and auditable. It chooses among duplicate notes by preferring the right hand for melody range, the G row for G-major tunes, small button movements, and fewer unnecessary bellows changes. It is a learning aid, not a claim that there is only one valid Irish fingering.
