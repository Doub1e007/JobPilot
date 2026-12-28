import { createApi } from './local-api.js';
import { cpSync, createReadStream } from 'node:fs';
import { join } from 'node:path';

function register(server) {
  server.middlewares.use('/jobpilot-api', createApi(server.httpServer));
}

const resources = new Map([
  ...['ch_PP-OCRv4_det_infer.onnx','ch_PP-OCRv4_rec_infer.onnx','ppocr_keys_v1.txt'].map(name=>[name,`node_modules/@gutenye/ocr-models/assets/${name}`]),
  ...['ort-wasm-simd-threaded.mjs','ort-wasm-simd-threaded.wasm'].map(name=>[name,`node_modules/onnxruntime-web/dist/${name}`])
]);

export default {
  worker:{format:'es'},
  optimizeDeps:{include:['onnxruntime-web/wasm','jszip']},
  server: {host:'127.0.0.1'},
  preview: {host:'127.0.0.1'},
  plugins: [{name:'local-model-api', configureServer:register, configurePreviewServer:register}, {
    name:'pdf-resources',
    configureServer(server) {
      server.middlewares.use('/ocr', (request,response,next)=>{
        const name=request.url.slice(1);
        if (!resources.has(name)) return next();
        response.setHeader('Content-Type',name.endsWith('.mjs')?'text/javascript':name.endsWith('.wasm')?'application/wasm':'application/octet-stream');
        createReadStream(resources.get(name)).on('error',next).pipe(response);
      });
    },
    writeBundle({dir}) {
      for (const [name,path] of resources) cpSync(path,join(dir,'ocr',name));
      for (const folder of ['cmaps','standard_fonts','wasm']) {
        cpSync(join('node_modules/pdfjs-dist',folder),join(dir,'pdf-assets',folder),{recursive:true});
      }
    }
  }]
};
