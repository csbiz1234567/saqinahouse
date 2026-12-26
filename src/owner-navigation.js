const paths=[
 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10M8 4.5l9 5',
 'M2 17h2m4 0h8m4 0h2v-5l-4-5h-4M2 14V4h12v13M6 15a2 2 0 1 0 .01 0M18 15a2 2 0 1 0 .01 0',
 'M3 4h8l10 10-7 7L3 10zM7 7h.1',
 'M3 10a9 9 0 1 1 2 8M3 4v6h6m3-3v6l4 2',
 'M3 7h4m4 0h10M3 17h10m4 0h4M7 5h4v4H7zM13 15h4v4h-4z',
 'M3 3v18h18M7 17v-5m5 5V5m5 12V9'
]
export function ownerNavigation(pages,page,toPrepare){
 const item=i=>'<button type="button" data-do="nav:'+i+'" class="'+(pages[i]===page?'active ':'')+(i===1||i===2?'daily':'secondary')+'"'+
  (pages[i]===page?' aria-current="page"':'')+'><svg width="21" height="21" aria-hidden="true" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="'+paths[i]+'"/></svg>'+
  '<span>'+pages[i]+'</span>'+(i===2&&toPrepare?'<b class="to-pack" title="To prepare">'+toPrepare+'</b>':'')+'</button>'
 return '<h2>Saqina House</h2><small>OWNER WORKSPACE</small>'+
  item(1)+item(2)+'<button type="button" class="more-tools" data-do="more" aria-expanded="false">More</button>'+
  [0,6,3,4,5].map(item).join('')+'<div class="base"><a href="#beauty">View shop ↗</a></div>'
}
