#!/usr/bin/env python3
# ttakew: Akrix Job — TAKEW (30.11.2026): «Взять работу» на «Сегодня» — операции со свободной суммой ₾ → заказы → «Беру» / «Попроситься».
#  Корпус плоско, остальные группы листа «Операции» свёрнуты, пустые — серые «—». python3 test/ttakew.py [index.html] [server/Code.gs]
import sys, pathlib, json, re
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ROOT / 'index.html').resolve()
GS = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else ROOT / 'server/Code.gs').read_text(encoding='utf-8'); res = []
def ck(n, c, d=''): res.append(bool(c)); print(('OK   ' if c else 'FAIL ') + n, '' if c else d)
SRC = (ROOT / 'test' / 'tjob_reg.py').read_text(encoding='utf-8')
INIT = re.search(r'INIT = r"""(.*?)""" % json\.dumps\(GS\)', SRC, re.S).group(1) % json.dumps(GS)
INIT = INIT.replace("REQ.length = 0; })();", """const Z = BOOK.s['Заказы']; Z.d[0][12] = 'Корпус, м² · korpus'; Z.d[0][13] = 'Шпон, м² · shpon'; Z.d[1][12] = 10; Z.d[1][13] = 4;
  BOOK.s['Операции'].d = [['h'], ['м²', 'korpus', 'Готовые плиты', 30, 'dost', 'Доставка деталей', 10, '', '', '', 'простая'], ['м²', 'korpus', 'Готовые плиты', 30, 'razg', 'Разгрузка', 50, '', '', '', 'простая'],
    ['м²', 'korpus', 'Готовые плиты', 30, 'sbor', 'Сборка', 40, '', '', '', 'простая'],
    ['м²', 'shpon', 'Шпон', 60, 'podg', 'Подготовка к покрытию', 50, '', '', '', 'простая'], ['м²', 'shpon', 'Шпон', 60, 'lak', 'Лак', 50, '', '', '', 'mal_lak'],
    ['м²', 'mdf2', 'МДФ + краска', 85, 'frez', 'Фрезеровка периметра', 100, '', '', '', 'простая']];
  BOOK.s['Навыки'] = new Sheet('Навыки'); BOOK.s['Навыки'].d = [['Навык', 'Код', 'Дмитрий s1'], ['Маляр (лак)', 'mal_lak', 1]];
  BOOK.s['Взятые задачи'].appendRow(['2026-11-29 09:00', 's2', "'К 2111", 'korpus.dost', 'взял']);
  REQ.length = 0; })();""")
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 412, 'height': 900}, device_scale_factor=2); ctx.add_init_script(INIT); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); E = pg.evaluate
    pg.goto(PAGE.as_uri() + '?key=' + 'a' * 48); pg.wait_for_timeout(1500)
    E("() => { S.role = 'emp'; S.tab = 'today'; S.tkOpen = true; render(); }"); pg.wait_for_timeout(300)
    t = pg.inner_text('details.tkw')
    ck('плитка «Взять работу» с суммой ₾ (300 корпус − 30 взято + 240 шпон = 510)', 'Взять работу' in t and '510 ₾' in t, t[:300])
    ck('корпус плоско: «Разгрузка 150 ₾», «Сборка 120 ₾»; взятая другим «Доставка» — видна «взято» (T-36)', pg.locator('.tkflat details.tko').count() == 3 and pg.locator('.tkflat .tko.e').count() == 0 and 'взято' in pg.inner_text('details.tko[data-tko="korpus.dost"] > summary'), pg.inner_text('.tkflat'))
    pg.click('details.tko[data-tko="korpus.dost"] > summary'); pg.wait_for_timeout(200)
    ck('T-36: строка взятой другим — бледная, с исполнителем и «Присоединиться»', pg.locator('details.tko[data-tko="korpus.dost"] .tkr.oth [data-act=tkJoin]').count() == 1, pg.inner_text('details.tko[data-tko="korpus.dost"]'))
    pg.click('details.tko[data-tko="korpus.dost"] [data-act=tkJoin]'); pg.wait_for_timeout(900)
    ck('T-36: «Присоединиться» → задача у меня (сам, без взявшего)', E("() => ORDERS[0].tasks.some(t => t.op === 'korpus.dost') && REQ.some(q => q.action === 'take' && q.op === 'korpus.dost')"), E("() => REQ.map(q=>q.action)"))
    r = E("() => { S.onShift = true; pickOpen(0, 'korpus.dost'); render(); return [!!S.active, S.startPick, document.querySelectorAll('.sheet').length, S.active && S.active.op]; }")
    ck('T-36: выбор работы = приступил, окна «Начну / спросить через» нет', r[0] and r[1] is None and r[2] == 0 and r[3] == 'korpus.dost' and 'Спросить, продолжаю' not in pg.inner_text('body'), r)
    E("() => { S.tkOpen = true; render(); }"); pg.wait_for_timeout(200)
    ck('группа «Шпон» свёрнута, сумма 240 ₾; «МДФ + краска» без заказов — серая «—»', pg.locator('details.tkg[data-tkg=shpon]:not([open])').count() == 1 and '240 ₾' in pg.inner_text('details.tkg[data-tkg=shpon] > summary') and pg.locator('.tkg.e').count() == 1 and 'МДФ' in pg.inner_text('.tkg.e'))
    pg.click('details.tkg[data-tkg=shpon] > summary'); pg.wait_for_timeout(200)
    pg.click('details.tko[data-tko="shpon.lak"] > summary'); pg.wait_for_timeout(200)
    ck('операция раскрыта → заказ «Костя Кухня · 120 ₾»; навык 1 → «Попроситься» у заказа', 'Костя' in pg.inner_text('details.tko[data-tko="shpon.lak"]') and pg.locator('details.tko[data-tko="shpon.lak"] [data-act=askJoin]').count() == 1)
    pg.click('details.tko[data-tko="korpus.razg"] > summary'); pg.wait_for_timeout(200)
    pg.click('details.tko[data-tko="korpus.razg"] [data-act=take]'); pg.wait_for_timeout(900)
    ck('«Беру» → задача у меня, в «Взять работу» «Разгрузка» стала серой', E("() => ORDERS[0].tasks.some(t => t.op === 'korpus.razg')") and E("() => REQ.some(q => q.action === 'take' && q.op === 'korpus.razg')") and 'Разгрузка' in pg.inner_text('.tkflat'), E("() => REQ.map(q=>q.action)"))
    ck('раскрытие групп помнится после перерисовки', pg.locator('details.tkg[data-tkg=shpon][open]').count() == 1)
    ck('старого «Все работы» нет ни у кого (30.11)', 'Все работы' not in pg.inner_text('#view') and pg.locator('details.wo').count() == 0)
    ck('без часов в плитке', ' ч' not in pg.inner_text('details.tkw').replace('Подготовка', ''))
    pg.screenshot(path='/tmp/takew.png', full_page=False)
    ck('без ошибок', not errs, errs[:3])
    b.close()
print('ИТОГ', sum(res), '/', len(res)); sys.exit(0 if all(res) else 1)
