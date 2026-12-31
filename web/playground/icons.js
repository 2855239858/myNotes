// Monochrome line icons share the page's high-contrast palette.
const paths={
  cap:'M2 9 12 4 22 9 12 14ZM6 11v6q6 4 12 0v-6M22 9v7',
  receipt:'M5 4h4v3h6V4h4v17H5zM9 4a3 3 0 0 1 6 0M8 14l3 3 5-6',
  target:'M21 12a9 9 0 1 1-9-9M16 12a4 4 0 1 1-4-4M12 12l9-9M21 3h-5M21 3v5',
  clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2',
  server:'M3 3h18v7H3zM3 14h18v7H3zM6 6.5h.1M6 17.5h.1M11 6.5h7M11 17.5h7',
  dashboard:'M3 4h7v9H3zM14 4h7v5h-7zM3 17h7v3H3zM14 13h7v7h-7z',
  info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v6M12 7v.3',
  people:'M9 12a4 4 0 1 1 .1 0M2 21v-1a6 5 0 0 1 6-5h2a6 5 0 0 1 6 5v1M16 4a4 4 0 0 1 0 8M18 15a6 5 0 0 1 4 5v1',
  wallet:'M4 6l13-3v4M21 11V7H3v14h18v-5m-6-5h7v5h-7Z',
  chevron:'M6 9l6 6 6-6',next:'m9 6 6 6-6 6',arrow:'M4 12h16m-6-6 6 6-6 6',
  undo:'M3 10l5-5m-5 5 5 5M3 10h11a6 6 0 0 1 0 12',redo:'M21 10l-5-5m5 5-5 5m5-5H10a6 6 0 0 0 0 12',
  cursor:'m4 3 16 9-7 1.5L10 21Z',hand:'M7 12V6a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-6a1.5 1.5 0 0 1 3 0v6-3a1.5 1.5 0 0 1 3 0v7a7 7 0 0 1-13 4l-4-7a1.8 1.8 0 0 1 3-1l2 3',
  layout:'M3 4h7v6H3zm11 10h7v6h-7ZM6.5 10v5a2 2 0 0 0 2 2H14m0-13h7v6h-7zm3.5 6v4',
  connect:'M4.5 18a2.5 2.5 0 1 0 0 .1M19 3a2.5 2.5 0 1 0 .1 0M7 18h4q2 0 2-2V8q0-2 2-2h1.5',
  plus:'M5 12h14M12 5v14',minus:'M5 12h14',close:'M6 6l12 12M6 18 18 6',
  panel:'M3 4h18v16H3zM9 4v16',panelRight:'M3 4h18v16H3zM15 4v16',
  fit:'M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5M8 9h8v6H8z',
  expand:'M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5',shrink:'M8 4v5H3m18 0h-5V4m0 16v-5h5M3 15h5v5',
  external:'M14 4h6v6m0-6-10 10M9 5H4v15h15v-5',
  download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',upload:'M12 16V4m-5 5 5-5 5 5M4 15v5h16v-5',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0m-2 5 6 6',
  play:'m7 4 13 8-13 8Z',pause:'M8 5v14m8-14v14',stop:'M5 5h14v14H5z',
  check:'m4 12 5 5L20 6',warning:'M12 3 2 21h20ZM12 9v5m0 3v.1',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 1 1 4 3q-1 .4-1 2m0 3v.1',
  gauge:'M3 18a10 10 0 1 1 18 0ZM12 14l5-6M6 11l1 1M12 6v1',sliders:'M3 7h3m4 0h11M3 17h11m4 0h3M6 7a2 2 0 1 1 4 0 2 2 0 1 1-4 0m8 10a2 2 0 1 1 4 0 2 2 0 1 1-4 0',
  more:'M5 12h.2m6.7 0h.2m6.7 0h.2',book:'M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5q-5-2-10 1v15',
  pulse:'M2 12h5l3-9 4 18 3-9h5',compare:'M3 6h12m-4-4 4 4-4 4m10 8H9m4-4-4 4 4 4M5 12v8M19 4v8',
  copy:'M9 9h12v12H9ZM5 15H3V3h12v2',trash:'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15m-8 4v7m4-7v7',
  edit:'m4 16 13-13 4 4-13 13-5 1zm10-10 4 4',time:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 6v6l4 2',
  bolt:'M13 2 4 14h7l-1 8 10-13h-7z',steady:'M2 12h20',spike:'M2 17h6V6h8v11h6',
  ramp:'M3 18 21 6',wave:'M2 12q5-14 10 0t10 0',trace:'M3 15l4-7 4 8 4-12 6 14',
  globe:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2c-6 5-6 15 0 20 6-5 6-15 0-20Z',
  radio:'M10 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0M7 7q-5 5 0 10m10 0q5-5 0-10M4 4q-8 8 0 16m16 0q8-8 0-16',
  route:'M3 9h6v6H3zm12-6h6v6h-6zm0 12h6v6h-6zM9 12h3V6h3m-3 6v6h3',
  shield:'M12 2 3 6v5q0 7 9 11 9-4 9-11V6ZM8 12l3 3 5-6',
  code:'M7 7l-5 5 5 5m10 0 5-5-5-5m-3-4-4 18',
  cpu:'M5 5h14v14H5zm4 4h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3',
  lambda:'M4 20 10 8m-4-5h5l7 17h4M3 20h4l4-8',
  layers:'M2 7l10-5 10 5-10 5ZM2 12l10 5 10-5M2 17l10 5 10-5',
  cloud:'M7 19a5 5 0 1 1-1-10 7 7 0 0 1 13 2 4 4 0 0 1 0 8Z',
  db:'M4 6a8 3 0 1 0 16 0A8 3 0 1 0 4 6M4 6v12a8 3 0 0 0 16 0V6M4 12a8 3 0 0 0 16 0',
  mysql:'M2 5Q6 3 11 6q6-1 8 6l3 3-4-1q-3-3-7-2l-3 4-1-4Q6 8 2 5ZM15 14q1 4 7 6-6 0-9-3M9 8h.1',
  postgres:'M8 16q-4 5-5-5T12 4q12-3 8 8l-2 3m-9-2Q5 5 12 5t3 9q-1 8-3 8t-1-9q-4 1-6 5 4 1 5-1M14 14q3 5 7 2m-11-7h.2m5-1h.2',
  leaf:'M12 22V8m0 11Q2 16 12 2q10 14 0 17Z',cube:'M12 2 3 7v10l9 5 9-5V7ZM3 7l9 5 9-5m-9 5v10',
  ring:'M1 12Q12 1 23 12 12 23 1 12ZM8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0',
  queue:'M3 6v12m6-9v6m6-6v6m6-9v12M6 4h12M6 20h12',
  share:'M3 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0M15 5a3 3 0 1 0 6 0 3 3 0 1 0-6 0m0 14a3 3 0 1 0 6 0 3 3 0 1 0-6 0M9 11l6-5m-6 7 6 5',
  stream:'M2 7c7-8 13 8 20 0M2 12c7-8 13 8 20 0M2 17c7-8 13 8 20 0',
  spark:'M13 2l1 7 8 1-7 4 1 7-6-5-7 3 3-7-4-5 8 1Z',
  bucket:'M3 5a9 3 0 1 0 18 0A9 3 0 1 0 3 5M3 5l3 15q6 3 12 0l3-15M6 15q6 3 12 0',
  dots:'M4 7h.1M14 4h.1M10 12h.1M19 11h.1M5 19h.1M16 18h.1',bars:'M4 4v16m5-16v16m5-16v16m5-16v10'
};
const signs={
  kafka:'<g fill="var(--control)" stroke="currentColor" stroke-width="2"><path d="M9 5v14m1-7 8-5m-8 5 8 5"/><circle cx="9" cy="12" r="3.4"/><circle cx="9" cy="3.5" r="2.3"/><circle cx="9" cy="20.5" r="2.3"/><circle cx="18" cy="7" r="2.3"/><circle cx="18" cy="17" r="2.3"/></g>',
  redis:'<g fill="currentColor"><path d="M1 15l11 4 11-4v3l-11 4-11-4zm0-5 11 4 11-4v3l-11 4-11-4z"/><path d="m1 7 11-5 11 5-11 5z"/><path fill="#fff" d="m6 7 3-1 3 1-3 1zm7 0 4-1v2z"/></g>',
  rabbit:'<path fill="currentColor" fill-rule="evenodd" d="M3 2h4v8h4V2h4v8h5q2 0 2 2v8q0 2-2 2H5q-2 0-2-2zm12 11v4h4v-4z"/>'
};
function icon(key) {
  const w=['more','dots'].includes(key)?4:key==='pause'?3:1.8;
  return '<svg class="li" aria-hidden="true" viewBox="0 0 24 24" fill="none">'+(signs[key]||
    '<path d="'+paths[key]+'" stroke="currentColor" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round"'+
    (['play','stop'].includes(key)?' fill="currentColor"':'')+'/>')+'</svg>';
}
function emblem(type) {
  const c=L.catalog[type];
  return '<span class="emblem '+c.color+'">'+icon(c.icon)+'</span>';
}
