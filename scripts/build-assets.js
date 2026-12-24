import {mkdir,cp,readdir,stat,rm} from 'node:fs/promises';
import {join} from 'node:path';
const output='public/vendor';await rm(output,{recursive:true,force:true});await mkdir(output,{recursive:true});
async function copy(src,dst){await mkdir(join(output,dst,'..'),{recursive:true});await cp(src,join(output,dst),{recursive:true});}
const pdf='node_modules/pdfjs-dist';for(const f of ['pdf.mjs','pdf.worker.mjs'])await copy(`${pdf}/legacy/build/${f}`,`pdf/${f}`);
for(const f of ['cmaps','standard_fonts','wasm'])await copy(`${pdf}/${f}`,`pdf/${f}`);
await copy(`${pdf}/LICENSE`,'pdf/LICENSE');
for(const f of ['tesseract.min.js','worker.min.js'])await copy(`node_modules/tesseract.js/dist/${f}`,`ocr/${f}`);
await copy('node_modules/tesseract.js/LICENSE.md','ocr/LICENSE.md').catch(()=>copy('node_modules/tesseract.js/LICENSE','ocr/LICENSE'));
const core='node_modules/tesseract.js-core';for(const f of await readdir(core)){if(/\.wasm(?:\.js)?$/.test(f)||/^LICENSE/.test(f))await copy(`${core}/${f}`,`ocr/core/${f}`)}
await copy('node_modules/@tesseract.js-data/fra/4.0.0_best_int/fra.traineddata.gz','ocr/lang/fra.traineddata.gz');
async function check(p){for(const f of await readdir(p)){const path=join(p,f),s=await stat(path);if(s.isDirectory())await check(path);else if(s.size>25*1024*1024)throw Error('Asset trop volumineux : '+path)}}await check(output);console.log('Librairies OCR/PDF locales prêtes.');
