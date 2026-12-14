const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),mobile=path.join(root,'mobile'),desktop=path.join(root,'wildl_page_api');
const manifest=JSON.parse(fs.readFileSync(path.join(mobile,'manifest.json'),'utf8'));
const output=path.join(root,'WildLib-Mobile-'+manifest.version+'-Orion');
fs.mkdirSync(path.join(output,'icons'),{recursive:true});
for(const name of ['manifest.json','mobile.js'])fs.copyFileSync(path.join(mobile,name),path.join(output,name));
for(const name of ['page.js','export.js','icons/icon-48.png','icons/icon-128.png'])fs.copyFileSync(path.join(desktop,name),path.join(output,name));
console.log(output);
