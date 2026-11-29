#!/usr/bin/env python3
# tplan_day: Akrix Job — «План · Сегодня» (30.11.2026): В цеху (строка на человека: что делает · сейчас · завтра), Ближайшие сроки (значок события, без часов), Решить; переключатель Сегодня · Неделя · Месяц.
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
    E("""() => { const t = iso(TODAY); SHIFTS.push([t, 's2', '09:02', '', '', '', 3]); TIMEJ.push({who:'s2', order: ORDERS[0].id, op: 'korpus.x', start: t + ' 09:10', end: ''});
      ORDERS[0].ceh = iso(addD(TODAY, -1)); ORDERS[0].ship = iso(addD(TODAY, 2)); BUY.push({status:'нужно', name:'Петли', by:'s2', at:t}); S.role = 'boss'; S.tab = 'tomorrow'; render(); }""")
    pg.wait_for_timeout(300); v = pg.inner_text('#view')
    ck('переключатель «Сегодня · Неделя · Месяц»', pg.locator('.pmseg button').count() == 3)
    ck('«В цеху · 1 из N»: строка Гии — «с 09:02», колонки «сейчас / завтра»', 'В цеху · 1 из' in v and pg.locator('details.pp[data-pp=s2] .ppt').first.inner_text() == 'с 09:02', v[:400])
    ck('Ближайшие сроки: просроченный цех красным «цех открыт», отгрузка «… 02.12»; часов нет', pg.locator('.evr.late').count() >= 1 and 'цех открыт' in v and 'отгрузка' not in v.split('Ближайшие сроки')[0] and ' ч' not in v.split('Ближайшие сроки')[1].split('Решить')[0], v)
    ck('Решить: «Закупка: нужно заказать 1» → кнопка на вкладку', pg.locator('.dcr[data-tab=buy]').count() == 1)
    ck('старого «Дедлайны против планов» и «Приход · неделя» нет', 'Дедлайны против планов' not in v and 'Приход · неделя' not in v)
    pg.click('details.pp[data-pp=s2] > summary'); pg.wait_for_timeout(200)
    ck('тап по человеку — раскрытие (действия / задачи на завтра)', pg.locator('details.pp[data-pp=s2][open]').count() == 1)
    pg.screenshot(path='/tmp/plan_day.png')
    pg.click('.pmseg button[data-v=week]'); pg.wait_for_timeout(200)
    ck('«Неделя» переключается', E("() => S.planMode") == 'week')
    ck('без ошибок', not errs, errs[:3])
    b.close()
print('ИТОГ', sum(res), '/', len(res)); sys.exit(0 if all(res) else 1)
