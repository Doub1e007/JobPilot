import {assess,companyKey,profileOf} from './engine.js';

export function applicationOptions(job,resumes,prefs) {
  return resumes.filter(resume=>resume.text).map(resume=>{
    const profile=profileOf(resume.text,resume);
    const result=assess(job,profile,prefs);
    const {hits,missing,group,rank,reason,experienceMatch}=result;
    const years=profile.years>0?`我有 ${profile.years} 年工作经验。`:'';
    const excerpt=experienceMatch.related.find(item=>item.line.length<=105 && !/@|\d{8,}|微信|手机号|电话|住址|身份证/.test(item.line));
    const intro=years+(excerpt?`${excerpt.line.replace(/^[•·\-\s]+/,'')}。`:'');
    const greeting=`您好，看到贵司在招${job.title}。${intro}想了解下这个岗位还在招吗？`;
    const drafts={首次沟通:greeting,邮件投递:`您好！\n\n我想应聘贵司的${job.title}。${intro}\n希望有机会进一步交流，感谢您的时间。`,
      内推请求:`你好，想请教下${job.company}的${job.title}。${intro}如果你觉得方向合适，方便帮忙内推吗？`,
      进度跟进:`您好，想跟进一下${job.title}的招聘进度。是否还有我需要补充的材料？谢谢！`,
      确认条件:`您好，想确认一下${job.title}的实际工作地点、劳动合同签约主体和固定月薪范围，方便介绍一下吗？`,
      面试致谢:`您好，感谢您抽时间交流${job.title}的工作内容。请问后续还有哪些环节，预计什么时候会有反馈？`};
    return {name:resume.name||'当前简历',resume,hits,missing,group,rank,reason,greeting,drafts,experienceMatch};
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
