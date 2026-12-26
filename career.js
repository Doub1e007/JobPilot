import {skills} from './engine.js';

export {recruiting} from './eligibility.js';

export function original(value) {
  const url=URL.parse(value);
  if (!url || !/^https?:$/.test(url.protocol) || url.username || url.password) return '';
  if (/(^|\.)zhipin\.com$/.test(url.hostname)) return /^\/job_detail\/[\w~-]+\.html$/.test(url.pathname)?url.href:'';
  if (/(^|\.)liepin\.com$/.test(url.hostname)) return /^\/(?:job|a)\/[\w-]+\.shtml$/.test(url.pathname)?url.href:'';
  if (/^\/(?:index\.html?|jobs?|careers?|search|positions?)?\/?$/i.test(url.pathname) && !/(?:jobid|postid|gh_jid|id)=/i.test(url.search+url.hash)) return '';
  return url.href;
}

export function evidenceFor(text,terms) {
  const lines=text.split(/[。；\n]/).map(line=>line.trim()).filter(Boolean);
  const remaining=new Set(terms), evidence=[];
  for (const line of lines) {
    if (!remaining.size) break;
    const found=skills(line).filter(term=>remaining.delete(term));
    if (found.length) evidence.push([found.join('、'),line]);
  }
  return evidence;
}

export function recordStage(job,stage,resume,outcome='') {
  if (stage===job.stage && outcome===(job.outcome||'')) return;
  const at=Date.now();
  (job.history??=[]).push({at,label:outcome || stage || '移出追踪'});
  if (stage==='已投递') {
    job.appliedAt=at;
    job.resumeName??=resume.name||'';
  }
  if (!stage || stage==='已结束') job.nextAt='';
  job.stage=stage;
  job.outcome=outcome;
}

export function agenda(jobs) {
  return jobs.filter(job=>job.stage && job.stage!=='已结束').map(job=>{
    const last=job.history?.at(-1)?.at || job.appliedAt;
    const days={'已投递':5,'已沟通':3,'面试中':3}[job.stage];
    const time=job.nextAt?Date.parse(job.nextAt):days && last?last+days*86400000:NaN;
    return {job,time,label:job.nextAt?job.eventType||'跟进':'建议跟进'};
  }).filter(item=>Number.isFinite(item.time)).sort((left,right)=>left.time-right.time);
}

export function calendar(events) {
  const stamp=time=>new Date(time).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
  const escape=value=>String(value).replace(/\\/g,'\\\\').replace(/\r\n?|\n/g,'\\n').replace(/[,;]/g,'\\$&');
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//JobPilot//Agenda//ZH'];
  for (const {job,time,label} of events) {
    lines.push('BEGIN:VEVENT',`UID:${escape(job.id)}-${time}@jobpilot.local`,`DTSTAMP:${stamp(Date.now())}`,
      `DTSTART:${stamp(time)}`,`SUMMARY:${escape(`${label} · ${job.company} · ${job.title}`)}`,
      'BEGIN:VALARM','TRIGGER:-PT30M','ACTION:DISPLAY',`DESCRIPTION:${escape(label)}`,'END:VALARM','END:VEVENT');
  }
  lines.push('END:VCALENDAR','');
  const encoder=new TextEncoder();
  return lines.map(line=>{
    let folded='',bytes=0;
    for (const char of line) {
      const size=encoder.encode(char).length;
      if (bytes+size>75) {folded+='\r\n ';bytes=1;}
      folded+=char;
      bytes+=size;
    }
    return folded;
  }).join('\r\n');
}
