import { expect, test } from '@playwright/test';

test('AH-prijzen voor gebruikte hoeveelheden, porties en eigen prijzen', async ({page}) => {
  await page.goto('recepten/');
  const card = page.locator('article').filter({hasText:'Kip-pasta met geroosterde aubergine'});
  await card.getByText('Bekijk recept').click();
  const modal = page.locator('#modal');
  await modal.getByText(/Richtprijzen Albert Heijn/).click();
  await expect(modal.locator('details')).toContainText('500 g');
  await expect(modal.locator('details')).toContainText(/pasta · €\s*0,18/);
  await modal.getByLabel('Meer porties').click();
  await expect(modal.locator('details')).toContainText(/pasta · €\s*0,37/);
  expect(await page.evaluate(() => {
    const recipe = {n: 2, price: null, ingredients: [[0.5,'kg','penne']]};
    const price = estimate(recipe).price;
    recipe.ingredients.push([1,'st','onbekend']);
    return [price, estimate(recipe).price, estimate({...recipe,price:4}).price];
  })).toEqual([0.525,null,4]);
});
