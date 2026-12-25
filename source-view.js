import { loadPdf } from './engine.js';

const $=id=>document.getElementById(id);
const view=$('sourceView');
let generation=0,task,documentPdf,painting,pageIndex,zoom;

export function releaseSource() {
  generation++;
  painting?.cancel();
  task?.destroy();
  task=documentPdf=painting=null;
  view.replaceChildren();
  $('pdfTools').hidden=true;
  $('sourceNote').textContent='';
}

async function paint() {
  const current=++generation;
  painting?.cancel();
  $('pageCount').textContent=`${pageIndex} / ${documentPdf.numPages}`;
  $('prevPage').disabled=pageIndex===1;
  $('nextPage').disabled=pageIndex===documentPdf.numPages;
  scale(zoom);
  try {
    const page=await documentPdf.getPage(pageIndex);
    if (current!==generation) return;
    const {width,height}=page.getViewport({scale:1});
    const viewport=page.getViewport({scale:Math.min(2300/width,7000/height,Math.sqrt(7000000/(width*height)))});
    const canvas=document.createElement('canvas');
    canvas.width=Math.ceil(viewport.width);
    canvas.height=Math.ceil(viewport.height);
    canvas.style.width=`${zoom}%`;
    canvas.setAttribute('aria-label',`PDF 第 ${pageIndex} 页`);
    painting=page.render({canvas,viewport});
    await painting.promise;
    if (current!==generation) return;
    view.replaceChildren(canvas);
    view.scrollTo(0,0);
    page.cleanup();
  } catch {
    if (current===generation) view.textContent='此页无法显示，请尝试重新选择原文件。';
  }
}

$('prevPage').onclick=()=>{pageIndex--;paint();};
$('nextPage').onclick=()=>{pageIndex++;paint();};
function scale(value) {
  zoom=value;
  const canvas=view.querySelector('canvas');
  if (canvas) canvas.style.width=`${zoom}%`;
  $('zoomFit').textContent=`${zoom}%`;
  $('zoomOut').disabled=zoom<=75;
  $('zoomIn').disabled=zoom>=250;
}
$('zoomOut').onclick=()=>scale(zoom-25);
$('zoomIn').onclick=()=>scale(zoom+25);
$('zoomFit').onclick=()=>scale(100);

export async function showSource(file) {
  releaseSource();
  const current=generation;
  if (!file) {
    view.textContent='原文件未保存在浏览器中。选择原件即可对照，不会覆盖已校对的内容。';
    return;
  }
  $('sourceNote').textContent=file.name;
  view.textContent='正在加载原件…';
  try {
    if (/\.pdf$/i.test(file.name)||file.type==='application/pdf') {
      const loading=await loadPdf(await file.arrayBuffer());
      if (current!==generation) return loading.destroy();
      task=loading;
      const pdf=await task.promise;
      if (current!==generation) return;
      documentPdf=pdf;
      pageIndex=1;
      zoom=100;
      $('pdfTools').hidden=false;
      return paint();
    }
    const paper=document.createElement('div');
    paper.className='paper';
    if (/\.docx$/i.test(file.name)) {
      const {default:mammoth}=await import('mammoth/mammoth.browser.min.js');
      const result=await mammoth.convertToHtml({arrayBuffer:await file.arrayBuffer()},{convertImage:()=>[]});
      const template=document.createElement('template');
      template.innerHTML=result.value;
      for (const element of template.content.querySelectorAll('*')) {
        if (!/^(P|H[1-6]|BR|UL|OL|LI|TABLE|THEAD|TBODY|TR|TH|TD|STRONG|EM)$/.test(element.tagName)) element.replaceWith(...element.childNodes);
        else for (const attribute of [...element.attributes]) element.removeAttribute(attribute.name);
      }
      paper.append(template.content);
      if (current===generation) $('sourceNote').textContent=`${file.name} · DOCX 排版简化预览`;
    } else paper.textContent=await file.text();
    if (current===generation) view.replaceChildren(paper);
  } catch {
    if (current===generation) view.textContent='原件无法显示，请选择有效的文件。';
  }
}
