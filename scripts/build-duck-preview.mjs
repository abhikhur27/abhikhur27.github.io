// Build a portable, network-free copy without adding a bundler to the site.
// node scripts/build-duck-preview.mjs <output.html>
import {readFile,writeFile,readdir} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=dirname(dirname(fileURLToPath(import.meta.url)));
if(!process.argv[2])throw new Error('Supply a destination HTML file.');
const dir=resolve(root,'duck'),imports={};
for(const file of (await readdir(dir)).filter(f=>f.endsWith('.js'))){
  const src=(await readFile(resolve(dir,file),'utf8')).replace(/from (['"])\.\/([\w.-]+)\1/g,"from 'pond/$2'");
  imports['pond/'+file]='data:text/javascript;base64,'+Buffer.from(src).toString('base64');
}
const icon=(await readFile(resolve(root,'favicon.svg'))).toString('base64');
const html=(await readFile(resolve(dir,'index.html'),'utf8')).replace('/favicon.svg','data:image/svg+xml;base64,'+icon)
  .replace('<script type="module" src="./main.js"></script>',
    '<script type="importmap">'+JSON.stringify({imports})+'</script>\n<script type="module">import "pond/main.js";</script>');
const output=resolve(process.argv[2]);if(output===resolve(dir,'index.html'))throw new Error('Do not overwrite the source route.');
await writeFile(output,html);
