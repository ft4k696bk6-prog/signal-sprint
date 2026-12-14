# Signal Sprint

[Play the game](https://signal-sprint-bernecki-26.kacper-bernecki.chatgpt.site) · [Open the spectator display](https://signal-sprint-bernecki-26.kacper-bernecki.chatgpt.site/?board=1)

A single-station, 25-second reaction game with an optional spectator display. The player searches for one matching shape, avoids traps and races the pace of the day’s leader. No login, network service, tracking or external artwork is required.

## Try it

Open index.html in a modern browser for a single screen. Select Start round, press Space or tap the highlighted tile. Use a mouse, touch or keys 1–9 from top left to bottom right. The sample switches after four hits. The bars underneath Match count hits toward that change. Last means one more hit will change the target. Each new matching tile is in a different position. The result screen clears in 12 seconds, or use Next player after the half-second input guard.

For two displays, open a terminal in the Game directory and run the following command.

```sh
python3 -m http.server 8080 --bind 127.0.0.1
```

Open http://127.0.0.1:8080/ and use Leaderboard to open a second tab. Move that tab to the other monitor. Both tabs need the same computer, browser profile and origin. Allow the station to use local storage. Keep the play window visible. A file URL or a privacy-restricted preview may isolate storage. When browser storage is blocked, the play tab can keep scores in memory for its lifetime. BroadcastChannel is needed for the live spectator feed. The ranking still works without it if both tabs share storage. Use one active play tab per station. The game is for casual play, with no central authority over scores.

## Scoring and pace

A hit gives 100 points, plus up to 100 for speed and up to 100 for consecutive hits. The first 100 ms of a board are locked. A mistake costs up to 60 points, a red cross up to 120. The score never drops below zero. Both mistakes break the streak and lock further taps for 320 ms. Median response measures elapsed time from a new board to a correct tap, including intervening mistakes. It is device-dependent.

The first positive round creates a reference. Later rounds compare against the score history of the best completed run at round start. A validated list of timestamped scores includes penalties. A missing or malformed trace disables only the comparison. Equal final scores are ranked by lower median response time and then recording order. Daily records use the local date at completion. Local storage contains the latest ranked records, anonymous player serials and score changes, without names. Clear the site data between events.

## Source and verification

Edit src/game.html, src/controller.js or src/engine.js. The Python build embeds scripts into a single HTML file without downloading dependencies. The Node tests require no packages. The optional browser tests require Python Playwright and a local Chromium executable. Set CHROME_BIN if needed. They serve the local directory on loopback using a controlled clock.

```sh
python3 build.py
node --test tests/engine.test.js
python3 tests/browser.py
python3 tests/station.py
python3 tests/pace.py
```

All test inputs are synthetic. Before an event check the actual device, repeat input, backgrounding, sound control, two-screen visibility and the next-player reset. Kacper Bernecki chose the symbol-matching mechanic, the traps and the live race against the daily leader. He used JetBrains WebStorm to debug target switching. OpenAI Codex implemented the game and wrote and ran the automated checks. The browser tests simulate gameplay, including the fourth-hit switch, and verify that the next player starts with a clean score.

## License

[MIT](LICENSE) © 2026 Kacper Bernecki.
