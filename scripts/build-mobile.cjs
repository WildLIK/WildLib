const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),mobile=path.join(root,'mobile'),desktop=path.join(root,'wildl_page_api');
const manifest=JSON.parse(fs.readFileSync(path.join(mobile,'manifest.json'),'utf8'));
const safari=process.argv.includes('--safari');
const output=path.join(root,'WildLib-Mobile-'+manifest.version+(safari?'-Safari':'-Orion'));
fs.mkdirSync(path.join(output,'icons'),{recursive:true});
if(safari){
  manifest.name='WildLib Safari Beta';
  fs.writeFileSync(path.join(output,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
  fs.writeFileSync(path.join(output,'mobile.js'),fs.readFileSync(path.join(mobile,'mobile.js'),'utf8').replace('Orion beta','Safari beta'));
}else for(const name of ['manifest.json','mobile.js'])fs.copyFileSync(path.join(mobile,name),path.join(output,name));
for(const name of ['page.js','export.js','icons/icon-48.png','icons/icon-128.png'])fs.copyFileSync(path.join(desktop,name),path.join(output,name));
console.log(output);
