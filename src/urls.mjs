/**
 * 服务商地址的整理。放在单独的文件里，config.mjs（解析配置）和 custom.mjs（自定义服务商）都要用，互相引用会绕成圈。
 */

/** Azure OpenAI 没指定 api-version 时用的版本（正式发布的版本） */
export const DEFAULT_AZURE_VERSION = "2024-10-21";

/** Gemini 原生接口的地址前缀（画图用 :generateContent） */
export const GEMINI_ROOT = "https://generativelanguage.googleapis.com/v1beta";

/** 严格解析 HTTPS 地址；不接收 URL 内嵌的凭据或反斜杠。 */
export function httpsURL(raw) {
	if (typeof raw !== "string" || /[\s\\\u0000-\u001f\u007f#]/.test(raw)) return null;
	const authority = /^https:\/\/([^/?#]+)/i.exec(raw)?.[1];
	if (!authority || authority.includes("@")) return null;
	try {
		const url = new URL(raw);
		return url.protocol === "https:" && url.hostname && !url.username && !url.password && !url.hash ? url : null;
	} catch { return null; }
}
const isHost = host => raw => httpsURL(raw.trim())?.hostname === host;

/**
 * 这个地址是不是 Google 的 Gemini 接口（官方的 OpenAI 兼容地址 …/v1beta/openai 也算）。
 * @param {string} url 服务商地址
 * @returns {boolean} 是 generativelanguage.googleapis.com 就返回 true
 */
export const isGeminiURL = isHost("generativelanguage.googleapis.com");

/**
 * 这个地址是不是 OpenAI 官方接口（改图走 JSON 版的 /images/edits）。
 * @param {string} url 服务商地址
 * @returns {boolean} 是 api.openai.com 就返回 true
 */
export const isOpenAIURL = isHost("api.openai.com");

/**
 * 这个地址是不是 xAI（Grok）官方接口（改图走 JSON 版的 /images/edits）。
 * @param {string} url 服务商地址
 * @returns {boolean} 是 api.x.ai 就返回 true
 */
export const isXAIURL = isHost("api.x.ai");

/**
 * 规范中转地址：必须为 HTTPS；只写了域名时自动补 /v1。
 * @param {string} raw 用户填写的地址
 * @returns {string} 规范后的地址；不合法时返回空字符串
 */
export function normalizeRelayURL(raw) {
	const text = String(raw ?? "").trim();
	const url = httpsURL(text);
	if (!url || text.includes("?")) return "";
	const path = url.pathname.replace(/\/+$/, "");
	return url.origin + (path || "/v1");
}

/**
 * 整理 Azure OpenAI 的地址。Azure 的接口是 {资源地址}/openai/deployments/{部署名}/chat/completions?api-version=…，
 * 所以这里只留下资源地址：用户多写的 /openai、/openai/v1、/openai/deployments/…（整条接口地址）都去掉；
 * 地址后面带的 ?api-version=… 单独取出来，没带就用默认版本。不会自动补 /v1（Azure 没有这一段）。
 * @param {string} raw 用户填写的地址
 * @returns {{baseURL:string,apiVersion:string}|null} 资源地址和 api-version；不合法时返回 null
 */
export function normalizeAzureURL(raw) {
	const url = httpsURL(String(raw ?? "").trim());
	if (!url) return null;
	const params = [...url.searchParams.entries()];
	if (params.some(([key]) => key !== "api-version") || params.length > 1) return null;
	const version = params[0]?.[1] ?? DEFAULT_AZURE_VERSION;
	if (!/^[A-Za-z0-9-]{1,32}$/.test(version)) return null;
	const head = url.origin + url.pathname.replace(/\/+$/, "");
	return { baseURL: head.replace(/\/openai(?:\/(?:deployments\/[^/]+(?:\/.*)?|v1(?:\/.*)?))?$/i, ""), apiVersion: version };
}
