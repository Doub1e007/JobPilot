const xml=value=>value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');

export async function wordFile(text) {
  const {default:Zip}=await import('jszip');
  const archive=new Zip();
  archive.file('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  archive.file('_rels/.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  const body=text.split(/\r?\n/).map(line=>`<w:p><w:r><w:t xml:space="preserve">${xml(line)}</w:t></w:r></w:p>`).join('');
  archive.file('word/document.xml',`<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`);
  return archive.generateAsync({type:'blob',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
}

function printCopy(name,text) {
  const copy=window.open('','_blank');
  if (!copy) return false;
  copy.opener=null;
  copy.document.title=name;
  copy.document.body.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;font:11pt/1.6 sans-serif;margin:12mm';
  copy.document.body.textContent=text;
  copy.onafterprint=()=>copy.close();
  copy.print();
  return true;
}

export function tailor(job,selected,saveVersion) {
  const dialog=document.createElement('dialog');
  dialog.setAttribute('aria-label','定向简历');
  dialog.innerHTML=`<div class="line"><h2>定向简历</h2><button data-close>关闭</button></div>
    <p>按需勾选真实原句放在简历开头。可直接修改正文，不改原件。导出为纯文字排版，不保留原文件样式。</p>
    <section></section><p data-tips></p><label>版本名称<input maxlength="80" required></label>
    <label>正文（可编辑）<textarea rows="10" required></textarea></label>
    <details><summary>预览完整导出内容</summary><p class="longText"></p></details>
    <small>核实内容后再使用。另存会把这一版的全文以明文保存在本机，不会替换当前简历。</small>
    <div class="careerTools"><button data-docx>导出 Word</button><button data-print>打印 / 存为 PDF</button><button class="primary" data-save-version>另存并选用</button></div><output role="status"></output>`;
  const find=selector=>dialog.querySelector(selector);
  const name=find('input'),body=find('textarea'),status=find('output');
  name.value=`${job.company} · ${job.title}`.slice(0,80);
  body.value=selected.resume.text;
  const {related,gaps}=selected.experienceMatch;
  const suggestions=[...new Set(related.map(record=>record.line))].slice(0,5);
  for (const line of suggestions) {
    const row=document.createElement('label');
    row.className='tick';
    const include=document.createElement('input');
    include.type='checkbox';
    include.value=line;
    row.append(include,document.createTextNode(line));
    find('section').append(row);
  }
  const tips=[...gaps.map(gap=>`原文要求「${gap}」：如有经历，补充你负责的部分、规模和结果。`),
    selected.missing.length?`未找到 ${selected.missing.join('、')} 的证据，不要把岗位要求直接写成个人经历。`:'',
    related.some(item=>item.measured)?'':'如有真实数据，可以补充改动前后的耗时、规模或质量变化。'];
  find('[data-tips]').textContent=tips.filter(Boolean).join(' ');
  function content() {
    const lines=[...dialog.querySelectorAll('input:checked')].map(input=>input.value);
    return (lines.length?`相关经历摘要\n${lines.join('\n')}\n\n`:'')+body.value.trim();
  }
  dialog.oninput=()=>{find('details p').textContent=content();status.textContent='';};
  dialog.oninput();
  dialog.onclick=async event=>{
    const button=event.target.closest('button:not([data-close])');
    if (!button || !name.reportValidity() || !body.reportValidity()) return;
    if (!name.value.trim() || !body.value.trim()) {status.textContent='请填写名称与正文';return;}
    const text=content(),title=name.value.trim();
    try {
      if (button.hasAttribute('data-save-version')) {
        saveVersion({name:title,text,remember:true,reviews:{}});
        dialog.close();
      } else if (button.hasAttribute('data-print')) {
        if (!printCopy(title,text)) status.textContent='请允许打开打印窗口后重试。';
      } else {
        const link=document.createElement('a');
        link.download=title.replace(/[\\/:*?"<>|]/g,'-')+'.docx';
        link.href=URL.createObjectURL(await wordFile(text));
        link.click();
        setTimeout(()=>URL.revokeObjectURL(link.href),10000);
      }
    } catch (error) {status.textContent=error.name==='QuotaExceededError'?'本地空间不足，请先导出。':error.message;}
  };
  dialog.onclose=()=>dialog.remove();
  document.body.append(dialog);
  dialog.showModal();
}
