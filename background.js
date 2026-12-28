import {getFeed} from './job-feeds.js';
import {sources} from './job-sources.js';

export function backgroundFeeds(load=getFeed) {
  const tasks=new Map();
  function stop(key) {
    clearInterval(tasks.get(key)?.timer);
    tasks.delete(key);
  }
  function start(key,ids,hours) {
    if (!Array.isArray(ids) || !ids.length || ids.length>sources.length || !ids.every(id=>sources.some(item=>item.id===id)) || ![1,6,12,24].includes(hours)) return false;
    stop(key);
    const task={snapshots:new Map(),lastRun:0,failed:0,running:false,expires:Date.now()+7*86400000};
    tasks.set(key,task);
    task.tick=async()=>{
      if (task.running || tasks.get(key)!==task) return;
      if (Date.now()>=task.expires) {stop(key);return;}
      task.running=true;
      const results=await Promise.allSettled([...new Set(ids)].map(async id=>{
        const feed=await load(id);
        if (!feed?.jobs || feed.error) throw Error();
        if (tasks.get(key)===task) task.snapshots.set(id,feed);
      }));
      task.lastRun=Date.now();
      task.failed=results.filter(result=>result.status==='rejected').length;
      task.running=false;
    };
    task.timer=setInterval(task.tick,hours*3600000);
    task.timer.unref();
    return true;
  }
  function status(key) {
    const task=tasks.get(key);
    return task?{active:true,lastRun:task.lastRun,failed:task.failed}:{active:false};
  }
  function snapshot(key,id,since) {
    const feed=tasks.get(key)?.snapshots.get(id);
    return feed?.fetchedAt>since?feed:null;
  }
  return {start,stop,status,snapshot,close:()=>{for (const key of tasks.keys()) stop(key);}};
}
