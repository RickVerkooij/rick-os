import { test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
test('Lees de modelgebonden Honda-handleiding', async ({ browser }) => {
  test.skip(process.env.GITHUB_EVENT_NAME !== 'workflow_dispatch');
  test.setTimeout(60_000);
  const links = [
    'https://www.bike-parts-honda.com/catalog/honda-user-manuals/owner-CB500FK-FAK-EN-honda-user-manuals',
    'https://www.bike-parts-honda.com/honda-motorcycle/500-MOTO/CB/2020/CB500FAK/42071',
    'https://www.hondamotopub.com/model/HMEE/MKP223/',
    'https://www.belastingdienst.nl/wps/wcm/connect/nl/auto-en-vervoer/content/hulpmiddel-motorrijtuigenbelasting-berekenen'
  ];
  await Promise.all(links.map(async (url,index) => {
    const page = await browser.newPage();
    try {
      page.on('response', r=>{ if(/\.pdf|mrb|tax|tarief|reken/.test(r.url())) console.log('PUBLICNET',r.status(),r.url()); });
      await page.goto(url,{waitUntil:'domcontentloaded',timeout:16000});
      await page.waitForTimeout(1000);
      console.log('PUBLICPAGE',page.url(),(await page.locator('body').innerText()).split('\n').filter(line=>/Color|kat|tank|teken|NH|PB|model|msrp|manual|soort voertuig|Motor|Zuid-Holland/i.test(line)).slice(0,20).join(' | '));
      const references = await page.locator('iframe,a,embed,object').evaluateAll(nodes=>nodes.map(el=>el.href||el.src||el.data||''));
      const pdfs = [...new Set(references.filter(link=>/\.pdf/i.test(link)))];
      console.log('PUBLICFILES',JSON.stringify(references.filter(link=>/owner|pdf|manual|flip|mrb|reken/i.test(link)).slice(0,30)));
      for(const file of pdfs.slice(0,2)) {
        const response = await fetch(file); if(!response.ok) continue;
        const path=`/tmp/rickmotor-${index}.pdf`; await fs.writeFile(path,new Uint8Array(await response.arrayBuffer()));
        const pdf=execFileSync('pdftotext',['-layout',path,'-'],{encoding:'utf8'});
        console.log('PUBLICPDF',file,pdf.split('\n').filter(line=>/CB500|Maintenance Schedule|Chain Slack|Air Pressure|Tire pressure|Fuel Tank|Oil Capacity|189 kg|35 kW|24,000|12,000|6,000|Wheel Nut|Slack|km\)|kPa|spark plug/i.test(line)).slice(0,110).join('\n'));
      }
      const scripts = await page.locator('script').evaluateAll(nodes=>nodes.flatMap(node=>[node.src,...(node.textContent||'').split('\n').filter(line=>/\.pdf|mrb|calculator|rekenhulp|flipbook/i.test(line)).map(x=>x.trim().slice(0,250))]).filter(Boolean));
      console.log('PUBLICSCRIPTS',JSON.stringify(scripts.slice(-30)));
    } catch (error) { console.log('PUBLICERR', url, error.message.slice(0,280)); }
    finally { await page.close(); }
  }));
});
