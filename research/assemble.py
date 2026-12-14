"""Assemble the dated public evidence cache into a portable research dataset."""
import csv
import json
import re
from pathlib import Path
from collections import defaultdict
from sys import argv
from datetime import datetime,timezone

cache, legacy, target = map(Path, argv[1:4])
def load(path):
    return json.loads(path.read_text())
board = load(cache/'lb')
db = load(legacy)
dates, teams, people, evidence = [], {}, {}, defaultdict(list)
slug = 'google-verifiable-quantum-circuit-compilation'
official = 'https://www.kaggle.com/competitions/'+slug+'/leaderboard'
revision = load(cache/'tree')['sha']
base = 'https://github.com/Acceleratorer/quantum-circuit-compilation-clean/blob/'+revision+'/'
paths = load(cache/'snapshots/list.json')
def archive_date(p):
    m = re.search(r'(2026-\d\d-\d\d)(?:T(\d\d)-?(\d\d)-?(\d\d))?',Path(p).name)
    return m[1]+('T'+':'.join(m.groups()[1:])+'Z' if m[2] else '')
def team(tid,name):
    return teams.setdefault(tid,dict(name=name,h=[],members=[],current=False))
def points(tid,day,score,src,kind):
    if '2026-10-14' <= day[:10] <= '2026-12-14':
        evidence[tid].append([day,float(score),src,kind])
# The undated hour for the first Dec 3 capture is earlier than the -live capture.
for i,p in sorted(enumerate(paths),key=lambda ip:(archive_date(ip[1]),ip[0]==0)):
    stamp=archive_date(p)
    idx=len(dates)
    dates.append([stamp,base+p])
    with (cache/'snapshots'/f'{i}.csv').open(encoding='utf-8-sig',newline='') as f:
        for row in csv.DictReader(f):
            tid=row.get('TeamId') or row['teamId']
            t=team(tid,row.get('TeamName') or row['teamName'])
            score=float(row.get('Score') or row['score'])
            t['h'].append([idx,score,int(row['Rank']) if row.get('Rank') else None])
            if row.get('submissionDate'):
                points(tid,row['submissionDate'],score,idx,'순위표 반영 제출')
            elif row.get('SubmissionCount')=='1' and row.get('LastSubmissionDate'):
                points(tid,row['LastSubmissionDate'].replace(' ','T')+'Z',score,idx,'단일 제출')
            members=(row.get('TeamMemberUserNames') or '').split(',')
            t['members']=[u for u in members if u] or t['members']
ranked={t['teamId']:t for t in board['publicLeaderboard']}
dates.append([datetime.fromtimestamp((cache/'lb').stat().st_mtime,timezone.utc).isoformat(timespec='seconds'),official])
for raw in board['teams']:
    if raw.get('isBenchmark'):
        teams.pop(str(raw['teamId']),None)
        continue
    tid=str(raw['teamId'])
    entry=ranked[raw['teamId']]
    t=team(tid,raw['teamName'])
    t.update(name=raw['teamName'],current=True,rank=entry.get('rank'),count=raw.get('submissionCount'),last=raw.get('lastSubmissionDate'),bestId=entry.get('submissionId'))
    if entry.get('displayScore'):
        t['h'].append([len(dates)-1,float(entry['displayScore']),entry.get('rank')])
    team_info=raw.get('teamUpInfo',{})
    t['intro']=team_info.get('intro','')
    t['leader']=team_info.get('teamLeader',{}).get('userName','')
    t['members']=[]
    for m in raw.get('teamMembers',[]):
        u=m.get('userName')
        if u:
            people[u]=dict(name=m.get('displayName') or u)
            t['members'].append(u)
for f in (cache/'profiles').glob('*.json'):
    v=load(f)
    if v['userName'] in people:
        people[v['userName']]['profile']={k:v[k] for k in ('gitHubUserName','bio','tagline','websiteUrl') if v.get(k)}
citations=load(cache/'citations.json') if (cache/'citations.json').exists() else {}
for k in load(cache/'materials.json'):
    k.update(citations.get(k['url'],{}))
    who=people.setdefault(k['user'],dict(name=k['user']))
    who.setdefault('works',[]).append(k)
for r in db['rows']:
    if not r.get('observed') and r.get('team') in teams:
        t=teams[r['team']]
        t.setdefault('ledger',[]).append(dict(id=r['id'],time=r['t'],score=r['score'],ko=r['ko'],desc=r.get('desc'),url=r['url'],code=r.get('code'),report=r.get('note')))
noetl=teams['17303008']
noetl_url='https://github.com/noetl/quantum/blob/c479e62981a2cbe8a7b3c6be479b118f32dc13f0/docs/wiki/Status.md'
noetl['refs']=[['팀의 소스 저장소','https://github.com/noetl/quantum'],['팀 연구 노트','https://dg-create.com/kaggle/quantum/'],['팀이 인용한 대회 논문','https://arxiv.org/abs/2610.23832']]
teams['17194714']['refs']=[['작성자 공개 재현 저장소','https://github.com/any-context/kaggle-google-quantum-ai']]
text=(cache/'noetl.md').read_text()
for n,sid,commit,score in re.findall(r'^\| [*]*(\d+)[*]* \| (\d+) \| `(\w+)` \| [^|]+\| [^|]+\| [*]*([\d.]+)',text,re.M):
    section=re.search(r'\*\*Submission '+n+r'\*\*(.*?)(?=\*\*Submission \d+\*\*|\Z)',text,re.S)
    stamp=re.search(r'Submitted (2026-[\d-]+) (~?)([\d:]+) UTC',section[1]) if section else None
    desc=re.search(r'Kaggle description: `([^`]+)`',section[1]) if section else None
    noetl.setdefault('ledger',[]).append(dict(id=sid,score=score,time=(stamp[1]+'T'+stamp[3]+'Z') if stamp and not stamp[2] else (stamp[1] if stamp else ''),ko='팀이 공개한 제출과 소스 커밋',desc=desc[1] if desc else '',url=noetl_url+'#kaggle-submissions',code='https://github.com/noetl/quantum/commit/'+commit))
noetl['ledger'].append(dict(id='',time='2026-10-27',score='21.37712',ko='공개 노트북의 회로를 조합한 10월 제출',url=noetl_url))
for tid,t in teams.items():
    for user in t['members']: people.setdefault(user,dict(name=user))
    known={}
    for v in evidence[tid]:known.setdefault((v[0],v[1]),v)
    t['dated']=sorted(known.values())
dataset=dict(start='2026-10-14',end='2026-12-14',open='2026-10-22',dates=dates,teams=teams,people=people)
target.write_text(json.dumps(dataset,ensure_ascii=False,separators=(',',':')))
print('Teams',len(teams),'people',len(people),'observations',sum(len(t['h']) for t in teams.values()),'dated scores',sum(len(t['dated']) for t in teams.values()))
