import {assess,profileOf,recommendations,payRange} from './engine.js';

const questions=[
  [/Redis/,'缓存与数据库的写入先后顺序如何决定？如果其中一步失败，怎样发现并修复不一致？'],
  [/MySQL|SQL|PostgreSQL/,'一次慢查询如何从执行计划定位到索引或数据分布问题？怎样验证改动有效？'],
  [/Java\b|Spring/,'如果接口高峰期响应时间突然上升，你怎样区分线程阻塞、垃圾回收和下游延迟？'],
  [/Kafka|RabbitMQ/,'消费成功但确认失败时会发生什么？怎样设计幂等和重试边界？'],
  [/React|Vue|JavaScript/,'怎样定位页面交互卡顿？如何区分重复渲染、网络等待和主线程计算？'],
  [/测试|Selenium|Pytest|Playwright/,'关键流程不稳定时，如何区分产品缺陷、数据污染和用例本身的问题？'],
  [/Kubernetes|Docker|Linux/,'一次发布后错误率上升，你会先看什么指标？回滚条件是什么？'],
  [/Python|机器学习|PyTorch|数据分析/,'如何在数据或样本分布变化时验证结果仍可信？请说明指标与对照。'],
  [/C\+\+|Rust|Go\b/,'服务内存持续上涨时，你会怎样复现、定位并验证修复？']
];

export function promptsFor(job,resume,prefs) {
  const result=assess(job,profileOf(resume.text,resume),prefs);
  const {related,gaps}=result.experienceMatch;
  const terms=[...result.hits,...result.missing].join('、');
  const prompts=[`用一分钟说明你为什么适合${job.company}的${job.title}。哪些是实际职责，哪些只是了解？`];
  for (const item of related.slice(0,2)) prompts.push(`围绕「${item.line.slice(0,130)}」，你做了哪些关键决定？备选方案、结果和证据分别是什么？`);
  for (const gap of gaps.slice(0,2)) prompts.push(`岗位提到「${gap}」。你能提供什么直接或相近经历？没有做过的部分如何说明？`);
  for (const [pattern,question] of questions) if (pattern.test(terms)) prompts.push(question);
  if (result.missing.length) prompts.push(`谈谈你对${result.missing.slice(0,3).join('、')}的了解，以及尚需补足的部分。`);
  prompts.push('你想怎样了解团队当前最需要解决的问题、考核标准和入职前三个月的工作？');
  return prompts;
}

export function mountPractice(host,job,resume,prefs,save) {
  const prompts=promptsFor(job,resume,prefs);
  const records=[...(job.practice||[])];
  let index=0;
  host.innerHTML=`<details><summary>面试准备与复盘</summary><p></p><p>本地练习题，不代表企业真题。保存后题目（可能含简历原句）、回答和复习点将以明文存到本机并纳入备份。</p>
    <label>练习题 / 改为实际面试题<textarea rows="3" data-question></textarea></label>
    <label>我的回答与复盘<textarea rows="4" data-answer placeholder="背景、任务、个人行动、结果与待改进点"></textarea></label>
    <label>还需复习的知识点<input data-weak maxlength="60" placeholder="例如 缓存一致性"></label>
    <div class="careerTools"><button data-prev>上一题</button><button data-next>下一题</button><button data-practice-save>保存复盘</button></div>
    <output role="status"></output><section></section></details>`;
  const find=selector=>host.querySelector(selector);
  const question=find('[data-question]'),answer=find('[data-answer]'),weak=find('[data-weak]');
  const drafts=prompts.map(prompt=>({question:prompt,answer:'',weak:''}));
  const read=()=>({question:question.value.trim(),answer:answer.value.trim(),weak:weak.value.trim()});
  function display(next) {
    if (question.value) drafts[index]=read();
    index=next;
    question.value=drafts[index].question;
    answer.value=drafts[index].answer;
    weak.value=drafts[index].weak;
    find('p').textContent=`${resume.name||'未选简历'} · ${index+1}/${prompts.length}`;
    find('[data-prev]').disabled=!index;
    find('[data-next]').disabled=index===prompts.length-1;
    find('output').textContent='';
  }
  function history() {
    find('section').replaceChildren(...records.slice().reverse().map(item=>{
      const entry=document.createElement('p');
      entry.className='longText';
      entry.textContent=`${new Date(item.at).toLocaleDateString('zh-CN')} · ${item.question}\n${item.answer}${item.weak?'\n复习：'+item.weak:''}`;
      return entry;
    }));
  }
  find('[data-prev]').onclick=()=>display(index-1);
  find('[data-next]').onclick=()=>display(index+1);
  find('[data-practice-save]').onclick=()=>{
    const item=read();
    if (!item.question || !(item.answer || item.weak)) {find('output').textContent='请填写题目和回答或复习点';return;}
    const next=[...records,{...item,at:Date.now()}];
    if (!save({practice:next})) {find('output').textContent='未保存，请检查岗位或本机存储';return;}
    records.push(next.at(-1));
    answer.value=weak.value='';
    history();
    find('output').textContent='已保存，可在投递追踪查看待复习知识点';
  };
  display(0);
  history();
}

const reached=(job,stage)=>job.stage===stage || job.history?.some(entry=>entry.label===stage);
export function progressBreakdown(jobs) {
  const applied=jobs.filter(job=>job.appliedAt || reached(job,'已投递'));
  const dimensions=[['渠道',job=>job.source],['简历版本',job=>job.resumeName],['城市',job=>job.city],['职位名称',job=>job.title],
    ['投递时匹配',job=>recommendations[job.appliedGroup]],['月薪下限',job=>{
      const range=payRange(job.pay);
      if (range) return range[0]<15?'15K 以下':range[0]<25?'15–不足 25K':'25K 及以上';
    }]];
  return dimensions.map(([name,key])=>{
    const rows=[...Map.groupBy(applied,job=>key(job)||'未记录')].map(([label,items])=>{
      const interviews=items.filter(job=>reached(job,'面试中')).length;
      const contacts=items.filter(job=>reached(job,'已沟通')).length;
      return {label,count:items.length,contacts,interviews,rate:interviews/items.length};
    }).sort((left,right)=>right.count-left.count);
    const sufficient=rows.filter(row=>row.count>=10 && row.label!=='未记录').sort((left,right)=>right.rate-left.rate);
    const best=sufficient[0],other=sufficient.at(-1);
    const tip=sufficient.length<2?'至少两组各有 10 条投递记录后再比较，当前不作推荐。':best.rate-other.rate>=.1?`「${best.label}」记录的面试比例较高。下轮可优先小范围验证，同时对照薪资、时间和岗位要求。`:'组间面试比例相近，建议先复盘未推进的原因。';
    return {name,rows,tip};
  });
}

export function reviewSummary(list,escape) {
  const groups=progressBreakdown(list);
  const weak=list.flatMap(job=>job.practice||[]).map(item=>item.weak).filter(Boolean);
  const reasons=list.filter(job=>job.stage==='已结束' && job.endReason).map(job=>job.endReason);
  const tally=values=>[...Map.groupBy(values,value=>value)].sort((left,right)=>right[1].length-left[1].length).map(([label,items])=>`${escape(label)} × ${items.length}`).join('、');
  if (!groups[0].rows.length && !weak.length && !reasons.length) return '';
  return `<section class="careerBox card"><h3>投递复盘</h3>
    ${weak.length?`<p>待复习：${tally(weak)}</p>`:''}${reasons.length?`<p>结束原因：${tally(reasons)}</p>`:''}
    ${groups[0].rows.length?'<p>仅统计明确记录过已投递的岗位，每岗计一次。沟通与面试分别按实际记录统计。未更新不代表被拒，比例不代表录用概率。</p>':''}
    ${groups.filter(group=>group.rows.length).map(group=>`<details><summary>按${group.name}查看</summary>${group.rows.map(row=>`<p>${escape(row.label)} · 投递 ${row.count} · 沟通 ${row.contacts} · 面试 ${row.interviews}（${Math.round(row.rate*100)}%）</p>`).join('')}<p>${escape(group.tip)}</p></details>`).join('')}</section>`;
}

export function annualPay(terms) {
  const monthly=Number(terms?.monthly),months=Number(terms?.months);
  return monthly>0 && months>0?Number((monthly*months).toFixed(2)):null;
}
