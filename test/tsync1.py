#!/usr/bin/env python3
# tsync1: Akrix Job — SYNC1 (05.12.2026): незакрытая прошлая смена одинаково в приложении/Telegram и в шторке Android (mini.pastOpen);
#  «Закрыть смену» — красная ⏹, сразу «Закрываю…», повторные нажатия не уходят; «Начать смену» — зелёная ▶, скрыта, пока прошлая не закрыта.
#  python3 test/tsync1.py [index.html] [server/Code.gs]
import sys, pathlib, json, re
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ROOT / 'index.html').resolve()
GS = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else ROOT / 'server/Code.gs').read_text(encoding='utf-8'); res = []
def ck(n, c, d=''): res.append(bool(c)); print(('OK   ' if c else 'FAIL ') + n, '' if c else d)
SRC = (ROOT / 'test' / 'tjob_reg.py').read_text(encoding='utf-8')
INIT = re.search(r'INIT = r"""(.*?)""" % json\.dumps\(GS\)', SRC, re.S).group(1) % json.dumps(GS)
JAVA = (ROOT / 'android/app/src/main/java/ge/akrix/job/Shade.java').read_text(encoding='utf-8')
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 412, 'height': 900}); ctx.add_init_script(INIT); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); E = pg.evaluate
    pg.goto(PAGE.as_uri() + '?key=' + 'a' * 48); pg.wait_for_timeout(1500)
    yd = E("() => iso(addD(TODAY, -2))")
    E("d => { BOOK.s['Смены'].d.push([d, ME, \"'22:32\", '', '', 'не указан', '', '', '', '', '', \"'22:32–\"]); }", yd)
    m = E("() => MOCK_API({ action: 'mini' }).data")
    ck('сервер mini: pastOpen — дата и начало прошлой смены, onShift=false', m.get('pastOpen') and m['pastOpen']['date'] == yd and m['pastOpen']['start'] == '22:32' and not m['onShift'], m)
    E("() => { S.role = 'emp'; S.tab = 'today'; reload(); }"); pg.wait_for_timeout(1800)
    ck('«Смена … не закрыта» на экране', 'не закрыта' in pg.inner_text('#view'))
    ck('поля «Ушёл в» нет (SHIFT21)', pg.locator('#past-at').count() == 0)
    ck('«Закрыть смену» — красная ⏹ (btn.stop)', pg.locator('[data-act=closePast].stop').count() == 1 and '⏹' in pg.inner_text('[data-act=closePast]'))
    ck('«Начать смену» скрыта, пока прошлая не закрыта', pg.locator('.shs [data-act=shift]').count() == 0 and 'после закрытия' in pg.inner_text('#view'))
    E("() => { window.N0 = REQ.filter(r => r.action === 'shiftEnd').length; const _a = window.api; window.api = (...x) => new Promise(r => setTimeout(() => r(_a(...x)), 700)); }")
    pg.click('[data-act=closePast]'); pg.wait_for_timeout(100)
    ck('сразу после нажатия — «⏳ Закрываю…», кнопка неактивна', 'Закрываю' in pg.inner_text('[data-act=closePast]') and pg.locator('[data-act=closePast]').is_disabled())
    E("() => { const b = document.querySelector('[data-act=closePast]'); b.disabled = false; b.click(); b.click(); }"); pg.wait_for_timeout(1800)
    n = E("() => REQ.filter(r => r.action === 'shiftEnd').length - N0")
    ck('повторные нажатия не отправляют второй запрос (1 shiftEnd)', n == 1, n)
    r = E("d => BOOK.s['Смены'].d.slice(1).filter(r => r && String(r[0]).slice(0, 10) === d && String(r[1]) === ME).map(r => String(r[3]).replace(/^'/, ''))", yd)
    ck('в листе «Смены» уход 02:00 (SHIFT21: начата после 20:00 — по правилу робота, без ввода времени)', r == ['02:00'], r)
    ck('после закрытия — зелёная «▶ Начать смену» (start2)', pg.locator('.shs [data-act=shift].start2').count() == 1 and '▶' in pg.inner_text('.shs [data-act=shift]'))
    m = E("() => MOCK_API({ action: 'mini' }).data")
    ck('mini после закрытия: pastOpen = null', m.get('pastOpen') is None, m)
    ck('Android: новый день → перечитать, даже если VER не менялся', 'day.equals(Api.prefs(c).getString("day"' in JAVA and 'putString("day", day)' in JAVA)
    ck('Android: вне смены опрос раз в 15 мин (не отменяется)', 'on ? 180000 : 900000' in JAVA and 'am.cancel(p)' not in JAVA)
    ck('Android: шторка «⚠ Смена … не закрыта» по pastOpen', 'optJSONObject("pastOpen")' in JAVA and 'не закрыта' in JAVA)
    ck('без ошибок', not errs, errs[:3])
    b.close()
print('ИТОГ', sum(res), '/', len(res)); sys.exit(0 if all(res) else 1)
