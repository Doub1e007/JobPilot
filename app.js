import { skills, extract, assess, profileOf, parsePosting, recommendations } from './engine.js';
import { preferences, initPreferences } from './preferences.js';
import { initApi, attachAnalysis } from './api.js';
import { icon, logo } from './visuals.js';
import { showSource, releaseSource } from './source-view.js';
import { initFields } from './fields.js';
import { formatResume, sectionName } from './resume-layout.js';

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
const navItems = [['home','工作台','grid'],['discover','岗位发现','search'],['tracking','投递追踪','send'],['companies','企业调查','company']];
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
  return list.map(job => assess(job,profile,prefs));
}
const recommended = job => !job.blocked && job.stage!=='已结束';
function showToast(message) {
  $('toast').textContent = message;
  $('toast').hidden = false;
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => $('toast').hidden = true, 3000);
}
function home() {
  const results=evaluated(), resume=currentResume(), prefs=currentPreferences();
  const available=results.filter(recommended);
  const ready=available.filter(item=>item.group===0).length;
  const pending=results.filter(item=>item.stage==='待确认').length;
  const prepared=results.filter(item=>item.stage==='待手动投递').length;
  const task=!resume.text ? ['resume','从一份简历开始','自动提取技能与经历，对照岗位要求查看匹配情况。','导入简历'] :
    !results.length ? ['add','添加第一个岗位','粘贴招聘信息，对照简历查看匹配依据。','添加岗位'] :
    prepared ? ['prepared',`${prepared} 个岗位准备投递`,'前往招聘原页手动提交，回来记录进度。','查看待投递'] :
    pending ? ['pending',`${pending} 个岗位待确认`,'核实岗位条件，决定是否投递。','查看待确认'] :
    ready ? ['priority',`${ready} 个岗位值得优先查看`,'对照岗位要求，看看哪些经历能为你加分。','查看推荐'] :
    available.length ? ['discover','看看岗位的匹配依据','对照技能和经验，确认哪些岗位值得跟进。','查看岗位'] :
    ['add','继续收集感兴趣的岗位','暂无新的推荐岗位，可添加职位或调整偏好。','添加岗位'];
  const stats=[['推荐岗位',available.length,'work','discover'],['优先考虑',ready,'star','priority'],['跟进中',results.filter(active).length,'send','active'],['面试中',results.filter(job=>job.stage==='面试中').length,'chat','interview']];
  const preview=!results.length;
  const rows=preview ? evaluated(samples,example,{cities:[]}).sort(byRank) : available.sort((left,right)=>right.addedAt-left.addedAt);
  const profile=[['file',demo?'示例简历':'我的简历',demo?'查看内容':resume.name||'待导入',demo?'sampleResume':'resume'],['target','目标岗位',prefs.targets||'不限岗位','prefRoles'],['pin','意向城市',prefs.cities.join('、')||'全国不限','prefBasics'],['salary','期望月薪',prefs.ideal?`${prefs.ideal}K`:prefs.minimum?`${prefs.minimum}K 起`:'薪资不限','prefBasics']];
  return `<section class="welcome"><small>${icon('flag')}今日任务</small><h2>${task[1]}</h2><p>${task[2]}</p>
    <button class="primary" data-action="${task[0]}">${task[3]} ${icon('arrow')}</button></section>
    <section class="stats" aria-label="求职进度">${stats.map(([label,count,symbol,action])=>`<button class="card" data-action="${action}"><span class="statIcon">${icon(symbol)}</span><span>${label}<strong>${count}</strong></span>${icon('next')}</button>`).join('')}</section>
    <div class="homeGrid"><section class="card recent"><div class="cardTitle"><h3>${preview?'岗位匹配预览 <small>示例</small>':'最近收集'}</h3><button data-action="${preview?'demo':'discover'}">${preview?'体验示例空间':'查看全部'}${icon('next')}</button></div>
    ${rows.slice(0,3).map(job=>`<button class="recentRow" ${preview?'data-sample':'data-job'}="${esc(job.id)}">${logo(job)}<span class="jobIntro"><b>${esc(job.title)}</b><small>${esc(job.company)} · ${esc(job.city||'地点未知')}</small></span><strong>${esc(job.pay||'薪资未知')}</strong><span class="decision tone-${job.group}">${recommendations[job.group]}</span></button>`).join('') || `<div class="empty">${icon('work')}<p>已结束或排除的岗位不会显示在这里。</p><button data-action="add">添加新岗位</button></div>`}</section>
    <section class="card profile"><div class="cardTitle"><h3>求职画像</h3><button data-action="preferences">${icon('sliders')}编辑偏好</button></div>
    ${profile.map(([symbol,label,value,action])=>`<button class="profileRow" data-action="${action}">${icon(symbol)}${label}<b title="${esc(value)}">${esc(value)}</b>${icon('next')}</button>`).join('')}
    ${demo?`<p id="sampleText" hidden>${esc(sampleResume)}</p>`:''}<div class="tags hits">${tags(skills(resume.text).slice(0,5))}</div>
    <small class="privacy">${icon('lock')}简历在本机解析，AI 复核前会请求确认</small></section></div>`;
}
function tracking() {
  const list=currentJobs();
  const waiting=list.filter(job=>job.stage===stages[0]);
  const visible=stages.filter(stage=>!trackFilter || (trackFilter==='active'?stage!=='已结束':trackFilter===stage));
  const filterName=trackFilter==='active'?'跟进中':trackFilter;
  return `<div class="line trackTools"><p>${icon('info')}这里只记录进度，请到招聘原页完成投递。</p>${filterName?`<button data-action="clearStage">${filterName} ${icon('close')}</button>`:''}${waiting.length && visible.includes(stages[0])?`<button data-action="batch">批量转为待投递 (${waiting.length})</button>`:''}</div>
    <div class="kanban">${visible.map(stage=>{
      const items=list.filter(job=>job.stage===stage);
      return `<section class="lane stage-${stages.indexOf(stage)}"><div class="cardTitle"><b>${stage}</b><small>${items.length}</small></div>
        ${items.map(job=>`<button data-job="${esc(job.id)}" class="trackCard"><b>${esc(job.title)}</b><span>${esc(job.company)}</span><small>${esc(job.outcome||job.city||'地点未知')} · ${esc(job.source||'其他')}</small></button>`).join('') || '<p>暂无岗位</p>'}</section>`;
    }).join('')}</div>${!list.some(job=>job.stage)?`<div class="empty"><p>进入岗位详情，选择「加入投递追踪」即可在这里记录进度。</p><button data-action="discover">查看岗位 ${icon('arrow')}</button></div>`:''}`;
}
function companies() {
  const groups=Map.groupBy(currentJobs(),job=>job.company);
  return `<div class="line trackTools"><p>${icon('info')}仅按已收集岗位汇总，未接入工商或社保数据。请核实招聘主体、签约公司与参保单位。</p><button data-action="prefBlock">${icon('sliders')}管理排除名单</button></div>
    <div class="companyGrid">${[...groups].map(([company,list])=>`<section class="card"><h3>${logo(list[0])}${esc(company)}</h3>${list.map(job=>`<button data-job="${esc(job.id)}">${esc(job.title)}<small>${esc(job.city||'地点未知')}</small>${icon('next')}</button>`).join('')}</section>`).join('')}</div>
    ${groups.size?'':`<section class="card empty">${icon('company')}<h3>暂无可查看的企业</h3><p>添加岗位后，可按公司查看招聘职位和工作城市。</p><button data-action="add">添加岗位</button></section>`}`;
}
function render() {
  $('navigation').innerHTML = navItems.map(([id,label,name])=>`<button data-action="${id}" ${route===id?'class="active" aria-current="page"':''}>${icon(name)}${label}</button>`).join('');
  $('title').textContent = route==='home'?'求职工作台':navItems.find(item=>item[0]===route)[1];
  const now=new Date();
  $('today').textContent = `${now.toLocaleDateString('zh-CN',{month:'long',day:'numeric'})} · ${now.toLocaleDateString('zh-CN',{weekday:'long'})}`;
  $('mode').querySelector('b').textContent = demo ? '示例空间' : '个人空间';
  $('mode').querySelector('small').textContent = demo ? '体验数据不保存' : '本地工作区';
  $('switch').innerHTML = icon('switch')+(demo ? '返回个人空间' : '查看示例空间');
  $('upload').querySelector('span').textContent = personal.text ? '我的简历' : '导入简历';
  $('demoNote').hidden = !demo;
  $('screen').innerHTML = route==='home'?home():route==='tracking'?tracking():route==='companies'?companies():'';
  $('discovery').hidden = route!=='discover';
  if (route==='discover') filterResults();
}
function resetFilters() {
  trackFilter='';
  savedOnly = false;
  $('search').value = '';
  for (const id of ['source','group','order']) $(id).selectedIndex = 0;
}
function filterResults() {
  const query = $('search').value.trim().toLowerCase();
  const source = $('source').value;
  const group = $('group').selectedIndex-1;
  const results=evaluated();
  const excluded=results.filter(job=>job.blocked && job.stage!=='已结束').length;
  const list = results.filter(job=>(savedOnly?job.saved:recommended(job)) && (!source||job.source===source) &&
    (group<0||job.group===group) && [job.title,job.company,job.city,job.jd].join(' ').toLowerCase().includes(query));
  const date = ['','addedAt','viewedAt'][$('order').selectedIndex];
  list.sort(date ? (left,right)=>(right[date]||0)-(left[date]||0) : byRank);
  $('subnav').innerHTML = `<button data-action="all" aria-pressed="${!savedOnly}">推荐岗位</button><button data-action="saved" aria-pressed="${savedOnly}">${icon('bookmark')}我的收藏 ${currentJobs().filter(job=>job.saved).length}</button><small>${list.length} 个结果</small>`;
  $('bulk').innerHTML=!savedOnly && excluded?`<button class="exclusionNote" data-action="prefBlock">已按公司偏好隐藏 ${excluded} 个岗位 · 管理排除名单</button>`:'';
  const filtered=savedOnly || query || source || group>=0;
  const noFavorites=savedOnly && !results.some(job=>job.saved);
  $('results').innerHTML = list.map(job=>`<div class="resultCard card"><button class="resultLink" data-job="${esc(job.id)}">${logo(job)}
    <span class="resultMain"><b>${esc(job.title)}</b><span>${esc(job.company)} · ${esc(job.city||'地点未知')}</span><small>${[job.source||'其他',job.published,job.stage].filter(Boolean).map(esc).join(' · ')}</small></span>
    <span class="resultSide"><strong>${esc(job.pay||'薪资未知')}</strong><span class="decision tone-${job.group}">${recommendations[job.group]}</span></span>
    <span class="reason">${icon('sparkle')}${esc(job.reason)}</span></button>
    <button class="saveJob" data-save="${esc(job.id)}" aria-pressed="${!!job.saved}" aria-label="收藏 ${esc(job.title)}" title="${job.saved?'取消收藏':'收藏岗位'}">${icon('bookmark')}</button></div>`).join('') || `<div class="empty card">${icon(noFavorites?'bookmark':'work')}<h3>${noFavorites?'还没有收藏':filtered?'没有符合条件的岗位':'暂无推荐岗位'}</h3><p>${noFavorites?'点击岗位旁的书签，即可加入收藏。':filtered?'换个关键词，或清除筛选条件试试。':'粘贴招聘信息，查看与简历的匹配情况。'}</p><button data-action="${filtered?'reset':'add'}">${filtered?'查看全部推荐':'添加岗位'}</button></div>`;
}
function changeStage(job,stage,outcome='') {
  job.stage=stage;
  job.outcome=outcome;
  store();
  $('drawer').close();
  render();
}
function openDetail(id) {
  const job = currentJobs().find(item=>item.id===id);
  if (!job) return;
  job.viewedAt = Date.now();
  store();
  const resume = currentResume();
  const result = assess(job,profileOf(resume.text,resume),currentPreferences());
  const evidence = [
    ['硬性冲突',result.conflicts,'conflict'],['待核实',[...result.unknown,...result.missing],'pending'],
    ['简历已提及',result.hits,'hits'],['额外加分',[...result.benefits,...result.bonusHits],'hits'],
    ['可选技能 · 简历未提及',result.bonus.filter(term=>!result.bonusHits.includes(term)),'optional']
  ];
  const drawer = $('drawer');
  drawer.innerHTML = `<div class="cardTitle"><button id="closeDrawer">${icon('back')}返回</button>${demo?'':'<button id="editJob">编辑岗位</button>'}<button id="detailStar">${icon('bookmark')}<span>${job.saved?'已收藏':'收藏'}</span></button></div>
    <div class="detailTitle">${logo(job)}<div><h2>${esc(job.title)}</h2><p>${esc(job.company)} · ${esc(job.city||'地点未知')} · ${esc(job.pay||'薪资未知')}</p></div></div>
    <section class="decisionPanel tone-${result.group}"><h3>${recommendations[result.group]}</h3>${esc(result.reason)}</section>
    <section class="detailSection"><h3>判断依据</h3><p>${esc(resume.name||'未导入简历')} · 核心技能提及 ${result.hits.length} / ${result.hits.length+result.missing.length}，不代表录用概率</p>
    ${evidence.filter(([,values])=>values.length).map(([label,values,tone])=>`<small>${label}</small><div class="tags ${tone}">${tags(values)}</div>`).join('')}</section>
    <section class="detailSection"><h3>职位描述</h3><p class="longText">${esc(job.jd)}</p></section>
    <section class="review"><div><h3>${icon('sparkle')}AI 复核</h3><p id="provider"></p></div><button id="analyze"></button><output id="answer"></output></section>
    <footer class="detailActions">${/^https?:\/\//i.test(job.url)?`<a href="${esc(job.url)}" target="_blank" rel="noreferrer">查看原文 ↗</a>`:''}
    ${job.stage?`<label>跟进状态<select id="stage">${stages.map(stage=>`<option ${stage===job.stage?'selected':''}>${stage}</option>`).join('')}<option value="">移出追踪</option></select></label><button class="primary" id="track">保存状态</button>`:'<button id="notInterested">不感兴趣</button><button class="primary" id="track">加入投递追踪</button>'}</footer>`;
  drawer.showModal();
  $('detailStar').setAttribute('aria-pressed',!!job.saved);
  drawer.scrollTop=0;
  $('closeDrawer').onclick=()=>drawer.close();
  if (!demo) $('editJob').onclick=()=>{drawer.close();openEditor(job);};
  $('detailStar').onclick=()=>{
    job.saved=!job.saved;
    store();
    $('detailStar').querySelector('span').textContent=job.saved?'已收藏':'收藏';
    $('detailStar').setAttribute('aria-pressed',job.saved);
  };
  if (!job.stage) $('notInterested').onclick=()=>changeStage(job,'已结束','不感兴趣');
  $('track').onclick=()=>{
    const stage = $('stage')?.value ?? '待确认';
    changeStage(job,stage);
    showToast(stage?`已记录：${stage} · 未自动发送简历`:'已移出追踪');
  };
  const data={resume:resume.text,...currentPreferences(),title:job.title,city:job.city,pay:job.pay,jd:job.jd};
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
$('backResume').onclick=()=>{
  if ((draftText!==personal.text || !$('inlineEdit').hidden || $('versionName').value!==personal.name ||
    $('age').value!==(personal.age??'') || $('experience').value!==(personal.years??'') || $('education').value!==(personal.degree||'') || $('remember').checked!==!!personal.remember)
    && !confirm('返回将放弃本次未确认的修改，是否继续？')) return;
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
  $('error').classList.remove('recognized');
  for (const field of form.elements) if (field.name) field.value=job[field.name] || (field.name==='source'?'其他':'');
  $('error').textContent='';
  $('editor').showModal();
  $('editor').scrollTop=0;
}
function switchSpace(value) {
  demo=value;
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
},()=>jobs);
initApi();
initFields(()=>jobs);
$('drawer').onclose=render;
$('switch').onclick=$('leave').onclick=()=>switchSpace(!demo);
$('upload').onclick=openResume;
$('add').onclick=()=>openEditor();
$('reset').onclick=()=>{resetFilters();filterResults();};
for (const id of ['search','source','group','order']) $(id).oninput=filterResults;
document.addEventListener('click',event=>{
  const button=event.target.closest('button');
  if (!button) return;
  if (button.hasAttribute('data-close')) return button.closest('dialog').close();
  if (button.dataset.sample) {
    switchSpace(true);
    return openDetail(button.dataset.sample);
  }
  if (button.dataset.save) {
    const job=currentJobs().find(item=>item.id===button.dataset.save);
    if (!job) return;
    const index=[...$('results').querySelectorAll('.saveJob')].indexOf(button);
    job.saved=!job.saved;
    store();
    filterResults();
    const controls=$('results').querySelectorAll('.saveJob');
    (controls[index]||controls[index-1]||$('subnav').querySelector('[aria-pressed=true]')).focus({preventScroll:true});
    showToast(job.saved?'已加入我的收藏':'已取消收藏');
    return;
  }
  if (button.dataset.job) return openDetail(button.dataset.job);
  const action=button.dataset.action;
  if (!action) return;
  if (action==='demo') return switchSpace(true);
  if (action==='sampleResume') {
    $('sampleText').hidden=!$('sampleText').hidden;
    button.querySelector('b').textContent=$('sampleText').hidden?'查看内容':'收起内容';
    button.setAttribute('aria-expanded',!$('sampleText').hidden);
    return;
  }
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
  const stageActions={active:'active',interview:'面试中',prepared:'待手动投递',pending:'待确认'};
  if (stageActions[action]) {
    trackFilter=stageActions[action];
    route='tracking';
    window.scrollTo(0,0);
  }
  if (action==='all'||action==='saved') savedOnly=action==='saved';
  if (action==='reset') resetFilters();
  if (action==='batch') {
    const pending=currentJobs().filter(job=>job.stage==='待确认');
    if (!confirm(`将 ${pending.length} 个岗位标为待手动投递？此操作不会发送简历。`)) return;
    for (const job of pending) job.stage='待手动投递';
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
$('clear').onclick=()=>{
  if (!confirm('清除当前简历和全部复核结果？岗位和求职偏好会保留。')) return;
  personal={text:'',reviews:{}};
  savedSource=null;
  persistResume();
  endCheck();
  switchSpace(false);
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
  if (jobs.some(item=>item.id!==editingId && ((data.url&&item.url===data.url)||['company','title','city','jd'].every(key=>item[key]===data[key])))) {
    $('error').textContent='岗位已存在，请勿重复添加。';return;
  }
  if (editingId) Object.assign(jobs.find(job=>job.id===editingId),data);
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
