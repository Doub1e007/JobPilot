import { icon } from './visuals.js';
import { companyPicker } from './company-picker.js';

const byId=id=>document.getElementById(id);
const roles={
  常用:'后端 前端 全栈 Java Python 测试开发 自动化测试 运维 SRE 数据分析 算法工程师 AI应用',
  开发:'后端 前端 全栈 平台研发 Java Go Golang Python C++ C# .NET PHP Rust Node.js Vue React Android iOS Flutter 嵌入式 客户端 小程序 游戏开发 架构师',
  测试:'测试工程师 测试开发 测开 功能测试 自动化测试 接口测试 性能测试 软件测试 硬件测试 安全测试 质量保障 QA',
  运维与安全:'运维 SRE DevOps 云原生 云计算 Kubernetes 容器 平台工程 系统工程师 网络工程师 DBA 信息安全 网络安全 安全运营',
  数据与AI:'数据分析 数据开发 数据工程师 大数据 数仓 数据治理 数据科学 BI 算法工程师 机器学习 深度学习 NLP 计算机视觉 推荐算法 搜索算法 大模型 AI应用 智能体 RAG',
  其他:'技术支持 实施工程师 解决方案 售前工程师 技术经理 研发经理 项目经理 产品经理 技术总监 技术负责人'
};
const benefits='双休 五险一金 六险一金 弹性工作 远程办公 不加班 带薪年假 年终奖 股票期权 餐补 交通补贴 住房补贴 国企 央企 外企 上市公司 自研 直签';
const split=value=>value.split(/[,，、;；\n]+/).map(item=>item.trim()).filter(Boolean);
const salarySteps=[3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,22,24,25,28,30,32,35,38,40,45,50,55,60,70,80,90,100];
const money=value=>`${Math.round(value*1000).toLocaleString('zh-CN')} 元`;

function button(text,action) {
  const control=document.createElement('button');
  control.type='button';
  control.textContent=text;
  control.onclick=action;
  return control;
}

function tagPicker(id,placeholder,groups={}) {
  const root=byId(id);
  const selected=new Map();
  const key=value=>value.toLowerCase();
  const groupNames=Object.keys(groups);
  root.innerHTML=`<div class="pickedTags" aria-live="polite"></div><div class="tagGroups"></div><div class="tagChoices"></div>
    <div class="newTag">${icon('plus')}<input autocomplete="off"><button type="button">添加</button></div>`;
  const [picked,tabs,choices,entry]=root.children;
  const input=entry.querySelector('input');
  const add=entry.querySelector('button');
  input.placeholder=placeholder;
  input.setAttribute('aria-label',placeholder);
  function paint() {
    picked.replaceChildren();
    for (const [token,value] of selected) {
      const remove=button(`${value} ×`,()=>{selected.delete(token);paint();});
      remove.setAttribute('aria-label',`移除 ${value}`);
      picked.append(remove);
    }
    for (const option of choices.children) option.setAttribute('aria-pressed',selected.has(key(option.textContent)));
  }
  function showGroup(name) {
    for (const tab of tabs.children) tab.setAttribute('aria-pressed',tab.textContent===name);
    choices.replaceChildren();
    for (const value of groups[name].split(' ')) {
      choices.append(button(value,()=>{
        const token=key(value);
        if (!selected.delete(token)) selected.set(token,value);
        paint();
      }));
    }
    paint();
  }
  if (groupNames.length>1) for (const name of groupNames) tabs.append(button(name,()=>showGroup(name)));
  function insert(value) {
    for (const item of split(value)) if (!selected.has(key(item))) selected.set(key(item),item);
    input.value='';
    add.disabled=true;
    paint();
  }
  add.onclick=()=>{insert(input.value);input.focus();};
  input.oninput=event=>{
    add.disabled=!split(input.value).length;
    if (!event.isComposing && /[,，、;；]/.test(input.value)) insert(input.value);
  };
  input.onpaste=event=>{
    const text=event.clipboardData.getData('text');
    if (!/[,，、;；\n]/.test(text)) return;
    event.preventDefault();
    insert(`${input.value},${text}`);
  };
  input.onkeydown=event=>{
    if (event.isComposing || event.key!=='Enter') return;
    event.preventDefault();
    insert(input.value);
  };
  return {
    add:insert,
    reset(value) {
      selected.clear();
      if (groupNames.length) showGroup(groupNames[0]);
      insert(value||'');
    },
    read() {
      insert(input.value);
      return [...selected.values()].join('，');
    }
  };
}

function salaryField(id,update) {
  const field=byId(id),choice=byId(id+'Choice');
  choice.add(new Option('不限',''));
  for (const step of salarySteps) choice.add(new Option(`${step}K · ${money(step)}`,String(step)));
  choice.add(new Option('自定义月薪…','custom'));
  const box=document.createElement('div');
  box.className='salaryEntry';
  field.before(box);
  box.append(field,'K / 月');
  function sync() {
    const custom=choice.value==='custom';
    field.hidden=box.hidden=!custom;
    field.required=custom;
    if (!custom) field.value=choice.value;
  }
  choice.onchange=()=>{
    sync();
    if (!field.hidden) {field.focus();field.select();}
    update();
  };
  field.oninput=update;
  return value=>{
    field.value=value||'';
    choice.value=field.value && !salarySteps.includes(+field.value)?'custom':field.value;
    sync();
  };
}

export function setupPickers(getJobs) {
  const minimum=byId('minimum'),ideal=byId('ideal'),hint=byId('salaryHint');
  function refresh() {
    const conflict=ideal.value!=='' && +ideal.value<+minimum.value;
    hint.classList.toggle('invalid',conflict);
    hint.textContent=conflict?'理想月薪不能低于最低月薪，请调整。':
      [minimum.value && `最低 ${money(minimum.value)}`,ideal.value && `理想 ${money(ideal.value)}`].filter(Boolean).join(' · ') || '1K = 1,000 元。选择自定义可输入小数，如 12.5K。';
    byId('prefSections').firstElementChild.classList.toggle('invalid',conflict);
  }
  const setMinimum=salaryField('minimum',refresh),setIdeal=salaryField('ideal',refresh);
  const targets=tagPicker('targets','自定义岗位，回车添加',roles);
  const favor=tagPicker('favor','其他偏好，如西湖区',{福利:benefits});
  const blacklist=companyPicker(getJobs);
  return {
    suggest:word=>targets.add(word),
    open(values) {
      setMinimum(values.minimum);
      setIdeal(values.ideal);
      refresh();
      targets.reset(values.targets);
      favor.reset(values.favor);
      blacklist.reset(values.blacklist);
    },
    read() {
      if (!minimum.reportValidity() || !ideal.reportValidity()) return;
      return {minimum:minimum.value,ideal:ideal.value,targets:targets.read(),favor:favor.read(),blacklist:blacklist.read()};
    }
  };
}

function suggest(input,options) {
  const list=document.createElement('datalist');
  list.id=`suggest-${input.id||input.name}`;
  input.setAttribute('list',list.id);
  document.body.append(list);
  const populate=values=>list.replaceChildren(...[...new Set(values.filter(Boolean))].map(value=>new Option(value,value)));
  populate(options);
  return populate;
}

function decorate(input,name,placeholder) {
  const wrapper=document.createElement('span');
  wrapper.className='guidedField';
  wrapper.innerHTML=icon(name);
  input.before(wrapper);
  wrapper.append(input);
  if (placeholder) input.placeholder=placeholder;
}

export function initFields(getJobs) {
  const job=byId('jobForm').elements;
  decorate(job.company,'company','选择或填写公司名称');
  decorate(job.title,'work','选择或填写职位');
  decorate(job.city,'pin');
  decorate(job.pay,'salary','选择区间，或输入 18–25K');
  decorate(job.url,'link','粘贴招聘页面链接');
  decorate(byId('citySearch'),'search');
  decorate(byId('baseUrl'),'link');
  decorate(byId('model'),'sparkle');
  decorate(byId('key'),'lock');
  const companies=suggest(job.company,[]);
  const titles=suggest(job.title,[]);
  const jobTitles=['Java 后端工程师','前端开发工程师','Python 开发工程师','Go 开发工程师','全栈工程师','测试开发工程师','自动化测试工程师','运维工程师','SRE 工程师','数据分析师','大数据开发工程师','算法工程师','机器学习工程师','AI 应用开发工程师','嵌入式工程师'];
  byId('editor').addEventListener('beforetoggle',event=>{if (event.newState==='open') refreshJobs();});
  function refreshJobs() {
    companies(getJobs().map(item=>item.company));
    titles([...getJobs().map(item=>item.title),...jobTitles]);
  }
  refreshJobs();
  suggest(job.pay,['面议','3–5K','5–8K','6–10K','8–12K','10–15K','12–18K','15–20K','15–25K','18–25K','20–30K','25–35K','30–40K','35–50K','40–60K','50–80K','60–100K']);
  suggest(byId('experience'),Array.from({length:31},(_,index)=>String(index)));
  suggest(byId('age'),Array.from({length:53},(_,index)=>String(index+18)));
  for (const area of document.querySelectorAll('textarea')) {
    const count=document.createElement('small');
    count.className='charCount';
    area.after(count);
    const update=()=>count.textContent=`${area.value.trim().length.toLocaleString()} 字`;
    area.addEventListener('input',update);
    area.addEventListener('focus',update);
    area.closest('dialog')?.addEventListener('toggle',update);
    update();
  }
  const key=byId('key');
  const reveal=button('显示',()=>{
    key.type=key.type==='password'?'text':'password';
    reveal.textContent=key.type==='password'?'显示':'隐藏';
  });
  reveal.className='revealKey';
  key.parentElement.parentElement.after(reveal);
  byId('apiDialog').addEventListener('close',()=>{key.type='password';reveal.textContent='显示';});
}
