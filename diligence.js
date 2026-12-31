import {companyKey} from './engine.js';

const signals=[
  ['核实收费和贷款',/培训贷|入职缴费|预交|先交|押金|保证金|付费培训|培训费|贷款培训|有偿内推/,/不收取|无需缴纳|免收|严禁收取|不收|无押金/],
  ['核实合同及工作地点',/劳务派遣|外包|驻场|第三方签|第三方合同|人力资源公司签|外派/,/非外包|不是外包|无需驻场|不驻场|不涉及外包|对接外包供应商/],
  ['核实工时与休息',/大小周|单休|轮班|夜班|倒班|值班|长期出差|频繁出差|加班/,/不加班|无需加班|无需值班|不出差/]
];

export function signalsFor(job) {
  const lines=`${job.title}\n${job.jd}`.split(/[。；;，,\n]/).map(line=>line.trim());
  const evidence=[];
  for (const [label,positive,negative] of signals) {
    const line=lines.find(text=>positive.test(text) && !negative.test(text));
    if (line) {
      const index=Math.max(0,line.search(positive)-35);
      evidence.push({label,quote:line.slice(index,index+95)});
    }
  }
  return evidence;
}

export function employerClues(jobs) {
  const names=new Set();
  for (const job of jobs) {
    if (/(?:公司|企业|事务所)$/.test(job.company)) names.add(job.company);
    for (const match of job.jd.matchAll(/(?:签约主体|用人单位|签订劳动合同的公司|招聘主体|公司全称|合同主体)\s*[:：为]\s*([\u4e00-\u9fffA-Za-z0-9（）()]{2,60}(?:有限公司|有限责任公司|事务所))/g)) names.add(match[1]);
  }
  return [...names];
}

export function employerNotes(entry) {
  if (!entry) return [];
  const alerts=[];
  if (entry.at && Date.now()-entry.at>30*86400000) alerts.push('核查记录已超过 30 天，建议在投递或签约前重新确认');
  if (entry.contract && entry.insurer && companyKey(entry.contract)!==companyKey(entry.insurer)) alerts.push('签约与参保名称不同，请核实关系');
  if (entry.legalName && entry.contract && companyKey(entry.legalName)!==companyKey(entry.contract)) alerts.push('工商记录与合同主体不同，请核实实际雇主');
  if (entry.findings) alerts.push(`个人核查线索：${entry.findings}`);
  return alerts;
}

export function companyMatches(rows,value) {
  const key=companyKey(value);
  if (key.length<2) return [];
  return rows.filter(row=>companyKey(row.name).includes(key) || row.code===key)
    .sort((left,right)=>Number(companyKey(right.name)===key)-Number(companyKey(left.name)===key)).slice(0,20);
}

export function initDiligence() {
  for (const button of document.querySelectorAll('[data-questions]')) button.onclick=async()=>{
    const card=button.closest('section');
    const text=card.querySelector('[data-checklist]').textContent;
    try {await navigator.clipboard.writeText(text);button.textContent='已复制核查问题';}
    catch {button.textContent='请展开问题并手动复制';}
  };
  const input=document.getElementById('issuer');
  const output=document.getElementById('issuerResults');
  const find=document.getElementById('issuerSearch');
  let fetched;
  async function search() {
    if (companyKey(input.value).length<2) {output.textContent='请输入至少两个字或完整股票代码。';return;}
    find.disabled=true;
    output.textContent='正在读取公开名录…';
    try {
      if (!fetched || fetched.partial || Date.now()-fetched.at>21600000) {
        const response=await fetch('/jobpilot-api/companies',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(24000)});
        fetched=await response.json();
        if (!response.ok || !fetched.rows?.length) throw Error();
      }
      const matches=companyMatches(fetched.rows,input.value);
      output.textContent=`巨潮资讯 · ${new Date(fetched.at).toLocaleString('zh-CN')} 读取${fetched.partial?'（部分市场不可用）':''}。${matches.length?'简称候选不代表签约主体，请核对年报与公告。':'无匹配简称，不代表公司不存在或存在风险。'}`;
      for (const row of matches) {
        const link=document.createElement('a');
        link.textContent=`${row.name} · ${row.market} ${row.code} · 公告 ↗`;
        link.href=`https://www.cninfo.com.cn/new/disclosure/stock?stockCode=${encodeURIComponent(row.code)}&orgId=${encodeURIComponent(row.org)}`;
        link.target='_blank';
        link.rel='noreferrer';
        output.append(document.createElement('br'),link);
      }
    } catch {fetched=null;output.textContent='名录暂不可用，请稍后重试。';}
    finally {find.disabled=false;}
  }
  find.onclick=search;
  input.onkeydown=event=>{if (event.key==='Enter' && !event.isComposing && !find.disabled) search();};
  for (const button of document.querySelectorAll('[data-issuer]')) button.onclick=()=>{
    input.value=button.dataset.issuer;
    input.focus();
    search();
  };
}
