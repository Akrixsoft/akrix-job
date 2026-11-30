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
    fund = E("() => orderStats(oById('К 2111')).fund")
    tot = E("() => Object.values(orderFund('К 2111')).reduce((a, b) => a + b, 0)")
    ck('выплата = фонд заказа (дубли и старые суммы не влияют)', fund > 0 and abs(tot - fund) < 0.01, (tot, fund))
    html = E("() => vFundSystem(oById('К 2111'))")
    ck('«Фонд заказа» — один блок: фонд, начислено = фонд, люди', html.count('Фонд заказа') == 1 and 'Начислено' in html and html.count('%s ₾' % E("() => fmt0(orderStats(oById('К 2111')).fund)")) >= 2 and 'Dimitriy' in html or 'Dm' in html, html[:400])
    E("() => { S.role = 'boss'; S.tab = 'borders'; S.openOrd = 'К 2111'; render(); }"); pg.wait_for_timeout(300)
    vis = E("() => { const b = [...document.querySelectorAll('.ofund')]; return b.length ? b.map(x => x.offsetParent !== null || !!x.closest('details[open]')) : []; }")
    ck('блок без нажатия «Закрыть»; «Проверь перед закрытием» нет', E("() => !document.getElementById('view').innerText.includes('Проверь перед закрытием')") and len(vis) >= 1 and all(vis), vis)
    E("() => { BOOK.s['Отметки'].d = BOOK.s['Отметки'].d.filter(r => !(r[4] === 'kr' && r[5] === 'М2')); return reload(); }"); pg.wait_for_timeout(1200)
    half = E("() => Object.values(orderFund('К 2111')).reduce((a, b) => a + b, 0)")
    kr = E("() => { const o = oById('К 2111'), f = findOp(o, 'korpus.kr'); return opAmount(o, f.line, f.op); }")
    ck('недоделано (кромки М2 нет) — меньше ровно на долю М2', abs(half - (fund - kr * 0.4)) < 0.01, (half, fund, kr))
    E("""() => { const M = BOOK.s['Отметки']; M.d.push(['2026-11-30 12:00', 'Dm', 'К 2111', 'korpus', 'kr', 'М2', 40, 60, 0, '', 'boss', '']); return reload(); }"""); pg.wait_for_timeout(1200)
    f1 = E("() => Object.values(orderFund('К 2111')).reduce((a, b) => a + b, 0)")
    E("() => { const o = oById('К 2111'), l = o.lines.find(x => x.cat === 'korpus'); l.qty = l.qty * 2; render(); }")
    f2 = E("() => Object.values(orderFund('К 2111')).reduce((a, b) => a + b, 0)"); fund2 = E("() => orderStats(oById('К 2111')).fund")
    ck('фонд изменился без перезагрузки — выплаты пересчитаны после render()', abs(f2 - fund2) < 0.01 and abs(f2 - f1) > 1, (f1, f2, fund2))
    r = E("() => api('mark', {order: 'К 2111', grp: 'korpus', op: 'kr', unit: 'М1', pct: 60, amount: 90, mode: 'boss'}).then(x => x)")
    n0 = E("() => BOOK.s['Отметки'].d.length")
    ck('сервер: тот же модуль второй раз не пишет', r and r.get('dup') is True, r)
    r2 = E("() => api('mark', {order: 'К 2111', grp: 'korpus', op: 'sbor', unit: 'М3', pct: 10, amount: 15, mode: 'boss'}).then(x => x)")
    ck('сервер: модуль после «Весь объём» не пишет', r2 and r2.get('dup') is True and E("() => BOOK.s['Отметки'].d.length") == n0, r2)
    ck('без ошибок страницы', not errs, errs)
    b.close()
print(f'{sum(res)}/{len(res)}'); sys.exit(0 if all(res) else 1)
