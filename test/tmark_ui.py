#!/usr/bin/env python3
# tmark_ui: Akrix Job — MARK (29.11.2026): метки участников 2×2 вместо кружка; владелец тёмно-жёлтый, таймер — жирный, выполнено — приглушено,
#  >4 — три + «+N», пусто — крупный «+»; «Люди → Доступ»: поле метки [__][_], смена метки = смена ID во всех листах. Сервер — НАСТОЯЩИЙ Code.gs (мок из tjob_reg.py).
#  python3 test/tmark_ui.py [index.html] [server/Code.gs]
import sys, pathlib, json, re
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ROOT / 'index.html').resolve()
GS = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else ROOT / 'server/Code.gs').read_text(encoding='utf-8'); res = []
def ck(n, c, d=''): res.append(bool(c)); print(('OK   ' if c else 'FAIL ') + n, '' if c else d)
SRC = (ROOT / 'test' / 'tjob_reg.py').read_text(encoding='utf-8')
INIT = re.search(r'INIT = r"""(.*?)""" % json\.dumps\(GS\)', SRC, re.S).group(1) % json.dumps(GS)
INIT = INIT.replace("getProperty: k => props[k] ?? null,", "getProperty: k => props[k] ?? null, getProperties: () => Object.assign({}, props),")
INIT = INIT.replace("props['AK_' + KB] = 's1';", "props['AK_' + KB] = 'Di[M]';")
INIT = INIT.replace("['s1', 'Дмитрий', '', '', ROLE, '', 'да'], ['s2', 'Гия', '', '', 'сборщик', '', 'да'], ['s3', 'Ника', '', '', 'сборщик', '', 'да']",
  "['Di[M]', 'Димитрий', '', '', ROLE, '', 'да'], ['Ге[К]', 'Георгий', '', '', 'сборщик', '', 'да'], ['Ге[Т]', 'Георгий', '', '', 'сборщик', '', 'да'], ['Вл', 'Влад', '', '', 'сборщик', '', 'да'], ['Ар', 'Артур', '', '', 'помощник', '', 'да'], ['s6', 'Егор', '', '', 'помощник', '', 'да']")
INIT = INIT.replace("REQ.length = 0; })();", """const Z = BOOK.s['Заказы']; Z.d[0][12] = 'Корпус, м² · korpus'; Z.d[1][12] = 10;
  BOOK.s['Операции'].d = [['h'], ['м²', 'korpus', 'Готовые плиты', 30, 'dost', 'Доставка деталей', 10], ['м²', 'korpus', 'Готовые плиты', 30, 'razg', 'Разгрузка', 10], ['м²', 'korpus', 'Готовые плиты', 30, 'sort', 'Сортировка', 10],
    ['м²', 'korpus', 'Готовые плиты', 30, 'pris', 'Присадка, разметка, фрезеровка', 40], ['м²', 'korpus', 'Готовые плиты', 30, 'sbor', 'Сборка транспортируемых модулей', 30]];
  BOOK.s['Модули'].d = [['h'], ["'К 2111", 'korpus', 'М1', 5], ["'К 2111", 'korpus', 'М2', 5]];
  const T = BOOK.s['Взятые задачи'], tk = (w, op, a) => T.appendRow(['2026-11-29 09:00', w, "'К 2111", 'korpus.' + op, a]);
  tk('Di[M]', 'dost', 'взял'); tk('Вл', 'razg', 'взял'); tk('Ар', 'razg', 'подключён Вл'); tk('Ге[К]', 'razg', 'подключён Вл');
  tk('Ге[Т]', 'pris', 'взял'); ['Di[M]', 'Вл', 'Ар', 'Ге[К]'].forEach(w => tk(w, 'pris', 'подключён Ге[Т]')); tk('Di[M]', 'sbor', 'взял'); tk('Ге[К]', 'sbor', 'подключён Di[M]'); tk('s6', 'sbor', 'подключён Di[M]');
  const TM = BOOK.s['Время'], now = new Date(Date.now() - 20 * 6e4), z = n => String(n).padStart(2, '0'), at = now.getFullYear() + '-' + z(now.getMonth() + 1) + '-' + z(now.getDate()) + ' ' + z(now.getHours()) + ':' + z(now.getMinutes());
  TM.appendRow([at, 'Ар', "'К 2111", 'korpus.razg', '', '']); TM.appendRow([at, 'Ге[К]', "'К 2111", 'korpus.sbor', '', '']);
  REQ.length = 0; })();""")
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 412, 'height': 900}, device_scale_factor=2); ctx.add_init_script(INIT); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); E = pg.evaluate
    pg.goto(PAGE.as_uri() + '?key=' + 'a' * 48); pg.wait_for_timeout(1500)
    oi = E("() => ORDERS.findIndex(o => o.id === 'К 2111')")
    E("oi => tickWhole(oi, 'korpus.dost', true)", oi); pg.wait_for_timeout(900)
    E("() => { S.openOrd = 'К 2111'; render(); }"); pg.wait_for_timeout(400)
    cell = lambda op: E("""op => { const r = [...document.querySelectorAll('.trow')].find(x => x.querySelector('.tchk').dataset.op === 'korpus.' + op); const b = r && r.querySelector('.tppl-btn');
      return b && { cls: b.className, marks: [...b.querySelectorAll('.mk')].map(m => ({ t: m.textContent, sup: (m.querySelector('sup') || {}).textContent || '', own: m.classList.contains('own'), run: m.classList.contains('run'),
        w: getComputedStyle(m).fontWeight, c: getComputedStyle(m).color, op: getComputedStyle(m).opacity })), plus: !!b.querySelector('svg.mkplus'), w: b.getBoundingClientRect().width, h: b.getBoundingClientRect().height, fs: getComputedStyle(b).fontSize,
        tn: getComputedStyle(r.querySelector('.tn')).fontSize, tnw: r.querySelector('.tn').getBoundingClientRect().width }; }""", op)
    d = cell('dost'); ck('выполнено (доставка): метка Di·M владельца, приглушена', d and [m['t'] for m in d['marks']] == ['DiM'] and d['marks'][0]['sup'] == 'M' and d['marks'][0]['own'] and float(d['marks'][0]['op']) < .6, d)
    r = cell('razg'); ck('разгрузка: Вл — владелец первым, затем Ар, Ге[К]', r and [m['t'] for m in r['marks']] == ['Вл', 'Ар', 'ГеК'] and r['marks'][0]['own'] and not r['marks'][1]['own'], r)
    ck('…цвет владельца тёмно-жёлтый (#ad8000), остальные чёрные', r['marks'][0]['c'] == 'rgb(173, 128, 0)' and r['marks'][1]['c'] == 'rgb(20, 26, 31)', [m['c'] for m in r['marks']])
    ck('…у Ар идёт таймер — жирный, остальные обычные', r['marks'][1]['run'] and r['marks'][1]['w'] == '700' and r['marks'][0]['w'] == '400' and r['marks'][2]['w'] == '400', [m['w'] for m in r['marks']])
    ck('…шрифт меток = шрифт названия операции (14px)', r['fs'] == r['tn'] == '14px', [r['fs'], r['tn']])
    s = cell('sort'); ck('сортировка: никого — крупный «+» 36×36', s and s['plus'] and not s['marks'] and 'mkadd' in s['cls'] and abs(s['w'] - 36) < 1, s)
    q = cell('pris'); ck('присадка: 5 человек → Ге[Т] (владелец) + 2 + «+2»', q and [m['t'] for m in q['marks']] == ['ГеТ', 'DiM', 'Вл', '+2'] and q['marks'][0]['own'], q and [m['t'] for m in q['marks']])
    ck('…сетка 2×2: высота 36 px, ширина ≤ 60 px', q['h'] <= 36.5 and q['w'] <= 60, [q['w'], q['h']])
    g = cell('sbor'); ck('сборка: Di (владелец), Ге[К] жирный (таймер), Егор со старым ID s6 — «Ег»', g and [m['t'] for m in g['marks']] == ['DiM', 'ГеК', 'Ег'] and g['marks'][1]['w'] == '700', g and g['marks'])
    ck('без горизонтальной прокрутки', E("() => document.documentElement.scrollWidth <= window.innerWidth + 1"))
    pg.locator('details.ord[open] .tg').screenshot(path='/tmp/tmark_ops.png')
    # «Имя (метка)» на других экранах
    ck('PEOPLE: «Георгий (Ге·К)», «Егор (Ег)»', E("() => PEOPLE['Ге[К]']") == 'Георгий (Ге·К)' and E("() => PEOPLE['s6']") == 'Егор (Ег)', E("() => PEOPLE"))
    # Люди → Доступ: смена метки старому s6
    pg.click('#tabs [data-tab=staff]'); pg.wait_for_timeout(300); pg.click('[data-act=stOpen]'); pg.wait_for_timeout(900)
    t = pg.inner_text('#view'); ck('Доступ: у Егора (s6) «задай метку»', 'задай метку' in t, t[-500:])
    pg.click('[data-act=stMk][data-p="s6"]'); pg.wait_for_timeout(200)
    pg.fill('#stm-b', ''); pg.type('#stm-b', 'Ге'); ck('после двух символов курсор в скобках [ ]', E("() => document.activeElement && document.activeElement.id") == 'stm-i')
    pg.click('[data-act=stMkSave][data-p="s6"]'); pg.wait_for_timeout(900)
    ck('метка Ге занята двумя Георгиями? нет — «Ге» без индекса свободна → принята', E("() => BOOK.s['Сотрудники'].d.some(r => r[0] === 'Ге' && r[1] === 'Егор')"), pg.inner_text('#view')[-300:])
    pg.click('[data-act=stMk][data-p="Ге"]'); pg.wait_for_timeout(200); pg.fill('#stm-b', 'ГЕ'); pg.fill('#stm-i', 'к'); pg.click('[data-act=stMkSave][data-p="Ге"]'); pg.wait_for_timeout(900)
    ck('«ГЕ[к]» = занятая «Ге[К]» → ⚠ и введённое не стёрто', 'занята (Георгий)' in pg.inner_text('#view') and pg.input_value('#stm-b') == 'ГЕ', pg.inner_text('#view')[-300:])
    pg.fill('#stm-b', 'Ег'); pg.fill('#stm-i', ''); pg.click('[data-act=stMkSave][data-p="Ге"]'); pg.wait_for_timeout(1200)
    ck('Ге → Ег: в листах «Взятые задачи» ссылка ушла за меткой', E("() => BOOK.s['Взятые задачи'].d.some(r => r[1] === 'Ег') && !BOOK.s['Взятые задачи'].d.some(r => r[1] === 's6' || r[1] === 'Ге')"))
    ck('экран перечитан: PEOPLE["Ег"] = «Егор (Ег)»', E("() => PEOPLE['Ег']") == 'Егор (Ег)', E("() => PEOPLE"))
    pg.screenshot(path='/tmp/tmark_staff.png', full_page=False)
    # новый сотрудник: метка из имени, индекс при занятости
    pg.click('[data-act=stMk][data-p="Вл"]'); pg.wait_for_timeout(200); pg.fill('#st-n', 'Владимир'); pg.locator('#st-n').evaluate("e => e.closest('.sec, section, .tile') ? e.closest('.sec, section, .tile').scrollIntoView() : e.scrollIntoView()"); pg.screenshot(path='/tmp/tmark_form.png'); pg.click('[data-act=stMk][data-p=""]'); pg.wait_for_timeout(200); pg.fill('#st-n', 'Владимир')
    ck('имя → метка подставилась «Вл»', pg.input_value('#st-b') == 'Вл')
    pg.fill('#st-t', '@vova_x'); pg.click('[data-act=stAdd]'); pg.wait_for_timeout(900)
    ck('«Вл» занята → ⚠ про индекс, поля сохранены', 'добавь индекс' in pg.inner_text('#view') and pg.input_value('#st-n') == 'Владимир', pg.inner_text('#view')[:400])
    pg.fill('#st-i', 'Д'); pg.click('[data-act=stAdd]'); pg.wait_for_timeout(1200)
    ck('с индексом → ID «Вл[Д]»', E("() => BOOK.s['Сотрудники'].d.some(r => r[0] === 'Вл[Д]' && r[1] === 'Владимир')"))
    ck('без ошибок', not errs, errs[:3])
    b.close()
print('ИТОГ', sum(res), '/', len(res)); sys.exit(0 if all(res) else 1)
