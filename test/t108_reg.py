#!/usr/bin/env python3
# t108_reg: Akrix Job — T-108 (Дмитрий 10.12): «Реестр» — новые заказы сверху, выполненные — свёрнутым блоком «Выполненные · N» внизу (сразу закрыт, без моргания), раскрытие помнится на сессию.
#  Телефон (412) — руководитель. Снимки — shots_t108/. python3 test/t108_reg.py [index.html] [server/Code.gs]
import sys, pathlib, json, re
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ROOT / 'index.html').resolve()
GS = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else ROOT / 'server/Code.gs').read_text(encoding='utf-8'); res = []
SHOTS = ROOT / 'shots_t108'; SHOTS.mkdir(exist_ok=True)
def ck(n, c, d=''): res.append(bool(c)); print(('OK   ' if c else 'FAIL ') + n, '' if c else d)
SRC = (ROOT / 'test' / 'tjob_reg.py').read_text(encoding='utf-8')
INIT = re.search(r'INIT = r"""(.*?)""" % json\.dumps\(GS\)', SRC, re.S).group(1) % json.dumps(GS)
# строки «Заказов» по порядку создания: К 2111 (в работе), Л 1811 (сдан) — из tjob_reg; дальше: Ска 0105 (сдан), Б 0201 (в работе), В 0301 (сдан), Н 0912 (в работе, новейший)
INIT = INIT.replace("REQ.length = 0; })();", """[['Ска 0105', 'Скороход', 'сдан'], ['Б 0201', 'Богомолова', 'в работе'], ['В 0301', 'Вера', 'сдан'], ['Н 0912', 'Нина', 'в работе']].forEach(([id, cl, st]) => {
    or.appendRow(row(id, cl, 'Кухня', 5000, '2026-12-20', st, '')); window.MOCK_API({ action: 'finAdd', type: 'аванс', sum: 1000, order: id, client: cl }); });
  window.MOCK_API({ action: 'finAdd', type: 'аванс', sum: 500, project: 'PRJ9', client: 'Пилатес', name: 'Студия' });
  REQ.length = 0; })();""")
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 412, 'height': 900}, device_scale_factor=2, is_mobile=True, has_touch=True); ctx.add_init_script(INIT); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); E = pg.evaluate
    pg.goto(PAGE.as_uri()); pg.wait_for_timeout(1500)
    E("""() => { window.FLIP = 0; new MutationObserver(ms => ms.forEach(m => { if (m.target.matches && m.target.matches('details.rgdone') && m.attributeName === 'open') FLIP++; })).observe(document.body, { attributes: true, subtree: true, attributeFilter: ['open'] }); }""")
    pg.click('#tabs [data-tab=reg]'); pg.wait_for_timeout(900)
    top = E("() => [...document.querySelectorAll('.rgls > .rgc .rgh')].map(b => b.dataset.k)")
    ck('новые сверху: без заказа (проект PRJ9) → Н 0912 → Б 0201 → К 2111', top == ['p:PRJ9', 'o:Н 0912', 'o:Б 0201', 'p:PRJ1'] or top[:3] == ['p:PRJ9', 'o:Н 0912', 'o:Б 0201'], top)
    dn = E("() => [...document.querySelectorAll('details.rgdone .rgh')].map(b => b.dataset.k)")
    ck('выполненные — в блоке внизу, новые сверху: В 0301 → Ска 0105 → Л 1811', dn == ['o:В 0301', 'o:Ска 0105', 'o:Л 1811'], dn)
    ck('блок «Выполненные · 3» последним и закрыт', E("() => { const d = document.querySelector('details.rgdone'); return !!d && !d.open && d === document.querySelector('.rgls').lastElementChild && /Выполненные · 3/.test(d.querySelector('summary').textContent); }"))
    ck('без моргания: атрибут open у блока ни разу не ставился', E("() => FLIP") == 0, E("() => FLIP"))
    tt = E("() => [...document.querySelectorAll('.rgls > .rgc')].map(c => c.textContent).join(' | ')")
    ck('сверху нет ни одного «8. Выполнен»', '8. Выполнен' not in tt, tt)
    pg.screenshot(path=str(SHOTS / 'phone_reg_closed.png'), full_page=True)
    pg.click('details.rgdone > summary'); pg.wait_for_timeout(200); E("() => render()"); pg.wait_for_timeout(200)
    ck('тап — раскрылся; после перерисовки остаётся раскрытым', E("() => document.querySelector('details.rgdone').open"))
    pg.screenshot(path=str(SHOTS / 'phone_reg_open.png'), full_page=True)
    pg.reload(); pg.wait_for_timeout(1500); pg.click('#tabs [data-tab=reg]'); pg.wait_for_timeout(900)
    ck('после перезагрузки в той же сессии — раскрыт', E("() => document.querySelector('details.rgdone').open"))
    pg.click('details.rgdone > summary'); pg.wait_for_timeout(200)
    ck('закрыл — запомнено закрытым', E("() => sessionStorage.getItem('akxRegDone')") == '')
    pg.click('.rgch[data-v=debt]'); pg.wait_for_timeout(300)
    ck('вид «Выполнен, не оплачен» — выполненные списком, без свёртки', E("() => document.querySelectorAll('details.rgdone').length") == 0 and E("() => document.querySelectorAll('.rgls > .rgc').length") == 3)
    pg2 = ctx.new_page(); pg2.goto(PAGE.as_uri()); pg2.wait_for_timeout(1500); pg2.click('#tabs [data-tab=reg]'); pg2.wait_for_timeout(900)
    ck('новая вкладка (новая сессия) — закрыт по умолчанию', not pg2.evaluate("() => document.querySelector('details.rgdone').open"))
    # «Заказы» руководителя: выполненные уже отдельным свёрнутым блоком внизу
    pg2.click('#tabs [data-tab=borders]'); pg2.wait_for_timeout(500)
    r = pg2.evaluate("() => { const f = [...document.querySelectorAll('details.fold')].find(d => /Выполненные/.test(d.querySelector('summary').textContent)); return f ? [f.open, f.textContent.indexOf('Скороход') > 0] : null; }")
    ck('«Заказы»: «Выполненные» — свёрнутый блок', r and r[0] is False, r)
    pg2.screenshot(path=str(SHOTS / 'phone_orders.png'), full_page=True)
    ck('без ошибок', not errs, errs[:3])
    b.close()
print('ИТОГ', sum(res), '/', len(res)); sys.exit(0 if all(res) else 1)
