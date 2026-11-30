#!/usr/bin/env python3
# tmdup (01.12.2026): двойные отметки (тот же модуль дважды; «Весь объём» + модули) не дают денег сверх операции; «Снять лишние». Сервер — настоящий Code.gs.
import sys, pathlib, json, re
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = (ROOT / 'index.html').resolve(); GS = (ROOT / 'server/Code.gs').read_text(encoding='utf-8'); res = []
def ck(n, c, d=''): res.append(bool(c)); print(('OK   ' if c else 'FAIL ') + n, '' if c else d)
SRC = (ROOT / 'test' / 'tjob_reg.py').read_text(encoding='utf-8')
INIT = re.search(r'INIT = r"""(.*?)""" % json\.dumps\(GS\)', SRC, re.S).group(1) % json.dumps(GS)
INIT = INIT.replace("REQ.length = 0; })();", """const Z = BOOK.s['Заказы']; Z.d[0][12] = 'Корпус, м² · korpus'; Z.d[1][12] = 10;
  BOOK.s['Операции'].d = [['h'], ['м²', 'korpus', 'Корпус', 30, 'sbor', 'Сборка', 50], ['м²', 'korpus', 'Корпус', 30, 'kr', 'Кромки', 50]];
  REQ.length = 0; })();""")
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 412, 'height': 900}); ctx.add_init_script(INIT); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); E = pg.evaluate
    pg.goto(PAGE.as_uri() + '?key=' + 'a' * 48); pg.wait_for_timeout(1500)
    # старые дубли — прямо в лист (сервер теперь их не пишет)
    E("""() => { const M = BOOK.s['Отметки'], add = (op, unit, pct, amount) => M.d.push(['2026-11-30 12:00', 'Dm', 'К 2111', 'korpus', op, unit, pct, amount, 0, '', 'boss', '']);
      add('sbor', 'Весь объём', 100, 150); add('sbor', 'Весь объём', 100, 150); add('sbor', 'М1', 60, 90); add('sbor', 'М2', 40, 60);
      add('kr', 'М1', 60, 90); add('kr', 'М1', 60, 90); add('kr', 'М2', 40, 60); return reload(); }""")
    pg.wait_for_timeout(1500)
    tot = E("() => Object.values(orderFund('К 2111')).reduce((a, b) => a + b, 0)")
    ck('выплата = 150 + 150 (без дублей), было 690', abs(tot - 300) < 0.6, tot)
    ck('дубли найдены: 3 сборка + 1 кромки', E("() => MARKDUP.length") == 4, E("() => MARKDUP"))
    html = E("() => closeSummary(oById('К 2111'))")
    ck('в «Проверь перед закрытием» — плашка дублей', 'Двойные отметки (4)' in html and 'Снять лишние (4)' in html, html[:400])
    E("() => { S.role = 'boss'; S.tab = 'borders'; document.getElementById('view').insertAdjacentHTML('beforeend', closeSummary(oById('К 2111'))); }")
    pg.locator('[data-act="dupClear"]').first.click(); pg.wait_for_timeout(1800)
    canc = E("() => BOOK.s['Отметки'].d.slice(1).filter(r => r[11] === 'да').length")
    ck('в таблице снято 4 лишних', canc == 4, canc)
    tot2 = E("() => Object.values(orderFund('К 2111')).reduce((a, b) => a + b, 0)")
    ck('после снятия — та же сумма, дублей нет', abs(tot2 - 300) < 0.6 and E("() => MARKDUP.length") == 0, (tot2, E("() => MARKDUP")))
    r = E("() => api('mark', {order: 'К 2111', grp: 'korpus', op: 'kr', unit: 'М2', pct: 40, amount: 60, mode: 'boss'}).then(x => x)")
    n0 = E("() => BOOK.s['Отметки'].d.length")
    ck('сервер: тот же модуль второй раз не пишет', r and r.get('dup') is True, r)
    r2 = E("() => api('mark', {order: 'К 2111', grp: 'korpus', op: 'sbor', unit: 'М3', pct: 10, amount: 15, mode: 'boss'}).then(x => x)")
    ck('сервер: модуль после «Весь объём» не пишет', r2 and r2.get('dup') is True and E("() => BOOK.s['Отметки'].d.length") == n0, r2)
    ck('без ошибок страницы', not errs, errs)
    b.close()
print(f'{sum(res)}/{len(res)}'); sys.exit(0 if all(res) else 1)
