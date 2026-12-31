import { skills, extract, assess, profileOf, parsePosting, recommendations, feedbackFor } from './engine.js';
import { preferences, initPreferences } from './preferences.js';
import { initApi, attachAnalysis } from './api.js';
import { icon, logo } from './visuals.js';
import { mountRing, ringOverview } from './job-ring.js';
import { showSource, releaseSource } from './source-view.js';
import { initFields } from './fields.js';
import { formatResume, sectionName } from './resume-layout.js';
import { initCollector } from './collector.js';
import { jobLink, sourceSnapshot, previewPostings } from './collect-jobs.js';
import { sources } from './job-sources.js';
import { signalsFor, initDiligence, employerClues, employerNotes } from './diligence.js';
import { tailor } from './tailoring.js';
import { mountPractice, reviewSummary, annualPay } from './coaching.js';
import { applicationOptions, relatedApplications } from './applications.js';
import { recruiting, original, evidenceFor, recordStage, agenda, calendar } from './career.js';
import { ask, downloadBackup, replaceData, readBackup } from './personal-data.js';
import { availability } from './availability.js';

const $ = id => document.getElementById(id);
const esc = value => String(value ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const tags = values => values.map(value => `<span>${esc(value)}</span>`).join('');
const sampleResume = '使用 Java、Spring Boot、MySQL 和 Redis 开发微服务。使用 Python 和 Pytest 编写接口测试，熟悉 Docker 和 Linux。';
const samples = [
  ['Java 后端工程师','栖木科技','杭州','20–32K','BOSS直聘','参与交易系统和订单服务的设计与开发，负责慢查询优化。熟悉 Java、Spring Boot、MySQL、Redis 和微服务。'],
  ['测试开发工程师','橙屿网络','上海','18–28K','猎聘','搭建自动化测试平台，使用 Python 和 Pytest 完成接口测试，对接 Jenkins。'],
  ['平台研发工程师','云序软件','杭州','22–35K','企业官网','开发内部交付平台，要求掌握 Java、Docker、Linux、MySQL，有 Kubernetes 使用经验优先。'],
  ['运维工程师 · SRE','杉海数据','上海','18–30K','企业官网','维护 Linux、Docker 集群，使用 Python 编写脚本，建设 Prometheus 和 Grafana 监控。'],
  ['前端开发工程师','晴川智能','深圳','16–26K','BOSS直聘','使用 TypeScript、Vue、CSS 开发数据看板。']
].map(([title,company,city,pay,source,jd], index) => ({title,company,city,pay,source,jd,id:`demo${index}`,demo:true,addedAt:Date.now()-index*86400000}));

const stages = ['待确认','待手动投递','已投递','已沟通','面试中','已结束'];
const stageActions = {pending:'待确认',prepared:'待手动投递',applied:'已投递',contacted:'已沟通',interview:'面试中'};
const navItems = [['home','工作台','grid'],['discover','岗位发现','search'],['tracking','投递追踪','send'],['companies','企业调查','company'],['library','简历中心','file']];
const readJobs = () => JSON.parse(localStorage.getItem('positions') || '[]');
let jobs = readJobs();
let personal = JSON.parse(localStorage.getItem('jobpilot.profile') || 'null') || {text:'', reviews:{}};
const example = {text:sampleResume,name:'示例简历',reviews:{}};
let demo = false;
let route = 'home';
let savedOnly = false;
let trackFilter = '';
let editingId;
const currentJobs = () => demo ? samples : jobs;
const currentResume = () => demo ? example : personal;
const currentPreferences = () => demo ? {cities:[],remote:false} : preferences;
const store = () => { if (!demo) localStorage.setItem('positions',JSON.stringify(jobs)); };
const active = job => job.stage && job.stage !== '已结束';
const byRank = (left,right) => left.group-right.group || right.rank-left.rank;
function evaluated(list=currentJobs(),resume=currentResume(),prefs=currentPreferences()) {
  const profile = profileOf(resume.text,resume);
  profile.votes=feedbackFor(currentJobs());
  return list.map(job => assess(job,profile,prefs));
}
const recommended = job => !job.blocked && !job.stage && job.group!==3;
function showToast(message,duration=4000) {
  $('toast').textContent = message;
  $('toast').hidden = false;
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => $('toast').hidden = true, duration);
}
function pendingVisits() {
  const host=$('returnVisits');
  const pending=demo?[]:jobs.filter(job=>job.pendingVisit);
  host.hidden=!pending.length;
  host.innerHTML=pending.length?`<h3>原页操作待确认 · ${pending.length}</h3><p>打开原页不等于已投递。请确认实际操作，未确认的记录会保留。</p>${pending.map(job=>`<div class="careerBox"><button data-job="${esc(job.id)}">${esc(job.company)} · ${esc(job.title)}</button><small>${new Date(job.pendingVisit.at).toLocaleString('zh-CN')} · 计划版本：${esc(job.pendingVisit.version||'未指定')}</small><div class="careerTools"><button data-visit="applied" data-id="${esc(job.id)}">已投递</button><button data-visit="no" data-id="${esc(job.id)}">尚未投递</button><button data-visit="closed" data-id="${esc(job.id)}">岗位停招</button></div></div>`).join('')}`:'';
}
async function verifyListing(job,closed) {
  const before=structuredClone(job);
  const next={...job,closedAt:closed?Date.now():undefined};
  if (!closed && availability(next).stop) return showToast('原文仍显示停招或截止，请先刷新或编辑原文，不能直接覆盖证据');
  if (!await ask(closed?'将标记停招并移出推荐，已有投递记录仍保留。可以再次核实恢复。':'请确认刚刚核对了招聘原页或收到招聘方明确回复。核实日期会记录在本机，7 天后提醒重查。',closed?'确认停招':'确认仍在招')) return false;
  if (!jobs.includes(job) || job.jd!==before.jd || job.closedAt!==before.closedAt) {showToast('岗位记录已变化，请重新打开后核实');return false;}
  Object.assign(job,next,{verifiedAt:closed?undefined:Date.now()});
  (job.history??=[]).push({at:Date.now(),label:closed?'人工核实：岗位停招':'人工核实：仍在招聘'});
  try {store();} catch {Object.assign(job,before);showToast('存储不足，未保存核实结果');return false;}
  return true;
}
document.addEventListener('click',event=>{
  const link=event.target.closest('a[target="_blank"]');
  if (!link || demo || event.defaultPrevented) return;
  const job=jobs.find(item=>original(item.url) && jobLink(item.url)===jobLink(link.href));
  if (!job || job.appliedAt || ['已投递','已沟通','面试中','已结束'].includes(job.stage)) return;
  const previous=job.pendingVisit;
  const version=$('drawer').open && $('drawer').dataset.jobId===job.id?$('applyVersion')?.selectedOptions[0]?.dataset.name:job.resumeName;
  job.pendingVisit={at:Date.now(),version:version||currentResume().name||''};
  try {store();} catch {job.pendingVisit=previous;showToast('原页已打开，但操作记录未保存');}
});
window.addEventListener('focus',pendingVisits);
document.addEventListener('visibilitychange',()=>{if (!document.hidden) pendingVisits();});
function dailyQueue(results) {
  const entries=new Map((demo?[]:research()).map(item=>[item.company,item]));
  const tasks=results.filter(item=>!item.blocked && !item.access.stop && (['待确认','待手动投递'].includes(item.stage) || !item.stage && (item.saved || item.group<2)))
    .sort((left,right)=>Number(!!right.stage)-Number(!!left.stage) || byRank(left,right));
  const buckets=Map.groupBy(tasks,job=>{
    if (job.group>=2 || signalsFor(job).length || employerNotes(entries.get(job.company)).length || !original(job.url)) return '先核实要求或来源';
    if (job.missing.length || !job.experienceMatch.related.length) return '准备定向简历';
    return '核对原文后可投';
  });
  if (!tasks.length) return '';
  return `<section class="careerBox"><h3>投递清单 · ${tasks.length}</h3>${[...buckets].map(([label,items])=>`<details><summary>${label} · ${items.length}</summary>${items.map(job=>`<button class="eventRow" data-job="${esc(job.id)}">${esc(job.company)} · ${esc(job.title)}<small>${esc(job.stage||recommendations[job.group])}</small></button>`).join('')}</details>`).join('')}</section>`;
}
function home() {
  const results=evaluated(), resume=currentResume(), prefs=currentPreferences();
  const rows=results.filter(recommended).sort((left,right)=>right.addedAt-left.addedAt);
  const intent=prefs.subscriptions?.length?'订阅：'+prefs.subscriptions.map(rule=>rule.name).join('、'):[prefs.targets,prefs.cities.join('、'),prefs.minimum?prefs.minimum+'K 起':''].filter(Boolean).join(' · ');
  if (!results.length) {
    const steps=[
      ['resume','导入简历',resume.name||'支持 PDF、Word 和纯文本，文件在本机解析。',resume.text?'查看简历':'选择简历',!!resume.text],
      ['preferences','求职偏好',intent||'选择想去的城市、岗位和最低月薪。',intent?'修改':'设置偏好',!!intent],
      ['collect','收集岗位','从企业官网和招聘平台选取职位，也可以手动添加。','选择来源',false]
    ];
    const next=steps.findIndex(step=>!step[4]);
    const shortcuts=steps.map(([action,label,description,verb,done],index)=>[action,label,['file','sliders','search'][index],done?icon('check'):'',esc(description)]);
    shortcuts.push(['discover','岗位发现','work'],['tracking','投递追踪','send'],['companies','企业调查','company']);
    const [action,,description,verb]=steps[next];
    return `${ringOverview({label:'求职准备',count:steps.filter(step=>step[4]).length,total:steps.length,action,verb,shortcuts})}
      <div class="homeReceipt"><p>${esc(description)}</p><button data-action="demo">先用示例岗位试试 ${icon('arrow')}</button></div>`;
  }
  const today=new Date().toDateString();
  const fresh=rows.filter(job=>job.group<2 && new Date(job.addedAt).toDateString()===today).length;
  const shortcuts=[['priority','优先考虑','star',rows.filter(job=>job.group===0).length],
    ...[['pending','info'],['prepared','file'],['applied','send'],['contacted','chat'],['interview','calendar']]
      .map(([action,name])=>[action,action==='prepared'?'待投递':stageActions[action],name,results.filter(job=>job.stage===stageActions[action]).length])];
  const viewed=rows.filter(job=>job.viewedAt).length;
  const actionable=rows.filter(job=>job.group<2);
  const seen=actionable.filter(job=>job.viewedAt).length;
  return `${ringOverview({label:'优先或可尝试',count:actionable.length,progress:actionable.length?seen/actionable.length:0,action:'discover',verb:'查看岗位',shortcuts})}
    <div class="homeReceipt"><p>已浏览 ${viewed} / ${rows.length} · 其中 ${rows.length-actionable.length} 个待核实</p><button data-action="active">跟进中 · ${results.filter(active).length} 个岗位 ${icon('arrow')}</button></div>
    <div class="desk"><div class="inbox">
      ${agenda(results).length?schedule(results,'近期安排',4):''}
      ${dailyQueue(results)}
      <section class="recent"><div class="cardTitle"><h3>最近收集</h3><button data-action="discover">全部岗位 ${icon('next')}</button></div>
      ${fresh?`<p>今天首次收录 ${fresh} 个匹配岗位，不代表今天发布</p>`:''}
      ${rows.slice(0,7).map(job=>`<button class="recentRow" data-job="${esc(job.id)}">${logo(job)}<span class="jobIntro"><b>${esc(job.title)}</b><small>${esc(job.company)} · ${esc(job.city||'地点待确认')}</small></span><strong>${esc(job.pay||'薪资待确认')}</strong>${icon('next')}</button>`).join('')||'<p>没有新岗位。已加入追踪的职位可在投递追踪中查看。</p>'}</section>
    </div><div class="contextRail"><section><h3>当前简历</h3><button class="fileRow" data-action="library">${icon('file')}<span>${esc(resume.name||'导入简历')}</span>${icon('next')}</button>
    <p>${esc(skills(resume.text).slice(0,6).join('、'))}</p></section>
    <section><div class="cardTitle"><h3>求职偏好</h3><button data-action="preferences">修改</button></div><p>${esc(intent||'暂未设置城市和岗位')}</p></section>
    <div id="homeSource"></div></div></div>`;
}
function schedule(list,title,limit=Infinity) {
  const events=agenda(list);
  return `<section class="card careerBox"><div class="cardTitle"><h3>${title}</h3>${limit!==Infinity?'<button data-action="tracking">全部日程</button>':events.some(item=>item.job.nextAt)?'<button data-action="calendar">导出日历</button>':''}</div>
  ${events.slice(0,limit).map(({job,time,label})=>`<button class="eventRow" data-job="${esc(job.id)}"><strong>${time<Date.now()?'已到期 · ':''}${new Date(time).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})}</strong>${esc(label)} · ${esc(job.company)} · ${esc(job.title)}</button>`).join('')||'<p>暂无待办。投递后 5 天未更新，将提示跟进。</p>'}</section>`;
}
function progress(list) {
  const reached=stage=>list.filter(job=>job.stage===stage || job.history?.some(entry=>entry.label===stage)).length;
  const offers=list.filter(job=>job.offer || annualPay(job.terms));
  return `<section class="card careerBox"><h3>求职进展 · 按曾记录的状态统计</h3><p>${['已投递','已沟通','面试中'].map(stage=>`${stage} ${reached(stage)}`).join('　')}　报价 ${offers.length}</p>
    ${offers.length?'<h3>Offer 对比</h3><p>按填写的固定月薪 × 保证发薪月数计算，不计浮动奖金。谈薪前请确认试用期折扣、绩效发放条件、工作地点及工时。</p>':''}${offers.map(job=>`<button class="eventRow" data-job="${esc(job.id)}">${esc(job.company)} · ${esc(job.title)}<strong>${esc(job.offer)} ${annualPay(job.terms)?`固定年薪 ${annualPay(job.terms)}K`:''}</strong></button>`).join('')}</section>`;
}
function tracking() {
  const list=currentJobs();
  const waiting=list.filter(job=>job.stage===stages[0]);
  const visible=stages.filter(stage=>list.some(job=>job.stage===stage) && (!trackFilter || (trackFilter==='active'?stage!=='已结束':trackFilter===stage)));
  const filterName=trackFilter==='active'?'跟进中':trackFilter;
  return `<div class="line trackTools"><p>${icon('info')}这里只记录进度，请到招聘原页完成投递。</p>${filterName?`<button data-action="clearStage">${filterName} ${icon('close')}</button>`:''}${waiting.length && visible.includes(stages[0])?`<button data-action="batch">批量转为待投递 (${waiting.length})</button>`:''}</div>
    ${agenda(list).length?schedule(list,'面试与跟进日程'):''}${list.some(job=>job.stage)?progress(list):''}
    ${trackFilter && !visible.length?'<div class="empty"><p>这个阶段还没有岗位。</p><button data-action="clearStage">查看全部进度</button></div>':''}
    <div class="kanban">${visible.map(stage=>{
      const items=list.filter(job=>job.stage===stage);
      return `<section class="lane stage-${stages.indexOf(stage)}"><div class="cardTitle"><b>${stage}</b><small>${items.length}</small></div>
        ${items.map(job=>`<button data-job="${esc(job.id)}" class="trackCard"><b>${esc(job.title)}</b><span>${esc(job.company)}</span><small>${esc(job.outcome||job.city||'地点未知')} · ${esc(job.source||'其他')}</small></button>`).join('') || '<p>暂无岗位</p>'}</section>`;
    }).join('')}</div>${reviewSummary(list,esc)}${!trackFilter && !visible.length?`<div class="empty"><p>进入岗位详情，选择「加入投递追踪」即可在这里记录进度。</p><button data-action="discover">查看岗位 ${icon('arrow')}</button></div>`:''}`;
}
const versions=()=>JSON.parse(localStorage.getItem('jobpilot.versions')||'[]');
const research=()=>JSON.parse(localStorage.getItem('jobpilot.research')||'[]');
function library() {
  if (demo) return '<section class="card careerBox"><h3>示例简历</h3><p>'+esc(sampleResume)+'</p><button data-action="homePersonal">返回个人空间管理简历</button></section>';
  const profile=profileOf(personal.text,personal);
  const directions=[['后端开发',/Java\b|Spring|Go\b|PHP|微服务/],['前端开发',/Vue|React|TypeScript|JavaScript/],['测试开发',/测试|Pytest|Selenium|Playwright/],['运维与平台',/Kubernetes|Prometheus|Ansible|Terraform/],['数据与算法',/PyTorch|机器学习|Flink|数据分析/]];
  const roles=directions.map(([role,pattern])=>[role,profile.skills.filter(term=>pattern.test(term))]).filter(([,terms])=>terms.length);
  return `<section class="card careerBox"><div class="cardTitle"><h3>${esc(personal.name||'当前简历')}</h3><button data-action="resume">${personal.text?'校对或更换':'导入简历'}</button></div>
    ${personal.text?`<p>${personal.remember?'当前简历已保存在本机':'临时简历 · 刷新后清除'} · ${profile.years==null?'经验待确认':profile.years+' 年经验'} · ${esc(profile.degree||'学历待确认')}</p>
    ${roles.map(([role,terms])=>`<p>可探索${role} · ${esc(terms.join('、'))}</p>`).join('')}
    <details><summary>项目与学习经历 · 本地推断</summary><p>按原句查找职责、领域和量化线索，不代表已核实。可通过校对正文纠正。</p>
    ${profile.records.map(record=>`<p><b>${esc([record.level,...record.topics,record.measured?'含量化线索':''].filter(Boolean).join(' · '))}</b> ${esc(record.line)}</p>`).join('')||'<p>未找到明确实践记录</p>'}</details>
    <button data-action="prefRoles">根据简历选搜索词与订阅</button>
    <details><summary>技能原文证据 · ${profile.skills.length} 项</summary>${evidenceFor(personal.text,profile.skills).map(([terms,line])=>`<p><b>${esc(terms)}</b> · ${esc(line)}</p>`).join('')}</details>
    ${/\d+\s*(?:%|％|ms|秒|QPS|万次)/i.test(personal.text)?'':'<p>未识别到常见量化指标。如有真实数据，可补充性能、规模或效率变化。</p>'}
    <div class="careerTools"><input aria-label="版本名称" id="snapshotName" maxlength="80" value="${esc(personal.name||'简历副本')}"><button data-action="snapshot">另存版本</button></div>`:'<p>选择文件或粘贴文字，核对后即可匹配岗位。</p>'}</section>
    <section class="card careerBox"><h3>已存版本</h3>
    ${versions().map((version,index)=>`<div class="careerTools"><b>${esc(version.name)}</b><button data-use="${index}">使用此版</button><button data-remove="${index}">删除</button></div>`).join('')||'<p>尚无独立版本</p>'}</section>
    <details class="card careerBox"><summary>数据管理与备份</summary><p>备份是明文文件，包含已保存的简历、复核、岗位、跟进、调查笔记和偏好设置。临时简历、原文件和 API 密钥不在其中。</p>
    <p>${Number(localStorage.getItem('jobpilot.backupAt'))?`上次发起备份下载：${new Date(Number(localStorage.getItem('jobpilot.backupAt'))).toLocaleDateString('zh-CN')}。请确认文件已保存。`:'尚未导出备份。清理浏览器、更换浏览器或更换服务地址前，请先备份。'}</p><div class="careerTools"><button data-action="secureBackup">加密导出备份</button><button data-action="backup">明文导出</button><button data-action="restore">恢复备份</button><input type="file" accept=".json" id="backupFile" hidden><button data-action="wipe">清除求职数据</button></div></details>`;
}
async function manageData(action,button) {
  try {
    if (action==='backup' || action==='secureBackup') {await downloadBackup(action==='secureBackup');return;}
    if (action==='wipe') {
      if (await ask('将清除本机全部求职数据和临时简历，保留独立的 API 设置。请先导出备份。','清除求职数据')) {await collector.stop();replaceData({});}
      return;
    }
    if (action==='restore') {
      const input=$('backupFile');
      input.value='';
      input.onchange=async()=>{
        const file=input.files[0];
        if (!file) return;
        try {
          if (file.size>20000000) throw Error('备份文件过大');
          const data=await readBackup(JSON.parse(await file.text()));
          if (!data) return;
          if (await ask(`用备份中的 ${data.positions.length} 个岗位和其他资料覆盖本地数据？临时简历将丢失，自动收集将暂停。`,'覆盖并恢复')) {await collector.stop();replaceData(data);}
        } catch (error) {showToast(error instanceof SyntaxError?'文件不是有效 JSON':error.message);}
      };
      input.click();
      return;
    }
    const saved=versions();
    if (action==='snapshot') {
      const name=$('snapshotName').value.trim();
      if (!name || saved.some(item=>item.name===name)) return showToast('请填写不重复的版本名称');
      if (!await ask('简历正文和校对信息将明文保存在当前浏览器，不含原文件和 AI 复核。','保存独立版本')) return;
      saved.push({...personal,name,remember:true,reviews:{}});
    } else if (button.hasAttribute('data-use')) {
      if (!await ask('当前简历与复核将被替换，未另存的修改会丢失。','切换简历')) return;
      const next=saved[button.dataset.use];
      localStorage.setItem('jobpilot.profile',JSON.stringify(next));
      personal=next;
      savedSource=null;
      render();
      return;
    } else {
      if (!await ask('删除该独立版本？当前简历不会改变。','删除版本')) return;
      saved.splice(Number(button.dataset.remove),1);
    }
    localStorage.setItem('jobpilot.versions',JSON.stringify(saved));
    render();
  } catch {showToast('保存失败，请检查浏览器存储空间');}
}
function warnings(job) {
  return signalsFor(job).map(({label,quote})=>`<p>${esc(label)}：<q>${esc(quote)}</q></p>`).join('');
}
function companies() {
  const groups=Map.groupBy(currentJobs(),job=>job.company);
  const notes=new Map((demo?[]:research()).map(item=>[item.company,item]));
  return `<div class="line trackTools"><p>来自已收集的岗位，未核验工商或社保信息。</p><button data-action="prefBlock">管理排除名单</button></div>
    <div class="careerTools"><input id="issuer" type="search" placeholder="上市简称或股票代码" aria-label="上市简称或股票代码"><button id="issuerSearch">查 A 股与港股公告</button><a href="https://www.gsxt.gov.cn/" target="_blank" rel="noreferrer">企业信用公示系统 ↗</a></div><p id="issuerResults" role="status">按需读取巨潮资讯公开名录，仅在本机搜索。招聘原文提示仅供核查，不是企业风险结论。</p>
    <div class="companyGrid">${[...groups].map(([company,list])=>{
      const entry=notes.get(company);
      const candidates=employerClues(list);
      const linked=entry?.creditCode?[...notes.values()].filter(other=>other.company!==company && other.creditCode===entry.creditCode).map(other=>other.company):[];
      const clues=list.map(job=>({job,text:warnings(job)})).filter(item=>item.text);
      return `<section class="card"><h3>${logo(list[0])}${esc(company)}</h3><p>${esc([...new Set(list.map(job=>job.source||'其他'))].join('、'))} · 已收集 ${list.length} 岗</p>
      <button data-issuer="${esc(company)}">查同名上市公司</button>
      ${clues.length?`<details><summary>${clues.length} 个岗位有待核实线索</summary>${clues.map(({job,text})=>`<button data-job="${esc(job.id)}">${esc(job.title)} · ${esc(job.source)}</button>${text}`).join('')}</details>`:''}
      ${candidates.length?`<p>招聘信息中的主体候选（待核实）：${esc(candidates.join('、'))}</p>`:''}
      ${linked.length?`<p>本地记录中相同信用代码：${esc(linked.join('、'))}</p>`:''}
      ${employerNotes(entry).map(text=>`<p>${esc(text)}</p>`).join('')}
      <details><summary>投递与签约前要问什么</summary><div class="longText" data-checklist>${esc([`${company} · 待核查问题（不是风险结论）`,'1. 这个岗位是否仍在招聘，实际工作城市和团队是什么？','2. 劳动合同由哪家法人签署？社保由哪家公司、在哪个城市缴纳？','3. 月薪范围、发薪月数、试用期折扣和绩效条件能否书面确认？','4. 工作时间、休息、值班及出差安排是什么？',...clues.map(({job})=>`${job.title}：${signalsFor(job).map(({quote})=>`原文“${quote}”具体如何执行？`).join('；')}`),'5. 核查时保存来源链接、查询日期和上下文；同名企业不能直接视为同一家。','6. 可在脉脉和小红书搜索“公司全称 + 城市 + 部门”，交叉核对时间和主体，匿名评价不是已核实事实。'].join('\n'))}</div><button data-questions>复制给招聘方的核查问题</button></details>
      ${demo?'':`<details><summary>主体与风险核查 · ${entry?'记录于 '+new Date(entry.at).toLocaleDateString('zh-CN'):'待核实'}</summary><p>仅个人笔记，不代表工商核验。参保人数不等于员工人数。</p>
      <label>工商全称<input data-field="legalName" value="${esc(entry?.legalName)}"></label><label>统一社会信用代码（选填）<input data-field="creditCode" maxlength="18" pattern="[0-9A-Za-z]{18}" title="18 位字母或数字" value="${esc(entry?.creditCode)}"></label>
      <label>经营状态与年报年度<input data-field="operation" value="${esc(entry?.operation)}"></label><label>异常、处罚或争议线索（含日期）<textarea data-field="findings">${esc(entry?.findings)}</textarea></label>
      <label>签约主体<input data-contract value="${esc(entry?.contract)}"></label><label>参保单位<input data-insurer value="${esc(entry?.insurer)}"></label><label>证据来源或查询日期<input data-evidence value="${esc(entry?.evidence)}"></label>
      <textarea aria-label="企业核查记录" rows="5" placeholder="关联公司、风险线索、证据来源">${esc(entry?.note)}</textarea><button data-research="${esc(company)}">保存核查记录</button></details>`}
      ${list.map(job=>`<button data-job="${esc(job.id)}">${esc(job.title)}<small>${esc(job.city||'地点未知')}</small>${icon('next')}</button>`).join('')}</section>`;}).join('')}</div>
    ${groups.size?'':`<section class="card empty">${icon('company')}<h3>暂无可查看的企业</h3><p>添加岗位后，可按公司查看招聘职位和工作城市。</p><button data-action="add">添加岗位</button></section>`}`;
}
let releaseRing;
function render() {
  pendingVisits();
  releaseRing?.();
  releaseRing=null;
  if (route!=='discover' && $('drawer').classList.contains('inlineDetail')) $('drawer').close();
  document.body.dataset.route=route;
  $('navigation').innerHTML = navItems.map(([id,label,name])=>`<button data-action="${id}" ${route===id?'class="active" aria-current="page"':''}>${icon(name)}${label}</button>`).join('');
  $('title').textContent = navItems.find(item=>item[0]===route)[1];
  $('today').parentElement.hidden=route!=='home';
  const now=new Date();
  $('today').textContent = `${now.toLocaleDateString('zh-CN',{month:'long',day:'numeric'})} · ${now.toLocaleDateString('zh-CN',{weekday:'long'})}`;
  $('mode').textContent = demo ? '示例空间' : '个人空间';
  $('switch').innerHTML = icon('switch')+(demo ? '退出示例' : '示例空间');
  $('upload').querySelector('span').textContent = personal.text ? '我的简历' : '导入简历';
  $('demoNote').hidden = !demo;
  $('screen').innerHTML = route==='home'?home():route==='tracking'?tracking():route==='companies'?companies():route==='library'?library():'';
  if (route==='home') releaseRing=mountRing($('screen').querySelector('.jobRing'));
  if (route==='companies') initDiligence();
  $('upload').hidden=route!=='discover' || demo;
  $('add').hidden=route==='library';
  $('discovery').hidden = route!=='discover';
  if (!demo && (route==='home' || route==='discover')) {
    const container=route==='home'?$('homeSource'):$('screen');
    if (container) container.innerHTML=collector.bar();
    collector.paint();
  }
  if (route==='discover') filterResults();
}
function resetFilters() {
  trackFilter='';
  savedOnly = false;
  $('search').value = '';
  for (const id of ['source','group','order','recruit','campus','cohort','subscription','freshness']) $(id).selectedIndex = 0;
}
function filterResults() {
  const query = $('search').value.trim().toLowerCase();
  const source = $('source').value;
  const group = $('group').selectedIndex-1;
  const results=evaluated().map(job=>({...job,hiring:recruiting(job)}));
  const type=$('recruit').value, campus=type==='校园招聘';
  const previous=$('subscription').value;
  const rules=currentPreferences().subscriptions||[];
  $('subscription').replaceChildren(new Option('全部订阅',''),...rules.map(rule=>new Option(rule.name,rule.name,false,rule.name===previous)));
  $('subscription').hidden=!rules.length;
  const subscription=$('subscription').value, freshness=$('freshness').value;
  const count=[type,source,subscription,freshness,group>=0,campus && $('campus').value,campus && $('cohort').value].filter(Boolean).length;
  $('toggleFilters').querySelector('span').textContent=count?`筛选 · ${count}`:'筛选';
  $('campus').hidden=$('cohort').hidden=!campus;
  const years=[...new Set(results.filter(job=>job.hiring.type==='校园招聘').flatMap(job=>job.hiring.years))].sort();
  const cohort=$('cohort').value;
  $('cohort').innerHTML='<option value="">全部毕业年份</option>'+years.map(year=>`<option value="${year}" ${cohort===year?'selected':''}>${year} 届</option>`).join('');
  $('results').classList.toggle('compact',$('compact').checked);
  const excluded=results.filter(job=>job.blocked && job.stage!=='已结束').length;
  const conflicts=results.filter(job=>!job.blocked && !job.stage && job.group===3).length;
  const list = results.filter(job=>(savedOnly?job.saved:recommended(job) || (group===3 || freshness==='已失效') && !job.blocked && !job.stage) && (!source||job.source===source) &&
    (!subscription || job.subscriptions.includes(subscription)) && (!freshness || job.status===freshness) &&
    (!type || type===job.hiring.type) && (!campus || ((!$('campus').value || job.hiring[$('campus').value]) && (!$('cohort').value || job.hiring.years.includes($('cohort').value)))) &&
    (group<0||job.group===group) && [job.title,job.company,job.city,job.jd].join(' ').toLowerCase().includes(query));
  const date = ['','addedAt','viewedAt','published','lastSeen'][$('order').selectedIndex];
  const stamp=job=>(date==='published'?Date.parse(job.published):job[date])||0;
  list.sort(date ? (left,right)=>stamp(right)-stamp(left) || byRank(left,right) : byRank);
  $('subnav').innerHTML = `<button data-action="all" aria-pressed="${!savedOnly}">推荐岗位</button><button data-action="saved" aria-pressed="${savedOnly}">${icon('bookmark')}我的收藏 ${currentJobs().filter(job=>job.saved).length}</button><small>${list.length} 个结果</small>`;
  $('bulk').innerHTML=!savedOnly && excluded?`<button class="exclusionNote" data-action="prefBlock">已按公司偏好隐藏 ${excluded} 个岗位 · 管理排除名单</button>`:'';
  if (!savedOnly && conflicts) {
    const toggle=document.createElement('button');
    toggle.className='exclusionNote';
    toggle.textContent=group===3?'返回推荐岗位':`另有 ${conflicts} 个不建议投 · 查看原因`;
    toggle.onclick=()=>{resetFilters();$('group').selectedIndex=group===3?0:4;filterResults();};
    $('bulk').append(toggle);
  }
  const filtered=savedOnly || query || count;
  const noFavorites=savedOnly && !results.some(job=>job.saved);
  const selected=$('drawer').open && $('drawer').classList.contains('inlineDetail') && $('drawer').dataset.jobId;
  if (selected && !list.some(job=>job.id===selected)) $('drawer').close();
  $('results').innerHTML = list.map(job=>`<div class="resultCard card"><button class="resultLink" data-job="${esc(job.id)}">${logo(job)}
    <span class="resultMain"><b>${esc(job.title)}</b><span>${esc(job.company)} · ${esc(job.city||'地点未知')}</span><small>${[job.hiring.type,job.source||'其他',job.subscription,job.expanded?'相关方向':'',job.summary?'仅摘要':'',job.status,job.feedId?`收集于 ${new Date(job.addedAt).toLocaleDateString('zh-CN')}`:'',job.published?`发布于 ${job.published}`:'',job.stage].filter(Boolean).map(esc).join(' · ')}</small></span>
    <strong class="resultPay">${esc(job.pay||'薪资未知')}</strong><span class="reason">${esc(job.reason)}</span>
    <span class="decision tone-${job.group}">${recommendations[job.group]}</span></button>
    <div class="resultActions">${!job.stage && !job.blocked?`<button aria-label="准备投递 ${esc(job.company)} ${esc(job.title)}" data-quick="${esc(job.id)}" data-stage="待手动投递">准备投递</button><button aria-label="记为已投递 ${esc(job.company)} ${esc(job.title)}" data-quick="${esc(job.id)}" data-stage="已投递">记为已投递</button>`:''}${original(job.url)?`<a class="original" href="${esc(original(job.url))}" target="_blank" rel="noreferrer">查看原始职位 ↗</a>`:''}</div>
    <button class="saveJob" data-save="${esc(job.id)}" aria-pressed="${!!job.saved}" aria-label="收藏 ${esc(job.title)}" title="${job.saved?'取消收藏':'收藏岗位'}">${icon('bookmark')}</button></div>`).join('') || `<div class="empty card">${icon(noFavorites?'bookmark':'work')}<h3>${noFavorites?'还没有收藏':filtered?'没有符合条件的岗位':'暂无推荐岗位'}</h3><p>${noFavorites?'点击岗位旁的书签，即可加入收藏。':filtered?'换个关键词，或清除筛选条件试试。':'粘贴招聘信息，查看与简历的匹配情况。'}</p><button data-action="${filtered?'reset':'add'}">${filtered?'查看全部推荐':'添加岗位'}</button></div>`;
  if (list.length) $('results').insertAdjacentHTML('afterbegin','<div class="resultHead" aria-hidden="true"><div><span>岗位 / 公司</span><span>薪资</span><span class="reasonHead">匹配依据</span><span>推荐结论</span></div><span>操作</span></div>');
  if (selected && $('drawer').open) markSelection(selected);
}
function changeStage(job,stage,outcome='',version,endReason='') {
  if (!currentJobs().includes(job)) return showToast('记录已变化，请重新打开岗位');
  if (job.stage===stage && (job.outcome||'')===outcome && (job.endReason||'')===endReason) {
    store();$('drawer').close();render();showToast('已保存，状态未变');return;
  }
  const fields=['history','stage','outcome','appliedAt','resumeName','nextAt','appliedGroup','endReason'];
  const before=structuredClone(Object.fromEntries(fields.map(key=>[key,job[key]])));
  if (version && !job.appliedAt) job.resumeName=version;
  if (stage==='已投递' && job.stage!==stage) {
    const resume=resumeFor(job);
    job.appliedGroup=resume.text?evaluated([job],resume)[0].group:undefined;
  }
  job.endReason=endReason;
  recordStage(job,stage,currentResume(),outcome);
  try {store();} catch {Object.assign(job,before);showToast('存储空间不足，未更新状态');return;}
  $('drawer').close();
  render();
  showToast(`${outcome||stage||'已移出追踪'} · 仅本地记录 `,8000);
  const undo=document.createElement('button');
  undo.textContent='撤销状态';
  const last=job.history?.at(-1);
  undo.onclick=()=>{
    if (!currentJobs().includes(job) || job.history?.at(-1)!==last) return showToast('记录已变化，无法撤销');
    const after={...job};
    Object.assign(job,before);
    try {store();} catch {Object.assign(job,after);showToast('存储空间不足，撤销失败');return;}
    render();showToast('已撤销状态');
  };
  $('toast').append(undo);
}
async function verifyApplication(job,stage,version) {
  if (!['待手动投递','已投递'].includes(stage) || stage===job.stage) return true;
  const previous=relatedApplications(job,currentJobs());
  const candidate=version?{...job,resumeName:version}:job;
  const resume=resumeFor(candidate);
  const warnings=preflight(evaluated([candidate],resume)[0]);
  if (version && !resume.text) warnings.push('记录的简历版本当前不可用，请确认实际使用版本');
  if (!previous.length && !warnings.length) return true;
  const matches=previous.map(item=>`${item.title} · ${item.city||'未知城市'} · ${item.source||'其他'} · ${item.stage||'有投递记录'}`);
  return ask([previous.length?'同公司有相似投递，请先核对：':'',...matches,...warnings,'是否仍要记录这个岗位？不会发送简历。'].filter(Boolean).join('\n'),'继续记录');
}
function preflight(result) {
  const entry=demo?null:research().find(item=>item.company===result.company);
  return [...result.conflicts,...result.unknown.slice(0,2),...signalsFor(result).map(item=>item.label),...employerNotes(entry),
    !currentResume().text && !result.resumeName && '尚未指定简历版本'].filter(Boolean);
}
function prepare(job,resume) {
  const options=applicationOptions(job,[resume,...(demo?[]:versions().filter(item=>item.text!==resume.text || item.name!==resume.name))],currentPreferences());
  const previous=relatedApplications(job,currentJobs());
  const host=$('prepare');
  if (!options.length) { host.textContent='导入简历后，可对比版本并准备沟通内容。';return; }
  host.innerHTML=`<details><summary>投递准备 · 对比 ${options.length} 份简历</summary>
    <p>按本地证据排序，默认使用当前简历，不会修改原件或替你发送。</p>
    <select id="applyVersion" aria-label="本次简历版本">${options.map((item,index)=>`<option value="${index}" data-name="${esc(item.name)}">${esc(item.name)} · ${recommendations[item.group]} · 命中 ${item.hits.length} 项</option>`).join('')}</select>
    <p id="versionReason"></p>${demo?'':'<button id="tailor">定向修改与导出</button>'}
    <label>沟通场景<select id="messageType">${Object.keys(options[0].drafts).map(label=>`<option>${label}</option>`).join('')}</select></label>
    <label>沟通草稿<textarea id="greeting" rows="4"></textarea></label><button id="copyGreeting">复制草稿</button></details>`;
  if (previous.length) {
    const warning=document.createElement('p');
    warning.textContent=`同公司有相似投递：${previous.map(item=>item.title).join('、')}`;
    host.prepend(warning);
  }
  const selector=$('applyVersion');
  const drafts=new Map();
  const draftKey=()=>`${selector.value}:${$('messageType').value}`;
  $('greeting').oninput=()=>{drafts.set(draftKey(),$('greeting').value);$('copyGreeting').textContent='复制草稿';};
  $('messageType').onchange=()=>selector.onchange();
  selector.selectedIndex=options.findIndex(item=>item.name===(job.resumeName||resume.name||'当前简历'));
  if (selector.selectedIndex<0) {
    selector.add(new Option('请选择简历版本','',true,true));
    $('copyGreeting').disabled=true;
  }
  selector.onchange=event=>{
    const selected=options[selector.selectedIndex];
    $('copyGreeting').disabled=!selected;
    if ($('tailor')) $('tailor').disabled=!selected;
    if (!selected) { $('greeting').value='';$('versionReason').textContent='';return; }
    $('versionReason').textContent=[selected.reason,selected.missing.length?'如有实际经历，可补充：'+selected.missing.join('、'):''].filter(Boolean).join('。');
    $('greeting').value=drafts.get(draftKey())??selected.drafts[$('messageType').value];
    $('copyGreeting').textContent='复制草稿';
    if (event && $('usedResume') && !job.appliedAt) $('usedResume').value=selected.name;
  };
  selector.onchange();
  if ($('tailor')) $('tailor').onclick=()=>tailor(job,options[selector.selectedIndex],version=>{
    const saved=versions();
    if (!selector.isConnected || demo || !jobs.includes(job)) throw Error('岗位已变更，请先导出本次修改。');
    if (saved.some(item=>item.name===version.name) || version.name===resume.name) throw Error('版本名称已使用，请换一个名称');
    const option=applicationOptions(job,[version],currentPreferences())[0];
    localStorage.setItem('jobpilot.versions',JSON.stringify([...saved,version]));
    const choice=new Option(`${version.name} · ${recommendations[option.group]} · 命中 ${option.hits.length} 项`,String(options.length));
    choice.dataset.name=version.name;
    selector.add(choice,options.length);
    options.push(option);
    selector.selectedIndex=options.length-1;
    selector.dispatchEvent(new Event('change'));
    host.querySelector('summary').textContent=`投递准备 · 对比 ${options.length} 份简历`;
  });
  $('copyGreeting').onclick=async event=>{
    const button=event.currentTarget;
    const field=$('greeting');
    try {await navigator.clipboard.writeText(field.value);button.textContent='已复制';}
    catch {field.select();button.textContent='请手动复制选中文字';}
  };
  return ()=>options[selector.selectedIndex]?.name;
}
function resumeFor(job) {
  const current=currentResume();
  if (!job.resumeName || job.resumeName===(current.name||'当前简历')) return current;
  return (!demo && versions().find(item=>item.name===job.resumeName)) || {name:`${job.resumeName}（原版本不可用）`,text:''};
}
function followUp(job) {
  return `<section class="detailSection careerBox"><h3>投递记录</h3>
    ${job.appliedAt?`<p>投递于 ${new Date(job.appliedAt).toLocaleString('zh-CN')}</p>`:''}
    <label>使用的简历<input id="usedResume" value="${esc(job.resumeName??currentResume().name)}"></label>
    <div class="careerTools"><select id="eventType" aria-label="安排类型">${['跟进','HR 沟通','面试','复试'].map(label=>`<option ${job.eventType===label?'selected':''}>${label}</option>`).join('')}</select><label>下一次安排<input id="nextAt" type="datetime-local" value="${esc(job.nextAt)}"></label></div>
    <label>薪资报价与条件<input id="offer" placeholder="如 25K × 14 薪，杭州" value="${esc(job.offer)}"></label>
    <div class="pair"><label>固定月薪（K）<input type="number" min="0.01" step="0.01" id="monthly" value="${esc(job.terms?.monthly)}"></label><label>保证发薪月数<input type="number" min="1" max="36" step="0.1" id="months" value="${esc(job.terms?.months)}"></label></div>
    <label id="reasonLabel" ${job.stage==='已结束'?'':'hidden'}>结束原因<select id="endReason">${['','不合适','未回复','简历未通过','面试未通过','薪资不符','岗位关闭','接受 Offer','其他'].map(reason=>`<option value="${reason}" ${job.endReason===reason?'selected':''}>${reason||'未记录'}</option>`).join('')}</select></label>
    <label>新增记录<textarea id="memo" rows="2" placeholder="沟通内容、面试复盘或拒绝原因"></textarea></label>
    <button id="logEvent">保存跟进记录</button>
    ${(job.history||[]).slice().reverse().map(entry=>`<p class="longText">${new Date(entry.at).toLocaleString('zh-CN')} · ${esc(entry.label)}</p>`).join('')}</section>`;
}
function freshness(job) {
  const source=sources.find(item=>job.feedId?.startsWith(`${item.id}:`));
  const facts=[job.lastSeen && `最近发现：${new Date(job.lastSeen).toLocaleDateString('zh-CN')}`,job.sourceUpdated && `来源更新：${job.sourceUpdated}`,job.changedAt && `检测到变更：${new Date(job.changedAt).toLocaleDateString('zh-CN')}`,job.detailStale && '列表已变更，请刷新任职要求',job.userEdited && '手动编辑，保留本地内容'];
  return `<p>${esc(availability(job).status)} · ${esc(facts.filter(Boolean).join(' · '))}</p>${!job.userEdited && (source?.board||source?.id==='tencent'||source?.id.startsWith('liepin-'))?`<button id="loadDescription">${job.summary?'补全职责与要求':'刷新职责与要求'}</button>`:''}${demo?'':`<div class="careerTools"><button data-verify="open" data-id="${esc(job.id)}">已核实仍在招</button><button data-verify="closed" data-id="${esc(job.id)}">标记停招</button></div>`}`;
}
async function enrich(job,button) {
  const before=job.jd;
  button.disabled=true;
  button.textContent='正在读取企业原文…';
  try {
    const response=await fetch('/jobpilot-api/description',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({feedId:job.feedId}),signal:AbortSignal.timeout(16000)});
    const data=await response.json();
    if (!response.ok || !data.jd || !button.isConnected || !$('drawer').open || demo || job.userEdited || job.jd!==before || !jobs.includes(job)) throw Error();
    const draft=['memo','offer','monthly','months','endReason','usedResume','nextAt','eventType','stage'].filter(id=>$(id)).map(id=>[id,$(id).value]);
    const version=$('applyVersion')?.selectedOptions[0]?.dataset.name;
    const greeting=$('greeting')?.value;
    const messageType=$('messageType')?.value;
    const expanded=$('prepare').querySelector('details')?.open;
    const next={...job,listingText:job.listingText??job.jd,jd:data.jd,summary:data.summary,detailStale:false,detailAt:Date.now()};
    localStorage.setItem('positions',JSON.stringify(jobs.map(item=>item===job?next:item)));
    Object.assign(job,next);
    if (route==='discover') filterResults();
    if ($('drawer').open) {
      openDetail(job.id);
      const selector=$('applyVersion');
      if (selector) {
        $('prepare').querySelector('details').open=expanded;
        const selected=[...selector.options].find(option=>option.dataset.name===version);
        if (selected) {selector.selectedIndex=selected.index;$('messageType').value=messageType;selector.onchange();$('greeting').value=greeting;$('greeting').oninput();}
      }
      for (const [id,value] of draft) $(id).value=value;
      if ($('stage')) $('stage').onchange();
    }
    else showToast('已更新，岗位不再符合当前筛选');
  } catch {
    button.textContent='未能更新，保留原记录 · 重试';
    button.disabled=false;
  }
}
function projectEvidence({criteria}) {
  if (!criteria.length) return '';
  const rows=criteria.slice(0,12).map(item=>{
    const transfer=item.transfer.map(pair=>`${pair.from} → ${pair.to}`).join('、');
    const lines=item.lines.slice(0,4).map(record=>`<p>${record.practical?esc(record.level):'项目上下文'} · ${esc(record.line)}</p>`).join('');
    return `<section><p><b>${item.hard?'必需 · ':''}${esc(item.label)}</b> · ${esc(item.raw)}</p>${lines}
      ${item.missing.length?`<p>该项目还缺：${esc(item.missing.join('、'))}</p>`:''}
      ${transfer?`<p>可迁移：${esc(transfer)}，不算直接命中。</p>`:''}</section>`;
  });
  return `<details class="detailSection" id="projectEvidence"><summary>逐条对照岗位要求与项目原句 · ${rows.length}${criteria.length>rows.length?` / ${criteria.length}`:''}</summary>
    <small>每条只取最相关的一个项目，优先显示硬性缺口。学习练习不算实际项目，证据仍需本人核实。</small>${rows.join('')}</details>`;
}
function openDetail(id) {
  const job = currentJobs().find(item=>item.id===id);
  if (!job) return;
  job.viewedAt = Date.now();
  store();
  const resume = currentResume();
  const result = evaluated([job])[0];
  const evidenceMatch=result.experienceMatch;
  const evidence = [
    ['硬性冲突',result.conflicts,'conflict'],['待核实',[...result.unknown,...result.missing],'pending'],
    ['简历已提及',result.hits,'hits'],['额外加分',[...result.benefits,...result.bonusHits],'hits'],
    ['可选技能 · 简历未提及',result.bonus.filter(term=>!result.bonusHits.includes(term)),'optional']
  ];
  const drawer = $('drawer');
  drawer.innerHTML = `<div class="cardTitle"><button id="closeDrawer">${icon('back')}返回</button>${demo?'':'<button id="editJob">编辑岗位</button>'}<button id="detailStar">${icon('bookmark')}<span>${job.saved?'已收藏':'收藏'}</span></button></div>
    <div class="detailTitle">${logo(job)}<div><h2>${esc(job.title)}</h2><p>${esc(job.company)} · ${esc(job.city||'地点未知')} · ${esc(job.pay||'薪资未知')}</p></div></div>
    <section class="decisionPanel tone-${result.group}"><h3>${recommendations[result.group]}${job.summary?' · 仅依据摘要':''}</h3>${esc(result.reason)}</section>
    ${freshness(job)}
    <p>${esc(result.status)} · ${result.detailsMissing.length?'缺少：'+esc(result.detailsMissing.join('、')):'地点、薪资、发布日期与正文均有记录'}${result.subscription?' · 订阅：'+esc(result.subscription):''}</p>
    ${warnings(job)}
    <details class="detailSection"><summary>投递前核对</summary><p>${esc(preflight(result).join('；')||'请再次核对岗位原文、用工主体、薪资和简历版本。')}</p></details>
    <section id="prepare" class="detailSection"></section>
    <section id="practice" class="detailSection"></section>
    <section class="detailSection"><h3>判断依据</h3><p>${esc(resume.name||'未导入简历')} · 核心技能提及 ${result.hits.length} / ${result.hits.length+result.missing.length}，不代表录用概率</p>
    <p>项目证据涉及：${esc(evidenceMatch.practice.join('、')||'未找到明确技能实践')} ${evidenceMatch.learning.length?' · 学习练习：'+esc(evidenceMatch.learning.join('、')):''}</p>
    ${result.tenureEvidence.map(({part,line})=>`<p><q>${esc(part)}</q> · ${esc(line)}</p>`).join('')}
    ${projectEvidence(evidenceMatch)}
    ${evidenceMatch.related.slice(0,3).map(item=>`<p>${esc(item.level)} · ${esc(item.line)}</p>`).join('')}
    <div class="careerTools" id="roleFeedback">同类岗位${[[1,'多推荐'],[-1,'少推荐']].map(([value,label])=>`<button data-vote="${value}" aria-pressed="${job.feedback===value}">${label}</button>`).join('')}<small id="feedbackResult" role="status">${result.feedbackWeight?'已调整同类排序，重复点击可撤销':'仅调整排序，不屏蔽岗位'}</small></div>
    ${evidence.filter(([,values])=>values.length).map(([label,values,tone])=>`<small>${label}</small><div class="tags ${tone}">${tags(values)}</div>`).join('')}</section>
    ${result.hits.length?`<details class="detailSection"><summary>简历原文证据</summary>${evidenceFor(resume.text,result.hits).map(([term,line])=>`<p><b>${esc(term)}</b> · ${esc(line)}</p>`).join('')}</details>`:''}
    ${job.stage?followUp(job):''}
    <section class="detailSection"><h3>${job.summary?'职位摘要':'职位描述'}</h3>${job.summary?'<p>以下仅为部分信息，请打开原文核对完整任职要求。</p>':''}<p class="longText">${esc(job.jd)}</p></section>
    <section class="review"><div><h3>AI 复核</h3><p id="provider"></p></div><button id="analyze"></button><output id="answer"></output></section>
    <footer class="detailActions">${original(job.url)?`<a href="${esc(original(job.url))}" target="_blank" rel="noreferrer">查看原文 ↗</a>`:''}
    ${job.stage?`<label>跟进状态<select id="stage">${stages.map(stage=>`<option ${stage===job.stage?'selected':''}>${stage}</option>`).join('')}<option value="">移出追踪</option></select></label><button class="primary" id="track">保存状态</button>`:'<button id="notInterested">不感兴趣</button><button class="primary" id="track">加入投递追踪</button>'}</footer>`;
  const chosen=prepare(job,resume);
  mountPractice($('practice'),job,resumeFor(job),currentPreferences(),updates=>{
    if (!currentJobs().includes(job)) return false;
    const before={...job};
    Object.assign(job,updates);
    try {store();return true;} catch {Object.assign(job,before);return false;}
  });
  if ($('stage')) $('stage').onchange=()=>{$('reasonLabel').hidden=$('stage').value!=='已结束';};
  $('roleFeedback').onclick=event=>{
    if (!event.target.dataset.vote || !currentJobs().includes(job)) return;
    const vote=Number(event.target.dataset.vote),previous=job.feedback;
    job.feedback=previous===vote?0:vote;
    try {store();} catch {job.feedback=previous;$('feedbackResult').textContent='未保存，请检查本地容量';return;}
    for (const control of $('roleFeedback').querySelectorAll('button')) control.setAttribute('aria-pressed',Number(control.dataset.vote)===job.feedback);
    $('feedbackResult').textContent=job.feedback?'已调整同类排序，重复点击可撤销':'已撤销本次反馈';
    if (route==='discover') filterResults();
  };
  if ($('loadDescription')) $('loadDescription').onclick=event=>enrich(job,event.currentTarget);
  const inline=route==='discover' && wideScreen.matches && !job.stage;
  if (drawer.open && drawer.classList.contains('inlineDetail')!==inline) drawer.close();
  drawer.classList.toggle('inlineDetail',inline);
  drawer.dataset.jobId=id;
  if (!drawer.open) {
    if (inline) {
      $('browse').append(drawer);
      drawer.show();
    } else {
      document.body.append(drawer);
      drawer.showModal();
    }
  }
  if (inline) {
    $('closeDrawer').innerHTML=icon('close')+'收起';
  }
  if (route==='discover' && !job.stage) {
    drawer.firstElementChild.insertAdjacentHTML('afterend',`<div class="careerTools" id="pager"><button id="previousJob" aria-label="上一个岗位">${icon('back')}</button><span></span><button id="nextJob" aria-label="下一个岗位">${icon('arrow')}</button></div>`);
    markSelection(id);
    if (inline) $('results').querySelector('[aria-current=true]')?.scrollIntoView({block:'nearest'});
  }
  function validOffer() {
    const monthly=$('monthly'),months=$('months');
    monthly.required=!!months.value;
    months.required=!!monthly.value;
    return monthly.reportValidity() && months.reportValidity();
  }
  function saveEvent() {
    const nextAt=$('nextAt').value;
    job.nextAt=nextAt;
    job.eventType=$('eventType').value;
    job.offer=$('offer').value.trim();
    job.terms={monthly:$('monthly').value,months:$('months').value};
    if (job.stage==='已结束' && $('stage').value==='已结束') job.endReason=$('endReason').value;
    job.resumeName=$('usedResume').value.trim();
    const label=[$('memo').value.trim(),nextAt?`${job.eventType} ${nextAt.replace('T',' ')}`:''].filter(Boolean).join(' · ');
    (job.history??=[]).push({at:Date.now(),label:label||'更新跟进信息'});
  }
  if (job.stage) $('logEvent').onclick=()=>{
    if (!validOffer()) return;
    if ($('nextAt').value && job.stage==='已结束') { $('nextAt').setCustomValidity('请先恢复跟进状态');$('nextAt').reportValidity();return; }
    saveEvent();
    store();
    drawer.close();
    showToast('已保存跟进记录');
  };
  $('detailStar').setAttribute('aria-pressed',!!job.saved);
  drawer.scrollTop=0;
  $('closeDrawer').onclick=()=>drawer.close();
  if (!demo) $('editJob').onclick=()=>{drawer.close();openEditor(job);};
  $('detailStar').onclick=()=>{
    job.saved=!job.saved;
    store();
    $('detailStar').querySelector('span').textContent=job.saved?'已收藏':'收藏';
    $('detailStar').setAttribute('aria-pressed',job.saved);
    if (inline) filterResults();
  };
  if (!job.stage) $('notInterested').onclick=()=>changeStage(job,'已结束','不感兴趣');
  $('track').onclick=async()=>{
    const stage = $('stage')?.value ?? '待确认';
    if (job.stage && !validOffer()) return;
    const version=job.stage?$('usedResume').value.trim():chosen?.();
    if (!await verifyApplication(job,stage,version)) return;
    if (!currentJobs().includes(job) || drawer.dataset.jobId!==job.id || !drawer.open) return;
    if (job.stage && ($('memo').value.trim() || $('nextAt').value!==(job.nextAt||'') || $('offer').value!==(job.offer||'') || $('monthly').value!==(job.terms?.monthly||'') || $('months').value!==(job.terms?.months||'') || $('usedResume').value!==(job.resumeName??resume.name??'') || $('eventType').value!==(job.eventType||'跟进'))) saveEvent();
    changeStage(job,stage,stage===job.stage?job.outcome:'',!job.stage?version:undefined,stage==='已结束'?$('endReason').value:'');
  };
  const {subscriptions,...reviewPrefs}=currentPreferences();
  const rule=subscriptions?.find(item=>item.name===result.subscription);
  if (rule) Object.assign(reviewPrefs,{targets:rule.targets,cities:rule.cities,minimum:rule.minimum});
  const data={resume:resume.text,...reviewPrefs,title:job.title,city:job.city,pay:job.pay,jd:job.jd};
  const context=JSON.stringify({...data,resume:undefined});
  const previous=resume.reviews[id];
  if (previous?.context===context) $('answer').textContent=previous.text;
  attachAnalysis(data,text=>{
    if (resume!==currentResume() || !currentJobs().includes(job)) return;
    resume.reviews[id]={context,text};
    if (resume.remember) persistResume();
  });
}

function persistResume() {
  if (personal.remember) localStorage.setItem('jobpilot.profile',JSON.stringify(personal));
  else localStorage.removeItem('jobpilot.profile');
}
let draftText, draftFile, reading;
let uncertain=[],savedSource,draftSource;
let beforeFormatting=null;
function arrangeText(text) {
  draftText=formatResume(text)||text;
  beforeFormatting=draftText===text?null:text;
}
$('formatResume').onclick=()=>{
  if (beforeFormatting!==null) {
    draftText=beforeFormatting;
    beforeFormatting=null;
  } else {
    arrangeText(draftText);
    if (!beforeFormatting) showToast('当前排版无需调整');
  }
  preview();
};
function renderResumeText() {
  const panel=$('resumeContent');
  panel.replaceChildren();
  for (const line of draftText.split(/\r?\n/)) {
    const row=document.createElement(sectionName(line)?'h4':'div');
    if (/^• /.test(line)) row.className='resumeBullet';
    if (/^(?:19|20)\d{2}\s*[年./-]/.test(line)) row.className='resumeDate';
    const marked=uncertain.filter(part=>part && (part.length>1?line.includes(part):line.split(/\s{2,}/).includes(part)));
    const fragments=marked.length?line.split(new RegExp(`(${marked.map(part=>part.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|')})`)):[line];
    for (const fragment of fragments) {
      if (uncertain.includes(fragment.trim())) {
        const mark=document.createElement('mark');
        mark.className='uncertain';
        mark.textContent=fragment;
        row.append(mark);
      } else row.append(fragment);
    }
    panel.append(row);
  }
  $('verifyLines').hidden=!panel.querySelector('.uncertain');
  panel.scrollTop=0;
}
function preview() {
  $('formatResume').textContent=beforeFormatting===null?'一键排版':'还原排版';
  $('apply').disabled=!draftText;
  renderResumeText();
  $('checkStatus').textContent=`${draftText.length} 字 · ${$('verifyLines').hidden?'请核对':'有标黄内容'}`;
  const profile=profileOf(draftText);
  $('age').placeholder=profile.age??'未识别';
  $('experience').placeholder=profile.years??'未识别';
  $('education').options[0].textContent=profile.degree||'未识别';
  $('skillTags').innerHTML=tags(profile.skills);
}
function openResume() {
  $('resumeForm').reset();
  $('status').textContent='';
  $('versionName').value=personal.name||'';
  draftText=personal.text;
  beforeFormatting=null;
  draftFile=personal.fileName||'';
  draftSource=savedSource;
  uncertain=personal.uncertain||[];
  $('age').value=personal.age??'';
  $('clear').hidden=!personal.text;
  finishName();
  $('experience').value=personal.years??'';
  $('education').value=personal.degree||'';
  $('remember').checked=!!personal.remember;
  if (draftText) return startCheck();
  openImport();
}
function openImport() {
  $('status').textContent='';
  $('pasteResume').hidden=false;
  $('resume').showModal();
  $('resume').scrollTop=0;
}
function comparePane(pane) {
  $('resumeForm').dataset.pane=pane;
  for (const button of $('compare').children) button.setAttribute('aria-pressed',pane===button.dataset.pane);
}
$('compare').onclick=event=>{
  if (event.target.dataset.pane) comparePane(event.target.dataset.pane);
};
$('resumeForm').addEventListener('invalid',()=>comparePane('parsed'),true);
function startCheck() {
  comparePane('parsed');
  $('resume').close();
  $('resumeForm').hidden=false;
  document.body.classList.add('checking');
  setEditing(false);
  $('resumeContent').hidden=$('editResume').hidden=false;
  $('replaceResume').disabled=false;
  $('clear').hidden=!personal.text;
  preview();
  showSource(draftSource);
  window.scrollTo(0,0);
  $('backResume').focus();
}
function endCheck() {
  $('resumeForm').hidden=true;
  document.body.classList.remove('checking');
  releaseSource();
  draftSource=null;
  beforeFormatting=null;
  draftText='';
  uncertain=[];
  $('resumeContent').replaceChildren();
  $('skillTags').replaceChildren();
  $('resumeName').textContent='';
  $('text').value=$('correction').value='';
  $('resumeForm').reset();
  $('upload').focus();
}
$('backResume').onclick=async()=>{
  if ((draftText!==personal.text || !$('inlineEdit').hidden || $('versionName').value!==personal.name ||
    $('age').value!==(personal.age??'') || $('experience').value!==(personal.years??'') || $('education').value!==(personal.degree||'') || $('remember').checked!==!!personal.remember)
    && !await ask('返回将放弃本次未确认的修改，是否继续？','放弃修改')) return;
  endCheck();
};
$('replaceResume').onclick=openImport;
$('chooseSource').onclick=()=>$('attachSource').click();
$('attachSource').onchange=event=>{
  const file=event.target.files[0];
  event.target.value='';
  if (!file) return;
  if (file.size>10*1024**2 || !/\.(pdf|txt|md|docx)$/i.test(file.name)) return showToast('请选择 10 MB 以内的简历文件');
  showSource(file);
};
function openEditor(job={}) {
  editingId=job.id;
  const form=$('jobForm');
  form.reset();
  $('editorTitle').textContent=editingId?'编辑岗位':'添加岗位';
  $('bulkPreview').hidden=$('bulkHelp').hidden=!!editingId || demo;
  $('error').classList.remove('recognized');
  for (const field of form.elements) if (field.name) field.value=job[field.name] || (field.name==='source'?'其他':'');
  $('error').textContent='';
  $('editor').showModal();
  $('editor').scrollTop=0;
}
function switchSpace(value) {
  demo=value;
  $('toast').hidden=true;
  resetFilters();
  route=demo?'discover':'home';
  window.scrollTo(0,0);
  render();
}
function importSelection() {
  if (!location.hash.startsWith('#import?')) return;
  const params=new URLSearchParams(location.hash.slice(8));
  history.replaceState(null,'',location.pathname+location.search);
  const jd=params.get('jd')||'';
  const url=params.get('url')||'';
  if (!jd || !/^https?:\/\//i.test(url)) return;
  const host=URL.canParse(url)?new URL(url).hostname:'';
  const source=/(^|\.)zhipin\.com$/.test(host)?'BOSS直聘':/(^|\.)liepin\.com$/.test(host)?'猎聘':'其他';
  openEditor({jd,title:params.get('title'),...parsePosting(jd),url,source});
}

document.querySelectorAll('[data-icon]').forEach(element=>element.outerHTML=icon(element.dataset.icon));
const openPreferences=initPreferences(saved=>{
  if (demo && saved) switchSpace(false);
  else render();
  if (saved) showToast('求职偏好已保存');
},()=>jobs,()=>personal);
const collector=initCollector({readJobs,getPreferences:()=>preferences,getResume:()=>personal,notify:showToast,
  canRun:()=>!demo && $('resumeForm').hidden,
  apply:next=>{
    localStorage.setItem('positions',JSON.stringify(next));
    const prior=new Map(jobs.map(job=>[job.id,job]));
    jobs=next.map(job=>prior.has(job.id)?Object.assign(prior.get(job.id),job):job);
    render();
  }
});
$('changeScope').onclick=()=>{$('collectDialog').close();openPreferences();};
initApi();
initFields(()=>jobs);
const wideScreen=matchMedia('(min-width:1100px)');
function markSelection(id) {
  const rows=[...$('results').querySelectorAll('.resultLink')];
  for (const row of rows) {
    if (row.dataset.job===id) row.setAttribute('aria-current','true');
    else row.removeAttribute('aria-current');
  }
  if (!$('pager')) return;
  const index=rows.findIndex(row=>row.dataset.job===id);
  $('pager').hidden=index<0 || rows.length<2;
  $('pager').querySelector('span').textContent=`${index+1} / ${rows.length}`;
  $('previousJob').disabled=index<=0;
  $('nextJob').disabled=index>=rows.length-1;
  $('previousJob').onclick=()=>openDetail(rows[index-1].dataset.job);
  $('nextJob').onclick=()=>openDetail(rows[index+1].dataset.job);
}
wideScreen.onchange=()=>{if ($('drawer').classList.contains('inlineDetail')) $('drawer').close();};
$('drawer').onclose=()=>{
  if ($('drawer').open) return;
  $('drawer').classList.remove('inlineDetail');
  document.body.append($('drawer'));
  render();
};
$('toggleFilters').onclick=()=>{
  $('extraFilters').hidden=!$('extraFilters').hidden;
  $('toggleFilters').setAttribute('aria-expanded',!$('extraFilters').hidden);
};
document.addEventListener('keydown',event=>{
  if (route!=='discover' || document.querySelector('dialog:modal') || event.target.closest('input,textarea,select,[contenteditable]') || event.metaKey || event.ctrlKey || event.altKey) return;
  if (event.key==='/') {event.preventDefault();$('search').focus();}
  if (!$('drawer').open) return;
  if (event.key==='Escape') $('drawer').close();
  if (event.key==='ArrowRight') $('nextJob')?.click();
  if (event.key==='ArrowLeft') $('previousJob')?.click();
});
$('switch').onclick=()=>switchSpace(!demo);
$('upload').onclick=openResume;
$('add').onclick=()=>openEditor();
$('reset').onclick=()=>{resetFilters();filterResults();};
for (const id of ['search','source','group','order','recruit','campus','cohort','compact','subscription','freshness']) $(id).oninput=filterResults;
document.addEventListener('click',async event=>{
  const button=event.target.closest('button');
  if (!button) return;
  if (!demo && (button.dataset.verify || button.dataset.visit)) {
    const job=jobs.find(item=>item.id===button.dataset.id);
    if (!job) return;
    button.disabled=true;
    try {
      if (button.dataset.verify) {
        if (await verifyListing(job,button.dataset.verify==='closed')) {render();openDetail(job.id);}
      } else if (button.dataset.visit==='applied') {
        const visit=job.pendingVisit;
        if (!visit || !await verifyApplication(job,'已投递',visit.version)) return;
        const priorStage=job.stage;
        changeStage(job,'已投递','',visit.version);
        if (job.stage!==priorStage || job.stage==='已投递') {delete job.pendingVisit;try {store();} catch {job.pendingVisit=visit;}}
        pendingVisits();
      } else {
        if (button.dataset.visit==='closed' && !await verifyListing(job,true)) return;
        const visit=job.pendingVisit;
        delete job.pendingVisit;
        try {store();} catch {job.pendingVisit=visit;throw Error('本地空间不足，记录未保存');}
        render();
      }
    } catch (error) {showToast(error.message);}
    finally {if (button.isConnected) button.disabled=false;}
    return;
  }
  if (button.hasAttribute('data-close')) return button.closest('dialog').close();
  if (button.dataset.save) {
    const job=currentJobs().find(item=>item.id===button.dataset.save);
    if (!job) return;
    const index=[...$('results').querySelectorAll('.saveJob')].indexOf(button);
    job.saved=!job.saved;
    store();
    filterResults();
    const controls=$('results').querySelectorAll('.saveJob');
    (controls[index]||controls[index-1]||$('subnav').querySelector('[aria-pressed=true]')).focus({preventScroll:true});
    if ($('drawer').open && $('drawer').dataset.jobId===job.id) {
      $('detailStar').querySelector('span').textContent=job.saved?'已收藏':'收藏';
      $('detailStar').setAttribute('aria-pressed',job.saved);
    }
    return;
  }
  if (button.dataset.quick) {
    const job=currentJobs().find(item=>item.id===button.dataset.quick);
    const version=$('drawer').open && $('drawer').dataset.jobId===job?.id?$('applyVersion')?.selectedOptions[0]?.dataset.name:currentResume().name;
    if (job && !job.stage && await verifyApplication(job,button.dataset.stage,version)) changeStage(job,button.dataset.stage,'',version);
    return;
  }
  if (button.dataset.job) return openDetail(button.dataset.job);
  const action=button.dataset.action;
  if (action==='calendar') {
    const events=agenda(currentJobs()).filter(item=>item.job.nextAt);
    const link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob([calendar(events)],{type:'text/calendar;charset=utf-8'}));
    link.download='JobPilot.ics';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),1000);
    return;
  }
  if (action==='homePersonal') return switchSpace(false);
  if (!demo && button.dataset.research) {
    const company=button.dataset.research;
    const note=button.parentElement.querySelector('[aria-label="企业核查记录"]').value.trim();
    const entries=research().filter(item=>item.company!==company);
    const card=button.closest('section');
    const contract=card.querySelector('[data-contract]').value.trim();
    const insurer=card.querySelector('[data-insurer]').value.trim();
    const evidence=card.querySelector('[data-evidence]').value.trim();
    const extra={};
    for (const field of card.querySelectorAll('[data-field]')) {
      if (!field.reportValidity()) return;
      extra[field.dataset.field]=field.value.trim();
    }
    extra.creditCode=extra.creditCode.toUpperCase();
    if (note || contract || insurer || evidence || Object.values(extra).some(Boolean)) entries.push({company,note,contract,insurer,evidence,...extra,at:Date.now()});
    try {localStorage.setItem('jobpilot.research',JSON.stringify(entries));} catch {showToast('本地空间不足，核查记录未保存');return;}
    render();showToast('已更新核查记录');return;
  }
  if (!demo && (['backup','secureBackup','restore','wipe','snapshot'].includes(action) || button.matches('[data-use],[data-remove]'))) return manageData(action,button);
  if (!action) return;
  if (action==='demo') return switchSpace(true);
  if (action==='collect') return collector.open();
  if (action==='resume') return openResume();
  if (action==='add') return openEditor();
  if (action==='preferences') return $('preferences').click();
  if (action.startsWith('pref')) return openPreferences(action);
  if (action==='clearStage') trackFilter='';
  if (action==='priority') {
    resetFilters();
    $('group').selectedIndex=1;
    route='discover';
    window.scrollTo(0,0);
  }
  if (action==='active' || stageActions[action]) {
    trackFilter=stageActions[action] || 'active';
    route='tracking';
    window.scrollTo(0,0);
  }
  if (action==='all'||action==='saved') savedOnly=action==='saved';
  if (action==='reset') resetFilters();
  if (action==='batch') {
    const waiting=currentJobs().filter(job=>job.stage==='待确认');
    const pending=waiting.filter(job=>!evaluated([job])[0].blocked && !relatedApplications(job,currentJobs()).length);
    if (!pending.length) return showToast('涉及排除公司或相似投递，请逐个核对');
    if (!await ask(`将 ${pending.length} 个岗位标为待手动投递？跳过 ${waiting.length-pending.length} 个排除公司或相似投递。此操作不会发送简历。`,'批量更新')) return;
    if (pending.some(job=>!currentJobs().includes(job))) return showToast('记录已变化，请重新确认');
    for (const job of pending) recordStage(job,'待手动投递',currentResume());
    if (trackFilter==='待确认') trackFilter='待手动投递';
    store();
  }
  if (navItems.some(([id])=>id===action)) {
    if (route==='home') resetFilters();
    trackFilter='';
    route=action;
    window.scrollTo(0,0);
  }
  render();
});
function finishName() {
  const name=$('versionName').value.trim()||draftFile||'我的简历';
  $('versionName').value=name;
  $('resumeName').textContent=name;
  $('versionName').hidden=true;
  $('resumeName').hidden=false;
  $('renameResume').textContent='重命名';
}
$('renameResume').onclick=()=>{
  if (!$('versionName').hidden) return finishName();
  $('resumeName').hidden=true;
  $('versionName').hidden=false;
  $('renameResume').textContent='完成';
  $('versionName').select();
};
$('versionName').onkeydown=event=>{
  if (event.key==='Enter') {event.preventDefault();finishName();}
};
$('resume').onclose=()=>{
  $('resume').removeAttribute('aria-busy');
  reading?.abort();
  reading=null;
  $('apply').disabled=!draftText;
};
$('file').onchange=async event=>{
  const file=event.target.files[0];
  if (!file) return;
  $('status').textContent='正在读取并解析…';
  $('resume').setAttribute('aria-busy','true');
  reading?.abort();
  reading=new AbortController();
  const {signal}=reading;
  let usedOcr=false;
  const onProgress=message=>{
    usedOcr=true;
    if (!signal.aborted) $('status').textContent=message;
  };
  event.target.value='';
  $('pasteResume').hidden=true;
  $('apply').disabled=true;
  try {
    const flagged=[];
    const text=(await extract(file,{signal,onProgress,onUncertain:lines=>flagged.push(...lines)})).replace(/\u0000/g,'').trim();
    if (signal.aborted) return;
    if (!text) throw Error(usedOcr?'本地识别未找到文字，请换清晰版 PDF 或粘贴简历原文。':'没有可提取的文字，请检查文件内容。');
    arrangeText(text);
    draftFile=file.name;
    draftSource=file;
    uncertain=flagged;
    $('versionName').value=file.name;
    finishName();
    $('age').value=$('experience').value=$('education').value='';
    startCheck();
  } catch (error) {
    if (signal.aborted) return;
    $('status').textContent=`${file.name}：${error.message}${draftText?' 已保留原简历。':''}`;
  } finally { if (!signal.aborted) {reading=null;$('resume').removeAttribute('aria-busy');$('pasteResume').hidden=false;$('apply').disabled=!draftText;} }
};
$('pasteResume').onclick=()=>{
  $('text').value='';
  $('text').setCustomValidity('');
  $('textEditor').showModal();
  $('text').focus();
};
$('text').oninput=()=>$('text').setCustomValidity('');
$('textForm').onsubmit=event=>{
  event.preventDefault();
  const text=$('text').value.trim();
  if (!text) { $('text').setCustomValidity('请输入简历内容');$('text').reportValidity();return; }
  arrangeText(text);
  draftFile='';
  draftSource=new File([text],'粘贴的原文.txt',{type:'text/plain'});
  uncertain=[];
  $('versionName').value='我的简历';
  $('age').value=$('experience').value=$('education').value='';
  finishName();
  $('textEditor').close();
  startCheck();
};
function setEditing(editing) {
  $('formatResume').hidden=editing;
  $('inlineEdit').hidden=!editing;
  $('resumeContent').hidden=$('editResume').hidden=$('replaceResume').disabled=$('apply').disabled=editing;
  if (editing) {
    $('correction').value=draftText;
    $('correction').focus();
  }
}
$('editResume').onclick=()=>setEditing(true);
$('discardEdit').onclick=()=>setEditing(false);
$('acceptEdit').onclick=()=>{
  const text=$('correction').value.trim();
  if (!text) return showToast('简历正文不能为空');
  if (text!==draftText) beforeFormatting=null;
  draftText=text;
  uncertain=uncertain.filter(part=>text.includes(part));
  setEditing(false);
  preview();
};
$('resumeForm').onsubmit=event=>{
  event.preventDefault();
  if (!draftText||$('apply').disabled) return;
  finishName();
  const text=draftText;
  const previous=personal;
  personal={text,name:$('versionName').value,fileName:draftFile,age:$('age').value,uncertain,years:$('experience').value,degree:$('education').value,
    remember:$('remember').checked,reviews:text===personal.text?personal.reviews:{}};
  try { persistResume(); } catch { personal=previous;showToast('浏览器存储空间不足，请取消保存后重试。');return; }
  savedSource=draftSource;
  endCheck();
  switchSpace(false);
  if (jobs.length) {route='discover';render();}
  showToast('简历已更新');
};
$('clear').onclick=async()=>{
  if (!await ask('清除当前简历及其复核结果？独立保存的版本、岗位和偏好会保留。','清除当前简历')) return;
  personal={text:'',reviews:{}};
  savedSource=null;
  persistResume();
  endCheck();
  switchSpace(false);
};
$('bulkPreview').onclick=()=>{
  const raw=$('jobForm').elements.jd.value;
  let items;
  try {items=previewPostings(raw,jobs,preferences,personal);} catch (error) {$('error').textContent=error.message;return;}
  const dialog=document.createElement('dialog');
  dialog.setAttribute('aria-label','批量预览');
  dialog.innerHTML=`<h2>批量预览 · ${items.length} 条</h2><p>默认不选有硬冲突或不符合目标的岗位。重复、排除和无效项不会保存。</p>
    ${items.map(({job,label,reason,checked},index)=>`<label class="tick"><input type="checkbox" value="${index}" ${job?'':'disabled'} ${checked?'checked':''}>${esc([label,job?.city,job?.pay,reason].filter(Boolean).join(' · '))}</label>`).join('')}
    <output role="status"></output><footer><button data-close>返回修改</button><button class="primary">确认导入</button></footer>`;
  dialog.onclose=()=>dialog.remove();
  dialog.querySelector('.primary').onclick=()=>{
    const output=dialog.querySelector('output');
    if (!$('editor').open || demo) {dialog.close();return;}
    const current=readJobs();
    const checked=previewPostings(raw,current,preferences,personal);
    const additions=[...dialog.querySelectorAll('input:checked')].map(input=>checked[input.value].job);
    if (!additions.length) {output.textContent='请先选中可导入的岗位';return;}
    if (additions.some(job=>!job)) {output.textContent='岗位或偏好有变化，请返回重新预览';return;}
    const next=[...additions.map(job=>({...job,id:crypto.randomUUID(),stage:'',addedAt:Date.now()})),...current];
    try {localStorage.setItem('positions',JSON.stringify(next));} catch {output.textContent='本地空间不足，未导入';return;}
    jobs=next;
    dialog.close();$('editor').close();resetFilters();route='discover';render();showToast(`已导入 ${additions.length} 个岗位`);
  };
  document.body.append(dialog);
  dialog.showModal();
};
$('recognize').onclick=()=>{
  const form=$('jobForm');
  const parsed=parsePosting(form.elements.jd.value);
  for (const [key,value] of Object.entries(parsed)) form.elements[key].value=value;
  $('error').classList.toggle('recognized',Object.keys(parsed).length>0);
  $('error').textContent=Object.keys(parsed).length?'已识别部分字段，请核对后保存。':'未识别到字段，请手动填写。';
};
$('jobForm').onsubmit=event=>{
  event.preventDefault();
  $('error').classList.remove('recognized');
  const data=Object.fromEntries([...new FormData(event.target)].map(([key,value])=>[key,value.trim()]));
  if (!data.company||!data.title||!data.jd) { $('error').textContent='公司、职位名称和描述不能为空。';return; }
  if (data.url && !original(data.url)) { $('error').textContent='请填写具体职位详情链接，或留空。';return; }
  if (jobs.some(item=>item.id!==editingId && ((data.url&&jobLink(item.url)===jobLink(data.url))||['company','title','city','jd'].every(key=>item[key]===data[key])))) {
    $('error').textContent='岗位已存在，请勿重复添加。';return;
  }
  if (editingId) {
    const job=jobs.find(item=>item.id===editingId);
    if (job.feedId && !job.userEdited) job.sourceVersion=sourceSnapshot(job);
    if (job.jd!==data.jd) Object.assign(job,{summary:false,detailStale:false});
    Object.assign(job,data,{userEdited:true});
  }
  else jobs.unshift({...data,id:crypto.randomUUID(),addedAt:Date.now(),stage:''});
  demo=false;
  store();
  $('editor').close();
  if (!editingId) {resetFilters();route='discover';}
  render();
  showToast(editingId?'岗位已更新':'已添加岗位');
};
window.addEventListener('storage',event=>{
  if (event.key===null || event.key==='jobpilot.profile') savedSource=null;
  if (event.key===null) personal={text:'',reviews:{}};
  if (event.key==='positions'||event.key===null) {
    jobs=readJobs();
    $('editor').close();
  } else if (event.key==='jobpilot.profile' && (!personal.text||personal.remember)) {
    personal=JSON.parse(event.newValue)||{text:'',reviews:{}};
  } else if (event.key!=='preferences') return;
  $('drawer').close();
  render();
});
window.addEventListener('hashchange',importSelection);
render();
importSelection();
collector.sync();
