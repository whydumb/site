(() => {
  const panel = document.createElement('div')
  panel.id = 'explorer'
  document.querySelector('#tabs').after(panel)
  const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
  const external = (url,label) => /^https?:\/\//i.test(url || '') ? `<a href="${esc(url)}" target="_blank" rel="noreferrer">${esc(label)} ↗</a>` : ''
  const memberLink = u => '#person/'+encodeURIComponent(u)
  const fmt = n => Number(n).toFixed(5)
  const diff = (a,b) => {const d=Math.round(a*1e5)-Math.round(b*1e5);return (d>0?'+':'')+fmt(d/1e5)}
  const time = s => s?.length>10 ? new Date(s).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',hour12:false})+' KST' : (s || '시각 미공개')
  let archive, loading, page=0, term='', mode='rank'
  const ticks = new Map()
  const stats = new Map()
  function timeline(id,t) {
    if(ticks.has(id)) return ticks.get(id)
    const list=t.h.map(([source,score,rank])=>({source,score,rank,when:archive.dates[source][0],type:'순위표 관측'}))
    for(const [when,score,source,type] of t.dated) list.push({when,score,source,type})
    list.sort((a,b)=>Date.parse(a.when)-Date.parse(b.when))
    ticks.set(id,list)
    return list
  }
  function metric(id,t) {
    if(stats.has(id)) return stats.get(id)
    const points=timeline(id,t), values=points.map(p=>p.score)
    const summary={points,first:values[0],last:values.at(-1),span:values.length>1 ? Math.max(...values)-Math.min(...values) : null}
    stats.set(id,summary)
    return summary
  }
  function head() {
    return '<div class="board-modes"><a href="#leaders" aria-current="page">종합 순위</a><a href="#leaders/invsqrt">핵융합 · 역제곱근</a><a href="#leaders/dqi">조합 최적화</a><a href="#leaders/dfthcsos">양자화학</a></div>'
  }
  function directory() {
    panel.innerHTML=head()+`<section class="standings"><div class="board-tools"><div><h2>팀과 참가자</h2><p>${archive.start} ~ ${archive.end} · 대회 개막 ${archive.open} · ${archive.dates.length}개 순위표</p></div>
    <input type="search" id="people-search" aria-label="팀 이름, 참가자 이름 또는 Kaggle 아이디" placeholder="팀 · 참가자 · Kaggle ID"></div>
    <div class="research-actions"><label>정렬 <select id="sort-period"><option value="rank">현재 순위</option><option value="range">관측 변동 폭</option><option value="net">첫 기록 대비 상승</option></select></label><button id="export-all">기간 전체 CSV ↓</button></div>
    <div class="wide"><table><thead><tr><th>현재 순위</th><th>팀 / 구성원</th><th>공개 점수¹</th><th>첫 기록 대비</th><th>변동 폭²</th></tr></thead><tbody id="research-list"></tbody></table></div>
    <div class="board-bottom"><span id="result-total"></span><div><button id="rp">‹</button> <span id="pnum"></span> <button id="rn">›</button></div></div></section>
    <p class="case-caption">¹ 팀의 마지막 관측 점수　² 관측 최고점 − 최저점. 순위표와 날짜가 확인된 반영 제출을 비교합니다. 대회는 10월 22일 시작했고 전체 순위표 사본은 11월 14일부터 있습니다. 사본 사이의 제출은 누락될 수 있습니다. <a href="#scores">모든 관측 변동 보기 →</a></p>`
    const search=panel.querySelector('#people-search')
    search.value=term; search.oninput=()=>{term=search.value; page=0; listTeams()}
    const sort=panel.querySelector('#sort-period')
    sort.value=mode;sort.onchange=()=>{mode=sort.value;page=0;listTeams()}
    panel.querySelector('#rp').onclick=()=>{page--;listTeams()}
    panel.querySelector('#rn').onclick=()=>{page++;listTeams()}
    panel.querySelector('#export-all').onclick=download
    listTeams()
  }
  function listTeams() {
    const q=term.trim().toLowerCase(),size=20
    const list=Object.entries(archive.teams).filter(([id,t])=>!q || [id,t.name,...t.members.flatMap(u=>[u,archive.people[u]?.name,archive.people[u]?.profile?.gitHubUserName])].join(' ').toLowerCase().includes(q))
    const value=([id,t])=>{const m=metric(id,t);return mode==='net'?(m.points.length>1?m.last-m.first:-Infinity):(m.span ?? -Infinity)}
    list.sort((a,b)=>(mode==='rank'?0:value(b)-value(a)) || (a[1].rank??1e8)-(b[1].rank??1e8) || a[0].localeCompare(b[0]))
    const pages=Math.max(1,Math.ceil(list.length/size))
    page=Math.max(0,Math.min(page,pages-1))
    panel.querySelector('#research-list').innerHTML=list.slice(page*size,(page+1)*size).map(([id,t])=>{
      const m=metric(id,t)
      const handles=t.members.map(u=>`<a href="${memberLink(u)}">@${esc(u)}</a>`).join(' ')
      return `<tr><td>${t.rank??'—'}</td><td><a class="team-name" href="#team/${id}">${esc(t.name)}</a><small class="handles">${handles}</small></td><td>${fmt(m.last)}</td>
      <td>${m.span===null?'—':diff(m.last,m.first)}</td><td>${m.span===null?'—':fmt(m.span)}</td></tr>`
    }).join('') || '<tr><td colspan="5">검색 결과가 없습니다.</td></tr>'
    panel.querySelector('#result-total').textContent=list.length.toLocaleString()+'팀'
    panel.querySelector('#pnum').textContent=(page+1)+' / '+pages
    panel.querySelector('#rp').disabled=!page;panel.querySelector('#rn').disabled=page+1===pages
  }
  let movements
  function changeFeed() {
    if(!movements){
      movements=[]
      for(const [id,t] of Object.entries(archive.teams)){
        const ps=timeline(id,t)
        ps.forEach((next,i)=>{
          if(i && ps[i-1].score!==next.score)movements.push({id,next,before:ps[i-1].score})
        })
      }
      movements.sort((a,b)=>Date.parse(b.next.when)-Date.parse(a.next.when) || a.id.localeCompare(b.id))
    }
    panel.innerHTML=`<section class="standings"><div class="board-tools"><div><h2>관측된 점수 변동</h2><p>${archive.start} ~ ${archive.end} · 동일 팀의 연속 기록 비교</p></div><input id="move-filter" type="search" aria-label="변동 기록 팀 검색" placeholder="팀 검색"></div>
    <div class="wide"><table><thead><tr><th>날짜</th><th>팀</th><th>이전 점수</th><th>새 점수</th><th>증감</th><th>자료</th></tr></thead><tbody></tbody></table></div>
    <div class="board-bottom"><span id="move-count"></span><div><button id="older">‹</button> <span id="move-page"></span> <button id="newer">›</button></div></div></section>`
    let current=0
    function update(){
      const q=panel.querySelector('#move-filter').value.trim().toLowerCase()
      const list=movements.filter(r=>archive.teams[r.id].name.toLowerCase().includes(q))
      panel.querySelector('tbody').innerHTML=list.slice(current*25,current*25+25).map(({id,next,before})=>
        `<tr><td>${esc(next.when.slice(0,10))}</td><td><a href="#team/${id}">${esc(archive.teams[id].name)}</a></td>
        <td>${fmt(before)}</td><td>${fmt(next.score)}</td><td>${diff(next.score,before)}</td><td>${external(archive.dates[next.source][1],'원본')}</td></tr>`).join('') || '<tr><td colspan="6">검색 결과가 없습니다.</td></tr>'
      panel.querySelector('#move-count').textContent=list.length.toLocaleString()+'건'
      panel.querySelector('#move-page').textContent=(current+1)+' / '+Math.max(1,Math.ceil(list.length/25))
      panel.querySelector('#older').disabled=current===0
      panel.querySelector('#newer').disabled=(current+1)*25>=list.length
    }
    panel.querySelector('#move-filter').oninput=()=>{current=0;update()}
    panel.querySelector('#older').onclick=()=>{current--;update()}
    panel.querySelector('#newer').onclick=()=>{current++;update()}
    update()
  }
  function download() {
    const csv=[['team_id','team','UTC_date_or_timestamp','type','public_score','rank','source']]
    for(const [id,t] of Object.entries(archive.teams)){
      for(const p of timeline(id,t)) csv.push([id,t.name,p.when,p.type,p.score,p.rank,archive.dates[p.source][1]])
      for(const r of t.ledger||[]) csv.push([id,t.name,r.time,'작성자 공개 제출',r.score,'',r.url])
    }
    const quote=v=>'"'+String(v??'').replace(/^[=+@\-\t\r]/,"'$&").replaceAll('"','""')+'"'
    const file=URL.createObjectURL(new Blob(['\ufeff',csv.map(row=>row.map(quote).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}))
    const a=document.createElement('a');a.href=file;a.download='QTrace-'+archive.start+'_'+archive.end+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(file),2000)
  }
  function chart(points) {
    const unique=new Map(points.map(p=>[Date.parse(p.when),p.score]))
    const xy=[...unique], scores=xy.map(p=>p[1])
    if(xy.length<2)return '<p>점수 비교에는 서로 다른 두 관측 시점이 필요합니다.</p>'
    const lo=Math.min(...scores),hi=Math.max(...scores),start=xy[0][0],end=xy.at(-1)[0]
    const coords=xy.map(([ts,v])=>[62+612*(ts-start)/(end-start),112-94*(v-lo)/(hi-lo||1)])
    return `<svg viewBox="0 0 700 145" role="img" aria-label="날짜별로 관측된 공개 점수"><path d="M58 18V112H680" fill="none" stroke="#bdced0"/>
    <text x="0" y="22">${fmt(hi)}</text><text x="0" y="114">${fmt(lo)}</text>
    <polyline fill="none" stroke="#258674" stroke-dasharray="3 3" points="${coords.map(p=>p.join(',')).join(' ')}"/>
    ${coords.map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="3" fill="#00745d"><title>${esc(points.find(p=>Date.parse(p.when)===xy[i][0])?.when)} · ${fmt(scores[i])}</title></circle>`).join('')}
    <text x="62" y="138">${points[0].when.slice(0,10)}</text><text x="674" y="138" text-anchor="end">${points.at(-1).when.slice(0,10)}</text></svg>`
  }
  function works(u) {
    const items=archive.people[u]?.works || []
    return items.length ? items.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(w=>`<li><small>${esc(w.kind)} · ${esc(w.date)}</small> ${external(w.url,w.title)}${w.excerpt?`<p class="source-excerpt">원문 발췌 · ${esc(w.excerpt)}…</p>`:''}${(w.links||[]).map(url=>external(url,'본문 인용 · '+new URL(url).hostname)).join('　')}</li>`).join('') : ''
  }
  function teamPage(id){
    const t=archive.teams[id];if(!t){panel.textContent='해당 팀의 기록을 찾을 수 없습니다.';return}
    const m=metric(id,t),p=m.points
    const materials=t.members.map(u=>{const w=works(u);return w?`<h3>@${esc(u)}</h3><ul>${w}</ul>`:''}).join('')
    panel.innerHTML=`<p class="crumb"><a href="#leaders">← 전체 팀</a></p><section class="case-summary"><small>${t.current?'공식 순위표':'과거 순위표'} · 팀 #${id}</small><h2>${esc(t.name)}</h2>
    <p>${t.rank ? t.rank+'위 · ' : ''}마지막 관측 ${fmt(m.last)} · 첫 기록 대비 ${m.span===null?'비교 대기':diff(m.last,m.first)} · 관측 변동 폭 ${m.span===null?'비교 대기':fmt(m.span)}</p>
    <p>누적 제출 ${t.count??'미확인'} · 마지막 제출 ${esc(time(t.last))}</p></section>
    <section class="docs"><h3>팀 구성원</h3>${t.intro ? `<p>${esc(t.intro)}</p>` : ''}<div class="people-grid">${t.members.map(u=>`<a href="${memberLink(u)}"><b>${esc(archive.people[u]?.name||u)}</b><small>@${esc(u)}${t.leader===u?' · 팀 리더':''} ↗</small></a>`).join('') || '공개 명단 미확인'}</div></section>
    <section class="docs"><h3>공개 점수 이력 · ${p.length}건</h3>${chart(p)}
    <details><summary>관측별 점수·증감·원본 모두 보기</summary><div class="wide"><table><thead><tr><th>시점</th><th>기록</th><th>점수</th><th>직전 대비</th><th>출처</th></tr></thead><tbody>
    ${p.map((v,i)=>`<tr><td>${esc(time(v.when))}</td><td>${v.type}</td><td>${fmt(v.score)}</td><td>${i?diff(v.score,p[i-1].score):'첫 기록'}</td><td>${external(archive.dates[v.source][1],'원본')}</td></tr>`).reverse().join('')}</tbody></table></div></details></section>
    <section class="docs"><h3>작성자가 공개한 제출 설명 · ${t.ledger?.length||0}건</h3>${(t.ledger||[]).map(r=>`<details><summary>${esc(r.id?'#'+r.id:r.time)} · ${esc(r.score)} · ${esc(r.ko)}</summary><p>${esc(r.desc || '별도 제출 설명 원문 미확인')}</p>${external(r.url,'원장')}　${external(r.code,'코드')}　${external(r.report,'보고서')}</details>`).join('') || '<p>제출 ID와 직접 연결된 설명이 공개 자료에서 확인되지 않았습니다.</p>'}</section>
    <section class="docs"><h3>팀원이 공개한 대회 자료</h3>${(t.refs||[]).map(([label,url])=>external(url,label)).join('　')}${materials || '<p>연결된 공개 노트북·토론 글이 없습니다.</p>'}</section>`
  }
  function profileInfo(p){
    if(!p)return '<p>공개 프로필의 추가 정보를 확인 중입니다.</p>'
    const gh=p.gitHubUserName && external('https://github.com/'+encodeURIComponent(p.gitHubUserName),'GitHub · '+p.gitHubUserName)
    return `<p>${esc(p.tagline||'')}</p><p>${esc(p.bio||'')}</p><div class="links">${gh||'<small>프로필에 공개한 GitHub 없음</small>'}${external(p.websiteUrl,'개인 사이트')}</div>`
  }
  async function personPage(u){
    const person=archive.people[u];if(!person){panel.textContent='해당 참가자를 찾을 수 없습니다.';return}
    const memberships=Object.entries(archive.teams).filter(([,t])=>t.members.includes(u))
    panel.innerHTML=`<p class="crumb"><a href="#leaders">← 전체 팀</a>　${memberships.map(([id,t])=>`<a href="#team/${id}">${esc(t.name)}</a>`).join(' · ')}</p>
    <section class="docs"><h2>${esc(person.name)}</h2>${external('https://www.kaggle.com/'+encodeURIComponent(u),'Kaggle · @'+u)}<div id="person-bio">${profileInfo(person.profile)}</div></section>
    <section class="docs"><h3>이 대회에서 공개한 자료</h3><ul>${works(u)||'<li>공개 노트북·토론 연결 미확인</li>'}</ul></section>`
    if(!person.profile){
      const box=panel.querySelector('#person-bio')
      try{
        const r=await fetch('/api/participants/'+encodeURIComponent(u),{signal:AbortSignal.timeout(8000)})
        if(!r.ok)throw Error()
        const p=await r.json();person.profile=p;box.innerHTML=profileInfo(p)
      }catch{box.textContent='추가 프로필 정보를 가져오지 못했습니다. 위 Kaggle 프로필에서 확인할 수 있습니다.'}
    }
  }
  async function draw(){
    const hash=location.hash
    const isList=['','#leaders','#leaders/overall','#scores','#logs'].includes(hash)
    const match=hash.match(/^#(team|person|logs)\/(.+)$/)
    if((!isList && !match) || hash.startsWith('#logs/name:') || hash.startsWith('#logs/name%3A')){document.body.classList.remove('research-mode');panel.hidden=true;return}
    document.body.classList.add('research-mode');panel.hidden=false
    const who=match?.[1]==='person'
    document.querySelector('h1').textContent=who?'참가자 프로필':match?'팀 연구 기록':'퀀텀 리더보드'
    if(!archive){
      panel.textContent='공개 점수 기록을 불러오는 중입니다.'
      try{
        loading ||= loadArchive()
        archive=await loading
      }catch{loading=null;panel.textContent='공개 기록을 불러오지 못했습니다. 페이지를 다시 열어주세요.';return}
      if(location.hash!==hash)return
    }
    if(match){
      const id=decodeURIComponent(match[2])
      if(who)personPage(id)
      else teamPage(id)
    }else if(hash==='#scores' || hash==='#logs'){document.querySelector('h1').textContent='두 달 점수 변동';changeFeed()}else directory()
  }
  window.addEventListener('hashchange',draw)
  draw()
})()
