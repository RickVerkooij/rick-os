import { expect, test } from '@playwright/test';
import { seed } from '../motor/gegevens.mjs';
import { groupTasks, hondaRules, withMaintenanceDefaults } from '../motor/onderhoud.mjs';
import { expenses, fixedForecast, fixedMileage, fuelSummary, hondaStatus, mileage, moneySum, nextCharge, taskStatus, tyrePosition, dotDate, today } from '../motor/rekenen.mjs';

test('Motor · offerte, bandhistorie, vervaldatum en vaste kosten', () => {
  const state = seed();
  expect(mileage(state).km).toBe(12325);
  expect(fixedForecast(state).reduce((total, row) => total + row.annual, 0)).toBeCloseTo(634.68);
  expect(nextCharge({start:'2026-01-31',frequency:'maand'},'2026-02-01')).toBe('2026-02-28');
  expect(nextCharge({start:'2026-01-31',frequency:'maand',end:'2026-02-27'},'2026-02-01')).toBeNull();
  expect(nextCharge(state.recurring[0],'2026-12-10')).toBeNull();
  expect(expenses(state).filter(row => row.paid)).toHaveLength(1);
  expect(moneySum(expenses(state).filter(row=>row.paid))).toBeCloseTo(5000);
  expect(tyrePosition(state,state.tyres[0]).provisional).toBe(true);
  state.maintenance[0].confirmed = true;
  expect(moneySum(expenses(state).filter(row=>row.paid))).toBeCloseTo(5906.47);
  expect(expenses(state).filter(row=>row.id === 'offerte-beurt')).toHaveLength(1);
  state.maintenance[0].km = 12300;
  state.odometer.push({ id:'synthetisch',date:'2026-09-30',km:12500 });
  expect(tyrePosition(state,state.tyres[0]).distance).toBe(200);
  expect(tyrePosition(state,state.tyres[0]).provisional).toBe(false);
  const oil = state.tasks.find(item=>item.id==='olie');
  oil.km = 400;
  oil.days = 90;
  expect(taskStatus(state,oil,'2026-09-30').remainingKm).toBe(200);
  expect(taskStatus(state,oil,'2026-09-30').status).toBe('Binnenkort nodig');
  expect(taskStatus(state,oil,'2027-01-01').status).toBe('Verlopen');
  expect(dotDate('0020')).toBeNull();
  expect(dotDate('0120')).toBe('2019-12-30');
  state.settings.includePurchase = false;
  expect(moneySum(expenses(state).filter(row=>row.paid))).toBeCloseTo(906.47);
});

test('Motor · brandstofcycli tellen deelbeurten mee en negeren onafgesloten afstanden', () => {
  const state = seed();
  state.fuel = [
    { id:'a', date:'2026-10-01', km:12400, litres:10, amount:20, full:true },
    { id:'b', date:'2026-10-03', km:12500, litres:4, amount:8, full:false },
    { id:'c', date:'2026-10-05', km:12700, litres:8, amount:16, full:true },
    { id:'d', date:'2026-10-06', km:12800, litres:4, amount:8, full:false }
  ];
  const stats = fuelSummary(state);
  expect(stats.total).toBe(52);
  expect(stats.cycles).toHaveLength(1);
  expect(stats.per100).toBe(4);
  expect(stats.kmPerL).toBe(25);
  expect(stats.cost100).toBe(8);
  expect(stats.range).toBe(300);
  expect(expenses(state).filter(row=>row.category==='Brandstof')).toHaveLength(4);
});

test('Motor · offerte bevestigen, stand wijzigen en lokaal herladen', async ({page}) => {
  await page.goto('motor/');
  await expect(page.getByRole('heading', { name:'Honda CB500F', exact:true })).toBeVisible();
  await expect(page.getByText('12.325 km', { exact:true })).toBeVisible();
  await page.getByRole('button',{name:'Offerte controleren'}).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Totaal (€ incl. btw)')).toHaveValue('906.47');
  await dialog.getByLabel('Bevestigd uitgevoerd en kosten gecontroleerd').check();
  await dialog.getByRole('button',{name:'Opslaan',exact:true}).click();
  await expect(page.getByText('Laatst uitgevoerd', { exact:true })).toBeVisible();
  await page.getByRole('button',{name:'Bijwerken',exact:true}).click();
  await dialog.getByLabel('Kilometerstand (km)').fill('12400');
  await dialog.getByLabel('Datum',{exact:true}).fill(today());
  await dialog.getByRole('button',{name:'Opslaan',exact:true}).click();
  await expect(page.getByText('12.400 km',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Banden bekijken'}).click();
  await expect(page.getByText('75 km ·')).toHaveCount(2);
  await page.getByRole('navigation').getByRole('button',{name:'Kosten',exact:true}).click();
  await expect(page.getByText(/5\.906,47/)).toBeVisible();
  await page.reload();
  await expect(page.getByText('12.400 km',{exact:true})).toBeVisible();
});

test('Motor · gekozen wens wordt eenmaal een accessoire en betaling; back-up neemt bestanden mee', async ({page}) => {
  await page.goto('motor/');
  await page.getByRole('navigation').getByRole('button',{name:'Wishlist'}).click();
  await page.getByRole('button',{name:'+ Product'}).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Productnaam').fill('Synthetische houder');
  await dialog.getByLabel('Prijs (€)',{exact:true}).fill('12.50');
  await dialog.getByLabel('Productfoto').setInputFiles(new URL('../motor/icons/motor-192.png',import.meta.url).pathname);
  await dialog.getByRole('button',{name:'Opslaan',exact:true}).click();
  await page.getByRole('button',{name:'Als gekocht markeren'}).click();
  await dialog.getByRole('button',{name:'Opslaan',exact:true}).click();
  await expect(page.getByText(/Gekocht/)).toBeVisible();
  await page.getByRole('navigation').getByRole('button',{name:'Meer',exact:true}).click();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button',{name:'Back-up exporteren'}).click();
  const download = await downloadPromise;
  const parts = [];
  for await (const chunk of await download.createReadStream()) parts.push(chunk);
  const raw = Buffer.concat(parts);
  const backup = JSON.parse(raw);
  expect(backup.data.costs.filter(row=>row.title==='Synthetische houder')).toHaveLength(1);
  expect(backup.data.equipment.filter(row=>row.title==='Synthetische houder')).toHaveLength(1);
  expect(backup.data.documents[0].blob).toMatch(/^data:image\/png;base64,/);
  page.once('dialog', dialogEvent=>dialogEvent.accept());
  await page.getByLabel('Back-up importeren').setInputFiles({name:'garage.json',mimeType:'application/json',buffer:raw});
  await expect(page.getByRole('status')).toHaveText('Back-up geïmporteerd.');
  await page.getByRole('button',{name:/Inventaris/}).click();
  await expect(page.getByRole('heading',{name:'Synthetische houder'})).toBeVisible();
  await expect(page.getByRole('img',{name:'Synthetische houder'})).toBeVisible();
});

test('Motor · zachte invoer blijft tekst en er vertrekt geen formulierrequest', async ({page}) => {
  const foreign = [];
  page.on('request', request=>{ if (!new URL(request.url()).hostname.match(/^(localhost|127\.0\.0\.1)$/)) foreign.push(request.url()); });
  await page.goto('motor/');
  await page.getByRole('navigation').getByRole('button',{name:'Wishlist'}).click();
  await page.getByRole('button',{name:'+ Product'}).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Productnaam').fill('<img src=x onerror=alert(1)>');
  await dialog.getByRole('button',{name:'Opslaan',exact:true}).click();
  await expect(page.getByRole('heading',{name:'<img src=x onerror=alert(1)>'})).toBeVisible();
  expect(foreign).toEqual([]);
});

test('Motor · snelle kettingregistratie werkt offline', async ({page,context}) => {
  await page.goto('motor/');
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await page.getByRole('button',{name:'Ketting smeren',exact:true}).click();
  await expect(page.getByRole('status')).toHaveText('Ketting smeren geregistreerd.');
  await page.getByRole('navigation').getByRole('button',{name:'Onderhoud',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Ketting smeren',exact:true})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('Motor · afdruk bevat standaard geen prijzen of verzekeringsgegevens', async ({page}) => {
  await page.addInitScript(() => { window.print = () => {}; });
  await page.goto('motor/');
  await page.getByRole('navigation').getByRole('button',{name:'Meer',exact:true}).click();
  await page.getByRole('button',{name:'Verkoopoverzicht maken'}).click();
  await page.getByRole('button',{name:'Afdrukweergave openen'}).click();
  const printed = await page.locator('#print').textContent();
  expect(printed).toContain('Honda CB500F');
  expect(printed).toContain('12.325 km');
  expect(printed).not.toContain('Centraal Beheer');
  expect(printed).not.toContain('€');
});

test('Motor · persoonlijke onderhoudsintervallen, bestaande instellingen en winterstalling', () => {
  const legacy = seed();
  legacy.tasks.find(task => task.id === 'reinigen').km = 750;
  legacy.tasks.find(task => task.id === 'wassen').intervalSource = 'eigen';
  const state = withMaintenanceDefaults(legacy);
  const task = id => state.tasks.find(item => item.id === id);
  expect(task('smeren').km).toBe(500);
  expect(task('reinigen').km).toBe(750);
  expect(task('wassen').days).toBeNull();
  expect(task('profiel').days).toBe(30);
  expect(withMaintenanceDefaults(state)).toBe(state);
  expect(groupTasks(state.tasks).flatMap(([, tasks]) => tasks)).toHaveLength(state.tasks.length);
  expect(taskStatus(state, task('smeren'), '2026-10-01').dueKm).toBeNull();
  state.maintenance[0].confirmed = true;
  state.maintenance.push({ date:'2026-09-30', km:null, confirmed:true, tasks:['smeren'] });
  expect(taskStatus(state, task('smeren'), '2026-10-01').dueKm).toBe(12825);
  state.tyres[0].measurements.push({ date:'2026-10-02', profile:5 });
  expect(taskStatus(state, task('profiel'), '2026-10-05').dueDate).toBeNull();
  state.tyres[1].measurements.push({ date:'2026-10-03', profile:6 });
  expect(taskStatus(state, task('profiel'), '2026-10-05').dueDate).toBe('2026-11-01');
  expect(taskStatus(state, task('accu-winter'), '2026-12-01').dueDate).toBeNull();
  state.settings.winterStart = '2026-11-15';
  expect(taskStatus(state, task('accu-winter'), '2026-12-01').dueDate).toBe('2026-12-15');
  state.maintenance.push({ date:'2026-12-01', confirmed:true, tasks:['accu-winter'] });
  expect(taskStatus(state, task('accu-winter'), '2026-12-02').dueDate).toBe('2026-12-31');
});

test('Motor · ingeklapte groepen en aanpasbaar interval op het onderhoudsscherm', async ({ page }) => {
  await page.goto('motor/');
  await page.getByRole('navigation').getByRole('button', { name:'Onderhoud' }).click();
  const group = page.locator('summary').filter({ hasText:'Ketting en aandrijving' }).last();
  const lube = page.locator('summary').filter({ hasText:/^Ketting smeren/ }).first();
  await expect(lube).toBeHidden();
  await group.click();
  await lube.click();
  await page.getByRole('button', { name:'Interval instellen' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Interval in kilometers')).toHaveValue('500');
  await dialog.getByLabel('Interval in kilometers').fill('650');
  await dialog.getByRole('button', { name:'Opslaan' }).click();
  await expect(dialog).toBeHidden();
  await group.click();
  await lube.click();
  await expect(page.getByText('650 km', { exact:true })).toBeVisible();
  await page.getByRole('button', { name:'Uitgevoerd registreren' }).click();
  await expect(dialog.getByLabel('Naam onderhoud')).toHaveValue('Ketting smeren');
  await expect(dialog.getByRole('checkbox', { name:'Ketting smeren' })).toBeChecked();
});

test('Motor · vaste Honda-kilometerstanden en kalendertermijnen blijven gescheiden', () => {
  const oil = hondaRules.find(rule => rule.id === 'olie');
  const chain = hondaRules.find(rule => rule.id === 'smeren');
  expect(oil).toMatchObject({ firstService:true, everyKm:12000, months:12, page:62 });
  expect(chain).toMatchObject({ relativeKm:1000, page:63 });
  expect(new Set(hondaRules.map(rule => rule.id)).size).toBe(hondaRules.length);
  const state = seed();
  expect(fixedMileage(12325, 1000, oil)).toBe(12000);
  expect(fixedMileage(12325, 12325, oil)).toBe(24000);
  expect(fixedMileage(12325, null, { everyKm:24000 })).toBe(24000);
  expect(fixedMileage(51000, 12325, oil)).toBe(48000);
  expect(hondaStatus(state, oil, '2026-10-01').dueDate).toBeNull();
  state.maintenance[0].confirmed = true;
  expect(hondaStatus(state, oil, '2026-10-01')).toMatchObject({ dueKm:24000, dueDate:'2027-09-28' });
  expect(hondaStatus(state, chain, '2026-10-01').dueKm).toBe(13325);
});

test('Motor · officiële kilometergrens en doorklik naar Honda-tabel', async ({ page }) => {
  await page.goto('motor/');
  await page.getByRole('navigation').getByRole('button', { name:'Onderhoud' }).click();
  await page.locator('summary').filter({ hasText:'Motor, filters en vloeistoffen' }).first().click();
  await page.locator('summary').filter({ hasText:'Klepspeling controleren' }).first().click();
  const task = page.locator('details[open].maintenance-task').filter({ hasText:'Klepspeling controleren' });
  await expect(task.getByText('24.000 km', { exact:true })).toBeVisible();
  await expect(task.getByRole('link', { name:/CB500F 2020 · p\. 62/ })).toHaveAttribute('href', /page=66$/);
});
