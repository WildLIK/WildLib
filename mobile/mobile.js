// Foreground-only mobile UI. No extension background, offscreen, or download APIs.
(() => {
  'use strict';
  if (window.top !== window || window.__wildlibMobileMounted) return;
  window.__wildlibMobileMounted = true;
  const MAX_BYTES = 48 * 1024 * 1024;
  const MAX_IMAGE = 8 * 1024 * 1024;
  const host = location.hostname.toLowerCase();
  const isDomain = domain => host === domain || host.endsWith('.'+domain);
  const manga = ['mangalib.org','mangalib.me'].some(isDomain);
  if (!manga && !['ranobelib.me','ranobelib.org','novelslib.me'].some(isDomain)) return;
  const site = manga ? {id:1,kind:'manga',name:'MangaLib'} : {id:3,kind:'novel',name:'RanobeLib'};
  const maxChapters = manga ? 3 : 50;
  const route = () => location.pathname.split('/').find(segment => /^\d+--[\w-]+$/.test(segment)) || '';
  let slug = route(), active = null, fileUrl = '', fileName = '', currentTitle = '', count = 0, selection = [], file = null;
  const root = document.createElement('div');
  root.style.cssText = 'all:initial;position:fixed;right:12px;bottom:calc(18px + env(safe-area-inset-bottom, 0px));z-index:2147483647;';
  const shadow = root.attachShadow({mode:'closed'});
  const style = document.createElement('style');
  style.textContent = `
    :host{font:15px system-ui,sans-serif;color:#eef6ff;color-scheme:dark}
    *{box-sizing:border-box} button,select,input{font:inherit;color:inherit}
    button,a{touch-action:manipulation}
    button{min-height:44px;background:#1a3b54;border:1px solid #477d9a;border-radius:12px;padding:8px 14px}
    button:disabled{opacity:.5} .launch{background:#12354c;box-shadow:0 3px 20px #0008;font-weight:700}
    .panel{width:min(360px,calc(100vw - 24px));max-height:70vh;max-height:70dvh;overflow:auto;background:#111e32;border:1px solid #466a88;border-radius:18px;padding:16px;box-shadow:0 8px 40px #000a}
    [hidden]{display:none!important}.head,.row{display:flex;align-items:center;gap:8px}.head{justify-content:space-between}
    h2{font-size:18px;margin:0} p{margin:10px 0;overflow-wrap:anywhere;line-height:1.4}
    label{display:block;font-size:13px;color:#c3d8e7;margin:10px 0 4px}
    select,input{width:100%;min-height:44px;background:#0d1728;border:1px solid #536e87;border-radius:8px;padding:8px;font-size:16px}
    .row>*{flex:1;min-width:0}.status{white-space:pre-wrap;font-size:14px}.hint{font-size:12px;color:#b5c8dc}
    a{display:block;text-align:center;padding:12px;background:#166549;color:white;border-radius:10px;text-decoration:none;font-weight:600;min-height:44px}
    progress{width:100%;height:12px;accent-color:#6be1d2}
  `;
  const box = document.createElement('div');
  // Static trusted markup only; API-provided values use textContent.
  box.innerHTML = `<button class="launch" id="launch">WildLib</button><section class="panel" id="panel" hidden>
  <div class="head"><h2>WildLib Mobile</h2><button id="close" aria-label="Свернуть">×</button></div>
  <p class="hint">Orion beta · ${manga?'Манга · CBZ':'Ранобэ · EPUB / TXT'}</p>
  <p id="title">Откройте тайтл</p><p id="count" class="hint"></p>
  <button id="scan">Обновить список глав</button>
  <label for="branch">Переводчик</label><select id="branch"><option value="">Любой перевод</option></select>
  <div class="row"><div><label for="from">С главы</label><input id="from" type="number" min="0" step="any" value="1"></div>
  <div><label for="to">По главу</label><input id="to" type="number" min="0" step="any" value="${manga?1:10}"></div></div>
  <label for="format">Формат</label><select id="format">${manga?'<option value="cbz">CBZ</option>':'<option value="epub">EPUB</option><option value="txt">TXT</option>'}</select>
  <p class="hint">До ${maxChapters} глав и 48 МиБ за раз. Не закрывайте вкладку. Доступ только к открытым главам.</p>
  <div class="row"><button id="start" disabled>Скачать</button><button id="stop" disabled>Стоп</button></div>
  <p class="status" id="status" role="status" aria-live="polite">Готово к поиску.</p><progress id="progress" value="0" max="1"></progress>
  <a id="save" hidden>Сохранить файл</a></section>`;
  shadow.append(style,box);
  const $ = id => shadow.getElementById(id);
  const status = text => { $('status').textContent = String(text); };
  const updateControls = () => {
    $('launch').hidden = !slug || !$('panel').hidden;
    $('scan').disabled = !!active || !slug;
    $('start').disabled = !!active || !slug || !count;
    $('stop').disabled = !active;
    for (const id of ['branch','from','to','format']) $(id).disabled = !!active;
  };
  function clearFile() {
    if (fileUrl) URL.revokeObjectURL(fileUrl);
    fileUrl = '';fileName='';file=null;$('save').hidden=true;$('save').removeAttribute('href');
  }
  function showFile(blob,name) {
    clearFile();file=blob;fileName=name;
    fileUrl=URL.createObjectURL(blob);
    $('save').href=fileUrl;$('save').download=fileName;$('save').hidden=false;
  }
  function cancel() {
    if (!active) return;
    const job=active;active=null;job.cancelled=true;job.handle?.stop();job.controller.abort();updateControls();
  }
  function reset(next) {
    cancel();clearFile();slug=next;currentTitle='';count=0;selection=[];
    $('title').textContent='Откройте тайтл';$('count').textContent='';
    $('branch').replaceChildren(new Option('Любой перевод',''));
    $('from').value='1';$('to').value=manga?'1':'10';
    $('progress').value=0;$('panel').hidden=true;status('Готово к поиску.');updateControls();
  }
  function updateTitle(msg) {
    currentTitle=msg.title;count=msg.chapterCount;selection=msg.branches||[];
    $('title').textContent=currentTitle;
    $('count').textContent=count+' глав в списке';
    const selected=$('branch').value;
    $('branch').replaceChildren(new Option('Любой перевод · '+count,''),
      ...selection.map(item=>new Option(item.name+' · '+item.count,item.id)));
    if (selection.some(item=>item.id===selected)) $('branch').value=selected;
  }
  function allowedImage(value) {
    const url=new URL(value);
    if (url.protocol!=='https:' || url.username || url.password || url.port ||
        !['cdnlibs.org','cdnrulib.link','imglib.info'].some(d=>url.hostname===d||url.hostname.endsWith('.'+d))) {
      throw new Error('Неподдерживаемый CDN изображений.');
    }
    return url.href;
  }
  function extension(bytes) {
    if (bytes[0]===255&&bytes[1]===216&&bytes[2]===255) return 'jpg';
    if (bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71) return 'png';
    const tag=String.fromCharCode(...bytes.slice(0,12));
    if (tag.startsWith('GIF87a')||tag.startsWith('GIF89a')) return 'gif';
    if (tag.startsWith('RIFF')&&tag.slice(8)==='WEBP') return 'webp';
    if (tag.slice(4,8)==='ftyp'&&['avif','avis'].includes(tag.slice(8,12))) return 'avif';
    throw new Error('CDN вернул файл, не являющийся изображением.');
  }
  async function readImage(page,job) {
    const limit=Math.min(MAX_IMAGE,MAX_BYTES-job.bytes);
    if (limit<=0) throw new Error('Достигнут лимит памяти. Уменьшите диапазон.');
    const url=allowedImage(page.urls[0]);
    const controller=new AbortController();
    const abort=()=>controller.abort();
    job.controller.signal.addEventListener('abort',abort,{once:true});
    if(job.controller.signal.aborted) abort();
    const timer=setTimeout(abort,25000);
    let response, reader;
    try {
      response=await fetch(url,{credentials:'omit',signal:controller.signal,redirect:'error'});
      if (!response.ok) throw new Error('CDN: HTTP '+response.status+'. Проверьте доступность страницы на сайте.');
      if(Number(response.headers.get('Content-Length'))>limit)throw new Error('Страница превышает лимит памяти.');
      if(!response.body?.getReader)throw new Error('Браузер не поддерживает потоковое чтение изображений.');
      reader=response.body.getReader();
      const parts=[];let total=0;
      for(;;){const part=await reader.read();if(part.done)break;total+=part.value.byteLength;if(total>limit)throw new Error('Достигнут лимит памяти. Уменьшите диапазон.');parts.push(part.value);}
      const bytes=new Uint8Array(total);let offset=0;
      for(const part of parts){bytes.set(part,offset);offset+=part.length;}
      const ext=extension(bytes);job.bytes+=bytes.length;return {bytes,ext};
    } finally {clearTimeout(timer);job.controller.signal.removeEventListener('abort',abort);if(reader)await reader.cancel().catch(()=>{});else if(response?.body)await response.body.cancel().catch(()=>{});}
  }
  async function chapter(index,entry,job) {
    if (active!==job || job.cancelled) throw new Error('Остановлено');
    if (manga) {
      const pages=[];
      for (let i=0;i<entry.pages.length;i++) {
        if (active!==job) throw new Error('Остановлено');
        status('Глава '+entry.number+' · страница '+(i+1)+'/'+entry.pages.length);
        const image=await readImage(entry.pages[i],job);
        pages.push({name:String(index+1).padStart(3,'0')+'/'+String(i+1).padStart(4,'0')+'.'+image.ext,data:image.bytes});
      }
      job.chapters.set(index,pages);
    } else {
      const bytes=new TextEncoder().encode(entry.text).length+new TextEncoder().encode(entry.html).length;
      if(job.bytes+bytes>MAX_BYTES)throw new Error('Достигнут лимит памяти. Уменьшите диапазон.');
      job.bytes+=bytes;job.chapters.set(index,entry);
    }
  }
  async function finalize(job,msg,partial=false) {
    if(active!==job)return;
    const entries=[...job.chapters.entries()].sort((a,b)=>a[0]-b[0]).map(x=>x[1]);
    if(!entries.length){active=null;updateControls();status('Нет скачанных глав.');return;}
    status('Собираю файл…');
    try {
      const format=job.format;
      let blob;
      if(manga)blob=zip(entries.flat(),'application/zip');
      else if(format==='txt')blob=new Blob([entries.map(c=>'Том '+c.volume+' Глава '+c.number+(c.name?' — '+c.name:'')+'\n\n'+c.text).join('\n\n')],{type:'text/plain;charset=utf-8'});
      else blob=await makeEpub(job.title,entries);
      if(active!==job)return;
      showFile(blob,safe(job.title)+' '+job.from+'–'+job.to+(partial?' (часть)':'')+'.'+format);
      status((partial?'Подготовлена доступная часть. ':'Файл подготовлен. ')+entries.length+' глав. Нажмите «Сохранить файл».'+(msg?.skipped?.length?' Пропущено: '+msg.skipped.length+'.':''));
    }catch(error){if(active===job)status('Ошибка сборки: '+error.message);}
    finally{if(active===job){active=null;updateControls();}}
  }
  function run(inspect) {
    if(active||!slug)return;
    if(!inspect) {
      const from=$('from').value,to=$('to').value;
      if(!from||!to||!Number.isFinite(Number(from))||!Number.isFinite(Number(to))||Number(from)<0||Number(to)<Number(from)){status('Укажите корректный диапазон.');return;}
    }
    clearFile();
    const job={controller:new AbortController(),chapters:new Map(),bytes:0,format:$('format').value,from:$('from').value,to:$('to').value,title:currentTitle,cancelled:false};
    active=job;updateControls();$('progress').value=0;$('progress').max=1;
    status(inspect?'Получаю список глав…':'Начинаю загрузку…');
    const onMessage=msg=>{
      if(active!==job||job.cancelled)return;
      if(msg.type==='preview'){
        updateTitle(msg);active=null;updateControls();status('Готово. Выберите главы.');
      }else if(msg.type==='meta'){
        job.title=msg.title;$('progress').max=Math.max(1,msg.total);
      }else if(msg.type==='progress'){
        status(msg.status);if(Number.isFinite(msg.done))$('progress').value=msg.done;
      }else if(msg.type==='skipped'){status(msg.status);}
      else if(msg.type==='done'){void finalize(job,msg);}
      else if(msg.type==='error'){
        if(job.chapters.size){const reason=msg.text;void finalize(job,null,true).then(()=>{if(!active&&file)status(reason+'\n'+$('status').textContent);});}
        else {active=null;updateControls();status('Ошибка: '+msg.text);}
      }
    };
    try{
      job.handle=pageDownloader('mobile-'+Date.now(),{site,inspect,forceRefresh:inspect,apiRate:30,concurrency:1,maxChapters,
        branchId:$('branch').value,from:job.from,to:job.to,format:job.format,imageMode:'original',imageFormat:'original'},
        {onMessage,onChapter:(index,entry)=>chapter(index,entry,job)});
    }catch(error){cancel();status('Ошибка запуска: '+error.message);}
  }
  $('launch').onclick=()=>{$('panel').hidden=false;updateControls();if(!count&&!active)run(true);};
  $('close').onclick=()=>{$('panel').hidden=true;updateControls();};
  $('scan').onclick=()=>run(true);
  $('start').onclick=()=>run(false);
  $('stop').onclick=()=>{const job=active;if(!job)return;cancel();if(job.chapters.size){active=job;updateControls();void finalize(job,null,true);}else status('Остановлено.');};
  $('save').onclick=()=>{status('Файл передан браузеру. Проверьте «Загрузки» или меню сохранения.');};
  (document.body||document.documentElement).append(root);
  updateControls();
  let timer;
  const watch=()=>{clearInterval(timer);timer=setInterval(()=>{const next=route();if(next!==slug)reset(next);},500);};
  watch();
  addEventListener('pagehide',()=>{cancel();clearFile();clearInterval(timer);status('Готово к поиску.');});
  addEventListener('pageshow',event=>{if(event.persisted){reset(route());watch();}});
})();
