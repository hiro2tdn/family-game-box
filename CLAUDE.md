# 開発ルール

- 仕様は、全体（部屋・接続・画面の流れ）が `docs/spec.md`、ゲームごとが `docs/games/<id>.md`（2〜4人のゲームの多くは種類ごとの `docs/games/<種類>.md` にまとめている。カードは `cards-party.md`）。仕様に関わる変更をしたら、該当する仕様書も合わせて更新する
- 変更はブランチを切って PR を作る（main への直接 push はしない）
- PR のチェックがすべて成功したら、Claude がそのままマージしてよい（GitHub Actions の `test`・`lint`・`e2e` と Cloudflare の `Workers Builds: family-game-box` のすべて）
- チェックが1つでも失敗・未完了ならマージしない。原因がコード以外（設定など）でも同じで、ユーザーに伝えて対応を待つ
- マージ方法は「Merge」（マージコミット）
- 見た目や動きが変わる PR は、マージ前にプレビュー URL をブラウザで開いて確認する（スマホ幅 375px で）
- やりとりは日本語。説明はユーザー目線の言葉で
- 画面の言葉は、ひらがなばかりにせず、ふつうに漢字で書く言葉（選ぶ・残り・全部・一番・同じ・最後・隣・縦・横・枚・個 など）は漢字で書く。ただし、言葉のゲームのひらがなの言葉（`src/platform/kit/words.ts`）・いぬ／ねこ・むぎお・ころころのような音の言葉はひらがなのまま
- 画面の言葉は、どのゲームでも同じ汎用的な言葉にそろえる（将棋やリバーシのような盤のゲームも、レースも同じ）。「対局」→「ゲーム」、「投了」→「降参」、「盤面を見る」→「画面を見る」、「指し手」→「操作」、「局面」→「状態」・「並び」。スタンプ・「もう一度」・結果の画面などは基盤（`src/platform/online/OnlinePlay.tsx`）の共通の仕組みで、ゲームごとには作らない

# プロジェクトの要点

- 家族だけで遊ぶオンライン対戦のミニゲーム集「ファミリーゲームボックス」。遊び方はそれぞれのスマホからのオンライン対戦のみ（1台で遊ぶモードはない）
- 本番：https://family-game-box.hiro2tdn.workers.dev/ （main への push で Workers Builds が自動デプロイ）
- PR のプレビュー：`https://<ブランチ名の / を - にしたもの>-family-game-box.hiro2tdn.workers.dev/`（例：`feat/game-guide` → `feat-game-guide-family-game-box…`）。プレビューごとに Durable Objects は本番と別（1つのプレビューで3つ使い、無料プランではアカウントで100個まで。PR を閉じると `.github/workflows/cleanup-preview.yml` がそのプレビューを消す。秘密情報 `CLOUDFLARE_API_TOKEN` を使う）
- 第1弾ゲーム「いぬねこ将棋」：ルールは `docs/games/inuneko.md`
- いぬチームの王「むぎお」はユーザーの飼い犬（アプリコットのマルプー）。名前と見た目は変えない

# コードの地図

- `src/App.tsx`：トップ画面（部屋の画面 `OnlinePlay` はあとから読む。`src/platform/lazy.ts`）（遊んでいる部屋の一覧（部屋コードと人数）／部屋を作る）と保存。名前と色はトップでは入れず、部屋に入ってからゲーム選択で入れる・選ぶ（`OnlinePlay.tsx`。保存は `src/platform/name.ts`）。部屋にいる間はアドレスに部屋コード（`/?room=1234`）を付ける
- `src/platform/`：ゲームに依存しない基盤
  - `types.ts`：ゲームモジュールの規約 `GameModule`（新しいゲームはこれを満たす）
  - `registry.ts`：ゲーム一覧 `GAMES`（新しいゲームはここに1行足す）
  - `ui/`：ゲーム画面で使う共通の部品（降参ボタン `ResignButton`、選ぶボタンの列 `ChoiceGroup`、サイコロの絵 `Die`、スタンプの絵 `stamps/`（スタンプごとに別の絵）、3人以上でも使える遊ぶ人の欄 `PlayerPanel`（`PlayerChips`・`MyBar`）。席の色は `styles.css` の `--seat0`〜`--seat5`。ゲーム中は基盤がその席の人の選んだ色（`--color0`〜`7`）に置きかえるので、ゲームは席の番号の色を使うだけでよい）
  - `random.ts`：シードから決まる乱数 `seededRandom`・`mixSeed`、並べかえ `shuffled`、サイコロの目 `dieRoll`（どれも決定的）
  - `ranking.ts`：点数の多い人（少ない人）の勝ちの結果と順位 `rankResult`
  - `back.ts`：スマホやブラウザの「戻る」を、下のメニューの「‹」の戻るボタンと同じ動きにする（部屋にいる間はサイトの外へ出ない）
  - `session.ts`：ゲーム＝開始オプション＋シード＋履歴。`replay` で履歴から状態を再現
  - `online/OnlinePlay.tsx`：部屋に入ってからの画面（ゲーム選択 ⇄ ゲーム中。画面は「トップ」「ゲーム選択」「ゲーム中」の3つで、一度に1つずつしか移らない。ゲーム選択の中は「ゲームの一覧」と「ゲームの画面（説明・設定・始める）」に分かれる。`docs/spec.md` の 2.7）。結果の画面・スタンプ・「もう一度」（みんなが押したら始まる）もここで、どのゲームにも共通
  - `online/link.ts`：部屋への WebSocket と WebRTC（DataChannel）。中継役（hub。部屋のサーバーが決め、出たら引き継ぐ）にみんながつながる星形（部屋は4人まで）。中継役は通信の裏方で、画面やできることは部屋の人みんな同じ
  - `online/sync.ts`：送り合うメッセージの型と同期の決まり（純粋関数。テストあり）
- `src/worker/`：Cloudflare Worker（`/api/rooms`（GET は部屋の一覧。`room-index.ts`）、`/api/rooms/:code/ws`、`/api/ice`、`/api/stats`（遊ばれた回数））と部屋の Durable Object（`room.ts`）。部屋のサーバーはゲームの中身を知らない
- 遊ばれた回数（`docs/spec.md` の 2.8）：保存は Durable Object `src/worker/stats.ts`、型と決まりは `src/shared/stats.ts`、ブラウザから知らせるのは `src/platform/stats.ts`、ゲーム選択の「人気」は `src/platform/online/OnlinePlay.tsx`
- `src/shared/room-protocol.ts`：Worker とブラウザで共有する型
- `src/characters/`：家族のキャラクターのオリジナルの絵（むぎお・豆柴・マンチカン）。どのゲームからも `CHARACTER_ICONS` で使う
- 絵はすべてオリジナルの SVG（絵文字は使わない）。ゲームだけで使う絵は `src/games/<id>/art/` に置き、`src/games/<id>/art.ts` でまとめる
- `src/styles.css`：共通の見た目。ゲームごとの見た目は `src/games/<id>/style.css`（`Board.tsx` で読み込む）
- `src/games/inuneko/`：いぬねこ将棋（ルールは `engine.ts`、駒は `pieces.json`、画面は `Board.tsx`）
- `src/games/reversi/`：リバーシ（人が足りない分は CPU。CPU は `cpu.ts`。いぬねこ将棋も同じ）
- `src/games/tilt/`：ころころレース（スマホの傾きセンサーでボールを転がし、森の中のひとまわりの道を3周するレース。ギミックと「？」の箱のアイテム（ダッシュ・うんち・かみなり）がある。道の周りは草むらで遅くなり、その外は森で入れない。1〜4人が同時に遊ぶ。周回は `lapStep`、ボールの動きは `engine.ts` の `stepBall`）
- `src/games/boxes/`：箱取り（2〜4人で順番に線を引き、箱を取り合う。席の数を `seats: { min: 2, max: 4 }` で選べ、足りない分やゲーム選択の「CPU」で選んだ分は CPU（`cpu.ts`））
- 2〜4人の順番のゲーム（どれも `seats: { min: 2, max: 4 }`・`usesNames`・`PlayerPanel`・CPU あり。盤は縦長）：
  - `src/games/pairs/`：ペア探し（カードを2枚めくって同じ絵をそろえる。絵は `art/`）
  - `src/games/sugoroku/`：わんにゃんすごろく（サイコロでマスを進むレース。しかけのマスはシードで決まる）
  - `src/games/paint/`：色ぬり陣地（色を選んで陣地を広げる）
  - `src/games/connect/`：つなげて4（コマを落として4つ並べる）
  - `src/games/cards/`：カード出し（色か数が同じカードを出して手札をなくす）
  - `src/games/yacht/`：サイコロ役作り（5つのサイコロで役を作って点を競う）
- 2〜4人のゲームを作る共通の道具（`docs/spec.md` の 2.1.1）：
  - `src/platform/kit/`：`party.ts`（`SEAT_NAMES`・`partyRules()`・`partyBase`・`nextSeat`）、`cpu.ts`（`pick`・`pickBest`）、`grid.ts`、`cards.ts`、言葉の一覧 `words.ts`、遊び方の型 `rounds.ts`（みんなで同時に選ぶ）・`challenge.ts`（みんなで同時にチャレンジ）
  - `src/platform/ui/`：画面の枠 `GameFrame`（順番のゲームは `turnFrame` で番と降参をそろえる）、マス目の盤 `GridBoard`、共通の見た目 `kit.css`（`.kit-grid`・`.kit-btn`・`.kit-panel` など）、`PlayingCard`、`RoundsBoard`（`roundsGame`）、`ChallengeBoard`（`challengeGame`・`TimeBar`・`useTimeLimit`）、時間内に答えるチャレンジの `QuizPlay`（`quizPlay`）、共通の小さな絵 `Pictures`（`PICTURES`・`PictureArt`）
  - ゲームの種類（`category`）でゲーム選択を分ける
- 2人で対戦するゲーム（`duo.md`。種類は「2人で対戦」で、いぬねこ将棋・リバーシもここ。`seats: 2`・`usesNames`・CPU あり。共通の設定 `duoRules()` と CPU の読み `searchBest` は `src/platform/kit/duo.ts`。盤に向きがあれば、席1 には盤を180度回して見せる）：かぶせて三目 `kabuse`・はさみ将棋 `hasami`・チェッカー `checkers`・並べて取る `mill`・動物大将 `jungle`・つなぎ橋 `hex`・突破レース `breakthrough`・おおかみとひつじ `wolf`・スーパーまるばつ `ultimate`・数当てバトル `numbers`・旗取り `flags`
- 2〜4人のゲーム（種類ごと。仕様は `docs/games/<種類>.md`。2人だとつまらないゲームは席を3〜4にする：`partyRules(3)`・`partyBase(…, 3)`、同時に選ぶゲームは `minSeats: 3`）：
  - 速さ・アクション（`action.md`）：連打競争 `renda`・ぴったり10秒 `stopwatch`・もぐらたたき `mole`・早押し `hayaoshi`・的当て `darts`・だるまさんがころんだ `daruma`・フルーツキャッチ `fruit`・ジャンプでよけて `runner`・ブロック崩し `breakout`・絵合わせかるた `karuta`・積み上げタワー `tower`・リズムタップ `rhythm`・金魚すくい `kingyo`・ボウリング `bowling`
  - 頭・記憶（`brain.md`）：順番タッチ `order`・計算バトル `calc`・色言葉 `stroop`・覚えて並べ `simon`・仲間はずれ `odd`・数えてみよう `count`・どのカップ？ `shell`・迷路競争 `maze`・ライト消し `lights`・色当てコード `code`・スライドパズル `slide`・音当てクイズ `tone`・てんびんパズル `balance`・プログラムロボ `robot`
  - かけひき（`mind.md`）：じゃんけんバトル `rps`・真ん中当て `average`・一人だけの数 `unique`・なかよし？ひとりじめ？ `trust`・選んでビンゴ `bingo`・気球レース `balloonrace`・お仕事選び `workers`・あみだづくり `amida`
  - 盤・陣取り（`board.md`）：お菓子の山取り `nim`・種まきリング `mancala`・へびの陣地 `snake`・囲み取り `surround`・地雷探し `mines`・隣取り `neighbors`・ぴょんぴょんお引っ越し `halma`・押し出しずもう `pushout`・重ねて陣取り `stacks`・船探し `battleship`・壁置きレース `walls`・特徴並べ `quarto`・氷割り `ice`・雪合戦 `artillery`・勢いレース `vector`・とおせんぼ `domino`・連鎖爆発 `chain`・角つなぎ `corners`・庭づくり `garden`
  - サイコロ・運（`dice.md`）：振りつづけ `pig`・ふたしめ `shutbox`・サイコロ合戦 `dicewar`・お馬さん予想 `horses`・かぶかぶマーケット `stock`・振って書く `rollwrite`
  - 言葉・お絵かき（`words.md`。言葉は `src/platform/kit/words.ts`）：並べかえ言葉 `anagram`・言葉探し `wordsearch`・言葉当て `hangman`・福笑い `fukuwarai`・にせものアーティスト `fakeartist`（エセ芸術家風のお絵かき。人どうしの3〜4人で、CPU なし）
  - カード（`cards-party.md`）：ジョーカー残し `oldmaid`・集めてカード `gofish`・トリック取り `tricks`・並べてカード `sevens`・階段出し `climb`・カードゴルフ `cardgolf`・足し算取り `sumcapture`・うそっこ出し `cheat`・ピラミッド消し `pyramid`・回し取り `draft`・競り落とし `auction`・色集め `colors`・そろえて出し `rummy`
- `tests/`：ルールや同期のテスト。`npm test`（Vitest。`import { test } from "vitest"` で書く）で実行。`tests/games.test.ts` は `src/games/*/rules.ts` を全部見つけて、CPU どうしで最後まで遊んで確かめる
- `e2e/`：画面のテスト。`npm run e2e`（Playwright。`vite build` のあと `wrangler dev` で部屋のサーバーごと手元で動かす）。`e2e/games.spec.ts` はゲーム選択のボタンからゲームを全部見つけて、スマホの幅（375px）で1つずつ始め、はみ出し・エラーがないか確かめる（新しいゲームも自動で入る）。`e2e/online.spec.ts` は2人が別々のブラウザで同じ部屋に入って遊べるか確かめる
- コードの書き方の確認：`npm run lint`（ESLint。設定は `eslint.config.js`。React のフックの依存の書きもれなども見る）

# ゲームを追加するとき

2〜4人のゲーム（一番多い）は、`docs/spec.md` の 2.1.1 の形で作る：

1. 遊び方の型を1つ選ぶ：順番に操作する／みんなで同時に選ぶ（`roundsRules`）／みんなで同時にチャレンジ（`challengeRules`）
2. `src/games/<id>/rules.ts` に `export const rules = ...`（ルールと CPU。`...partyRules()` で人数・CPU・呼び名の設定がそろう。`category` も書く）。React・CSS は読まない
3. `src/games/<id>/index.ts(x)` で画面とあわせる：順番のゲームは `defineGame({ ...rules, Board })`（`Board` は `GameFrame` で作る）、同時に選ぶゲームは `roundsGame(rules, { label })`、チャレンジは `challengeGame(rules, Play)`
4. `src/platform/registry.ts` の `GAMES` に1行足す。ゲーム選択の種類のところに自動で並ぶ
5. テストは `tests/games.test.ts` が自動で行う（ルールに細かいしかけがあれば、`tests/` に専用のテストも足す）
6. 仕様を `docs/games/<種類>.md` に節で足し、`docs/spec.md` の第3章の一覧と、この CLAUDE.md の地図に足す

新しい2人で対戦するゲームは、2〜4人のゲームと同じ形（`rules.ts`＋`Board`）で、`...partyRules()` のかわりに `...duoRules()` を書く（CPU は `searchBest` で作れる）。

いぬねこ将棋・リバーシは `GameModule` を直接満たす：`Board` は `myPlayer`（自分の席）に合わせて向きを変え、手番表示と降参ボタン（`ResignButton` で `onResign`。降参のないゲームでは置かない）を自分の側に置く。開始オプションの選択は `ChoiceGroup` で作れる。

共通の決まり：ルールは決定的に動くこと（乱数はシードから）。似たゲームは作らない。ゲームの数は100にそろえている（足すときは、似たものやつまらないものと入れかえる）。画面はスマホの縦長（375px）に収める。

# 確認のコツ

- `npm run dev`（Vite）では `/api/*` が動かないので、オンライン対戦の確認はプレビュー URL で行う
- PR を作る前に `npm test`・`npm run lint`・`npm run typecheck`・`npm run e2e` を回す（見た目や動きを変えたときは e2e も）。部品の版は `package-lock.json` で決めている（入れるのは `npm ci`。部品を足す・上げるときだけ `npm install` し、`package-lock.json` も一緒にコミットする）。この作業環境には Playwright のブラウザが入っている（`npx playwright install` はしない。`@playwright/test` の版を上げると、ここのブラウザと合わなくなるので注意）
- 画面の確認は、まず `npm run e2e` で手元で行える（部屋のサーバーも動く）。PR のプレビュー URL での確認も今までどおり行う
- 2人以上の対戦は、同じブラウザの複数のタブで試せる。ただしタブ同士は localStorage を共有するので、参加する側のタブは一度 `/api/ice` を開いて `localStorage.removeItem('kazoku-game-box:play')` してから招待リンク（`/?room=1234`）を開く（参加するタブごとに毎回）。そうしないと、作った側やほかの参加者として入り直してしまう
- 同じ役割の接続が別のタブから来ると、古い方は「別の画面で開かれています」で止まる（仕様どおり）
- デプロイ直後に古い HTML がキャッシュされて JS が 404 になることがある。部屋の画面のファイルが見つからないときは自動で1回読み込み直すが、それでもだめなら URL に `?v=<コミット>` を付けて開き直す
- Workers Builds がまれに一時的に失敗する（npm に部品の新しい版が出た直後でダウンロードできない、など）。コードの問題でなさそうなら、空コミットでやり直してよい。原因が続いている間に何度もやり直さず、解消してから（例：npm から取れるようになってから）やり直す

# この環境でできないこと（ユーザーに頼む）

- GitHub のブランチ削除、リポジトリ設定（Rulesets など）の変更
- Cloudflare ダッシュボードの操作（ログインが必要）。ビルドのログもダッシュボードでしか見られない
- TURN の鍵の設定（Worker の秘密情報 `TURN_KEY_ID`・`TURN_KEY_API_TOKEN`。未設定なら STUN のみで動く）
