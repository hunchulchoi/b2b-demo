import fs from 'node:fs';
import assert from 'node:assert/strict';
// 전용 headless Chrome을 --remote-debugging-port=9338로 실행한 후 사용한다.
const debugUrl = process.env.CHROME_DEBUG_URL ?? 'http://localhost:9338';
const appUrl = process.env.APP_URL ?? 'http://localhost:3000';
const screenshotDir = process.env.SCREENSHOT_DIR ?? '.tmp/site-chrome';
fs.mkdirSync(screenshotDir, { recursive: true });
const target = await (await fetch(`${debugUrl}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, {once:true}));
let nextId=0; const pending = new Map();
ws.addEventListener('message',e=>{ const m=JSON.parse(e.data); if(m.id){ const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);} });
const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++nextId;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
const evalPage=async(expression)=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
const waitFor=async(expression)=>{for(let i=0;i<60;i++){if(await evalPage(expression))return;await new Promise(r=>setTimeout(r,250));}throw Error('Timed out: '+expression);};
try {
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
await send('Page.navigate',{url:appUrl});
await waitFor('Boolean(document.querySelector(".demo-notice")?.open)');
assert.equal(await evalPage('document.querySelector(".demo-notice").matches(":modal")'),true);
assert.equal(await evalPage('document.querySelector(".demo-notice").contains(document.activeElement)'),true);
for (let i = 0; i < 6; i++) {
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
  // Chrome은 Tab 순환 중 주소창으로 포커스를 넘길 수 있다. 페이지 내에서는 모달 안에 있어야 한다.
  assert.equal(await evalPage('!document.hasFocus() || document.querySelector(".demo-notice").contains(document.activeElement)'), true);
}
fs.writeFileSync(`${screenshotDir}/desktop.png`,Buffer.from((await send('Page.captureScreenshot',{format:'png'})).data,'base64'));
await evalPage('document.querySelector(".demo-notice-confirm").click()');
await waitFor('!document.querySelector(".demo-notice").open');
await send('Page.reload');
await waitFor('Boolean(document.querySelector(".demo-notice")?.open)');
await evalPage('document.querySelector(".demo-notice-choice input").click()');
await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
await waitFor('!document.querySelector(".demo-notice").open');
await send('Page.reload');
await waitFor('document.readyState === "complete" && Boolean(document.querySelector(".demo-notice"))');
assert.equal(await evalPage('document.querySelector(".demo-notice").open'),false);
assert.equal(await evalPage('Boolean(document.querySelector("footer"))'),true);
await send('Emulation.setDeviceMetricsOverride',{width:360,height:800,deviceScaleFactor:1,mobile:true});
await evalPage('document.querySelector(".demo-notice").showModal()');
fs.writeFileSync(`${screenshotDir}/mobile.png`,Buffer.from((await send('Page.captureScreenshot',{format:'png'})).data,'base64'));
assert.equal(await evalPage('document.documentElement.scrollWidth <= window.innerWidth'),true);
await evalPage('document.querySelector(".demo-notice-close").click()');
await waitFor('!document.querySelector(".demo-notice").open');
fs.writeFileSync(`${screenshotDir}/mobile-page.png`,Buffer.from((await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true})).data,'base64'));
// 상품 검색창: 입력·버튼 실제 높이 일치 회귀 (데스크톱 52px / 모바일 48px)
await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
await send('Page.navigate',{url:`${appUrl}/products`});
await waitFor('Boolean(document.querySelector(".product-search input"))');
await evalPage('if(document.querySelector(".demo-notice")?.open) document.querySelector(".demo-notice-confirm").click()');
const dims='(()=>{const f=document.querySelector(".product-search");return[f.querySelector("input").getBoundingClientRect().height,f.querySelector(".btn").getBoundingClientRect().height]})()';
assert.deepEqual(await evalPage(dims),[52,52]);
await send('Emulation.setDeviceMetricsOverride',{width:360,height:800,deviceScaleFactor:1,mobile:true});
await new Promise(r=>setTimeout(r,300));
assert.deepEqual(await evalPage(dims),[48,48]);
assert.equal(await evalPage('document.documentElement.scrollWidth <= window.innerWidth'),true);
console.log('PASS: native modal, initial focus, confirm close, keyboard modal isolation, repeat display, Escape close, per-tab dismissal, footer and 360px viewport overflow, product search input/button equal height.');
 } finally {
  await fetch(`${debugUrl}/json/close/${target.id}`);
  ws.close();
}
