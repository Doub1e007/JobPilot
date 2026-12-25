import {skills} from './engine.js';

export function recruiting(job) {
  const text=`${job.title} ${job.jd}`;
  const years=[...text.matchAll(/(20\d{2})\s*(?:届|年毕业)/g)].map(match=>match[1]);
  for (const match of text.matchAll(/(?<!\d)(\d{2})\s*(?:届|校招)/g)) years.push(`20${match[1]}`);
  const intern=/实习|\bintern(ship)?\b/i.test(job.title) || /招聘实习生|实习岗位/.test(job.jd);
  const graduate=/应届|new grad|graduate program/i.test(text) || years.length>0;
  const campus=intern || graduate || /校招|校园招聘/.test(text) || job.feedId?.startsWith('boss-campus:');
  const social=job.feedId?.startsWith('tencent:') || /社招|社会招聘|[1-9]\d*\s*年(?:以上|工作经验|开发经验)/.test(text);
  const type=job.recruitType || (social && campus?'待确认':social?'社会招聘':campus?'校园招聘':'待确认');
  return {type,years:[...new Set(years)],intern,graduate};
}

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
    const time=job.nextAt?Date.parse(job.nextAt):job.stage==='已投递' && last?last+5*86400000:NaN;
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
