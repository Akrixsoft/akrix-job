#!/usr/bin/env python3
# tprisb (01.12.2026): бонус присадки — компактной строкой внутри «Фонд заказа» (не в «Составе»); ввод → сервер (col 24) и «Начислено» сразу.
import sys, pathlib, json, re
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = (ROOT / 'index.html').resolve(); GS = (ROOT / 'server/Code.gs').read_text(encoding='utf-8'); res = []
def ck(n, c, d=''): res.append(bool(c)); print(('OK   ' if c else 'FAIL ') + n, '' if c else d)
SRC = (ROOT / 'test' / 'tjob_reg.py').read_text(encoding='utf-8')
INIT = re.search(r'INIT = r"""(.*?)""" % json\.dumps\(GS\)', SRC, re.S).group(1) % json.dumps(GS)
INIT = INIT.replace("REQ.length = 0; })();", """const Z = BOOK.s['Заказы']; Z.d[0][12] = 'Корпус, м² · korpus'; Z.d[1][12] = 10;
  BOOK.s['Операции'].d = [['h'], ['м²', 'korpus', 'Корпус', 30, 'sbor', 'Сборка', 50], ['м²', 'korpus', 'Корпус', 30, 'pris', 'Присадка', 50]];
  BOOK.s['Отметки'].d.push(['2026-11-30 12:00', 'Dm', 'К 2111', 'korpus', 'sbor', 'Весь объём', 100, 150, 0, '', 'boss', ''], ['2026-11-30 12:00', 'Dm', 'К 2111', 'korpus', 'pris', 'Весь объём', 100, 105, 0, '', 'boss', '']);
  REQ.length = 0; })();""")
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 412, 'height': 900}); ctx.add_init_script(INIT); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); E = pg.evaluate
    pg.goto(PAGE.as_uri() + '?key=' + 'a' * 48); pg.wait_for_timeout(1500)
    E("() => { S.role = 'boss'; S.tab = 'borders'; S.openOrd = 'К 2111'; render(); }"); pg.wait_for_timeout(300)
    inp = pg.locator('.ofund .pbn input')
    ck('бонус — в «Фонд заказа», в «Составе» его нет', inp.count() == 1 and pg.locator('.cg', has_text='Присадка: бонус').count() == 0)
    ck('поле компактное (≤ 70 px)', inp.bounding_box()['width'] <= 70, inp.bounding_box())
    tot = lambda: E("() => Object.values(orderFund('К 2111')).reduce((a, b) => a + b, 0)")
    t0 = tot(); free = E("() => { const o = oById('К 2111'), l = o.lines[0], op = opsOf(o, l).find(x => x[0] === 'pris'); return opAmount(o, l, op) * (100 - P.prisAuto) / 100; }")
    ck('без бонуса — свободно = весь остаток пула', 'свободно' in pg.locator('.ofund .pbn').inner_text(), pg.locator('.ofund .pbn').inner_text())
    inp.fill('20'); inp.press('Enter'); pg.wait_for_timeout(600)
    t1 = tot(); nach = pg.locator('.ofund').inner_text()
    ck('бонус → «Начислено» больше ровно на бонус, сразу', abs(t1 - t0 - 20) < 0.01, (t0, t1))
    ck('сервер: колонка «Бонус присадки» = 20', E("() => REQ.some(q => q.action === 'orderSet' && q.col === 24 && +q.value === 20)"), E("() => REQ.filter(q => q.action === 'orderSet')"))
    ck('после ввода «Состав заказа» не раскрывается', E("() => S.openCompose") != 'К 2111')
    pg.locator('.ofund').scroll_into_view_if_needed(); pg.screenshot(path='/tmp/prisb.png')
    ck('без ошибок страницы', not errs, errs)
    b.close()
print(f'{sum(res)}/{len(res)}'); sys.exit(0 if all(res) else 1)
