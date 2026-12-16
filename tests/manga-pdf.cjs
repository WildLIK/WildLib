const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'../wildl_page_api');
(async()=>{
  const browser=await chromium.launch({headless:true});
  try{
    const page=await browser.newPage();
    await page.route('https://wildl.test/**',route=>{
      const name=new URL(route.request().url()).pathname.slice(1);
      return route.fulfill({body:fs.readFileSync(path.join(root,name)),contentType:name.endsWith('.js')?'application/javascript':'text/html'});
    });
    await page.addInitScript(()=>window.chrome={runtime:{onMessage:{addListener:()=>{}},sendMessage:async()=>({ok:true})}});
    await page.goto('https://wildl.test/offscreen.html');
    const outputs=await page.evaluate(async()=>{
      async function image(w,h,mime,name){
        const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
        const ctx=canvas.getContext('2d');ctx.fillStyle='#ff2000';ctx.fillRect(0,0,w,h);
        ctx.fillStyle='#0020ff';ctx.fillRect(0,0,w/2,h/2);
        const blob=await new Promise(resolve=>canvas.toBlob(resolve,mime,.95));
        if(blob.type!==mime)throw Error('Missing fixture encoding: '+mime);
        return {name,data:new Uint8Array(await blob.arrayBuffer())};
      }
      const first=[await image(160,320,'image/jpeg','0001.jpg'),await image(300,120,'image/png','0002.png'),await image(80,240,'image/webp','0003.webp')];
      const second=[await image(200,350,'image/jpeg','0001.jpg')];
      await checkpointWrite('pdf',0,{kind:'manga',volume:'1',number:'1',files:first});
      await checkpointWrite('pdf',2,{kind:'manga',volume:'2',number:'3',files:second});
      jobs.delete('pdf');
      const result=[];
      for(const index of [0,2]){
        const file=await exportJob({jobId:'pdf',kind:'manga',format:'pdf',title:'Манга',total:3,pdfChapterIndex:index,skipped:[{index:1,reason:'Нет доступа'}]});
        const bytes=await(await fetch(file.url)).arrayBuffer();
        const doc=await PDFLib.PDFDocument.load(bytes);
        result.push({filename:file.filename,title:doc.getTitle(),pages:doc.getPages().map(p=>p.getSize()),bytes:Array.from(new Uint8Array(bytes))});
        URL.revokeObjectURL(file.url);
      }
      let missing=false;try{await exportJob({jobId:'pdf',kind:'manga',format:'pdf',total:3,pdfChapterIndex:1});}catch{missing=true;}
      return {result,missing};
    });
    assert(outputs.missing);assert.equal(outputs.result.length,2);
    assert.match(outputs.result[0].filename,/Том 1 Глава 1\.pdf$/);
    assert.match(outputs.result[1].filename,/Том 2 Глава 3\.pdf$/);
    assert.deepEqual(outputs.result[0].pages,[{width:120,height:240},{width:225,height:90},{width:60,height:180}]);
    assert.deepEqual(outputs.result[1].pages,[{width:150,height:262.5}]);
    for(const result of outputs.result)assert.equal(Buffer.from(result.bytes).subarray(0,5).toString(),'%PDF-');
    console.log('PASS chapter PDF: real JPEG, PNG, WebP; 3 pages in first chapter, 1 in second; correct order/aspect ratios, separate filenames, no PDF for missing chapter.');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
