#!/usr/bin/env python3
# tacc_grp: Akrix Job — ACC-GRP (29.11.2026): «Операции» сотрудника группируются по дню · заказу · операции («Доставка деталей · Костя · 3 мод.»), модули — по нажатию;
#  выплаты и премии — отдельными строками; «По заказам» — те же группы. Сервер — НАСТОЯЩИЙ Code.gs (мок из tjob_reg.py).  python3 test/tacc_grp.py [index.html] [server/Code.gs]
import sys, pathlib, json, re
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ROOT / 'index.html').resolve()
GS = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else ROOT / 'server/Code.gs').read_text(encoding='utf-8'); res = []
def ck(n, c, d=''): res.append(bool(c)); print(('OK   ' if c else 'FAIL ') + n, '' if c else d)
SRC = (ROOT / 'test' / 'tjob_reg.py').read_text(encoding='utf-8')
INIT = re.search(r'INIT = r"""(.*?)""" % json\.dumps\(GS\)', SRC, re.S).group(1) % json.dumps(GS)
INIT = INIT.replace("REQ.length = 0; })();", """const Z = BOOK.s['Заказы']; Z.d[0][12] = 'Корпус, м² · korpus'; Z.d[1][12] = 10;
  BOOK.s['Операции'].d = [['h'], ['м²', 'korpus', 'Корпус', 30, 'dost', 'Доставка деталей', 50], ['м²', 'korpus', 'Корпус', 30, 'sbor', 'Сборка', 50]];
  BOOK.s['Модули'].d = [['h'], ["'К 2111", 'korpus', 'М1', 2], ["'К 2111", 'korpus', 'М2', 3], ["'К 2111", 'korpus', 'М3', 5]];
  ['dost', 'sbor'].forEach(op => BOOK.s['Взятые задачи'].appendRow(['2026-11-29 09:00', 's1', "'К 2111", 'korpus.' + op, 'взял']));
  REQ.length = 0; })();""")
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 412, 'height': 900}, device_scale_factor=2); ctx.add_init_script(INIT); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); E = pg.evaluate
    pg.goto(PAGE.as_uri() + '?key=' + 'a' * 48); pg.wait_for_timeout(1500)
    oi = E("() => ORDERS.findIndex(o => o.id === 'К 2111')")
    E("oi => { tickWhole(oi, 'korpus.dost', true); tickWhole(oi, 'korpus.sbor', true); }", oi); pg.wait_for_timeout(1200); E("() => reload()"); pg.wait_for_timeout(1000)
    E("() => { MARKS.push([iso(TODAY) + ' 18:00', ME, 'К 2111', 'korpus', 'premia', 'премия', 100, 40, 0, '', '', '', 0]); PAYS.push({at: iso(TODAY) + ' 19:00', who: ME, type: 'аванс', amt: 100, st: 'выдано', note: '', row: 9, order: ''}); }")
    show = "() => { S.person = ME; const v = document.getElementById('view'); v.innerHTML = vAccount(ME, true); return v.innerText; }"
    t = E(show)
    ck('«Операции»: 2 группы (доставка, сборка) вместо 6 строк по модулям', E("() => document.querySelectorAll('#view button.accg').length") >= 2 and t.count('3 мод.') >= 2 and 'М1' not in t.split('Операции')[-1], t[-700:])
    ck('группа: «Доставка деталей · … · 3 мод.» и сумма = сумме модулей', 'Доставка деталей' in t and 'Сборка' in t, t[-600:])
    ck('премия и аванс — отдельные строки', 'Премия' in t and 'аванс' in t, t[-600:])
    g = E("() => [...document.querySelectorAll('#view button.accg')].find(b => /Доставка/.test(b.innerText)).dataset.g")
    E("g => { S.acc[ME].og = g; }", g); t = E(show)
    ck('нажатие → модули М1, М2, М3 под группой', all(m in t for m in ['М1', 'М2', 'М3']) and E("() => document.querySelectorAll('#view .accg.open + .accd .accl').length") == 3, t[-700:])
    tot = E("() => { const L = accOps(ME).filter(x => x.g && /dost/.test(x.g)); return Math.round(L.reduce((a, x) => a + x.amt, 0)); }")
    ck('сумма группы = сумма отметок модулей', str(tot) in E("() => document.querySelector('#view .accg.open').innerText"), [tot, E("() => document.querySelector('#view .accg.open').innerText")])
    E("() => { S.acc[ME].og = null; S.acc[ME].ord = 'К 2111'; }"); t = E(show)
    ck('«По заказам» → раскрытый заказ тоже группами', E("() => document.querySelectorAll('#view .accd button.accg').length") >= 2, t[:600])
    pg.locator('#view').screenshot(path='/tmp/tacc_grp.png')
    ck('без ошибок', not errs, errs[:3])
    b.close()
print('ИТОГ', sum(res), '/', len(res)); sys.exit(0 if all(res) else 1)
