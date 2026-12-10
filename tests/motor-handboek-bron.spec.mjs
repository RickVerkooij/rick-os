import { test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
test('Modelgebonden openbare Honda-documentatie controleren', async () => {
  test.skip(process.env.GITHUB_EVENT_NAME !== 'workflow_dispatch');
  test.setTimeout(90000);
  const base='https://www.bike-parts-honda.com/thumbs/pdf_url/img/owner_manuals/owner_CB500FK_FAK_EN/2500_2500/';
  const get=async page=>{
    try {
      const url=base+String(page).padStart(4,'0')+'.pdf';
      const r=await fetch(url,{signal:AbortSignal.timeout(10000)}); if(!r.ok)return '';
      const dest='/tmp/rick-honda-page-'+page;
      await fs.writeFile(dest+'.pdf',new Uint8Array(await r.arrayBuffer()));
      let result=execFileSync('pdftotext',['-layout',dest+'.pdf','-'],{encoding:'utf8'}).trim();
      if(result.length<30){
        try {
          execFileSync('pdftoppm',['-scale-to','1600','-singlefile','-png',dest+'.pdf',dest]);
          result=execFileSync('tesseract',[dest+'.png','stdout'],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();
        }catch{}
      }
      return result;
    } catch { return ''; }
  };
  const pages = [1,2,3,4,5,6,47,48,49,50,51,52,53,54,55,132,133,134,135,136,137,138,139,140,141,142,143,144,145];
  const hits=[];
  for(let i=0;i<pages.length;i+=6) await Promise.all(pages.slice(i,i+6).map(async p=>hits.push([p,await get(p)])));
  for (const [page,text] of hits.sort((a,b)=>a[0]-b[0])) {
    if(page<=5 || /maintenance schedule|.{0,9}kPa|drive chain slack|tank capacity|technical specifications|service data|engine oil capacity|brake fluid|colour label/i.test(text)) {
      console.log('HANDLEIDINGPAGINA',page,text.slice(0,4200));
    }
  }
});
