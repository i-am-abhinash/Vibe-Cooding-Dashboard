type Cell=string|number;
export type ProgressReport={title:string;generatedAt:string;cycle:string;cycleStatus:string;scope:string;summary:Cell[][];sections:{title:string;headers:string[];rows:Cell[][]}[];notes:string[]};
const html=(v:unknown)=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
export const csvCell=(v:unknown)=>{let s=String(v??'');if(typeof v!=='number'&&/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
// Only allow genuine HTTPS GitHub URLs to become clickable in offline reports.
export function reportCell(value:unknown,header:string){
 const display=String(value??'');
 if(/repository|\bPR\b/i.test(header)){
  try{
   const u=new URL(display.trim());
   if(u.protocol==='https:'&&u.hostname==='github.com'&&!u.username&&!u.password&&!u.port&&u.pathname.split('/').filter(Boolean).length>=2){
    return '<a class="repo-link" href="'+html(u.href)+'" target="_blank" rel="noopener noreferrer">'+html(display)+'</a>';
   }
  }catch{/* missing or malformed URLs remain plain text */}
 }
 return html(display);
}
export function reportHtml(report:ProgressReport){
 const tables=report.sections.map(s=>'<section><h2>'+html(s.title)+' <small>('+s.rows.length+' records)</small></h2>'+(s.rows.length?'<div class="table-scroll"><table><thead><tr>'+s.headers.map(h=>'<th scope="col">'+html(h)+'</th>').join('')+'</tr></thead><tbody>'+s.rows.map(r=>'<tr>'+s.headers.map((h,i)=>'<td>'+reportCell(r[i],h)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>':'<p class="empty">No records for this period.</p>')+'</section>').join('');
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+html(report.title)+'</title><style>body{font:14px/1.5 system-ui,Segoe UI,Arial,sans-serif;color:#14233b;background:#eef3fa;margin:0;padding:28px}main{max-width:1600px;margin:auto}header{background:#10263e;color:white;border-radius:14px;padding:26px;margin-bottom:20px}h1{font-size:28px;margin:4px 0 8px}h2{font-size:19px;margin:0 0 12px}small{font-size:12px;color:#64748b;font-weight:400}.brand{letter-spacing:2px;color:#89d5ff;font-size:12px;font-weight:bold}.meta{font-size:13px;color:#d5e4f7;margin:0}.summary{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:20px}.metric{border:1px solid #d8e4f2;background:white;padding:14px;border-radius:10px}.metric strong{font-size:24px;display:block;color:#1462a5}.metric span{font-size:12px;color:#415575}section{background:white;border:1px solid #d8e4f2;border-radius:12px;padding:16px;margin-bottom:16px}.table-scroll{overflow-x:auto}table{width:100%;border-collapse:collapse;font-size:11px}th,td{border:1px solid #d9e1ec;padding:7px;text-align:left;vertical-align:top;overflow-wrap:anywhere}th{background:#e7effa;color:#183c65}.repo-link{color:#0759a1;text-decoration:underline;overflow-wrap:anywhere;word-break:break-word}.repo-link:visited{color:#5b378a}tr:nth-child(even){background:#f7f9fc}.empty{color:#64748b}footer{font-size:12px;color:#475569;padding:12px 0} @page{size:A4 landscape;margin:10mm}@media print{body{background:white;padding:0;font-size:10px}main{max-width:none}header{color:#14233b;background:white;border:1px solid #bac9dc;padding:12px}.brand,.meta{color:#24456a}.summary{grid-template-columns:repeat(4,1fr)}.metric{padding:8px}.metric strong{font-size:18px}section{padding:6px;border:0;break-inside:auto}h2{break-after:avoid}.table-scroll{overflow:visible}table{font-size:7px;table-layout:auto}td,th{padding:3px;max-width:160px;word-break:break-word}thead{display:table-header-group}tr{break-inside:avoid}h1{font-size:22px}}</style></head><body><main><header><div class="brand">VIBE CODING DASHBOARD</div><h1>'+html(report.title)+'</h1><p class="meta">Cycle: '+html(report.cycle)+' · '+html(report.cycleStatus)+' | Generated: '+html(report.generatedAt)+' IST | '+html(report.scope)+'</p></header><div class="summary">'+report.summary.map(([k,v])=>'<div class="metric"><strong>'+html(v)+'</strong><span>'+html(k)+'</span></div>').join('')+'</div>'+tables+'<footer><strong>Report notes</strong><ul>'+report.notes.map(n=>'<li>'+html(n)+'</li>').join('')+'</ul>Internal team report · Keep confidential. To save as PDF, open this file in a browser and use Print → Save as PDF.</footer></main></body></html>';
}
export function reportCsv(report:ProgressReport){
 const sections=[{title:'Report information',headers:['Metric','Value'],rows:[['Title',report.title],['Cycle',report.cycle],['Cycle status',report.cycleStatus],['Generated (IST)',report.generatedAt],['Scope',report.scope],...report.summary]},{title:'Notes',headers:['Note'],rows:report.notes.map(n=>[n])},...report.sections];
 const headers=[...new Set(sections.flatMap(s=>s.headers))];
 const lines=[['Section',...headers].map(csvCell).join(',')];
 for(const s of sections)for(const row of s.rows)lines.push([s.title,...headers.map(h=>{const i=s.headers.indexOf(h);return i===-1?'':row[i];})].map(csvCell).join(','));
 return '\uFEFF'+lines.join('\r\n');
}
export function downloadReport(report:ProgressReport,format:'html'|'csv'){
 const blob=new Blob([format==='html'?reportHtml(report):reportCsv(report)],{type:format==='html'?'text/html;charset=utf-8':'text/csv;charset=utf-8'});
 const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='vibe-progress-'+report.cycle.replace(/[^a-zA-Z0-9-]+/g,'-')+'-'+new Date().toISOString().slice(0,10)+'.'+format;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
