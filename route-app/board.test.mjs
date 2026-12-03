import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const html=fs.readFileSync(new URL('../legacy-board.html',import.meta.url),'utf8');
const code=html.slice(html.indexOf('  function defaultState(){'),html.indexOf('  var view=pref('));
const {defaultState,injectBoard,injectSeeds}=vm.runInNewContext(code+'\n({defaultState,injectBoard,injectSeeds})',{weekKey:()=> '2026-11-30'});
test('current board has daily routine and all seven days',()=>{
 const s=defaultState(),week=s.tables.find(t=>t.id==='plan_week');
 assert.equal(s.columns.length,6);assert.equal(week.rows.filter(r=>r[1]==='AI Creator').length,7);
 assert.equal(week.rows.filter(r=>r[1]==='Личное').length,7);
 assert.equal(week.rows.filter(r=>r[1]==='Клиенты').length,2);
 assert.equal(week.rows.filter(r=>r[1]==='Сезонная ниша').length,1);
 assert.equal(week.rows.filter(r=>r[1]==='Тест перепродажи').length,1);
});
test('board migration replaces preset tasks while preserving personal and client records',()=>{
 const old={boardV:2,seedsV:4,columns:[{id:'old',title:'Фаза 1 · Запуск маски',cards:[{id:'old-1',text:'Заказать или сделать маску'},{id:'mine',text:'Моя актуальная задача'}]},{id:'custom',title:'Мой проект',cards:[{id:'custom-card',text:'Свой шаг'}]}],tables:[{id:'tasks',columns:['Задача'],rows:[['Заказать или сделать маску'],['Моя рабочая задача']]},{id:'clients',columns:['Клиент'],rows:[['Личный клиент']]},{id:'plan_week',columns:['День'],rows:[['Понедельник','Маска','Старое']]},{id:'results',columns:['Показатель','Неделя 1','Неделя 2','Неделя 3','Неделя 4','Как считать'],rows:[['Полученные оплаты, ₽','100','','','','']] }]};
 injectSeeds(old);injectBoard(old);
 assert.ok(!old.columns.some(c=>c.cards.some(x=>x.text==='Заказать или сделать маску')));
 assert.ok(old.columns.some(c=>c.cards.some(x=>x.text==='Моя актуальная задача')));
 assert.ok(old.columns.some(c=>c.id==='custom'));
 assert.equal(old.tables.find(t=>t.id==='clients').rows[0][0],'Личный клиент');
 assert.ok(old.tables.find(t=>t.id==='tasks').rows.some(r=>r[0]==='Моя рабочая задача'));
 assert.ok(old.tables.find(t=>t.id==='results').rows.some(r=>r[0]==='Полученные оплаты, ₽'&&r[1]==='100'));
 assert.equal(old.tables.find(t=>t.id==='plan_week').rows.filter(r=>r[1]==='AI Creator').length,7);
});

test('cloud snapshot retains migration and weekly reset versions',()=>{
 const raw=html.slice(html.indexOf('  function plain(s){'),html.indexOf('  function flashSync('));
 const plain=vm.runInNewContext(raw+'\nplain');
 const snapshot=plain({...defaultState(),weekKey:'2026-11-30'});
 assert.equal(snapshot.boardV,3);assert.equal(snapshot.seedsV,5);assert.equal(snapshot.weekKey,'2026-11-30');
});
