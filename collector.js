import {sources} from './job-sources.js';
import {mergeFeeds} from './collect-jobs.js';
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

export function initCollector({readJobs,getPreferences,getResume,apply,notify,canRun}) {
  const dialog=byId('collectDialog');
  const list=byId('feedChoices');
  let running=null;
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
      status.textContent=item?(item.error||`匹配 ${item.matched}/${item.scanned} · 新增 ${item.added}${item.limited?' · 部分':''}`):'未检查';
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
      const {jobs,added,updated,reports}=mergeFeeds(readJobs(),feeds,getPreferences(),getResume(),settings.limit);
      const result={at:Date.now(),added,updated,reports,failed};
      if (failed===feeds.length) result.error='来源均未连接，原有岗位已保留';
      else if (!reports.some(item=>item.matched)) result.error='没有匹配项，请查看来源状态或调整求职偏好';
      if (added||updated) apply(jobs);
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
