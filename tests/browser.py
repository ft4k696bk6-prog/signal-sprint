"""Offline browser QA. Requires Python Playwright and a local Chromium executable."""
from playwright.sync_api import sync_playwright
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
import functools, threading,shutil,os,sys
base=Path(__file__).resolve().parents[1]
class Static(SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Static,directory=str(base)))
threading.Thread(target=server.serve_forever,daemon=True).start()
url='http://127.0.0.1:%s/index.html'%server.server_port
capture=os.environ.get('CAPTURE')
def snap(p,name):
    if capture:p.screenshot(path=str(Path(capture)/(name+'.png')),animations='disabled')
def fits(p):
    data=p.evaluate('''() => [document.documentElement.scrollWidth,innerWidth,document.documentElement.scrollHeight,innerHeight]''')
    assert data[0]<=data[1]+1 and data[2]<=data[3]+1, data
with sync_playwright() as pw:
    path=os.getenv('CHROME_BIN') or shutil.which('google-chrome') or shutil.which('chromium')
    b=pw.chromium.launch(executable_path=path,headless=True)
    for w,h in [(1366,768),(390,844),(360,740),(320,568),(768,1024),(844,390),(640,360),(430,932),(1280,720)]:
        c=b.new_context(viewport={'width':w,'height':h},has_touch=True)
        p=c.new_page();p.set_default_timeout(2500);errors=[]
        p.on('pageerror',lambda e: errors.append(str(e)))
        p.clock.install();p.goto(url);p.clock.pause_at(p.evaluate('Date.now()+1500'))
        name=str(w)
        snap(p,name+'-start');fits(p)
        wall=c.new_page();wall.goto(url+'?board=1')
        p.locator('#start').tap()
        p.clock.run_for(440);fits(p)
        for _ in range(5):
            n=p.evaluate("document.getElementById('goal').dataset.s")
            p.locator('.tile[data-s="'+n+'"]').tap()
            p.clock.run_for(450)
        assert p.locator('#hits').inner_text()=='5'
        assert p.locator('#goal').get_attribute('data-s')!='0'
        p.locator('.tile[data-s="4"]').first.tap();p.clock.run_for(520)
        assert p.locator('#precision').inner_text()=='83%'
        snap(p,name+'-run');fits(p)
        p.clock.fast_forward(25000);p.clock.run_for(150)
        assert p.locator('#result').is_visible();snap(p,name+'-done');fits(p)
        wall.get_by_text('P0001',exact=True).wait_for();snap(wall,name+'-board')
        p.clock.fast_forward(13000);p.clock.run_for(300);assert p.locator('#intro').is_visible()
        p.keyboard.press('Space');p.clock.run_for(420)
        assert p.locator('#hits').inner_text()=='0';assert not errors,errors
        print(w,h,'PASS');c.close()
    b.close()
server.shutdown()
