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
    panel.innerHTML=overview()+`<section class="standings" id="all-teams"><div class="board-tools"><div><h2>팀과 참가자</h2><p>${archive.start} ~ ${archive.end} · 대회 개막 ${archive.open} · ${archive.dates.length}회 관측</p></div>
    <input type="search" id="people-search" aria-label="팀 이름, 참가자 이름 또는 Kaggle 아이디" placeholder="팀 · 참가자 · Kaggle ID"></div>
    <div class="research-actions"><label>정렬 <select id="sort-period"><option value="rank">현재 순위</option><option value="range">관측 변동 폭</option><option value="net">첫 기록 대비 상승</option></select></label><button id="export-all">기간 전체 CSV ↓</button></div>
    <div class="wide"><table><thead><tr><th>현재 순위</th><th>팀 / 구성원</th><th>공개 점수¹</th><th>1주 순위</th><th>첫 기록 대비</th><th>변동 폭²</th></tr></thead><tbody id="research-list"></tbody></table></div>
    <div class="board-bottom"><span id="result-total"></span><div><button id="rp">‹</button> <span id="pnum"></span> <button id="rn">›</button></div></div></section>
    <p class="case-caption">¹ 팀의 마지막 관측 점수　² 관측 최고점 − 최저점. 순위표와 날짜가 확인된 반영 제출을 비교합니다. 대회는 10월 22일 시작했고 전체 순위표 사본은 11월 14일부터 있습니다. 사본 사이의 제출은 누락될 수 있습니다. <a href="#scores">모든 관측 변동 보기 →</a></p>`
    const search=panel.querySelector('#people-search')
    search.value=term; search.oninput=()=>{term=search.value; page=0; listTeams()}
    const sort=panel.querySelector('#sort-period')
    sort.value=mode;sort.onchange=()=>{mode=sort.value;page=0;listTeams()}
    panel.querySelector('#rp').onclick=()=>{page--;listTeams()}
    panel.querySelector('#rn').onclick=()=>{page++;listTeams()}
    panel.querySelector('#export-all').onclick=download
    wireOverview(panel)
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
      const b=boardModel(),r=b.byId.get(id),wk=b.idxAt(b.now-7*DAY),r0=r&&wk>=0&&wk<b.D-1?rankAt(b,id,wk):0,mv=r0?r0-r.rank:null
      return `<tr${watched(id)?' class="watched"':''}><td>${star(id)} ${t.rank??'—'} ${t.rank?medalTag(t.rank):''}</td><td><a class="team-name" href="#team/${id}">${esc(t.name)}</a><small class="handles">${handles}</small></td><td>${fmt(m.last)}</td>
      <td>${mv==null?'—':mv>0?`<span class="up">▲${num(mv)}</span>`:mv<0?`<span class="down">▼${num(-mv)}</span>`:'—'}</td><td>${m.span===null?'—':diff(m.last,m.first)}</td><td>${m.span===null?'—':fmt(m.span)}</td></tr>`
    }).join('') || '<tr><td colspan="6">검색 결과가 없습니다.</td></tr>'
    panel.querySelector('#result-total').textContent=list.length.toLocaleString()+'팀'
    panel.querySelector('#pnum').textContent=(page+1)+' / '+pages
    panel.querySelector('#rp').disabled=!page;panel.querySelector('#rn').disabled=page+1===pages
    wireStars(panel.querySelector('#research-list'))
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
    panel.innerHTML=`<p class="crumb"><a href="#leaders">← 전체 팀</a></p><section class="case-summary"><small>${t.current?'공식 순위표':'과거 순위표'} · 팀 #${id}</small><h2>${esc(t.name)} ${star(id)}</h2>
    <p>${t.rank ? t.rank+'위 · ' : ''}마지막 관측 ${fmt(m.last)} · 첫 기록 대비 ${m.span===null?'비교 대기':diff(m.last,m.first)} · 관측 변동 폭 ${m.span===null?'비교 대기':fmt(m.span)}</p>
    <p><a href="#hours/${id}">이 팀의 상승 시간대 분석 →</a></p><p>누적 제출 ${t.count??'미확인'} · 마지막 제출 ${esc(time(t.last))}</p></section>
    <section class="docs"><h3>팀 구성원</h3>${t.intro ? `<p>${esc(t.intro)}</p>` : ''}<div class="people-grid">${t.members.map(u=>`<a href="${memberLink(u)}"><b>${esc(archive.people[u]?.name||u)}</b><small>@${esc(u)}${t.leader===u?' · 팀 리더':''} ↗</small></a>`).join('') || '공개 명단 미확인'}</div></section>
    <section class="docs"><h3>공개 점수 이력 · ${p.length}건</h3>${chart(p)}
    <details><summary>관측별 점수·증감·원본 모두 보기</summary><div class="wide"><table><thead><tr><th>시점</th><th>기록</th><th>점수</th><th>직전 대비</th><th>출처</th></tr></thead><tbody>
    ${p.map((v,i)=>`<tr><td>${esc(time(v.when))}</td><td>${v.type}</td><td>${fmt(v.score)}</td><td>${i?diff(v.score,p[i-1].score):'첫 기록'}</td><td>${external(archive.dates[v.source][1],'원본')}</td></tr>`).reverse().join('')}</tbody></table></div></details></section>
    <section class="docs"><h3>작성자가 공개한 제출 설명 · ${t.ledger?.length||0}건</h3>${(t.ledger||[]).map(r=>`<details><summary>${esc(r.id?'#'+r.id:r.time)} · ${esc(r.score)} · ${esc(r.ko)}</summary><p>${esc(r.desc || '별도 제출 설명 원문 미확인')}</p>${external(r.url,'원장')}　${external(r.code,'코드')}　${external(r.report,'보고서')}</details>`).join('') || '<p>제출 ID와 직접 연결된 설명이 공개 자료에서 확인되지 않았습니다.</p>'}</section>
    <section class="docs"><h3>팀원이 공개한 대회 자료</h3>${(t.refs||[]).map(([label,url])=>external(url,label)).join('　')}${materials || '<p>연결된 공개 노트북·토론 글이 없습니다.</p>'}</section>`
    wireStars(panel)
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

  // ── Leaderboard overview, after the Kaggle leaderboard page of arc-explainer (MIT, Mark Barney and contributors).
  // Everything below is computed from the saved board snapshots (archive.dates / team.h) at render time.
  const DAY=864e5, CLOSE=Date.parse('2027-01-20T23:59:00Z')
  const MEDAL={gold:'#c9971c',silver:'#8b95a7',bronze:'#b0703f'}, MEDAL_KO={gold:'금',silver:'은',bronze:'동'}
  const WATCH_COLORS=['#2f6fb0','#d1495b','#7a5195','#2e9d6b','#e07b00','#4f6d7a','#a0522d']
  const medalRanks=n=>({gold:Math.min(n,10+Math.floor(n*0.002)),silver:Math.max(1,Math.floor(n*0.05)),bronze:Math.max(1,Math.floor(n*0.1))})
  const sgn=(v,d=5)=>(v>0?'+':v<0?'−':'±')+Math.abs(v).toFixed(d)
  const day=ms=>kst(new Date(ms).toISOString()).slice(5,10).replace('-','/')
  const redraw=()=>{const y=window.scrollY;draw();window.scrollTo(0,y)}
  let board=null, raceRange='all', medalView='gold', medalPick=null, crowdView='medal'
  let watch=(()=>{try{return JSON.parse(localStorage.getItem('qtrace:watch')||'[]').filter(id=>typeof id==='string').slice(0,7)}catch{return []}})()
  const watched=id=>watch.includes(id)
  function toggleWatch(id){
    watch=watched(id)?watch.filter(x=>x!==id):[...watch,id].slice(-7)
    try{localStorage.setItem('qtrace:watch',JSON.stringify(watch))}catch{}
    redraw()
  }
  const star=id=>`<button class="star${watched(id)?' on':''}" data-watch="${esc(id)}" aria-pressed="${watched(id)}" title="${watched(id)?'관심 팀에서 빼기':'관심 팀에 추가'}">${watched(id)?'★':'☆'}</button>`
  function wireStars(root){for(const b of root.querySelectorAll('[data-watch]'))b.onclick=e=>{e.preventDefault();toggleWatch(b.dataset.watch)}}

  // Scores and ranks of every team at every saved board, a team keeping its last score until it changes.
  function boardModel(){
    const D=archive.dates.length
    if(board && board.D===D && board.size===Object.keys(archive.teams).length) return board
    const times=archive.dates.map(d=>Date.parse(d[0])), score=new Map(), rank=new Map()
    for(const [id,t] of Object.entries(archive.teams)){
      const h=t.h.filter(p=>p[0]<D).slice().sort((a,b)=>a[0]-b[0]); if(!h.length) continue
      const s=new Float64Array(D).fill(NaN)
      h.forEach((p,i)=>{const end=i+1<h.length?h[i+1][0]:(t.current?D:p[0]+1);for(let d=p[0];d<end;d++)s[d]=p[1]})
      score.set(id,s); rank.set(id,new Int32Array(D))
    }
    const snaps=times.map((t,d)=>{
      const list=[]
      for(const [id,s] of score) if(!Number.isNaN(s[d])) list.push(id)
      const official=id=>(d===D-1?archive.teams[id].rank:null)??1e9
      list.sort((a,b)=>score.get(b)[d]-score.get(a)[d] || official(a)-official(b) || a.localeCompare(b))
      list.forEach((id,i)=>rank.get(id)[d]=i+1)
      const n=list.length, mr=medalRanks(n), at=r=>n?score.get(list[r-1])[d]:null
      return {t,n,mr,top:at(1),gold:at(mr.gold),silver:at(mr.silver),bronze:at(mr.bronze),order:list}
    })
    const last=snaps[D-1]
    const rows=last.order.map((id,i)=>({id,rank:i+1,score:score.get(id)[D-1],t:archive.teams[id]}))
    const medalOf=r=>r<=last.mr.gold?'gold':r<=last.mr.silver?'silver':r<=last.mr.bronze?'bronze':null
    const idxAt=ms=>{let k=-1;for(let d=0;d<D;d++)if(times[d]<=ms)k=d;return k}
    board={D,size:Object.keys(archive.teams).length,times,score,rank,snaps,last,rows,byId:new Map(rows.map(r=>[r.id,r])),medalOf,idxAt,now:times[D-1]}
    return board
  }
  const rankAt=(m,id,d)=>d<0?0:m.rank.get(id)?.[d]||0
  const scoreAt=(m,id,d)=>d<0?NaN:m.score.get(id)?.[d]??NaN
  const teamLink=(id,cls='')=>`<a class="team-name ${cls}" href="#team/${esc(id)}">${esc(archive.teams[id]?.name||id)}</a>`
  const medalTag=r=>{const m=board.medalOf(r);return m?`<span class="medal ${m}" title="공개 순위 기준 ${MEDAL_KO[m]}메달권">${MEDAL_KO[m]}</span>`:''}

  function tiles(m){
    const {last}=m, week=m.idxAt(m.now-7*DAY), wk=week>=0&&week<m.D-1?m.snaps[week]:null, lead=m.rows[0]
    const left=Math.ceil((CLOSE-Date.now())/DAY)
    const tile=(label,value,sub,accent)=>`<div class="tile"${accent?` style="border-top-color:${accent}"`:''}><small>${label}</small><b>${value}</b><span title="${esc(sub)}">${esc(sub)}</span></div>`
    return `<div class="tiles">
      ${tile('1위',fmt(lead.score),lead.t.name)}
      ${['gold','silver','bronze'].map(k=>tile(MEDAL_KO[k]+'메달 컷',fmt(last[k]),`${num(last.mr[k])}위`,MEDAL[k])).join('')}
      ${wk?tile('금 컷 1주 변화',sgn(last.gold-wk.gold),`${fmt(wk.gold)} → ${fmt(last.gold)}`):''}
      ${tile('참가 팀',num(last.n),wk?`1주 전보다 +${num(last.n-wk.n)}팀`:'공개 순위표')}
      ${tile('최종 제출 마감',left>0?'D-'+left:'마감','2027-01-20 23:59 UTC')}
    </div>`
  }

  function spark(m,id,from){
    const s=m.score.get(id); if(!s) return ''
    const pts=[];for(let d=Math.max(0,from);d<m.D;d++) if(!Number.isNaN(s[d])) pts.push([m.times[d],s[d]])
    if(pts.length<2) return '<svg class="spark" viewBox="0 0 120 30"></svg>'
    const t0=pts[0][0],t1=pts.at(-1)[0],lo=Math.min(...pts.map(p=>p[1])),hi=Math.max(...pts.map(p=>p[1]))
    const xy=pts.map(([t,v])=>[(4+112*(t-t0)/Math.max(1,t1-t0)).toFixed(1),(26-22*(v-lo)/(hi-lo||1)).toFixed(1)])
    return `<svg class="spark" viewBox="0 0 120 30" aria-hidden="true"><polyline points="${xy.map(p=>p.join(',')).join(' ')}"/></svg>`
  }
  function cards(m){
    const week=m.idxAt(m.now-7*DAY), from=m.idxAt(m.now-30*DAY)
    const ids=[...new Set([...m.rows.slice(0,6).map(r=>r.id),...watch.filter(id=>m.byId.has(id))])]
    return `<div class="cards">${ids.map(id=>{
      const r=m.byId.get(id), r0=rankAt(m,id,week), s0=scoreAt(m,id,week)
      const move=r0?r0-r.rank:null
      return `<div class="card${watched(id)?' watched':''}"><div class="card-head"><span class="rk">#${r.rank}</span>${medalTag(r.rank)}${star(id)}</div>
        ${teamLink(id)}<div class="card-score">${fmt(r.score)}</div>
        <small>${week>=0&&r0?`1주 ${move>0?'▲'+move:move<0?'▼'+(-move):'순위 유지'} · 점수 ${sgn(r.score-s0)}`:'1주 전 기록 없음'}</small>${spark(m,id,from)}</div>`}).join('')}</div>`
  }

  function medalRace(m){
    const rows=m.rows, mr=m.last.mr, n=rows.length
    let from=1,to=n
    if(medalView==='gold'){from=Math.max(1,mr.gold-Math.max(5,Math.ceil(mr.gold/2)));to=Math.min(n,mr.gold+Math.max(8,Math.ceil(mr.gold*.75)))}
    else if(medalView==='medals') to=Math.min(n,Math.ceil(mr.bronze*1.08))
    const shown=rows.slice(from-1,to)
    const lo0=Math.min(...shown.map(r=>r.score)),hi0=Math.max(...shown.map(r=>r.score)),pad=Math.max((hi0-lo0)*.08,.0005)
    const lo=Math.max(0,lo0-pad),hi=hi0+pad,W=760,H=270,L=58,R=12,T=12,B=30
    const x=r=>L+(r-(from-.5))/(to-from+1)*(W-L-R), y=v=>T+(hi-v)/(hi-lo)*(H-T-B), cx=r=>Math.max(L,Math.min(W-R,x(r)))
    const stair=shown.flatMap(r=>[[x(r.rank-.5),y(r.score)],[x(r.rank+.5),y(r.score)]]).map(p=>p.map(v=>v.toFixed(1)).join(',')).join(' ')
    const pick=m.byId.get(medalPick)&&m.byId.get(medalPick).rank>=from&&m.byId.get(medalPick).rank<=to?m.byId.get(medalPick):rows[Math.min(n,mr.gold)-1]
    const cut=rows[mr.gold-1], out=rows[mr.gold]
    const gap=cut&&out?cut.score-out.score:null
    const zones=['gold','silver','bronze'].map((k,i)=>{const s=i?mr[['gold','silver'][i-1]]+.5:.5,e=mr[k]+.5
      return `<rect x="${cx(s)}" y="${T}" width="${Math.max(0,cx(e)-cx(s))}" height="${H-T-B}" fill="${MEDAL[k]}" opacity=".1"/>${e>from-.5&&e<to+.5?`<line x1="${x(e)}" x2="${x(e)}" y1="${T}" y2="${H-B}" stroke="${MEDAL[k]}" stroke-width="1.5"/>`:''}
        ${m.last[k]>=lo&&m.last[k]<=hi?`<line x1="${L}" x2="${W-R}" y1="${y(m.last[k])}" y2="${y(m.last[k])}" stroke="${MEDAL[k]}" stroke-dasharray="4 4" opacity=".7"/>`:''}`}).join('')
    const ticks=[0,.25,.5,.75,1].map(f=>lo+(hi-lo)*f)
    const rticks=[...new Set([0,.25,.5,.75,1].map(f=>Math.round(from+(to-from)*f)))]
    return `<div class="seg" role="group" aria-label="메달 경쟁 범위">${[['gold','금 컷 주변'],['medals','메달권 전체'],['all','전체 순위']].map(([k,l])=>`<button data-medal-view="${k}" aria-pressed="${medalView===k}">${l}</button>`).join('')}<span>${num(shown.length)}팀 표시</span></div>
      <p class="lead">${gap==null?`금메달 컷은 ${mr.gold}위입니다.`:gap>0?`금 컷 ${cut.rank}위와 ${out.rank}위의 차이는 <b>${gap.toFixed(5)}점</b>입니다.`:`금 컷 ${cut.rank}위와 ${out.rank}위는 <b>동점</b>이며, 순서는 Kaggle 순위를 따릅니다.`}</p>
      <svg class="medal-race" viewBox="0 0 ${W} ${H}" role="img" aria-label="순위별 공개 점수와 메달 구간" data-from="${from}" data-to="${to}" data-l="${L}" data-r="${W-R}" data-w="${W}">
        ${zones}${ticks.map(v=>`<line x1="${L}" x2="${W-R}" y1="${y(v)}" y2="${y(v)}" stroke="#e6ecef"/><text x="${L-6}" y="${y(v)+4}" text-anchor="end">${v.toFixed(hi-lo<.05?4:2)}</text>`).join('')}
        <polyline points="${stair}" fill="none" stroke="#2b3d4f" stroke-width="1.8"/>
        ${shown.length<=80?shown.map(r=>`<circle cx="${x(r.rank)}" cy="${y(r.score)}" r="${watched(r.id)?4.5:2.5}" fill="${watched(r.id)?'#fff':'#2b3d4f'}" stroke="${watched(r.id)?WATCH_COLORS[watch.indexOf(r.id)]:'none'}" stroke-width="2"><title>${r.rank}위 ${esc(r.t.name)} · ${fmt(r.score)}</title></circle>`).join(''):''}
        <line x1="${x(pick.rank)}" x2="${x(pick.rank)}" y1="${T}" y2="${H-B}" stroke="#7d8b96" stroke-dasharray="3 3"/><circle cx="${x(pick.rank)}" cy="${y(pick.score)}" r="5" fill="#007c6e" stroke="#fff" stroke-width="2"/>
        ${rticks.map((r,i)=>`<text x="${x(r)}" y="${H-9}" text-anchor="${i?i===rticks.length-1?'end':'middle':'start'}">#${num(r)}</text>`).join('')}
        <rect class="hit" x="${L}" y="${T}" width="${W-L-R}" height="${H-T-B}" fill="transparent"/></svg>
      <p class="pick">${pick.rank}위 ${teamLink(pick.id)} · ${fmt(pick.score)}점 ${medalTag(pick.rank)} ${m.medalOf(pick.rank)?'':`· 동메달 컷까지 ${(m.last.bronze-pick.score).toFixed(5)}점`}${pick.rank>mr.gold?` · 금 컷까지 ${(m.last.gold-pick.score).toFixed(5)}점`:''}</p>`
  }

  function stories(m){
    const now=m.now, wk=m.idxAt(now-7*DAY), two=m.idxAt(now-14*DAY), mon=m.idxAt(now-30*DAY), D=m.D, L=5
    if(wk<0||wk===D-1) return '<p class="hint">1주 이상 저장된 순위표가 쌓이면 표시합니다.</p>'
    const week=m.rows.map(r=>({r,then:rankAt(m,r.id,wk),s0:scoreAt(m,r.id,wk)})).filter(c=>c.then)
    const quiet=t=>t.last?Math.floor((now-Date.parse(t.last))/DAY):null
    const list=[]
    list.push(['급상승','지난 1주 동안 순위가 가장 많이 오른 팀',week.filter(c=>c.then>c.r.rank).sort((a,b)=>(b.then-b.r.rank)-(a.then-a.r.rank)).slice(0,L).map(c=>[c.r,`▲ ${num(c.then-c.r.rank)}`,`#${num(c.then)} → #${num(c.r.rank)}`])])
    list.push(['하락','지난 1주 동안 순위가 가장 많이 내려간 팀. 대개 제출을 멈춘 사이 다른 팀이 올라온 경우입니다.',week.filter(c=>c.r.rank>c.then).sort((a,b)=>(b.r.rank-b.then)-(a.r.rank-a.then)).slice(0,L).map(c=>{const q=quiet(c.r.t);return [c.r,`▼ ${num(c.r.rank-c.then)}`,`#${num(c.then)} → #${num(c.r.rank)}${q>=2?` · ${q}일째 제출 없음`:''}`]})])
    const grind=[]
    for(const r of m.rows){const s=m.score.get(r.id);let ups=0,prev=mon>=0?s[mon]:NaN,start=prev
      for(let d=Math.max(0,mon+1);d<D;d++){if(Number.isNaN(s[d]))continue;if(!Number.isNaN(prev)&&s[d]>prev+1e-6)ups++;if(Number.isNaN(start))start=s[d];prev=s[d]}
      if(ups>=3)grind.push({r,ups,gain:r.score-start})}
    list.push(['꾸준한 상승','지난 30일 동안 점수를 가장 여러 번 올린 팀. 한 번의 큰 도약보다 반복 개선입니다.',grind.sort((a,b)=>b.ups-a.ups||b.gain-a.gain).slice(0,L).map(g=>[g.r,`${g.ups}회`,`${sgn(g.gain)} → ${fmt(g.r.score)}`])])
    const jump=[]
    for(const r of m.rows){const s=m.score.get(r.id);let best=null
      for(let d=Math.max(1,two+1);d<D;d++){const a=s[d-1],b=s[d];if(!Number.isNaN(a)&&!Number.isNaN(b)&&a>=m.snaps[d-1].bronze&&b-a>1e-9&&(!best||b-a>best.g))best={g:b-a,a,b,d}}
      if(best)jump.push({r,...best})}
    list.push(['메달권 팀의 최대 상승','지난 2주 동안 이미 동메달 컷 이상이던 팀이 연속된 두 순위표 사이에서 가장 크게 올린 점수. 공개 노트북을 처음 제출해 바닥에서 뛰어오른 경우는 뺐습니다.',jump.sort((a,b)=>b.g-a.g).slice(0,L).map(j=>[j.r,sgn(j.g,4),`${fmt(j.a)} → ${fmt(j.b)} · ${day(m.times[j.d])}`])])
    list.push(['새 얼굴','지금 100위 안에 있지만 2주 전에는 300위 밖이었거나 없던 팀',m.rows.slice(0,100).filter(r=>{const k=rankAt(m,r.id,two);return !k||k>300}).slice(0,L).map(r=>{const k=rankAt(m,r.id,two);return [r,`#${r.rank}`,k?`2주 전 #${num(k)}`:'2주 전 기록 없음']})])
    const g=m.last.mr.gold
    list.push(['금 컷 바로 아래',`금메달 컷(${fmt(m.last.gold)}) 바로 아래 팀. 한 번의 개선으로 들어갈 수 있는 거리입니다.`,m.rows.slice(g,g+L).map(r=>[r,`−${(m.last.gold-r.score).toFixed(5)}`,`#${r.rank} · ${fmt(r.score)}`])])
    // Headlines
    const lead=m.rows[0]; let since=null
    for(let d=D-1;d>=0&&rankAt(m,lead.id,d)===1;d--) since=m.times[d]
    const held=since==null?null:Math.floor((now-since)/DAY)
    const still=week.filter(c=>c.then<=300&&Math.abs(c.r.score-c.s0)<1e-9).map(c=>c.r.rank-c.then).sort((a,b)=>a-b)
    const med=still.length>=5?still[Math.floor(still.length/2)]:null
    const fact=(v,l)=>`<div class="fact"><b>${v}</b><small>${l}</small></div>`
    return `<div class="facts">${fact(teamLink(lead.id),`2위와 ${(lead.score-(m.rows[1]?.score??lead.score)).toFixed(5)}점 차${held!=null?` · ${held<1?'하루 미만':held+'일째'} 1위`:''}`)}
      ${fact(sgn(m.last.gold-m.snaps[wk].gold),`금 컷 1주 변화 · 현재 ${fmt(m.last.gold)}`)}
      ${fact('+'+num(m.last.n-m.snaps[wk].n),'1주 동안 새로 들어온 팀')}
      ${med!=null?fact('▼ '+num(med),'점수가 그대로인 300위 안 팀이 1주 동안 잃은 순위(중앙값)'):''}</div>
      <div class="stories">${list.filter(s=>s[2].length).map(([title,blurb,items])=>`<div><h4>${title}</h4><p class="hint">${blurb}</p><ol>${items.map(([r,v,d])=>`<li${watched(r.id)?' class="watched"':''}><span>${teamLink(r.id)}<small>${esc(d)}</small></span><b>${v}</b></li>`).join('')}</ol></div>`).join('')}</div>`
  }

  function crowd(m){
    const rows=m.rows, mr=m.last.mr, zoom=crowdView==='zoom'
    const span=Math.max(.004,(m.last.silver-m.last.bronze)*1.5)
    const loS=zoom?m.last.bronze-span:rows[Math.min(rows.length,mr.bronze*2)-1].score, hiS=zoom?m.last.silver+span:Math.min(rows[Math.min(3,rows.length-1)].score,m.last.gold+(m.last.gold-loS)*.35)
    const steps=[.0001,.0002,.0005,.001,.002,.005,.01,.02,.05,.1,.2,.25,.5,1,2,5],raw=(hiS-loS)/48,w=steps.find(s=>s>=raw)??5
    const lo=Math.floor(loS/w)*w,nb=Math.max(1,Math.ceil((hiS+w*.5-lo)/w)),bins=Array.from({length:nb},()=>[])
    for(const r of rows){const i=Math.floor((r.score-lo)/w+1e-9);if(i>=0&&i<nb)bins[i].push(r)}
    const below=rows.filter(r=>r.score<lo).length,above=rows.filter(r=>r.score>=lo+nb*w)
    const W=760,H=250,L=44,R=12,T=12,B=30,max=Math.max(...bins.map(b=>b.length),1),slot=(W-L-R)/nb,bw=Math.min(22,Math.max(2,slot-2))
    const x=v=>L+(v-lo)/(nb*w)*(W-L-R),y=c=>T+(1-Math.log10(1+c)/Math.log10(1+max))*(H-T-B)
    const zone=v=>v>=m.last.gold?'gold':v>=m.last.silver?'silver':v>=m.last.bronze?'bronze':null
    const dec=w<.0005?5:w<.001?4:w<.01?3:w<.1?2:w<1?1:0
    const between=rows.filter(r=>r.score>=m.last.bronze&&r.score<m.last.gold).length
    const view=`<div class="seg" role="group" aria-label="점수 구간 범위">${[['medal','메달 경쟁 구간'],['zoom','동·은 컷 확대']].map(([k,l])=>`<button data-crowd="${k}" aria-pressed="${crowdView===k}">${l}</button>`).join('')}<span>막대 폭 ${w}점</span></div>`
    return `${view}<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="점수 구간별 팀 수">
      ${[...new Set([0,1,10,100,1000,10000].filter(c=>c<=max).concat(max<1.5*10**Math.floor(Math.log10(max))?[]:[max]))].map(c=>`<line x1="${L}" x2="${W-R}" y1="${y(c)}" y2="${y(c)}" stroke="#e6ecef"/><text x="${L-6}" y="${y(c)+4}" text-anchor="end">${num(c)}</text>`).join('')}
      ${bins.map((b,i)=>{if(!b.length)return'';const f=lo+i*w,z=zone(f+w*.999),top=y(b.length),rk=b.map(r=>r.rank)
        return `<rect x="${L+i*slot+(slot-bw)/2}" y="${top}" width="${bw}" height="${H-B-top}" rx="2" fill="${z?MEDAL[z]:'#9aa7b3'}" opacity="${z?.9:.55}"><title>${f.toFixed(dec+2)} ~ ${(f+w).toFixed(dec+2)}점 · ${b.length}팀 · #${Math.min(...rk)}~#${Math.max(...rk)}</title></rect>`}).join('')}
      ${['bronze','silver','gold'].map(k=>`<line x1="${x(m.last[k])}" x2="${x(m.last[k])}" y1="${T}" y2="${H-B}" stroke="${MEDAL[k]}" stroke-width="1.5"/>`).join('')}
      ${watch.filter(id=>m.byId.has(id)).map((id,i)=>{const s=m.byId.get(id).score;return s>=lo&&s<lo+nb*w?`<line x1="${x(s)}" x2="${x(s)}" y1="${T}" y2="${H-B}" stroke="${WATCH_COLORS[i]}" stroke-width="2"><title>${esc(archive.teams[id].name)} ${fmt(s)}</title></line>`:''}).join('')}
      ${[0,.25,.5,.75,1].map((f,i)=>`<text x="${L+(W-L-R)*f}" y="${H-9}" text-anchor="${i?i===4?'end':'middle':'start'}">${(lo+nb*w*f).toFixed(dec+1)}</text>`).join('')}</svg>
      <p class="hint">동메달 컷과 금메달 컷 사이에 ${num(between)}팀이 ${(m.last.gold-m.last.bronze).toFixed(5)}점 범위에 몰려 있습니다. 그래프 밖: ${lo.toFixed(dec+1)}점 미만 ${num(below)}팀${above.length?`, ${(lo+nb*w).toFixed(dec+1)}점 이상 ${above.length}팀(최고 ${fmt(above[0].score)})`:''}.</p>`
  }

  function race(m,ids){
    const t1=m.now, t0=raceRange==='week'?t1-7*DAY:raceRange==='two'?t1-14*DAY:m.times[0]
    const ds=[];for(let d=0;d<m.D;d++) if(m.times[d]>=t0) ds.push(d)
    const pre=m.idxAt(t0-1); if(pre>=0&&!ds.includes(pre)) ds.unshift(pre)
    if(ds.length<2) return '<p class="hint">이 기간에 저장된 순위표가 두 개 이상 필요합니다.</p>'
    const series=ids?ids.filter(id=>m.score.has(id)).map((id,i)=>({name:archive.teams[id].name,color:WATCH_COLORS[watch.indexOf(id)]??WATCH_COLORS[i],w:2.5,get:d=>m.score.get(id)[d]})).concat([{name:'금 컷',color:MEDAL.gold,w:1.5,dash:'5 4',get:d=>m.snaps[d].gold}])
      :[{name:'1위',color:'#172638',w:2,get:d=>m.snaps[d].top},...['gold','silver','bronze'].map(k=>({name:MEDAL_KO[k]+' 컷',color:MEDAL[k],w:2,get:d=>m.snaps[d][k]}))]
    const tx=d=>Math.max(t0,m.times[d])
    const vals=series.flatMap(s=>ds.map(s.get)).filter(v=>Number.isFinite(v))
    if(!vals.length) return '<p class="hint">표시할 점수가 없습니다.</p>'
    const lo0=Math.min(...vals),hi0=Math.max(...vals),pad=Math.max((hi0-lo0)*.06,.001),lo=Math.max(0,lo0-pad),hi=hi0+pad
    const W=760,H=290,L=58,R=118,T=12,B=30,x=t=>L+(t-t0)/Math.max(1,t1-t0)*(W-L-R),y=v=>T+(1-(v-lo)/(hi-lo))*(H-T-B)
    const path=s=>{let out=[],prev=null;for(const d of ds){const v=s.get(d);if(!Number.isFinite(v)){prev=null;continue}const X=x(tx(d)).toFixed(1),Y=y(v).toFixed(1);if(prev!=null)out.push(`${X},${prev}`);out.push(`${X},${Y}`);prev=Y}return out.join(' ')}
    const ends=series.map(s=>{const d=[...ds].reverse().find(d=>Number.isFinite(s.get(d)));return d==null?null:{y:y(s.get(d)),text:`${s.name.length>9?s.name.slice(0,9)+'…':s.name} ${s.get(d).toFixed(hi-lo<1?4:2)}`,color:s.color}}).filter(Boolean).sort((a,b)=>a.y-b.y)
    for(let i=1;i<ends.length;i++) ends[i].y=Math.max(ends[i].y,ends[i-1].y+13)
    return `<div class="legend-row">${series.map(s=>`<span><i style="border-color:${s.color}"></i>${esc(s.name)}</span>`).join('')}</div>
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${ids?'관심 팀 점수 추이':'1위와 메달 컷 점수 추이'}">
      ${[0,.25,.5,.75,1].map(f=>lo+(hi-lo)*f).map(v=>`<line x1="${L}" x2="${W-R}" y1="${y(v)}" y2="${y(v)}" stroke="#e6ecef"/><text x="${L-6}" y="${y(v)+4}" text-anchor="end">${v.toFixed(hi-lo<1?3:1)}</text>`).join('')}
      ${series.map(s=>`<polyline points="${path(s)}" fill="none" stroke="${s.color}" stroke-width="${s.w}"${s.dash?` stroke-dasharray="${s.dash}"`:''} stroke-linejoin="round"/>`).join('')}
      ${ds.map(d=>`<circle cx="${x(tx(d))}" cy="${H-B}" r="2" fill="#9aa7b3"><title>${esc(time(archive.dates[d][0]))} · ${num(m.snaps[d].n)}팀${ids?'':` · 1위 ${fmt(m.snaps[d].top)} · 금 ${fmt(m.snaps[d].gold)} · 은 ${fmt(m.snaps[d].silver)} · 동 ${fmt(m.snaps[d].bronze)}`}</title></circle>`).join('')}
      ${ends.map(e=>`<text x="${W-R+6}" y="${e.y+4}" fill="${e.color}" font-weight="650">${esc(e.text)}</text>`).join('')}
      ${[0,.5,1].map((f,i)=>`<text x="${L+(W-L-R)*f}" y="${H-9}" text-anchor="${['start','middle','end'][i]}">${day(t0+(t1-t0)*f)}</text>`).join('')}</svg>`
  }

  function recent(m){
    const d0=m.idxAt(m.now-DAY)
    if(d0<0||d0===m.D-1) return '<p class="hint">하루 전 순위표가 저장되면 표시합니다.</p>'
    const prev=m.snaps[d0], up=m.rows.filter(r=>scoreAt(m,r.id,m.D-1)>scoreAt(m,r.id,d0)+1e-9)
    const joined=m.rows.filter(r=>!rankAt(m,r.id,d0)).length
    const movers=m.rows.map(r=>({r,k:rankAt(m,r.id,d0)})).filter(c=>c.k&&c.k>c.r.rank).sort((a,b)=>(b.k-b.r.rank)-(a.k-a.r.rank)).slice(0,5)
    const gapH=Math.round((m.now-m.times[d0])/36e5)
    return `<p class="hint">비교 기준: ${esc(time(archive.dates[d0][0]))} 순위표 → 최신 ${esc(time(archive.dates[m.D-1][0]))}${gapH>36?` · 그 사이 저장본이 없어 약 ${Math.round(gapH/24)}일 차이입니다`:''}</p>
      <div class="facts">${[[num(up.length),'점수를 올린 팀'],['+'+num(joined),'새로 들어온 팀'],[sgn(m.last.gold-prev.gold),'금 컷 변화'],[sgn(m.last.top-prev.top),'1위 점수 변화']].map(([v,l])=>`<div class="fact"><b>${v}</b><small>${l}</small></div>`).join('')}</div>
      <ol class="movers">${movers.map(c=>`<li>${teamLink(c.r.id)} <small>#${num(c.k)} → #${num(c.r.rank)}</small><b>▲ ${num(c.k-c.r.rank)}</b></li>`).join('')||'<li>순위가 오른 팀이 없습니다.</li>'}</ol>`
  }

  function overview(){
    const m=boardModel()
    if(!m.rows.length) return ''
    const box=(title,note,body,id='')=>`<section class="ov"${id?` id="${id}"`:''}><div class="ov-head"><h3>${title}</h3>${note?`<p class="hint">${note}</p>`:''}</div>${body}</section>`
    const ranges=`<div class="seg" role="group" aria-label="시간 범위">${[['week','최근 1주'],['two','최근 2주'],['all','저장된 전체']].map(([k,l])=>`<button data-range="${k}" aria-pressed="${raceRange===k}">${l}</button>`).join('')}</div>`
    const live=watch.filter(id=>m.score.has(id))
    return `<div class="board-head"><span>최신 순위표 ${esc(time(archive.dates[m.D-1][0]))} · ${num(m.last.n)}팀 · 공개 순위표 ${m.D}회 저장</span></div>
      ${tiles(m)}
      ${box('상위권과 관심 팀','상위 6팀과 ☆로 고른 팀입니다. 1주 변화는 7일 전과 가장 가까운 저장본과 비교하고, 그래프는 최근 30일 점수입니다.',cards(m))}
      ${box('메달 경쟁','공개 순위 기준 메달 구간입니다. 최종 메달은 마감 후 비공개 순위로 정해집니다. 그래프를 누르면 그 순위의 팀을 봅니다.',medalRace(m),'medal-race')}
      ${box('이번 주 흐름','모든 항목은 저장된 순위표에서 자동으로 계산합니다.',stories(m))}
      <div class="ov-grid">${box('점수가 몰린 구간','점수별 팀 수입니다. 동·은 컷 확대에서는 두 컷 주변을 아주 좁은 막대로 나눕니다. 팀 수 차이가 커서 세로축은 로그 눈금입니다. 막대가 높은 구간에서는 작은 개선으로 많은 팀을 앞지릅니다.',crowd(m))}${box('최근 변화','가장 최근 순위표와 24시간 이상 앞선 가장 가까운 저장본의 비교입니다.',recent(m))}</div>
      <div class="ov-range"><h3>시간별 추이</h3>${ranges}</div>
      ${box('1위와 메달 컷','',race(m),'score-history')}
      ${box('관심 팀',live.length?'표나 카드의 ☆를 누르면 추가되고, 이 브라우저에 최대 7팀까지 저장됩니다.':'',live.length?race(m,live)+`<p class="watch-list">${live.map(id=>`${teamLink(id)} ${star(id)}`).join(' · ')}</p>`:'<p class="hint">표나 카드의 ☆를 눌러 팀을 추가하면 금 컷과 함께 점수 추이를 비교합니다. 이 브라우저에만 저장됩니다.</p>')}`
  }
  function wireOverview(root){
    wireStars(root)
    for(const b of root.querySelectorAll('[data-medal-view]')) b.onclick=()=>{medalView=b.dataset.medalView;medalPick=null;redraw()}
    for(const b of root.querySelectorAll('[data-range]')) b.onclick=()=>{raceRange=b.dataset.range;redraw()}
    for(const b of root.querySelectorAll('[data-crowd]')) b.onclick=()=>{crowdView=b.dataset.crowd;redraw()}
    const svg=root.querySelector('svg.medal-race')
    if(svg) svg.querySelector('.hit').onclick=e=>{
      const box=svg.getBoundingClientRect(),gx=(e.clientX-box.left)*(+svg.dataset.w)/box.width
      const from=+svg.dataset.from,to=+svg.dataset.to,l=+svg.dataset.l,r=+svg.dataset.r
      const rank=Math.round(from-.5+(gx-l)/(r-l)*(to-from+1))
      medalPick=board.rows[Math.max(from,Math.min(to,rank))-1]?.id
      redraw()
    }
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

