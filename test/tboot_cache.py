#!/usr/bin/env python3
# tboot_cache: Akrix Job — вход: копия последних данных на телефоне сразу, свежая перечитка фоном (BOOT-CACHE, 29.11.2026).
#  Сервер — настоящий Code.gs в браузере (мок Apps Script из tjob_reg.py); boot задержан на 2 с.
#  python3 test/tboot_cache.py [index.html] [server/Code.gs]
import sys, pathlib, json, re, time
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ROOT / 'index.html').resolve()
GS = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else ROOT / 'server/Code.gs').read_text(encoding='utf-8'); res = []
def ck(n, c, d=''): res.append(bool(c)); print(('OK   ' if c else 'FAIL ') + n, '' if c else d)
SRC = (ROOT / 'test' / 'tjob_reg.py').read_text(encoding='utf-8')
INIT = re.search(r'INIT = r"""(.*?)""" % json\.dumps\(GS\)', SRC, re.S).group(1) % json.dumps(GS)
INIT = INIT.replace("REQ.length = 0; })();", """REQ.length = 0; window.BOOT_CACHE_TEST = true; const M0 = window.MOCK_API;
  window.MOCK_API = b => { const d = b.action === 'boot' && /tdelay=1/.test(location.search) ? 2000 : 0; window.LOG = (window.LOG || []); LOG.push([b.action, Math.round(performance.now())]);
    return d ? new Promise(r => setTimeout(() => r(M0(b)), d)) : M0(b); }; })();""")
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 412, 'height': 900}, device_scale_factor=2); ctx.add_init_script(INIT); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); E = pg.evaluate
    url = PAGE.as_uri() + '?key=' + 'a' * 48
    pg.goto(url); pg.wait_for_function('() => typeof BOOT_OK !== "undefined" && BOOT_OK', timeout=20000); pg.wait_for_timeout(300)
    ck('первый вход: данные с сервера, копия сохранена на телефоне', E("() => Object.keys(localStorage).some(k => k.startsWith('akxBoot:'))") and not E("document.body.classList.contains('stale')"))
    tabs0 = E("() => [...document.querySelectorAll('#tabs [data-tab]')].map(b => b.dataset.tab)")
    t0 = time.time(); pg.goto(url + '&tdelay=1'); pg.wait_for_function("() => typeof ME !== 'undefined' && ME && document.querySelectorAll('#tabs [data-tab]').length", timeout=20000); t1 = time.time() - t0
    st = E("() => ({ stale: document.body.classList.contains('stale'), ok: BOOT_OK, view: document.getElementById('view').innerText.slice(0, 60), tabs: [...document.querySelectorAll('#tabs [data-tab]')].map(b => b.dataset.tab) })")
    ck('повторный вход: экран из копии сразу (< 1,5 с при boot 2 с), полоска «обновляется», вкладки те же', t1 < 1.5 and st['stale'] and not st['ok'] and 'Загрузка' not in st['view'] and st['tabs'] == tabs0, [t1, st])
    w = E("() => { const t = performance.now(); return api('pairCode').then(() => 'ok', e => String(e.message || e)).then(r => ({ r, dt: Math.round(performance.now() - t), ok: BOOT_OK })); }")
    ck('запись, пока на экране копия, — ждёт свежих данных (уходит после boot)', w['ok'] and w['dt'] > 800, w)
    pg.wait_for_function('() => BOOT_OK', timeout=20000); pg.wait_for_timeout(200)
    ck('свежие данные пришли — полоска снята', not E("document.body.classList.contains('stale')"))
    lg = E('LOG'); ib = [i for i, x in enumerate(lg) if x[0] == 'boot']; ip = [i for i, x in enumerate(lg) if x[0] == 'pairCode']
    ck('порядок на сервере: boot, затем запись', ib and ip and ib[0] < ip[0], lg)
    E("Object.keys(localStorage).filter(k => k.startsWith('akxBoot:')).forEach(k => localStorage.removeItem(k))"); pg.goto(url + '&tdelay=1&x=2'); pg.wait_for_timeout(600)
    ck('копии нет — «Загрузка…», как раньше', 'Загрузка' in E("document.getElementById('view').innerText"))
    ck('без ошибок', not errs, errs[:3])
    b.close()
print('ИТОГ', sum(res), '/', len(res)); sys.exit(0 if all(res) else 1)
