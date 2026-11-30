#!/usr/bin/env python3
# tbuydrag: Akrix Job — BUYDRAG (30.11.2026): перетаскивание строк закупки за ⠿ (палец/мышь) — порядок, новая группа, «Отложено» внизу; запись buyOrder и перечитка.
import sys, pathlib, re, json
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ROOT / 'index.html').resolve()
src = (ROOT / 'test' / 'ttakew.py').read_text(encoding='utf-8'); res = []
def ck(n, c, d=''): res.append(bool(c)); print(('OK   ' if c else 'FAIL ') + n, '' if c else d)
GS = (ROOT / 'server/Code.gs').read_text(encoding='utf-8')
exec(src[src.index('SRC = '):src.index('with sync_playwright() as p:')])
INIT = INIT.replace("REQ.length = 0; })();", """const B = BOOK.s['Закупка']; ['Петли 110', 'Ножки 30-50', 'Уайт Спирит', 'Рулон тряпок'].forEach((n, i) => B.appendRow(['2026-11-2' + i + ' 09:00', 's1', '', n, '1 шт', 'нужно', '', 's1'])); REQ.length = 0; })();""")
names = lambda pg: pg.locator('.btab tbody').first.locator('tr[data-brow] td.bn b').all_inner_texts()
def drag(pg, src, dst, below=True):
    h = pg.locator('.btab tr[data-brow]', has_text=src).locator('.bhd').bounding_box()
    t = pg.locator('.btab tr', has_text=dst).first.bounding_box()
    pg.mouse.move(h['x'] + 5, h['y'] + 5); pg.mouse.down(); pg.mouse.move(h['x'] + 5, h['y'] + 30, steps=4)
    pg.mouse.move(t['x'] + 60, t['y'] + (t['height'] * (0.8 if below else 0.2)), steps=6); pg.mouse.up(); pg.wait_for_timeout(700)
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 412, 'height': 900}); ctx.add_init_script(INIT); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); E = pg.evaluate
    pg.goto(PAGE.as_uri() + '?key=' + 'a' * 48); pg.wait_for_timeout(1500)
    E("() => { S.role = 'boss'; S.tab = 'buy'; render(); }"); pg.wait_for_timeout(300)
    n0 = names(pg)
    ck('у руководителя ⠿ у каждой строки и группа «Отложено» внизу', pg.locator('.bhd').count() == 4 and pg.locator('.bgh.later').count() == 1, n0)
    drag(pg, n0[-1], n0[0], below=False)
    n1 = names(pg)
    ck('перетащил последнюю наверх → порядок изменился, ушёл buyOrder', n1[0] == n0[-1] and E("() => REQ.some(q => q.action === 'buyOrder')"), [n0, n1])
    drag(pg, 'Уайт Спирит', 'Отложено')
    ck('«Уайт Спирит» → в «Отложено» (внизу)', names(pg)[-1] == 'Уайт Спирит' and E("() => BUY.find(x => x.name === 'Уайт Спирит').grp") == 'Отложено')
    pg.click('[data-act=buyGIn]'); pg.fill('#bg-n', 'Фурнитура'); pg.click('[data-act=buyGAdd]'); pg.wait_for_timeout(200)
    drag(pg, 'Петли 110', 'Фурнитура')
    ck('новая группа «Фурнитура», «Петли 110» в ней', E("() => BUY.find(x => x.name === 'Петли 110').grp") == 'Фурнитура' and pg.locator('.bgh[data-bgrp="Фурнитура"]').count() == 1)
    gs = E("() => BOOK.s['Закупка'].d.slice(1).map(r => r[3] + '|' + (r[8] || '') + '|' + (r[9] || ''))")
    ck('сервер: колонки «группа · порядок» записаны', any(x.startswith('Уайт Спирит|Отложено|') for x in gs) and any(x.startswith('Петли 110|Фурнитура|') for x in gs), gs)
    E("() => { S.buyOrd = null; S.buyNewG = null; reload(); }"); pg.wait_for_timeout(1500)
    ck('после перечитки: группы и порядок сохранились', names(pg)[-1] == 'Уайт Спирит' and pg.locator('.bgh[data-bgrp="Фурнитура"]').count() == 1, names(pg))
    pg.screenshot(path='/tmp/buydrag.png')
    E("() => { IS_BOSS = false; S.role = 'emp'; render(); }"); pg.wait_for_timeout(200)
    ck('у сотрудника ⠿ нет', pg.locator('.bhd').count() == 0)
    ck('без ошибок', not errs, errs[:3])
    b.close()
print('ИТОГ', sum(res), '/', len(res)); sys.exit(0 if all(res) else 1)
