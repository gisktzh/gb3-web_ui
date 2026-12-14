import {Locator} from '@playwright/test';
import {test, expect, describeA11y} from '../fixtures';
test.describe('Map operation', () => {
  test('changes base map when selecting', async ({page, openUrlWithCoordinates, useHar, captureConsole}) => {
    async function assertBackgroundImage(locator: Locator, url: string) {
      const backgroundImage = await locator.evaluate((el) => {
        return globalThis.getComputedStyle(el).getPropertyValue('background-image');
      });

      expect(backgroundImage).toBe(url);
    }

    await useHar();
    captureConsole();

    const themeRequests: string[] = [];
    const themeResponses: number[] = [];
    const isTheme = (url: string) => new URL(url).pathname.endsWith('/assets/esri-theme/light/main.css');
    page.on('request', (request) => {
      if (isTheme(request.url())) themeRequests.push(request.url());
    });
    page.on('response', (response) => {
      if (isTheme(response.url())) themeResponses.push(response.status());
    });
    const capabilities: string[] = [];
    const historicWmtsRequests: string[] = [];
    page.on('request', (request) => {
      const url = new URL(request.url());
      if (url.hostname.endsWith('.arcgis.com') && /\/services\/wildkarte\/MapServer\//i.test(url.pathname)) {
        historicWmtsRequests.push(request.url());
      }
      if (
        url.hostname === 'maps.zh.ch' &&
        /\/wms\/ARE.*Background/i.test(url.pathname) &&
        [...url.searchParams.entries()].some(([key, value]) => key.toLowerCase() === 'request' && value.toLowerCase() === 'getcapabilities')
      ) {
        capabilities.push(url.pathname.split('/').pop()!);
      }
    });
    await openUrlWithCoordinates('2685889', '1250981');
    await page.waitForLoadState('networkidle');
    const themeLink = page.locator('#esri-theme-stylesheet');
    await expect(themeLink).toHaveCount(1);
    await expect.poll(() => themeLink.evaluate((link: HTMLLinkElement) => Boolean(link.sheet))).toBe(true);
    expect(themeRequests).toHaveLength(1);
    expect(themeResponses).toHaveLength(1);
    expect(themeResponses[0]).toBeGreaterThanOrEqual(200);
    expect(themeResponses[0]).toBeLessThan(400);
    expect(capabilities).toEqual(['ARElkBackgroundZH']);
    expect(historicWmtsRequests).toHaveLength(0);

    const baseMapSelector = page.locator('basemap-selector button');
    await expect(baseMapSelector).toBeVisible();
    await assertBackgroundImage(baseMapSelector, 'url("http://localhost:4200/assets/images/basemaps/arelkbackgroundzh.webp")');

    await baseMapSelector.click();

    const historicMap = page.locator('button', {hasText: 'Historische Karte J. Wild (~1850)'});
    await expect(historicMap).toBeVisible();

    await historicMap.click();

    await assertBackgroundImage(baseMapSelector, 'url("http://localhost:4200/assets/images/basemaps/arewildbackgroundzh.webp")');
    await page.waitForLoadState('networkidle');
    // The historical basemap now uses WMTS without a WMS overlay.
    await expect.poll(() => historicWmtsRequests.length).toBeGreaterThan(0);
    expect(capabilities).toEqual(['ARElkBackgroundZH']);

    await baseMapSelector.click();
    const originalMap = page.locator('basemap-selection-list button').filter({
      has: page.locator('img[src*="arelkbackgroundzh.webp"]'),
    });
    await originalMap.click();
    await assertBackgroundImage(baseMapSelector, 'url("http://localhost:4200/assets/images/basemaps/arelkbackgroundzh.webp")');
    await page.waitForLoadState('networkidle');
    expect(capabilities).toEqual(['ARElkBackgroundZH']);
  });

  test('restores the map after leaving and returning to its route', async ({page, openUrlWithCoordinates, useHar, captureConsole}) => {
    await useHar();
    captureConsole();
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await openUrlWithCoordinates('2685889', '1250981');
    const nav = page.locator('navbar');
    for (let i = 0; i < 2; i++) {
      await nav.getByRole('link', {name: 'Apps', exact: true}).click();
      await expect(page.getByTestId('map-container')).toHaveCount(0);
      await nav.getByRole('link', {name: 'GIS-Browser', exact: true}).click();
      await expect(page.getByTestId('map-container').locator('canvas').first()).toBeVisible({timeout: 30_000});
      await expect(page.getByTestId('input-map-scale')).not.toHaveValue('');
      await expect(page.locator('basemap-selector button')).toBeVisible();
    }
    expect(errors).toEqual([]);
  });

  describeA11y(() => {
    test('has no detectable accessibility violations with the basemap selector expanded', async ({
      page,
      openUrlWithCoordinates,
      useHar,
      captureConsole,
      checkA11y,
    }) => {
      await useHar();
      captureConsole();

      await openUrlWithCoordinates('2685889', '1250981');
      await page.locator('basemap-selector button').click();
      await expect(page.locator('button', {hasText: 'Historische Karte J. Wild (~1850)'})).toBeVisible();

      await checkA11y();
    });
  });
});
