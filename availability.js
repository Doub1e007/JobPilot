const day=86400000;
const closed=/(?:本|该|此)?(?:岗位|职位|招聘|投递|申请)?(?:已经|现已|已)(?:暂停招聘|停止招聘|结束招聘|关闭招聘|停止招募|停止投递|停止接收简历|下架|招满|停招|过期|失效)|(?:岗位|职位|招聘|申请|投递)(?:现已|已|已经)?(?:结束|关闭|截止|暂停|停止|下线)(?!时间|日期|日|于|前|后|[：:])|(?:^|[【\[（(\s])(?:停止招聘|暂停招聘|已关闭|已截止|已结束|已下线)(?:$|[】\]）)\s。])|(?:position|job|vacancy|posting|applications?) (?:is |are |has been |have been )?(?:closed|filled|expired|no longer available)|no longer accepting applications/i;
const deadline=/(?:(?:投递|报名|招聘|申请|简历接收|岗位|职位)截止(?:日期|时间|日)?|(?:applications? deadline|closing date|apply by))\s*[:：为至]?\s*(20\d\d)[年.\/-](\d{1,2})[月.\/-](\d{1,2})日?(?:\s+(\d{1,2}):(\d\d))?/gi;

export function original(value) {
  const url=URL.parse(value);
  if (!url || !/^https?:$/.test(url.protocol) || url.username || url.password) return '';
  if (/(^|\.)zhipin\.com$/.test(url.hostname)) return /^\/job_detail\/[\w~-]+\.html$/.test(url.pathname)?url.href:'';
  if (/(^|\.)liepin\.com$/.test(url.hostname)) return /^\/(?:job|a)\/[\w-]+\.shtml$/.test(url.pathname)?url.href:'';
  if (/^\/(?:index\.html?|jobs?|careers?|search|positions?)?\/?$/i.test(url.pathname) && !/(?:jobid|postid|gh_jid|id)=/i.test(url.search+url.hash)) return '';
  return url.href;
}

function inactiveReason(job,now) {
  if (job.closedAt) return '已由你标记为停招';
  const text=`${job.title}\n${job.jd}`.normalize('NFKC');
  const notice=text.split(/[。；;！!？?\n]/).find(line=>closed.test(line) && !/如果|如遇|若|是否|可能|并未|并非|尚未|重新开放|恢复招聘|重新招聘|一旦|直至|until|if (?:the |this )?position/i.test(line));
  if (notice) return `原文提示停招：${notice.trim().slice(0,96)}`;
  let latest=0;
  for (const [,year,month,date,hour='23',minute='59'] of text.matchAll(deadline)) {
    const end=new Date(+year,+month-1,+date,+hour,+minute,59,999);
    if (end.getMonth()===+month-1 && end.getDate()===+date && +hour<24 && +minute<60) latest=Math.max(latest,end.getTime());
  }
  if (latest && latest<now) return `已过投递截止时间：${new Date(latest).toLocaleDateString('zh-CN')}`;
  return '';
}

export function availability(job,now=Date.now()) {
  const stop=inactiveReason(job,now);
  if (stop) return {status:'已失效',stop,checks:[],usable:false};
  const checks=[];
  const seen=Math.max(job.lastSeen||0,job.verifiedAt||0,job.detailAt||0);
  const published=Date.parse(/^\d{4}-\d\d-\d\d$/.test(job.published)?`${job.published}T00:00:00`:job.published);
  const age=(now-published)/day;
  if (age<0) checks.push('发布日期在未来，请核对原文');
  const missing=job.missingRuns>=2 && !(job.verifiedAt>=job.checkedAt);
  let status='有发布日期';
  if (missing) {
    status='疑似失效';
    checks.push('连续两次未出现在完整列表，请核实是否在招');
  } else if (seen && now-seen>7*day) {
    status='近期未核对';
    checks.push('超过 7 天未核对来源，请确认仍在招聘');
  } else if (job.verifiedAt && now-job.verifiedAt<=7*day) status='已人工核实';
  else if (age>=0 && age<7) status='近 7 天发布';
  else if (age>30) {
    status='发布超 30 天';
    if (!seen) checks.push('发布超过 30 天，未核实是否仍在招');
  } else if (seen) status='列表仍可见';
  else if (!Number.isFinite(age)) {
    status='发布时间未知';
    if (!job.demo) checks.push('发布时间未知，请核实是否在招');
  }
  if (job.detailStale) {
    status='内容待刷新';
    checks.push('岗位列表有变化，建议刷新任职要求');
  }
  if (!job.demo && !original(job.url)) checks.push('缺少可直达的招聘原文链接');
  if (job.summary) checks.push('只有摘要，需补全任职要求');
  return {status,checks,stop:'',usable:!checks.length};
}
