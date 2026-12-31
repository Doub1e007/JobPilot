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
    if (result.access.stop) return {label,reason:result.access.stop};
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
  const reasons={};
  let duplicates=0,overflow=0;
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
      const candidate=updates.get(prior?.id)||prior||{...job,lastSeen:seenAt};
      const result=assess(candidate,profile,prefs);
      const skip=!result.targetMatch;
      if (job.summary && !job.detailAt && !candidate.userEdited && (!prior || candidate.summary || candidate.detailStale) && !result.blocked && !result.access.stop && (!result.conflicts.length || candidate.detailStale)) {
        candidates.push({job,priority:prior?2:skip?0:1,rank:result.rank+(result.direct ? .3 : result.potential ? 3 : 0)+(prior?.saved || prior?.stage?4:0)});
      }
      if (result.conflicts.length || skip) {
        report.filtered++;
        const cause=filterCause(result,job);
        reasons[cause]=(reasons[cause]||0)+1;
        if (!prior && !result.blocked && !links.has(jobLink(job.url)) && !content.has(fingerprint(job))) rejected.push({job,reason:result.conflicts.join('；')||(job.summary?'摘要未命中关键词，完整要求待核实':'未命中目标关键词'),seenAt});
        continue;
      }
      report.matched++;
      if (!candidate.summary && !candidate.detailStale) report.complete++;
      if (result.group<2) report.ready++;
      if (result.expanded) report.expanded++;
      if (prior || links.has(jobLink(job.url)) || content.has(fingerprint(job))) {duplicates++;continue;}
      const score=(result.direct ? .25 : 0)+result.rank+Math.min(result.hits.length,5)*0.1;
      queue.push({job:{...job,lastSeen:seenAt,checkedAt:seenAt},group:result.group,usable:result.access.usable,expanded:!!result.expanded,score,report});
    }
    queue.sort((left,right)=>left.group-right.group || right.score-left.score);
    queue.forEach((item,index)=>pool.push({...item,score:item.score+.12/(index+1)}));
  }
  const additions=[];
  const coverage={complete:0,usable:0,ready:0,expanded:0};
  pool.sort((left,right)=>left.group-right.group || right.score-left.score);
  for (const {job,report,group,expanded,usable} of pool) {
    const link=jobLink(job.url),key=fingerprint(job);
    if (indexed.has(job.feedId) || link && links.has(link) || content.has(key)) {duplicates++;continue;}
    indexed.set(job.feedId,job);
    if (link) links.add(link);
    content.add(key);
    if (additions.length>=limit) {overflow++;continue;}
    additions.push({...job,id:crypto.randomUUID(),addedAt:now,stage:''});
    if (usable) coverage.usable++;
    if (!job.summary) coverage.complete++;
    if (group<2) coverage.ready++;
    if (expanded) coverage.expanded++;
    report.added++;
  }
  return {reports,coverage,reasons,duplicates,overflow,rejected,candidates,changed:!!(additions.length||updates.size),added:additions.length,updated:reports.reduce((sum,row)=>sum+row.updated,0),jobs:[...additions,...existing.map(job=>updates.get(job.id)||job)]};
}

function filterCause(result,job) {
  if (result.blocked) return '排除公司';
  if (result.access.stop) return '已停招或过期';
  const reason=result.conflicts[0]||'';
  if (/地点/.test(reason)) return '城市不符';
  if (/薪资/.test(reason)) return '低于薪资底线';
  if (/校招|实习|毕业/.test(reason)) return '招聘身份不符';
  if (/经验|学历|简历为/.test(reason)) return '年限或学历不符';
  if (/公司不符/.test(reason)) return '订阅公司不符';
  if (reason && !/目标岗位/.test(reason)) return '其他硬性条件';
  return job.summary?'摘要未命中':'方向不符';
}

export function collectionSummary(report) {
  if (!report?.reports) return '';
  const {coverage,reasons={},reports,duplicates,overflow,failed,added}=report;
  const scanned=reports.reduce((total,item)=>total+item.scanned,0);
  const top=Object.entries(reasons).sort((left,right)=>right[1]-left[1]).slice(0,4);
  const facts=[`读取 ${scanned} 条，去重新增 ${added} 条`,duplicates && `已有或重复 ${duplicates} 条`,overflow && `本轮上限外 ${overflow} 条`];
  if (added && coverage) facts.push(`完整正文 ${coverage.complete} 条`,coverage.usable!=null && `有直达入口且时效检查通过 ${coverage.usable} 条`,`优先或可尝试 ${coverage.ready} 条`,`相关方向补充 ${coverage.expanded} 条`);
  if (top.length) facts.push('主要过滤原因：'+top.map(([name,count])=>`${name} ${count}`).join('、'));
  if (failed) facts.push(`${failed} 个来源失败，请重试或换来源`);
  if (!added && failed!==reports.length) {
    if (duplicates) facts.push('已收录的职位不会重复添加，可到岗位发现查看');
    else if (!scanned) facts.push('当前来源没有返回可用技术岗位，请增加来源或手动导入');
    else if (top[0]?.[0]==='摘要未命中') facts.push('可增加补全数量，或粘贴完整要求');
    else facts.push('可在近期过滤记录中找回岗位，或调整偏好');
  }
  return facts.filter(Boolean).join(' · ');
}
