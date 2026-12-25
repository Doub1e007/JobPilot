const paths = {
  salary:'M6 4l6 7 6-7M5 11h14M5 15h14M12 11v9',
  lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
  grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  bookmark:'M5 5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16l-7-4.5L5 21Z',
  send:'M2 10 22 2l-8 20-3-9zM11 13 22 2',
  settings:'M10 2h4l.7 2.5 2.2 1.3 2.6-.6 2 3.5-1.9 1.9v2.8l1.9 1.9-2 3.5-2.6-.6-2.2 1.3L14 22h-4l-.7-2.5-2.2-1.3-2.6.6-2-3.5 1.9-1.9v-2.8L2.5 8.7l2-3.5 2.6.6 2.2-1.3ZM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0',
  down:'m6 9 6 6 6-6', back:'m10 5-7 7 7 7M3 12h18',
  file:'M6 2h8l5 5v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2ZM13 2v6h6M8 12h7m-7 4h5',
  pin:'M20 10q0 5-8 12Q4 15 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  sliders:'M3 7h4m5 0h9M3 17h10m5 0h3M12 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M18 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
  plus:'M12 4v16M4 12h16', upload:'M12 16V3M6 9l6-6 6 6M3 15v4q0 2 2 2h14q2 0 2-2v-4',
  search:'M18.5 10.5a8 8 0 1 1-16 0 8 8 0 0 1 16 0ZM16.5 16.5l5 5',
  check:'m5 12 4.5 4.5 9-9', sparkle:'M10 3q1 8 8 9-7 1-8 9-1-8-8-9 7-1 8-9ZM19 2v6m-3-3h6m-2 11v4m-2-2h4',
  work:'M5 7h14q2 0 2 2v10q0 2-2 2H5q-2 0-2-2V9q0-2 2-2ZM8 7V5q0-2 2-2h4q2 0 2 2v2M3 12q9 4 18 0m-9 1v3',
  company:'M2 21h20M4 21V4l11-2v19m0-13h5v13M8 8h3m-3 4h3m-3 4h3',
  link:'M10 13a5 5 0 0 0 7 0l4-4a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-4 4a5 5 0 0 0 7 7l2-2',
  target:'M21 12a9 9 0 1 1-9-9M17 12a5 5 0 1 1-5-5M12 12l5-5m0 0V4l4-3v3h3l-4 3Z',
  close:'M6 6l12 12M6 18 18 6'
};

export function icon(name) {
  return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
}

const logos = [
  '<path d="M24 7 8 29h8L9 39h30l-7-10h8Z" fill="#bcffe2"/><path d="M24 7v32h15l-7-10h8Z" fill="white"/><path d="m24 20-8 11h8z" fill="#0ba584"/>',
  '<circle cx="24" cy="26" r="13"/><path fill="#ffcf68" d="M24 14q0-10 13-8-1 10-13 8M19 17a10 10 0 0 0 6 19 16 16 0 0 1-6-19"/>',
  '<path d="M11 30 21 11q3-5 6 0l3 6-9 15q-4 7-10-2"/><path d="M24 35h12q5 0 3-4l-7-12z" fill="#bde8ff"/>',
  '<path d="m6 31 10-17 8 14 8-19 11 23-12-8-7 14-9-13Z"/>',
  '<path d="m23 6 4 13 14 4-14 5-4 14-5-14-13-5 13-4Z"/><circle cx="36" cy="12" r="4"/>'
];

export function logo(job) {
  const sample = /^demo[0-4]$/.test(job.id);
  const index = sample ? Number(job.id.slice(-1)) : job.company.codePointAt(0) % logos.length;
  const content = sample ? `<svg viewBox="0 0 48 48" fill="white">${logos[index]}</svg>` : job.company.match(/[\p{L}\p{N}]/u)?.[0] || '企';
  return `<span class="logo tone${index}" aria-hidden="true">${content}</span>`;
}

export function waves() {
  const lines = Array.from({length:19}, (_,index) => `<path d="M0 ${114 + index * 2} Q48 ${47 - index * 4} 107 ${68 + index * 2} T260 ${-18 + index * 4}"/>`);
  return `<svg class="waves" viewBox="0 0 240 105" fill="none" stroke="currentColor" aria-hidden="true">${lines.join('')}</svg>`;
}
