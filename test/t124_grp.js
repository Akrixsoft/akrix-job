// t124_grp: Akrix Job — T-124 (Дмитрий 16.12): группа операций клиента — «в группу» вместо ▶ у руководителя, полоса группы, лист, отметка разом (общие и по модулям).
//  node test/t124_grp.js  (playwright; сервер — настоящий Code.gs в браузере, база — из tjob_reg.py + заказы одного клиента)
const {chromium}=require('playwright'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'..'),GS=fs.readFileSync(ROOT+'/server/Code.gs','utf8'),SRC=fs.readFileSync(ROOT+'/test/tjob_reg.py','utf8');
let INIT=SRC.match(/INIT = r"""([\s\S]*?)""" % json\.dumps\(GS\)/)[1].replace('%s',()=>JSON.stringify(GS)).replace(/%%/g,'%');
INIT=INIT.replace("REQ.length = 0; })();",`{ const Z=BOOK.s['Заказы']; Z.d[0][12]='Готовые плиты · korpus'; const k=Z.d.findIndex(r=>String(r[0]).replace(/^'/,'')==='К 2111'); Z.d[k][3]='%'; Z.d[k][4]='Кухни, комоды'; Z.d[k][12]=9000;
  const r=new Array(27).fill(''); r[0]="'К 2112"; r[1]='Костя'; r[2]='Шкаф'; r[3]='%'; r[4]='Кухни, комоды'; r[5]=6000; r[11]='в работе'; r[12]=6000; Z.appendRow(r);
  const r2=new Array(27).fill(''); r2[0]="'Б 0912"; r2[1]='Бека'; r2[2]='Шкаф'; r2[3]='%'; r2[4]='Кухни, комоды'; r2[5]=3000; r2[11]='в работе'; r2[12]=3000; Z.appendRow(r2);
  BOOK.s['Операции'].d=[['h'],['%','korpus','Корпус (система %)','','dost','Доставка деталей',0.32,'','','','простая'],['%','korpus','Корпус (система %)','','sort','Сортировка',0.30,'','','','простая'],['%','korpus','Корпус (система %)','','pris','Присадка, разметка, фрезеровка',4.61,'','','','pris'],['%','korpus','Корпус (система %)','','mont','Монтаж',5,'','','','mont']];
  BOOK.s['Модули'].d=[['h'],["'К 2112",'korpus','М1',3,'из проекта','М1','m1'],["'К 2112",'korpus','М2',2,'из проекта','М2','m2']];
  { const P=BOOK.s['Параметры']; P.d=P.d||[]; P.appendRow(['Оплата по модулям с','2026-12-01']); } }
  REQ.length = 0; })();`);
let ok=0,bad=0;const ck=(n,c,d='')=>{c?ok++:bad++;console.log((c?'OK   ':'FAIL ')+n,c?'':d)};
(async()=>{const b=await chromium.launch(),errs=[];
 for(const [w,h,tag] of [[390,844,'тел'],[1440,900,'ПК']]){
  const c=await b.newContext({viewport:{width:w,height:h}});await c.addInitScript(INIT);const p=await c.newPage();p.on('pageerror',e=>errs.push(String(e)));
  await p.goto('file://'+ROOT+'/index.html?key='+'a'.repeat(48));await p.waitForTimeout(1800);
  const E=(f,a)=>p.evaluate(f,a);
  const open=async id=>{ await E(id=>{S.role='boss';S.tab='borders';S.openOrd=id;S.grpOpen=false;render();},id); await p.waitForTimeout(300); };
  await open('К 2111');
  ck(tag+': у руководителя вместо ▶ — кнопка «в группу»', await E(()=>!!document.querySelector('.tgrp[data-grp="К 2111|korpus.sort"]')&&!document.querySelector('.pccard .tplay, .regc .tplay')));
  await p.click('.tgrp[data-grp="К 2111|korpus.sort"]'); await p.waitForTimeout(200);
  ck(tag+': операция в группе — кнопка жёлтая', await E(()=>document.querySelector('.tgrp[data-grp="К 2111|korpus.sort"]').classList.contains('on')));
  ck(tag+': полоса группы видна', await E(()=>/Костя/.test(document.querySelector('.grpbar')?.textContent||'')));
  await open('К 2112'); await p.click('.tgrp[data-grp="К 2112|korpus.sort"]'); await p.click('.tgrp[data-grp="К 2112|korpus.pris"]'); await p.waitForTimeout(200);
  ck(tag+': в группе 3 операции двух заказов', await E(()=>grpItems().length===3&&/3 опер\. · 2 зак\./.test(document.querySelector('.grpbar').textContent)));
  if(tag==='тел'){ await open('Б 0912'); await p.click('.tgrp[data-grp="Б 0912|korpus.sort"]'); await p.waitForTimeout(200);
    ck('другой клиент — новая группа', await E(()=>grpGet().client==='Бека'&&grpItems().length===1));
    await p.click('.tgrp[data-grp="Б 0912|korpus.sort"]'); await open('К 2111'); await p.click('.tgrp[data-grp="К 2111|korpus.sort"]'); await open('К 2112'); await p.click('.tgrp[data-grp="К 2112|korpus.sort"]'); await p.click('.tgrp[data-grp="К 2112|korpus.pris"]'); await p.waitForTimeout(200); }
  await p.click('.grpbar'); await p.waitForTimeout(300);
  ck(tag+': лист группы открыт, кнопка неактивна без людей', await E(()=>!!document.querySelector('.gsheet')&&document.querySelector('[data-grpact=do]').disabled));
  if(tag==='тел') await p.screenshot({path:require('os').tmpdir()+'/t124_sheet.png'});
  const ws=await E(()=>WORKERS.slice(0,2)); for(const x of ws) await p.click(`[data-grpwho="${x}"]`);
  await p.fill('#grp-date','2026-12-15'); await p.dispatchEvent('#grp-date','change'); await p.waitForTimeout(200);
  REQ0=await E(()=>REQ.length); await p.click('[data-grpact=do]'); await p.waitForTimeout(1500);
  const R=await E(n=>REQ.slice(n).filter(q=>q.action==='mark'||q.action==='markMany'),REQ0);
  const flat=R.flatMap(q=>q.items||[q]);
  ck(tag+': сортировка отмечена в обоих заказах с датой 15.12', ['К 2111','К 2112'].every(o=>flat.some(q=>q.order===o&&q.op==='sort'&&q.mode==='boss'&&(q.date==='2026-12-15'))), JSON.stringify(flat).slice(0,400));
  ck(tag+': присадка по модулям — оба модуля на двоих', flat.filter(q=>q.order==='К 2112'&&q.op==='pris').length===2&&flat.filter(q=>q.order==='К 2112'&&q.op==='pris').every(q=>q.partner===ws.join(',')), JSON.stringify(flat.filter(q=>q.op==='pris')));
  ck(tag+': метка группы ушла на сервер (столбец M)', flat.some(q=>q.order==='К 2111'&&/К 2111/.test(q.gtag||'')&&/К 2112/.test(q.gtag||'')), JSON.stringify(flat[0]));
  ck(tag+': сервер записал «Группа» в лист «Отметки»', await E(()=>BOOK.s['Отметки'].d[0][12]==='Группа'&&BOOK.s['Отметки'].d.some(r=>/К 2112/.test(String(r[12]||'')))));
  await open('К 2111'); ck(tag+': в строке операции — значок 👥 без слова', await E(()=>(document.querySelector('.gtagc')?.textContent||'')==='👥'));
  await E(()=>reload()); await p.waitForTimeout(1500); await open('К 2112'); ck(tag+': значок держится после перечитки с сервера', await E(()=>!!document.querySelector('.gtagc')));
  ck(tag+': группа очищена, полосы нет', await E(()=>grpItems().length===0&&!document.querySelector('.grpbar')));
  ck(tag+': операции выполнены (100%)', await E(()=>{const a=ORDERS.find(o=>o.id==='К 2111'),bb=ORDERS.find(o=>o.id==='К 2112');return a.lines[0].prog.sort>=100&&bb.lines[0].prog.sort>=100&&bb.lines[0].prog.pris>=100;}));
  await E(()=>{S.role='emp';S.tab='today';S.onShift=false;render();}); await p.waitForTimeout(200); const sb=await p.$('[data-act=shift]'); if(sb){ await sb.click(); await p.waitForTimeout(600); }
  ck(tag+': при открытии смены нет окна «Чем займёшься?»', await E(()=>!S.startPick&&!/Чем займёшься/.test(document.getElementById('view').textContent)));
  await E(()=>{S.role='emp';S.tab='orders';render();}); await p.waitForTimeout(300);
  await E(()=>{S.role='emp';S.tab='orders';S.openOrd='Б 0912';render(); document.querySelectorAll('details').forEach(d=>d.open=true);}); await p.waitForTimeout(300);
  ck(tag+': у сотрудника ▶ нет, есть «в группу»', await E(()=>!document.querySelector('.tplay')&&!!document.querySelector('.tgrp')), await E(()=>document.querySelectorAll('.tplay').length+'/'+document.querySelectorAll('.tgrp').length));
  if(tag==='тел'){ await E(()=>{ grpToggle('Б 0912|korpus.dost'); S.grpOpen=true; render(); }); await p.waitForTimeout(200);
    ck('сотрудник: лист группы, отметивший — он сам, даты нет', await E(()=>!!document.querySelector('.gsheet')&&!document.getElementById('grp-date')&&S.grpWho.includes(ME)));
    const n0=await E(()=>REQ.length); await E(()=>{ S.onShift=true; render(); }); await p.click('[data-grpact=do]'); await p.waitForTimeout(1500);
    const fl=(await E(n=>REQ.slice(n).filter(q=>q.action==='mark'||q.action==='markMany'),n0)).flatMap(q=>q.items||[q]);
    ck('сотрудник: доставка Б 0912 отмечена группой', fl.some(q=>q.order==='Б 0912'&&q.op==='dost'&&q.gtag), JSON.stringify(fl).slice(0,300)); }
  await c.close(); }
 console.log('ошибки',errs.slice(0,3),'итог',ok,'/',ok+bad);await b.close();process.exit(bad?1:0)})();
var REQ0;
