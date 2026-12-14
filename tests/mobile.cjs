const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const source=fs.readFileSync(path.join(root,'mobile/mobile.js'),'utf8');
(async()=>{
  const browser=await (process.env.WILDLIB_WEBKIT==='1'?webkit:chromium).launch();
  try{
    for(const manga of [false,true]){
      const origin=manga?'https://mangalib.org':'https://ranobelib.me';
      const api=manga?'https://api.cdnrulib.link':'https://api.cdnlibs.org';
      const page=await browser.newPage({viewport:{width:390,height:844},acceptDownloads:true});
      await page.route(origin+'/**',r=>r.fulfill({body:'<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><h1>Test</h1>'}));
      const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Site-Id,Accept,Authorization','Access-Control-Allow-Methods':'GET'};
      await page.route(api+'/**',r=>{
        if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers});
        const url=new URL(r.request().url()),p=url.pathname;
        const data=p.endsWith('/chapters')?[{number:'1',volume:'1',index:0,branches:[]},{number:'2',volume:'1',index:1,branches:[]}]:
          p.endsWith('/constants')?{imageServers:[{id:'main',site_ids:[1],url:'https://img.cdnrulib.link'}]}:
          p.endsWith('/chapter')?(url.searchParams.get('number')==='2'?{restricted_view:{is_open:false}}:manga?{pages:[{slug:1,url:'/test.png'}]}:{name:'First',content:'<p>Тестовая глава.</p>'}):{rus_name:'Mobile Test'};
        return r.fulfill({headers,contentType:'application/json',body:JSON.stringify({data})});
      });
      await page.route('https://img.cdnrulib.link/**',r=>r.fulfill({headers,contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0NUAAAAASUVORK5CYII=','base64')}));
      await page.goto(origin+'/ru/'+(manga?'manga':'book')+'/123--test');
      await page.addScriptTag({path:path.join(root,'wildl_page_api/page.js')});
      await page.addScriptTag({path:path.join(root,'wildl_page_api/export.js')});
      // Expose the otherwise closed shadow tree only to the test.
      await page.addScriptTag({content:source.replace("attachShadow({mode:'closed'})","attachShadow({mode:'open'})")});
      await page.locator('#launch').click();
      await page.locator('#count').filter({hasText:'2 глав'}).waitFor();
      await page.locator('#to').fill('2');
      if(!manga)await page.locator('#format').selectOption('epub');
      await page.locator('#start').click();
      await page.locator('#save').waitFor({timeout:30000});
      assert.match(await page.locator('#status').innerText(),/Пропущено: 1/);
      const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#save').click()]);
      assert.match(download.suggestedFilename(),manga?/\.cbz$/:/\.epub$/);
      const bytes=fs.readFileSync(await download.path());
      assert.equal(bytes.readUInt32LE(0),0x04034b50);
      assert(bytes.includes(Buffer.from(manga?'001/0001.png':'OEBPS/chapters/c1.xhtml')), (manga?'manga':'novel')+' ZIP names: '+bytes.toString('latin1').match(/[a-zA-Z0-9_/.]+\.(?:png|xhtml|opf|xml)/g));
      assert(!bytes.includes(Buffer.from(manga?'002/0001.png':'OEBPS/chapters/c2.xhtml')));
      if(!manga)assert(bytes.includes(Buffer.from('Тестовая глава.')));
      await page.evaluate(()=>history.pushState({},'','/ru'));
      await page.locator('#launch').waitFor({state:'hidden'});
      assert.equal(await page.locator('#save').count(),1);
      await page.close();
    }
    console.log('PASS mobile foreground: title detection, chapter list, EPUB and CBZ actual downloads, closed chapters skipped, SPA navigation.');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
