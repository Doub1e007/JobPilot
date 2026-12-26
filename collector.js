import {sources} from './job-sources.js';
import {jobLink,mergeFeeds} from './collect-jobs.js';
import {blockedCompany} from './engine.js';
import {icon} from './visuals.js';

const byId=id=>document.getElementById(id);
const configKey='jobpilot.collection';
const reportKey='jobpilot.collectionReport';
const defaults={enabled:false,ids:sources.map(source=>source.id),hours:6,limit:30};
const config=()=>JSON.parse(localStorage.getItem(configKey)||'null')||defaults;
const last=()=>JSON.parse(localStorage.getItem(reportKey)||'null');
const time=value=>new Date(value).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});

async function download(id,signal) {
  try {
    const response=await fetch('/jobpilot-api/jobs',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({source:id}),signal});
    const data=await response.json();
    if (response.ok && Array.isArray(data.jobs)) return {...data,id};
    return {id,error:data.error||'读取失败'};
  } catch {
    return {id,error:'连接失败，请检查本地服务'};
  }
}

const detailCache=new Map();

function reuseDetails(feeds,existing) {
  const saved=new Set(existing.map(job=>job.feedId));
  for (const [id,entry] of detailCache) if (entry.detailAt+900000<Date.now()) detailCache.delete(id);
  for (const feed of feeds) for (const job of feed.jobs||[]) {
    const entry=detailCache.get(job.feedId);
    if (entry && !saved.has(job.feedId) && entry.listingText===job.jd && entry.sourceUpdated===job.sourceUpdated) Object.assign(job,entry);
  }
}

async function completeCandidates(feeds,preview,signal) {
  const supported=new Set(sources.filter(source=>source.board || source.id==='tencent').map(source=>source.id));
  const listings=new Map(feeds.filter(feed=>supported.has(feed.id)).flatMap(feed=>feed.jobs||[]).filter(job=>job.summary && !job.detailAt).map(job=>[job.feedId,job]));
  const selected=preview.jobs.slice(0,preview.added).map(job=>listings.get(job.feedId)).filter(Boolean);
  const misses=preview.rejected.filter(item=>item.checkDetail && listings.has(item.job.feedId)).map(item=>item.job);
  const queue=[...selected.slice(0,3),...misses,...selected.slice(3)].slice(0,4);
  if (!queue.length) return false;
  const deadline=AbortSignal.any([signal,AbortSignal.timeout(12000)]);
  async function worker() {
    while (queue.length && !deadline.aborted) {
      const job=queue.shift();
      try {
        const response=await fetch('/jobpilot-api/description',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({feedId:job.feedId}),signal:deadline});
        const data=await response.json();
        if (response.ok && data.jd) {
          const entry={listingText:job.jd,sourceUpdated:job.sourceUpdated,jd:data.jd,summary:data.summary,detailAt:Date.now()};
          detailCache.set(job.feedId,entry);
          Object.assign(job,entry);
        }
      } catch {continue;}
    }
  }
  await Promise.all([worker(),worker()]);
  return true;
}

export function initCollector({readJobs,getPreferences,getResume,apply,notify,canRun}) {
  const dialog=byId('collectDialog');
  const list=byId('feedChoices');
  let running=null;
  let rejected=[];
  function showSkipped() {
    const query=byId('skipQuery').value.trim().toLowerCase();
    const blacklist=getPreferences().blacklist;
    const matches=rejected.filter(({job,reason})=>!blockedCompany(job.company,blacklist) && [job.company,job.title,job.city,reason].join(' ').toLowerCase().includes(query));
    byId('skipped').hidden=!rejected.length;
    byId('skipCount').textContent=`本轮过滤记录 · ${matches.length} 条`;
    const rows=byId('skipRows');
    rows.replaceChildren();
    let offset=0;
    const more=document.createElement('button');
    more.textContent='查看更多';
    function append() {
      more.remove();
      for (const entry of matches.slice(offset,offset+20)) {
        const {job,reason,seenAt}=entry;
        const row=document.createElement('p');
        row.textContent=`${job.title} · ${job.company} · ${job.city} · ${job.pay||'薪资待确认'} — ${reason} `;
        const restore=document.createElement('button');
        restore.textContent='找回并收藏';
        restore.onclick=()=>{
          if (running || !canRun() || blockedCompany(job.company,getPreferences().blacklist)) return;
          const jobs=readJobs();
          const prior=jobs.find(item=>item.feedId===job.feedId || jobLink(item.url)===jobLink(job.url));
          if (prior) prior.saved=true;
          else jobs.unshift({...job,id:crypto.randomUUID(),addedAt:Date.now(),stage:'',saved:true,lastSeen:seenAt,checkedAt:seenAt});
          try {apply(jobs);} catch {byId('collectStatus').textContent='未能保存，请检查本地存储空间';return;}
          rejected=rejected.filter(item=>item!==entry);
          showSkipped();
          byId('collectStatus').textContent='已找回，见岗位发现 → 我的收藏';
        };
        row.append(restore);
        rows.append(row);
      }
      offset+=20;
      if (offset<matches.length) rows.append(more);
    }
    more.onclick=append;
    append();
  }
  byId('skipQuery').oninput=showSkipped;
  list.innerHTML=sources.map(source=>`<label><input type="checkbox" value="${source.id}"><b>${source.company}</b><small>${source.area}</small><span></span></label>`).join('');
  function paint() {
    const settings=config(),report=last();
    const enabled=settings.enabled;
    const text=running?'正在同步招聘来源…':report?.error||(!report?'按求职偏好筛选技术岗，自动去重':`${time(report.at)} · 新增 ${report.added} · 更新 ${report.updated}${report.failed?` · ${report.failed} 个来源失败`:''}`);
    for (const bar of document.querySelectorAll('.collectBar')) {
      bar.querySelector('b').textContent=enabled?`自动收集 · 每 ${settings.hours} 小时`:'自动收集岗位';
      bar.querySelector('small').textContent=text;
      const run=bar.querySelector('[data-sync]');
      run.hidden=!enabled;
      run.disabled=!!running;
      bar.querySelector('[data-config]').textContent=enabled?'管理来源':'选择来源';
    }
    byId('collectStatus').textContent=text;
    byId('collectPause').hidden=!enabled;
    byId('collectEnable').disabled=byId('collectOnce').disabled=!!running;
    byId('collectOnce').hidden=enabled;
    byId('collectEnable').textContent=enabled?'保存并更新':'开启自动收集';
    for (const row of list.children) {
      const item=report?.reports?.find(source=>source.id===row.querySelector('input').value);
      const status=row.querySelector('span');
      status.textContent=item?(item.error||`匹配 ${item.matched}/${item.scanned} · 过滤 ${item.filtered??0} · 新增 ${item.added}${item.limited?' · 部分':''}`):'未检查';
      status.title=item?.fetchedAt?`来源读取时间：${time(item.fetchedAt)}`:'';
      status.classList.toggle('failed',!!item?.error);
    }
  }
  function open() {
    const settings=config(),prefs=getPreferences();
    for (const box of list.querySelectorAll('input')) box.checked=settings.ids.includes(box.value);
    byId('collectHours').value=settings.hours;
    byId('collectLimit').value=settings.limit;
    byId('collectScope').textContent=`${prefs.cities.join('、')||'全国'} · ${prefs.targets||'技术岗位'} · ${prefs.strictRole?'仅匹配标题':'标题或职责匹配'}`;
    paint();
    showSkipped();
    dialog.showModal();
  }
  async function execute(manual) {
    const settings=config(),report=last();
    if (!canRun() || running) return;
    if (!manual && (!settings.enabled || (report && Date.now()<report.at+settings.hours*3600000))) return;
    const controller=new AbortController();
    running=controller;
    paint();
    try {
      const feeds=await Promise.all(settings.ids.map(id=>download(id,AbortSignal.any([controller.signal,AbortSignal.timeout(40000)]))));
      if (controller.signal.aborted || !canRun() || JSON.stringify(config())!==JSON.stringify(settings)) return;
      const failed=feeds.filter(feed=>feed.error).length;
      const merge=()=>mergeFeeds(readJobs(),feeds,getPreferences(),getResume(),settings.limit);
      reuseDetails(feeds,readJobs());
      const preview=merge();
      const attempted=await completeCandidates(feeds,preview,controller.signal);
      if (controller.signal.aborted || !canRun() || JSON.stringify(config())!==JSON.stringify(settings)) return;
      const {jobs,added,updated,reports,changed,rejected:skipped}=attempted?merge():preview;
      const result={at:Date.now(),added,updated,reports,failed};
      if (failed===feeds.length) result.error='来源均未连接，原有岗位已保留';
      else if (!reports.some(item=>item.matched)) result.error='没有匹配项，请查看来源状态或调整求职偏好';
      if (changed) apply(jobs);
      if (failed!==feeds.length) {
        rejected=skipped;
        byId('skipQuery').value='';
        showSkipped();
      }
      localStorage.setItem(reportKey,JSON.stringify(result));
      if (!dialog.open && (manual||added||failed)) notify(result.error||`收集完成 · 新增 ${added} 个岗位${failed?'，部分来源失败':''}`);
    } catch {
      const error='同步未完成，请检查浏览器存储空间和本地服务';
      try {localStorage.setItem(reportKey,JSON.stringify({at:Date.now(),error}));} catch {}
      notify(error);
    } finally {
      running=null;
      paint();
    }
  }
  function sync(manual=false) {
    if (running || !canRun() || (!manual && !config().enabled)) return;
    if (!navigator.locks) return execute(manual);
    return navigator.locks.request('jobpilot-collect',{ifAvailable:true},lock=>{
      if (lock) return execute(manual);
      if (manual) notify('另一个窗口正在收集');
    });
  }
  function save(enabled) {
    const ids=Array.from(list.querySelectorAll(':checked'),box=>box.value);
    if (!ids.length) {byId('collectStatus').textContent='请至少选择一个来源';return;}
    localStorage.setItem(configKey,JSON.stringify({ids,enabled,hours:Number(byId('collectHours').value),limit:Number(byId('collectLimit').value)}));
    sync(true);
  }
  byId('collectEnable').onclick=()=>save(true);
  byId('collectOnce').onclick=()=>save(false);
  byId('collectPause').onclick=()=>{
    running?.abort();
    localStorage.setItem(configKey,JSON.stringify({...config(),enabled:false}));
    paint();
    byId('collectStatus').textContent='已暂停，已有岗位不会删除。';
  };
  document.addEventListener('click',event=>{
    if (event.target.closest('[data-config]')) open();
    if (event.target.closest('[data-sync]')) sync(true);
  });
  window.addEventListener('storage',event=>{
    if (event.key===configKey || event.key===null) running?.abort();
    if ([reportKey,configKey,null].includes(event.key)) paint();
  });
  document.addEventListener('visibilitychange',()=>{if (!document.hidden) sync();});
  setInterval(()=>sync(),60000);
  return {paint,sync,bar:()=>`<div class="collectBar">${icon('send')}<div><b></b><small role="status"></small></div><button data-sync>立即更新</button><button data-config></button></div>`};
}
