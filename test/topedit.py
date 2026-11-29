#!/usr/bin/env python3
# topedit: Akrix Job — OPEDIT (30.11.2026): руководитель правит операции во вкладке «Нормы»: название (F), доля % (G), навык (K) листа «Операции».
#  python3 test/topedit.py [index.html] [server/Code.gs]
import sys, pathlib, json, re
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ROOT / 'index.html').resolve()
GS = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else ROOT / 'server/Code.gs').read_text(encoding='utf-8'); res = []
def ck(n, c, d=''): res.append(bool(c)); print(('OK   ' if c else 'FAIL ') + n, '' if c else d)
SRC = (ROOT / 'test' / 'tjob_reg.py').read_text(encoding='utf-8')
INIT = re.search(r'INIT = r"""(.*?)""" % json\.dumps\(GS\)', SRC, re.S).group(1) % json.dumps(GS)
INIT = INIT.replace("REQ.length = 0; })();", """BOOK.s['Навыки'] = new Sheet('Навыки'); BOOK.s['Навыки'].d = [['Навык', 'Код', 'Дмитрий s1'], ['Присадка', 'pris', 3], ['Маляр (лак)', 'mal_lak', 2]];
  BOOK.s['Операции'].d = [['h'], ['м²', 'korpus', 'Готовые плиты', 30, 'dost', 'Доставка деталей', 50, '', '', '', 'простая'], ['м²', 'korpus', 'Готовые плиты', 30, 'pris', 'Присадка', 50, '', '', '', 'pris'],
    ['м²', 'shpon', 'Шпон', 60, 'lak', 'Лак', 100, '', '', '', 'mal_lak']];
  REQ.length = 0; })();""")
OPS = "() => BOOK.s['Операции'].d.slice(1).map(r => r[4] + '|' + r[5] + '|' + r[6] + '|' + r[10])"
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 412, 'height': 900}, device_scale_factor=2); ctx.add_init_script(INIT); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); E = pg.evaluate
    pg.goto(PAGE.as_uri() + '?key=' + 'a' * 48); pg.wait_for_timeout(1500)
    E("() => { S.role = 'boss'; S.tab = 'norms'; render(); }"); pg.wait_for_timeout(300)
    ck('Нормы: кнопка «✎ Править операции»', pg.locator('[data-act=opEdit]').count() == 1)
    pg.click('[data-act=opEdit]'); pg.wait_for_timeout(200)
    ck('режим правки: 3 строки (название · % · навык)', pg.locator('.opr').count() == 3 and pg.locator('select[data-opf=skill]').count() == 3)
    sel = 'input[data-opf=name][data-code=lak]'
    pg.fill(sel, 'Лак (шпон)'); pg.locator(sel).dispatch_event('change'); pg.wait_for_timeout(800)
    ck('название → лист «Операции», колонка F; код тот же', 'lak|Лак (шпон)|100|mal_lak' in E(OPS), E(OPS))
    sp = 'input[data-opf=pct][data-code=dost]'
    pg.fill(sp, '40'); pg.locator(sp).dispatch_event('change'); pg.wait_for_timeout(800)
    ck('доля % → колонка G', 'dost|Доставка деталей|40|простая' in E(OPS), E(OPS))
    pg.select_option('select[data-opf=skill][data-code=dost]', 'pris'); pg.wait_for_timeout(800)
    ck('навык → колонка K', 'dost|Доставка деталей|40|pris' in E(OPS), E(OPS))
    pg.fill(sel, ''); pg.locator(sel).dispatch_event('change'); pg.wait_for_timeout(300)
    ck('пустое название не пишется, поле возвращается', 'lak|Лак (шпон)|100|mal_lak' in E(OPS) and pg.input_value(sel) == 'Лак (шпон)')
    E("() => { reload(); }"); pg.wait_for_timeout(1200)
    ck('после перечитки: имя и навык из таблицы', E("() => opTitle('shpon','lak')") == 'Лак (шпон)' and E("() => OPSKILL['korpus.dost']") == 'pris')
    r2 = E("async () => { try { await api('opEdit', { row: 2, code: 'pris', field: 'name', value: 'X' }); return 'ok'; } catch (e) { return String(e.message || e); } }")
    ck('сервер: строка не совпала по коду — отказ', 'сдвинулись' in r2, r2)
    ck('без ошибок', not errs, errs[:3])
    b.close()
print('ИТОГ', sum(res), '/', len(res)); sys.exit(0 if all(res) else 1)
