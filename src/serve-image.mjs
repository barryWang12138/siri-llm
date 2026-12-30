import { base64ToBytes } from "./bytes.mjs";
import { complete, log, setLogLevel } from "./log.mjs";
import { loadArgs } from "./settings.mjs";
import { loadImage } from "./state.mjs";

/** 返回给 Surge 的 404 内容（binary-body-mode 下响应体要是字节） */
const NOT_FOUND = Uint8Array.from("Not Found", char => char.charCodeAt(0));

/**
 * http-request 脚本入口：Siri 来取我们生成的图片时，直接把存在本地的图片返回给它，不访问外网。
 * @returns {void}
 */
export function run() {
	throw new Error("Security review branch: proxy runtime disabled");
}
