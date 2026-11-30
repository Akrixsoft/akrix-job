#!/usr/bin/env python3
# tkeep2: Akrix Job — KEEP2 (30.11.2026): введённое в поля не сбрасывается перерисовкой и обновлением сборки; после «Добавить» поля очищаются.
import sys, pathlib, re, json
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ROOT / 'index.html').resolve()
src = (ROOT / 'test' / 'ttakew.py').read_text(encoding='utf-8'); res = []
def ck(n, c, d=''): res.append(bool(c)); print(('OK   ' if c else 'FAIL ') + n, '' if c else d)
GS = (ROOT / 'server/Code.gs').read_text(encoding='utf-8')
exec(src[src.index('SRC = '):src.index('with sync_playwright() as p:')])
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 412, 'height': 900}); ctx.add_init_script(INIT); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); E = pg.evaluate
    pg.goto(PAGE.as_uri() + '?key=' + 'a' * 48); pg.wait_for_timeout(1500)
    E("() => { S.role = 'boss'; S.tab = 'buy'; render(); }"); pg.wait_for_timeout(300)
    pg.fill('#buy-n', 'Петли 110'); pg.fill('#buy-q', '100')
    E("() => render()"); pg.wait_for_timeout(200)
    ck('перерисовка (синхронизация) не сбрасывает «что» и «кол.»', pg.input_value('#buy-n') == 'Петли 110' and pg.input_value('#buy-q') == '100')
    E("() => { sessionStorage.setItem('akxRestore', JSON.stringify({role: S.role, tab: S.tab, keep: formKeep()})); }")
    pg.reload(); pg.wait_for_timeout(1500)
    ck('обновление сборки (перезагрузка): вкладка и поля вернулись', E("() => S.tab") == 'buy' and pg.locator('#buy-n').count() == 1 and pg.input_value('#buy-n') == 'Петли 110', [E("() => S.tab"), pg.locator('#buy-n').count() and pg.input_value('#buy-n')])
    pg.click('[data-act=buyAdd]'); pg.wait_for_timeout(1000)
    ck('«Добавить» → позиция в списке, поля пустые и не возвращаются', 'Петли 110' in pg.inner_text('#buy-list') and pg.input_value('#buy-n') == '' and pg.input_value('#buy-q') == '')
    ck('без ошибок', not errs, errs[:3])
    b.close()
print('ИТОГ', sum(res), '/', len(res)); sys.exit(0 if all(res) else 1)
