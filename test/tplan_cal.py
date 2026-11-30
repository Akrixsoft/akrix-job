#!/usr/bin/env python3
# tplan_cal: Akrix Job — PLANCAL (30.11.2026): «План · Неделя» (строка заказа + цепочка 7 дней) и «План · Месяц» (недели столбцами, метки «значок + клиент», цвет — тип события, без часов); касание дня — список дня.
import sys, pathlib, json, re
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ROOT / 'index.html').resolve()
GS = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else ROOT / 'server/Code.gs').read_text(encoding='utf-8'); res = []
def ck(n, c, d=''): res.append(bool(c)); print(('OK   ' if c else 'FAIL ') + n, '' if c else d)
SRC = (ROOT / 'test' / 'tjob_reg.py').read_text(encoding='utf-8')
INIT = re.search(r'INIT = r"""(.*?)""" % json\.dumps\(GS\)', SRC, re.S).group(1) % json.dumps(GS)
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 412, 'height': 900}, device_scale_factor=2); ctx.add_init_script(INIT); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); E = pg.evaluate
    pg.goto(PAGE.as_uri() + '?key=' + 'a' * 48); pg.wait_for_timeout(1500)
    E("""() => { const o = ORDERS[0]; o.ceh = iso(addD(TODAY, 1)); o.ship = iso(addD(TODAY, 2)); o.done = iso(addD(TODAY, 3)); S.role = 'boss'; S.tab = 'tomorrow'; S.planMode = 'month'; render(); }""")
    pg.wait_for_timeout(300)
    ck('месяц: 7 строк × 5 недель, сегодня выделено', pg.locator('.pcm:not(.hd)').count() == 7 and pg.locator('.pcc').count() == 35 and pg.locator('.pcc.td').count() == 1)
    ck('метки: цех · отгрузка · сдача — значок + клиент, цвет по типу', pg.locator('.evm.t-ceh').count() == 1 and pg.locator('.evm.t-ship').count() == 1 and pg.locator('.evm.t-done').count() == 1 and 'Костя' in pg.inner_text('.evm.t-ship'))
    ck('легенда — 4 значка, часов нет', pg.locator('.pcleg .evl').count() == 4 and ' ч' not in pg.inner_text('#view').replace('чт', ''))
    pg.screenshot(path='/tmp/plan_month.png')
    pg.locator('.pcc', has=pg.locator('.evm.t-ship')).click(); pg.wait_for_timeout(200)
    ck('касание дня → список дня «Костя Кухня · отгрузка»', 'отгрузка' in pg.inner_text('.pcday') and 'Костя' in pg.inner_text('.pcday'))
    pg.click('.pcnav button[data-v="1"]'); pg.wait_for_timeout(200)
    ck('› — следующие 5 недель, событий нет', pg.locator('.evm').count() == 0 and E("() => S.pcOff") == 1)
    pg.click('.pmseg button[data-v=week]'); pg.wait_for_timeout(200)
    ck('неделя: строка «Костя Кухня» + цепочка 7 звеньев со значками', pg.locator('.pcw').count() == 1 and pg.locator('.pcw .lk').count() == 7 and pg.locator('.pcw .lk .evi').count() == 3)
    pg.screenshot(path='/tmp/plan_week.png')
    ck('без ошибок', not errs, errs[:3])
    b.close()
print('ИТОГ', sum(res), '/', len(res)); sys.exit(0 if all(res) else 1)
