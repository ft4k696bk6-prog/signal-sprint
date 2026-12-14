"""Repeat-play regression checks. Run with Python Playwright and local Chromium.

Only the build on loopback is served. Playwright's virtual clock skips idle
time. These are scripted functional checks, not a physical booth load test.
"""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import re
import shutil
import threading

from playwright.sync_api import sync_playwright


class Static(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


BASE = Path(__file__).resolve().parents[1]
CHROME = os.getenv("CHROME_BIN") or shutil.which("google-chrome") or shutil.which("chromium")
STATE = """() => {
    const txt = id => document.getElementById(id).textContent;
    const visible = id => !!document.getElementById(id).getClientRects().length;
    return {
        phase: ['intro','running','result'].filter(visible).join(','),
        points: txt('points'), hits: txt('hits'), combo: txt('combo'),
        accuracy: txt('precision'), time: txt('time'), best: txt('best'),
        player: txt('number'), score: txt('final'), median: txt('speed'),
        sound: document.getElementById('sound').getAttribute('aria-pressed'),
        pads: document.querySelectorAll('#tiles .tile').length,
        active: document.querySelectorAll('#tiles .tile:enabled').length,
        feedback: document.querySelectorAll('.feedback').length,
        again: !document.getElementById('again').disabled
    };
}"""

# A pointer burst deliberately targets the correct shape again after each
# reshuffle. Every event in the burst arrives at the same virtual instant.
BURST = """cross => {
    for (let i=0; i<10; i++) {
        const s = cross ? '4' : document.getElementById('goal').dataset.s;
        const pad = document.querySelector('#tiles .tile[data-s="' + s + '"]');
        pad.dispatchEvent(new PointerEvent('pointerdown', {
            bubbles:true, cancelable:true, isPrimary:true, button:0, pointerType:'touch'
        }));
    }
}"""


def assert_clean(state, phase):
    assert state["phase"] == phase, state
    assert (state["points"], state["hits"], state["combo"]) == ("0", "0", "×0"), state
    assert state["accuracy"] == "—" and state["time"] == "25.0s", state
    assert state["pads"] == 9 and state["active"] == (9 if phase == "running" else 1), state
    assert state["feedback"] == 0, state


def exercise(browser, url, *, blocked, rounds):
    context = browser.new_context(viewport={"width": 390, "height": 844},
                                  has_touch=True, timezone_id="UTC",
                                  reduced_motion="reduce" if blocked else "no-preference")
    # Keep both the test and the game independent of any outside service.
    context.route("**/*", lambda route: route.continue_()
                  if route.request.url.startswith(url.rsplit("/", 1)[0] + "/") else route.abort())
    if blocked:
        context.add_init_script("""Object.defineProperty(window, 'localStorage', {
            get() { throw new DOMException('Storage disabled for test', 'SecurityError'); }
        })""")
    errors = []
    page = context.new_page()
    page.set_default_timeout(3000)
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.clock.install(time="2026-12-14T11:00:00Z")
    page.goto(url)
    page.clock.pause_at("2026-12-14T11:00:02Z")
    assert_clean(page.evaluate(STATE), "intro")
    if blocked:
        page.locator("#sound").tap()
        assert page.evaluate(STATE)["sound"] == "true"

    seen = set()
    for i in range(rounds):
        if i == 0:
            # Space on a focused sound toggle should only toggle sound.
            page.locator("#start").tap()
        elif i % 2 == 0:
            page.keyboard.press("Space")
        else:
            page.locator("#again").tap()
        state = page.evaluate(STATE)
        assert_clean(state, "running")
        assert state["sound"] == ("true" if blocked else "false"), state

        # On every fifth round the player walks away without touching a tile.
        # On all other rounds leave after a short burst of activity.
        abandoned = i % 5 == 0
        if not abandoned:
            page.evaluate(BURST, False)
            assert page.evaluate(STATE)["hits"] == "0"
            page.clock.fast_forward(200)
            page.evaluate(BURST, False)
            state = page.evaluate(STATE)
            assert state["hits"] == "1" and state["accuracy"] == "100%", state
            page.clock.fast_forward(210)
            page.evaluate(BURST, True)
            state = page.evaluate(STATE)
            assert state["combo"] == "×0" and state["accuracy"] == "50%", state
            page.clock.fast_forward(310)
            page.evaluate(BURST, False)
            assert page.evaluate(STATE)["hits"] == "1"
            page.clock.fast_forward(30)
            page.evaluate(BURST, False)
            state = page.evaluate(STATE)
            assert state["hits"] == "2" and state["accuracy"] == "67%", state
        expected = page.evaluate(STATE)["points"]
        page.clock.fast_forward(25000)
        page.clock.run_for(50)
        state = page.evaluate(STATE)
        assert state["phase"] == "result" and state["score"] == expected, state
        assert state["active"] == 0 and state["feedback"] == 0, state
        assert not state["again"], state
        if abandoned:
            assert state["score"] == "0" and state["median"] == "—", state
        else:
            player = re.search(r'P\d{4,}', state["player"])[0]
            assert player not in seen, state
            seen.add(player)
            assert int(expected.replace(",", "")) > 0
        page.keyboard.press("Space")
        assert page.evaluate(STATE)["phase"] == "result"
        if i % 2 == 0 and i + 1 < rounds:
            page.clock.fast_forward(800)
            assert page.evaluate(STATE)["again"]
        else:
            page.clock.fast_forward(13000)
            state = page.evaluate(STATE)
            assert_clean(state, "intro")
            assert re.search(r'P\d{4,}', state["best"]), state
        assert not errors, (i, errors)

    if not blocked:
        page.goto(url + "?board=1")
        rows = page.locator("#scores .row").all_inner_texts()
        assert len(rows) == 10, rows
        players = [re.search(r'P\d{4,}', row)[0] for row in rows]
        assert len(set(players)) == 10 and set(players) <= seen, rows
        assert not errors, errors
    else:
        page.reload()
        state = page.evaluate(STATE)
        assert_clean(state, "intro")
        assert not re.search(r'P\d{4,}', state["best"]), state
        assert not errors, errors
    context.close()
    print(f"PASS {rounds} rounds, {rounds-len(seen)} idle, "
          f"storage {'blocked, reduced motion' if blocked else 'enabled, top ten checked'}")


def main():
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Static, directory=str(BASE))) as server:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        url = f"http://127.0.0.1:{server.server_port}/index.html"
        try:
            with sync_playwright() as pw:
                browser = pw.chromium.launch(executable_path=CHROME, headless=True)
                exercise(browser, url, blocked=False, rounds=64)
                exercise(browser, url, blocked=True, rounds=8)
                browser.close()
        finally:
            server.shutdown()


if __name__ == "__main__":
    main()
