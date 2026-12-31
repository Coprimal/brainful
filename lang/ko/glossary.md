# 한국어

The words of this language: use the same one everywhere. The rules for all languages are in [../README.md](../README.md), the names of the puzzle types in `names.json`.

- Form of address: 해요체, without 당신. Rules tell in -아요/-어요 (상자를 밀어요), what the player should do is asked with -(으)세요 (깃발까지 가세요).
- "You" in a rule, where it can't be left out, is 나: 블록이 내 쪽으로 와요, 나를 태우고 가요. "Your" on a label is 내: 내 순위, 내 위치.
- A label or a button is a noun or ends in -기: 저장, 되돌리기, 칸 고르기. A row of keys is a label too: 숫자 입력, 한 걸음 걷기, 보드를 왼쪽, 오른쪽으로 돌리기.
- No particle right behind a placeholder: 이/가, 을/를, 은/는, 와/과, (으)로, (이)나, (이)라, 이에요/예요 depend on the sound before them, and that changes. Put a fixed word between ({n}번 상자를, "{title}" 레벨을, {name}님의) or a colon (남은 보석: {n}개).
- Behind a Latin word stands the particle of its Korean sound. As after a consonant: Brainful은, Coprimal은, Google은 (but Brainful로), R을. As after a vowel: GitHub는, IQ는, passkey는, Enter는, Backspace로.
- The names of keys stay: Space, Enter, Backspace, Shift, Delete, Escape. In a row they end in 키: W, A, S, D 키로. 방향키, 숫자 키.
- A number and its counter stand together, words apart as Korean spelling asks. {n}개 is how many things, {n}회 how many times (플레이 {n}회), {n}번 which one of them ({n}번 문, {n}번 상자). In words: 한 번, 두 번, 한 단, 세 단.
- "{n} of {all}" names the whole first: {all}개 중 {n}개. Where a round or a puzzle is counted in a narrow row, it is short: 라운드 {n}/{all}, 퍼즐 {n}/{size}.
- The code sets some numbers in front with a space (레벨, 플레이어): such a label is a noun without a counter. Only the days in a row need theirs: 일 연속.
- {date} is mostly "12월 27일", and 부터, 까지 or a colon may follow it. In `level.solvedOn` and `ways.added` it is the short form, which ends in a full stop (2026. 12. 27.): there it stands last, with nothing behind it (클리어한 날: {date}).
- Lines break only at spaces, so a name in a narrow place has short words with spaces.
- The signs of English, and 0~4 with the wave for a range. A gate keeps its label as the board shows it: 0–2.
- We (on /privacy and /terms): 저희.
- The label of a board, for screen readers, begins with the name of the type in quotes, then come its keys, as in `cubes.json`: "쌓기나무 세기" 보드예요. 숫자 키로 답을 입력하고, … Without a full stop in the English it is a label too: "반반 채우기" 보드.

## The site

| English | 한국어 |
| --- | --- |
| puzzle | 퍼즐 |
| puzzle type, kind of puzzle | 퍼즐 종류 |
| level | 레벨 (레벨 {n}개) |
| star / bonus star | 별 (별 {n}개) / 보너스 별 |
| earn (stars) | 받다; in labels 획득 |
| hint | 힌트 (힌트 {n}개) |
| solve / solved / not solved | 풀다 / 클리어 / 미클리어; "solved levels": 푼 레벨 |
| solution | 해답 |
| Easy / Medium / Hard | 쉬움 / 보통 / 어려움 |
| Super hard / super hard levels | 매우 어려움 / 매우 어려운 레벨 |
| difficulty | 난이도 |
| timed (a level against the clock) | 시간 제한 |
| clock, timer / time / time limit | 타이머 / 시간 / 제한 시간 |
| streak / days in a row | 연속 기록 / {n}일 연속 |
| streak freeze | 연속 기록 보호권 (short: 보호권, {n}개) |
| badge / earned (a badge) | 배지 / 획득 |
| unlock / locked | 잠금 해제 / 잠김 |
| play (one go at a level) | 플레이; "{n} plays": 플레이 {n}회 |
| progress | 진행 상황 |
| stats | 통계 |
| favorite | 즐겨찾기 |
| share | 공유 |
| challenge (a friend, by a link) | 도전장 (도전장을 보내다) |
| guest | 게스트 |
| How to play | 게임 방법 |
| guide / demo (in How to play) | 설명 / 데모 |
| Basics (tab of a guide) | 기본 |
| Your task | 할 일 |
| rule | 규칙 |
| random | 랜덤 |
| device / browser / tab | 기기 / 브라우저 / 탭 |
| number pad | 숫자 키패드 |

## Pages and modes

| English | 한국어 |
| --- | --- |
| Home | 홈 |
| Daily / Daily puzzles | 데일리 / 데일리 퍼즐 |
| Puzzle of the Day / Week / Month | 오늘의 퍼즐 / 이 주의 퍼즐 / 이달의 퍼즐 |
| Daily trio | 오늘의 트리오 |
| Past puzzles | 지난 퍼즐 |
| Puzzle archive | 퍼즐 보관함 |
| door (Doors: opened one by one) | 문 ({n}번 문; doors opened: 연 문); the mode: 문 열기 |
| Random level | 랜덤 레벨 |
| mode | 모드 |
| IQ test | IQ 테스트 (take it: 테스트하기) |
| score / result / average | 점수 / 결과 / 평균 |
| score level (Smart, Genius) | 등급: 평균 이하, 평균, 평균 이상, 똑똑함, 천재 |
| brain power | 두뇌 파워 |
| hand in / skip | 제출 / 건너뛰기 |
| Leaderboards / rank | 랭킹 / 순위 |
| Anonymous player | 익명 플레이어 |
| Shop | 상점 |
| board theme | 보드 테마 |
| Create / editor | 만들기 / 편집기 |
| draft | 초안 |
| test play | 테스트 플레이 |
| check (of a level) | 검사 |
| clue | 단서 |
| publish | 게시 |
| take down (the player) / remove (the admin) | 게시 취소 / 삭제 |
| duplicate / copy | 복제 / 사본 |
| version (to keep) | 버전 |
| title / Untitled | 제목 / 제목 없음 |
| Community / community levels | 커뮤니티 / 커뮤니티 레벨 |
| main levels | 공식 레벨 |
| report (a level) | 신고 |
| Profile / player page | 프로필 / 플레이어 페이지 |
| Settings: Profile, Security, Preferences | 설정: 프로필, 보안, 환경설정 |
| About / Privacy / Terms | 소개 / 개인정보 보호 / 이용약관 |
| account / a player's account | 계정 |
| Deleted player | 탈퇴한 플레이어 |
| by {name} | 제작: {name} |
| sign in / out / up | 로그인 / 로그아웃 / 가입 |
| way to sign in | 로그인 방법 |
| link / unlink (an account) | 연결 / 연결 해제 |
| nickname, avatar | 닉네임, 아바타 |
| admin / admin mode | 관리자 / 관리자 모드 |

## Buttons

A text that names one uses exactly these words, in quotes.

| English | 한국어 |
| --- | --- |
| Undo / Redo | 되돌리기 / 다시 실행 |
| Reset | 초기화 |
| Start over | 처음부터 다시 |
| Hint / Help / Share | 힌트 / 도움말 / 공유 |
| Check / Erase | 정답 확인 / 지우기 |
| Play / Play again | 플레이 / 다시 플레이 |
| Start (the clock of the IQ test) | 시작 |
| Go on | 계속하기 |
| Next / Back, Previous | 다음 / 뒤로 (to another page), 이전 (one step, one page) |
| Try again | 다시 시도 |
| View, Review, Look at it | 보기, 다시 보기, 레벨 보기 |
| Replay / Got it (in How to play) | 다시 보기 / 알겠어요 |
| Show solution / Hide solution | 해답 보기 / 해답 숨기기 |
| Open / Close / Cancel | 열기 / 닫기 / 취소 |
| Save / Rename / Remove / Delete | 저장 / 이름 바꾸기 / 삭제 / 삭제 |
| Unlock / Buy / Use | 잠금 해제 / 구매 / 사용 |
| Surprise me | 골라 주세요 |
| Any (choose a difficulty) | 아무거나 |
| Feedback / Report a problem | 의견 / 문제 알리기 |
| Coming soon | 준비 중 |
| button (of the site) | 버튼 |

## The boards

| English | 한국어 |
| --- | --- |
| board | 보드 |
| cell, square (of a board) | 칸 |
| row | 가로줄; with its number {n}행 |
| column | 세로줄; with its number {n}열 |
| row of numbers, of blocks, of commands | 줄 ({n}번 줄) |
| layer | 층 ({n}층); of a cube that turns: 왼쪽 층, 가운데 층, 맨 위층 |
| side / top (of a crate, a block) | 옆면 / 윗면 |
| side (of a solid) / side (of a cell, a flat shape) | 면 (뒷면, 겉면) / 변 |
| edge | 가장자리 (of the board, of a block) |
| corner / middle | 모서리 (of the board, of a cell, of a rectangle one draws) / 가운데 |
| corner (of a solid, of a flat shape) | 꼭짓점 |
| edge (straight, of a cut or of a side of the pyramid) | 변; never 모서리, which is a corner here |
| place / in place | 자리 / 제자리 |
| empty cell | 빈칸 (in a sentence, in a list of states: 빈칸, 점, 보석; also the gap a tile slides into); read out alone, as a state: 비어 있음 |
| empty place / gap | 빈자리 / 틈 (between two arms) |
| goal | 목표 |
| target (a sum to reach) | 목표 합; without the sum 목표 |
| way / exit | 길 / 출구 |
| path / entrance / start (cell) | 길 / 입구 / 출발점 |
| line | 선 |
| wall | 벽 |
| floor, ground | 바닥 |
| pit / hole | 구덩이 / 구멍 |
| tower | 탑 |
| crate | 상자 |
| flag (the goal) | 깃발 (of a country: 국기) |
| gem | 보석 |
| key (to pick up) / door (in a maze) | 열쇠 / 문 |
| acorn | 도토리 |
| basket | 바구니 |
| ball | 공 |
| cube | 쌓기나무 (stacked, to count), 큐브 (Color Cube), 정육면체 (the solid) |
| building (of cubes) / dashed box | 쌓은 모양 / 점선 상자 |
| block | 블록 |
| piece (to put in its place) | 조각 |
| piece (that moves over the cells) | 말 |
| tile | 타일 |
| peg | 축 (Gears), 기둥 (Tower of Hanoi), 말 (Last Peg) |
| pillar, post | 기둥 |
| button (on the board) | 버튼 |
| plate (pressed by standing on it) | 발판 |
| lift | 리프트 (마름모 표시 리프트, 동그라미 표시 리프트) |
| spring | 스프링 |
| fan | 선풍기 |
| turntable / its arm | 회전판 / 팔 |
| valve | 밸브 |
| bubble | 비눗방울 |
| magnet | 자석 |
| metal block | 금속 블록 |
| rail | 레일 (its end: 끝) |
| way back (Rewind) | 되감기 |
| faint copy (where a crate was) | 흐린 상자 |
| old place (of a crate) | 원래 자리 |
| walker (when there are two) | 캐릭터; one ..., the other ...: 하나 ..., 다른 하나 ... |
| head (of a walker) | 머리 |
| step (of height) | 단 (한 단, 두 단) |
| step (a crate or a block to climb on) | 계단 (계단으로 쓰다) |
| under you, under its feet / beside you | 발밑 / 바로 옆 |
| around (a cell: the cells next to it) | 주변 (주변 칸, 주변에 지뢰 {n}개) |
| up, down, left and right / each way | 상하좌우로 / 사방으로 |
| the same way (two that move) | 같은 방향으로 |
| in the air | 공중 |
| pointing in / out (arrows) | 안쪽 / 바깥쪽을 향하다 |
| height {z} / water level | 높이 {z} / 물높이 |
| cell with dots (it sinks) | 점이 있는 칸 |
| soft cell, soft ground | 꺼지는 칸, 꺼지는 땅 |
| gate | 게이트 |
| wind | 바람 |
| arrow / dashes | 화살표 / 점선 |
| outline / frame | 윤곽 (dashed: 점선 윤곽) / 테두리 (framed: 테두리로 표시된) |
| sign / mark | 기호 (on a color) / 표시 (on a lift, or set by the player) |
| mark (the cell the keys are on) | 커서 |
| marked cell | 표시된 칸 (a spot for a crate: 표시된 자리) |
| tick / cross | 체크 표시 / ✕ |
| note (a mark for oneself) | 메모; "never needed": 안 써도 돼요 |
| dot, circle, ring | 점, 동그라미, 고리 (as a sign: 동그라미) |
| square, diamond, triangle | 네모, 마름모, 세모 |
| star, hexagon, cross (shapes) | 별, 육각형, 십자 |
| shape / color / picture | 모양 / 색 / 그림 |
| red, yellow, blue, green | 빨강, 노랑, 파랑, 초록 (before a noun: 빨간, 노란, 파란, 초록색) |
| violet, purple / pink / gray / white | 보라 / 분홍 / 회색 / 흰색 |
| number / digit / number of a thing | 숫자 / 숫자 / 번호 |
| even number / sum, total | 짝수 / 합, 합계 |
| given (a number that stands there) | 처음부터 있는 |
| number {n}, clue {n} (on a cell, read out) | 숫자 {n} |
| marked empty / not filled (read out) | 빈칸으로 표시함 / 채우지 않음 |
| against the rules (clashes) | 규칙에 어긋남 |
| question / answer / right | 문제 / 답 / 정답; answered (read out): 답함 |
| round (of a game) | 라운드 ({n}라운드; "Round {n} of {all}": 라운드 {n}/{all}) |
| now / then (Then and Now) | 현재 / 과거 |
| now (what one has) | 지금 |
| you are here (read out) | 내가 있는 곳 |

## What one does

| English | 한국어 |
| --- | --- |
| tap | 누르다 |
| tap again | 다시 누르다 |
| press (a key, a button) | 누르다 |
| hold / swipe | 길게 누르다 / 스와이프하다 |
| Shift and click / right-click | Shift를 누른 채 클릭하다 / 오른쪽 버튼으로 클릭하다 |
| drag / draw | 드래그하다 / 그리다 |
| choose, pick / picked | 고르다 / 선택됨 (read out; before a noun: 고른). Never 고름, which is also pus |
| pick up / put down | 집다 / 내려놓다 |
| place, put | 놓다; a gear on its peg: 끼우다; the springs, before the ball goes: 설치하다 |
| take off, take away | 빼다 |
| take (a gem, a key) | 모으다 (several), 얻다 (one) |
| clear, empty (a cell) | 비우다 |
| erase, delete | 지우다, 삭제하다 |
| mark / fill / switch | 표시하다 / 채우다 (cells of Pixel: 칠하다) / 바꾸다 |
| cross out | ✕ 표시하다 |
| join, connect / cut | 잇다 / 자르다 |
| walk, go / a step | 걷다, 가다 / 걸음 (한 걸음) |
| a move (of the play) | 이동 (이동 횟수: {n}회); 수 only in Checkmate |
| move (a thing) | 옮기다, 움직이다 |
| move between cells (the keys) | 칸 사이 이동 |
| jump, leap | 뛰다, 점프; over something 뛰어넘다 |
| turn | 돌리다, 회전 (it turns: 돌다) |
| a quarter | 90도 |
| a third / a half turn | 120도 / 180도 |
| clockwise / counterclockwise | 시계 방향으로 / 시계 반대 방향으로 |
| the other way | 반대로 |
| take back, undo | 되돌리다 |
| climb / climb up | 오르다 / 올라가다 |
| up / down (in height) | 위로 / 아래로 |
| push | 밀다 |
| push away / pull (a magnet) | 밀어내다 / 끌어당기다 |
| pull (a pin) / pull (a knob, a crate) | 뽑다 / 당기다 |
| slide, shift / roll | 밀다 / 굴리다 |
| fall, drop | 떨어지다 (the walker, on purpose: 뛰어내리다) |
| reach (the flag) | 깃발까지 가다, 도착하다 |
| go to (the flag) | 깃발로 가다 |
| carry along, take along | 태우고 가다 |
| lift (a bubble, a fan) | 띄우다 |
| throw (a spring) / fly away | 튕겨 올리다 / 날아가다 |
| send back / go back (a crate, a block) | 돌려보내다 / 돌아가다 |
| block (the way) / be blocked, be held back | 막다 / 막히다 (the ink, by a wall: 막다) |
| catch (a ring, the acorn) | 붙잡다 |
| bring (a walker to a flag) | 데려가다 |
| pop (a bubble) | 터뜨리다 (it pops: 터지다) |
| blow | 바람을 일으키다 (a fan the player presses), 불다 (a bubble) |
| run / stand still / take turns (the fans of Glide) | 돌다 / 멈춰 있다 / 번갈아 돌다 |
| glide (on the wind) | 활공하다 |
| land | 착지하다 |
| sink | 내려앉다 (a cell), 가라앉다 (in water) |
| swim / float | 헤엄치다 / 떠 있다 |
| let the water out / in; it rises / goes down | 물을 빼다 / 채우다; 차오르다 / 빠지다 |
| under water / dry | 물에 잠긴 / 물 밖에 있는 |
| light up / lit / dark | 켜다, 밝히다 / 켜짐 / 꺼짐 |
| touch / overlap / cross | 닿다 / 겹치다 / 만나다 |
| diagonally / not even at a corner | 대각선으로 / 대각선으로도 |
| exactly {n} | 딱 {n}개 |
| match (the goal) | 목표와 똑같다 |
| fits / does not fit | 맞음 / 맞지 않음 |

## Sentences that come back

| English | 한국어 |
| --- | --- |
| Crates board. (read out) | "상자 밀기" 보드예요. |
| Arrow keys walk one step | 방향키로 한 걸음 걸어요 |
| Backspace takes it back | Backspace로 되돌려요 |
| Arrow keys or W, A, S, D walk one step; Backspace takes it back. | 방향키나 W, A, S, D 키로 한 걸음 걷고, Backspace로 되돌려요. |
| The same as the arrows (keys) | 방향키와 같음 |
| Walk one step too (the other keys for it) | 똑같이 한 걸음 걷기 |
| Take the last step / move / jump back | 한 번 되돌리기 (step, move), 마지막 점프 되돌리기 |
| Take the last turn back | 마지막 회전 되돌리기 |
| Take the last line / push / pull / tap / roll back | 마지막 선 / 밀기 / 뽑기 / 누르기 / 굴리기 되돌리기 |
| Undo or reset. | 되돌리거나 초기화하세요. |
| No way to finish from here. | 여기서는 끝낼 수 없어요. |
| No way on from there, so the hint went back a little. | 거기서는 길이 없어서 힌트가 조금 되돌아갔어요. |
| … so the hint went back to the start. | … 힌트가 처음으로 되돌아갔어요. |
| {done} of {of} sides done. | 완성한 면: {of}개 중 {done}개. |
| {n} of {total} pieces in place | 제자리에 있는 조각: {total}개 중 {n}개 |
| … so the hint took it off. | … 힌트가 그 조각을 뺐어요. |
| The hint took a piece off to try another way. | 다른 방법을 해 보려고 힌트가 조각 하나를 뺐어요. |
| {n} cells left / 1 cell left | 남은 칸: {n}개 / 남은 칸: 1개 |
| Reach the flag. | 깃발까지 가세요. |
| Take every gem, then reach the flag. | 보석을 모두 모은 다음 깃발까지 가세요. |
| Make the board match the goal. | 보드를 목표와 똑같이 만드세요. |
| Move the pieces until they match the goal. | 말을 움직여 목표와 똑같이 만드세요. |
| Tap a cell to switch: empty, dot, gem. | 칸을 누르면 빈칸, 점, 보석 순으로 바뀌어요. (a row of keys: 빈칸, 점, 보석 순으로 바꾸기) |
| ... tells how many are right, not which. | ... 맞은 개수만 알려 줘요. 어느 것인지는 알려 주지 않아요. |
| Crate beside you: tap its top to walk, its side to ... | 바로 옆의 상자는 윗면을 누르면 밀거나 올라가고, 옆면을 누르면 ... |
| Row {row}, column {col}, height {z}. | {row}행 {col}열, 높이 {z}. |
| You: row {row}, column {col}, height {z}. | 내 위치: {row}행 {col}열, 높이 {z}. |
| Walked. / Climbed up. / Went down. | 걸었어요. / 올라갔어요. / 내려갔어요. |
| Pushed a crate. / Pushed crate {n}. | 상자를 밀었어요. / {n}번 상자를 밀었어요. |
| Crate {n} went up in a bubble. | {n}번 상자가 비눗방울을 타고 올라갔어요. |
| The bubble popped, crate {n} is down. | 비눗방울이 터져서 {n}번 상자가 내려왔어요. |
| Crate {n} went back. / … with you on it. | {n}번 상자가 돌아갔어요. / {n}번 상자가 나를 태우고 돌아갔어요. |
| This crate has no push to go back from. | 이 상자에는 되감을 움직임이 없어요. |
| Something on top holds this crate down. | 위에 무언가 있어서 이 상자는 움직일 수 없어요. |
| Another crate on top holds this one. | 위에 다른 상자가 있어서 이 상자는 움직일 수 없어요. |
| The old place of this crate is not free, or not as high as it was. | 이 상자의 원래 자리가 비어 있지 않거나, 높이가 그때와 달라요. |
| The lifts with a diamond / a ring went up / down. | 마름모 / 동그라미 표시 리프트가 올라갔어요 / 내려갔어요. |
| The block came to you. / The block flew away. | 블록이 내 쪽으로 왔어요. / 블록이 날아갔어요. |
| The magnet moves nothing that way. | 그쪽에는 자석으로 움직일 것이 없어요. |
| Another block is in between. | 사이에 다른 블록이 있어요. |
| Block {n} moved. | {n}번 블록이 움직였어요. |
| Block {n} can't start: something is in its way. | {n}번 블록이 출발할 수 없어요. 무언가 길을 막고 있어요. |
| Turned turntable {n}. | {n}번 회전판을 돌렸어요. |
| Turned the valve: the water stands at {n}. | 밸브를 돌렸어요. 물높이: {n}. |
| Swimming. / Valve {n}. | 헤엄치고 있어요. / 밸브 {n}. |
| Glided, cells: {n}. / Over a fan. | 활공했어요. 지나온 칸: {n}개. / 선풍기 위예요. |
| The cell you left sank to height {z}. / Soft cell. | 떠난 칸이 높이 {z}까지 내려앉았어요. / 꺼지는 칸이에요. |
| Took a gem, {n} left. | 보석을 얻었어요. 남은 보석: {n}개. |
| Flags taken: {n} of {all}. | 도착한 깃발: {all}개 중 {n}개. |

## Words of single puzzle types

| Type | Words |
| --- | --- |
| Acorn Drop | rope 밧줄 ({n}번 밧줄), ring 고리, hangs still 가만히 매달려 있다, swing 흔들리다, the acorn is gone 도토리를 놓쳤어요 (also in Pull the Pin) |
| Mystery Number | plus 더하기, minus 빼기, times 곱하기, divided by 나누기, equals (read out) 등호, ? (read out) 물음표, missing number 빠진 숫자 |
| Balance | alike, the same 같다, different 다르다, half and half 반반 |
| Light Beam | light 빛, crystal 크리스털 (수정 is an edit on this site), tube 관, mirror 거울, upright mirror 똑바로 선 거울 |
| Blocks, Sum Hunt | rectangle 직사각형, area 넓이, first corner 첫 모서리 |
| Bounce | let go 공 놓기 (button), stop 정지 (button), bounces 튀다, throw 튕겨 올리다, set up the springs 스프링을 설치하다 (one spring on a cell: 놓다), touch a gem 보석에 닿다, the ball is gone 공을 잃다 |
| Bubbles | burst sign 터지는 표시 |
| Four Cards | card 카드 ({n}장), first to fourth 첫 번째, 두 번째, 세 번째, 네 번째, plain 무늬 없음, dots 점무늬, stripes 줄무늬, the four 찾는 네 장, rule not kept 지키지 않은 규칙 |
| Checkmate | 킹, 퀸, 룩, 비숍, 나이트, 폰; White 백, Black 흑, check 체크, draw 무승부, take 잡다, in {n} moves {n}수 안에, in the moves you have 정해진 수 안에, play White 백으로 플레이하다, the king got away 킹이 빠져나갔어요 |
| Challenge Rooms | Together (title: things used with each other) 함께 쓰기, one press moves both 한 번 누르면 둘이 함께 움직여요, bring each one to a flag 둘을 각각 깃발까지 데려가다, step onto a spring 스프링을 밟다, forget its way back 돌아갈 길을 잊어버리다 |
| Past Self | copy 분신, main character 주인공, door 문 (문 A), plate 발판 (발판 a), tick 턴, wait 대기 (a button of 50 px), copy 1 1번 분신, the rounds before 앞선 라운드, strip 띠 |
| Then and Now | jump to the other time 다른 시대로 가기, sapling 묘목, tree 나무, ruins 무너진 벽, two times 두 시대, brick wall 벽돌 벽 |
| Color Cube | sticker 스티커, left layer 왼쪽 층, back layer 뒤쪽 층, front layer 앞쪽 층, lowest layer 맨 아래층, top layer 맨 위층 |
| Color Pyramid | corner 꼭짓점, tip 끝, part 부분, across from 맞은편, row under the tip 줄, turns alone 따로 돌다, bottom 밑면 (of the Color Cube: 아랫면) |
| Loop | loop 고리, side 변, dot 점, forks 갈라지다, closed loop 닫힌 고리, around the cell 둘레 (its sides) |
| Flags | country 나라, ruled out 제외됨 |
| Fleet | ship 배 ({n}칸짜리 배), water 물, wave 물결 |
| Timed Gates | clock 시계 (it counts steps, not time), open / shut 열림 / 닫힘, hourglass 모래시계 |
| Gears | gear 톱니바퀴 (작은, 중간, 큰), motor 모터, bell 종, tray 트레이, sleeping gear 잠자는 톱니바퀴, touching gears 맞물린 톱니바퀴, put on a peg 축에 끼우다, stuck 돌지 못하다 |
| Gems | region 구역 |
| Tower of Hanoi | disc 원판, moves 이동 횟수, fewest possible 최소 횟수, put the lifted disc back 집은 원판을 도로 내려놓다 |
| Days Ago | ink 잉크, drop 잉크 방울, spread 번지다, pale 옅은, paper 종이, day {n} {n}일째, {n} days ago {n}일 전, knob 손잡이, take a drop back 방울을 빼다, earlier days (look back) 며칠 전 모습, To win 클리어 조건 |
| Knight's Tour | tour 여행, visit 들르다 (visited 들른), dark block 어두운 블록 |
| Leaps | leap length 뛰는 거리 |
| Classic Maze, Maze | dead end 막다른 길, junction 갈림길, map 지도, tool 도구, the way out 나가는 길, build a wall 벽을 세우다, open a path 길을 내다, needs a look 확인 필요, mislead 헷갈리게 하다 |
| More or Less | sign 부등호, larger / smaller than 보다 큼 / 보다 작음, open side / tip of the sign 벌어진 쪽 / 뾰족한 쪽 |
| Lanterns | lantern 등불, neighbour 이웃 등불, taps left 남은 횟수: {n}회, flip 켜고 끄다 (it flips: 켜지거나 꺼지다) |
| Color Pairs | pair 짝 ({n}번 짝), take up / let go a line 선을 잡다 / 놓다 |
| Missing Picture | filling 채움 (비어 있음, 반만 채움, 가득 채움), size 크기, number 개수, direction 방향, in each row / column 각 가로줄에서 / 각 세로줄에서 |
| Minesweeper | mine 지뢰, open / closed 열다 / 닫힘, set / take away a flag 깃발을 꽂다 / 빼다, guess 추측하다 |
| Symmetry | mirror line 대칭축, half 반쪽, upright / flat / slanted 세로 / 가로 / 비스듬히 |
| Pixel | fill 칠하다, invert 반전, run 이어진 칸, the other way round 반대로 칠하다, pass (over the lines) 훑다 ({passes}회), move (the picture) 이동, clear (all of it) 모두 지우기 |
| Last Peg | ring (where a peg may land) 동그라미 표시, comes off 빠지다 |
| Pull the Pin | pin 핀, room 방, fire 불, put out 끄다, burn 타다, what lies in a room 방에 있는 것 |
| Pipes | pipe 파이프, source 물이 나오는 곳, leak 새는 곳, has water / dry 물이 있음 / 말라 있음 |
| Crates | spot 표시된 자리 |
| Flashback | watch 잘 보세요, your turn 내 차례, order 순서, light up 불이 켜지다, flat / raised square 평평한 칸 / 볼록한 칸 |
| Rewind | where its last push took it from 마지막으로 밀기 전 자리 |
| River Crossing | boat 배, oar 노, row 노를 젓다, near / far bank 이쪽 / 건너편 강가; 남자, 여자, 아이, 늑대, 개, 고양이, 염소, 양배추, Keep apart: 둘만 두지 않기:, rower 노 젓는 사람, the other bank (where the boat is not) 반대편 강가 |
| Robot | program 프로그램, command 명령, slot 칸, run 실행, stop 정지, step 한 단계, forward 앞으로, turn left / right 왼쪽 / 오른쪽으로 돌기, run row {n} {n}번 줄 실행 |
| Rolling Die | die 주사위, opposite sides 마주 보는 면, mark (a cell with a number) 표시된 칸 |
| Weights | weight 추, scale 저울, pan 접시, level 수평 |
| Next Number | step (from number to number) 차이, add / take away 더하기 / 빼기, multiply / divide 곱하기 / 나누기; these stay nouns, as they go into the rule of a row: 매번 {a}, 번갈아 {a}, {b} (in turn), {a}, {b}, {c} 반복 (over and over); the steps grow / shrink by {n} 차이가 {n}씩 커지다 / 작아지다, two rows mixed 숫자 두 줄이 섞여 있다 |
| Shadows | shadow 그림자, plan 평면도 |
| Slices | cut 단면, plane 자르는 면, solid 입체도형; 정육면체, 직육면체, 원기둥, 원뿔, 구, 사각뿔, 삼각기둥, 육각기둥, 정사면체, 정팔면체; here circle is 원 and triangle 삼각형, the plane is level / upright / slanted 수평 / 수직 / 비스듬한, curved / straight edge 곡선 / 곧은 변, one half is away 반쪽을 치우다 |
| One Stroke | figure 그림, without lifting your finger 손을 떼지 않고 |
| Sudoku 6 | box 박스 |
| Trading Places | ring piece 고리 말, dot piece 점 말 |
| Trail | where two paths part 갈라지는 곳, real choice 갈림길, Suggest a number 숫자 추천, Random path 랜덤 길 |
| Turning Blocks | block of four cells 네 칸짜리 블록 |
| Twins | tower of two / three 2층 탑 / 3층 탑, stays put 제자리에 있다, each one 각자 |
| Water Level | gauge 눈금 |
| Glide | the fans take turns 선풍기가 번갈아 돌다, a fan that stands still 멈춰 있는 선풍기 |

## Easily mixed up

| This | is not this |
| --- | --- |
| 레벨: a level to play | 등급: one of the five of the IQ test |
| 열쇠: opens a door in a maze | 키: on the keyboard (방향키, 숫자 키) |
| 모서리: a corner of the board, of a rectangle one draws | 꼭짓점: a corner of a solid, of a flat shape; 가장자리: the edge of the board; 변: a side of a cell, a straight edge; 면: a side of a solid |
| 쌓기나무: the small cubes to stack or count | 큐브: only Color Cube; 정육면체: the solid |
| 조각: it has its place | 말: it moves over the cells; 타일: in Pipes and Sliding Tiles |
| 축: the peg a gear turns on | 기둥: the peg of the Tower of Hanoi, a pillar; 말: the peg of Last Peg; 핀: the pin that is pulled |
| 층: a layer of cubes, a storey of a tower | 단: a step of height; 걸음: a step one walks; 계단: what one climbs on |
| 깃발: where one goes | 국기: of a country; 목표: what the board must look like |
| 해답: the solution of a level | 답: what the player gives; 정답: a right one; 결과: of the IQ test |
| 되돌리기: Undo | 되감기: Rewind, way back; 돌리기: turn; 돌려보내기: send back; 뒤로: to another page |
| 다시 시도: Try again | 다시 플레이: Play again; 다시 보기: Replay, Review; 다시 실행: Redo; 처음부터 다시: Start over |
| 타이머: the clock of the site | 시계: the clock of Timed Gates |
| 내려앉다: the ground sinks | 가라앉다: in water; 착지하다: land |
| 상자: a crate, the dashed box | 박스: the 2×3 box of a Sudoku |
| 문: a door | 문제: a question; 게이트: a gate |
| 표시: a sign on a lift, a mark one sets | 기호: a sign on a color; 커서: the cell the keys are on |
| 발판: pressed by standing on it | 버튼: tapped |
| 주변: the cells around a cell | 둘레: its outline, the sides themselves |
| 빈칸: an empty cell | 빈자리: a place that waits for something (Missing Picture, room behind a crate) |
| 막히다: something in the way holds it back | 붙잡다: a ring catches the acorn |
| 신고: report a level to the admin | 문제 알리기: Report a problem |

## Tabs of How to play

At most about 5 syllables: 기본 (Basics), 할 일 (Your task), 상자 (Crates), 비눗방울 (Bubble), 되감기 (Way back), 리프트 (Lifts), 자석 (Magnet), 끌어당기기 / 밀어내기 (Pull / Push away), 스프링 (Springs), 튀는 높이 (Bounces), 선풍기 (Fans), 활공 (Gliding), 번갈아 돌기 (Fans in turn), 회전판 (Turntable), 레일 (Rails), 물 (Water), 꺼지는 땅 (Soft ground), 쌍둥이 (Twins), 3층 탑 (Tower of three), 게이트 (Gates), 모래시계 (Hourglass), 번지는 법 / 놓는 법 (How ink spreads / How to place), 국기 고르기 / 나라 고르기 (Pick the flag / Pick the name), 숫자 / 색 (Numbers / Colors), 세기 / 채우기 / 색칠 / 구멍 (Count / Fill up / Paint / Holes).
