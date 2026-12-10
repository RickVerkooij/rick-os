import { test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';

test('Openbare documentatie verkennen', async () => {
  test.skip(process.env.GITHUB_EVENT_NAME !== 'workflow_dispatch');
  test.setTimeout(60_000);
  const links = [
    'https://www.hondamotopub.com/om/HMEE/CB500F/2020',
    'https://www.honda.co.uk/motorcycles/my-bike/honda-motorcycles-owners-manuals.html',
    'https://www.honda.nl/motorcycles/my-bike/honda-motorcycles-owners-manuals.html',
    'https://cdn.powersports.honda.com/documentum/MWOM/ml.remawmom.2020_31MKPB10_CB500F.pdf',
    'https://owners.honda.com/vehicle-information/information/2020/CB500F/manuals',
    'https://hondanews.eu/eu/en/motorcycles/media/pressreleases',
    'https://www.belastingdienst.nl/wps/wcm/connect/nl/auto-en-vervoer/content/hulpmiddel-motorrijtuigenbelasting-berekenen',
    'https://www.belastingdienst.nl/wps/wcm/connect/bldcontentnl/belastingdienst/prive/auto_en_vervoer/belastingen_op_auto_en_motor/motorrijtuigenbelasting/tarieven_motorrijtuigenbelasting/'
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
      console.log('BRONTITEL', html.match(/<title[^>]*>[^<]+/i)?.[0]);
    } catch (error) {
      console.log('BRONFOUT', url, error.message);
    }
  }));
});
