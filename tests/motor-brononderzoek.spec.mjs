import { test } from '@playwright/test';
test('Verifieer modelgebonden Honda-handleidingpagina’s', async () => {
  test.skip(process.env.GITHUB_EVENT_NAME !== 'workflow_dispatch');
  test.setTimeout(60_000);
  const base='https://www.bike-parts-honda.com/catalog/honda-user-manuals/owner-CB500FK-FAK-EN-honda-user-manuals';
  const pages = [1,2,3,4,5,6,47,48,49,50,51,52,54,137,138,139,140,141,142,143,144,145,146];
  await Promise.all(pages.map(async page => {
    try {
      const r=await fetch(base+'/page'+page,{signal:AbortSignal.timeout(15000)});
      if (!r.ok) return;
      const body=await r.text();
      const text=body.replace(/<script[\s\S]*?<\/script>/gi,' ').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ');
      const key=/Technical Specifications|Maintenance Schedule|Chain Slack|Air Pressure|Tire pressure|Fuel Tank|Oil Capacity|189 kg|35 kW|24,000|12,000|6,000|Wheel Nut|Slack|kPa|spark plug/i;
      const hit=text.match(key);
      if(hit) console.log('MANUALDATA',page,text.slice(Math.max(0,hit.index-90),hit.index+3000));
      if(page<=2) console.log('MANUALREF',page,[...body.matchAll(/src="([^"]+)"/g)].map(x=>x[1]).filter(x=>/manual|FAK|page/i.test(x)).slice(0,12));
    } catch (e) { console.log('MANUALERROR',page,e.message); }
  }));
});
