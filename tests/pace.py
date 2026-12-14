"""Integration checks for the pace race on an isolated local station."""
from station import Static, partial, ThreadingHTTPServer, BASE, threading, CHROME, sync_playwright
import os
from pathlib import Path
import re
def run(browser, url, w, h):
    c=browser.new_context(viewport={"width":w,"height":h},has_touch=True)
    p=c.new_page()
    p.set_default_timeout(4300)
    p.clock.install(time="2026-12-14T11:00:00Z")
    p.goto(url)
    p.clock.pause_at("2026-12-14T11:00:02Z")
    wall=c.new_page()
    wall.set_default_timeout(4300)
    wall.goto(url+'?board=1')
    p.keyboard.press('Space')
    assert not p.locator('#race').is_visible()
    for i in range(4):
        p.clock.fast_forward(700)
        key=p.evaluate("document.querySelector('.tile[data-s=\"'+document.querySelector('#goal').dataset.s+'\"] .key').textContent")
        p.keyboard.press(key)
        assert p.locator('#charge .lit').count()==(i+1)%4
        assert p.locator('#label').text_content()==('Last' if i==2 else 'Match')
    p.clock.fast_forward(24000)
    wall.get_by_text("P0001",exact=True).wait_for()
    # Fill the lower ranks with synthetic rows to check the monitor layout at capacity.
    p.evaluate("""() => {
      const k='signal.sprint.1', row=JSON.parse(localStorage[k])[0];
      localStorage[k]=JSON.stringify([row,...Array.from({length:9},(_,i)=>({...row,id:'P00'+(10+i),score:1+i}))]);
    }""")
    p.clock.fast_forward(750)
    p.keyboard.press('Space')
    assert p.locator('#gap').text_content()=='Level'
    p.clock.fast_forward(701)
    assert 'behind' in p.locator('#gap').text_content()
    wall.get_by_text(re.compile(r'behind vs P0001')).wait_for()
    p.evaluate("""() => document.querySelector('.tile[data-s="0"]').click()""")
    p.clock.fast_forward(250)
    p.evaluate("""() => document.querySelector('.tile[data-s="0"]').click()""")
    assert 'ahead' in p.locator('#gap').text_content()
    p.clock.fast_forward(207)
    wall.get_by_text(re.compile(r'ahead vs P0001')).wait_for()
    assert wall.locator('#scores .row').count()==10
    for target,label in [(p,'race'),(wall,'full')]:
        size=target.evaluate('''() => [document.documentElement.scrollWidth,document.documentElement.scrollHeight]''')
        if os.getenv('CAPTURE'):
            target.screenshot(path=str(Path(os.getenv('CAPTURE'))/f'{w}-{label}.png'))
        assert size[0]<=w+1,(w,h,size,label)
        if label=='race' or w>=1200:
            assert size[1]<=h+1,(w,h,size,label)
    p.clock.fast_forward(24999)
    wall.locator('#live').wait_for(state='hidden')
    assert p.locator('#result').is_visible()
    c.close()
    print('PASS',w,h,'pace, switch, broadcast, full board, round end')
if __name__=='__main__':
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Static,directory=str(BASE))) as server:
        threading.Thread(target=server.serve_forever,daemon=True).start()
        try:
            with sync_playwright() as pw:
                b=pw.chromium.launch(executable_path=CHROME,headless=True)
                for w,h in [(1280,720),(1366,768),(1920,1080),(390,844),(320,568),(640,360),(844,390),(768,1024),(360,740),(430,932)]:
                    run(b,'http://127.0.0.1:%s/index.html'%server.server_port,w,h)
                b.close()
        finally:server.shutdown()
