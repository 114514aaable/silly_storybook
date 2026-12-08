/**
 * 文件存档仓库 —— 两个宿主（CLI / Web）共用的 adapter 实现。
 *
 * 借 docs/07 模式 8：runtime 不认识 fs；这里实现 PersistencePort 的文件版。
 * 一个存档写两份：
 *   {id}.json        SaveSnapshot（能立刻恢复）
 *   {id}.events.jsonl 事件流（能回放/QA，B 方案）
 */

import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { saveMetaOf, validateSave } from '../contracts/save.mjs';
import { toJSONL } from '../runtime/events.mjs';

export class FileSaveRepository {
  constructor(directory) {
    this.directory = directory;
  }

  #safeId(id) {
    return String(id).replace(/[^a-zA-Z0-9._-]/g, '_');
  }

  #json(id) {
    return path.join(this.directory, `${this.#safeId(id)}.json`);
  }

  #jsonl(id) {
    return path.join(this.directory, `${this.#safeId(id)}.events.jsonl`);
  }

  async save(snapshot) {
    validateSave(snapshot);
    await mkdir(this.directory, { recursive: true });
    await writeFile(this.#json(snapshot.id), `${JSON.stringify(snapshot, null, 2)}\n`, 'utf8');
  }

  async appendEvents(id, events) {
    await mkdir(this.directory, { recursive: true });
    await writeFile(this.#jsonl(id), toJSONL(events), 'utf8');
  }

  async load(id) {
    try {
      const raw = await readFile(this.#json(id), 'utf8');
      return JSON.parse(raw);
    } catch (error) {
      if (error.code === 'ENOENT') return null;
      throw error;
    }
  }

  async loadEvents(id) {
    try {
      const raw = await readFile(this.#jsonl(id), 'utf8');
      return raw
        .split('\n')
        .filter((line) => line.trim() !== '')
        .map((line) => JSON.parse(line));
    } catch (error) {
      if (error.code === 'ENOENT') return [];
      throw error;
    }
  }

  async list() {
    let files;
    try {
      files = await readdir(this.directory);
    } catch (error) {
      if (error.code === 'ENOENT') return [];
      throw error;
    }

    const metas = [];
    for (const file of files) {
      if (!file.endsWith('.json')) continue;
      try {
        const snapshot = JSON.parse(await readFile(path.join(this.directory, file), 'utf8'));
        metas.push(saveMetaOf(snapshot));
      } catch {
        // 坏存档不阻塞列表；load 时会显式报错。
      }
    }
    return metas.sort((a, b) => String(b.savedAt).localeCompare(String(a.savedAt)));
  }
}
