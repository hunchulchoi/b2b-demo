import fs from 'node:fs';
import assert from 'node:assert/strict';
const appUrl = process.env.APP_URL ?? 'http://localhost:3011';
const debugUrl = process.env.CHROME_DEBUG_URL ?? 'http://localhost:9338';
const dir = '.tmp/mobile-commerce';
fs.mkdirSync(dir, { recursive: true });
const target = await (await fetch(debugUrl + '/json/new?about:blank', { method: 'PUT' })).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id = 0;
const pending = new Map();
ws.addEventListener('message', e => {
  const m = JSON.parse(e.data);
  if (!m.id) return;
  const p = pending.get(m.id);
  pending.delete(m.id);
  m.error ? p.reject(Error(m.error.message)) : p.resolve(m.result);
});
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const requestId = ++id;
  pending.set(requestId, { resolve, reject });
  ws.send(JSON.stringify({ id: requestId, method, params }));
});
const evaluate = async expression => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw Error(JSON.stringify(r.exceptionDetails));
  return r.result.value;
};
const waitFor = async expression => {
  for (let i = 0; i < 240; i++) {
    if (await evaluate(expression)) return;
    await new Promise(r => setTimeout(r, 250));
  }
  throw Error('Timed out: ' + expression);
};
const navigate = async path => {
  await send('Page.navigate', { url: appUrl + path });
  await waitFor('document.readyState === "complete"');
  await evaluate('if(document.querySelector(".demo-notice")?.open) document.querySelector(".demo-notice-confirm").click()');
};
try {
  await send('Page.enable');
  await navigate('/login');
  await waitFor('Boolean(document.querySelector("[data-testid=quick-login-buyer]"))');
  await evaluate('document.querySelector("[data-testid=quick-login-buyer]").click()');
  await waitFor('location.pathname === "/products" && Boolean(document.querySelector(".dtgrid"))');
  for (const width of [390, 360, 767, 768, 1440]) {
    await send('Emulation.setDeviceMetricsOverride', { width, height: 1000, deviceScaleFactor: 1, mobile: width <= 767 });
    for (const path of ['/products', '/quick-order']) {
      await navigate(path);
      await waitFor('Boolean(document.querySelector(".dtgrid"))');
      const metrics = await evaluate('(()=>{const wrap=document.querySelector(".dtgrid-wrap");const grid=document.querySelector(".dtgrid");const input=grid.querySelector("input");const r=input?.getBoundingClientRect();return {page:document.documentElement.scrollWidth,wrap:wrap.clientWidth,scroll:wrap.scrollWidth,grid:grid.getBoundingClientRect().width,input:r?{left:r.left,right:r.right,height:r.height,font:parseFloat(getComputedStyle(input).fontSize)}:null}})()');
      assert.ok(metrics.page <= width, path + ' page overflow');
      if (width <= 767) {
        assert.ok(metrics.scroll <= metrics.wrap + 1, path + ' mobile grid requires horizontal scroll: ' + JSON.stringify(metrics));
        assert.equal(await evaluate('Array.from(document.querySelector(".dtgrid-tbody [role=row]").querySelectorAll("[role=gridcell]")).every(c=>{const r=c.getBoundingClientRect();return r.left>=0 && r.right<=innerWidth && c.scrollWidth<=c.clientWidth+1})'), true, path + ' card cell overflows');
        assert.equal(await evaluate('Array.from(document.querySelectorAll(".dtgrid-sort")).every(b=>{const r=b.getBoundingClientRect();return r.height>=44 && r.width>=44})'), true, 'sort touch target');
        if (metrics.input) {
          assert.ok(metrics.input.left >= 0 && metrics.input.right <= width);
          assert.ok(metrics.input.height >= 44 && metrics.input.font >= 16);
        }
      }
      await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false }).then(r => fs.writeFileSync(dir + '/' + width + '-' + path.slice(1) + '.png', Buffer.from(r.data, 'base64')));
      if (path === '/products' && width === 390) {
        await evaluate('(()=>{const input=document.querySelector(".product-search input");const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set;setter.call(input,"볼트");input.dispatchEvent(new Event("input",{bubbles:true}));input.focus()})()');
        await waitFor('Boolean(document.querySelector(".search-suggest"))');
        assert.equal(await evaluate('document.querySelector(".search-suggest").getBoundingClientRect().bottom <= document.querySelector(".dtgrid-wrap").getBoundingClientRect().top'), true, 'suggestions overlap grid');
        await send('Page.captureScreenshot', { format: 'png' }).then(r => fs.writeFileSync(dir + '/suggestions.png', Buffer.from(r.data, 'base64')));
      }
      if (path === '/quick-order' && width === 390) {
        await evaluate('(()=>{const input=document.querySelector(".dtgrid input");const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set;setter.call(input,"1");input.dispatchEvent(new Event("input",{bubbles:true}))})()');
        await waitFor('Boolean(document.querySelector(".row-error"))');
        assert.equal(await evaluate('Boolean(document.querySelector("input[aria-invalid=true][aria-describedby]"))'), true);
        await evaluate('(()=>{const input=document.querySelector(".dtgrid input");const step=Number(input.step);const min=Number(input.closest("[role=row]").querySelector("[data-label=MOQ]").textContent);const value=Math.ceil(min/step)*step;Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(input,String(value));input.dispatchEvent(new Event("input",{bubbles:true}))})()');
        await waitFor('!document.querySelector(".row-error")');
        assert.equal(await evaluate('document.querySelector(".order-summary strong").textContent !== "0원"'), true);
        const expected = await evaluate('(()=>{const row=document.querySelector(".dtgrid input").closest("[role=row]");const qty=Number(row.querySelector("input").value);const price=Number(row.querySelector("[data-label=단가]").textContent.replaceAll(",",""));return (qty*price).toLocaleString("ko-KR")})()');
        assert.equal(await evaluate('document.querySelector(".dtgrid input").closest("[role=row]").querySelector("[data-label=금액]").textContent'), expected);
        assert.equal(await evaluate('document.querySelector(".order-summary strong").textContent'), expected + '원');
        const quantities = 'JSON.stringify(Array.from(document.querySelectorAll(".dtgrid input")).filter(i=>i.value!=="").map(i=>[i.closest("[role=row]").querySelector("[data-label=SKU]").textContent,i.value]))';
        const selected = await evaluate(quantities);
        const before = await evaluate('document.querySelector(".dtgrid-tbody [role=row]").textContent');
        await evaluate('document.querySelector(".dtgrid-sort").click()');
        await waitFor('Boolean(document.querySelector("[aria-sort=ascending]"))');
        await evaluate('document.querySelector(".dtgrid-sort").click()');
        await waitFor('Boolean(document.querySelector("[aria-sort=descending]"))');
        await waitFor('document.querySelector(".dtgrid-tbody [role=row]").textContent !== ' + JSON.stringify(before));
        assert.equal(await evaluate(quantities), selected, 'sorting changed SKU quantity');
        assert.equal(await evaluate('document.querySelector(".order-summary strong").textContent'), expected + '원');
        for (const text of ['공백없는아주긴산업용상품명'.repeat(8), 'LONGINDUSTRIALPRODUCT'.repeat(8)]) {
          await evaluate('document.querySelector(".commerce-product-name").textContent = ' + JSON.stringify(text));
          assert.equal(await evaluate('(()=>{const c=document.querySelector(".commerce-product-name").closest("[role=gridcell]");return c.scrollWidth<=c.clientWidth+1})()'), true, 'long product name overflows');
        }
      }
    }
  }
  console.log('PASS: 360/390/767/768/1440px products and quick order; mobile cells fit, 44px touch targets, autocomplete flow, MOQ error, exact totals, sorting preserves SKU quantity, long Korean/English names fit.');
} finally {
  ws.close();
  await fetch(debugUrl + '/json/close/' + target.id);
}
