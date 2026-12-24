const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const studio = new URL(process.env.SCHEME_TEST_URL || 'http://127.0.0.1:8765/studio-v2/');
studio.hash = 'projects';
const mockUrl = 'https://mock-api.example/v1/chat/completions';
const controller = { model: 'STM32F103C8T6', role: '主控' };

const lamp = {
  title: '人体感应台灯',
  sample(old) {
    return {
      title: this.title,
      devices: [
        controller,
        { model: 'TCRT5000 反射式红外模块', role: '近距离检测白卡靠近和移开' },
        { model: '按键', role: '切换模式和亮度' },
        ...(old ? [
          { model: '5 V 白光 LED', role: '台灯照明灯板' },
          { model: '3.3 V 触发的 MOS 管模块，带续流二极管', role: '控制 5 V 白光 LED 灯板' },
        ] : [
          { model: '白色 LED', role: 'GPIO 串联限流电阻控制亮灭，模拟台灯' },
        ]),
      ],
      functions: [
        old ? '感应模式下白卡贴近 TCRT5000 探头时通过 MOS 管点亮 5 V 白光 LED 灯板，移开后延时熄灭'
          : '感应模式下白卡贴近 TCRT5000 探头时点亮白色 LED，移开后延时熄灭',
        '短按按键切换到常亮模式，移开白卡仍保持点亮，再按一次恢复感应模式',
        '常亮模式下长按按键切换亮度档位，灯光依次在低、中、高三档之间变化',
      ],
    };
  },
  forbidden: /MOS|灯板|5\s*V\s*白光\s*LED/i,
  check(parts, functions) {
    assert.match(parts, /白色\s*LED/i);
    const features = functions.join('\n');
    assert.match(parts + features, /GPIO/i);
    assert.match(parts + features, /限流电阻/);
    assert.match(features, /TCRT5000/i);
    assert.match(features, /白卡.*(?:点亮|亮灯).*移开.*(?:熄灭|关灯)/);
    assert.match(features, /按键.*常亮/);
    assert.match(features, /亮度.*档/);
  },
};

const lock = {
  title: '门禁电磁锁状态演示',
  sample(old) {
    return {
      title: this.title,
      devices: [
        controller,
        { model: 'MFRC522 读卡模块', role: '读取门禁卡编号' },
        ...(old ? [
          { model: '12 V 脉冲开锁式电磁柜锁', role: '授权后执行开锁' },
          { model: '3.3 V 继电器', role: '控制电磁柜锁供电' },
          { model: '12 V 成品稳压适配器，带过流保护', role: '单独为柜锁供电' },
        ] : [
          { model: '绿色 LED', role: 'GPIO 串联限流电阻，模拟开锁状态' },
          { model: '红色 LED', role: 'GPIO 串联限流电阻，模拟上锁状态' },
        ]),
      ],
      functions: old ? [
        '使用 MFRC522 识别授权卡后，主控通过继电器接通 12 V 电磁柜锁，执行开锁',
        '检测到未授权卡时拒绝开锁，保持柜锁关闭',
        '开锁后计时结束，主控断开继电器，恢复上锁状态',
      ] : [
        '使用 MFRC522 识别授权卡后，点亮绿色 LED 并熄灭红色 LED，模拟开锁',
        '检测到未授权卡时拒绝开锁，红色 LED 闪烁两次后保持点亮',
        '开锁后计时结束，熄灭绿色 LED 并点亮红色 LED，恢复上锁状态',
      ],
    };
  },
  forbidden: /12\s*(?:V|伏)|柜锁|稳压适配器|继电器|(?:驱动|接通|供电给)电磁锁/i,
  check(parts, functions) {
    assert.match(parts, /绿色\s*LED/i);
    assert.match(parts, /红色\s*LED/i);
    const features = functions.join('\n');
    assert.match(features, /MFRC522/i);
    assert.match(features, /授权卡.*绿/);
    assert.match(features, /未授权卡.*(?:拒绝|保持上锁|不开锁)/);
    assert.match(features, /(?:计时|延时|超时|秒).*(?:恢复上锁|重新上锁|回到上锁)/);
    assert.match(features, /红/);
  },
};

async function checkPreview(page, scenario) {
  const preview = page.locator('#scheme-preview');
  await preview.locator('li').first().waitFor();
  assert.equal(await preview.locator('h1').innerText(), scenario.title);
  assert.doesNotMatch(await preview.innerHTML(), scenario.forbidden);
  const functions = await preview.locator('li').allTextContents();
  assert.equal(functions.length, 3);
  scenario.check(await preview.locator('p').innerText(), functions);
  return preview.innerText();
}

async function runScenario(browser, scenario) {
  const context = await browser.newContext({ reducedMotion: 'reduce', serviceWorkers: 'block' });
  try {
    await context.addInitScript(apiUrl => {
      localStorage.setItem('mcu-paper-studio-v2.api-settings', JSON.stringify({
        provider: 'compatible', apiUrl, apiKey: 'local-test-key', chatModel: 'test-model',
      }));
      // Capture each committed result so a later repair cannot hide an earlier bad save.
      window.savedSchemes = [];
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (value, ...args) {
        const request = put.call(this, value, ...args);
        if (this.name === 'projects' && value?.scheme?.structured) {
          const saved = structuredClone(value.scheme);
          this.transaction.addEventListener('complete', () => window.savedSchemes.push(saved));
        }
        return request;
      };
    }, mockUrl);

    const errors = [];
    let generations = 0;
    let blockedPosts = 0;
    await context.route('**/*', route => {
      const request = route.request();
      if (request.url() === mockUrl && request.method() === 'OPTIONS') {
        return route.fulfill({ status: 204, headers: {
          'access-control-allow-origin': studio.origin,
          'access-control-allow-methods': 'POST',
          'access-control-allow-headers': request.headers()['access-control-request-headers'] || 'authorization, content-type',
        } });
      }
      if (request.method() !== 'POST') {
        if (['GET', 'HEAD'].includes(request.method()) && new URL(request.url()).origin === studio.origin) {
          return route.continue();
        }
        return route.abort();
      }
      if (request.url() !== mockUrl) {
        blockedPosts++;
        return route.abort();
      }
      const { messages } = request.postDataJSON();
      let content = '连接正常';
      if (messages?.[0]?.content.includes('你独立复核本科单片机演示方案')) {
        content=require('./scheme-review-fixture.cjs')(messages);
      } else if (messages?.[0]?.content.includes('你是单片机项目方案设计工程师')) {
        generations++;
        content = JSON.stringify(scenario.sample(generations === 1));
      }
      return route.fulfill({
        headers: { 'access-control-allow-origin': studio.origin },
        json: { choices: [{ message: { role: 'assistant', content }, finish_reason: 'stop' }] },
      });
    });

    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(studio.href);
    await page.locator('#btn-new-project').click();
    await page.locator('input[name="new-project-start"][value="scheme"]').check();
    await page.locator('#new-project-form button[type="submit"]').click();
    await page.locator('#scheme-title-input').fill(scenario.title);
    assert.equal(await page.locator('#scheme-requirements').inputValue(), '');
    await page.locator('input[name="scheme-count-mode"][value="custom"]').check();
    await page.locator('#scheme-count').fill('3');
    await page.locator('#scheme-form button[type="submit"]').click();
    await page.locator('#scheme-status').filter({ hasText: '已生成' }).waitFor();
    assert.ok([1, 2].includes(generations), 'expected a local correction or one retry');
    const beforeReload = await checkPreview(page, scenario);
    const saved = await page.evaluate(() => window.savedSchemes);
    assert.equal(saved.length, 1, 'only the corrected scheme should be committed');
    const { status, structured, text } = saved[0];
    assert.equal(status, 'ready');
    assert.doesNotMatch(JSON.stringify([structured, text]), scenario.forbidden);
    assert.equal(structured.functions.length, 3);
    const leds = structured.devices.map(item => item.model).filter(name => /LED/i.test(name));
    assert.deepEqual(leds.sort(), scenario === lamp ? ['白色 LED'] : ['红色 LED', '绿色 LED']);
    scenario.check(JSON.stringify(structured.devices), structured.functions);
    const shown=await page.locator('#scheme-preview .scheme-parts span').evaluateAll(elements=>elements.map(e=>({full:e.title,label:e.textContent})));
    assert.deepEqual(shown.map(d=>d.full),structured.devices.map(d=>d.model));
    for(const item of shown)assert.ok(text.includes(item.label),item.label);
    if (scenario===lamp) assert.match(text,/TCRT5000（靠近检测）/);
    for (const item of structured.functions) assert.ok(text.includes(item), item);

    const callsBeforeReload = generations;
    await page.reload();
    await page.locator('[data-scheme-step="result"]').first().click();
    assert.equal(await checkPreview(page, scenario), beforeReload);
    assert.equal(generations, callsBeforeReload, 'reload should use the saved result');
    assert.equal(blockedPosts, 0);
    assert.deepEqual(errors, []);
    return generations;
  } finally {
    await context.close();
  }
}

(async () => {
  const browser = await chromium.launch({ headless: true, channel: 'msedge' });
  try {
    const lampCalls = await runScenario(browser, lamp);
    const lockCalls = await runScenario(browser, lock);
    console.log(JSON.stringify({
      status: 'passed', checks: ['white-led', 'lock-state-led', 'saved-results', 'reload'],
      mockGenerations: lampCalls + lockCalls, paidApiCalls: 0,
    }));
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
