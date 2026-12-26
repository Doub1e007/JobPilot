import {companyKey,profileOf,assess,matchesTarget} from './engine.js';

const split=value=>(value||'').split(/[,，、;；\n]/).map(companyKey).filter(Boolean);
const fingerprint=job=>[job.company,job.title,job.city,job.jd].map(companyKey).join('|');

export function jobLink(value) {
  const link=URL.parse(value);
  if (!link) return '';
  if (/(^|\.)(zhipin|liepin)\.com$/.test(link.hostname) && /^\/(job_detail|job|a)\/[\w~-]+\.s?html$/.test(link.pathname)) {
    link.search='';
    link.hash='';
  }
  for (const key of [...link.searchParams.keys()]) if (/^(utm_|gh_src$)/i.test(key)) link.searchParams.delete(key);
  link.searchParams.sort();
  return link.href.replace(/^http:/,'https:');
}

export function mergeFeeds(existing,feeds,prefs,resume,limit,now=Date.now()) {
  const profile=profileOf(resume.text,resume);
  const keywords=split(prefs.targets);
  const indexed=new Map(existing.filter(job=>job.feedId).map(job=>[job.feedId,job]));
  const links=new Set(existing.map(job=>jobLink(job.url)).filter(Boolean));
  const content=new Set(existing.map(fingerprint));
  const updates=new Map();
  const rejected=[];
  const queues=[];
  const reports=[];
  for (const feed of feeds) {
    const report={id:feed.id,error:feed.error,scanned:feed.jobs?.length||0,matched:0,added:0,updated:0,filtered:0,limited:feed.limited,fetchedAt:feed.fetchedAt};
    reports.push(report);
    const queue=[];
    const seenAt=feed.fetchedAt||now;
    const present=new Set((feed.jobs||[]).map(job=>job.feedId));
    if (!feed.error && !feed.limited && present.size) {
      for (const [id,prior] of indexed) {
        if (!id.startsWith(`${feed.id}:`) || present.has(id) || prior.checkedAt>=seenAt) continue;
        updates.set(prior.id,{...prior,checkedAt:seenAt,missingRuns:(prior.missingRuns||0)+1});
      }
    }
    for (const job of feed.jobs||[]) {
      const prior=indexed.get(job.feedId);
      if (prior && (!prior.checkedAt || prior.checkedAt<seenAt)) {
        const next={...prior,checkedAt:seenAt,lastSeen:seenAt,missingRuns:0};
        const changed=['company','pay','title','city','published','url','sourceUpdated'].some(field=>(job[field]||'')!==(prior[field]||'')) || job.jd!==(prior.listingText??prior.jd);
        if (!prior.userEdited && changed) {
          Object.assign(next,job,{changedAt:seenAt});
          if (prior.listingText && job.summary) Object.assign(next,{jd:prior.jd,listingText:job.jd,summary:prior.summary,detailStale:true});
          report.updated++;
        }
        updates.set(prior.id,next);
      }
      const candidate=updates.get(prior?.id)||prior||job;
      const direct=keywords.some(word=>matchesTarget(candidate.title,word));
      const result=assess(candidate,profile,prefs);
      const skip=keywords.length && !direct && (prefs.strictRole || !keywords.some(word=>matchesTarget(candidate.jd,word)));
      if (result.conflicts.length || skip) {
        report.filtered++;
        if (!prior && !result.blocked && !links.has(jobLink(job.url)) && !content.has(fingerprint(job))) rejected.push({job,reason:result.conflicts.join('；')||(job.summary?'摘要未命中关键词，完整要求待核实':'未命中目标关键词'),seenAt,checkDetail:skip && !result.conflicts.length && !prefs.strictRole});
        continue;
      }
      report.matched++;
      if (prior || links.has(jobLink(job.url)) || content.has(fingerprint(job))) continue;
      const score=(direct ? .25 : 0)-result.group*2+result.rank+Math.min(result.hits.length,5)*0.1;
      queue.push({job:{...job,lastSeen:seenAt,checkedAt:seenAt},score,report});
    }
    queues.push(queue.sort((left,right)=>right.score-left.score));
  }
  const additions=[];
  for (let index=0;index<Math.max(0,...queues.map(queue=>queue.length)) && additions.length<limit;index++) {
    for (const queue of queues) {
      if (!queue[index] || additions.length>=limit) continue;
      const {job,report}=queue[index];
      const link=jobLink(job.url),key=fingerprint(job);
      if (links.has(link) || content.has(key)) continue;
      links.add(link);
      content.add(key);
      additions.push({...job,id:crypto.randomUUID(),addedAt:now,stage:''});
      report.added++;
    }
  }
  return {reports,rejected,changed:!!(additions.length||updates.size),added:additions.length,updated:reports.reduce((sum,row)=>sum+row.updated,0),jobs:[...additions,...existing.map(job=>updates.get(job.id)||job)]};
}
