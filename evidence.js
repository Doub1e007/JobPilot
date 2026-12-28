const domains=[
  ['交易订单',/交易系统|支付系统|订单|支付平台|电商交易|checkout|order processing/i],
  ['高并发',/高并发|高吞吐|削峰|high throughput|high concurrency/i],
  ['系统架构',/架构设计|架构演进|系统架构|system architecture/i],
  ['性能优化',/性能优化|性能调优|慢查询|延迟优化|performance tuning/i],
  ['自动化测试',/自动化测试|测试自动化|test automation/i],
  ['平台交付',/持续交付|流水线|CI\/CD|deployment pipeline/i],
  ['数据平台',/数仓|数据仓库|数据平台|ETL|data warehouse/i],
  ['金融',/金融|银行业务|证券|保险核心|banking|fintech/i],
  ['游戏',/游戏|game development/i],
  ['电商',/电商|电子商务|e-commerce/i]
];

const roleFamilies=[
  [/Java$|Spring|Go$|PHP|微服务|MyBatis/,['后端开发','后端研发','服务端开发','平台研发','Backend Engineer']],
  [/Vue|React|TypeScript|JavaScript/,['前端开发','前端工程师','Frontend Engineer']],
  [/测试|Pytest|Selenium|Playwright/,['测试开发','自动化测试','QA Engineer']],
  [/Kubernetes|Prometheus|Ansible|Terraform/,['运维工程师','SRE','DevOps']],
  [/PyTorch|机器学习|TensorFlow/,['算法工程师','机器学习工程师','Machine Learning Engineer']],
  [/Flink|Hadoop|Spark/,['数据开发','数据工程师','Data Engineer']]
];

const training=/自学|课程|练习|培训|个人项目|毕设|毕业设计|模拟项目|学习中|tutorial|coursework|toy project/i;
const owns=/独立(?:负责|承担|设计|开发)|主导|牵头|作为.{0,8}负责人|led the|owned the/i;
const execution=/上线|实现|落地|开发了|搭建|改造|负责|维护|重构|优化|主导|交付|部署|运维|参与|使用.+开发|built|implemented|deployed|maintained|designed/i;
const scale=/(?:百万(?:级)?|[1-9]\d{2,}\s*万|[1-9]\d{6,}|million)\s*(?:级|条|笔|次|个|名|的|日均|日)?\s*(?:订单|交易|用户|请求|并发|数据|orders?|transactions?|users?|requests?)|(?:订单|交易|用户|请求|并发|数据量)(?:数|量|日均|规模|达到|超过|约|为|近|[:：\s]){0,6}(?:百万|[1-9]\d{2,}\s*万|[1-9]\d{6,})/i;
const metric=/\d+(?:\.\d+)?\s*(?:%|％|ms|秒|qps|tps|万|亿|倍)|百万|千万/i;
const denied=/未曾|没有|未参与|未负责|未主导|未独立|从未|不涉及|缺乏|无实际|无相关|未做过|未使用过|未接触|no experience/i;
const optional=/加分|优先|最好|更佳|非必须|preferred|nice to have/i;
const mandatory=/必须|要求|需要|必备|精通|至少|主导过|独立负责过|must have|required/i;
const domainNames=text=>domains.filter(([,pattern])=>pattern.test(text)).map(([name])=>name);

export function experienceProfile(text,skills) {
  const records=[];
  for (const line of text.split(/[。；;\n]/).map(line=>line.trim()).filter(Boolean)) {
    const topics=domainNames(line);
    const terms=skills(line);
    if (!topics.length && !terms.length && !execution.test(line)) continue;
    const level=denied.test(line)?'未证实':training.test(line)?'学习练习':owns.test(line)?'主导负责':execution.test(line)?'实践线索':'仅提及';
    records.push({line,topics,terms,level,practical:['主导负责','实践线索'].includes(level),measured:metric.test(line)});
  }
  return records;
}

export function suggestedRoles(profile) {
  const roles=roleFamilies.filter(([pattern])=>profile.skills.some(skill=>pattern.test(skill))).flatMap(([,words])=>words);
  if (profile.records.some(item=>item.practical && item.topics.includes('交易订单'))) roles.unshift('交易系统研发','订单系统开发');
  return [...new Set([...roles,...profile.skills.slice(0,5)])].slice(0,14);
}

export function compareExperience(job,profile,hits,skills) {
  const records=profile.records||[];
  const topics=domainNames(job.jd);
  const related=records.filter(item=>item.practical && (item.terms.some(term=>hits.includes(term)) || item.topics.some(topic=>topics.includes(topic))))
    .sort((left,right)=>Number(right.measured)-Number(left.measured));
  const practice=hits.filter(term=>related.some(item=>item.terms.includes(term)));
  const learning=hits.filter(term=>!practice.includes(term) && records.some(item=>item.level==='学习练习' && item.terms.includes(term)));
  const gaps=[];
  for (const clause of job.jd.split(/[。；;，,\n]/)) {
    if (optional.test(clause) || !mandatory.test(clause) || /无需|不需要|不要求/.test(clause)) continue;
    const needed=domainNames(clause);
    const keySkills=skills(clause);
    const needsOwner=owns.test(clause);
    const large=scale.test(clause);
    if (!needed.length && !large && !needsOwner && !/精通|实战|生产环境/.test(clause)) continue;
    if (!needed.length && !keySkills.length && !large) continue;
    const proven=related.some(item=>(!needsOwner || item.level==='主导负责') && (!large || scale.test(item.line) && (!/订单/.test(clause) || /订单/.test(item.line))) &&
      needed.every(topic=>item.topics.includes(topic)) && (!keySkills.length || keySkills.some(term=>item.terms.includes(term))));
    if (!proven) gaps.push(clause.trim().slice(0,100));
  }
  const relevantTopics=topics.filter(topic=>related.some(item=>item.topics.includes(topic)));
  return {practice,learning,related,gaps:[...new Set(gaps)],relevantTopics};
}

export function listingStatus(job,now=Date.now()) {
  const published=Date.parse(/^\d{4}-\d\d-\d\d$/.test(job.published)?`${job.published}T00:00:00`:job.published);
  const age=Number.isFinite(published)?(now-published)/86400000:null;
  if (job.missingRuns>=2) return '疑似失效';
  if (job.detailStale) return '内容待刷新';
  if (job.lastSeen && now-job.lastSeen>7*86400000) return '近期未核对';
  if (age!==null && age>=0 && age<7) return '近 7 天发布';
  if (age!==null && age>30) return '发布超 30 天';
  if (job.lastSeen && job.lastSeen>job.addedAt) return '列表仍可见';
  return age===null?'发布时间未知':'有发布日期';
}
