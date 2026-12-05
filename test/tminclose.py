#!/usr/bin/env python3
# tminclose: Akrix Job — MINCLOSE (05.12.2026): в Telegram свернули (deactivated) — копия закрывается (TG.close), свёрнутые не копятся.
import sys, pathlib, json, re
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent; PAGE = ROOT / 'index.html'; res = []
def ck(n, c, d=''): res.append(bool(c)); print(('OK   ' if c else 'FAIL ') + n, '' if c else d)
GS = (ROOT / 'server/Code.gs').read_text(encoding='utf-8'); SRC = (ROOT / 'test' / 'tjob_reg.py').read_text(encoding='utf-8')
INIT = re.search(r'INIT = r"""(.*?)""" % json\.dumps\(GS\)', SRC, re.S).group(1) % json.dumps(GS)
TGS = """window.Telegram = { WebApp: { initData: 'x', initDataUnsafe: {}, version: '8.0', isVersionAtLeast: () => true, ready(){}, expand(){}, setHeaderColor(){}, onEvent(n, f){ (this.ev[n] = this.ev[n] || []).push(f); }, offEvent(){}, ev: {}, closed: 0, close(){ this.closed++; },
  BackButton: { show(){}, hide(){}, onClick(){}, offClick(){} }, MainButton: { show(){}, hide(){}, onClick(){}, offClick(){}, setText(){} }, HapticFeedback: { impactOccurred(){}, notificationOccurred(){}, selectionChanged(){} }, themeParams: {}, colorScheme: 'light' } };"""
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 412, 'height': 800}); ctx.add_init_script(INIT); ctx.add_init_script(TGS); pg = ctx.new_page(); errs = []; pg.route('**/telegram-web-app.js', lambda r: r.fulfill(body='', content_type='text/javascript'))
    pg.on('pageerror', lambda e: errs.append(str(e))); E = pg.evaluate
    pg.goto(PAGE.as_uri() + '?key=' + 'a' * 48); pg.wait_for_timeout(1500)
    ck('подписка на deactivated есть', E("() => (Telegram.WebApp.ev.deactivated || []).length") >= 1)
    E("() => Telegram.WebApp.ev.deactivated.forEach(f => f())")
    ck('свернули → TG.close()', E("() => Telegram.WebApp.closed") >= 1)
    ck('без ошибок', not errs, errs[:3]); b.close()
print('ИТОГ', sum(res), '/', len(res)); sys.exit(0 if all(res) else 1)
