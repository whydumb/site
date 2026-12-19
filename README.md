# QTrace

Google Quantum AI의 Verifiable Quantum Circuit Compilation 대회를 위한 한국어 리더보드입니다. 팀별 공개 점수의 상승 시간과 관련 논문·코드·토론을 확인할 수 있습니다.

사이트는 저장소 루트의 `index.html`을 사용합니다. 파일을 브라우저에서 직접 열거나, `npm ci`와 `npm run build` 후 `npm start`로 서비스할 수 있습니다.

## 팀·참가자 탐색과 두 달 기록

2026-10-14 ~ 2026-12-14 공개 기록을 수록했습니다. 첫 화면에서 팀명·참가자명·Kaggle ID로 검색하고 관측 변동 폭으로 정렬할 수 있습니다. 팀을 눌러 시점별 점수, 증감, 공개 제출 설명과 근거를 확인하세요. 참가자 화면은 공식 구성원 핸들로 노트북과 토론을 연결합니다. GitHub 계정과 소개는 해당 사용자가 Kaggle 프로필에 공개한 값입니다. 서버에서 추가 프로필을 조회할 때 로그인 정보는 사용하지 않습니다.

공식 현재 순위표와 과거 CSV 38개의 관측 기록을 사용합니다. 개막은 10월 22일, 첫 전체 순위표 사본은 11월 14일입니다. 그 이전은 날짜가 명시된 반영 제출·단일 제출·작성자 원장에 근거가 있는 경우만 표시합니다. CSV의 LastSubmissionDate를 무조건 점수가 오른 시각으로 취급하지 않습니다. 현재 구성원의 글이 팀의 특정 제출에 사용됐다는 뜻은 아닙니다. 조회 기간이 같은 두 기록만 있는 팀처럼 비교 시점이 제한적인 경우에는 표본 수를 함께 확인하세요.

- [대회 공개 리더보드](https://www.kaggle.com/competitions/google-verifiable-quantum-circuit-compilation/leaderboard)
- [과거 순위표를 공개한 연구 저장소](https://github.com/Acceleratorer/quantum-circuit-compilation-clean/tree/68170c02169979114c63824dee72c955a5fb4bfe)
- [any-context 공개 원장](https://github.com/any-context/kaggle-google-quantum-ai/blob/main/notes/SUBMISSIONS.md)
- [NoETL 제출 및 설명](https://github.com/noetl/quantum/blob/c479e62981a2cbe8a7b3c6be479b118f32dc13f0/docs/wiki/Status.md)

## 리더보드 요약

리더보드 탭 위쪽은 저장된 공개 순위표에서 계산한 요약입니다. 위에서부터 다음 순서로 보여 줍니다.

- 1위와 금·은·동메달 컷 점수
- 상위권 카드와 ☆로 고른 관심 팀
- 순위별 메달 경쟁 그래프
- 이번 주 흐름(급상승, 하락, 꾸준한 상승, 메달권 팀의 최대 상승, 새 얼굴, 금 컷 바로 아래)
- 점수가 몰린 구간과 동·은 컷 확대
- 최근 변화
- 1위·메달 컷과 관심 팀의 점수 추이

메달 컷은 Kaggle의 일반 규칙을 따릅니다. 금은 상위 10팀에 참가 팀의 0.2%를 더한 순위까지, 은은 상위 5%, 동은 상위 10%입니다. 공개 순위 기준이며 최종 메달은 마감 후 비공개 순위로 정해집니다. 관심 팀은 해당 브라우저의 localStorage에만 저장합니다.

구성과 계산 방식은 [arc-explainer](https://github.com/82deutschmark/arc-explainer)의 Kaggle 리더보드 페이지(MIT 라이선스)를 바탕으로 이 대회에 맞게 다시 작성했습니다. 이 대회는 공개 노트북 제출로 바닥에서 30점 넘게 뛰어오르는 팀이 많아, 최대 상승은 이미 동메달 컷 이상이던 팀만 셉니다. 라이선스 고지는 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)에 있습니다.

## 상승 시간대와 논문·자료

상승 시간대 탭은 연속된 공개 점수 기록에서 상승한 경우만 집계합니다. 팀별 작성자 원장은 별도 계열로 비교합니다. 한국 시간 기준이며 날짜만 알려진 경우에는 시각 미상에 포함합니다. 순위표 관측 시각은 공개 점수를 확인한 시각입니다. 행을 펼치면 해당 팀의 자료와 기록 전후 3일의 자료를 확인할 수 있습니다. 시간상 근접성이 실제 사용을 입증하지는 않습니다.

논문은 arXiv quant-ph에서 대회 주제어(회로 컴파일, DQI, 이중 인수분해, 텐서 하이퍼축약 등)로 검색한 최근 논문(최대 200편)과 핵심 논문 14편입니다. 핵심 논문은 대회 출제 논문(arXiv:2610.23832)이 다루는 1/√x, DQI, 화학 시뮬레이션 회로의 기반 연구로, 논문·자료 탭에서 따로 볼 수 있습니다. 목록은 `app/api/live/route.ts`와 `research/explorer.js`의 `corePapers`를 함께 수정합니다.

배포 사이트에서는 탭이 보일 때 5분 간격으로 /api/live를 조회합니다. 서버는 Kaggle 공개 순위표와 최신 토론·노트북, arXiv 관련 검색, GitHub 대회 저장소 검색 결과를 받아 최대 4분간 캐시합니다. 일부 출처가 실패하면 마지막 저장 자료를 사용합니다. 12월 15일 초기 자료 이후 새로 확인한 점수 변화와 자료는 해당 브라우저의 localStorage에 보관합니다. 페이지를 닫은 동안은 추가 수집을 중단합니다.

index.html에는 압축한 초기 데이터와 화면이 들어 있습니다. 파일로 열면 저장된 기록을 볼 수 있습니다. research 폴더의 HTML, CSS, JS 수정 후 아래 명령으로 다시 조립합니다.

```bash
python3 research/package.py
npm run build
```
