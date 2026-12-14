# QTrace

Google Quantum AI의 Verifiable Quantum Circuit Compilation 대회를 위한 한국어 리더보드입니다. 팀별 공개 제출과 과제별 성과를 확인할 수 있습니다.

사이트는 저장소 루트의 `index.html`을 사용합니다. 파일을 브라우저에서 직접 열거나, `npm ci`와 `npm run build` 후 `npm start`로 서비스할 수 있습니다.

## 팀·참가자 탐색과 두 달 기록

2026-10-14 ~ 2026-12-14 공개 기록을 수록했습니다. 첫 화면에서 팀명·참가자명·Kaggle ID로 검색하고 관측 변동 폭으로 정렬할 수 있습니다. 팀을 눌러 시점별 점수, 증감, 공개 제출 설명과 근거를 확인하세요. 참가자 화면은 공식 구성원 핸들로 노트북과 토론을 연결합니다. GitHub 계정과 소개는 해당 사용자가 Kaggle 프로필에 공개한 값입니다. 서버에서 추가 프로필을 조회할 때 로그인 정보는 사용하지 않습니다.

공식 현재 순위표와 과거 CSV 38개의 관측 기록을 사용합니다. 개막은 10월 22일, 첫 전체 순위표 사본은 11월 14일입니다. 그 이전은 날짜가 명시된 반영 제출·단일 제출·작성자 원장에 근거가 있는 경우만 표시합니다. CSV의 LastSubmissionDate를 무조건 점수가 오른 시각으로 취급하지 않습니다. 현재 구성원의 글이 팀의 특정 제출에 사용됐다는 뜻은 아닙니다. 조회 기간이 같은 두 기록만 있는 팀처럼 비교 시점이 제한적인 경우에는 표본 수를 함께 확인하세요.

- [대회 공개 리더보드](https://www.kaggle.com/competitions/google-verifiable-quantum-circuit-compilation/leaderboard)
- [과거 순위표를 공개한 연구 저장소](https://github.com/Acceleratorer/quantum-circuit-compilation-clean/tree/68170c02169979114c63824dee72c955a5fb4bfe)
- [any-context 공개 원장](https://github.com/any-context/kaggle-google-quantum-ai/blob/main/notes/SUBMISSIONS.md)
- [NoETL 제출 및 설명](https://github.com/noetl/quantum/blob/c479e62981a2cbe8a7b3c6be479b118f32dc13f0/docs/wiki/Status.md)

현재 배포본의 데이터는 index.html의 history-payload에 gzip과 base64로 저장되어 있습니다. 프론트엔드 수정 후 다시 조립하려면 아래 명령을 실행합니다.

```bash
git show 065deaf:index.html > /tmp/qtrace-base.html
python3 -c "import base64,gzip,re,pathlib; s=pathlib.Path('index.html').read_text(); data=re.search(r'id=\"history-payload\">([^<]+)',s)[1]; pathlib.Path('/tmp/qtrace-research.json').write_bytes(gzip.decompress(base64.b64decode(data)))"
python3 research/package.py /tmp/qtrace-base.html /tmp/qtrace-research.json index.html
```
