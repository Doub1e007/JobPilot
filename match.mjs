import { readFileSync } from 'node:fs';

const labels = ['优先考虑', '待核实', '排除'];
const fields = { met: '符合', conflicts: '冲突', unknown: '待问', bonus: '加分' };
const text = value => typeof value === 'string' && value.trim().length > 0;
const list = values => Array.isArray(values) && values.every(text);

function evaluate(job) {
  if (!text(job?.title) || !Object.keys(fields).every(key => list(job[key]))) {
    throw Error('岗位格式错误，请参照 demo.json');
  }
  const group = job.conflicts.length ? 2 : job.unknown.length || !job.met.length ? 1 : 0;
  return { ...job, group };
}

try {
  if (!process.argv[2]) throw Error('用法：node match.mjs demo.json');
  const { profile, queries, jobs } = JSON.parse(readFileSync(process.argv[2], 'utf8').replace(/^\uFEFF/, ''));
  if (!list(profile) || !list(queries) || !Array.isArray(jobs) || !jobs.length) throw Error('请检查画像、检索词和岗位列表');
  const ranked = jobs.map(evaluate).sort((left, right) => left.group - right.group);
  console.log('画像：', profile.join('；'), '\n检索词：', queries.join('、'));
  for (const job of ranked) {
    console.log(`\n${labels[job.group]} | ${job.title}`);
    if (!job.met.length && !job.conflicts.length && !job.unknown.length) console.log('  请核实硬条件');
    for (const [key, label] of Object.entries(fields)) {
      for (const reason of job[key]) console.log(`  ${label}：${reason}`);
    }
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
