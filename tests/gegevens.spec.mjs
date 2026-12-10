import { expect, test } from '@playwright/test';

const week = Math.floor((Date.now() + 3 * 86400000) / 604800000);
const legacy = {
  recipes: [{
    id: 'test-recept', title: 'Synthetische testsoep', emoji: '🍲',
    n: 2, price: 2, time: 20, ingredients: [[200, 'g', 'testlinzen']],
    steps: ['Kook de linzen.'], own: true
  }],
  favs: ['test-recept'],
  hidden: [],
  list: [{ text: '200 g testlinzen', done: true }],
  settings: { budget: 6, people: 2, time: 45 },
  week
};

test('Recepten behoudt oude opslag, exporteert en importeert een oude back-up', async ({ page }) => {
  await page.addInitScript(data => {
    if (localStorage.getItem('rickKitchenV1') === null) {
      localStorage.setItem('rickKitchenV1', JSON.stringify(data));
    }
  }, legacy);
  await page.goto('recepten/');
  await expect(page.getByRole('heading', { name: legacy.recipes[0].title })).toBeVisible();
  await page.getByRole('button', { name: 'Favorieten', exact: true }).click();
  await expect(page.getByRole('heading', { name: legacy.recipes[0].title })).toBeVisible();
  await page.getByRole('button', { name: 'Boodschappen', exact: true }).click();
  await expect(page.getByRole('checkbox', { name: legacy.list[0].text })).toBeChecked();
  await page.getByRole('button', { name: 'Instellingen', exact: true }).click();
  await expect(page.locator('#people')).toHaveValue('2');

  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Back-up exporteren' }).click();
  const download = await downloaded;
  expect(download.suggestedFilename()).toBe('recepten-backup.json');
  const chunks = [];
  for await (const chunk of await download.createReadStream()) chunks.push(chunk);
  expect(JSON.parse(Buffer.concat(chunks).toString())).toEqual({
    format: 'recepten', version: 1, data: { ...legacy, offers: [] }
  });

  async function importBackup(data) {
    await page.locator('#restorefile').setInputFiles({
      name: 'synthetische-back-up.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(data))
    });
  }

  await importBackup({ ...legacy, recipes: [{}] });
  await expect(page.getByRole('status')).toContainText('geen geldige');
  await expect(page.locator('#people')).toHaveValue('2');

  page.once('dialog', dialog => dialog.accept());
  await importBackup({ ...legacy, settings: { ...legacy.settings, people: 3 } });
  await expect(page.getByRole('status')).toHaveText('Back-up geïmporteerd.');
  await expect(page.locator('#people')).toHaveValue('3');
  await page.reload();
  await expect(page.getByRole('heading', { name: legacy.recipes[0].title })).toBeVisible();
  await page.getByRole('button', { name: 'Instellingen', exact: true }).click();
  await expect(page.locator('#people')).toHaveValue('3');
});

test('bestaande notities blijven leesbaar en bewerkbaar', async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('rickOSNotes') === null) {
      localStorage.setItem('rickOSNotes', JSON.stringify([{
        title: 'Synthetische notitie', body: 'Testinhoud', list: true,
        lines: [{ text: 'Testinhoud', done: false }]
      }]));
    }
  });
  await page.goto('notes.html');
  await expect(page.getByRole('heading', { name: 'Synthetische notitie' })).toBeVisible();
  await page.getByRole('checkbox', { name: 'Testinhoud' }).check();
  await page.reload();
  await expect(page.getByRole('checkbox', { name: 'Testinhoud' })).toBeChecked();
});
