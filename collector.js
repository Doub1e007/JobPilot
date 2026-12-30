import {sources} from './job-sources.js';
import {jobLink,mergeFeeds} from './collect-jobs.js';
import {blockedCompany} from './engine.js';
import {icon} from './visuals.js';

const byId=id=>document.getElementById(id);
const configKey='jobpilot.collection';
const reportKey='jobpilot.collectionReport';
const skipKey='jobpilot.skipped';
const attemptsKey='jobpilot.detailAttempts';
const recentSkipped=()=>JSON.parse(localStorage.getItem(skipKey)||'[]').filter(entry=>entry.seenAt>Date.now()-7*86400000);
function rememberSkipped(entries) {
  const records=entries.slice(0,80).map(({job,reason,seenAt})=>({reason,seenAt,job:{...job,jd:job.jd.slice(0,1000),summary:job.summary || job.jd.length>1000,listingText:undefined,detailAt:undefined}}));
  try {localStorage.setItem(skipKey,JSON.stringify(records));} catch {localStorage.removeItem(skipKey);}
}
const defaults={enabled:false,ids:sources.map(source=>source.id),hours:6,limit:30};
const config=()=>JSON.parse(localStorage.getItem(configKey)||'null')||defaults;
const last=()=>JSON.parse(localStorage.getItem(reportKey)||'null');
const time=value=>new Date(value).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});

async function download(id,signal,since) {
  try {
    const response=await fetch('/jobpilot-api/jobs',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({source:id,since}),signal});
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

async function completeCandidates(preview,signal,budget) {
  const supported=new Set(sources.filter(source=>source.board || source.id==='tencent').map(source=>source.id));
  const history=JSON.parse(localStorage.getItem(attemptsKey)||'[]').filter(([,at])=>at>Date.now()-86400000);
  const attempts=new Map(history);
  const pools=[[],[],[]];
  for (const item of preview.candidates) {
    if (supported.has(item.job.feedId.split(':')[0])) pools[item.priority].push(item);
  }
  const queue=[];
  for (const pool of pools) pool.sort((left,right)=>(attempts.get(left.job.feedId)||0)-(attempts.get(right.job.feedId)||0) || right.rank-left.rank);
  while (queue.length<budget && pools.some(pool=>pool.length)) {
    for (const index of [1,0,2,1]) if (pools[index].length && queue.length<budget) queue.push(pools[index].shift().job);
  }
  const stats={attempted:0,completed:0};
  if (!queue.length) return stats;
  const deadline=AbortSignal.any([signal,AbortSignal.timeout(24000)]);
  async function worker() {
    while (queue.length && !deadline.aborted) {
      const job=queue.shift();
      attempts.set(job.feedId,Date.now());
      stats.attempted++;
      byId('collectStatus').textContent=`正在补全职责与要求 · ${stats.attempted}/${stats.attempted+queue.length}`;
      try {
        const response=await fetch('/jobpilot-api/description',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({feedId:job.feedId}),signal:deadline});
        const data=await response.json();
        if (response.ok && data.jd) {
          const entry={listingText:job.jd,sourceUpdated:job.sourceUpdated,jd:data.jd,summary:data.summary,detailAt:Date.now()};
          detailCache.set(job.feedId,entry);
          Object.assign(job,entry);
          if (!entry.summary) stats.completed++;
        }
      } catch {continue;}
    }
  }
  await Promise.all([worker(),worker()]);
  if (!signal.aborted) {
    try {localStorage.setItem(attemptsKey,JSON.stringify([...attempts].sort((left,right)=>right[1]-left[1]).slice(0,1500)));} catch {localStorage.removeItem(attemptsKey);}
  }
  return stats;
}

export function initCollector({readJobs,getPreferences,getResume,apply,notify,canRun}) {
  const dialog=byId('collectDialog');
  const list=byId('feedChoices');
  let running=null;
  let saving=false;
  async function background(action,settings={}) {
    const response=await fetch('/jobpilot-api/background',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,ids:settings.ids,hours:settings.hours}),signal:AbortSignal.timeout(6000)});
    if (!response.ok) throw Error('本地服务不可用');
    const status=await response.json();
    byId('backgroundState').textContent=status.active?'后台读取已开启'+(status.lastRun?` · 上次 ${time(status.lastRun)} · ${status.failed} 个来源失败`:'，等待下一轮'):'后台读取未运行';
    return status;
  }
  async function stop() {
    running?.abort();
    if (config().background) await background('stop');
  }
  let rejected=recentSkipped();
  function showSkipped() {
    const query=byId('skipQuery').value.trim().toLowerCase();
    const blacklist=getPreferences().blacklist;
    const matches=rejected.filter(({job,reason})=>!blockedCompany(job.company,blacklist) && [job.company,job.title,job.city,reason].join(' ').toLowerCase().includes(query));
    byId('skipped').hidden=!rejected.length;
    byId('skipCount').textContent=`近期过滤记录 · ${matches.length} 条`;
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
          rememberSkipped(rejected);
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
  const additions=new Set(sources.filter(source=>source.added).map(source=>source.id));
  const newBoxes=[...list.querySelectorAll('input')].filter(box=>additions.has(box.value));
  function showNewSources() {
    const count=newBoxes.filter(box=>!box.checked).length;
    byId('selectNewFeeds').hidden=!count;
    byId('selectNewFeeds').textContent=`勾选新增来源（${count}）`;
  }
  list.onchange=showNewSources;
  byId('selectNewFeeds').onclick=()=>{
    for (const box of newBoxes) box.checked=true;
    showNewSources();
  };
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
    byId('collectStatus').textContent=text+(!running && report?.attempted?` · 补全 ${report.completed}/${report.attempted}`:'');
    const coverage=report?.coverage;
    byId('collectYield').hidden=!coverage || !report.added;
    if (coverage) byId('collectYield').textContent=`上次去重新增 ${report.added} 个，其中完整正文 ${coverage.complete} 个，优先考虑或可以尝试 ${coverage.ready} 个，相关方向补充 ${coverage.expanded} 个。`;
    byId('collectPause').hidden=!enabled;
    byId('collectEnable').disabled=byId('collectOnce').disabled=!!running || saving;
    byId('collectPause').disabled=saving;
    byId('collectOnce').hidden=enabled;
    byId('collectEnable').textContent=enabled?'保存并更新':'开启自动收集';
    for (const row of list.children) {
      const item=report?.reports?.find(source=>source.id===row.querySelector('input').value);
      const status=row.querySelector('span');
      status.textContent=item?(item.error||`匹配 ${item.matched}/${item.scanned}${item.complete!=null?` · 完整 ${item.complete}`:''} · 新增 ${item.added}${item.limited?' · 部分':''}`):'未检查';
      status.title=item?.fetchedAt?`来源读取时间：${time(item.fetchedAt)} · 过滤 ${item.filtered??0}${item.ready!=null?` · 可考虑 ${item.ready} · 相关方向 ${item.expanded}`:''}`:'';
      status.classList.toggle('failed',!!item?.error);
    }
  }
  function open() {
    const settings=config(),prefs=getPreferences();
    for (const box of list.querySelectorAll('input')) box.checked=settings.ids.includes(box.value);
    showNewSources();
    byId('collectHours').value=settings.hours;
    byId('collectLimit').value=settings.limit;
    byId('detailBudget').value=settings.budget??8;
    byId('backgroundFeeds').checked=!!settings.background;
    byId('backgroundState').textContent='';
    if (settings.background) background('status').catch(()=>byId('backgroundState').textContent='无法确认后台状态，请检查本地服务');
    byId('collectScope').textContent=(prefs.subscriptions?.length?prefs.subscriptions.map(rule=>rule.name).join(' / '):`${prefs.cities.join('、')||'全国'} · ${prefs.targets||'技术岗位'}`)+` · ${prefs.strictRole?'仅匹配标题':'标题、正文或相关方向'}`;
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
      const since=!manual && settings.background?report?.at:undefined;
      const feeds=await Promise.all(settings.ids.map(id=>download(id,AbortSignal.any([controller.signal,AbortSignal.timeout(40000)]),since)));
      if (controller.signal.aborted || !canRun() || JSON.stringify(config())!==JSON.stringify(settings)) return;
      const failed=feeds.filter(feed=>feed.error).length;
      const merge=()=>mergeFeeds(readJobs(),feeds,getPreferences(),getResume(),settings.limit);
      reuseDetails(feeds,readJobs());
      const preview=merge();
      const stats=await completeCandidates(preview,controller.signal,settings.budget??8);
      if (controller.signal.aborted || !canRun() || JSON.stringify(config())!==JSON.stringify(settings)) return;
      const {jobs,added,updated,reports,coverage,changed,rejected:skipped}=stats.attempted?merge():preview;
      const result={at:Date.now(),added,updated,reports,coverage,failed,...stats};
      if (failed===feeds.length) result.error='来源均未连接，原有岗位已保留';
      else if (!reports.some(item=>item.matched)) result.error='没有匹配项，请查看来源状态或调整求职偏好';
      const previousSkipped=recentSkipped();
      if (changed) {
        try {apply(jobs);} catch (error) {
          if (error.name!=='QuotaExceededError') throw error;
          localStorage.removeItem(skipKey);
          apply(jobs);
        }
      }
      if (failed!==feeds.length) {
        const seen=new Set([...jobs,...skipped.map(item=>item.job)].map(job=>job.feedId));
        rejected=[...skipped,...previousSkipped.filter(item=>!seen.has(item.job.feedId))];
        rememberSkipped(rejected);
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
    if (running || saving || !canRun() || (!manual && !config().enabled)) return;
    if (!navigator.locks) return execute(manual);
    return navigator.locks.request('jobpilot-collect',{ifAvailable:true},lock=>{
      if (lock) return execute(manual);
      if (manual) notify('另一个窗口正在收集');
    });
  }
  async function save(enabled) {
    const ids=Array.from(list.querySelectorAll(':checked'),box=>box.value);
    if (!ids.length) {byId('collectStatus').textContent='请至少选择一个来源';return;}
    const settings={ids,enabled,hours:Number(byId('collectHours').value),limit:Number(byId('collectLimit').value),budget:Number(byId('detailBudget').value),background:enabled && byId('backgroundFeeds').checked};
    saving=true;
    paint();
    try {
      if (settings.background) await background('start',settings);
      else if (config().background) await background('stop');
      localStorage.setItem(configKey,JSON.stringify(settings));
    } catch {
      if (settings.background) await background('stop').catch(()=>{});
      byId('backgroundState').textContent='保存失败，请检查本地服务和浏览器存储空间';
      return;
    } finally {saving=false;paint();}
    sync(true);
  }
  byId('collectEnable').onclick=()=>save(true);
  byId('collectOnce').onclick=()=>save(false);
  byId('collectPause').onclick=async()=>{
    try {await stop();} catch {byId('backgroundState').textContent='未确认暂停，请停止本地服务或重试';return;}
    byId('backgroundFeeds').checked=false;
    localStorage.setItem(configKey,JSON.stringify({...config(),enabled:false,background:false}));
    paint();
    byId('collectStatus').textContent='已暂停，已有岗位不会删除。';
  };
  document.addEventListener('click',event=>{
    if (event.target.closest('[data-config]')) open();
    if (event.target.closest('[data-sync]')) sync(true);
  });
  window.addEventListener('storage',event=>{
    if (event.key===skipKey || event.key===null) {rejected=recentSkipped();showSkipped();}
    if (event.key===configKey || event.key===null) running?.abort();
    if ([reportKey,configKey,null].includes(event.key)) paint();
  });
  document.addEventListener('visibilitychange',()=>{if (!document.hidden) sync();});
  setInterval(()=>sync(),60000);
  return {open,paint,sync,stop,bar:()=>`<div class="collectBar">${icon('send')}<div><b></b><small role="status"></small></div><button data-sync>立即更新</button><button data-config></button></div>`};
}
