/** 审计分支：不引入代理工具 SDK、不读代理环境、不访问设备存储或网络。 */
export const $app = "Offline review";
export const Console = Object.freeze({ logLevel: "OFF", log() {} });
export async function fetch() {
	throw new Error("Security review branch: network access disabled");
}
export function stashRequest() {
	throw new Error("Security review branch: proxy transport disabled");
}
export function done() {
	throw new Error("Security review branch: proxy runtime disabled");
}
export const wait = ms => Promise.resolve();
export const time = () => 0;
const transient = new Map();
export class Storage {
	static getItem(key, fallback) { return transient.has(key) ? structuredClone(transient.get(key)) : fallback; }
	static setItem(key, value) { transient.set(key, structuredClone(value)); return true; }
	static removeItem(key) { return transient.delete(key); }
}
