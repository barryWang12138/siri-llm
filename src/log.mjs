/** 安全审阅模式不记录原始请求、响应、密钥或错误消息。 */
const quiet = () => {};
export const log = Object.freeze({ error: quiet, warn: quiet, info: quiet, debug: quiet });
export function setLogLevel() {}
export function complete() { throw new Error("Security review branch: proxy runtime disabled"); }
