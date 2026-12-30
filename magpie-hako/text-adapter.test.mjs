import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const code=readFileSync(new URL('./text-adapter.js',import.meta.url),'utf8');
const req=()=>({
  url:'https://prod-yabuli.qianwen.com/v1/sessions/responses',
  method:'POST',headers:{'User-Agent':'Siri (synthetic)','Authorization':'CANARY_ORIGINAL_AUTH','Cookie':'CANARY_ORIGINAL_COOKIE'},
  body:JSON.stringify({configuration:{response_configuration_group_id:'siri.multimodal.noRTI'},response_format:{json_schema:{content_property:'content'}},input:[{type:'message',message:{role:'user',content:[{type:'text',text:'帮我问千问 用Magpie回答，测试问题'}]}}]})
});
const config='1|https://magpie.example.com/v1|fake-test-key-0123|group/test';
function run({r=req(),args=config,reply={choices:[{message:{content:'测试答案'}}]},status=200,error=null,throws=false}={}){
 const calls=[],done=[];
 const sandbox={$request:r,$argument:args,$httpClient:{post(o,cb){calls.push(o);if(throws)throw Error('CANARY_ERROR');cb(error,{status},JSON.stringify(reply));cb(error,{status},JSON.stringify(reply));}},$done:x=>done.push(x)};
 Object.defineProperty(sandbox,'$persistentStore',{get(){throw Error('unexpected storage');}});
 Object.defineProperty(sandbox,'console',{get(){throw Error('unexpected console');}});
 vm.runInNewContext(code,sandbox,{timeout:1000});
 assert.equal(done.length,1);
 return {calls,out:done[0]};
}
function textOf(out) {
 const lines=out.response.body.split('\n');
 const fragments=lines.filter(l=>l.startsWith('data: ')).map(l=>JSON.parse(l.slice(6))).filter(x=>x.type.endsWith('.delta')).map(x=>x[x.type].delta).join('');
 return JSON.parse(fragments).content;
}
test('only the configured gateway receives the explicitly spoken text, never original auth',()=>{
 const {calls,out}=run();
 assert.equal(calls.length,1); assert.equal(calls[0].url,'https://magpie.example.com/v1/chat/completions'); assert.equal(calls[0]['auto-redirect'],false);
 assert.equal(calls[0].headers.Authorization,'Bearer fake-test-key-0123');
 const sent=JSON.stringify(calls[0]); assert.ok(!sent.includes('CANARY_ORIGINAL_AUTH')&&!sent.includes('CANARY_ORIGINAL_COOKIE'));
 assert.equal(JSON.parse(calls[0].body).messages[0].content,'测试问题'); assert.equal(textOf(out),'测试答案');
});
test('only latest text, no persistent history or previous content',()=>{
 const r=req();const b=JSON.parse(r.body);b.input.unshift({type:'message',message:{role:'assistant',content:[{type:'text',text:'CANARY_HISTORY'}]}});r.body=JSON.stringify(b);
 const {calls}=run({r}); assert.equal(calls.length,1);assert.ok(!JSON.stringify(calls).includes('CANARY_HISTORY'));
});
test('unrelated traffic and writing-tools user agent are unchanged, no network',()=>{
 for(const update of [{url:'https://example.invalid/other'},{headers:{'User-Agent':'WritingTools'}},{method:'GET'}]){
  const {calls,out}=run({r:{...req(),...update}});assert.equal(calls.length,0);assert.equal(JSON.stringify(out),'{}');
 }
});
test('malformed data, image, unknown schema, tool message are rejected locally',()=>{
 for(const mutate of [b=>{b.input[0].message.content.push({type:'image_url',image_url:{url:'CANARY_IMAGE'}})},b=>{b.configuration.response_configuration_group_id='compose_none'},b=>{b.input.push({type:'tool_call'})},b=>{b.response_format.json_schema.content_property='body'}]){
 const r=req();const b=JSON.parse(r.body);mutate(b);r.body=JSON.stringify(b);const {calls,out}=run({r});assert.equal(calls.length,0);assert.equal(JSON.stringify(out),'{}');
 }
});
test('non-HTTPS, userinfo/query/fragment or invalid key prohibited without network',()=>{
 for(const bad of ['http://magpie.example.com/v1','https://u@magpie.example.com/v1','https://magpie.example.com/v1?key=CANARY','https://magpie.example.com/v1#x','https://magpie.invalid/v1','https://magpie.example.com:99999/v1']){
 const {calls,out}=run({args:'1|'+bad+'|fake-test-key-0123|group/test'});assert.equal(calls.length,0);assert.ok(textOf(out).includes('设置'));
 }
});
test('all gateway errors remain local and do not disclose error contents or fall through',()=>{
 for(const opts of [{status:302},{status:401,reply:{error:'CANARY_ERROR'}},{error:'CANARY_ERROR'},{throws:true},{reply:{error:'CANARY_ERROR'}}]){
 const {calls,out}=run(opts);assert.equal(calls.length,1);assert.equal(out.response.status,200);assert.ok(!JSON.stringify(out).includes('CANARY_ERROR'));assert.ok(textOf(out).includes('Magpie'));
 }
});

test('requires both module opt-in and explicitly naming Magpie in the same utterance',()=>{
 const off=run({args:config.replace('1|','0|')});assert.equal(off.calls.length,0);assert.equal(JSON.stringify(off.out),'{}');
 const r=req(); const b=JSON.parse(r.body); b.input[0].message.content[0].text='普通提问';r.body=JSON.stringify(b);
 const noMarker=run({r});assert.equal(noMarker.calls.length,0);assert.equal(JSON.stringify(noMarker.out),'{}');
 b.input[0].message.content[0].text='帮我问千问 测试问题';r.body=JSON.stringify(b);
 const ordinaryQwen=run({r});assert.equal(ordinaryQwen.calls.length,0);assert.equal(JSON.stringify(ordinaryQwen.out),'{}');
});
