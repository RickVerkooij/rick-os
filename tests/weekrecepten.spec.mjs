import { expect, test } from '@playwright/test';

const sourceRecipe = {
  id: 'wiki-123',
  title: 'Synthetische rijstkom',
  emoji: '🍚',
  own: false,
  n: 2,
  price: 3.5,
  time: 25,
  category: 'Rijst',
  tags: ['rijst', 'vullend'],
  ingredients: [[200, 'g', 'rijst'], [null, '', 'Zout naar smaak']],
  steps: ['Kook de rijst.', 'Breng op smaak.'],
  source: { url: 'https://en.wikibooks.org/wiki/Special:PermanentLink/123', license: 'CC BY-SA 4.0' },
  photo: { path: 'weekfoto/123-abcdef1234.jpg', url: 'https://commons.wikimedia.org/wiki/File:Test.jpg',
    author: 'Synthetische auteur', license: 'CC0', licenseURL: 'https://creativecommons.org/publicdomain/zero/1.0/' }
};

test.use({ serviceWorkers: 'block' });

test('weekrecept bewaren, aanpassen en beoordelen, ook nadat het weekaanbod verandert', async ({ context, page }) => {
  let recipes = [sourceRecipe];
  await context.route('**/weekaanbod.json', route => route.fulfill({ json: { week: '2026-12-07', recipes } }));
  await context.route('**/weekfoto/*.jpg', route => route.fulfill({
    path: new URL('../recepten/icons/recepten-192.png', import.meta.url).pathname
  }));
  await page.goto('recepten/');
  await expect(page.getByRole('button', { name: 'Lidl' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Nieuw', exact: true }).click();
  const card = page.getByRole('article').filter({ hasText: sourceRecipe.title });
  await expect(card.getByRole('link', { name: 'Wikibooks · origineel (Engels)' })).toHaveAttribute('href', sourceRecipe.source.url);
  await expect(card).toContainText('€ 3,50');
  await card.getByRole('button', { name: 'Bewaar recept' }).click();
  await expect(card).toHaveCount(0);
  recipes = [];
  await page.reload();
  await page.getByRole('article').filter({ hasText: sourceRecipe.title }).getByRole('button', { name: 'Bekijk recept' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: sourceRecipe.title })).toBeVisible();
  await dialog.getByLabel('Beoordeling').selectOption('5');
  await dialog.getByRole('button', { name: 'Bewerken' }).click();
  await dialog.getByLabel('Naam', { exact: true }).fill('Mijn aangepaste rijstkom');
  await dialog.getByRole('button', { name: 'Bewaren', exact: true }).click();
  const saved = page.getByRole('article').filter({ hasText: 'Mijn aangepaste rijstkom' });
  await expect(saved).toContainText('★ 5/5');
  await saved.getByRole('button', { name: 'Bekijk recept' }).click();
  await dialog.getByRole('button', { name: 'Meer porties' }).click();
  await dialog.getByRole('button', { name: 'Naar boodschappenlijst' }).click();
  await expect(page.getByRole('checkbox', { name: '200 g rijst' })).toBeVisible();
  await page.getByRole('button', { name: 'Mijn recepten', exact: true }).click();
  await saved.getByRole('button', { name: 'Bekijk recept' }).click();
  page.once('dialog', message => message.accept());
  await dialog.getByRole('button', { name: 'Verwijderen' }).click();
  await expect(saved).toHaveCount(0);
});

test('persoonlijke voorkeuren kunnen worden opgeslagen en geladen', async ({ page }) => {
  await page.goto('recepten/');
  await page.getByRole('button', { name: 'Instellingen' }).click();
  await page.getByLabel('Budget per persoon').fill('5.5');
  await page.getByLabel('Verrassende gerechten').uncheck();
  await page.getByLabel('tofu', { exact: true }).check();
  await page.getByRole('button', { name: 'Opslaan', exact: true }).click();
  await page.reload();
  await page.getByRole('button', { name: 'Instellingen' }).click();
  await expect(page.getByLabel('Budget per persoon')).toHaveValue('5.5');
  await expect(page.getByLabel('Verrassende gerechten')).not.toBeChecked();
  await expect(page.getByLabel('tofu', { exact: true })).toBeChecked();
});

test('eigen recept en foto toevoegen via het formulier', async ({ page }) => {
  await page.goto('recepten/');
  await page.getByRole('button', { name: 'Eigen recept' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Naam', { exact: true }).fill('Synthetische fotosoep');
  await dialog.getByLabel('Ingrediënten').fill('200; g; wortel');
  await dialog.getByLabel('Bereiding').fill('Kook de wortels.');
  await dialog.getByLabel('Eigen foto').setInputFiles(new URL('../recepten/icons/recepten-192.png', import.meta.url).pathname);
  await dialog.getByRole('button', { name: 'Bewaren', exact: true }).click();
  const card = page.getByRole('article').filter({ hasText: 'Synthetische fotosoep' });
  await expect(card).toBeVisible();
  await page.reload();
  await expect(card.getByRole('img')).toHaveAttribute('src', /^data:image\/jpeg;base64,/);
});

test.describe('offline beschikbaarheid', () => {
  test.use({ serviceWorkers: 'allow' });

  test('een eerder bewaard weekrecept blijft leesbaar zonder netwerk', async ({ page, context }) => {
    await page.addInitScript(recipe => {
      if (localStorage.getItem('rickKitchenV1') === null) {
        localStorage.setItem('rickKitchenV1', JSON.stringify({
          recipes: [{ ...recipe, own: true }], favs: [], hidden: [], list: [],
          settings: { people: 1, budget: 4.5, time: 45 }
        }));
      }
    }, sourceRecipe);
    await page.goto('recepten/');
    await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
    await context.setOffline(true);
    await page.reload();
    await page.getByRole('button', { name: 'Bekijk recept' }).click();
    await expect(page.getByRole('dialog').getByText('Kook de rijst.')).toBeVisible();
  });
});

test('Nederlandse bronversie behoudt eigen wijzigingen aan een eerder bewaard recept', async ({ context, page }) => {
  const original = {
    ...sourceRecipe, title: 'Rice bowl', own: true,
    ingredients: [[1, 'cup', 'rice']], steps: ['Cook the rice.']
  };
  const translated = {
    ...sourceRecipe, title: 'Rijstkom', own: false,
    ingredients: [[236.6, 'ml', 'rijst']], steps: ['Kook de rijst.'],
    source: { ...original.source, language: 'nl', original: {
      title: original.title, ingredients: original.ingredients, steps: original.steps
    } }
  };
  await context.route('**/weekaanbod.json', route => route.fulfill({ json: { week: '2026-12-07', recipes: [translated] } }));
  await page.addInitScript(recipe => {
    localStorage.setItem('rickKitchenV1', JSON.stringify({
      recipes: [{ ...recipe, title: 'Mijn eigen titel', rating: 5 }],
      favs: [], hidden: [], list: [], settings: { people: 2, budget: 4.5, time: 45 }
    }));
  }, original);
  await page.goto('recepten/');
  await expect(page.getByRole('heading', { name: 'Mijn eigen titel' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('rickKitchenV1')).recipes[0].source.language)).toBe('nl');
  await page.getByRole('button', { name: 'Bekijk recept' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('236,6 ml rijst')).toBeVisible();
  await expect(dialog.getByText('Kook de rijst.')).toBeVisible();
  await expect(dialog.getByLabel('Beoordeling')).toHaveValue('5');
});

test('Nederlandse aanrader houdt de bronsite zichtbaar en kan lokaal worden bewaard', async ({ context, page }) => {
  const idea = {
    ...sourceRecipe, id: 'nl-test', title: 'Synthetische kip met rijst en broccoli',
    ingredients: [], steps: [], n: null, price: null, photo: null,
    tags: ['kip', 'rijst', 'groenten', 'eiwitbron'],
    source: { url: 'https://www.lekkerensimpel.com/synthetische-test/', language: 'nl', linkOnly: true }
  };
  await context.route('**/weekaanbod.json', route => route.fulfill({ json: {
    week: '2026-12-07', recipes: [idea, { ...idea, id: 'untrusted', title: 'Onbekende bron',
      source: { ...idea.source, url: 'https://example.com/onbekend' } }]
  } }));
  await page.goto('recepten/');
  await page.getByRole('button', { name: 'Nieuw', exact: true }).click();
  const card = page.getByRole('article').filter({ hasText: idea.title });
  await expect(card.getByRole('link', { name: 'Naar het recept' })).toHaveAttribute('href', idea.source.url);
  await expect(page.getByText('Onbekende bron')).toHaveCount(0);
  await card.getByRole('button', { name: 'Bewaar recept' }).click();
  await page.getByRole('button', { name: 'Mijn recepten', exact: true }).click();
  await card.getByRole('button', { name: 'Bekijk recept' }).click();
  await expect(page.getByRole('dialog')).toContainText('Bekijk de ingrediënten en bereiding op de bronsite');
});

test('een volledige kookversie opent in de app met illustratie en boodschappen', async ({ context, page }) => {
  const idea = {
    ...sourceRecipe, id: 'nl-volledig', title: 'Synthetische kip met rijst', illustration: 17,
    source: { url: 'https://www.lekkerensimpel.com/synthetische-test/', language: 'nl', kookversie: true },
    photo: null
  };
  await context.route('**/weekaanbod.json', route => route.fulfill({ json: { week: '2026-12-07', recipes: [idea] } }));
  await page.goto('recepten/');
  await page.getByRole('button', { name: 'Nieuw', exact: true }).click();
  const card = page.getByRole('article').filter({ hasText: idea.title });
  await expect(card.getByRole('img', { name: 'Sfeerbeeld van Synthetische kip met rijst' })).toBeVisible();
  await card.getByRole('button', { name: 'Bekijk recept' }).click();
  const modal = page.getByRole('dialog');
  await expect(modal.getByText('Kook de rijst.')).toBeVisible();
  await expect(modal.getByRole('link', { name: 'Lekker en Simpel · inspiratie' })).toHaveAttribute('href', idea.source.url);
  await modal.getByRole('button', { name: 'Meer porties' }).click();
  await modal.getByRole('button', { name: 'Naar boodschappenlijst' }).click();
  await expect(page.getByRole('checkbox', { name: '200 g rijst' })).toBeVisible();
});

test('een eerder bewaarde aanrader krijgt ontbrekende bereiding zonder eigen velden te verliezen', async ({ context, page }) => {
  const idea = {
    ...sourceRecipe, id: 'nl-bewaard', title: 'Synthetische rijstkom', illustration: 17,
    source: { url: 'https://www.lekkerensimpel.com/synthetische-test/', language: 'nl', kookversie: true },
    photo: null
  };
  await context.route('**/weekaanbod.json', route => route.fulfill({ json: { week: '2026-12-07', recipes: [idea] } }));
  await page.addInitScript(recipe => {
    localStorage.setItem('rickKitchenV1', JSON.stringify({
      recipes: [{ ...recipe, own: true, title: 'Eigen titel', steps: [], rating: 5,
        ingredients: [[300, 'g', 'rijst']], source: { ...recipe.source, linkOnly: true, kookversie: false } }],
      favs: [], hidden: [], list: [], settings: { people: 2, budget: 4.5, time: 45 }
    }));
  }, idea);
  await page.goto('recepten/');
  await expect(page.getByRole('heading', { name: 'Eigen titel' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('rickKitchenV1')).recipes[0].steps.length)).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Bekijk recept' }).click();
  const modal = page.getByRole('dialog');
  await expect(modal.getByText('300 g rijst')).toBeVisible();
  await expect(modal.getByText('Kook de rijst.')).toBeVisible();
  await expect(modal.getByLabel('Beoordeling')).toHaveValue('5');
});

test('de zes oorspronkelijke recepten hebben beeld en een eigen foto gaat voor', async ({ page }) => {
  await page.goto('recepten/');
  const images = page.locator('article img[src="./eigen-receptbeelden.webp"]');
  await expect(images).toHaveCount(6);
  const card = page.getByRole('article').filter({ hasText: 'Panang fried chicken' });
  await card.getByRole('button', { name: 'Bekijk recept' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('img')).toHaveAttribute('src', './eigen-receptbeelden.webp');
  await dialog.getByRole('button', { name: 'Bewerken' }).click();
  await dialog.getByLabel('Eigen foto').setInputFiles(new URL('../recepten/icons/recepten-192.png', import.meta.url).pathname);
  await dialog.getByRole('button', { name: 'Bewaren', exact: true }).click();
  await expect(card.getByRole('img')).toHaveAttribute('src', /^data:image\/jpeg;base64,/);
  await expect(images).toHaveCount(5);
  await page.reload();
  await expect(card.getByRole('img')).toHaveAttribute('src', /^data:image\/jpeg;base64,/);
});
