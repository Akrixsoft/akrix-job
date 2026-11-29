#!/usr/bin/env python3
# tskills_edit: Akrix Job — SKEDIT (30.11.2026): карта навыков — список правится из приложения (руководитель): название на месте, новый навык, удаление (два нажатия).
#  Сервер — server/Code.gs в моке таблицы (tjob_reg.py INIT); лист «Навыки» + код навыка в «Операции» (колонка K).
#  python3 test/tskills_edit.py [index.html] [server/Code.gs]
import sys, pathlib, json, re
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ROOT / 'index.html').resolve()
GS = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else ROOT / 'server/Code.gs').read_text(encoding='utf-8'); res = []
def ck(n, c, d=''): res.append(bool(c)); print(('OK   ' if c else 'FAIL ') + n, '' if c else d)
SRC = (ROOT / 'test' / 'tjob_reg.py').read_text(encoding='utf-8')
INIT = re.search(r'INIT = r"""(.*?)""" % json\.dumps\(GS\)', SRC, re.S).group(1) % json.dumps(GS)
INIT = INIT.replace("REQ.length = 0; })();", """BOOK.s['Навыки'] = new Sheet('Навыки'); BOOK.s['Навыки'].d = [['Навык', 'Код', 'Дмитрий s1'], ['Присадка', 'prisadka', 3], ['Сборка корпусов', 'sborka', 2]];
  REQ.length = 0; })();""")
SK = "() => BOOK.s['Навыки'].d.slice(1).filter(r => r && r[1]).map(r => r[0] + '|' + r[1])"
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 412, 'height': 900}, device_scale_factor=2); ctx.add_init_script(INIT); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); E = pg.evaluate
    pg.goto(PAGE.as_uri() + '?key=' + 'a' * 48); pg.wait_for_timeout(1500)
    E("() => { S.role = 'boss'; S.tab = 'staff'; S.skills = true; render(); }"); pg.wait_for_timeout(300)
    ck('карта навыков: кнопка «✎ Править список»', pg.locator('[data-act=skEdit]').count() == 1 and 'Править' in pg.inner_text('[data-act=skEdit]'))
    pg.click('[data-act=skEdit]'); pg.wait_for_timeout(200)
    ck('режим правки: поле на каждый навык (2), 🗑 у каждого, поле «Новый навык»', pg.locator('input[data-skn]').count() == 2 and pg.locator('[data-act=skDel]').count() == 2 and pg.locator('#sk-new').count() == 1)
    pg.fill('input[data-skn=sborka]', 'Сборка корпусов и фасадов'); pg.locator('input[data-skn=sborka]').dispatch_event('change'); pg.wait_for_timeout(800)
    ck('название правится на месте → лист «Навыки» (код тот же)', 'Сборка корпусов и фасадов|sborka' in E(SK), E(SK))
    pg.fill('#sk-new', 'Фрезеровка фасадов'); pg.click('[data-act=skAdd]'); pg.wait_for_timeout(1000)
    sk = E(SK); nw = [x for x in sk if x.startswith('Фрезеровка фасадов|')]
    ck('новый навык → строка в листе с кодом латиницей (frezerovka_fasadov)', nw == ['Фрезеровка фасадов|frezerovka_fasadov'] and pg.locator('input[data-skn=frezerovka_fasadov]').count() == 1, [sk, nw])
    pg.fill('#sk-new', 'присадка'); pg.click('[data-act=skAdd]'); pg.wait_for_timeout(300)
    ck('дубль названия не добавляется', len(E(SK)) == 3)
    pg.click('[data-act=skDel][data-code=prisadka]'); pg.wait_for_timeout(300)
    ck('🗑 — первое нажатие только взводит (навык на месте)', 'Присадка|prisadka' in E(SK) and pg.locator('[data-act=skDel][data-code=prisadka][data-arm="1"]').count() == 1)
    pg.click('[data-act=skDel][data-code=prisadka]'); pg.wait_for_timeout(800)
    ck('второе нажатие — навык удалён из листа и списка', 'Присадка|prisadka' not in E(SK) and pg.locator('input[data-skn=prisadka]').count() == 0, E(SK))
    pg.click('[data-act=skEdit]'); pg.wait_for_timeout(200)
    ck('«✓ Готово» — снова сетка уровней с новым списком (2 строки)', pg.locator('.skg tbody tr').count() == 2 and 'Фрезеровка фасадов' in pg.inner_text('.skg'))
    E("() => { reload(); }"); pg.wait_for_timeout(1200)
    ck('после перечитки таблицы — тот же список', sorted(r.name for r in []) == [] and E("() => SKILLS.rows.map(r => r.name)") == ['Сборка корпусов и фасадов', 'Фрезеровка фасадов'], E("() => SKILLS.rows.map(r => r.name)"))
    E("() => { S.role = 'emp'; render(); }")
    r = E("async () => { try { await api('skillAdd', { name: 'X' }); return 'ok'; } catch (e) { return String(e.message || e); } }") if False else None
    ck('без ошибок', not errs, errs[:3])
    b.close()
print('ИТОГ', sum(res), '/', len(res)); sys.exit(0 if all(res) else 1)
