import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { createCharacter, goHash } from './helpers';

fs.mkdirSync('docs/screenshots', { recursive: true });

test.describe('P2C 渡劫结算', () => {
  test('ascension fixture shows the positive finale and fits 390×844 and 360×640 without scrolling', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await createCharacter(page, { name: '归去来' });
    await goHash(page, '#/saves');
    await expect(page.locator('.saves-page')).toBeVisible();
    await page.getByTestId('import-save-input').setInputFiles(path.resolve('tests/fixtures/ending-ascension.json'));
    await expect(page.getByTestId('import-preview-modal')).toBeVisible({ timeout: 10000 });
    await expect(page.getByTestId('import-preview-modal')).toContainText('大道得成');
    await page.getByTestId('confirm-import').click();
    await expect(page.getByTestId('import-preview-modal')).toHaveCount(0);
    await page.getByTestId('load-manual_1').click();
    await page.getByRole('dialog').getByRole('button', { name: '读取此存档', exact: true }).click();

    await expect(page.locator('.ending-screen')).toBeVisible({ timeout: 15000 });
    await expect(page.locator('.ending-title')).toHaveText('大道得成');
    await expect(page.locator('.ending-screen')).toContainText('云长生');
    await expect(page.locator('.ending-screen')).toContainText('渡劫飞升');
    await expect(page.locator('.ending-screen')).toContainText('6 / 6 达成');
    await expect(page.locator('.summary-grid')).toContainText('渡劫 · 圆满');
    await expect(page.locator('.summary-grid')).toContainText('149 岁');
    await expect(page.locator('.summary-grid')).toContainText('陆守拙');
    await expect(page.locator('.summary-grid')).toContainText('3 人');
    await expect(page.locator('.ending-timeline')).toContainText('筑基功成');
    await expect(page.locator('.ending-timeline')).toContainText('拜入陆守拙门下');
    await expect(page.locator('.ending-timeline')).toContainText('渡劫功成，大道得成');
    await expect(page.getByTestId('ending-new-life')).toBeEnabled();
    await expect(page.getByTestId('ending-saves')).toBeEnabled();
    await expect(page.getByTestId('ending-title')).toBeEnabled();

    if (await page.locator('.toast-close').count()) await page.locator('.toast-close').first().click();
    await page.waitForTimeout(500);
    await page.screenshot({ path: 'docs/screenshots/p2c-ending-ascension-390.png' });

    for (const vp of [
      { width: 390, height: 844 },
      { width: 360, height: 640 },
    ]) {
      await page.setViewportSize(vp);
      await page.waitForTimeout(350);
      const geo = await page.evaluate(() => {
        const main = document.querySelector('.ending-main') as HTMLElement;
        const root = document.querySelector('.ending-screen') as HTMLElement;
        const small = [...document.querySelectorAll('.ending-screen button')]
          .filter((el) => {
            const r = el.getBoundingClientRect();
            return r.width > 0 && r.height > 0 && (r.width < 43.5 || r.height < 43.5);
          })
          .map((el) => (el.textContent || '').trim().slice(0, 12));
        const actions = document.querySelector('.ending-actions')?.getBoundingClientRect();
        return {
          inner: window.innerHeight,
          doc: document.documentElement.scrollHeight,
          mainScroll: main.scrollHeight,
          mainClient: main.clientHeight,
          rootScroll: root.scrollHeight,
          rootClient: root.clientHeight,
          actionsBottom: actions ? Math.round(actions.bottom) : 0,
          small,
        };
      });
      expect(geo.doc, `document scroll at ${vp.width}x${vp.height}`).toBeLessThanOrEqual(geo.inner + 1);
      expect(geo.mainScroll, `ending-main scroll at ${vp.width}x${vp.height}`).toBeLessThanOrEqual(geo.mainClient + 1);
      expect(geo.rootScroll, `ending-screen scroll at ${vp.width}x${vp.height}`).toBeLessThanOrEqual(geo.rootClient + 1);
      expect(geo.actionsBottom, `actions clipped at ${vp.width}x${vp.height}`).toBeLessThanOrEqual(geo.inner + 1);
      expect(geo.small, `small targets at ${vp.width}x${vp.height}`).toEqual([]);
    }
  });
});
