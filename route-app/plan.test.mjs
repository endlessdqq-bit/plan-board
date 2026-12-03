import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createSeed,upgradePlan,activateNiche,opportunities} from './plan.mjs';
import {validate} from './storage.mjs';
test('current plan is valid and includes creator, clients and two resale tests',()=>{
 const s=validate(createSeed());
 assert.equal(s.planVersion,2);
 for(const id of ['creator-v2-2026-12','clients-v2','phones-v2','cars-v2'])assert.ok(s.chains.some(c=>c.id===id));
 assert.equal(Object.keys(opportunities).length,6);
});
test('migrating old route keeps user notes and custom actions, removes old preset work',()=>{
 const old={chains:[{id:'creator-2026-12',kind:'creator',month:'2026-12',title:'old',steps:[{id:'creator-0-0',title:'old'},{id:'my-step',title:'мой шаг'}]},{id:'own',kind:'custom',month:'2026-12',title:'моя цепочка',steps:[]}],tasks:[{id:'start-1',title:'old',date:'2026-12-01'},{id:'mine',title:'важное',date:'2026-12-04'},{id:'linked',title:'свой шаг',date:'2026-12-04',chainId:'creator-2026-12',stepId:'my-step'}],notes:[{id:'note',title:'личное',body:'сохранить'}],ideas:[{id:'idea-0',title:'Моя доработанная идея',description:'Важно сохранить',month:'2026-12',status:'Сценарий'}]};
 const {data,changed}=upgradePlan(old);assert.ok(changed);assert.equal(data.planVersion,2);
 assert.ok(data.chains.some(c=>c.id==='own'));assert.ok(data.chains.some(c=>c.id==='preserved-steps-v2'));
 assert.ok(data.tasks.some(t=>t.id==='mine'));assert.equal(data.tasks.find(t=>t.id==='linked').chainId,'preserved-steps-v2');
 assert.ok(!data.tasks.some(t=>t.id==='start-1'));assert.ok(!data.chains.some(c=>c.id==='creator-2026-12'));
 assert.equal(data.notes[0].body,'сохранить');assert.ok(data.ideas.some(i=>i.id==='idea-0'&&i.status==='Сценарий'));assert.equal(upgradePlan(data).changed,false);validate(data);
});
test('choosing seasonal niche creates one ordered chain and dated task',()=>{
 const s=createSeed();const n=activateNiche(s,'2026-12','holiday-orders','2026-12-03');
 const c=n.chains.find(c=>c.id==='seasonal-2026-12-holiday-orders');assert.equal(c.steps.length,6);
 assert.equal(n.tasks.filter(t=>t.chainId===c.id).length,6);assert.equal(n.tasks.find(t=>t.chainId===c.id).stepId,c.steps[0].id);assert.equal(n.tasks.find(t=>t.chainId===c.id).date,'2026-12-03');
 assert.ok(!n.tasks.some(t=>t.id==='season-select-v2'));assert.ok(s.tasks.some(t=>t.id==='season-select-v2'));
 assert.throws(()=>activateNiche(n,'2026-12','gift-cards','2026-12-03'),/уже выбрана/);validate(n);
});
