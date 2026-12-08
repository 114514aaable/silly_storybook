/**
 * Persistence 端口（对齐 RPG v2 的 PersistencePort）。
 *
 *   save(snapshot)   → Promise<void>
 *   load(id)         → Promise<SaveSnapshot | null>
 *   list()           → Promise<SaveMeta[]>
 *   appendEvents(id, events) → 可选：把 events.jsonl 单独写一份
 *
 * runtime 不认识 fs；文件实现在 hosts/cli/save-file.mjs。
 */

import { saveMetaOf, validateSave } from '../contracts/save.mjs';

export class MemorySaveRepository {
  #saves = new Map();

  async save(snapshot) {
    validateSave(snapshot);
    this.#saves.set(snapshot.id, structuredClone(snapshot));
  }

  async load(id) {
    const snapshot = this.#saves.get(id);
    return snapshot ? structuredClone(snapshot) : null;
  }

  async list() {
    return [...this.#saves.values()].map((snapshot) => saveMetaOf(snapshot));
  }

  /** 内存实现里 events 已经在快照里，这里只是为了接口一致。 */
  async appendEvents(_id, _events) {}
}
