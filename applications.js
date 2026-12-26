import {assess,companyKey,profileOf} from './engine.js';

export function applicationOptions(job,resumes,prefs) {
  return resumes.filter(resume=>resume.text).map(resume=>{
    const result=assess(job,profileOf(resume.text,resume),prefs);
    const {hits,missing,group,rank,reason}=result;
    const focus=hits.slice(0,3).join('、');
    const intro=focus?`我的简历中提到了${focus}，希望了解这些技术在团队中的实际应用。`:'';
    const greeting=`您好，我想应聘贵公司的「${job.title}」。${intro}方便介绍一下这个岗位目前负责的项目和招聘进度吗？`;
    return {name:resume.name||'当前简历',hits,missing,group,rank,reason,greeting};
  }).sort((left,right)=>left.group-right.group || right.rank-left.rank);
}

const employer=name=>companyKey(name).replace(/(?:股份)?有限(?:责任)?公司$/,'');
const role=title=>companyKey(title).replace(/高级|中级|初级|资深|工程师|开发|研发|[\s·()\-]/g,'');

export function relatedApplications(job,jobs) {
  const title=role(job.title);
  const company=employer(job.company);
  if (!company || title.length<2) return [];
  return jobs.filter(item=>{
    if (item.id===job.id || !(item.appliedAt || ['已投递','已沟通','面试中'].includes(item.stage))) return false;
    if (employer(item.company)!==company) return false;
    const other=role(item.title);
    return other.length>=2 && (other.includes(title)||title.includes(other));
  });
}
