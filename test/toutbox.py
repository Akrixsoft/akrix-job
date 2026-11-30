#!/usr/bin/env python3
# toutbox (30.11.2026): ▶ не дошёл до сервера (зависший запрос / закрыли приложение) — запись в памяти телефона, плашка на «Сегодня», «Записать и продолжить». Сервер — настоящий Code.gs.
import sys, pathlib, json, re
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = (ROOT / 'index.html').resolve(); GS = (ROOT / 'server/Code.gs').read_text(encoding='utf-8'); res = []
def ck(n, c, d=''): res.append(bool(c)); print(('OK   ' if c else 'FAIL ') + n, '' if c else d)
SRC = (ROOT / 'test' / 'tjob_reg.py').read_text(encoding='utf-8')
INIT = re.search(r'INIT = r"""(.*?)""" % json\.dumps\(GS\)', SRC, re.S).group(1) % json.dumps(GS)
INIT = INIT.replace("REQ.length = 0; })();", """const Z = BOOK.s['Заказы']; Z.d[0][12] = 'Корпус, м² · korpus'; Z.d[1][12] = 10;
  BOOK.s['Операции'].d = [['h'], ['м²', 'korpus', 'Корпус', 30, 'sbor', 'Сборка', 50]];
  REQ.length = 0; })();""")
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 412, 'height': 900}); ctx.add_init_script(INIT); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); E = pg.evaluate
    pg.goto(PAGE.as_uri() + '?key=' + 'a' * 48); pg.wait_for_timeout(1500)
    E("() => api('shiftStart', {geo: ''}).then(() => reload())"); pg.wait_for_timeout(1200)
    rows = lambda: E("() => (BOOK.s['Время'] ? BOOK.s['Время'].d.slice(1) : []).filter(r => r[1])")
    # 1) ответ сервера не пришёл — запись висит, в памяти телефона есть
    E("() => { window.__M = window.MOCK_API; window.MOCK_API = a => a.action === 'workStart' ? new Promise(() => {}) : window.__M(a); obSend('workStart', {order: 'К 2111', op: 'korpus.sbor', plan: 0, delay: 0}, {order: 'К 2111', op: 'korpus.sbor'}); }")
    pg.wait_for_timeout(300)
    ck('▶ без ответа — запись в памяти телефона', E("() => !!obGet() && obGet().action === 'workStart'"), E("() => obGet()"))
    ck('сервер ничего не получил', len(rows()) == 0, rows())
    # 2) «следующее открытие»: связь есть, запись 65 мин назад
    E("() => { window.MOCK_API = window.__M; apiQ = Promise.resolve(); PEND = 0; const c = obGet(); c.at = Date.now() - 65 * 6e4; obSet(c); obCheck(); S.role = 'emp'; S.tab = 'today'; render(); }")
    ck('плашка на «Сегодня»', pg.locator('.oblost').count() == 1 and 'не дошёл' in pg.locator('.oblost').inner_text(), pg.locator('#view').inner_text()[:300])
    pg.locator('[data-act="obFix"]').click(); pg.wait_for_timeout(1200)
    r = rows(); man = [x for x in r if x[6] == 'вручную']; run = [x for x in r if not x[4] and x[6] != 'вручную']
    ck('прошедшее записано вручную (~65 мин)', len(man) == 1 and 64 <= float(man[0][5]) <= 66, r)
    ck('счётчик идёт дальше на сервере', len(run) == 1 and run[0][3] == 'korpus.sbor', r)
    ck('память телефона очищена, плашки нет', E("() => !obGet()") and pg.locator('.oblost').count() == 0)
    # 3) запись дошла — проверка ничего не предлагает
    E("() => { obSet({id: 1, action: 'workStart', at: Date.now() - 60e3, order: 'К 2111', op: 'korpus.sbor'}); obCheck(); render(); }")
    ck('дошедший ▶ — без плашки, память чистится', pg.locator('.oblost').count() == 0 and E("() => !obGet()"))
    # 4) ошибка сервера (не связь) — память не держит
    E("() => { window.MOCK_API = a => a.action === 'workStop' ? {ok: false, error: 'тест'} : window.__M(a); obSend('workStop', {}).catch(() => {}); }"); pg.wait_for_timeout(300)
    ck('ошибка сервера — запись не копится', E("() => !obGet()"), E("() => obGet()"))
    ck('без ошибок страницы', not errs, errs)
    b.close()
print(f'{sum(res)}/{len(res)}'); sys.exit(0 if all(res) else 1)
