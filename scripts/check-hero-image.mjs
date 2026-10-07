import fs from 'node:fs';
import assert from 'node:assert/strict';

// 전용 headless Chrome을 --remote-debugging-port=9338로 실행한 후 사용한다.
const debugUrl = process.env.CHROME_DEBUG_URL ?? 'http://localhost:9338';
const appUrl = process.env.APP_URL ?? 'http://localhost:3001';
const screenshotDir = '.tmp/hero-image';
fs.mkdirSync(screenshotDir, { recursive: true });

const target = await (await fetch(`${debugUrl}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.addEventListener('open', resolve, { once: true });
  ws.addEventListener('error', reject, { once: true });
});

let nextId = 0;
const pending = new Map();
ws.addEventListener('message', (event) => {
  const message = JSON.parse(event.data);
  if (!message.id) return;
  const request = pending.get(message.id);
  pending.delete(message.id);
  if (message.error) request.reject(new Error(message.error.message));
  else request.resolve(message.result);
});
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const id = ++nextId;
  pending.set(id, { resolve, reject });
  ws.send(JSON.stringify({ id, method, params }));
});
const evaluate = async (expression) => {
  const result = await send('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
  return result.result.value;
};
const waitFor = async (expression) => {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (await evaluate(expression)) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Timed out waiting for: ${expression}`);
};

try {
  await send('Page.enable');
  await send('Network.enable');
  await send('Network.clearBrowserCookies');
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: 'sessionStorage.setItem("b2b-demo-notice-dismissed", "1")',
  });

  for (const width of [320, 360, 768, 1440]) {
    await send('Emulation.setDeviceMetricsOverride', {
      width,
      height: 1000,
      deviceScaleFactor: 1,
      mobile: width < 768,
    });
    await send('Page.navigate', { url: appUrl });
    await waitFor('document.readyState === "complete"');
    await waitFor('Boolean(document.querySelector(".hero-copy"))');

    const state = await evaluate(`(() => {
      const stage = document.querySelector('.hero-stage');
      const image = document.querySelector('.hero-stage img');
      const copy = document.querySelector('.hero-copy');
      const cta = Array.from(document.querySelectorAll('.hero-copy a'))
        .find((link) => link.getAttribute('href') === '/products');
      const outerStage = stage?.getBoundingClientRect();
      const stageRect = outerStage && {
        left: outerStage.left + stage.clientLeft, top: outerStage.top + stage.clientTop,
        right: outerStage.left + stage.clientLeft + stage.clientWidth,
        bottom: outerStage.top + stage.clientTop + stage.clientHeight,
        width: stage.clientWidth, height: stage.clientHeight,
      };
      const imageRect = image?.getBoundingClientRect();
      const copyRect = copy?.getBoundingClientRect();
      const ctaRect = cta?.getBoundingClientRect();
      const ctaCenter = ctaRect && document.elementFromPoint(
        ctaRect.left + ctaRect.width / 2,
        ctaRect.top + ctaRect.height / 2,
      );
      return {
        overflow: document.documentElement.scrollWidth > innerWidth,
        src: image?.getAttribute('src'),
        width: image?.getAttribute('width'),
        height: image?.getAttribute('height'),
        alt: image?.getAttribute('alt'),
        priority: image?.getAttribute('fetchpriority'),
        complete: image?.complete,
        naturalWidth: image?.naturalWidth,
        displayWidth: imageRect?.width,
        stageRect: stageRect && { left: stageRect.left, top: stageRect.top, right: stageRect.right, bottom: stageRect.bottom, width: stageRect.width, height: stageRect.height },
        imageRect: imageRect && { left: imageRect.left, top: imageRect.top, right: imageRect.right, bottom: imageRect.bottom, width: imageRect.width, height: imageRect.height },
        copyRect: copyRect && { left: copyRect.left, top: copyRect.top, right: copyRect.right, bottom: copyRect.bottom },
        productCta: Boolean(cta),
        ctaReachable: Boolean(ctaCenter?.closest('a') === cta),
        summaryColumns: getComputedStyle(document.querySelector('.hero-workflow ol')).gridTemplateColumns.split(' ').length,
        hasSummary: Boolean(document.querySelector('.hero-workflow')),
      };
    })()`);

    assert.equal(state.overflow, false, `${width}px page overflow`);
    assert.equal(state.src, '/images/hero-procurement.webp', `${width}px hero src`);
    assert.equal(state.width, '1536', `${width}px hero image width attribute`);
    assert.equal(state.height, '1024', `${width}px hero image height attribute`);
    assert.equal(state.alt, '', `${width}px decorative image alt`);
    assert.equal(state.priority, 'high', `${width}px image fetch priority`);
    assert.equal(state.complete, true, `${width}px image complete`);
    assert.ok(state.naturalWidth > 0, `${width}px image loaded (naturalWidth)`);
    assert.ok(state.displayWidth >= 0, `${width}px image display width`);
    assert.equal(state.productCta, true, `${width}px products CTA href`);
    assert.equal(state.ctaReachable, true, `${width}px CTA center reaches its link above image/overlay`);
    assert.equal(state.hasSummary, true, `${width}px transaction summary`);
    assert.ok(state.stageRect && state.imageRect, `${width}px hero stage and image exist`);
    for (const edge of ['left', 'top', 'right', 'bottom', 'width', 'height']) {
      assert.ok(
        Math.abs(state.imageRect[edge] - state.stageRect[edge]) <= 1,
        `${width}px hero image fills stage ${edge} (${state.imageRect[edge]} vs ${state.stageRect[edge]})`,
      );
    }
    assert.ok(
      state.copyRect.left < state.imageRect.right && state.copyRect.right > state.imageRect.left
        && state.copyRect.top < state.imageRect.bottom && state.copyRect.bottom > state.imageRect.top,
      `${width}px hero copy overlaps full-stage image`,
    );
    if (width < 768) assert.equal(state.summaryColumns, 1, `${width}px readable summary rows`);

    const screenshot = await send('Page.captureScreenshot', {
      format: 'png',
      captureBeyondViewport: true,
    });
    fs.writeFileSync(`${screenshotDir}/home-${width}.png`, Buffer.from(screenshot.data, 'base64'));
  }
  console.log('PASS: full-stage hero image, copy overlap, CTA reachability, image attributes/loading, transaction summary, responsive layout and no overflow at 320/360/768/1440px');
} finally {
  await fetch(`${debugUrl}/json/close/${target.id}`).catch(() => {});
  ws.close();
}
