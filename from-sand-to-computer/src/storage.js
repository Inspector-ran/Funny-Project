import { decodeCircuit, newId } from './model.js';

export const DRAFT_KEY = 'sand-to-computer:v1:draft';
export const SAVES_KEY = 'sand-to-computer:v1:saves';

export function writeDraft(storage, circuit) {
  storage.setItem(DRAFT_KEY, JSON.stringify(circuit));
}

export function readDraft(storage) {
  const data = storage.getItem(DRAFT_KEY);
  return data ? decodeCircuit(data) : null;
}

export function listSaves(storage) {
  const data = storage.getItem(SAVES_KEY);
  if (!data) return [];
  const saves = JSON.parse(data);
  if (!Array.isArray(saves)) throw new Error('存档索引无法读取。');
  return saves.map(save => ({ id: save.id, date: save.date, circuit: decodeCircuit(save.circuit) }));
}

export function saveSnapshot(storage, circuit, name, now = new Date()) {
  const saves = listSaves(storage);
  if (saves.length >= 20) throw new Error('已保存 20 份本地存档，请移除一个旧存档或导出 JSON。');
  const cleaned = decodeCircuit({ ...circuit, name });
  const entry = { id: newId(), date: now.toISOString(), circuit: cleaned };
  storage.setItem(SAVES_KEY, JSON.stringify([entry, ...saves]));
  return entry;
}

export function removeSnapshot(storage, id) {
  storage.setItem(SAVES_KEY, JSON.stringify(listSaves(storage).filter(save => save.id !== id)));
}
