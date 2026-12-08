/**
 * 事件日志：追加式表演记录（docs/07 的 EventLog / RPG v2 的 PerformanceRecord）。
 *
 * 它不参与结算，只记录“发生过什么”：命令、结果、delta、拒绝原因。
 * 存档时一起落盘成 events.jsonl，可以回放、可以 QA。
 */

import { eventRecordShape } from '../contracts/event.mjs';
import { assertValid } from '../contracts/schema.mjs';

export class EventLog {
  #records;

  constructor(records = []) {
    this.#records = records.map((record) => structuredClone(record));
  }

  static from(records = []) {
    return new EventLog(records);
  }

  get length() {
    return this.#records.length;
  }

  get records() {
    return this.#records.map((record) => structuredClone(record));
  }

  append(record) {
    const cleaned = Object.fromEntries(Object.entries(record).filter(([, value]) => value !== undefined));
    const entry = { seq: this.#records.length, ...cleaned };
    assertValid(entry, eventRecordShape, 'EventRecord');
    this.#records.push(entry);
    return entry;
  }

  toJSON() {
    return this.records;
  }
}

export function toJSONL(records) {
  return records.map((record) => JSON.stringify(record)).join('\n') + (records.length > 0 ? '\n' : '');
}

export function fromJSONL(text) {
  return String(text)
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => JSON.parse(line));
}
