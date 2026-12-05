'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../shopping-attribution.js'),'utf8');
const {guestProducts,buyerName}=vm.runInNewContext(source+'\nShoppingAttribution');
const owner={text:'Chleb',authorName:'Robert',done:true,by:'Zosia'};
const guest={text:'Ryba',authorName:'Zosia',done:true,by:'Robert'};
assert.equal(buyerName(owner),'Zosia');
assert.equal(buyerName(guest),'Robert');
assert.equal(buyerName({...guest,done:false}),'');
assert.equal(buyerName({done:true}),'');
assert.equal(buyerName({done:true},'Robert'),'Robert');
const rows=[owner,guest,{text:'Masło',authorRole:'owner',authorName:'Robert',canDelete:true},
 {text:'Sok',guestKey:'legacy-product',authorName:'Robert',authorMark:'Robert 2'},
 {text:'Herbata',addedId:'historic',authorMark:'Ma'},
 {text:'Kawa'}, {text:'Woda',authorName:'S\u0301liwa'},
 {text:'Jabłka',authorName:'👩‍🎤 Kasia'}, {text:'Ser',guestKey:'missing-name'}];
const before=JSON.stringify(rows);
assert.deepEqual(JSON.parse(JSON.stringify(guestProducts(rows))),[
 {text:'Ryba',authorName:'Zosia'}, {text:'Sok',authorName:'Robert'},
 {text:'Herbata',authorName:'Ma'}, {text:'Woda',authorName:'Śliwa'},
 {text:'Jabłka',authorName:'👩‍🎤 Kasia'}, {text:'Ser',authorName:'Nieznany uczestnik'}]);
assert.equal(JSON.stringify(rows),before,'displaying settings must not change authors or purchase data');
assert.equal(guestProducts([]).length,0);
console.log('Shopping attribution: authors only in owner settings, owner excluded, legacy namesakes and Unicode preserved; purchase signatures unchanged.');
