const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const studio = new URL(process.env.SCHEME_TEST_URL || 'http://127.0.0.1:8765/studio-v2/');
studio.hash = 'projects';
const mockUrl = 'https://mock-api.example/v1/chat/completions';
const title = '基于STM32的温室自动浇水系统';
const requirements = '检测土壤湿度，按键控制水泵，显示湿度';
const scaleRequirements = '称重、去皮和单位切换';
const wateringBrief = {
  required: ['采集并显示土壤湿度'], excluded: [], optional: [],
  controls: ['按键控制水泵'], explicitModels: [],
};
const scaleBrief = {
  required: ['称重'], excluded: [], optional: [],
  controls: ['去皮', '单位切换'], explicitModels: [],
};

function sample(sensor) {
  return {
    title,
    devices: [
      { model: 'STM32F103C8T6', role: '主控' },
      { model: sensor, role: '采集土壤湿度模拟量' },
      { model: '0.96 英寸 OLED', role: '显示当前湿度和水泵状态' },
      { model: '独立按键', role: '手动控制水泵' },
      { model: '3.3 V 继电器模块', role: '控制水泵通断' },
      { model: '5 V 直流水泵', role: '按需浇水' },
    ],
    functions: [
      `使用${sensor}检测土壤湿度，模拟输出经电平适配接主控片内 ADC，OLED 显示相对湿度变化`,
      '自动模式下，土壤湿度低于下限时通过继电器启动水泵，达到上限时停止浇水',
      '按键切换到手动模式，短按控制水泵启停，OLED 显示水泵状态，再次切回自动模式后恢复湿度控制',
    ],
  };
}
const wrong = sample('SEN0193 电容式土壤湿度模块');
const correct = sample('YL-69 电阻式土壤湿度模块');

const scale = {
  title: '基于 STM32 的厨房电子秤',
  devices: [
    { model: 'STM32F103C8T6', role: '主控' },
    { model: '1 kg 单点称重梁', role: '检测物品重量' },
    { model: 'HX711模块', role: '采集称重梁信号' },
    { model: '0.96 英寸 OLED', role: '显示' },
    { model: '按键', role: '去皮' },
  ],
  functions: [
    '使用 HX711模块检测物品重量，在 OLED 显示净重',
    '按下按键执行去皮，主控将当前读数设为零点',
    '使用按键切换显示单位，OLED 显示当前单位和对应数值',
  ],
};

async function checkPreview(page) {
  const preview = page.locator('#scheme-preview');
  await preview.locator('li').first().waitFor();
  const text = await preview.innerText();
  assert.doesNotMatch(text, /SEN0193|电容式/i);
  assert.match(text, /YL-69（土壤湿度）/i);
  assert.equal(await preview.locator('span[title="YL-69 电阻式土壤湿度模块"]').count(),1);
  assert.match(text, /3\.3\s*V\s*继电器/i);
  assert.match(text, /5\s*V\s*直流水泵/i);
  assert.match(text, /0\.96\s*英?寸\s*OLED/i);
  const functions = await preview.locator('li').allTextContents();
  assert.equal(functions.length, 3);
  assert.match(functions[0], /YL-69/i);
  assert.match(functions[2], /按键.*水泵/);
  return text;
}

(async () => {
  const browser = await chromium.launch({ headless: true, channel: 'msedge' });
  try {
    const context = await browser.newContext({ reducedMotion: 'reduce', serviceWorkers: 'block' });
    await context.addInitScript(apiUrl => {
      localStorage.setItem('mcu-paper-studio-v2.api-settings', JSON.stringify({
        provider: 'compatible', apiUrl, apiKey: 'local-test-key', chatModel: 'test-model', reasoningModel: 'test-reasoning',
      }));
      // Record committed schemes, including any rejected candidate briefly saved before a retry.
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

    const requests = [];
    const intents = [];
    const errors = [];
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
      const { messages, model } = request.postDataJSON();
      let content = '连接正常';
      if (messages?.[0]?.content.includes('你独立复核本科单片机演示方案')) {
        content=require('./scheme-review-fixture.cjs')(messages);
      } else if (messages?.[0]?.content.includes('你负责理解单片机方案的附加要求')) {
        intents.push({ model, input: messages[1].content, draftsBefore: requests.length });
        content = JSON.stringify(intents.length === 1 ? wateringBrief : scaleBrief);
      } else if (messages?.[0]?.content.includes('你是单片机项目方案设计工程师')) {
        requests.push(messages);
        content = JSON.stringify(requests.length === 1 ? wrong : requests.length === 2 ? correct : requests.length === 3 ? scale : {...scale,devices:[...scale.devices,{model:'ZL-999-B 称盘底座',role:'固定秤盘'}]});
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
    await page.locator('#scheme-title-input').fill(title);
    await page.locator('#scheme-requirements').fill(requirements);
    await page.locator('#scheme-controller').selectOption('STM32F103C8T6');
    await page.locator('#scheme-display').selectOption('0.96寸OLED');
    await page.locator('input[name="scheme-count-mode"][value="custom"]').check();
    await page.locator('#scheme-count').fill('3');
    await page.locator('#scheme-form button[type="submit"]').click();
    await page.locator('#scheme-status').filter({ hasText: '已生成' }).waitFor();

    assert.equal(requests.length, 2, 'SEN0193 should trigger exactly one correction');
    assert.equal(intents.length, 1, 'a retry must reuse the first interpretation');
    assert.equal(intents[0].draftsBefore, 0);
    assert.equal(intents[0].model, 'test-reasoning');
    assert.ok(intents[0].input.includes(requirements));
    for (const messages of requests) {
      const input = JSON.parse(messages[1].content);
      assert.equal(input.additionalRequirements, requirements, 'keep the original wording');
      assert.deepEqual(input.requirementBrief, wateringBrief, 'both drafts use the interpretation');
    }
    assert.match(JSON.stringify(requests[0]), /YL-69/i, 'the initial prompt should include the catalog preference');
    assert.match(JSON.stringify(requests[1]), /SEN0193/i, 'the retry should identify the rejected sensor');
    const saved = await page.evaluate(() => window.savedSchemes);
    assert.equal(saved.length, 1, 'only the repaired scheme should be saved');
    assert.equal(saved[0].status, 'ready');
    assert.doesNotMatch(JSON.stringify([saved[0].structured, saved[0].text]), /SEN0193|电容式/i);
    assert.match(saved[0].structured.functions[0], /YL-69/i);
    assert.match(saved[0].text, /YL-69/i);
    const beforeReload = await checkPreview(page);
    await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.schemeClip=text;}}}));
    await page.locator('#btn-copy-scheme').click();
    assert.equal(await page.evaluate(()=>window.schemeClip),saved[0].text);
    assert.match(saved[0].text,/湿度检测：.*YL-69/);
    assert.match(saved[0].text,/水泵控制：.*水泵/);
    assert.match(saved[0].text,/继电器（水泵控制）/);
    await page.reload();
    await page.locator('[data-scheme-step="result"]').first().click();
    assert.equal(await checkPreview(page), beforeReload);
    assert.equal(requests.length, 2, 'reload should use the saved scheme');
    await page.locator('[data-scheme-step="input"]').first().click();
    await page.locator('#scheme-title-input').fill(scale.title);
    await page.locator('#scheme-requirements').fill(scaleRequirements);
    await page.locator('#scheme-form button[type="submit"]').click();
    const parts = page.locator('#scheme-preview p').filter({ hasText: 'HX711' });
    await parts.waitFor({ timeout: 10000 });
    assert.equal(requests.length, 3, 'a split kit must be merged without another model call');
    assert.equal(intents.length, 2, 'new requirements need their own interpretation');
    assert.equal(intents[1].draftsBefore, 2);
    assert.ok(intents[1].input.includes(scaleRequirements));
    const newInput = JSON.parse(requests[2][1].content);
    assert.equal(newInput.additionalRequirements, scaleRequirements);
    assert.deepEqual(newInput.requirementBrief, scaleBrief);
    const kit = await parts.innerText();
    assert.equal(kit.match(/HX711模块/g)?.length, 1);
    assert.doesNotMatch(kit, /称重梁|称重传感器|×711/);
    await page.reload();
    await page.locator('[data-scheme-step="result"]').first().click();
    assert.equal(await parts.innerText(), kit);
    await page.locator('[data-scheme-step="input"]').first().click();
    await page.locator('#scheme-requirements').fill('');
    await page.locator('#scheme-form button[type="submit"]').click();
    await page.locator('.scheme-part-note').waitFor({state:'attached'});
    assert.equal(requests.length,5);
    assert.equal(intents.length, 2, 'title-only generation and correction must skip interpretation');
    for (const messages of requests.slice(3)) {
      assert.ok(!JSON.parse(messages[1].content).requirementBrief, 'do not reuse stale requirements');
    }
    assert.match(await page.locator('.scheme-part-note').textContent(),/ZL-999-B/);
    assert.equal(await page.locator('#scheme-status.is-danger,#scheme-preview [role=alert]').count(),0);
    assert.doesNotMatch(await page.locator('#scheme-preview').textContent(),/catalog.options/);
    assert.doesNotMatch(await page.evaluate(()=>window.savedSchemes.at(-1).text),/采购前|选型表外/);
    await page.setViewportSize({width:390,height:850});
    await page.reload();
    await page.locator('[data-scheme-step="result"]').first().click();
    await page.locator('.scheme-part-note').waitFor();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false);
    assert.equal(blockedPosts, 0);
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ status: 'passed', checks: ['intent-once', 'title-only', 'catalog-prompt', 'soil-sensor-retry', 'saved-result', 'reload', 'HX711-kit'], mockIntents: intents.length, mockGenerations: requests.length, paidApiCalls: 0 }));
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
