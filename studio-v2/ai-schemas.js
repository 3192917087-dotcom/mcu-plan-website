const text = { type: 'string' };
const texts = { type: 'array', items: text };
const object = properties => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const array = items => ({ type: 'array', items });
const device = object({ model: text, role: text });

export const AI_SCHEMAS = Object.freeze({
  'outline-sections': object({chapters:array(object({id:text,title:text,sections:texts}))}),
  'outline-mapping': object({summary:text,referenceUsage:array(object({referenceId:text,action:text,sections:texts,reason:text}))}),
  'reference-outline': object({outlineText:text,warnings:texts}),
  motivation: object({ text }),
  'scheme-intent': object({ required:texts, excluded:texts, optional:texts, controls:texts, explicitModels:texts }),
  'scheme-review': object({ coverage:texts, fixes:array(object({index:{type:'number'}, text})), additions:texts, issues:texts }),
  scheme: object({ title: text, devices: array(device), functions: texts }),
  import: object({ title: text, devices: array(device), functions: texts, sourceNotes: text }),
  hardware: object({
    controller: text, developmentTools: texts, backgroundNotes: text,
    boards: array(object({ id: text, name: text, role: text, controller: text, schematicFilenames: texts, programPaths: texts, deviceModels: texts, functionNames: texts, communication: texts, notes: text })),
    devices: array(object({ model: text, role: text, interfaceType: text, boardId: text })),
    functions: array(object({ id: text, name: text, deviceModels: texts, boardIds: texts })),
    mappings: array(object({ id: text, boardId: text, device: text, interfaceType: text, signal: text, pin: text, alternatives: texts, busGroup: text, shareAllowed: { type: 'boolean' } })),
    powerNotes: texts, fixedFacts: texts, conflicts: texts,
  }),
  references: object({ selected: array(object({ id: text, reason: text })), summary: text }),
  outline: object({ summary: text, chapters: array(object({
    id: text, title: text, kind: { type: 'string', enum: ['introduction', 'overall', 'hardware', 'software', 'implementation', 'requirement', 'test', 'conclusion', 'other'] }, roles: texts, sections: texts,
  })), referenceUsage: array(object({ referenceId: text, action: { type: 'string', enum: ['adopted', 'adapted', 'not-applicable'] }, sections: texts, reason: text })) }),
  extras: object({ titleEn: text, abstractCn: text, abstractEn: text, keywords: text, keywordsEn: text, acknowledgment: text }),
  audit: object({ summary: text, issues: array(object({
    severity: { type: 'string', enum: ['blocking', 'warning'] }, type: text, chapterId: text, message: text,
    repairable: { type: 'boolean' }, find: text, replace: text,
  })) }),
  brief: object({
    overview: text,
    functionCoverage: array(object({ functionId: text, implementation: text, softwareFocus: text, testFocus: text })),
    sourceObservations: texts, uncertainties: texts,
  }),
  condense: object({ summaries: array(object({ id: text, condensed: text })) }),
  patch: object({ summary: text, patches: array(object({ find: text, replace: text })) }),
});

export function schemaForTask(task, label = '') {
  if (/方案资料分析/.test(label)) return AI_SCHEMAS.import;
  return AI_SCHEMAS[task] || null;
}
