#!/usr/bin/env python3
# tmount2: Akrix Job — MNT2 (30.11.2026): «Монтаж» без «Беру» (отгрузка ≤ 7 дн.), шаги заказа, «Кто едет» + «Выехали» (бригада взята, счётчик), лист «Закрыть цех» (участники, доли поровну, реальная дата сдачи).
import sys, pathlib, json, re
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ROOT / 'index.html').resolve()
GS = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else ROOT / 'server/Code.gs').read_text(encoding='utf-8'); res = []
def ck(n, c, d=''): res.append(bool(c)); print(('OK   ' if c else 'FAIL ') + n, '' if c else d)
SRC = (ROOT / 'test' / 'tjob_reg.py').read_text(encoding='utf-8')
INIT = re.search(r'INIT = r"""(.*?)""" % json\.dumps\(GS\)', SRC, re.S).group(1) % json.dumps(GS)
INIT = INIT.replace("REQ.length = 0; })();", """const Z = BOOK.s['Заказы']; Z.d[0][12] = 'Корпус, м² · korpus'; Z.d[1][12] = 10; const d2 = new Date(Date.now() + 2 * 864e5); Z.d[1][7] = d2.toISOString().slice(0, 10); Z.d.splice(1, 0, ['пример — строка-образец']);   // в живой таблице 2-я строка — образец (findOrderRow_ ищет с 3-й)
  BOOK.s['Операции'].d = [['h'], ['м²', 'korpus', 'Готовые плиты', 30, 'pris', 'Присадка', 40, '', '', '', 'простая'], ['м²', 'korpus', 'Готовые плиты', 30, 'sborka', 'Сборка', 20, '', '', '', 'простая'],
    ['м²', 'korpus', 'Готовые плиты', 30, 'kompl', 'Комплектовка', 5, '', '', '', 'простая'], ['м²', 'korpus', 'Готовые плиты', 30, 'mont', 'Монтаж', 35, '', '', '', 'простая']];
  BOOK.s['Модули'].d = [['h'], ["'К 2111", 'korpus', 'М1', 5], ["'К 2111", 'korpus', 'М2', 5]];
  REQ.length = 0; })();""")
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 412, 'height': 900}, device_scale_factor=2); ctx.add_init_script(INIT); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); E = pg.evaluate
    pg.goto(PAGE.as_uri() + '?key=' + 'a' * 48); pg.wait_for_timeout(1500)
    E("() => { S.role = 'emp'; S.tab = 'mount'; render(); }"); pg.wait_for_timeout(300)
    v = pg.inner_text('#view')
    ck('заказ в «Монтаж» без «Беру» (отгрузка через 2 дня), шаги Цех · Комплект · Выехали · Монтаж', 'Костя' in v and pg.locator('.msteps .mst').count() == 4, v[:300])
    ck('«Кто едет»: я отмечен, кнопка «Выехали на монтаж · 1»', pg.locator('.crewc [aria-pressed=true]').count() == 1 and 'Выехали на монтаж · 1' in v)
    pg.click('.crewc [data-who=s2]'); pg.wait_for_timeout(150)
    ck('MNT4: без смены «Выехали» неактивна, подсказка «Сначала «Начать смену»»', pg.locator('[data-act=mountStart][disabled]').count() == 1 and 'Начать смену' in pg.inner_text('.crew'))
    E("() => { S.onShift = true; render(); }"); pg.wait_for_timeout(200)
    pg.click('[data-act=mountStart]'); pg.wait_for_timeout(1500)
    q = E("() => REQ.find(q => q.action === 'mountStart')")
    ck('выезд (на смене) → mountStart {op: korpus.mont, crew: [s1, s2]}', q and q.get('op') == 'korpus.mont' and sorted(q.get('crew', [])) == ['s1', 's2'], q)
    tk = E("() => BOOK.s['Взятые задачи'].d.slice(1).map(r => r[1] + '|' + r[3] + '|' + r[4])")
    tm = E("() => BOOK.s['Время'].d.slice(1).filter(r => !r[4]).map(r => r[1] + '|' + r[3])")
    ck('сервер: «Монтаж» взят мной и подключён Гия, обоим запущен счётчик', 's1|korpus.mont|взял' in tk and 's2|korpus.mont|подключён s1' in tk and 's1|korpus.mont' in tm and 's2|korpus.mont' in tm, [tk, tm])
    ck('шаг «Выехали» ✓, цех не закрыт — красным; полоса «Цех не закрыт · 2 опер.»', pg.locator('.mst.ok', has_text='Выехали').count() == 1 and pg.locator('.mst.bad').count() == 1 and 'Цех не закрыт · 2' in pg.inner_text('#view'))
    pg.click('.cehbar [data-act=cehOpen]'); pg.wait_for_timeout(200)
    ck('лист «Закрыть цех»: 2 операции, без участников — «кто делал?», кнопка неактивна', pg.locator('.ccr').count() == 2 and pg.locator('[data-act=cehDo][disabled]').count() == 1)
    yd = E("() => iso(addD(TODAY, -1))")
    for op in ['korpus.pris', 'korpus.sborka']:
        pg.click(f'.skchip[data-k="{op}"][data-who=s2]'); pg.wait_for_timeout(100)
        pg.click(f'.skchip[data-k="{op}"][data-who=s3]'); pg.wait_for_timeout(100)
    pg.fill('input[data-cehdate="korpus.pris"]', yd); pg.locator('input[data-cehdate="korpus.pris"]').dispatch_event('change'); pg.wait_for_timeout(100)
    pg.screenshot(path='/tmp/mount2.png')
    pg.click('[data-act=cehDo]'); pg.wait_for_timeout(2000)
    mk = E("() => BOOK.s['Отметки'].d.slice(1).map(r => String(r[0]).slice(0, 10) + '|' + r[4] + '|' + r[10])")
    ck('закрыто: отметки присадки датой вчера, сборки — сегодня, режим «за других»', sum(1 for x in mk if x.startswith(yd + '|pris|boss')) == 2 and sum(1 for x in mk if x.endswith('|sborka|boss')) == 2, mk)
    sh = E("() => BOOK.s['Взятые задачи'].d.slice(1).filter(r => String(r[4]).startsWith('доли')).map(r => r[3] + '|' + r[4])")
    ck('доли поровну: s2 50 / s3 50 по обеим операциям', len(sh) == 2 and all('s2:50' in x and 's3:50' in x for x in sh), sh)
    ck('цех закрыт — полосы нет, шаг «Цех» ✓', pg.locator('.cehbar').count() == 0 and pg.locator('.mst.ok', has_text='Цех').count() == 1)
    r = E("async () => { try { await api('mark', { order: 'К 2111', grp: 'korpus', op: 'x', unit: 'М1', pct: 1, amount: 1, mode: '', date: '2026-01-01' }); return BOOK.s['Отметки'].d.slice(-1)[0][0]; } catch (e) { return String(e); } }")
    ck('сервер: своя отметка с датой — дата не подменяется (только «за других»)', not str(r).startswith('2026-01-01'), r)
    ck('без ошибок', not errs, errs[:3])
    b.close()
print('ИТОГ', sum(res), '/', len(res)); sys.exit(0 if all(res) else 1)
