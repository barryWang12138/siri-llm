/** 仅保留当前进程内的非敏感累计次数，不保存原始数据、错误、模型、余额或图片。 */
export const CHUNK_CHARS = 3_000_000;
export const MAX_CHUNKS = 4;
export const KEEP_HISTORY = 0;
let counters = { ok: 0, fail: 0, passed: 0 };
export function readState() { return { ...counters }; }
export function recordRequest(result) { counters[result.ok === true ? "ok" : "fail"] += 1; }
export function recordPass() { counters.passed += 1; }
export function recordTest() {}
export function resetStats() { counters = { ok: 0, fail: 0, passed: 0 }; }
export function saveBalance() {}
export function saveImage() { throw new Error("Security review branch: image cache disabled"); }
export function loadImage() { return null; }
