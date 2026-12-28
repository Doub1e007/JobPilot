import {catalog} from './cities.js';
import {sources} from './job-sources.js';

const keys=['positions','preferences','jobpilot.profile','jobpilot.versions','jobpilot.collection','jobpilot.companyHistory','jobpilot.research'];
const read=key=>JSON.parse(localStorage.getItem(key)||'null');
const object=value=>value && typeof value==='object' && !Array.isArray(value);
const strings=value=>Array.isArray(value) && value.every(item=>typeof item==='string');
const profile=value=>object(value) && typeof value.text==='string' && object(value.reviews) && value.remember===true && (!value.uncertain || strings(value.uncertain));

export function validateBackup(file) {
  if (file?.format!=='JobPilot/1' || !object(file.data)) throw Error('不是 JobPilot 备份');
  const data=file.data;
  const checks={
    positions:value=>Array.isArray(value) && value.every(job=>object(job) && ['id','title','company','jd'].every(key=>typeof job[key]==='string' && job[key].trim()) &&
      ['city','pay','source','url','feedId','stage','published','recruitType','resumeName','endReason'].every(key=>job[key]==null || typeof job[key]==='string') &&
      (job.practice==null || Array.isArray(job.practice) && job.practice.every(item=>object(item) && Number.isFinite(item.at) && ['question','answer','weak'].every(key=>typeof item[key]==='string'))) &&
      (job.terms==null || object(job.terms) && ['months','monthly'].every(key=>Number.isFinite(Number(job.terms[key])))) &&
      (!job.history || Array.isArray(job.history) && job.history.every(entry=>object(entry) && Number.isFinite(entry.at) && typeof entry.label==='string'))) && new Set(value.map(job=>job.id)).size===value.length,
    preferences:value=>object(value) && strings(value.cities) && value.cities.every(city=>catalog.some(item=>item.name===city)) && strings(value.exclude||[]) && ['targets','blacklist','favor'].every(key=>typeof (value[key]??'')==='string') && ['minimum','ideal'].every(key=>value[key]==null || Number.isFinite(Number(value[key]))),
    'jobpilot.profile':profile,
    'jobpilot.versions':value=>Array.isArray(value) && value.every(profile),
    'jobpilot.collection':value=>object(value) && strings(value.ids) && value.ids.length<=sources.length && value.ids.every(id=>sources.some(source=>source.id===id)) && [1,6,12,24].includes(value.hours) && [10,30,50].includes(value.limit),
    'jobpilot.companyHistory':strings,
    'jobpilot.research':value=>Array.isArray(value) && value.every(item=>object(item) && typeof item.company==='string' && typeof item.note==='string' && ['contract','insurer','evidence','legalName','operation','findings','creditCode'].every(key=>item[key]==null || typeof item[key]==='string'))
  };
  if (!Array.isArray(data.positions)) throw Error('备份缺少岗位列表');
  const rules=data.preferences?.subscriptions??[];
  if (data.preferences?.identity && !['社招','应届','实习'].includes(data.preferences.identity)) throw Error('求职身份无效');
  if (data.preferences?.graduation && !/^\d{4}$/.test(data.preferences.graduation)) throw Error('毕业年份无效');
  if (!Array.isArray(rules) || rules.length>6 || !rules.every(rule=>object(rule) && typeof rule.name==='string' && rule.name.trim() && strings(rule.cities) && rule.cities.every(name=>catalog.some(city=>city.name===name)) && typeof rule.targets==='string' && typeof (rule.employer??'')==='string' && Number.isFinite(Number(rule.minimum)) && Number(rule.minimum)>=0)) throw Error('订阅条件无效');
  if (![undefined,0,4,8,16].includes(data['jobpilot.collection']?.budget)) throw Error('补全数量无效');
  for (const key of keys) if (data[key]!=null && !checks[key](data[key])) throw Error(`备份字段无效：${key}`);
  if (data['jobpilot.collection']) Object.assign(data['jobpilot.collection'],{enabled:false,background:false});
  return data;
}

export function replaceData(data) {
  const prior=keys.map(key=>localStorage.getItem(key));
  for (const key of keys) localStorage.removeItem(key);
  try {
    for (const key of keys) if (data[key]!=null) localStorage.setItem(key,JSON.stringify(data[key]));
  } catch {
    for (const key of keys) localStorage.removeItem(key);
    keys.forEach((key,index)=>{if (prior[index]!=null) localStorage.setItem(key,prior[index]);});
    throw Error('存储空间不足，未恢复备份');
  }
  localStorage.removeItem('jobpilot.collectionReport');
  localStorage.removeItem('jobpilot.skipped');
  localStorage.removeItem('jobpilot.detailAttempts');
  location.reload();
}

export function downloadBackup() {
  const data=Object.fromEntries(keys.map(key=>[key,read(key)]));
  data.positions??=[];
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([JSON.stringify({format:'JobPilot/1',data})],{type:'application/json'}));
  link.download=`JobPilot-${new Date().toISOString().slice(0,10)}.json`;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),1000);
}

export function ask(message,action='确认',preview) {
  const dialog=document.createElement('dialog');
  dialog.innerHTML='<form method="dialog"><h2></h2><p class="longText"></p><footer><button value="cancel">取消</button><button class="primary" value="yes"></button></footer></form>';
  dialog.querySelector('h2').textContent=action;
  dialog.querySelector('p').textContent=message;
  dialog.querySelector('.primary').textContent=action;
  let editor;
  if (preview!==undefined) {
    editor=document.createElement('textarea');
    editor.rows=13;
    editor.style.width='100%';
    editor.setAttribute('aria-label','实际发送内容');
    editor.value=preview;
    dialog.querySelector('footer').before(editor);
  }
  document.body.append(dialog);
  return new Promise(resolve=>{
    dialog.onclose=()=>{
      dialog.remove();
      resolve(dialog.returnValue==='yes'?(editor?.value??true):false);
    };
    dialog.showModal();
  });
}
