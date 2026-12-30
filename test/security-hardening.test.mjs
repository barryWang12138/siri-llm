import assert from "node:assert/strict";
import { test } from "node:test";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { FEATURES, identifyFeature, isEnabled } from "../src/features.mjs";
import { ARGUMENTS } from "../src/arguments.mjs";
import { normalizeRelayURL, normalizeAzureURL } from "../src/urls.mjs";
import { normalizeValues } from "../src/settings-rules.mjs";
import { readImageResult, parseImageResponse } from "../src/image.mjs";
import { recallConversation, rememberConversation } from "../src/session.mjs";
import * as state from "../src/state.mjs";
import { randomToken, issueToken, checkToken, TOKEN_TTL } from "../src/web-auth.mjs";
import { Storage, fetch as offlineFetch } from "../src/deps.mjs";
import { log, setLogLevel } from "../src/log.mjs";
import { notify } from "../src/notify.mjs";
import { loadArgs, clearSettings, saveSettings } from "../src/settings.mjs";
import { buildView } from "../src/web-api.mjs";
import { errorMessage } from "../src/llm.mjs";

test("feature flags default off, and unknown/inconsistent requests are not assigned", () => {
    for (const { id, arg } of FEATURES) {
        assert.equal(ARGUMENTS.find(x => x.name === arg).value, "0");
        for (const val of [undefined,"","0","true","yes","anything"]) assert.equal(isEnabled({[arg]:val},id),false);
        assert.equal(isEnabled({[arg]:"1"},id),true);
    }
    assert.equal(isEnabled({}, "unknown"), false);
    const body = { configuration: { response_configuration_group_id: "compose_synthetic" } };
    assert.equal(identifyFeature("UnknownFixture", body), null);
    assert.equal(identifyFeature("Siri", body), null);
    assert.equal(identifyFeature("WritingTools", {}), null);
    assert.equal(identifyFeature(undefined, undefined), null);
});

test("HTTPS URL guards reject insecure/ambiguous inputs", () => {
    assert.equal(normalizeRelayURL("https://nas.example.invalid"),"https://nas.example.invalid/v1");
    assert.equal(normalizeRelayURL("https://nas.example.invalid:8443/custom/v1/"),"https://nas.example.invalid:8443/custom/v1");
    for (const url of ["http://nas.example.invalid","https://u:p@nas.example.invalid","https://nas.example.invalid/#secret","https://nas.example.invalid/v1?key=secret","https://","https://a b","https:\\nas.example.invalid"]) {
        assert.equal(normalizeRelayURL(url),"", url);
    }
    assert.equal(normalizeAzureURL("http://nas.example.invalid"),null);
    assert.equal(normalizeAzureURL("https://u:p@nas.example.invalid"),null);
    assert.equal(normalizeAzureURL("https://nas.example.invalid?key=secret"),null);
    assert.deepEqual(normalizeAzureURL("https://nas.example.invalid/openai/v1?api-version=2024-10-21"),{baseURL:"https://nas.example.invalid",apiVersion:"2024-10-21"});
    assert.equal(normalizeValues({ RelayURL:"http://nas.example.invalid" }).errors.length,1);
    assert.equal(normalizeValues({ Custom_abc_URL:"http://nas.example.invalid" }).errors.length,1);
    assert.equal(normalizeValues({ LogLevel:"DEBUG" }).errors.length,1);
});

test("no remote image URLs; only size bounded inline base64", async () => {
    assert.throws(() => parseImageResponse(200, JSON.stringify({data:[{url:"https://untrusted.invalid/f.png"}]})));
    await assert.rejects(() => readImageResult({url:"https://untrusted.invalid/f.png"}));
    await assert.rejects(() => readImageResult({b64:"not base64!"}));
    await assert.rejects(() => readImageResult({b64:"abc"}));
    await assert.rejects(() => readImageResult({b64:"A".repeat(12_000_004)}));
    assert.deepEqual(await readImageResult({b64:"AQID"}),Uint8Array.from([1,2,3]));
});

test("conversation and request state keep no secrets, image cache, errors or balance", () => {
    state.resetStats();
    const sentinel = "synthetic-private-value";
    Storage.setItem("SiriLLMSessions",{fixture:{messages:[sentinel]}});
    assert.deepEqual(recallConversation("fixture"),[]);
    assert.equal(rememberConversation("new", [{parts:[{text:sentinel}]}]), false);
    state.recordRequest({ok:false, model:sentinel, error:sentinel});
    state.recordTest({ok:true,reply:sentinel});
    state.saveBalance({id:sentinel,text:sentinel});
    assert.throws(() => state.saveImage({id:"fixture",b64:sentinel}));
    assert.equal(state.loadImage("fixture"),null);
    assert.deepEqual(state.readState(),{ok:0,fail:1,passed:0});
    assert.equal(errorMessage(JSON.stringify({error:sentinel})),"上游服务请求失败");
    Storage.removeItem("SiriLLMSessions");
});

test("no external I/O or secret logging, even if callbacks/globals are present", async () => {
    const stops = ["fetch","$httpClient","$task","$persistentStore","$notify","$notification","$done"];
    const originals = stops.map(k => [k,globalThis[k]]);
    let invoked = 0;
    const fail = () => { invoked++; throw Error("Unexpected I/O") };
    try {
        for (const [k] of originals) globalThis[k] = new Proxy(fail,{get:()=>fail});
        const saved = console.log; console.log = fail;
        try {
            setLogLevel("ALL"); log.error("synthetic-secret"); log.info("synthetic-secret"); notify("fixture","fixture","fixture");
            await assert.rejects(offlineFetch({url:"https://untrusted.invalid", headers:{Authorization:"test-only"}}), /network access disabled/);
            Storage.setItem("fixture",{x:1});
            assert.deepEqual(Storage.getItem("fixture"),{x:1});
            Storage.removeItem("fixture");
        } finally { console.log = saved; }
        assert.equal(invoked,0);
    } finally { for (const [k,v] of originals) { if (v === undefined) delete globalThis[k]; else globalThis[k] = v; } }
});

test("panel never accepts weak random or extends absolute token life", () => {
    assert.throws(()=>randomToken(16,{}),/安全随机数不可用/);
    Storage.removeItem("SiriLLMPanelToken");
    const now=1_000_000;
    const tok=issueToken(now);
    assert.match(tok,/^[a-f0-9]{32}$/);
    assert.equal(checkToken(tok,now+TOKEN_TTL-1),true);
    assert.equal(checkToken(tok,now+TOKEN_TTL),false);
    Storage.removeItem("SiriLLMPanelToken");
});

test("panel settings ignore proxy globals and reject storing credentials", () => {
    clearSettings();
    const previous = globalThis.$argument;
    globalThis.$argument={RelayKey:"synthetic-api-key",EnableChat:"1"};
    try {
        assert.deepEqual(loadArgs(),{});
        for (const key of ["RelayKey","GrokKey","Custom_abc_Key","Custom_abc_Headers","Custom_abc_Body"]) {
            assert.throws(()=>saveSettings({set:{[key]:"synthetic-secret"}}),/不保存密钥/);
        }
        const view = JSON.stringify(buildView());
        assert.equal(view.includes("synthetic-api-key"),false);
        assert.equal(view.includes("synthetic-secret"),false);
    } finally {
        if (previous===undefined) delete globalThis.$argument; else globalThis.$argument=previous;
        clearSettings();
    }
});

test("no prebuilt modules or alternative deployment entry points", async () => {
    const root=new URL("../",import.meta.url);
    assert.equal(readdirSync(root).some(name=>name.startsWith("Siri.LLM.")),false);
    const dist=new URL("dist/",root);
    if (existsSync(dist)) assert.equal(readdirSync(dist).some(name=>name.endsWith(".js")),false);
    for (const name of ["build.mjs","e2e.mjs","bundle-options.mjs","src/module.mjs","dev/panel-server.mjs",...readdirSync(new URL("src/",root)).filter(n=>n.endsWith(".entry.mjs")).map(n=>"src/"+n)]) {
        assert.match(readFileSync(new URL(name,root),"utf8"),/^throw new Error\("Security review branch:/);
        await assert.rejects(import(new URL(name,root)),/Security review branch/);
    }
});

test("NAS module contains only fixed-format precise DIRECT rules and no executable options", () => {
    const file=readFileSync(new URL("../Magpie-NAS-Direct.sgmodule",import.meta.url),"utf8");
    const active=file.split(/\r?\n/).map(line=>line.trim()).filter(line=>line && !line.startsWith("#"));
    assert.deepEqual(active,["[Rule]","DOMAIN,{{{GatewayHost}}},DIRECT","IP-CIDR,{{{GatewayIPv4}}}/32,DIRECT,no-resolve"]);
    assert.match(file,/^#!arguments=GatewayHost:magpie\.invalid,GatewayIPv4:192\.0\.2\.1$/m);
    assert.doesNotMatch(file,/\[(?:MITM|Script|URL Rewrite|Host|General)\]|script-path=|https?:\/\//i);
});

test("reject query, fragment, and userinfo in all configured URL fields before panel display", () => {
    clearSettings();
    const key="SYNTHETIC-ONLY-CANARY";
    const urls=[
        "https://nas.example.invalid/v1?key="+key,
        "https://nas.example.invalid/v1#"+key,
        "https://"+key+"@nas.example.invalid/v1",
        "https://@nas.example.invalid/v1",
        "https://nas.example.invalid/v1?",
        "https://nas.example.invalid/v1#",
        "https:///nas.example.invalid/v1"
    ];
    for (const field of ["RelayURL","ImageEditURL","Custom_abc_URL"]) {
        for (const url of urls) {
            const values={CustomIds:"abc",[field]:url};
            const result=normalizeValues(values);
            assert.equal(result.errors.length,1,field);
            assert.equal(JSON.stringify(result).includes(key),false);
            assert.throws(()=>saveSettings({set:values}),/不安全/);
        }
    }
    const good=normalizeValues({CustomIds:"abc",Custom_abc_URL:"https://nas.example.invalid/v1"});
    assert.deepEqual(good.errors,[]);
    saveSettings({set:good.values});
    assert.equal(loadArgs().Custom_abc_URL,"https://nas.example.invalid/v1");
    // Simulate a stale test-only setting outside normal validation. Never read it into the panel view.
    Storage.setItem("SiriLLMSettings",{CustomIds:"abc",Custom_abc_URL:urls[0],RelayKey:key});
    assert.equal(JSON.stringify(buildView()).includes(key),false);
    clearSettings();
});

test("direct calls to dormant proxy runtime functions fail before reading proxy globals", async () => {
    const fixtures=["$request","$argument","$trigger","$task","$httpClient","$persistentStore","$done"];
    const descriptors=fixtures.map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]);
    let accessed=0;
    try {
        for (const key of fixtures) Object.defineProperty(globalThis,key,{configurable:true,get(){accessed++;throw Error("unexpected proxy global access");}});
        for (const [file, method] of [["main","run"],["account","run"],["web","run"],["serve-image","run"],["panel","runPanel"]]) {
            const mod=await import("../src/"+file+".mjs");
            await assert.rejects(async()=>mod[method](),/proxy runtime disabled/);
        }
        assert.equal(accessed,0);
    } finally {
        for (const [key,d] of descriptors) { if (d) Object.defineProperty(globalThis,key,d); else delete globalThis[key]; }
    }
});
