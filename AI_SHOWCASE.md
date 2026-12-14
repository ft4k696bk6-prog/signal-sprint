# What happens when you hit a trap just before the target changes?

[Play Signal Sprint](https://signal-sprint-bernecki-26.kacper-bernecki.chatgpt.site) · [Watch 45 seconds of gameplay](https://youtu.be/1whCM0mJck0)

## The fourth hit

I chose a 25-second reaction game for a busy booth. A player has to pick one matching symbol and avoid two red crosses. I used **JetBrains WebStorm** to debug the target switch. The subtlety is that the game tracks two counts. A cross ends the streak, but the player should keep their progress toward the next symbol. If those counts get mixed up, the screen can promise a new target and keep showing the old one.

The [game engine](src/engine.js) switches symbols every fourth correct hit. The [display](src/controller.js) reads that same hit count to light four bars. After three hits the label changes to **Last**. A visitor can see the switch coming even with the sound off.

## A check anyone can repeat

I used OpenAI Codex for the implementation and automated verification. Codex ran this sequence against the local game engine. The timing matters because a penalty temporarily locks input.

| Time from start | Input | Hits | Streak | Score | Target |
| --- | --- | ---: | ---: | ---: | --- |
| 1,500 ms | Three hits spaced 500 ms apart | 3 | 3 | 480 | Original |
| 2,000 ms | Red cross | 3 | 0 | 360 | Original |
| 2,319 ms | Tap during the lock | 3 | 0 | 360 | Original |
| 2,320 ms | First legal hit after the cross | 4 | 1 | 478 | New |

Run this in Node.js from the repository root. The tile positions change randomly and the expected scores stay the same.

```js
const assert = require('node:assert/strict')
const game = require('./src/engine.js')
let state = game.start(0)
const initial = state.target
for (const ms of [500, 1000, 1500, 2000, 2319, 2320]) {
  const tile = ms === 2000 ? state.tiles.indexOf(4) : state.slot
  state = game.tap(state, tile, ms).state
  if (ms < 2320) assert.equal(state.target, initial)
}
assert.deepEqual([state.hits, state.streak, state.score], [4, 1, 478])
assert.notEqual(state.target, initial)
assert.equal(state.trace.length, 5)
```

## Racing a visitor who already left

My second design decision was to let the next visitor race the daily leader as the round unfolds. If the leader hit that cross at two seconds, the next player should see the gap shrink by 120 points right then. Recording only successful taps would hide that opportunity.

Codex implemented a time-stamped score history that includes penalties and skips locked taps. A [test](tests/engine.test.js) compares the replay lookup with a simple scan at every millisecond of a full round. A [browser check](tests/pace.py) follows a lead change on the player and spectator screens across ten viewport sizes.

These automated checks made it possible to repeat a one-millisecond boundary and thousands of randomized boards without asking someone to hit a tile at precisely 2,320 ms. Codex also prepared this write-up and the automated gameplay recording. The results describe local simulations. Physical touch latency at a live event remains unmeasured.
