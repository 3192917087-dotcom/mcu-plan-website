import { ENGLISH_CNKI } from '../cnki-english.js';
import assert from 'node:assert/strict';
import { CNKI_RECORDS } from '../cnki-records.js';
import { REFERENCE_LIBRARY, REFERENCE_LIBRARY_META, referencePublicationReady, fullAuthorNames } from '../reference-catalog.js';
import { parseReferences, formatReferenceRecord } from '../rules.js';

const normalize = value => String(value || '').toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '');
assert.ok(CNKI_RECORDS.every(v=>v.pages && v.issue && v.source && v.formatted && v.url));
assert.ok(CNKI_RECORDS.filter(x=>x.language==='中文').length>=200);
assert.equal(REFERENCE_LIBRARY_META.count, REFERENCE_LIBRARY.length);
for(const k of ['id','title','url']) assert.equal(new Set(CNKI_RECORDS.map(x=>normalize(x[k]))).size,CNKI_RECORDS.length,k);
assert.ok(ENGLISH_CNKI.length>=100);
assert.ok(ENGLISH_CNKI.every(item=>item.excerpt && item.excerpt.split(/\s+/).length<=15));
assert.ok(ENGLISH_CNKI.every(r=>r.formatted.startsWith(r.authors+'. ') && fullAuthorNames(r.authors)));
assert.ok(!fullAuthorNames('WANG Z, Li Y'));
assert.ok(!fullAuthorNames('John Smith, Z. Y.'));
assert.ok(fullAuthorNames('Li Wei, Martín Pérez'));
const year = new Date().getFullYear();
for (const item of REFERENCE_LIBRARY) {
  assert.ok(referencePublicationReady(item));
  assert.ok(item.year>=year-4 && item.year<=year);
  assert.match(item.url,/^https:\/\/(?:[\w-]+\.)*cnki\.(?:net|com\.cn)\//);
  assert.equal(formatReferenceRecord(parseReferences([item])[0]),item.formatted);
  const parsed=parseReferences(item.formatted)[0];
  assert.equal(+parsed.year,item.year);
  if(!item.pages) {
    assert.equal(parsed.documentType,'J/OL');
    assert.equal(parsed.url,item.url);
    assert.equal(formatReferenceRecord(parsed),item.formatted);
  }else if(item.volume)assert.equal(formatReferenceRecord(parsed),item.formatted);
}
for (const overrides of [{year:year-5},{year:year+1},{url:'https://cnki.net.example.org'},{language:'外文',authors:'ZHANG Z, LI Y'}])
  assert.equal(referencePublicationReady({...CNKI_RECORDS[0],...overrides}),false);
console.log('CNKI catalog OK',REFERENCE_LIBRARY.length);
