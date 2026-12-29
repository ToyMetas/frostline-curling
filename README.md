# FROSTLINE — Aurora Curling Club

![make.fun bounty](https://make.fun/badge/best-curling-game-20261228-2125.svg)
![live rank](https://make.fun/badge/best-curling-game-20261228-2125/ToyMetas/frostline-curling/rank.svg)
![live reward](https://make.fun/badge/best-curling-game-20261228-2125/ToyMetas/frostline-curling/reward.svg)

A complete curling game under the northern lights, built for make.fun's
[Make the best curling game](https://make.fun/bounty/best-curling-game-20261228-2125)
bounty. You skip the Ember club against the
Glacier CPU skip on a floodlit polar-night sheet, seen from directly above:
the whole sheet, the house, both teams' stones, the brush trail, and the
end, hammer and score are always on screen.

## Play

Open `game/index.html` in a desktop browser — no build step, no network,
no assets to load. Everything (ice, aurora, granite, sound) is drawn and
synthesised in code.

- **Aim** with the mouse; the dotted line is the curl your stone will take,
  with a ghost stone where that weight comes to rest.
- **Weight**: hold mouse or Space to charge, release to deliver. The meter
  is marked Guard / Draw / Takeout from the same friction maths the physics
  uses, so the weight you pick is the shot you get.
- **Turn**: Q/E flips the handle; the stone curls the other way.
- **Sweep**: while the stone slides, hold mouse or Space and brush just
  ahead of it. Hard sweeping makes it run farther and straighter, leaves a
  visible brush trail, and polishes a lane that stays quicker all end.
- **Shot calls**: keys 1–4 (Draw, Guard, Takeout, Freeze) set line and
  weight; fine-aim from there. Z zooms the house, M sound, H help,
  P pause, R new match.

## The match

2, 4, 6 or 8 ends, 8 stones per team per end, hammer to last stone.
Real rules are in: free guard zone protection early in the end (a removed
guard is restored and the delivered stone taken away), hog-line removal,
only the closest team counts, scoring gives up the hammer, a blank end
keeps it, and a tied match goes to an extra end. The Glacier skip reads
the house — centre guards without hammer, guards over counting stones,
takeouts when you count, draws around cover — with aim and weight error
by difficulty (Friendly / Club / Champion).

## Source layout

- `game/src/config.js` — sheet geometry, teams, ice tuning, shot calls
- `game/src/physics.js` — friction, curl, sweeping, collisions, path prediction
- `game/src/rules.js` — house, guard zone, scoring, hammer, violations
- `game/src/ai.js` — the Glacier skip's shot selection and delivery solving
- `game/src/render.js` — aurora rink, ice, stones, brush, panels
- `game/src/audio.js` — WebAudio granite, brushes, rumble and chimes
- `game/src/shots.js` — frozen screenshot scenes (`?shot=cover|aim|takeout|score`)
- `game/src/main.js` — match controller, input, HUD
- `main.ts` — hands the entry in (copies `game/` + `screenshots/`, writes the dossier)
- `vendor/makefun-game.ts` — make.fun kit library, copied unchanged

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

MIT licensed; all art, names and sounds are original.
