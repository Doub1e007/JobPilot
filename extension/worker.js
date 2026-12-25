chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: 'import', title: '导入 JobPilot 岗位工作台', contexts: ['selection'],
    documentUrlPatterns: ['https://*/*', 'http://*/*']
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== 'import' || !info.selectionText) return;
  const page = new URL(info.pageUrl);
  page.username = page.password = page.hash = '';
  const draft = new URLSearchParams({jd: info.selectionText, url: page.href, title: tab.title || ''});
  chrome.tabs.create({url: `http://127.0.0.1:5173/#import?${draft}`});
});
