import assert from "node:assert/strict";import{TaskSystem}from"./task-system.mjs";
const s=new TaskSystem({wipLimit:1});const t=s.create({title:"Sofa GLB",source:"Leo",objective:"model",deliverable:"GLB",acceptanceCriteria:["preview approved"],team:"cco",createdBy:"ceo"});
assert.throws(()=>s.transition(t.id,"done","x"));s.transition(t.id,"triaged","ceo");s.assign(t.id,"vivy","ceo");s.transition(t.id,"in_progress","vivy");assert.equal(s.characterState(t),"seated_working");
assert.throws(()=>s.transition(t.id,"blocked","vivy"));s.transition(t.id,"blocked","vivy","waiting approval");s.transition(t.id,"in_progress","vivy");s.transition(t.id,"review","vivy");
assert.throws(()=>s.review(t.id,"coo",true));s.addEvidence(t.id,{url:"file://sofa.glb"},"vivy");s.review(t.id,"coo",true);assert.equal(t.status,"done");s.transition(t.id,"reopened","ceo","regression");assert.equal(t.status,"reopened");
const a=s.create({title:"A",source:"x",objective:"x",deliverable:"x",acceptanceCriteria:["x"],team:"cco"});s.transition(a.id,"triaged","ceo");s.assign(a.id,"vivy","ceo");
const b=s.create({title:"B",source:"x",objective:"x",deliverable:"x",acceptanceCriteria:["x"],team:"cco"});s.transition(b.id,"triaged","ceo");assert.throws(()=>s.assign(b.id,"vivy","ceo"),/WIP/);
console.log("task-system tests PASS");
