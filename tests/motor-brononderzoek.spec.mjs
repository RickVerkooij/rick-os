import { test } from '@playwright/test';

test('Lees het openbare rekenformulier en de Honda-catalogus', async ({ browser }) => {
  test.skip(process.env.GITHUB_EVENT_NAME !== 'workflow_dispatch');
  test.setTimeout(60_000);
  const links = [
    'https://www.hondamotopub.com/HMEE/',
    'https://www.hondamotopub.com/om/HMEE/CB500F',
    'https://www.belastingdienst.nl/wps/wcm/connect/nl/auto-en-vervoer/content/hulpmiddel-motorrijtuigenbelasting-berekenen',
    'https://www.bike-parts-honda.com/honda-motorcycle/500-MOTO/CB/2020/CB500FAK/'
  ];
  await Promise.all(links.map(async url => {
    const page = await browser.newPage();
    try {
      page.on('response', r => { if (/asset.*mrb|tax|motorrijtuig|tarief|\.json/.test(r.url())) console.log('BRONNET',r.status(),r.url()); });
      await page.goto(url,{waitUntil:'domcontentloaded',timeout:16000});
      await page.waitForTimeout(1400);
      console.log('BRONVELDEN',url,JSON.stringify(await page.locator('select').evaluateAll(items=>items.map(s=>({id:s.id, name:s.name, options:[...s.options].map(x=>[x.value,x.text]).slice(0,40)})))));
      console.log('BRONLINKS',url,JSON.stringify((await page.getByRole('link').evaluateAll(items=>items.map(a=>[a.textContent.trim(),a.href]))).filter(x=>/500|2020|PDF|catalog|proceed|manual|europe/i.test(x.join(' '))).slice(0,30)));
      console.log('BRONTEKST',url,(await page.locator('body').innerText()).slice(0,1750));
      if(url.includes('belastingdienst')) {
        const motor = page.getByText('Motor',{exact:true}).first();
        if (await motor.isVisible()) {
          await motor.click({timeout:1500});
          console.log('BRONMOTOR', (await page.locator('body').innerText()).slice(0,3500));
        }
      }
    } catch (error) {
      console.log('BRONFOUT',url,error.message.slice(0,250));
    } finally { await page.close(); }
  }));
});
