import {companyKey,profileOf,assess,matchesTarget} from './engine.js';

const split=value=>(value||'').split(/[,，、;；\n]/).map(companyKey).filter(Boolean);
const fingerprint=job=>[job.company,job.title,job.city,job.jd].map(companyKey).join('|');

export function jobLink(value) {
  const link=URL.parse(value);
  if (!link) return '';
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
  const queues=[];
  const reports=[];
  for (const feed of feeds) {
    const report={id:feed.id,error:feed.error,scanned:feed.jobs?.length||0,matched:0,added:0,updated:0,limited:feed.limited,fetchedAt:feed.fetchedAt};
    reports.push(report);
    const queue=[];
    for (const job of feed.jobs||[]) {
      const prior=indexed.get(job.feedId);
      if (prior && !prior.userEdited && ['company','pay','title','jd','city','published','url','summary'].some(field=>job[field]!==prior[field])) {
        updates.set(prior.id,{...prior,...job});
        report.updated++;
      }
      if (prefs.cities.length && !job.city.split('、').some(city=>prefs.cities.includes(city))) continue;
      const direct=keywords.some(word=>matchesTarget(job.title,word));
      if (keywords.length && !direct && (prefs.strictRole || !keywords.some(word=>matchesTarget(job.jd,word)))) continue;
      const result=assess(job,profile,prefs);
      if (result.conflicts.length) continue;
      report.matched++;
      if (prior || links.has(jobLink(job.url)) || content.has(fingerprint(job))) continue;
      const score=(direct?10:0)+result.rank+Math.min(result.hits.length,5)*0.1;
      queue.push({job,score,report});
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
  return {reports,added:additions.length,updated:updates.size,jobs:[...additions,...existing.map(job=>updates.get(job.id)||job)]};
}
