(() => {
  const panel = document.querySelector('#explorer')
  const $ = selector => document.querySelector(selector)
  const kst = value => value.length <= 10 ? value : new Date(Date.parse(value)+32400000).toISOString().slice(0,19).replace('T',' ')
  const num = value => value.toLocaleString('ko-KR')
  const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
  const external = (url,label) => /^https?:\/\//i.test(url || '') ? `<a href="${esc(url)}" target="_blank" rel="noreferrer">${esc(label)} ↗</a>` : ''
  const memberLink = u => '#person/'+encodeURIComponent(u)
  const fmt = n => Number(n).toFixed(5)
  const diff = (a,b) => {const d=Math.round(a*1e5)-Math.round(b*1e5);return (d>0?'+':'')+fmt(d/1e5)}
  const time = value => value ? kst(value) + (value.length>10?' KST':'') : '시각 미공개'
  let archive, page=0, term='', mode='rank'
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
  function directory() {
    panel.innerHTML=`<section class="standings"><div class="board-tools"><div><h2>팀과 참가자</h2><p>${archive.start} ~ ${archive.end} · 대회 개막 ${archive.open} · ${archive.dates.length}회 관측</p></div>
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
  function getMoves() {
    if(!movements){
      movements=[]
      for(const [id,t] of Object.entries(archive.teams)){
        const ps=timeline(id,t)
        ps.forEach((next,i)=>{
          if(i && ps[i-1].score!==next.score)movements.push({id,next,prev:ps[i-1],before:ps[i-1].score})
        })
      }
      movements.sort((a,b)=>Date.parse(b.next.when)-Date.parse(a.next.when) || a.id.localeCompare(b.id))
    }
    return movements
  }
  function changeFeed(){
    getMoves()
    panel.innerHTML=`<section class="standings"><div class="board-tools"><div><h2>관측된 점수 변동</h2><p>${archive.start} ~ ${archive.end} · 동일 팀의 연속 기록 비교</p></div><input id="move-filter" type="search" aria-label="변동 기록 팀 검색" placeholder="팀 검색"></div>
    <div class="wide"><table><thead><tr><th>기록 시점 (KST)</th><th>팀</th><th>이전 점수</th><th>새 점수</th><th>증감</th><th>자료</th></tr></thead><tbody></tbody></table></div>
    <div class="board-bottom"><span id="move-count"></span><div><button id="older">‹</button> <span id="move-page"></span> <button id="newer">›</button></div></div></section>`
    let current=0
    function update(){
      const q=panel.querySelector('#move-filter').value.trim().toLowerCase()
      const list=movements.filter(r=>archive.teams[r.id].name.toLowerCase().includes(q))
      panel.querySelector('tbody').innerHTML=list.slice(current*25,current*25+25).map(({id,next,before})=>
        `<tr><td>${esc(kst(next.when))}</td><td><a href="#team/${id}">${esc(archive.teams[id].name)}</a></td>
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
    const github=archive.people[u]?.profile?.gitHubUserName?.toLowerCase()
    const items=[...materials.values()].filter(item=>item.user===u || (github && item.kind==='GitHub' && item.author?.toLowerCase()===github))
    return items.length ? items.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(w=>`<li><small>${esc(w.kind)} · ${esc(kst(w.date))}</small> ${external(w.url,w.title)}${w.excerpt?`<p class="source-excerpt">원문 발췌 · ${esc(w.excerpt)}…</p>`:''}${(w.links||[]).map(url=>external(url,'본문 인용 · '+new URL(url).hostname)).join('　')}</li>`).join('') : ''
  }
  function teamPage(id){
    const t=archive.teams[id];if(!t){panel.textContent='해당 팀의 기록을 찾을 수 없습니다.';return}
    const m=metric(id,t),p=m.points
    const materials=t.members.map(u=>{const w=works(u);return w?`<h3>@${esc(u)}</h3><ul>${w}</ul>`:''}).join('')
    panel.innerHTML=`<p class="crumb"><a href="#leaders">← 전체 팀</a></p><section class="case-summary"><small>${t.current?'공식 순위표':'과거 순위표'} · 팀 #${id}</small><h2>${esc(t.name)}</h2>
    <p>${t.rank ? t.rank+'위 · ' : ''}마지막 관측 ${fmt(m.last)} · 첫 기록 대비 ${m.span===null?'비교 대기':diff(m.last,m.first)} · 관측 변동 폭 ${m.span===null?'비교 대기':fmt(m.span)}</p>
    <p><a href="#hours/${id}">이 팀의 상승 시간대 분석 →</a></p><p>누적 제출 ${t.count??'미확인'} · 마지막 제출 ${esc(time(t.last))}</p></section>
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

  const materials = new Map()
  const boardUrl = 'https://www.kaggle.com/competitions/google-verifiable-quantum-circuit-compilation/leaderboard'
  const cacheKey = 'qtrace:live:6'
  let cache = {changes:[], items:[]}
  let lastBoard
  let lastCheck = 0

  // Keep in sync with corePapers in app/api/live/route.ts.
  const corePapers = new Map([
    ['2610.23832','대회 출제'],['2408.08292','DQI'],
    ['1805.12445','1/√x·산술'],['1712.08254','1/√x·산술'],['2105.12767','1/√x·쿨롱'],['2308.12352','1/√x·쿨롱'],
    ['1805.03662','화학·조회표'],['1812.00954','화학·조회표'],['1902.02134','화학·인수분해'],['2007.14460','화학·인수분해'],['2011.03494','화학·인수분해'],
    ['1905.07682','회로 기법'],['2407.17966','회로 기법'],['2505.15917','회로 기법'],
  ])
  function readPapers(xml) {
    const feed = new DOMParser().parseFromString(xml, 'application/xml')
    return [...feed.querySelectorAll('entry')].map(entry => {
      const field = name => entry.querySelector(name)?.textContent.trim().replace(/\s+/g,' ') || ''
      const id = field('id').split('/abs/')[1]
      return {
        kind:'논문', title:field('title'), date:field('published'), url:'https://arxiv.org/abs/'+id,
        author:[...entry.querySelectorAll('author name')].map(n=>n.textContent).join(', '),
        excerpt:field('summary'), updated:field('updated'), core:corePapers.get(id.replace(/v\d+$/,'')),
      }
    })
  }

  function addMaterial(item) {
    if (!item.title || !Number.isFinite(Date.parse(item.date)) || !/^https?:\/\//.test(item.url)) return
    const key = item.url.replace(/(arxiv.org\/abs\/[\d.]+)v\d+$/, '$1')
    const old = materials.get(key)
    if (old && Date.parse(old.updated || old.date) > Date.parse(item.updated || item.date)) return
    materials.set(key, {...old,...item})
  }

  function applyBoard(board, replay=false) {
    if (!board || (lastBoard && board.at <= lastBoard)) return
    const source = archive.dates.length
    const changes = []
    if (!replay) {
      for (const t of Object.values(archive.teams)) {
        t.current=false
        t.rank=null
      }
    }
    for (const row of board.rows) {
      const [id, score, rank, name, count, last, members] = row
      const t = archive.teams[id] ||= {h:[],dated:[],members:[]}
      t.rank=rank
      const previous = t.h.at(-1)
      if (name) {
        Object.assign(t,{name,rank,count,last,current:true})
        t.members = members.map(([user,display])=>{
          if (!Object.hasOwn(archive.people,user)) archive.people[user]={name:display || user}
          return user
        })
      }
      if (previous && previous[1] === score && lastBoard) continue
      if (lastBoard && !replay) changes.push(row)
      t.h.push([source,score,rank])
      ticks.delete(id)
      stats.delete(id)
    }
    if (!lastBoard || replay || changes.length) {
      archive.dates.push([board.at,boardUrl])
      movements = null
      if (changes.length) cache.changes.push({at:board.at,rows:changes})
    }
    archive.end = kst(board.at).slice(0,10)
    lastBoard = board.at
  }

  function applySources(sources) {
    for (const [name, data] of Object.entries(sources)) {
      if (!data) continue
      if (name==='순위표') applyBoard(data)
      else if (name==='arXiv') readPapers(data).forEach(addMaterial)
      else data.forEach(addMaterial)
    }
  }

  function syncLabel(checked, failed=[]) {
    $('#fresh').textContent = `${location.protocol==='file:'?'저장본':'5분마다 확인'} · ${time(checked)}${failed.length?' · 갱신 실패 '+failed.join(', ')+' (저장본 표시)':''}`
  }

  async function refresh(manual=false) {
    const beforeChanges=cache.changes.length, beforeItems=cache.items.length
    const button = $('#reload')
    if (button.disabled || location.protocol==='file:') return
    button.disabled = true
    lastCheck = Date.now()
    $('#fresh').textContent = '공개 자료와 순위표 확인 중…'
    try {
      const response = await fetch('/api/live',{signal:AbortSignal.timeout(14000)})
      if (!response.ok) throw Error()
      const {checked,sources} = await response.json()
      applySources(sources)
      cache.items = [...materials.values()].filter(w=>seedItems.get(w.url)!==(w.updated||w.date))
      cache.checked = checked
      syncLabel(checked,Object.keys(sources).filter(k=>!sources[k]))
      try { localStorage.setItem(cacheKey,JSON.stringify(cache)) }
      catch { $('#fresh').textContent+=' · 브라우저 저장 공간 부족' }
      const changed = cache.changes.length!==beforeChanges || cache.items.length!==beforeItems || manual
      if (!changed) return
      if (manual || (!panel.contains(document.activeElement) && !panel.querySelector('details[open]'))) draw()
      else $('#fresh').textContent+=' · 탭을 다시 열면 반영됩니다'
    } catch {
      $('#fresh').textContent = '연결 실패 · 저장된 기록 표시 · '+time(cache.checked || archive.seed.checked)
    } finally {
      button.disabled = false
    }
  }

  const seedItems = new Map()
  async function start() {
    panel.textContent='공개 기록을 불러오는 중입니다.'
    const bytes=Uint8Array.from(atob($('#history-payload').textContent),c=>c.charCodeAt(0))
    archive=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json()
    for(const [user,p] of Object.entries(archive.people)) {
      for(const work of p.works || []) addMaterial({...work,user})
    }
    applySources(archive.seed.sources)
    for (const item of materials.values()) seedItems.set(item.url,item.updated || item.date)
    try {
      const saved = JSON.parse(localStorage.getItem(cacheKey))
      if (saved && saved.seed===archive.seed.checked) cache=saved
    } catch { /* Storage may be disabled. */ }
    cache.seed=archive.seed.checked
    cache.changes.forEach(entry=>applyBoard(entry,true))
    cache.items.forEach(addMaterial)
    syncLabel(cache.checked || archive.seed.checked)
    window.addEventListener('hashchange',draw)
    draw()
    if (location.protocol==='file:') { $('#reload').hidden=true; return }
    $('#reload').onclick=()=>refresh(true)
    const check = () => {
      if (!document.hidden && Date.now()-lastCheck>=300000) refresh()
    }
    document.addEventListener('visibilitychange',check)
    setInterval(check,15000)
    check()
  }

  function materialLine(item) {
    const by = item.user ? (Object.hasOwn(archive.people,item.user) ? `<a href="${memberLink(item.user)}">@${esc(item.user)}</a>` : external('https://www.kaggle.com/'+encodeURIComponent(item.user),'@'+item.user)) : esc(item.author)
    return `<article class="material">
      <div class="source-type">${esc(item.kind)}</div>
      <div><strong>${external(item.url,item.title)}</strong>${item.core ? `<span class="core">핵심 · ${esc(item.core)}</span>` : ''}
      <div class="byline">${by || ''}</div>
      ${item.excerpt ? `<details><summary>${item.kind==='논문'?'초록':'설명'} 보기</summary><p>${esc(item.excerpt)}</p></details>` : ''}</div>
      <time>${esc(kst(item.date))}<small>${item.kind==='GitHub'?'최근 푸시':item.kind==='논문'?'arXiv 제출':'게시'}</small></time>
    </article>`
  }

  const libraryState = {kind:'',query:'',limit:30}
  function library() {
    const state=libraryState
    const all = [...materials.values()].sort((a,b)=>Date.parse(b.date)-Date.parse(a.date))
    panel.innerHTML=`<section class="docs library">
      <div class="heading"><h2>논문과 공개 자료</h2><span id="lib-total"></span></div>
      <div class="tools"><input id="lib-search" type="search" placeholder="제목 · 저자 · 초록 검색" aria-label="자료 검색">
      <select id="lib-kind" aria-label="자료 유형"><option value="">전체 자료</option>
      <option value="core">핵심 논문</option>${['논문','GitHub','노트북','토론'].map(kind=>`<option>${kind}</option>`).join('')}</select></div>
      <p class="hint">arXiv의 관련 연구, 대회명을 언급한 GitHub 저장소, Kaggle 대회 노트북과 토론을 모았습니다. 핵심 논문은 대회 출제 논문이 다루는 1/√x, DQI, 화학 시뮬레이션 회로의 기반 연구입니다. GitHub는 최근 푸시 시각을 표시합니다.</p>
      <div id="lib-list"></div><button class="more" id="lib-more">더 보기 ↓</button></section>`
    const search=$('#lib-search'), kind=$('#lib-kind')
    search.value=state.query
    kind.value=state.kind
    function update() {
      const q=state.query.toLowerCase().trim()
      const list=all.filter(w=>(!state.kind || (state.kind==='core' ? w.core : w.kind===state.kind)) &&
        (!q || [w.title,w.author,w.user,w.excerpt,w.url,w.core].join(' ').toLowerCase().includes(q)))
      $('#lib-total').textContent=num(list.length)+'건'
      $('#lib-list').innerHTML=list.slice(0,state.limit).map(materialLine).join('') || '<p class="empty">일치하는 자료가 없습니다.</p>'
      $('#lib-more').hidden=list.length<=state.limit
    }
    search.oninput=kind.onchange=()=>{state.query=search.value;state.kind=kind.value;state.limit=30;update()}
    $('#lib-more').onclick=()=>{state.limit+=30;update()}
    update()
  }


  function rises() {
    const events = getMoves().filter(m=>m.next.score>m.before).map(m=>({
      ...m, source:m.next.type==='순위표 관측'?'관측':'반영 제출',
      url:archive.dates[m.next.source][1], priorUrl:archive.dates[m.prev.source][1]
    }))
    for(const [id,t] of Object.entries(archive.teams)) {
      const ledger=(t.ledger||[]).filter(v=>v.time).sort((a,b)=>Date.parse(a.time)-Date.parse(b.time))
      ledger.forEach((entry,i)=>{
        const prior=ledger[i-1]
        if (!prior || +entry.score<=+prior.score) return
        events.push({id,source:'작성자 원장',before:+prior.score,prev:{when:prior.time},
          next:{when:entry.time,score:+entry.score},url:entry.url,priorUrl:prior.url,entry})
      })
    }
    for (const m of events) {
      m.stamp=kst(m.next.when)
      m.day=m.stamp.slice(0,10)
      m.hour=m.stamp.length>10 ? Number(m.stamp.slice(11,13)) : -1
      m.gain=Math.round(m.next.score*1e5)-Math.round(m.before*1e5)
    }
    return events.sort((a,b)=>Date.parse(b.next.when)-Date.parse(a.next.when) || b.gain-a.gain)
  }

  function related(m) {
    const t=archive.teams[m.id]
    const handles=t.members.map(u=>archive.people[u]?.profile?.gitHubUserName?.toLowerCase()).filter(Boolean)
    const own=[], nearby=[]
    const stamp=Date.parse(m.next.when)
    for (const item of materials.values()) {
      const linked=t.members.includes(item.user) || (item.kind==='GitHub' && handles.includes(item.author?.toLowerCase()))
      const distance=Math.abs(Date.parse(item.date)-stamp)
      if (linked) own.push(item)
      else if (distance<=3*86400000) nearby.push(item)
    }
    const byDistance=(a,b)=>Math.abs(Date.parse(a.date)-stamp)-Math.abs(Date.parse(b.date)-stamp)
    const papers=nearby.filter(w=>w.kind==='논문').sort(byDistance).slice(0,3)
    const rest=nearby.filter(w=>w.kind!=='논문').sort(byDistance).slice(0,4)
    const entry=m.entry
    const refs=(t.refs||[]).map(([label,url])=>external(url,label)).join(' · ')
    return `<div class="evidence">
      <a href="#team/${m.id}">${esc(t.name)} 팀 기록 →</a>
      <p>${m.source==='관측'?'관측 구간':'비교 기록'}　${esc(kst(m.prev.when))} → ${esc(m.stamp)} · ${external(m.priorUrl,'이전 출처')}　${external(m.url,'이후 출처')}</p>
      ${entry?`<p>${esc(entry.ko)} · 제출 #${esc(entry.id)}</p><p>${esc(entry.desc)}</p>${external(entry.code,'코드')}　${external(entry.report,'보고서')}`:''}
      <h3>팀에서 공개한 자료</h3>${refs}
      ${own.sort(byDistance).slice(0,5).map(materialLine).join('') || (refs?'':'<p>공개 자료 연결 미확인</p>')}
      <h3>기록 전후 3일의 논문과 자료</h3><p class="hint">시간이 가까운 순으로 표시합니다. 해당 팀의 사용 여부는 확인되지 않았습니다.</p>
      ${[...papers,...rest].map(materialLine).join('') || '<p>가까운 시기에 공개된 자료가 없습니다.</p>'}
      <a href="#library">논문·자료 전체 검색 →</a>
    </div>`
  }

  const filters={query:'',start:'',end:'',source:'',sort:'latest',hour:null,limit:25}
  let scope
  function hours(teamId) {
    const f=filters
    if (scope!==teamId) {
      Object.assign(f,{query:'',hour:null,start:'',end:'',source:'',limit:25})
      scope=teamId
    }
    const team=archive.teams[teamId]
    const events=rises().filter(m=>!teamId || m.id===teamId)
    panel.innerHTML=`<section class="docs hour-panel">
      <div class="heading"><h2>${team?esc(team.name):'전체 팀'} · 점수 상승</h2>${team?'<a href="#hours">전체 팀 보기</a>':''}</div>
      <div class="tools">
        <input id="rise-query" type="search" aria-label="팀 또는 참가자" placeholder="팀 · 참가자 검색" ${team?'hidden':''}>
        <select id="rise-source" aria-label="기록 기준"><option value="">모든 기록</option><option>반영 제출</option><option>작성자 원장</option><option>관측</option></select>
        <input type="date" id="rise-start" aria-label="시작일"><span>~</span><input type="date" id="rise-end" aria-label="종료일">
        <button id="clear">초기화</button>
      </div>
      <div class="totals" id="totals"></div>
      <div class="heading"><h3>시간대별 상승 건수 · KST</h3><button id="all-hours">전체 시간</button></div>
      <div id="histogram"></div>
      <div class="legend"><span id="submitted-total"></span><span id="observed-total"></span><button id="no-hour"></button></div>
      <p class="hint">막대를 누르면 그 시간대의 기록만 표시됩니다. 순위표 관측은 상승을 확인한 시각이며 수집 주기에 따라 몰릴 수 있습니다. 작성자 원장은 공개한 제출끼리 비교합니다.</p>
    </section>
    <section class="docs events"><div class="heading"><h2 id="rise-title"></h2>
      <select id="rise-sort" aria-label="상승 기록 정렬"><option value="latest">최신순</option><option value="gain">상승 폭순</option></select></div>
      <div id="rise-list"></div><button id="rise-more" class="more">더 보기 ↓</button></section>`
    const fields={query:'#rise-query',start:'#rise-start',end:'#rise-end',source:'#rise-source',sort:'#rise-sort'}
    for (const [key,selector] of Object.entries(fields)) {
      const input=$(selector)
      input.value=f[key]
      input.oninput=()=>{f[key]=input.value; f.limit=25; if(key!=='sort') f.hour=null; update()}
    }
    $('#clear').onclick=()=>{scope='reset';f.sort='latest';hours(teamId)}
    $('#rise-more').onclick=()=>{f.limit+=25;update()}
    const choose=hour=>{f.hour=hour===f.hour?null:hour;f.limit=25;update()}
    $('#all-hours').onclick=()=>choose(null)
    $('#no-hour').onclick=()=>choose(-1)
    function update(){
      const q=f.query.trim().toLowerCase()
      const matches=events.filter(m=>{
        const t=archive.teams[m.id]
        return (!q || [t.name,m.id,...t.members].join(' ').toLowerCase().includes(q)) &&
          (!f.source || m.source===f.source) && (!f.start || m.day>=f.start) && (!f.end || m.day<=f.end)
      })
      const bins=Array.from({length:24},()=>({observed:0,submitted:0,total:0}))
      for(const m of matches){
        if(m.hour===-1)continue
        const bin=bins[m.hour]
        bin.total++
        if(m.source==='관측')bin.observed++
        else bin.submitted++
      }
      const max=Math.max(1,...bins.map(b=>b.total))
      $('#histogram').innerHTML=bins.map((b,h)=>{
        const label=`${h}시 · 제출 ${b.submitted}건 · 관측 ${b.observed}건`
        return `<button aria-label="${label}" title="${label}" aria-pressed="${h===f.hour}" ${b.total?'':'disabled'}>
          <b>${b.total || ''}</b><i style="height:${100*b.observed/max}px"></i><i style="height:${100*b.submitted/max}px"></i><span>${String(h).padStart(2,'0')}</span></button>`
      }).join('')
      $('#histogram').querySelectorAll('button').forEach((b,h)=>b.onclick=()=>choose(h))
      $('#submitted-total').textContent='반영 제출·작성자 원장 '+num(bins.reduce((sum,b)=>sum+b.submitted,0))+'건'
      $('#observed-total').textContent='순위표 관측 '+num(bins.reduce((sum,b)=>sum+b.observed,0))+'건'
      const unknown=matches.filter(m=>m.hour===-1).length
      $('#no-hour').textContent=`시각 미상 ${num(unknown)}건`
      $('#no-hour').disabled=!unknown
      $('#no-hour').setAttribute('aria-pressed',f.hour===-1)
      const list=matches.filter(m=>f.hour===null || m.hour===f.hour)
      if (f.sort==='gain') list.sort((a,b)=>b.gain-a.gain)
      const largest=list.reduce((n,m)=>Math.max(n,m.gain),0)
      const mean=list.reduce((n,m)=>n+m.gain,0)/list.length
      $('#totals').innerHTML=[['상승 기록',num(list.length)+'건'],['팀',num(new Set(list.map(m=>m.id)).size)+'팀'],
        ['평균 상승 폭',list.length?'+'+fmt(mean/1e5):'—'],['최대 상승 폭',list.length?'+'+fmt(largest/1e5):'—']]
        .map(([label,value])=>`<div><small>${label}</small><strong>${value}</strong></div>`).join('')
      const which=f.hour===null?'전체 시간':f.hour===-1?'시각 미상':f.hour+'시 ~ '+f.hour+'시 59분'
      $('#rise-title').textContent=`${which} · ${num(list.length)}건`
      $('#rise-list').innerHTML=list.slice(0,f.limit).map(m=>`<details>
        <summary><time>${m.stamp}</time><b>${esc(archive.teams[m.id].name)}</b>
        <span>${fmt(m.before)} → ${fmt(m.next.score)}</span><strong>${diff(m.next.score,m.before)}</strong><small>${m.source}</small></summary></details>`).join('') || '<p class="empty">조건에 맞는 상승 기록이 없습니다.</p>'
      $('#rise-list').querySelectorAll('details').forEach((row,i)=>{
        row.ontoggle=()=>{if(row.open && row.children.length===1) row.insertAdjacentHTML('beforeend',related(list[i]))}
      })
      $('#rise-more').hidden=list.length<=f.limit
    }
    update()
  }


  function docs() {
    panel.innerHTML=`<section class="docs"><h2>설명 변경 이력</h2>
      ${archive.changes.map(d=>`<details><summary>${esc(d.title)} · ${esc(d.summary)}</summary>
        ${d.chunks.map(c=>`<pre class="before">${esc(c.before)}</pre><pre class="after">${esc(c.after)}</pre>`).join('')}
        ${external(d.oldUrl,'이전 출처')} ${external(d.url,'새 출처')}</details>`).join('') || '<p>저장한 문서에서 확인된 변경이 없습니다.</p>'}
      </section><section class="docs"><h3>최근 확인본</h3>
      ${Object.values(archive.docs).map(d=>`<details><summary>${esc(d.title)} · ${esc(time(d.t))}</summary>${external(d.url,'원문')}<pre>${esc(d.body)}</pre></details>`).join('')}</section>`
  }

  function draw() {
    const [key,id]=location.hash.slice(1).split('/')
    const titles={leaders:'퀀텀 리더보드',team:'팀 연구 기록',person:'참가자 프로필',hours:'상승 시간대 분석',library:'논문과 자료',scores:'점수 변동',logs:'활동 로그',docs:'설명 변경 이력'}
    const view=key==='cases'?'hours':Object.hasOwn(titles,key)?key:'leaders'
    const tab=['team','person'].includes(view)?'leaders':view
    for(const a of document.querySelectorAll('#tabs a')) {
      if(a.id===tab) a.setAttribute('aria-current','page')
      else a.removeAttribute('aria-current')
    }
    $('h1').textContent=titles[view]
    if(view==='team' || (view==='logs' && id)) return teamPage(/^\d+$/.test(id)?id:'')
    if(view==='person') return personPage(Object.hasOwn(archive.people,id)?id:'')
    if(view==='hours') return hours(/^\d+$/.test(id)?id:undefined)
    if(view==='library') return library()
    if(view==='docs') return docs()
    if(view==='scores' || view==='logs') return changeFeed()
    directory()
  }
  start().catch(error=>{
    console.error(error)
    panel.textContent='저장된 자료를 열지 못했습니다. 새로고침해 주세요.'
  })
})()

