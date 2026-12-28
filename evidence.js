import {neighborSkills,skills} from './job-language.js';

const domains=[
  ['交易订单',/交易系统|订单|电商交易|checkout|order (?:management|processing|fulfillment)|\borders\b|trading system/i],
  ['支付结算',/支付|清结算|对账|payments?|settlement|reconciliation/i],
  ['高并发',/高并发|高吞吐|削峰|high[- ]throughput|high[- ]concurrency/i],
  ['系统架构',/架构设计|架构演进|系统架构|system (?:architecture|design)/i],
  ['性能优化',/性能优化|性能调优|慢查询|延迟优化|performance (?:optimization|tuning)|reduced latency/i],
  ['自动化测试',/自动化测试|测试自动化|test automation/i],
  ['平台交付',/持续交付|流水线|CI\/CD|deployment pipeline/i],
  ['数据平台',/数仓|数据仓库|数据平台|ETL|data warehouse/i],
  ['金融',/金融|银行业务|证券|保险核心|banking|fintech/i],
  ['游戏',/游戏|game development/i],
  ['电商',/电商|电子商务|e-?commerce/i],
  ['分布式服务',/分布式系统|分布式服务|distributed (?:systems?|services?)/i],
  ['消息处理',/消息队列|异步消息|事件驱动|messag(?:ing|e queue)|event[- ]driven/i],
  ['稳定性',/容灾|高可用|故障恢复|故障排查|high availability|disaster recovery|incident response/i],
  ['模型服务',/模型部署|模型推理|推理服务|model (?:serving|inference|deployment)/i],
  ['搜索推荐',/推荐系统|搜索引擎|召回排序|recommender system|recommendation system|search engine/i],
  ['物流供应链',/物流|仓储|供应链|logistics|supply chain/i]
];

const roleFamilies=[
  [/Java$|Spring|Go$|PHP|微服务|MyBatis/,['后端开发','后端研发','服务端开发','平台研发','Backend Engineer']],
  [/Vue|React|TypeScript|JavaScript/,['前端开发','前端工程师','Frontend Engineer']],
  [/测试|Pytest|Selenium|Playwright/,['测试开发','自动化测试','QA Engineer']],
  [/Kubernetes|Prometheus|Ansible|Terraform/,['运维工程师','SRE','DevOps']],
  [/PyTorch|机器学习|TensorFlow/,['算法工程师','机器学习工程师','Machine Learning Engineer']],
  [/Flink|Hadoop|Spark/,['数据开发','数据工程师','Data Engineer']]
];

const training=/自学|课程|练习|培训|个人项目|毕设|毕业设计|模拟项目|学习中|tutorial|coursework|course project|personal project|toy project/i;
const owns=/独立(?:负责|承担|设计|开发)|主导|牵头|作为.{0,8}负责人|\b(?:led|owned|ownership of|independently (?:designed|built|developed))\b/i;
const execution=/上线|实现|落地|开发了|搭建|改造|负责|维护|重构|优化|主导|交付|部署|运维|参与|使用.+开发|\b(?:built|implemented|deployed|maintained|designed|developed|migrated|operated|optimized|delivered|scaled|reduced|launched)\b/i;
const production=/生产环境|生产级|线上(?:服务|系统|环境|集群|故障)|正式上线|投产|\bin production\b|\bproduction (?:environments?|systems?|services?|workloads?|experience)\b/i;
const scaleUnits=[['订单','订单|orders?'],['交易','交易|transactions?'],['用户','用户|日活|users?'],['请求','请求|requests?'],['并发','并发|connections?'],['数据','数据量|records?']];
const scalePatterns=scaleUnits.map(([name,unit])=>[name,new RegExp(`(?:${unit})(?:数|量|日均|规模|达到|超过|约|为|近|[:：\\s]){0,6}$`,'i'),new RegExp(`^(?:级|条|笔|次|个|名|的|日均|日|daily|of|\\s){0,8}(?:${unit})`,'i')]);
function scaleOf(text) {
  const values=[];
  for (const match of text.matchAll(/百万|千万|[1-9]\d{2,}\s*万|[1-9]\d{6,}|[1-9]\d*\s*亿|(?:\d+(?:\.\d+)?\s*)?millions?\b|\d+M\b/gi)) {
    const before=text.slice(Math.max(0,match.index-20),match.index),after=text.slice(match.index+match[0].length,match.index+match[0].length+30);
    const unit=scalePatterns.find(([,left])=>left.test(before)) || scalePatterns.find(([, ,right])=>right.test(after));
    if (!unit) continue;
    const count=parseFloat(match[0])||1;
    const amount=match[0]==='千万'?1e7:/百万|m/i.test(match[0])?count*1e6:/亿/.test(match[0])?count*1e8:/万/.test(match[0])?count*1e4:count;
    const context=`${before}${match[0]}${after}`.split(/[，,。；;]/).find(piece=>piece.includes(match[0]))||'';
    const period=/日均|每日|每天|日(?:订单|交易|活|请求)|daily|per day|a day|\/天/i.test(context)?'日':/每秒|per second|\/s\b/i.test(context)?'秒':'';
    values.push({unit:unit[0],amount,period});
  }
  return values;
}
const covers=(actual,needed)=>actual.unit===needed.unit && actual.amount>=needed.amount && (!needed.period || actual.period===needed.period);
const metric=/\d+(?:\.\d+)?\s*(?:%|％|ms|秒|qps|tps|万|亿|倍)|百万|千万/i;
const denied=/未曾|没有|未参与|未负责|未主导|未独立|从未|不涉及|缺乏|无实际|无相关|未做过|未使用|未接触|no (?:prior )?experience|never (?:used|led|owned|worked)|did not/i;
const mandatory=/必须|要求|需要|必备|精通|至少|主导过|独立负责过|实战经验|生产环境经验|\bmust\b|required|hands[- ]on experience/i;
const domainNames=text=>domains.filter(([,pattern])=>pattern.test(text)).map(([name])=>name);
const heading=/^(?:项目(?:名称|[一二三四五六七八九十\dA-Z]+)?\s*[:：、.\-]|(?:个人|课程|模拟|实战)项目|.{2,28}项目\s*[:：]|(?:personal |course )?project(?:\s+[\w-]+)?\s*[:：\-]|20\d\d[.\-/年]\d{1,2}月?\s*[-–—~至])/i;
const section=/^(?:工作经历|项目经历|项目经验|教育经历|技能清单|专业技能|个人总结|个人技能|projects|work experience|education|skills)\s*[:：]?$/i;

export function experienceProfile(text) {
  const records=[];
  let project=null,study=false,sequence=0;
  for (const part of text.replace(/\r/g,'').split(/(\n[ \t]*\n+)|[。；;\n]|(?<=\.)\s+(?=[A-Z])|[，,]\s*(?=但|不过|未使用|未参与|从未|没有|but\b)/)) {
    if (!part) continue;
    const line=part.trim();
    if (!line || section.test(line)) {project=null;study=false;continue;}
    if (heading.test(line)) {project=++sequence;study=training.test(line);}
    const topics=domainNames(line);
    const terms=skills(line);
    const scale=scaleOf(line);
    if (!topics.length && !terms.length && !execution.test(line) && !owns.test(line) && !scale.length) continue;
    const level=denied.test(line)?'未证实':study || training.test(line)?'学习练习':owns.test(line)?'主导负责':execution.test(line)?'实践线索':'仅提及';
    const context=heading.test(line) || /^(?:技术栈|使用技术|技术选型|tech stack|technologies)\s*[:：]/i.test(line) || scale.length>0;
    records.push({line,topics,terms,scale,level,project:project??++sequence,context,practical:['主导负责','实践线索'].includes(level),measured:metric.test(line)});
  }
  return records;
}

export function projectsOf(records) {
  const grouped=Map.groupBy(records,record=>record.project);
  return [...grouped.values()].filter(items=>items.some(item=>item.practical)).map(items=>{
    const evidence=items.filter(item=>item.practical || item.context && item.level==='仅提及');
    const features=key=>new Set(evidence.flatMap(item=>item[key]));
    return {evidence,terms:features('terms'),topics:features('topics'),scale:features('scale'),owner:evidence.some(item=>item.level==='主导负责'),live:evidence.some(item=>item.practical && production.test(item.line))};
  });
}

export function suggestedRoles(profile) {
  const roles=roleFamilies.filter(([pattern])=>profile.skills.some(skill=>pattern.test(skill))).flatMap(([,words])=>words);
  if (profile.records.some(item=>item.practical && item.topics.includes('交易订单'))) roles.unshift('交易系统研发','订单系统开发');
  return [...new Set([...roles,...profile.skills.slice(0,5)])].slice(0,14);
}

function align(clause,projects) {
  const {terms,raw}=clause;
  const topics=domainNames(raw),scale=scaleOf(raw),owner=owns.test(raw),live=production.test(raw);
  if (!terms.length && !topics.length && !scale.length) return null;
  const hard=(clause.hard || mandatory.test(raw) || clause.section==='required' && (owner || live || scale.length)) && !/无需|不需要|不要求|not required/i.test(raw);
  const needsProof=hard && (topics.length || scale.length || owner || live || /精通|实战|同时使用|hands[- ]on/i.test(raw));
  const weight=hard?3:clause.section==='duties'?0.7:1;
  const total=terms.length+topics.length*1.5+scale.length*2+Number(owner)*2+Number(live)*2;
  let best={score:0,exact:[],transfer:[],lines:[],missing:[],proven:false};
  for (const project of projects) {
    const exact=terms.filter(term=>project.terms.has(term));
    const domain=topics.filter(topic=>project.topics.has(topic));
    const size=scale.filter(needed=>[...project.scale].some(actual=>covers(actual,needed)));
    const transfer=[];
    for (const term of terms) {
      if (exact.includes(term)) continue;
      const near=neighborSkills.get(term)?.find(other=>project.terms.has(other));
      if (near) transfer.push({from:near,to:term});
    }
    if (!exact.length && !domain.length && !size.length && !transfer.length) continue;
    const ownerFit=owner && project.owner;
    const liveFit=live && project.live;
    const covered=exact.length+domain.length*1.5+size.length*2+Number(ownerFit)*2+Number(liveFit)*2;
    const score=(covered+transfer.length*.25)/total;
    if (score<=best.score) continue;
    const lines=project.evidence.filter(item=>item.terms.some(term=>exact.includes(term)||transfer.some(pair=>pair.from===term)) || item.topics.some(topic=>domain.includes(topic)) || item.scale.some(actual=>size.some(needed=>covers(actual,needed))) || ownerFit && item.level==='主导负责' || liveFit && production.test(item.line));
    if (!lines.some(item=>item.practical)) lines.push(project.evidence.find(item=>item.practical));
    const missing=[...terms.filter(term=>!exact.includes(term)),...topics.filter(topic=>!domain.includes(topic)),
      ...scale.filter(needed=>!size.includes(needed)).map(needed=>`${needed.period}${needed.unit}规模`),owner && !ownerFit && '主导职责',live && !liveFit && '生产环境'].filter(Boolean);
    best={score,exact,transfer,lines,missing,proven:covered===total};
  }
  const gap=!!needsProof && !best.proven;
  const label=best.proven?'同一项目有证据':!best.score?'未找到实践证据':!best.exact.length && best.transfer.length?'可迁移，非直接命中':'部分有证据';
  return {...best,raw,hard,weight,gap,label,topics};
}

export function compareExperience(clauses,profile,hits) {
  const records=profile.records||[];
  const projects=profile.projects||projectsOf(records);
  const criteria=clauses.map(clause=>align(clause,projects)).filter(Boolean);
  const topics=[...new Set(criteria.flatMap(item=>item.topics))];
  const preferred=new Set(criteria.flatMap(item=>item.lines));
  const related=records.filter(item=>item.practical && (item.terms.some(term=>hits.includes(term)) || item.topics.some(topic=>topics.includes(topic))))
    .sort((left,right)=>Number(preferred.has(right))-Number(preferred.has(left)) || Number(right.measured)-Number(left.measured));
  const practice=hits.filter(term=>projects.some(project=>project.terms.has(term)));
  const learning=hits.filter(term=>!practice.includes(term) && records.some(item=>item.level==='学习练习' && item.terms.includes(term)));
  const gaps=criteria.filter(item=>item.gap).map(item=>item.raw.slice(0,120));
  const total=criteria.reduce((sum,item)=>sum+item.weight,0);
  const alignment=total?criteria.reduce((sum,item)=>sum+item.weight*item.score,0)/total:0;
  const relevantTopics=topics.filter(topic=>related.some(item=>item.topics.includes(topic)));
  criteria.sort((left,right)=>Number(right.gap)-Number(left.gap) || right.weight-left.weight || right.score-left.score);
  return {practice,learning,related,alignment,criteria,gaps:[...new Set(gaps)],relevantTopics};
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
