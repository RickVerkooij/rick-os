import { test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';

test('Openbare documentatie verkennen', async () => {
  test.skip(process.env.GITHUB_EVENT_NAME !== 'workflow_dispatch');
  test.setTimeout(60_000);
  const links = [
    'https://www.hondamotopub.com/HMEE/', 'https://www.hondamotopub.com/om/HMEE/CB500FA/2020',
    'https://www.hondamotopub.com/om/HMEE/CB500F',
    'https://www.honda.co.uk/motorcycles/owners/owners-manual.html',
    'https://www.honda.co.uk/motorcycles/range/street/cb500f/specifications.html',
    'https://www.belastingdienst.nl/wps/wcm/connect/nl/auto-en-vervoer/content/hulpmiddel-motorrijtuigenbelasting-berekenen',
    ...['2020_31MKPA10','2020_31MKPA20','2020_31MKPB00','2020_31MKPB10','2020_31MKPB20','2020_31MKPC10','2019_31MKPA10','2020_31MKPA00']
      .map(code => `https://cdn.powersports.honda.com/documentum/MWOM/ml.remawmom.${code}_CB500F.pdf`)
  ];
  await Promise.all(links.map(async (url, index) => {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(18000) });
      console.log('BRON', response.status, response.url, response.headers.get('content-type'));
      if (!response.ok) return;
      if (response.headers.get('content-type')?.includes('pdf')) {
        const path = `/tmp/rick-honda-${index}.pdf`;
        await fs.writeFile(path, new Uint8Array(await response.arrayBuffer()));
        const pdf = execFileSync('pdftotext', ['-layout', path, '-'], { encoding: 'utf8' });
        console.log('PDF', pdf.split('\n').filter(line => /CB500F|Maintenance Schedule|Chain Slack|Air Pressure|Tire pressure|Fuel Tank|Oil Capacity|189 kg|35 kW|24,000|12,000|6,000/.test(line)).slice(0, 65).join('\n'));
        return;
      }
      const html = await response.text();
      const anchors = [...html.matchAll(/(?:href|src)="([^"]+)"/ig)].map(m => m[1])
        .filter(link => /cb500|handleiding|rates|mrb|motorfiets|\.pdf|script.*\.js/i.test(link));
      console.log('BRONLINKS', response.url, anchors.slice(0, 25).join(' '));
      console.log('DATA', html.split('\n').filter(line => /cb500f|hondamotopub|MRB-reken|motorrijtuigenbelasting.*src|rekenhulp|mrbCalculator/i.test(line)).map(x=>x.trim().slice(0,320)).slice(0,24).join(' | '));
      console.log('SCRIPTS', [...html.matchAll(/<script[^>]+src="([^"]+)"/ig)].slice(-12).map(m=>m[1]).join(' '));
      console.log('BRONTITEL', html.match(/<title[^>]*>[^<]+/i)?.[0]);
    } catch (error) {
      console.log('BRONFOUT', url, error.message);
    }
  }));
});
