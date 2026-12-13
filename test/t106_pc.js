// t106_pc: Akrix Job — T-106 + T-109 этап 2 «Люди» (Дмитрий 12.12): ПК-раскладка руководителя («Заказы», «Реестр») и поиск (фильтр сразу, ×, Esc, регистр, номер без пробела, латиница, раскладка). Телефон — тот же поиск.
//  node test/t106_pc.js  (нужен playwright; сервер — настоящий Code.gs в браузере, данные — из tjob_reg.py)
const {chromium}=require('playwright'),fs=require('fs');
const path=require('path'),ROOT=path.resolve(__dirname,'..');
const GS=fs.readFileSync(ROOT+'/server/Code.gs','utf8'),SRC=fs.readFileSync(ROOT+'/test/tjob_reg.py','utf8');
const INIT=SRC.match(/INIT = r"""([\s\S]*?)""" % json\.dumps\(GS\)/)[1].replace('%s',()=>JSON.stringify(GS)).replace(/%%/g,'%');
let ok=0,bad=0;const ck=(n,c,d='')=>{c?ok++:bad++;console.log((c?'OK   ':'FAIL ')+n,c?'':d)};
(async()=>{const b=await chromium.launch(),errs=[];
async function pg(w,h){const c=await b.newContext({viewport:{width:w,height:h}});await c.addInitScript(INIT);const p=await c.newPage();p.on('pageerror',e=>errs.push(String(e)));await p.goto('file://'+ROOT+'/index.html?key='+'a'.repeat(48));await p.waitForTimeout(1800);return p;}
const vis=(p)=>p.evaluate(()=>[...document.querySelectorAll('.rgls .rgc')].filter(x=>x.offsetParent).map(x=>x.querySelector('.rgt b').textContent));
for(const [w,h,tag] of [[390,844,'тел'],[1440,900,'ПК']]){
 const p=await pg(w,h); await p.evaluate(()=>{S.role='boss';S.tab='reg';render();}); await p.waitForTimeout(900);
 const typ=async s=>{await p.fill('#reg-q','');await p.type('#reg-q',s,{delay:20});await p.waitForTimeout(150);};
 await typ('лиси'); ck(tag+' реестр «лиси» → Лиси видна (группа «Выполненные» раскрыта)', JSON.stringify(await vis(p))==='["Лиси"]', await vis(p));
 ck(tag+' фокус остаётся в поле после ввода', await p.evaluate(()=>document.activeElement&&document.activeElement.id==='reg-q'));
 ck(tag+' итоги — по найденным', await p.evaluate(()=>document.querySelector('.rgk b').textContent.replace(/\s/g,''))==='12400');
 await typ('ЛИСИ'); ck(tag+' регистр не важен', JSON.stringify(await vis(p))==='["Лиси"]');
 await typ('к2111'); ck(tag+' номер без пробела «к2111» → Костя', JSON.stringify(await vis(p))==='["Костя"]', await vis(p));
 await typ('k 2111'); ck(tag+' латинская k → Костя', JSON.stringify(await vis(p))==='["Костя"]', await vis(p));
 await typ('rjcnz'); ck(tag+' английская раскладка «rjcnz» → Костя', JSON.stringify(await vis(p))==='["Костя"]', await vis(p));
 await typ('выполн'); ck(tag+' по статусу «выполн» → Лиси', JSON.stringify(await vis(p))==='["Лиси"]', await vis(p));
 await typ('zzzq'); ck(tag+' нет совпадений → «Ничего не найдено»', await p.evaluate(()=>/Ничего не найдено/.test(document.querySelector('.rgls').textContent)));
 await p.click('.srx[data-srx=reg-q]'); await p.waitForTimeout(200);
 ck(tag+' × очищает поле и фильтр', await p.evaluate(()=>document.getElementById('reg-q').value==='' && RG.q===''));
 await typ('кост'); await p.click('.rgch[data-v=all]'); await p.waitForTimeout(300); ck(tag+' фильтр держится после перерисовки', JSON.stringify(await vis(p))==='["Костя"]', await vis(p));
 await p.focus('#reg-q'); await p.keyboard.press('Escape'); await p.waitForTimeout(200); ck(tag+' Esc очищает', await p.evaluate(()=>RG.q===''));
 ck(tag+' «Выполненные» не запомнены открытыми из-за поиска', await p.evaluate(()=>RG.doneOpen===false));
 if(tag==='ПК'){
  await typ('кост'); await p.click('.rgls .rgh'); await p.waitForTimeout(400);
  ck('ПК реестр: карточка справа', await p.evaluate(()=>!!document.querySelector('#pcside .pcard .rgb')));
  await p.fill('#pcside [data-rf=sum]','500'); await p.click('#pcside [data-ract=pay]'); await p.waitForTimeout(800);
  ck('ПК реестр: «Записать» из правой карточки → finAdd 500', await p.evaluate(()=>REQ.some(q=>q.action==='finAdd'&&+q.sum===500)), await p.evaluate(()=>JSON.stringify(REQ.slice(-2))));
  await p.evaluate(()=>{S.tab='borders';render();}); await p.waitForTimeout(500);
  await p.type('#ord-q','rjcnz',{delay:20}); await p.waitForTimeout(150); ck('ПК заказы: поиск «rjcnz» → 1 строка', await p.evaluate(()=>document.querySelectorAll('tr[data-pc=o]').length)===1);
  await p.fill('#ord-q',''); await p.type('#ord-q','zzz',{delay:20}); await p.waitForTimeout(150); ck('ПК заказы: нет совпадений', await p.evaluate(()=>/Ничего не найдено/.test(document.querySelector('.pct').textContent)));
  await p.click('.srx[data-srx=ord-q]'); await p.waitForTimeout(150);
  await p.click('tr[data-pc=o]'); await p.waitForTimeout(400); ck('ПК заказы: карточка справа с реестром', await p.evaluate(()=>!!document.querySelector('.pcside .pccard .pcreg [data-ract=pay]')));
  await p.fill('.pcreg [data-rf=sum]','700'); await p.click('.pcreg [data-ract=pay]'); await p.waitForTimeout(800);
  ck('ПК заказы: «Записать» в карточке заказа → finAdd 700', await p.evaluate(()=>REQ.some(q=>q.action==='finAdd'&&+q.sum===700)));
  await p.click('[data-pc=f][data-v=done]'); await p.waitForTimeout(300); ck('ПК заказы: «Выполненные»', await p.evaluate(()=>/Выполненные/.test(document.getElementById('view').textContent)));
  await p.setViewportSize({width:900,height:800}); await p.waitForTimeout(600); ck('сужение окна < 1100 → телефонная раскладка', await p.evaluate(()=>!document.body.classList.contains('pc')));
  await p.setViewportSize({width:1300,height:800}); await p.waitForTimeout(600); ck('расширение → ПК-раскладка', await p.evaluate(()=>document.body.classList.contains('pc')));
  await p.click('#role-emp'); await p.waitForTimeout(400); ck('ПК: режим сотрудника — без ПК-раскладки', await p.evaluate(()=>!document.body.classList.contains('pc')));
 }
}
{ const p=await pg(390,844); await p.evaluate(()=>{S.role='boss';S.tab='staff';render();}); await p.waitForTimeout(400);
 await p.click('button.t1r[data-act=person] >> nth=1'); await p.waitForTimeout(300); ck('тел: кнопки data-act работают (карточка сотрудника) — регрессия 12.12', await p.evaluate(()=>!!S.person));
 await p.evaluate(()=>{S.person=null;S.role='emp';S.tab='today';render();}); await p.waitForTimeout(300); const sb=await p.$('[data-act=shift]'); if(sb){ await sb.click(); await p.waitForTimeout(400); }
 ck('тел: «Начать смену» срабатывает', await p.evaluate(()=>!!S.onShift)); }
{ const p=await pg(1440,900); /* T-109 этап 2 «Люди» */
await p.evaluate(()=>{S.role='boss';S.tab='staff';render();});await p.waitForTimeout(600);
ck('Люди ПК: таблица сотрудников', await p.evaluate(()=>document.querySelectorAll('.pct tbody tr[data-act=person]').length)===3);
await p.click('.pct tbody tr[data-act=person] >> nth=1');await p.waitForTimeout(500);
ck('строка → карточка справа', await p.evaluate(()=>!!document.querySelector('.pcside .pccard .pc-tabs')&&S.person===WORKERS[1]));

await p.click('.pcside [data-act=ptab][data-k=acc]');await p.waitForTimeout(400);ck('вкладка «Счёт» в карточке', await p.evaluate(()=>S.ptab==='acc'&&!!document.querySelector('.pcside .pccard')));
await p.click('.pct th [data-k=pay]');await p.waitForTimeout(300);ck('сортировка по «к выплате»', await p.evaluate(()=>S.sSort==='pay'));
await p.click('[data-pc=s][data-v=rep]');await p.waitForTimeout(300);ck('«Отчёты» — список слева, карточка остаётся', await p.evaluate(()=>!!document.querySelector('.pcleft .rep1')&&!!document.querySelector('.pcside .pccard')));
await p.click('.pcleft .rep1 >> nth=0');await p.waitForTimeout(500);ck('отчёт открыт слева', await p.evaluate(()=>S.rep==='works'&&!!document.querySelector('.pcleft .rh')));

await p.click('[data-pc=s][data-v=st]');await p.waitForTimeout(300);ck('«Ведомости»', await p.evaluate(()=>/Ведомост/.test(document.querySelector('.pcleft').textContent)));
await p.click('[data-pc=s][data-v=acc]');await p.waitForTimeout(800);ck('«Доступ»', await p.evaluate(()=>S.stOpen===true&&document.querySelector('.pcleft').textContent.length>20));

await p.click('[data-pc=s][data-v=sk]');await p.waitForTimeout(400);ck('«Навыки»', await p.evaluate(()=>/Навык/.test(document.querySelector('.pcleft').textContent)));

const sk=await p.$('.pcleft [data-act=skClose]'); if(sk){await sk.click();await p.waitForTimeout(300);ck('«← Люди» в навыках → таблица', await p.evaluate(()=>S.pcS==='ppl'&&!!document.querySelector('.pct')));}
}
console.log('ошибки страницы',errs.slice(0,3),'итог',ok,'/',ok+bad);await b.close();process.exit(bad?1:0)})();
