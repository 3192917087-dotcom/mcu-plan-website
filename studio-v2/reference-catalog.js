import { ENGLISH_CNKI } from './cnki-english.js?v=20261222-3';
import { CNKI_RECORDS } from './cnki-records.js?v=20261213-2';

// English publication language does not establish an author's nationality.
export function fullAuthorNames(authors, {allowMononym=false}={}) {
  const names=Array.isArray(authors)?authors:String(authors||'').split(/[,，;；]/);
  return names.length>0 && names.every(name=>{
    const parts=name.trim().split(/\s+/);
    // A title-cased, unabbreviated one-word byline may be the author's
    // complete published name. Keep the stricter catalogue import default.
    const whole = allowMononym && /^\p{Lu}\p{Ll}{3,}$/u.test(name.trim());
    return (parts.length>=2||whole) && !/et al|unknown|anonymous/i.test(name) &&
      parts.every(word=>/^\p{L}[\p{L}’'-]*\p{L}$/u.test(word));
  });
}

export function referencePublicationReady(record) {
  if (!record.authors || !record.title || !record.year || !record.source || !record.formatted) return false;
  const year = new Date().getFullYear();
  if (record.year < year - 4 || record.year > year) return false;
  if (record.language==='外文' && !fullAuthorNames(record.authors)) return false;
  if (!/^https:\/\/(?:[\w-]+\.)*cnki\.(?:net|com\.cn)\//i.test(record.url)) return false;
  return Boolean(record.pages && record.issue || (record.formatted.includes('[J/OL]') && record.formatted.includes(record.url)));
}

export const REFERENCE_LIBRARY = Object.freeze([...CNKI_RECORDS,...ENGLISH_CNKI].filter(referencePublicationReady));
export const REFERENCE_LIBRARY_META = Object.freeze({
  count: REFERENCE_LIBRARY.length, updatedAt: '2026-12-22', cnkiCount: REFERENCE_LIBRARY.length,
  foreignCount: REFERENCE_LIBRARY.filter(r=>r.language==='外文').length,
});
