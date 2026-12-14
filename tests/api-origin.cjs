const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../wildl_page_api');
const source=fs.readFileSync(path.join(root,'page.js'),'utf8');
async function preview(host,siteId,expectedHost,denied=false){
  const origin='https://'+host;
  const location={href:origin+'/ru/'+(siteId===3?'book':siteId===5?'anime':'manga')+'/1--test',origin};
  const requests=[],messages=[];
  let finish;
  const result=new Promise(resolve=>{finish=resolve;});
  const window={addEventListener(){},removeEventListener(){},postMessage(msg){messages.push(msg);if(['preview','error'].includes(msg.type))finish(msg);}};
  // Fast clock: each request still takes its shared pacing slot.
  let now=100000;
  class Clock extends Date{static now(){now+=1000;return now;}}
  const context=vm.createContext({window,location,URL,URLSearchParams,Date:Clock,AbortController,setTimeout,clearTimeout,setInterval,clearInterval,
    document:{documentElement:{getAttribute:()=>String(siteId)}},
    localStorage:{getItem:key=>key==='auth'?JSON.stringify({token:{access_token:'synthetic-token'}}):null},
    DOMParser:class{parseFromString(){return{querySelectorAll:()=>[],body:{textContent:''}};}},
    fetch:async(url,options)=>{
      requests.push({url,options});
      const chapters=url.endsWith('/chapters');
      const episodes=new URL(url).pathname.endsWith('/episodes');
      return {ok:!denied,status:denied?403:200,headers:{get:()=>null},text:async()=>denied?'private response body':JSON.stringify({data:chapters?[{volume:'1',number:'1',index:0,branches:[]}]:episodes?Array.from({length:101},(_,i)=>({id:i+1,number:String(i+1)})):{rus_name:'Test'}})};
    }
  });
  vm.runInContext(source,context);
  context.cfg={inspect:true,site:{id:siteId,kind:siteId===3?'novel':siteId===5?'anime':'manga',name:host}};
  vm.runInContext("pageDownloader('test',cfg)",context);
  let timeout;const msg=await Promise.race([result,new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('Preview timeout')),3000);})]).finally(()=>clearTimeout(timeout));
  assert(requests.length>0);
  assert(requests.every(({url,options})=>new URL(url).hostname===expectedHost&&options.credentials==='same-origin'&&options.headers.Authorization==='Bearer synthetic-token'));
  if(denied){assert.equal(msg.type,'error');assert.match(msg.text,/HTTP 403/);assert(!msg.text.includes('private response body'));}
  else{assert.equal(msg.type,'preview');assert.equal(msg.chapterCount,siteId===5?101:1);assert.equal(msg.title,'Test');assert.equal(requests.length,2);}
}
(async()=>{
  await preview('mangalib.org',1,'api.cdnrulib.link');
  await preview('ranobelib.me',3,'api.cdnlibs.org');
  await preview('mangalib.me',1,'api.cdnlibs.org');
  await preview('hentailib.me',4,'hapi.hentaicdn.org');
  await preview('www.hentailib.me',4,'hapi.hentaicdn.org');
  await preview('hentailib.me',4,'hapi.hentaicdn.org',true);
  await preview('animelib.org',5,'hapi.hentaicdn.org');
  await preview('v5.animelib.org',5,'hapi.hentaicdn.org');
  await preview('v5.animelib.org',5,'hapi.hentaicdn.org',true);
  await preview('mangalib.org',1,'api.cdnrulib.link',true);
  const manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.json'),'utf8'));
  assert(manifest.host_permissions.includes('https://*.cdnrulib.link/*'));
  assert(manifest.host_permissions.includes('https://*.hentaicdn.org/*'));
  console.log('PASS API origins: current MangaLib.org and HentaiLib.me, legacy MangaLib.me, RanobeLib.me, bearer-only cross-origin requests, 403 without fallback or response disclosure.');
})().catch(error=>{console.error(error);process.exitCode=1;});
