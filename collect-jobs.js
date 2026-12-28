import {companyKey,profileOf,assess,feedbackFor,parsePosting,recommendations} from './engine.js';
import {original} from './career.js';

const fingerprint=job=>job.summary && job.feedId?`summary:${job.feedId}`:[job.company,job.title,(job.city||'').split(/[、,，/]/).sort().join('、'),job.jd].map(companyKey).join('|');
export const sourceSnapshot=job=>JSON.stringify([job.company,job.title,job.pay,job.city,job.published,job.url,job.sourceUpdated,job.listingText??job.jd,...(job.cityNote?[job.cityNote]:[])]);

export function jobLink(value) {
  const link=URL.parse(value);
  if (!link) return '';
  const amazonId=link.hostname==='www.amazon.jobs'?link.pathname.match(/^\/[\w-]+\/jobs\/((?:SF)?\d+)(?:\/|$)/):
    link.hostname==='atoz.amazon' && link.pathname.match(/^\/[\w-]+\/jobs\/job\/((?:SF)?\d+)(?:\/|$)/);
  if (amazonId) return `https://www.amazon.jobs/en/jobs/${amazonId[1]}`;
  if (/(^|\.)(zhipin|liepin)\.com$/.test(link.hostname) && /^\/(job_detail|job|a)\/[\w~-]+\.s?html$/.test(link.pathname)) {
    link.search='';
    link.hash='';
  }
  for (const key of [...link.searchParams.keys()]) if (/^(utm_|gh_src$)/i.test(key)) link.searchParams.delete(key);
  link.searchParams.sort();
  return link.href.replace(/^http:/,'https:');
}

export function previewPostings(text,existing,prefs,resume) {
  const blocks=text.split(/^[ \t]*-{3,}[ \t]*\r?$/m).map(block=>block.trim()).filter(Boolean);
  if (!blocks.length || blocks.length>50 || text.length>400000) throw Error('请粘贴 1–50 条招聘正文，合计不超过 40 万字');
  const profile=profileOf(resume.text,resume);
  const links=new Set(existing.map(job=>jobLink(job.url)).filter(Boolean));
  const content=new Set(existing.map(fingerprint));
  return blocks.map((jd,index)=>{
    const job={city:'',source:'其他',jd,...parsePosting(jd)};
    const label=`${index+1}. ${job.company||'缺公司'} · ${job.title||'缺职位名称'}`;
    if (!job.company || !job.title || job.url && !original(job.url)) return {label,reason:'请核对公司、职位名称和详情链接'};
    if (job.url) {
      const host=URL.parse(job.url).hostname;
      if (/(^|\.)zhipin\.com$/.test(host)) job.source='BOSS直聘';
      if (/(^|\.)liepin\.com$/.test(host)) job.source='猎聘';
    }
    const key=fingerprint(job),link=jobLink(job.url);
    if (content.has(key) || link && links.has(link)) return {label,reason:'重复岗位'};
    content.add(key);
    if (link) links.add(link);
    const result=assess(job,profile,prefs);
    if (result.blocked) return {label,reason:'公司在排除名单中'};
    return {label,job,checked:!result.conflicts.length && result.targetMatch,reason:`${recommendations[result.group]} · ${result.reason}`};
  });
}

export function mergeFeeds(existing,feeds,prefs,resume,limit,now=Date.now()) {
  const profile=profileOf(resume.text,resume);
  profile.votes=feedbackFor(existing);
  const indexed=new Map(existing.filter(job=>job.feedId).map(job=>[job.feedId,job]));
  const links=new Set(existing.map(job=>jobLink(job.url)).filter(Boolean));
  const content=new Set(existing.map(fingerprint));
  const updates=new Map();
  const rejected=[];
  const candidates=[];
  const pool=[];
  const reports=[];
  for (const feed of feeds) {
    const report={id:feed.id,error:feed.error,scanned:feed.jobs?.length||0,matched:0,complete:0,ready:0,expanded:0,added:0,updated:0,filtered:0,limited:feed.limited,fetchedAt:feed.fetchedAt};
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
      const freshDetail=job.detailAt && job.detailAt>(prior?.detailAt||0) && !(prior?.checkedAt>seenAt);
      if (prior && (!prior.checkedAt || prior.checkedAt<seenAt || freshDetail)) {
        const next={...prior,checkedAt:seenAt,lastSeen:seenAt,missingRuns:0};
        const signature=sourceSnapshot(job);
        const changed=signature!==(prior.userEdited?prior.sourceVersion:sourceSnapshot(prior));
        if (prior.userEdited) {
          if (changed && prior.sourceVersion) Object.assign(next,{changedAt:seenAt,detailStale:true});
          next.sourceVersion=signature;
        } else if (changed || freshDetail) {
          Object.assign(next,job,{changedAt:changed?seenAt:prior.changedAt,detailStale:false});
          if (prior.listingText && job.summary && !freshDetail) Object.assign(next,{jd:prior.jd,listingText:job.jd,summary:prior.summary,detailStale:true});
          report.updated++;
        }
        updates.set(prior.id,next);
      }
      const candidate=updates.get(prior?.id)||prior||job;
      const result=assess(candidate,profile,prefs);
      const skip=!result.targetMatch;
      if (job.summary && !job.detailAt && !candidate.userEdited && (!prior || candidate.summary || candidate.detailStale) && !result.blocked && (!result.conflicts.length || candidate.detailStale)) {
        candidates.push({job,priority:prior?2:skip?0:1,rank:result.rank+(result.direct ? .3 : result.potential ? .25 : 0)});
      }
      if (result.conflicts.length || skip) {
        report.filtered++;
        if (!prior && !result.blocked && !links.has(jobLink(job.url)) && !content.has(fingerprint(job))) rejected.push({job,reason:result.conflicts.join('；')||(job.summary?'摘要未命中关键词，完整要求待核实':'未命中目标关键词'),seenAt});
        continue;
      }
      report.matched++;
      if (!candidate.summary && !candidate.detailStale) report.complete++;
      if (result.group<2) report.ready++;
      if (result.expanded) report.expanded++;
      if (prior || links.has(jobLink(job.url)) || content.has(fingerprint(job))) continue;
      const score=(result.direct ? .25 : 0)+result.rank+Math.min(result.hits.length,5)*0.1;
      queue.push({job:{...job,lastSeen:seenAt,checkedAt:seenAt},group:result.group,expanded:!!result.expanded,score,report});
    }
    queue.sort((left,right)=>left.group-right.group || right.score-left.score);
    queue.forEach((item,index)=>pool.push({...item,score:item.score+.12/(index+1)}));
  }
  const additions=[];
  const coverage={complete:0,ready:0,expanded:0};
  pool.sort((left,right)=>left.group-right.group || right.score-left.score);
  for (const {job,report,group,expanded} of pool) {
    if (additions.length>=limit) break;
    const link=jobLink(job.url),key=fingerprint(job);
    if (indexed.has(job.feedId) || link && links.has(link) || content.has(key)) continue;
    indexed.set(job.feedId,job);
    if (link) links.add(link);
    content.add(key);
    additions.push({...job,id:crypto.randomUUID(),addedAt:now,stage:''});
    if (!job.summary) coverage.complete++;
    if (group<2) coverage.ready++;
    if (expanded) coverage.expanded++;
    report.added++;
  }
  return {reports,coverage,rejected,candidates,changed:!!(additions.length||updates.size),added:additions.length,updated:reports.reduce((sum,row)=>sum+row.updated,0),jobs:[...additions,...existing.map(job=>updates.get(job.id)||job)]};
}
