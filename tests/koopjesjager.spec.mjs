import { test, expect } from '@playwright/test';

test('zoekopdracht, lokale import, prijsdaling, bewaren, back-up en aankoop', async ({ page }) => {
  await page.goto('koopjesjager/');
  await page.getByLabel('Omschrijf wat je zoekt').fill('Een goede tweedehands stadsfiets voor maximaal €200, geschikt voor iemand van 174 cm.');
  await page.getByRole('button', { name: 'Zoekopdracht maken' }).click();
  await expect(page.getByLabel('Zoektermen')).toHaveValue('stadsfiets');
  await expect(page.getByLabel('Maximaal budget')).toHaveValue('200');
  await page.getByRole('button', { name: 'Zoekopdracht opslaan' }).click();

  const importPrice = async price => {
    await page.getByRole('navigation').getByRole('button', { name: 'Zoeken' }).click();
    await page.getByRole('button', { name: 'Resultaten importeren' }).click();
    await page.getByLabel('Opgeslagen zoekpagina of zoekmail').setInputFiles({
      name: 'voorbeeld.html', mimeType: 'text/html',
      buffer: Buffer.from(`<li class="hz-Listing">
        <a class="coverLink" href="/v/fietsen-en-brommers/stadsfietsen/m100-fictieve-fiets"></a>
        <span class="ListingTitle_hz-Listing-title">Fictieve stadsfiets</span>
        <span class="ListingDescription_hz-Listing-description">Framemaat 52 cm</span>
        <span class="ListingAttribute--default">Gebruikt</span>
        <h5 class="ListingPrice_hz-Listing-price">€ ${price},00</h5>
        <script>window.untrustedExecuted = true</script>
      </li>`)
    });
    await page.getByRole('button', { name: 'Importeren en beoordelen' }).click();
    await expect(page.getByRole('heading', { name: 'Fictieve stadsfiets' })).toHaveCount(1);
  };

  await importPrice(155);
  await importPrice(135);
  await importPrice(135);
  expect(await page.evaluate(() => window.untrustedExecuted)).toBeUndefined();
  await page.getByRole('navigation').getByRole('button', { name: 'Meldingen' }).click();
  await expect(page.getByText('Prijs gedaald', { exact: true })).toHaveCount(1);
  await expect(page.getByText('Nieuwe match', { exact: true })).toHaveCount(1);
  await page.getByRole('navigation').getByRole('button', { name: 'Voor jou' }).click();
  await page.getByRole('button', { name: 'Bewaar', exact: true }).click();
  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: 'Wishlist' }).click();
  await expect(page.getByRole('heading', { name: 'Fictieve stadsfiets' })).toHaveCount(1);
  await page.getByRole('button', { name: 'Beoordeling' }).click();
  await expect(page.getByText(/Onvoldoende recente, vergelijkbare prijsbronnen/)).toBeVisible();
  await expect(page.getByText(/Nog te verifiëren: Totale kosten/)).toBeVisible();
  await expect(page.getByRole('button', { name: /155,00/ })).toBeVisible();
  await page.getByRole('button', { name: 'Als gekocht markeren' }).click();
  await page.getByLabel('Verzendkosten').fill('10');
  await page.getByRole('button', { name: 'Aankoop opslaan' }).click();
  await page.getByRole('navigation').getByRole('button', { name: 'Meer' }).click();
  await page.getByText('Aankoophistorie', { exact: true }).click();
  await expect(page.getByText(/Fictieve stadsfiets · € 145,00/)).toBeVisible();
  await page.getByText('Back-up en Mijn Motor', { exact: true }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Back-up downloaden' }).click();
  const path = await (await download).path();
  await page.getByRole('button', { name: 'Back-up herstellen' }).click();
  await page.getByLabel('Kies een JSON-bestand').setInputFiles(path);
  page.once('dialog', d => d.accept());
  await page.getByRole('button', { name: 'Herstellen', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('Back-up hersteld.');
});

test('marktvergelijking gebruikt recente, onafhankelijke vraagprijzen van dezelfde variant en conditie', async () => {
  const { assessment, estimate, interpret } = await import('../koopjesjager/model.mjs');
  const checked = '2026-12-10T09:00:00Z';
  const date = Date.parse(checked);
  const listing = {
    id: 'target', url: 'https://example.com/target', title: 'Stadsfiets test',
    model: 'Fictieve stadsfiets variant A', condition: 'Gebruikt', checked, price: 140
  };
  const references = [150, 170, 190].map((price, i) => ({
    ...listing, id: 'ref-' + i, url: 'https://example.com/reference-' + i, price
  }));
  expect(estimate(listing, references.slice(0, 2), date)).toBeNull();
  const duplicated = { ...references[1], url: references[1].url + '?tracking=1', id: 'duplicate' };
  const old = { ...references[1], url: 'https://example.com/oud', id: 'oud', checked: '2026-10-01' };
  const other = { ...references[1], url: 'https://example.com/variant', id: 'variant', model: 'Ander model' };
  const market = estimate(listing, [...references, duplicated, old, other], date);
  expect(market.median).toBe(170);
  expect(market.references).toHaveLength(3);
  const result = assessment(listing, interpret('Tweedehands stadsfiets voor maximaal €200, geschikt voor iemand van 174 cm'), {});
  expect(result.missing).toContain('Framemaat voor 174 cm');
  expect(result.missing).toContain('Totale kosten');
});
