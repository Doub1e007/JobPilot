const vocabulary=[
  'Java,Java8,Java11,Java17,Java21|JavaScript,JS|TypeScript,TS|Python,Python3|Go,Golang|Rust|C++|C#|PHP|Kotlin|Swift|Scala|Dart|Android|iOS|Flutter',
  'Spring Boot,SpringBoot|Spring Cloud,SpringCloud|Spring,Spring Framework|JVM|MyBatis|Hibernate|Django|FastAPI|Flask|gRPC|REST API,RESTful API,REST APIs,RESTful APIs',
  'MySQL|PostgreSQL,Postgres|SQL|SQL Server|Oracle Database,Oracle DB|MongoDB|Redis|Memcached|Kafka|RabbitMQ|RocketMQ|Pulsar|Elasticsearch|ClickHouse',
  'Vue,Vue.js,Vue2,Vue3|React,React.js,ReactJS|Angular|Node.js,Nodejs|HTML,HTML5|CSS,CSS3|Webpack|Vite|Linux|Shell|Bash|Docker|Kubernetes,K8s|Jenkins|Git|GitLab|CI/CD,CICD|Nginx|Prometheus|Grafana|Terraform|Ansible|AWS|Azure|GCP',
  'Selenium|Playwright|Cypress|Appium|Pytest|JUnit|JMeter|Postman|接口测试,API testing|性能测试,performance testing|自动化测试,测试自动化,test automation,automated testing|功能测试,functional testing|测试用例,test cases|故障排查,troubleshooting',
  '微服务,microservices,microservice|高并发,high concurrency|分布式系统,distributed systems,distributed system|消息队列,message queues,message queue|Flink|Spark|Hadoop|Hive|ETL|Airflow|PyTorch|TensorFlow|RAG|LLM,LLMs,大模型,large language models,large language model|机器学习,machine learning|深度学习,deep learning|数据分析,data analysis|计算机视觉,computer vision|自然语言处理,NLP,natural language processing'
].join('|').split('|').map(group=>group.split(','));
const aliases=new Map(vocabulary.flatMap(group=>group.map(alias=>[alias.toLowerCase(),group[0]])));
const token=[...aliases.keys()].sort((left,right)=>right.length-left.length).map(word=>word.replace(/[.+]/g,'\\$&').replaceAll(' ','[ \\t]+')).join('|');
const skillPattern=new RegExp(`(?<![a-z0-9])(?:${token})(?![a-z0-9])`,'gi');
const negated=/(?:不会|不懂|不熟悉|不了解|不具备|未掌握|没(?:有)?|缺乏|从未|尚未|未曾|未|无|无需|不要求|无须|暂不|not familiar with|no (?:prior )?experience (?:with|in)|never (?:used|worked with)|not required to know)(?:接触|使用|学过|学习|实践|用|掌握|熟悉|了解)?过?\s*$/i;

export function skills(text) {
  const found=new Set();
  for (const match of text.matchAll(skillPattern)) {
    const before=text.slice(Math.max(0,match.index-70),match.index);
    const after=text.slice(match.index+match[0].length,match.index+match[0].length+40);
    if (/^spring$/i.test(match[0]) && /^\s*(?:20\d\d|semester|internship|season|festival)\b/i.test(after)) continue;
    if (/^go$/i.test(match[0]) && (/\b(?:to|will|can|must|let['’]s|we|you|they)\s+$/i.test(before) || /^(?:[- ](?:to|live|getter|ahead|beyond|through|out|into|on|further|the|for|with|above)\b)/i.test(after))) continue;
    if (negated.test(before.replace(/(?:[a-z+#.]+[ \t]*(?:、|和|或|,|，|\band\b|\bor\b)[ \t]*)+$/i,'')) || /^\s*(?:不会|不熟悉|不了解|未掌握|暂无经验|没有经验|经验不限|不做要求|(?:is )?not required\b)/i.test(after)) continue;
    found.add(aliases.get(match[0].toLowerCase().replace(/[ \t]+/g,' ')));
  }
  return [...found];
}

const languages='Java(?!Script)|Python|Go(?:lang)?|C\\+\\+|C#|JavaScript|TypeScript|Rust|PHP|Scala|Kotlin|Swift';
const languageList=new RegExp(`(?<![a-z])(?:(?:${languages})\\s*[,，、]\\s*)+(?:(?:${languages})\\s*)?(?:或者|或|\\bor\\b)\\s*(?:${languages})(?![a-z])`,'gi');
const alternatives=new RegExp(`(?<![a-z0-9])(?:(?:${token})\\s*(?:或者|或|\\bor\\b|/)\\s*)+(?:${token})(?![a-z0-9])`,'gi');
const sections=[
  ['bonus',/^(?:加分项|优先条件|优先考虑|任职加分项|preferred(?: qualifications?| skills?| experience)?|nice[- ]to[- ]haves?|bonus points?)(?:\s*[:：]|\s*$)/i],
  ['hard',/^(?:必备(?:条件|技能|要求)?|硬性要求|(?:basic|minimum|required) (?:qualifications?|skills?|requirements?)|must[- ]haves?|required)(?:\s*[:：]|\s*$)/i],
  ['required',/^(?:任职要求|岗位要求|职位要求|任职资格|基本要求|qualifications?|requirements?|what you(?:'ll| will) (?:need|bring)|what we(?:'re| are) looking for)(?:\s*[:：]|\s*$)/i],
  ['duties',/^(?:岗位职责|工作职责|职位描述|工作内容|responsibilities|job description|what you(?:'ll| will) do|key job responsibilities)(?:\s*[:：]|\s*$)/i],
  ['ignore',/^(?:福利待遇|公司福利|关于我们|about (?:us|the company)|benefits|perks|equal opportunity|our benefits)(?:\s*[:：]|\s*$)/i]
];

export function requirements(text,profileSkills) {
  const clauses=[],optional=[],choices=[];
  let section='body';
  for (let line of text.split(/[。；;\n]|(?<=\.)\s+(?=[A-Z])|(?=(?:加分项|任职要求|岗位职责|优先条件)[:：])/)) {
    line=line.trim().replace(/^[-*•·]+\s*/,'');
    for (const [name,pattern] of sections) {
      if (!pattern.test(line)) continue;
      section=name;
      line=line.replace(pattern,'').trim();
      break;
    }
    if (!line || section==='ignore') continue;
    const choose=phrase=>{
      const options=skills(phrase);
      if (options.length<2) return phrase;
      choices.push(options);
      return options.find(skill=>profileSkills.includes(skill))||options[0];
    };
    for (const raw of line.split(/[，,]\s*(?=必须|需要|要求|熟悉|掌握|具备|精通|独立|主导|优先|加分|[^，,]{1,48}(?:优先|加分|preferred|a plus)|(?:must|preferred|ideally)\b)/i)) {
      if (section==='bonus' || /优先|加分|非必需|非必须|更佳|preferred|nice[- ]to[- ]have|(?:a |is a )plus\b/i.test(raw)) {optional.push(raw);continue;}
      const simplified=raw.replace(languageList,choose).replace(alternatives,choose);
      const hard=section==='hard' || /必须|精通|必备|硬性|\bmust\b|\brequired\b/i.test(raw);
      clauses.push({raw,text:simplified,terms:skills(simplified),hard,section});
    }
  }
  return {clauses,choices,optional:skills(optional.join('\n'))};
}

const directions=[
  ['后端',/后端|服务端|后台开发|后台研发|back[- ]?end|server[- ]side/i,/微服务|分布式系统|Spring Boot|Spring Cloud|gRPC|REST API|Django|FastAPI|MyBatis/],
  ['前端',/前端|front[- ]?end|web developer/i,/Vue|React|Angular|Webpack/],
  ['测试',/测试|测开|\b(?:QA|SDET)\b|test automation|test engineer|quality assurance/i,/测试|Pytest|Selenium|Playwright|Cypress|Appium/],
  ['运维',/运维|\b(?:SRE|DevOps)\b|site reliability/i,/Prometheus|Terraform|Ansible|Grafana/],
  ['算法',/算法|机器学习|machine learning|\bML engineer|applied scientist/i,/机器学习|深度学习|PyTorch|TensorFlow/],
  ['数据开发',/数据开发|数据工程师?|数仓|大数据|data engineering|data engineer|data warehouse/i,/Flink|Spark|Hadoop|Airflow|Hive|ETL/],
  ['数据分析',/数据分析|data analyst|business intelligence/i,/数据分析/],
  ['全栈',/全栈|full[- ]?stack/i,/全栈/]
];
const generic=/软件开发|软件工程|研发工程|平台研发|开发工程师|software (?:development |dev )?(?:engineer|developer)|(?:platform|java|go|python) (?:engineer|developer)|\bSDE\b/i;
const javaStack=/^(?:Spring Boot|Spring Cloud|Spring|MyBatis|JVM|Hibernate)$/;

export function relatedDirection(targets,title,terms) {
  const titled=directions.filter(([,pattern])=>pattern.test(title));
  const general=!titled.length && generic.test(title) && !/嵌入式|客户端|移动端|安卓|Android|iOS|embedded|firmware/i.test(title);
  let potential=false;
  for (const word of targets) {
    const normalized=word.trim().replace(/\s+/g,' ');
    const language=normalized.match(/^(Java|Go(?:lang)?|Python|C\+\+|PHP|Rust|JavaScript|TypeScript|Vue|React|Angular|Node\.js)(?=\s|后端|服务端|前端|开发|工程师|$)/i)?.[0];
    const role=normalized.slice(language?.length||0).trim();
    const family=directions.find(([,pattern])=>{
      const match=role.match(pattern);
      return match && /^(?:工程师|开发|研发|开发工程师|研发工程师|工程|engineer|developer|engineering)?$/i.test(role.replace(match[0],'').trim());
    }) || (language && /^(?:开发|工程师|开发工程师|developer|engineer)?$/i.test(role)?directions[/^(?:JavaScript|TypeScript|Vue|React|Angular)$/i.test(language)?1:0]:null);
    if (!family) continue;
    const explicit=titled.includes(family);
    if (!explicit && !general) continue;
    potential=true;
    const stack=terms.filter(term=>family[2].test(term));
    const languageHit=language && terms.includes(skills(language)[0]);
    const ecosystem=language?.toLowerCase()==='java' && terms.find(term=>javaStack.test(term));
    if (language && !languageHit && !ecosystem) continue;
    const named=skills(title).filter(term=>['Java','Go','Python','PHP','Rust','C++','JavaScript','TypeScript','Kotlin','Scala'].includes(term));
    if (language && named.length && !named.includes(skills(language)[0]) && family===directions[0]) continue;
    if (!explicit && !stack.length && !ecosystem) continue;
    const signals=[...new Set([languageHit && language,ecosystem,...stack].filter(Boolean))].slice(0,3);
    return {potential,expanded:[`${word} → ${family[0]}方向`,...signals].join(' · ')};
  }
  return {potential,expanded:''};
}

const adjacent=[['Kafka','RabbitMQ','RocketMQ','Pulsar','消息队列'],['MySQL','PostgreSQL','SQL Server','Oracle Database','SQL'],['Redis','Memcached'],['Vue','React','Angular'],['Spring Boot','Spring Cloud','Spring'],['PyTorch','TensorFlow'],['Flink','Spark'],['AWS','GCP','Azure'],['Selenium','Playwright','Cypress']];
export const neighborSkills=new Map(adjacent.flatMap(group=>group.map(term=>[term,group.filter(other=>other!==term)])));
