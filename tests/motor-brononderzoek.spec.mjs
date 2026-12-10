import { test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
test('Modeljaar en officiële gegevens selecteren', async ({ browser }) => {
  test.skip(process.env.GITHUB_EVENT_NAME !== 'workflow_dispatch');
  test.setTimeout(60_000);
  async function inspectHonda() {
    const page = await browser.newPage();
    await page.goto('https://www.hondamotopub.com/HMEE/', {waitUntil:'domcontentloaded'});
    await page.locator('#model_name').selectOption('CB500FA');
    await page.waitForTimeout(500);
    console.log('HONDAJAAR', await page.locator('#model_year').innerText());
    if (await page.locator('#model_year option[value="2020"]').count()) await page.locator('#model_year').selectOption('2020');
    console.log('HONDABUTTONS', await page.locator('button,input[type=submit]').evaluateAll(x=>x.map(e=>[e.textContent.trim(),e.value,e.id]).slice(-25)));
    await page.evaluate(() => [...document.querySelectorAll('button,input[type=submit],a')].find(x => /^search$/i.test((x.textContent || x.value || '').trim()))?.click());
    await page.waitForTimeout(800);
    console.log('HONDAURL',page.url());
    const links = await page.locator('a').evaluateAll(x=>x.map(e=>[e.textContent.trim(),e.href]).filter(([t,u])=>/CB500|downloads|\.pdf|Owner.s Manual|Parts Catal/i.test(t+' '+u)).slice(0,40));
    console.log('HONDALINKS',JSON.stringify(links));
    for (const [label,url] of links.filter(x => /\.pdf/i.test(x[1])).slice(0,4)) {
      const result = await fetch(url);
      if (!result.ok) continue;
      const path='/tmp/moto-owner.pdf';
      await fs.writeFile(path,new Uint8Array(await result.arrayBuffer()));
      try {
        const txt = execFileSync('pdftotext',['-layout',path,'-'],{encoding:'utf8'});
        console.log('MOTOPDF',label,url,txt.split('\n').filter(line => /CB500F|Maintenance Schedule|Chain Slack|Air Pressure|Tire pressure|Fuel Tank|Oil Capacity|189 kg|35 kW|24,000|12,000|6,000|Wheel Nut|Slack|km\)|kPa|spark plug/i.test(line)).slice(0,95).join('\n'));
      } catch (error) { console.log('PDFERROR',error.message.slice(0,400)); }
    }
  }
  async function inspectTax() {
    const page = await browser.newPage();
    await page.goto('https://www.belastingdienst.nl/wps/wcm/connect/nl/auto-en-vervoer/content/hulpmiddel-motorrijtuigenbelasting-berekenen',{waitUntil:'domcontentloaded'});
    await page.waitForTimeout(2000);
    for(const frame of page.frames()) {
      console.log('TAXFRAME',frame.url(),(await frame.locator('body').innerText()).slice(0,2600));
      console.log('TAXLINKS',JSON.stringify((await frame.locator('a,button,label').evaluateAll(list=>list.map(x=>[x.textContent.trim(),x.href]).filter(x=>/reken|motor|voertuig/i.test(x[0])))).slice(0,22)));
    }
  }
  await Promise.allSettled([inspectHonda(),inspectTax()]).then(result=>console.log('BRONUITKOMST',JSON.stringify(result.map(x=>x.status==='rejected'?x.reason.message:x.status))));
});
