const DB_NAME = 'mcu-paper-studio-v2';
const DB_VERSION = 1;
const PROJECT_STORE = 'projects';
const ACTIVE_PROJECT_KEY = 'mcu-paper-studio-v2.active-project';
const LEGACY_PROJECT_KEY = 'mcu-paper-studio.project.v1';
const LEGACY_MIGRATION_KEY = 'mcu-paper-studio-v2.legacy-migrated';

let databasePromise;

function openDatabase() {
  if (databasePromise) return databasePromise;
  databasePromise = new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) {
      reject(new Error('当前浏览器不支持项目数据库，请使用新版 Chrome 或 Edge'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(PROJECT_STORE)) {
        const store = db.createObjectStore(PROJECT_STORE, { keyPath: 'id' });
        store.createIndex('updatedAt', 'updatedAt');
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('项目数据库打开失败'));
    request.onblocked = () => reject(new Error('项目数据库正在被其他页面占用，请关闭旧标签页后重试'));
  });
  return databasePromise;
}

async function transact(mode, operation) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(PROJECT_STORE, mode);
    const store = transaction.objectStore(PROJECT_STORE);
    let result;
    try {
      result = operation(store);
    } catch (error) {
      reject(error);
      return;
    }
    transaction.oncomplete = () => resolve(result?.result ?? result);
    transaction.onerror = () => reject(transaction.error || new Error('项目保存失败'));
    transaction.onabort = () => reject(transaction.error || new Error('项目保存已取消'));
  });
}

export async function listProjects() {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(PROJECT_STORE, 'readonly');
    const request = transaction.objectStore(PROJECT_STORE).getAll();
    request.onsuccess = () => {
      const projects = Array.isArray(request.result) ? request.result.map(item => ({ ...item, storageRevision: item.storageRevision || item.updatedAt || '' })) : [];
      projects.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
      resolve(projects);
    };
    request.onerror = () => reject(request.error || new Error('项目列表读取失败'));
  });
}

export async function getProject(id) {
  if (!id) return null;
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(PROJECT_STORE, 'readonly');
    const request = transaction.objectStore(PROJECT_STORE).get(id);
    request.onsuccess = () => resolve(request.result ? { ...request.result, storageRevision: request.result.storageRevision || request.result.updatedAt || '' } : null);
    request.onerror = () => reject(request.error || new Error('项目读取失败'));
  });
}

export async function saveProject(project) {
  if (!project?.id) throw new Error('项目编号缺失，无法保存');
  const snapshot = structuredClone(project);
  snapshot.updatedAt = new Date().toISOString();
  const expectedRevision = project.storageRevision || '';
  snapshot.storageRevision = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const db = await openDatabase();
  await new Promise((resolve, reject) => {
    const transaction = db.transaction(PROJECT_STORE, 'readwrite');
    const store = transaction.objectStore(PROJECT_STORE);
    let failure;
    const request = store.get(snapshot.id);
    request.onsuccess = () => {
      const current = request.result;
      if (current && (current.storageRevision || current.updatedAt || '') !== expectedRevision) {
        failure = new Error('此项目已在另一页面更新，已阻止覆盖。请先导出本页备份，再刷新读取最新项目');
        failure.code = 'PROJECT_SAVE_CONFLICT';
        transaction.abort();
        return;
      }
      if (!current && expectedRevision) {
        failure = new Error('此项目已被删除，已保留本页内容。请导出本页备份后作为新项目导入');
        transaction.abort();
        return;
      }
      try { store.put(snapshot); }
      catch (error) { failure = error; transaction.abort(); }
    };
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(failure || transaction.error || new Error('项目保存失败'));
    transaction.onabort = () => reject(failure || transaction.error || new Error('项目保存失败'));
  });
  return snapshot;
}

export async function deleteProject(id, expectedRevision) {
  if (!id) return;
  let removed = false;
  await transact('readwrite', store => {
    const request = store.get(id);
    request.onsuccess = () => {
      const current = request.result;
      if (!current || (expectedRevision != null && expectedRevision !== (current.storageRevision || current.updatedAt || ''))) return;
      store.delete(id);
      removed = true;
    };
    return request;
  });
  if (!removed) throw new Error('该项目已在其他页面更改或删除，请刷新后核对');
  if (getActiveProjectId() === id) localStorage.removeItem(ACTIVE_PROJECT_KEY);
}

export function getActiveProjectId() {
  return localStorage.getItem(ACTIVE_PROJECT_KEY) || '';
}

export function setActiveProjectId(id) {
  if (id) localStorage.setItem(ACTIVE_PROJECT_KEY, id);
  else localStorage.removeItem(ACTIVE_PROJECT_KEY);
}

export function readLegacyProject() {
  try {
    return JSON.parse(localStorage.getItem(LEGACY_PROJECT_KEY) || 'null');
  } catch (error) {
    return null;
  }
}

export function clearLegacyProject() {
  localStorage.removeItem(LEGACY_PROJECT_KEY);
  localStorage.setItem(LEGACY_MIGRATION_KEY, '1');
}

export function hasMigratedLegacyProject() {
  return localStorage.getItem(LEGACY_MIGRATION_KEY) === '1';
}

export function downloadProjectBackup(project) {
  const safeTitle = String(project?.title || project?.name || '未命名项目').replace(/[\\/:*?"<>|]/g, '_').slice(0, 60);
  const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${safeTitle}_项目备份.json`;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function importProjectFile(file, normalizeProject) {
  let raw;
  try { raw = JSON.parse((await file.text()).replace(/^\uFEFF/, '')); }
  catch { throw new Error('无法读取项目备份，请选择由项目库导出的 JSON 文件'); }
  const source = raw?.project || raw;
  validateProjectBackup(source);
  const project = normalizeProject(source, { imported: true });
  delete project.storageRevision;
  const saved = await saveProject(project);
  setActiveProjectId(project.id);
  return saved;
}

export function validateProjectBackup(source) {
  const record = value => Boolean(value && typeof value === 'object' && !Array.isArray(value));
  if (source?.format === 'mcu-wps-1' || Array.isArray(source?.library)) {
    throw new Error('这是学校排版模板，请在论文排版页的模板管理中导入');
  }
  const invalid = () => { throw new Error('项目备份内容无效，请选择从项目库导出的 JSON 文件'); };
  if (!record(source)) invalid();
  if (Number(source.schemaVersion) < 20 || source.schemaVersion == null) {
    // Legacy backups had materials at the project root and a Markdown scheme.
    if (!(record(source.materials) || record(source.audit?.factSheet) || record(source.paper?.chapters)
        || (record(source.scheme) && ('markdown' in source.scheme || 'structured' in source.scheme || Array.isArray(source.scheme.devices))))) invalid();
    return;
  }
  const {paper, scheme} = source;
  if (!Number.isInteger(Number(source.schemaVersion)) || !record(paper) ||
      !(record(paper.materials) || record(paper.chapters) || record(scheme))) invalid();
  if (scheme != null && !record(scheme)) invalid();
  if (paper.chapters != null && !record(paper.chapters)) invalid();
  for (const list of [paper.outline, paper.artifacts, paper.factSheet?.devices, paper.factSheet?.functions,
    paper.factSheet?.mappings, paper.materials?.schematicFiles, paper.materials?.codeFiles]) {
    if (list != null && !Array.isArray(list)) invalid();
  }
  if (paper.outline?.some(chapter => !record(chapter) || chapter.id == null)) invalid();
  if (Object.values(paper.chapters || {}).some(chapter => !record(chapter))) invalid();
}

export async function duplicateProject(source, normalizeProject) {
  const copy = normalizeProject(structuredClone(source), { duplicate: true });
  delete copy.storageRevision;
  const saved = await saveProject(copy);
  setActiveProjectId(copy.id);
  return saved;
}

// Only the fields that determine a DOCX belong in a saved draft. Never clone a
// previous snapshot, prompt history, source programs, or unrelated documents.
export function draftSnapshot(project, { omitStale = false } = {}) {
  const { paper } = project;
  const { outline, chapters, artifacts, factSheet, materials, layout, generation } = paper;
  const included = (outline || []).filter(({ id }) => {
    const chapter = chapters?.[id];
    return chapter?.content?.trim() && !(omitStale && chapter.status === 'stale');
  });
  if (!included.length) return null;
  const stale = omitStale && outline.some(({ id }) => chapters?.[id]?.status === 'stale');
  const pages = (materials?.schematicFiles || []).map(({name,crops}) => ({name,crops}));
  return structuredClone({
    id:project.id, title:project.title, savedAt:new Date().toISOString(),
    paper:{
      outline, chapters:Object.fromEntries(included.map(({id}) => [id,chapters[id]])),
      artifacts:artifacts || [], layout, generation:{status:generation?.status},
      materials:{schematicFiles:pages}, factSheet:{devices:factSheet?.devices || [], boards:factSheet?.boards || []},
      quality:{issues:paper.quality?.issues || []}, referenceRecords:paper.referenceRecords || [],
      ...(stale ? {} : {titleEn:paper.titleEn, abstractCn:paper.abstractCn, abstractEn:paper.abstractEn,
        keywords:paper.keywords, keywordsEn:paper.keywordsEn, acknowledgment:paper.acknowledgment}),
    },
  });
}
