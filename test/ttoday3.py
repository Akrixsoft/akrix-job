#!/usr/bin/env python3
# ttoday3: Akrix Job — TODAY3 + RUNBAR (30.11.2026): смена одной строкой, в задачах только ₾, идущая задача — полоса над вкладками (⏸ Пауза, ✓ Отметить). python3 test/ttakew.py [index.html] [server/Code.gs]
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
  BOOK.s['Взятые задачи'].appendRow(['2026-11-29 09:00', 's1', "'К 2111", 'korpus.razg', 'взял']); BOOK.s['Взятые задачи'].appendRow(['2026-11-29 09:00', 's2', "'К 2111", 'korpus.razg', 'подключён s1']);
  REQ.length = 0; })();""")
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 412, 'height': 900}, device_scale_factor=2); ctx.add_init_script(INIT); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); E = pg.evaluate
    pg.goto(PAGE.as_uri() + '?key=' + 'a' * 48); pg.wait_for_timeout(1500)
    E("() => { S.role = 'emp'; S.tab = 'today'; S.tasksOpen = true; S.homeHide = true; render(); }"); pg.wait_for_timeout(300)
    ck('до смены: одна строка «Начать смену · план · 0 ₾», «Мог» нет', pg.locator('.shs [data-act=shift]').count() == 1 and 'Мог' not in pg.inner_text('#view'))
    pg.click('.shs [data-act=shift]'); pg.wait_for_timeout(900)
    if pg.locator('.sheet [data-act=pickClose]').count(): pg.click('.sheet [data-act=pickClose] >> nth=-1'); pg.wait_for_timeout(300)
    ck('на смене: «На смене с …» в одну строку', 'На смене с' in pg.inner_text('.shs.on'), pg.inner_text('#view')[:200])
    ts = pg.inner_text('details.tasks .trow')
    ck('строка задачи: только ₾, без часов нормы', '₾' in ts and ' ч' not in ts, ts)
    ck('пока задача не идёт — полосы нет', pg.locator('.runbar').count() == 0)
    pg.click('details.tasks .tplay'); pg.wait_for_timeout(500)
    if pg.locator('.sheet .pgo').count(): pg.click('.sheet .pgo'); pg.wait_for_timeout(800)
    rb = pg.inner_text('.runbar') if pg.locator('.runbar').count() else ''
    ck('▶ → полоса: «Разгрузка · Костя», время 0:00, «с Гия ›», ⏸ и ✓', 'Разгрузка' in rb and 'Костя' in rb and '0:0' in rb and 'Пауза' in rb and 'Отметить' in rb, rb)
    pg.screenshot(path='/tmp/today3.png')
    pg.click('.runbar [data-act=workStop]'); pg.wait_for_timeout(700)
    ck('⏸ → счётчик остановлен, полосы нет', pg.locator('.runbar').count() == 0 and E("() => !S.active"))
    pg.click('details.tasks .tplay'); pg.wait_for_timeout(500)
    if pg.locator('.sheet .pgo').count(): pg.click('.sheet .pgo'); pg.wait_for_timeout(800)
    pg.click('.runbar [data-act=runMark]'); pg.wait_for_timeout(1200)
    ck('✓ Отметить → то же, что галка: задача отмечена (запрос mark), открыт лист долей (есть напарник)', E("() => REQ.some(q => /mark/i.test(q.action))") and pg.locator('.tpop').count() >= 1, E("() => REQ.map(q => q.action)"))
    ck('без ошибок', not errs, errs[:3])
    b.close()
print('ИТОГ', sum(res), '/', len(res)); sys.exit(0 if all(res) else 1)
