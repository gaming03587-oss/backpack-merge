// Run with npm run test:ui on a machine with Chrome installed.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const server = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false } });
let browser;
try {
  await server.listen();
  const url = server.resolvedUrls.local[0];
  browser = await chromium.launch({ channel: 'chrome' });
  const page = await browser.newPage({
    locale: 'ru-RU', hasTouch: true, isMobile: true, viewport: { width: 360, height: 640 },
  });
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  // Keep the SDK offline and the save in this disposable browser context.
  await page.route('**/*', route =>
    route.request().url().startsWith(url) ? route.continue() : route.abort());
  page.setDefaultTimeout(5000);
  await page.goto(url);
  const action = name => page.locator(`[data-action="${name}"]`);
  const press = name => action(name).click();
  const resize = (width, height) => page.setViewportSize({ width, height });
  const focused = () => page.evaluate(() => document.activeElement.dataset.action);
  await press('mixer');
  const music = page.locator('[data-channel=music]');
  const effects = page.locator('[data-channel=effects]');
  await music.fill('35');
  await effects.fill('70');
  await page.keyboard.press('Escape');
  await page.reload();
  await press('mixer');
  assert.equal(await music.inputValue(), '35');
  assert.equal(await effects.inputValue(), '70');
  await page.keyboard.press('Escape');
  await page.locator('[data-select-hero=rogue]').click();
  await press('new-run');
  for (let step = 1; step <= 4; step++) {
    assert(await action('battle').isDisabled());
    for (const [w, h] of [[568, 320], [667, 375], [360, 640], [1366, 768]]) {
      await resize(w, h);
      const a = await page.locator('.tut-card').boundingBox();
      const b = await page.locator('.tut-highlight').boundingBox();
      assert(a.x >= b.x + b.width || b.x >= a.x + a.width ||
        a.y >= b.y + b.height || b.y >= a.y + a.height, `Step ${step} overlaps at ${w}×${h}`);
    }
    await press('tut-next');
  }
  await resize(360, 640);
  assert(await action('battle').isEnabled());
  await press('open-recipes');
  assert.equal(await focused(), 'close-recipes');
  await page.keyboard.press('Escape');
  assert.equal(await focused(), 'open-recipes');

  // A cancelled drag must not mutate the build. Undo restores the original slot and gold.
  const cards = page.locator('.grid-item-slot .item-card');
  const gold = page.locator('[data-gold]');
  const initialGold = await gold.innerText();
  const firstItem = await cards.first().getAttribute('data-uid');
  const moveTo = async locator => {
    const rect = await locator.boundingBox();
    await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2, { steps: 5 });
  };
  await moveTo(cards.first());
  await page.mouse.down();
  await moveTo(page.locator('.bench-cell').first());
  assert(await page.locator('.move-preview .loss').count() > 0);
  await page.mouse.move(2, 2);
  await page.mouse.up();
  await page.locator('.drag-ghost').waitFor({ state: 'detached' });
  assert.equal(await cards.count(), 2);
  await moveTo(cards.first());
  await page.mouse.down();
  await moveTo(page.locator('.sell-zone'));
  await page.mouse.up();
  assert.equal(await cards.count(), 1);
  await press('undo-sale');
  assert.equal(await cards.first().getAttribute('data-uid'), firstItem);
  await page.waitForFunction(value => document.querySelector('[data-gold]').textContent === value, initialGold);

  await resize(390, 844);
  assert.equal(await cards.first().locator('.item-lv').innerText(), '1');
  assert(await page.locator('.bench-slots').getAttribute('aria-label'));
  // Rogue starts with adjacent daggers in row two.
  await page.locator('.grid-cell').first().focus();
  for (const k of ['ArrowDown', 'Enter', 'ArrowRight', 'Enter']) await page.keyboard.press(k);
  assert.equal(await page.locator('.grid-item-slot .lv-2').count(), 1);
  await page.evaluate(() => window.__debug.wave(15));
  await press('menu');
  await press('new-run');
  await page.keyboard.press('Escape');
  await press('continue');
  assert.match(await page.locator('.wave-heading').innerText(), /15/);
  assert.equal(await page.locator('.grid-item-slot .lv-2').count(), 1);
  await press('menu');
  await press('new-run');
  await page.locator('[value=replace]').click();
  await page.locator('.wave-heading').waitFor();
  assert.equal(await page.locator('.grid-item-slot .lv-2').count(), 0);
  await press('expand');
  for (const [w, h] of [[390, 844], [1280, 720]]) {
    await resize(w, h);
    const toast = await page.locator('.inspector-bar .toast').boundingBox();
    const header = await page.locator('.prep-header').boundingBox();
    assert(toast.y >= header.y + header.height);
  }

  await page.evaluate(() => {
    window.__debug.gold(5000);
    window.__debug.wave(15);
    const click = name => document.querySelector(`[data-action="${name}"]`).click();
    for (let i = 0; i < 2; i++) click('expand');
    for (let i = 0; i < 50 && document.querySelectorAll('.grid-item-slot').length < 20; i++) {
      for (let slot = 0; slot < 3; slot++) {
        const card = document.querySelector(`[data-buy-slot="${slot}"]`);
        if (card && !card.querySelector('.item-size-tag')) card.click();
      }
      click('reroll');
    }
  });
  assert.equal(await page.locator('.grid-item-slot').count(), 20);
  await press('battle');
  assert.equal(await page.locator('.toast').count(), 0);
  await page.waitForFunction(() => document.querySelector('.battle-hud .battle-clock')?.textContent &&
    document.querySelector('.dock-charge')?.style.transform.startsWith('scaleX('));
  for (const [width, height] of [[390, 844], [1280, 720], [360, 640], [568, 320], [844, 390], [1366, 768]]) {
    await resize(width, height);
    const dock = await page.locator('.battle-dock').boundingBox();
    assert(dock.y > height * 0.56 + 90, `Dock obscures status at ${width}×${height}`);
    assert(dock.x >= 0 && dock.x + dock.width <= width);
    assert.equal(await page.locator('.dock-item').count(), 20);
  }
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  assert(await page.locator('html.game-paused').count());
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  assert.equal(await page.locator('html.game-paused').count(), 0);
  await press('speed');
  await page.reload();
  await press('new-run');
  await page.locator('[value=replace]').click();
  await press('battle');
  assert.match(await action('speed').innerText(), /×2/);
  assert.deepEqual(errors, []);
  console.log('Passed audio, tutorial, focus, move preview, sale undo, merge, run replacement, full backpack, pause and speed checks.');
} finally {
  await browser?.close();
  await server.close();
}
