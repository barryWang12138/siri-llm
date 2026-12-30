// Derived from SiriLLM 1.7.0 (a4e7673), copyright holders in repository LICENSE/NOTICE.
// Text-only adapter for the device owner's configured Magpie gateway.
// No credential extraction, account handling, images, storage, logging or remote code evaluation.
(function () {
"use strict";
const SIRI_MODEL_ID = "qwenapp-apple-tqa";
const randomHex = n => Array.from({length:n},()=>Math.floor(Math.random()*16).toString(16)).join("");
function splitText(text, size) {
	const chars = Array.from(text);
	const chunks = [];
	for (let i = 0; i < chars.length; i += size) chunks.push(chars.slice(i, i + size).join(""));
	return chunks;
}

const E = {
	sessionCreated: "session.created",
	responseCreated: "session.response.created",
	choiceAdded: "session.response.choices[].added",
	itemAdded: "session.response.choices[].items[].added",
	contentAdded: "session.response.choices[].items[].message.content[].added",
	delta: "session.response.choices[].items[].message.content[].text.value.delta",
	valueDone: "session.response.choices[].items[].message.content[].text.value.done",
	annotationAdded: "session.response.choices[].items[].message.content[].text.annotations[].added",
	contentDone: "session.response.choices[].items[].message.content[].done",
	itemDone: "session.response.choices[].items[].done",
	choiceCompleted: "session.response.choices[].completed",
	choiceDone: "session.response.choices[].done",
	responseDone: "session.response.done",
};

/**
 * 序列化一个 SSE 事件帧。载荷按真实格式双重包装：{"<事件名>": 载荷, "type": "<事件名>"}。
 * @param {string} name 事件名
 * @param {object} payload 载荷
 * @returns {string} 以空行结尾的 SSE 文本
 */
const frame = (name, payload) => `event: ${name}\ndata: ${JSON.stringify({ [name]: payload, type: name })}\n\n`;

/** JSON 字符串内部的转义（不含两端引号）；逐块转义再拼接，结果与整体转义等价 */
const escapeInner = text => JSON.stringify(text).slice(1, -1);

/** 生成 UUID v4 样式的 ID。Surge 的脚本环境没有可靠的 crypto.randomUUID，这里只是标识符，不涉及安全 */
const randomUUID = () => `${randomHex(8)}-${randomHex(4)}-4${randomHex(3)}-${(8 + Math.floor(Math.random() * 4)).toString(16)}${randomHex(3)}-${randomHex(12)}`;

const text = (value, annotations = []) => ({ text: { annotations, value }, type: "text" });
const messageItem = content => ({ type: "message", message: { role: "assistant", content } });

/**
 * 新会话的编号，样子和千问真实的一样。
 * @param {() => string} [uuid] 生成 UUID 的函数（供测试注入）
 * @returns {string} sess_ 加 UUID
 */
const newSessionId = (uuid = randomUUID) => `sess_${uuid()}`;

/**
 * 所有响应共用的外壳：开头的会话 / 响应 / choice 三个事件，和结尾的 completed / done 三个事件。
 * 追问是在已有的会话里再发一次响应：会话早就建好了，开头不再发 session.created。
 * @param {{continueUrl:string,now:()=>number,uuid:()=>string,session?:{id:string,resumed:boolean}}} options 继续对话的网址，可注入的时间 / ID 函数，以及会话（不给就新建一个）
 * @returns {{opening:()=>string,closing:(output:object[],model:string)=>string}} 开头和结尾的 SSE 文本
 */
function envelope({ continueUrl, now, uuid, session }) {
	const sessionId = session?.id ?? newSessionId(uuid);
	const responseId = `resp_${uuid().replaceAll("-", "")}`;
	const choiceId = `choice_${uuid()}`;
	const createdAt = now();
	const created = () =>
		frame(E.sessionCreated, {
			expires_at: createdAt + 600,
			expires_after: { seconds: 600, anchor: "last_active_at" },
			last_active_at: createdAt,
			created_at: createdAt,
			id: sessionId,
			object: "session",
		});
	return {
		opening: () =>
			(session?.resumed ? "" : created()) +
			frame(E.responseCreated, { notices: [], session_id: sessionId, created_at: createdAt, model: SIRI_MODEL_ID, id: responseId, choices: [], object: "session.response" }) +
			frame(E.choiceAdded, { index: 0, choice: { output: [], id: choiceId, continue_url: continueUrl, status: "incomplete" } }),
		closing: (output, model) => {
			const completed = { output, moderation: [], id: choiceId, continue_url: continueUrl, status: "completed" };
			return (
				frame(E.choiceCompleted, { index: 0, choice: completed }) +
				frame(E.choiceDone, { index: 0, choice: completed }) +
				frame(E.responseDone, { notices: [], session_id: sessionId, created_at: now(), model, id: responseId, choices: [completed], object: "session.response" })
			);
		},
	};
}

/**
 * 创建一次文字回答的事件生成器。
 * 正文以「JSON 文本的片段」形式流出：全部 delta 拼起来是 {"content":"…","suggestions":["","",""],"summary":"…"}。
 * 写作工具要的是 {"body":"…","refinements":[…]}：用 contentKey 换掉放正文的键，用 rest 换掉正文之后的其余成员。
 * @param {{continueUrl:string,summary?:string,contentKey?:string,rest?:string,model?:string,session?:{id:string,resumed:boolean},annotations?:object[],now?:()=>number,uuid?:()=>string}} options 参数；
 *   contentKey 是放正文的键（默认 content）；rest 是正文之后的 JSON 成员，以逗号开头（默认是 suggestions 和 summary）；model 是响应结束时的 model 字段（默认 qwenapp-apple-tqa，视觉智能是 qwenapp-apple-vqa-siri）；
 *   session 是这条响应所属的会话（id 是会话号，resumed 为真表示追问、不再发 session.created；不给就新建一个会话）；annotations 是联网引用卡片数组；now/uuid 供测试注入
 * @returns {{start:()=>string,delta:(text:string)=>string,finish:()=>string}} 每个方法返回要写出的 SSE 文本
 */
function createSiriResponse({ continueUrl, summary, contentKey = "content", rest, model = SIRI_MODEL_ID, session, annotations = [], now = () => Math.floor(Date.now() / 1000), uuid = randomUUID }) {
	const shell = envelope({ continueUrl, now, uuid, session });
	const head = `{${JSON.stringify(contentKey)}:"`;
	const members = rest ?? `, "suggestions":["", "", ""], "summary": ${JSON.stringify(summary)}`;
	const cites = Array.isArray(annotations) ? annotations : [];
	let full = "";
	let started = false;
	const deltaFrame = fragment => {
		full += fragment;
		return frame(E.delta, { item_index: 0, choice_index: 0, content_index: 0, delta: fragment });
	};

	return {
		/** 开头五个事件（会话、响应、choice、item、空内容） */
		start: () => shell.opening() + frame(E.itemAdded, { choice_index: 0, item: messageItem([]), index: 0 }) + frame(E.contentAdded, { item_index: 0, choice_index: 0, index: 0, content: text("") }),
		/** 一段模型输出文本 → 一个 delta 事件 */
		delta(chunk) {
			const prefix = started ? "" : head;
			started = true;
			return deltaFrame(prefix + escapeInner(chunk));
		},
		/** 补上 JSON 结尾，发出联网引用事件（若有），再依次发出各层 done / completed 事件 */
		finish() {
			const tail = `${started ? "" : head}"${members}}`;
			started = true;
			const tailFrame = deltaFrame(tail);
			const citationFrames = cites.map((annotation, index) => frame(E.annotationAdded, { annotation, item_index: 0, choice_index: 0, content_index: 0, index })).join("");
			const content = text(full, cites);
			const message = messageItem([content]);
			return (
				tailFrame +
				frame(E.valueDone, { item_index: 0, choice_index: 0, content_index: 0, value: full }) +
				citationFrames +
				frame(E.contentDone, { item_index: 0, choice_index: 0, index: 0, content }) +
				frame(E.itemDone, { choice_index: 0, item: message, index: 0 }) +
				shell.closing([message], model)
			);
		},
	};
}

/**
 * 一次性生成完整的文字响应体（Surge 的脚本只能一次返回整个响应，不能边生成边发）。
 * @param {{text:string,continueUrl:string,summary:string,model?:string,session?:{id:string,resumed:boolean},annotations?:object[],chunkSize?:number}} options 回答文本等参数
 * @returns {string} 完整的 SSE 文本
 */
function buildSiriBody({ text: answer, continueUrl, summary, model, session, annotations, chunkSize = 40 }) {
	const siri = createSiriResponse({ continueUrl, summary, model, session, annotations });
	return siri.start() + splitText(answer, chunkSize).map(chunk => siri.delta(chunk)).join("") + siri.finish();
}


const NAMES = ["通义千问", "千问", "Qwen"].join("|");
const WAKE = new RegExp(`^\\s*(?:${["嘿", "hey", "hi"].join("|")})\\s*siri[,，、\\s]*`, "i");
/** 「帮我问千问」「让千问」「请千问」「用千问」：[帮我] + 动词 + 千问，后面可以跟「一下」「吧」和标点 */
const ROUTE_VERB = new RegExp(
	`^(?:${["帮我", "帮忙", "麻烦", "请", "替我", "给我", "你"].join("|")})?(?:去|来)?(?:${["问问", "问一下", "问下", "问", "请教", "询问", "告诉", "让", "叫", "请", "用", "找", "跟", "对"].join("|")})\\s*(?:${NAMES})(?:大模型)?(?:一下|下|吧|呀|啊)?[,，、:：\\s]*(?:帮我|给我|替我|来|去)?\\s*`,
	"i",
);
/** 「千问，……」「千问帮我……」：把千问当称呼放在开头 */
const ROUTE_NAME = new RegExp(`^(?:${NAMES})(?:大模型)?(?:[,，、:：]\\s*|(?:帮我|帮忙|给我|替我)\\s*[,，、:：]?\\s*)`, "i");

/**
 * 去掉一句话开头的「嘿 Siri」和「问千问」「让千问」这类唤起说法，只留下真正要问的内容。
 * 只处理开头；「千问是什么」「介绍一下千问」这种把千问当话题的句子不会被改动；去掉之后什么都不剩时保持原样。
 * @param {string} text 转写出来的用户原话
 * @returns {string} 清理后的话
 */
function cleanSpeech(text) {
	const noWake = text.replace(WAKE, "").trimStart();
	const route = ROUTE_VERB.exec(noWake) ?? ROUTE_NAME.exec(noWake);
	return (route ? noWake.slice(route[0].length) : noWake).trim() || noWake.trim() || text.trim();
}


// Config values are intentionally restricted to plain syntax; no arbitrary headers or query strings.
function parseConfig(raw) {
  const parts = String(raw || "").split("|");
  if (parts.length !== 4 || parts[0] !== "1") return null;
  const [, base, key, model] = parts.map(s => s.trim());
  const m = /^https:\/\/((?:[A-Za-z0-9](?:[A-Za-z0-9.-]{0,251}[A-Za-z0-9])?))(?:\:([1-9][0-9]{0,4}))?(\/v1)\/?$/.exec(base);
  if (!m || m[1].includes("..") || (m[2] && Number(m[2]) > 65535) ||
      !/^[A-Za-z0-9._~+=\/-]{12,512}$/.test(key) || !/^[A-Za-z0-9_./:@-]{1,200}$/.test(model) ||
      /(?:\.invalid|\.example|\.test)$/i.test(m[1])) return null;
  const origin = "https://" + m[1] + (m[2] ? ":" + m[2] : "");
  return {url: origin + "/v1/chat/completions", site: origin, key, model};
}

function readText(body) {
  // Do not route writing tools/visual content; only the known plain-text request form.
  if (!body || !Array.isArray(body.input) ||
      body.configuration?.response_configuration_group_id !== "siri.multimodal.noRTI" ||
      body.response_format?.json_schema?.content_property !== "content") return null;
  const items = body.input.filter(item => item && item.type === "message");
  if (items.length !== body.input.length || !items.length) return null;
  const last = items[items.length - 1];
  if (last.message?.role !== "user") return null;
  // Never copy history, images, arbitrary metadata, or original headers into the outbound body.
  if (items.some(item => !["user","assistant"].includes(item.message?.role) ||
    (typeof item.message.content !== "string" && (!Array.isArray(item.message.content) ||
    item.message.content.some(p => !p || (p.type !== undefined && p.type !== "text") || typeof p.text !== "string"))))) return null;
  const content = last.message.content;
  let value = typeof content === "string" ? content : content.map(p => p.text).join("\n");
  const spoken = value.replace(WAKE, "").trim();
  const activation = ROUTE_VERB.exec(spoken) ?? ROUTE_NAME.exec(spoken);
  if (!activation) return null;
  // Explicitly name Magpie in the utterance, rather than automatically redirecting an ordinary Qwen question.
  const optIn = /^(?:用|通过|交给)?(?:Magpie|喜鹊)(?:回答|处理)?[，、,:：\s]+/i.exec(spoken.slice(activation[0].length));
  if (!optIn) return null;
  value = spoken.slice(activation[0].length+optIn[0].length).trim();
  if (!value || value.length > 12000) return null;
  return value;
}

function start(req, args, post, finish) {
  let finished = false;
  const done = value => { if (!finished) { finished = true; finish(value); } };
  // Scope is identical to the original text endpoint, with strict protocol and Siri UA checks.
  const route = /^https:\/\/prod-yabuli\.qianwen\.com\/v1\/sessions\/(?:([\w-]+)\/)?responses(?:\?[^#]*)?$/.exec(String(req?.url || ""));
  if (!route || String(req.method || "").toUpperCase() !== "POST") return done({});
  const headers = req.headers || {};
  const uaName = Object.keys(headers).find(k => k.toLowerCase() === "user-agent");
  if (!uaName || !/^Siri\b/i.test(String(headers[uaName]))) return done({});
  const resumed = typeof route[1] === "string";
  const session = {id: resumed ? route[1] : newSessionId(), resumed};
  const localReply = (answer, site) => {
    // Do not echo user text or raw errors into a metadata field.
    const body = buildSiriBody({text:answer, continueUrl:"https://example.invalid/", summary:"Magpie", session});
    done({response:{status:200,headers:{"Content-Type":"text/event-stream; charset=utf-8","Cache-Control":"no-store"},body}});
  };
  // Only explicitly activated plain-text requests are handled; unrelated/malformed input is not sent to Magpie. Configuration/gateway errors after activation fail locally.
  if (!String(args || "").startsWith("1|")) return done({});
  const cfg = parseConfig(args);
  let body;
  try {
    if (typeof req.body !== "string" || req.body.length > 131072) return done({});
    body = JSON.parse(req.body);
  } catch { return done({}); }
  const prompt = readText(body);
  if (!prompt) return done({});
  if (!cfg) return localReply("请在模块设置填写自己的 HTTPS Magpie 地址、专用网关密钥和模型 ID。");
  try {
    post({
      url:cfg.url,
      headers:{"Authorization":"Bearer "+cfg.key,"Content-Type":"application/json","Accept":"application/json"},
      body:JSON.stringify({model:cfg.model,messages:[{role:"user",content:prompt}],stream:false,max_tokens:1024}),
      timeout:35,
      "auto-redirect":false
    },(error,res,raw)=>{
      if(finished) return;
      if(error || !res || !Number.isInteger(Number(res.status)) || Number(res.status)<200 || Number(res.status)>=300 || typeof raw!=="string" || raw.length>131072)
        return localReply("Magpie 请求失败，请检查网关连接或密钥。",cfg.site);
      try{
        const answer=JSON.parse(raw)?.choices?.[0]?.message?.content;
        if(typeof answer!=="string" || !answer.trim() || answer.length>24000)
          return localReply("Magpie 未返回有效的文本回答。",cfg.site);
        return localReply(answer.trim(),cfg.site);
      }catch{return localReply("Magpie 响应格式不支持。",cfg.site);}
    });
  } catch { return localReply("Magpie 请求失败。",cfg.site); }
}

if(typeof $request !== "undefined" && typeof $done === "function" && typeof $httpClient !== "undefined"){
  start($request,typeof $argument === "string" ? $argument : "",(opts,cb)=>$httpClient.post(opts,cb),$done);
}
}());
