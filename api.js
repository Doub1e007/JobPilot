const byId = id => document.getElementById(id);
const modal = byId('apiDialog');
const form = byId('apiForm');
const status = byId('apiStatus');
const key = byId('key');
let config = {};

async function call(action, payload = {}) {
  const response = await fetch(`/jobpilot-api/${action}`, {
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload)
  }).catch(() => null);
  const result = await response?.json().catch(() => null);
  if (!result) throw Error('请使用 npm start 启动本机工作台后再配置 API。');
  if (!response.ok) throw Error(result.error);
  return result;
}

function showProvider() {
  byId('apiSetup').classList.toggle('ready',Boolean(config.model));
  if (!byId('analyze')) return;
  byId('provider').textContent = config.model ? `${config.model} · ${new URL(config.baseUrl).host}` : '对照岗位要求，分析项目经验与技能差距。';
  byId('analyze').textContent = config.model ? '开始 AI 复核' : '配置 API';
}

async function sync() {
  config = await call('status').catch(() => ({}));
  showProvider();
}

function openSettings() {
  byId('baseUrl').value = config.baseUrl || localStorage.getItem('baseUrl') || '';
  byId('model').value = config.model || localStorage.getItem('model') || '';
  key.value = '';
  key.placeholder = config.model ? '已配置 · 留空沿用当前地址的密钥' : '请输入你的 API Key';
  byId('forget').hidden = !config.model && !byId('baseUrl').value;
  status.textContent = '';
  modal.showModal();
}

async function change(action) {
  if (action !== 'clear' && !form.reportValidity()) return;
  const fields = {baseUrl:byId('baseUrl').value.trim(), model:byId('model').value.trim(), key:key.value.trim()};
  for (const control of form.elements) control.disabled = true;
  status.textContent = action === 'test' ? '正在测试连接…' : '';
  try {
    const result = await call(action,action === 'clear' ? {} : fields);
    if (action === 'test') {
      status.textContent = '连接成功，测试未发送简历。';
      return;
    }
    config = result;
    for (const name of ['baseUrl','model']) {
      if (result[name]) localStorage.setItem(name,result[name]);
      else localStorage.removeItem(name);
    }
    showProvider(); modal.close();
  } catch (error) { status.textContent = error.message; }
  finally { for (const control of form.elements) control.disabled = false; }
}

export function initApi() {
  byId('apiSetup').onclick = openSettings;
  byId('testApi').onclick = () => change('test');
  byId('forget').onclick = () => change('clear');
  form.onsubmit = event => { event.preventDefault(); change('save'); };
  form.oninput = () => { status.textContent = ''; };
  modal.onclose = () => { key.value = ''; };
  window.addEventListener('focus',sync);
  sync();
}

export function attachAnalysis(data, onSuccess) {
  const answer = byId('answer');
  const analyze = byId('analyze');
  showProvider();
  analyze.onclick = async () => {
    if (!config.model) return openSettings();
    if (!data.resume) { answer.textContent = '请先导入简历。'; return; }
    if (!confirm(`将简历全文、求职偏好（含排除公司）、岗位名称、城市、薪资和描述发送到以下服务？\n\n${config.baseUrl}\n模型：${config.model}\n\n请确认已移除个人敏感信息。服务商可能按用量收费。`)) return;
    analyze.disabled = true;
    answer.textContent = '正在复核…';
    try {
      answer.textContent = (await call('review',{data,revision:config.revision})).text;
      onSuccess(answer.textContent);
    } catch (error) { answer.textContent = error.message; await sync(); }
    finally { analyze.disabled = false; }
  };
}
