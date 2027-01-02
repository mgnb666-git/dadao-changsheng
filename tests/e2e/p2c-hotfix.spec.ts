import fs from 'node:fs';
import { expect, test } from '@playwright/test';
import { createCharacter, goHash } from './helpers';

fs.mkdirSync('docs/screenshots', { recursive: true });

test.describe('P2C 移动端热修', () => {
  test('title with a save card stays one-screen inside mobile browser viewports', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await createCharacter(page, { name: '段子衿' });
    await goHash(page, '#/more');
    await page.getByTestId('more-title').click();
    await page.getByRole('dialog').getByRole('button', { name: '返回标题', exact: true }).click();
    await expect(page.locator('.title-screen')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('.title-save-card')).toContainText('段子衿');

    for (const vp of [
      { width: 360, height: 640 },
      { width: 360, height: 800 },
      { width: 375, height: 760 },
      { width: 390, height: 844 },
      { width: 420, height: 760 },
      { width: 420, height: 800 },
    ]) {
      await page.setViewportSize(vp);
      await page.waitForTimeout(300);
      const geo = await page.evaluate(() => {
        const rect = (sel: string) => {
          const el = document.querySelector(sel) as HTMLElement | null;
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return { top: Math.round(r.top), bottom: Math.round(r.bottom), width: Math.round(r.width), height: Math.round(r.height) };
        };
        const screen = document.querySelector('.title-screen') as HTMLElement;
        const buttons = [...document.querySelectorAll('.title-save-actions .btn, .title-load-button')]
          .filter((el) => {
            const cs = getComputedStyle(el);
            const r = el.getBoundingClientRect();
            return cs.display !== 'none' && r.width > 0 && r.height > 0;
          })
          .map((el) => {
            const r = el.getBoundingClientRect();
            return { label: (el.textContent || '').trim().slice(0, 12), bottom: Math.round(r.bottom), h: Math.round(r.height), w: Math.round(r.width) };
          });
        return {
          inner: window.innerHeight,
          doc: document.documentElement.scrollHeight,
          screenScroll: screen.scrollHeight,
          screenClient: screen.clientHeight,
          panel: rect('.title-panel'),
          logo: rect('.title-logo'),
          foot: rect('.title-foot'),
          buttons,
        };
      });
      expect(geo.doc, `document scroll at ${vp.width}x${vp.height}`).toBeLessThanOrEqual(geo.inner + 1);
      expect(geo.screenScroll, `title scroll at ${vp.width}x${vp.height}`).toBeLessThanOrEqual(geo.screenClient + 1);
      expect(geo.panel, `panel missing at ${vp.width}x${vp.height}`).toBeTruthy();
      expect(geo.panel!.bottom, `panel clipped at ${vp.width}x${vp.height}`).toBeLessThanOrEqual(geo.inner + 1);
      expect(geo.logo, `logo missing at ${vp.width}x${vp.height}`).toBeTruthy();
      expect(geo.logo!.bottom, `logo clipped at ${vp.width}x${vp.height}`).toBeLessThanOrEqual(geo.inner + 1);
      expect(geo.buttons.map((b) => b.label), `actions missing at ${vp.width}x${vp.height}`).toEqual(
        expect.arrayContaining(['继续此世', '开始新一世']),
      );
      for (const button of geo.buttons) {
        expect(button.bottom, `${button.label} clipped at ${vp.width}x${vp.height}`).toBeLessThanOrEqual(geo.inner + 1);
      }
      for (const button of geo.buttons) {
        expect(button.h, `${button.label} height at ${vp.width}x${vp.height}`).toBeGreaterThanOrEqual(44);
        expect(button.w, `${button.label} width at ${vp.width}x${vp.height}`).toBeGreaterThanOrEqual(44);
      }
      if (vp.width === 420 && vp.height === 760) {
        await page.screenshot({ path: 'docs/screenshots/p2c-title-mobile.png' });
      }
    }
  });

  test('map domain names are borderless ink text while keeping 7 clickable targets', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await createCharacter(page, { name: '云长生' });
    await goHash(page, '#/map');
    await expect(page.locator('.p2-map-page')).toBeVisible();
    await page.waitForTimeout(700);
    await page.screenshot({ path: 'docs/screenshots/p2c-map-selected-390.png' });
    await page.getByTestId('p2-map-close').click();
    await page.waitForTimeout(500);
    await page.screenshot({ path: 'docs/screenshots/p2c-map-overview-390.png' });

    const geo = await page.evaluate(() => {
      const plaques = [...document.querySelectorAll('.map-plaque')].map((el) => {
        const cs = getComputedStyle(el);
        const label = el.querySelector('.map-plaque-paper');
        const ls = label ? getComputedStyle(label) : null;
        const r = el.getBoundingClientRect();
        return {
          name: (el.textContent || '').trim(),
          visible: cs.visibility !== 'hidden',
          w: Math.round(r.width),
          h: Math.round(r.height),
          labelBorder: ls?.borderTopWidth,
          labelBg: ls?.backgroundColor,
          labelShadow: ls?.boxShadow,
          labelColor: ls?.color,
        };
      });
      const locked = [...document.querySelectorAll('.map-locked')].map((el) => ({
        name: (el.textContent || '').trim(),
        visible: getComputedStyle(el).visibility !== 'hidden',
      }));
      return {
        plaques,
        locked,
        hint: document.querySelector('.map-hint')?.textContent?.trim(),
        doc: document.documentElement.scrollHeight,
        inner: window.innerHeight,
        clickable: [...document.querySelectorAll('.map-plaque')].filter((el) => {
          const cs = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          return cs.visibility !== 'hidden' && r.width > 0 && r.height > 0;
        }).length,
      };
    });
    expect(geo.clickable).toBe(7);
    expect(geo.locked).toHaveLength(6);
    expect(geo.plaques.filter((p) => p.visible)).toHaveLength(7);
    for (const plaque of geo.plaques.filter((p) => p.visible)) {
      expect(plaque.labelBorder, `${plaque.name} border`).toBe('0px');
      expect(plaque.labelBg, `${plaque.name} background`).toBe('rgba(0, 0, 0, 0)');
      expect(plaque.labelShadow, `${plaque.name} shadow`).toBe('none');
      expect(plaque.w, `${plaque.name} width`).toBeGreaterThanOrEqual(44);
      expect(plaque.h, `${plaque.name} height`).toBeGreaterThanOrEqual(44);
    }
    expect(geo.hint).toContain('点选地名');
    expect(geo.doc).toBeLessThanOrEqual(geo.inner + 1);

    // 360x640 keeps all seven targets ≥44px and no scroll.
    await page.setViewportSize({ width: 360, height: 640 });
    await page.waitForTimeout(400);
    const small = await page.evaluate(() =>
      [...document.querySelectorAll('.p2-map-page button')]
        .filter((el) => {
          const r = el.getBoundingClientRect();
          const cs = getComputedStyle(el);
          return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && (r.width < 43.5 || r.height < 43.5);
        })
        .map((el) => (el.textContent || '').trim().slice(0, 12)),
    );
    expect(small).toEqual([]);
    const scroll = await page.evaluate(() => ({
      doc: document.documentElement.scrollHeight,
      inner: window.innerHeight,
      page: (document.querySelector('.p2-map-page') as HTMLElement).scrollHeight,
      client: (document.querySelector('.p2-map-page') as HTMLElement).clientHeight,
    }));
    expect(scroll.doc).toBeLessThanOrEqual(scroll.inner + 1);
    expect(scroll.page).toBeLessThanOrEqual(scroll.client + 1);
    await page.screenshot({ path: 'docs/screenshots/p2c-map-360.png' });
  });
});
