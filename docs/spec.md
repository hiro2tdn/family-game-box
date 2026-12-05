# ファミリーゲームボックス 仕様書

## 1. プロジェクト概要

- 家族だけで遊ぶ、オンライン対戦の**ミニゲーム集（プラットフォーム）**を作る
- ゲームは1つではなく、後から追加できる構造にする。遊び方はそれぞれのスマホからのオンライン対戦のみ
- 対戦相手は家族のみ。一般公開して人を集める機能（マッチング、ランキング等）は作らない
- プラットフォームの名称は「ファミリーゲームボックス」とする

## 2. 共通基盤（プラットフォーム）

部屋・接続・通信は全ゲーム共通の基盤として作り、ゲーム側はルールと画面だけを持つ。

### 2.1 ゲームモジュールの規約

各ゲームは独立したモジュールとして実装し、基盤はゲームの中身を知らない。
新しいゲームの追加は「モジュールを1つ追加して一覧に登録する」だけで完結する構造にすること。

モジュールが基盤に対して提供するもの（型は `src/platform/types.ts` の `GameModule`）：
- ゲーム定義：id、名称、説明文、遊び方（任意。ゲーム選択に出す箇条書き）、対応する人数（最小・最大。部屋にいる人数がこの範囲のゲームだけ遊べる。部屋もゲームも4人まで。ほとんどのゲームは1人から遊べる：いぬねこ将棋・リバーシや「2人で対戦」のゲームは1〜2人、はこ取りなどのパーティーゲームは1〜4人、ころころレースは1〜4人。人どうしでしか遊べないにせものアーティストは3〜4人）、席の数（任意。決まった数（いぬねこ将棋・リバーシ・「2人で対戦」のゲームは2）か、選べる範囲（はこ取りなどのパーティーゲームは2〜4。2人だとつまらないゲームは3〜4））、CPU の手（任意。席の数と組で使う）、席ごとの呼び名（任意）、ゲーム選択で席を選ぶ欄の見出し（任意。既定は「あなたのチーム」。リバーシは「あなたの色」）
- 開始オプションの既定値と、その選択画面（任意。ないゲームは選択画面を出さずにすぐゲームを始める）
- 初期状態の生成：開始オプション・シード・遊ぶ人数を受け取る
- 操作（アクション）の適用：現在の状態＋アクション＋指した席 → 新しい状態。合法手でないアクションはモジュール側が弾き、理由を返す
- 手番の取得：次に指す席（みんなが同時に動くゲームでは -1。どの席からの操作も受け付けるかはモジュールが決める）
- 鳴らさない手（任意）：何度も送る手（ころころレースのボールの場所の知らせなど）は、履歴に足しても音を鳴らさない（`quietAction`）
- 盤の動き（任意）：ゲームの画面は、動きの途中かどうかを `onBusyChange` で基盤に伝えられる。基盤は動きが終わってから結果を出す
- 終了判定：勝敗・引き分けと、その理由。3人以上のゲームや CPU も加わるゲームのように、勝つ人が1人に決まらないときは、勝った席の一覧（`winners`）も返す。あれば終了画面は「あなたの勝ち」か「あなたの負け」を出す。くわしい記録（`details`。1行ずつ。任意）も返せて、あれば終了画面の理由の下に小さく出す（ころころレースのみんなの記録など）
- ゲーム中の React コンポーネント：状態を表示し、操作をアクションとして基盤へ渡す。手番の表示と降参ボタンもこの画面に置き、降参は基盤から渡される onResign で伝える

人が足りないときの CPU は2通り：
- 席の数が決まっているゲーム（いぬねこ将棋・リバーシ）は、部屋にいる人が席の数より少なければ、空いた席を基盤が CPU にする。席の数を選べるゲーム（はこ取りなど2〜4人のゲーム）は、ゲーム選択の「CPU」（なし・1人・2人…）で入れる CPU の数を選び、人＋CPU を席の数にする（人だけで最小の席の数に足りないときは、足りない分は必ず CPU。選べるものが1つしかないときは欄を出さない）。どちらも、CPU の番になると、中継役（2.2）の端末がモジュールの「CPU の手」を呼び、返った手を人の手と同じく履歴に足して送る。指すのは CPU の番になってから0.7秒後（考えている時間を含む。考えるのに0.7秒より長くかかったら、考え終わったらすぐ）。CPU の手はシード（ゲームのシードと手数から作る）で決まる。画面では CPU の席の呼び名に「（CPU）」を付ける
- 席の数が決まっていないゲーム（ころころレース）は、CPU を入れるならゲームの中で扱う（ころころレースは CPU なし。1人ならタイムアタック）

降参の記録（履歴への追加と勝敗の決定）はゲームに依らない共通の処理として基盤が扱う。2人なら相手の勝ち、3人以上なら降参した人以外の全員の勝ちとする。

追加の手順：
1. `src/games/<id>/` に `GameModule`（`src/platform/types.ts` で定義）を満たすモジュールを作る
2. `src/platform/registry.ts` の `GAMES` に1行足す
   - 画面で使える共通の部品：降参ボタン（`src/platform/ui/ResignButton.tsx`）、選ぶボタンの列（`src/platform/ui/ChoiceGroup.tsx`。開始オプションの選択に）、3人以上でも使える遊ぶ人の欄（`src/platform/ui/PlayerPanel.tsx`。上にほかの人の札、下に自分の欄（番の案内・点数・降参ボタン））、席の色（`styles.css` の `--seat0`〜`--seat5` と `seat-c0`〜`seat-c5`。ゲーム中は、基盤がその席の人のえらんだ色に置きかえる（2.4）ので、ゲームは席の番号の色を使うだけでよい）、サイコロの絵（`src/platform/ui/Die.tsx`）、家族のキャラクターの絵（`src/characters/`）
   - ゲームのルールで使える共通の処理：シードから決まる乱数（`src/platform/random.ts` の `seededRandom`・`mixSeed`）、並べかえ（`shuffled`。カードをまぜるなど）、サイコロの目（`dieRoll`。シードと「何回目にふったか」で決まるので、どの端末でも同じ目）、点数の多い人（少ない人）の勝ちの結果と順位（`src/platform/ranking.ts` の `rankResult`）
   - ゲームの見た目は `src/games/<id>/style.css` に書き、`Board.tsx` から読み込む（共通の見た目は `src/styles.css`）
3. ゲームの仕様書を書き、第3章の一覧に足す（2〜4人のゲームは、種類ごとの仕様書 `docs/games/<種類>.md` に節を足す。それ以外は `docs/games/<id>.md`）

### 2.1.1 ゲームを作りやすくする共通の道具

ゲームの数が多いので、2〜4人で遊ぶゲーム（パーティーゲーム）は次の形と道具で作る。

- ルールと画面を分ける：`src/games/<id>/rules.ts` にルール（`GameRules`。画面を除いたモジュール。React も CSS も使わない）を `rules` という名前で書き、`index.ts` で画面とあわせる（`defineGame({ ...rules, Board })`）
- すべての `rules.ts` は、自動のテスト（`tests/games.test.ts`）が見つけて、2〜4人の CPU どうしで最後まで遊ぶ（いくつかのシードで）。CPU の手がいつもルールに合うこと・決まった手数で終わること・同じシードなら同じ結果になること・おかしな操作を弾くことを確かめる。新しいゲームは、ここに何も足さなくてもテストされる
- ゲームの種類（`category`）：2人で対戦・盤・陣取り・カード・サイコロ・運・かけひき・ことば・お絵かき・はやさ・アクション・あたま・記憶（`src/platform/types.ts` の `CATEGORIES`）。ゲーム選択は種類ごとに分けて出す（2.7）
- 共通の決まり（`src/platform/kit/party.ts`）：席の呼び名 `SEAT_NAMES`（オレンジ・あお・ピンク・みどり・むらさき・みずいろ。席の色の名前）、人数・CPU・呼び名の設定 `partyRules()`（部屋の1〜4人で遊べて、席は2〜4。足りない席やゲーム選択で選んだ分は CPU。入力した名前を呼び名に使う）、遊び方の最後の1行 `PARTY_HOWTO`、席の数と呼び名 `partyBase`、次の席 `nextSeat`。2人だとつまらないゲーム（かけひきのゲームや、大ぜいで遊ぶカードなど）は `partyRules(3)`・`partyBase(…, 3)`（みんなで同時にえらぶゲームは `minSeats: 3`）で席を3〜4にする（2人なら CPU が1人入る）
- 2人で対戦するゲーム（`src/platform/kit/duo.ts`）：人数・CPU・呼び名の設定 `duoRules()`（部屋の1〜2人で遊べて、席は2つ。種類は「2人で対戦」。名前を呼び名に使うので、どちらの席になるかはランダム）、遊び方の最後の1行 `DUO_HOWTO`、CPU の読み `searchBest`（ミニマックス。何手先まで読むかと、状態の点のつけ方を書くだけ）
- CPU の道具（`src/platform/kit/cpu.ts`）：ランダムに1つ `pick`、点のいちばん高い手（同じならランダム）`pickBest`、`randInt`
- マス目の道具（`src/platform/kit/grid.ts`）とカードの道具（`src/platform/kit/cards.ts`。4つのマーク×数の山・配る・ならべる）。サイコロを何こかふる `diceRoll`（`random.ts`）
- マス目の盤 `GridBoard`（`src/platform/ui/GridBoard.tsx`）、画面の枠 `GameFrame`（`src/platform/ui/GameFrame.tsx`）：上にほかの人の札、まん中にゲームの中身、下に自分の欄（番の案内・点数・降参ボタン）。札と自分の欄には、席ごとの小さなメモ（`notes`。「手札 5まい」など）も出せる。中身でよく使う見た目（マス目の盤・ボタン・パネル・表・カード）は共通のクラス（`src/platform/ui/kit.css`）で作れる。カード1枚の絵は `PlayingCard`
- 3つの遊び方の型。ゲームは型を1つえらび、ゲームの中身だけを書く：
  - 順番に操作する（ふつうのゲーム）：`getTurn` で番の席を返す。盤は `GameFrame` で作り、`turnFrame(props, 今の番)` で「自分の番か」と枠に渡すもの（呼び名・降参など）がそろう
  - みんなで同時にえらぶ（`src/platform/kit/rounds.ts` の `roundsRules` と、画面 `src/platform/ui/RoundsBoard.tsx` の `roundsGame`）：ラウンドごとにみんなが1つえらび、みんながえらんだら点を決める。ほかの人のえらんだものは、みんながえらぶまで見えない（画面には「えらんだ」だけ出す）。ゲームは、えらべるもの（`choices`）・点の決め方（`resolve`）・CPU のえらび方（`cpuPick`）と、えらぶものの見せ方を書く
  - みんなで同時にチャレンジ（`src/platform/kit/challenge.ts` の `challengeRules` と、画面 `src/platform/ui/ChallengeBoard.tsx` の `challengeGame`）：ラウンドごとに、みんなが同じ課題（シードで決まる）にそれぞれの画面で挑み、点（または時間）を送る。画面は「スタート」→ 3・2・1 → 課題 → みんなを待つ（それまでのラウンドの点の表）をくり返す。今のラウンドの点は、みんなが終わるまで見せない。ゲームは課題の画面（`Play`。終わったら点を1回だけ返す）と、CPU の点の決め方を書く。のこり時間の棒 `TimeBar`・制限時間 `useTimeLimit`・経過時間 `useClock` も使える。「時間内に問題にどんどん答える」ゲームは `src/platform/ui/QuizPlay.tsx` の `quizPlay`（問題の作り方と見せ方だけ書く）で `Play` を作れる
- 同時に操作するゲームは `getActors`（今操作できる席の一覧）を返す。基盤は、この中の CPU の席に CPU の手を打たせ、下のメニューの「あなたの番」もこれで決める
- 小さな絵は、ゲームの画面の中に SVG で書いてよい（絵文字は使わない）。いろいろなゲームで使える共通の絵（いぬ・ねこ・りんごなど。ひらがなの名前つき）は `src/platform/ui/Pictures.tsx` の `PICTURES`・`PictureArt`。ことばのゲームで使うひらがなのことばの一覧は `src/platform/kit/words.ts` の `WORDS`

### 2.2 対戦の同期方式

- ゲームは「開始オプション＋シード＋遊ぶ人数＋履歴」で表す。履歴は操作（アクション）と降参の記録の並び。誰がどの席かは、部屋の中の人の番号ごとの席（`seats`）で持つ
- 部屋の人はみんな同じ画面で、同じことができる。部屋を作った人と、あとから入った人の区別はしない
- 部屋の中の人の番号：0〜3。部屋に入るときに、空いている番号のうち小さいものを使う（部屋を作った人は0）
- つながり方は、中継役（hub）を真ん中にした星形。中継役は通信のためだけの裏方で、画面には出さず、できることも変わらない。ほかの人は中継役とだけ直接つながり、中継役の手元を正とする。ほかの人が送った操作は中継役が確かめてから、残りの人へ中継する（食い違っていたら中継役がゲーム全体を送り返す）。ゲーム選択・ゲーム開始・ゲーム選択に戻るのも同じく中継役を通して全員にそろえる
- 中継役は部屋のサーバーが決める。最初に部屋に入った人がなり、その人が「部屋を出る」で出たときや、接続が切れて15秒戻らないときは、つながっている人のうち番号の小さい人に引き継ぐ（サーバーが `hub` でみんなに知らせ、つなぎ直す）。中継役が戻ってきたときは、ふつうの人として入る
- 中継役は、今つながっている人の一覧（中継役を含む）を、ほかの人に知らせる
- 通信で送るのは履歴に追加する1件（操作・降参）のみとし、全状態は送らない
- 両端末とも「初期状態＋アクションの履歴」から同じ状態を再現する（ゲームモジュールは決定的に動作すること。乱数を使うゲームはシードを初期状態に含める）
- 再接続時のみ、接続が残っている側が現在の全状態を送って復元する。具体的には、中継役とほかの人がつながった直後にお互い「履歴の長さとシード」を伝え合い、同じゲームなら履歴が長い側が、別のゲームになっていたら中継役が、セッション（開始オプション＋シード＋履歴）全体を送り直す
- 受け取った操作が手元の履歴と食い違ったら、全体の送り直しを求める。操作にはどのゲームのものか（シード）を付け、別のゲームの操作は足さない（中継役は今のゲームを送り返し、ほかの人は送り直しを求める）
- 勝負がついたあとの操作（降参も）は履歴に足さない。ころころレースで誰かがゴールしたあとに届いた、ほかの人の場所の知らせなど。足すと履歴だけが伸びて、結果の画面が出し直しになるため
- みんなが同時に動くゲーム（ころころレース）では、2人がほぼ同時に送った操作が、履歴の同じ位置に来ることがある。中継役は、自分の履歴の同じ位置に別の操作があったら（`classifyEntry` の conflict）、その操作を履歴の後ろに足してみんなに送り、送ってきた人にはゲーム全体を送り返して順番をそろえる。ほかの人は、中継役から来た操作が手元の同じ位置のものと違ったら、全体の送り直しを求める。どちらの操作も消えない
- 実装：`src/platform/online/`（接続は link.ts、同期の決まりは sync.ts、画面は OnlinePlay.tsx）

### 2.3 技術構成

- コード管理：GitHub
- ホスティング：Cloudflare Workers の静的アセット配信（Workers Builds の GitHub 連携で、main への push 時に自動デプロイ）。Durable Objects と同じ Worker にまとめられるため Pages ではなくこちらを使う
- 自動テスト：GitHub Actions で PR と main への push 時に、3つのチェックを実行する
  - `test`：ルールと同期のテスト（Vitest。`tests/`）と、型チェック・本番ビルド（`npm run build`）
  - `lint`：コードの書き方の確認（ESLint。React のフックの使い方など）
  - `e2e`：画面のテスト（Playwright。`e2e/`）。部屋のサーバーを手元で動かし（`wrangler dev`）、スマホの幅（375px）で全部のゲームを始めて、はみ出し・エラーがないか確かめる。2人が別々のブラウザで同じ部屋に入って遊べるかも確かめる
- 部屋管理とシグナリング：Cloudflare Workers ＋ Durable Objects（部屋コードごとに1つ。`src/worker/`）。部屋に入れるのは4人まで。部屋のサーバーは、接続情報を宛先の人にだけ中継し、中継役を決める。つながっている人は、部屋の一覧（Durable Object `RoomIndex`。全体で1つ）に知らせる。API は `GET /api/rooms`（今遊んでいる部屋の一覧）、`POST /api/rooms`（部屋を作る）、`GET /api/rooms/:code/ws`（WebSocket で入る）、`GET /api/ice`（STUN / TURN の情報）。遊ばれた回数は、Durable Object `Stats`（全体で1つ。SQLite）に保存する（2.8）
- 対戦通信：WebRTC（DataChannel）による P2P 直結（中継役とほかの人それぞれの間。中継役でない人どうしは直接つながらない）
- P2P が直結できない環境向けの保険：Cloudflare の TURN サーバー。Worker の秘密情報 `TURN_KEY_ID` と `TURN_KEY_API_TOKEN` を設定したときだけ使う（未設定なら STUN のみ）
- 言語：TypeScript
- フロントエンド：Vite ＋ React ＋ TypeScript。情報量が多く Claude Code の対応も厚いことを優先した
- Workers ／ Durable Objects：TypeScript（wrangler で管理）
- 対応端末：スマホ中心（縦画面・タップ操作前提）。PC でも遊べるレスポンシブとする
- 効果音：Web Audio API で生成する簡易効果音のみ（音声ファイルは持たない）。BGM はなし

### 2.4 対戦の流れ

遊び方はオンライン対戦のみ（1台で交互に指すモードは持たない）。一人で遊ぶときも部屋を作り、CPU と対戦する。

1. トップの「部屋を作る」で部屋を作ると、4桁数字の部屋コードと招待リンク（`/?room=1234`）が発行される。部屋を作る時点では、ゲームもどちらの席かも決めない
2. 一緒に遊ぶ人は、トップの「遊んでいる部屋」の一覧から部屋を選んで入る（リンクを送らなくても遊べる）。招待リンク（ゲーム選択の「LINE などで送る」「リンクをコピー」で送る。どちらのボタンも人数に関係なくいつも出す。共有メニューのないブラウザでは「LINE などで送る」で LINE の送る画面を開く）を開いても入れる。部屋に入れるのは4人まで（4人の部屋は一覧で「満員」と出る。止まったままの人がいれば譲ってもらえることがあるので、選んで試すことはできる）
   - 一覧には、誰かがつながっている部屋だけを、部屋コードと人数で出す（名前は出さない。名前は部屋に入ってから入れるため）（トップを見ている間だけ10秒ごとに読み直す。アプリを切り替えるなどで画面が見えていない間は読み直さず、戻ってきたらすぐ読み直す）
   - 部屋にいる間は、アドレスに部屋コードを付けておく（`/?room=1234`）。読み込み直しても同じ部屋に同じ人として戻る。部屋コードのないアドレス（トップのリンク）で開いたときは、前の部屋には入らずにトップを出す。トップから前にいた部屋を選ぶと、同じ人として戻る
   - 開放したあとの部屋や、まだない部屋の部屋コードで入っても「部屋がない」とはならず、新しい部屋として使う（入った人が最初の1人になる）
3. 部屋に入ったら、誰かが来るのを待たずにすぐゲーム選択になる（1人なら、そのまま一人で遊べる。誰かが入ってきたら、同じ画面のまま一緒に遊べる）。ゲーム選択で部屋にいる人数、遊ぶゲーム（2列にならべ、対応する人数も出す。部屋にいる人数で遊べないゲームは「始める」を押せない）・自分の席・ゲームの開始オプション（いぬねこ将棋では先手、ころころレースではコース）を決める。自分の席は2人のとき（一人で2席のゲームを遊ぶときも）だけ選べる（見出しはゲームごと。いぬねこ将棋は「あなたのチーム」、リバーシは「あなたの色」。ランダムも可）。席が3つ以上のとき（3人以上や、CPU を入れて3席以上）は、始めるときにランダムで決まる（人も CPU も、どの席にもなりうる）。自分の席を選べないときは、前に選んだ席は使わない。一人で2席のゲームを遊ぶときは「空いている席には CPU が入ります」と出る。席の数を選べるゲーム（はこ取り）では、「CPU」の欄で入れる CPU の数を選ぶ。どの端末から選んでもみんなの画面に反映され、誰かが「始める」を押すと、そのとき部屋にいる全員でゲームが始まる（1人でも始められる）。ランダムはシードから決めるので全端末で同じ結果になる
   - 名前と色は、部屋に入ってから、ゲーム選択の「あなたの名前」「あなたの色」で入れる・えらぶ（トップでは入れない。招待リンクから入った人も同じ画面で入れられる）。ゲーム選択の間は何度でも変えられ、ゲーム中は変えない。入れた名前とえらんだ色はブラウザに残し、次に部屋に入ったときも使う
   - 名前：入れなくてよい。6文字まで。入れていない人は、部屋の中の番号の順に「豆柴」「こねこ」「パンダ」「きつね」と呼ぶ。中継役が集めてみんなに知らせ、ゲーム選択に部屋にいる人の名前（と色の丸）を並べる。「〇〇が部屋を出ました」「〇〇の再接続を待っています」の〇〇もこの名前
   - 色：オレンジ・あお・ピンク・みどり・むらさき・みずいろ・あか・ちゃいろの8色から1つ。同じ部屋で同じ色は使えない（ほかの人が使っている色はえらべず、その人の名前の1文字めが出る）。はじめは前にえらんだ色、なければ・使われていれば、空いている色のうち最初のもの。色は中継役が決めてみんなに知らせる（名前と同じ `name`・`roster` メッセージ。2人がほぼ同時に同じ色をえらんだら、あとから届いた人は空いている色になる。中継役が変わってつなぎ直している間も、部屋にいる人の色はほかの人がえらべず、部屋を出た人の色はすぐ空く。中継役が決めた色を自分のほしい色にするので、つなぎ直しで人の色が入れかわることはない）
   - ゲームを始めるときに、席ごとの色をゲームに記録する（`Match.colors`）。人の席はその人の色、CPU の席はだれも使っていない色。ゲームの画面では、席の色（`--seat0`〜）をこの色に置きかえるので、どのゲームでも、同じ人はいつも同じ色になる（席がランダムに決まっても色は変わらない）
   - 名前を席の呼び名に使うゲーム（`usesNames`。ころころレース・パーティーゲーム・「2人で対戦」のゲームなど）では、始めるときの名前をゲームに記録し、ゲームの中の呼び名にする。CPU の席の呼び名は、その席の色の名前（「みどり（CPU）」）。このゲームでは自分の席は選ばない
   - ゲームの途中で入ってきた人は「ゲーム中です」と出て、終わってゲーム選択に戻るまで待つ
4. ゲームが終わったら、結果の「もう一度」で同じゲーム・同じ設定のまま、みんなそろって次のゲームを始められる。「もう一度」は、そのゲームに参加した人のうち今部屋にいる人がみんな押したら始まる（押した人のボタンは「待っています 2/3」になり（ボタンの大きさは押す前と同じで、まわりはずれない）、結果に「だれが『もう一度！』を押したか」が出る。途中で入ってきた人や部屋を出た人は待たない。そろったら中継役が始める。1人なら押してすぐ始まる）。次のゲームは、ゲームの画面を作り直して最初の状態から始まる（前のゲームの途中の状態は残らない）。始めるときは、そのとき部屋にいる人で始める（ゲームの途中で入ってきた人も加わり、空いた席は CPU。席の数を選べるゲームでは CPU の数は前のゲームと同じで、人が増えて席が足りないときは CPU を減らす。人数がそのゲームに合わないときは押せない。席の決め方は「始める」と同じ）。「ゲーム選択に戻る」（結果の下か、下のメニュー）ならゲーム選択に戻るので、同じ部屋のままゲーム・自分の席・先手を選び直せる（このとき入ってきた人も加わる）
   - ゲームの途中でも、遊んでいる人なら下のメニューの「ゲーム選択に戻る」（ゲームの途中なら「ゲームをやめる？ はい／続ける」で確かめる）で、勝負をつけずにみんなそろってゲーム選択に戻れる。部屋を作り直さずに別のゲームを選べる。みんなの画面がゲーム選択に切り替わるだけで、「ゲームをやめました」のようなお知らせは出さない
5. 接続情報の交換（シグナリング）のみ Durable Objects 経由で行う。部屋のサーバーは、遊ぶゲームや誰がどの席かを知らない
6. 接続確立後はブラウザ同士が直接通信し、対戦データはサーバーを通らない
7. 誰が「部屋を出る」で部屋を出ても部屋は残り、その人の枠が空く（部屋を作った人が出ても同じ。部屋は閉じない）。ゲーム中なら「〇〇が部屋を出ました」でゲームは終わり、「ゲーム選択に戻る」でゲーム選択に戻る。接続が戻らずゲームが終わったときも同じ。誰もつながっていない状態が60秒続いた部屋は開放する（一覧から消え、部屋コードが空く。読み込み直しや一時的な切断では開放されない）
   - 部屋が4人そろっているときに新しい人が来たら、接続が切れてから60秒以上戻ってこない人の枠を、その人に譲る
   - 開いたままの接続でも、70秒以上 ping（ブラウザが20秒ごとに送る生存確認）が届いていなければ、誰かが部屋に入ってきたときに閉じ、最後に届いた時刻から戻ってこないものとして数える（アプリを裏に回して止まったスマホなど）
   - サーバーの更新などで接続が消え、切れた時刻がわからない人は、次に誰かが部屋に入ってきた時から数える（その枠がいつまでも譲られないままにならないように）

### 2.5 切断と再接続

- 対戦中に接続が切れたら、他の人の画面に「〇〇の再接続を待っています」と表示する（ゲームに参加している誰か1人でもつながっていなければ待つ）
- 切れた側はブラウザに保持した部屋情報（部屋コードと、同じ役割で入り直すための合言葉）を使って自動で再接続を試みる。リロードしても同じ部屋・同じ役割に戻る
- 再接続時は、接続が残っている側が現在の状態全体を送り直して復元する
- 60秒以内に復元できなければ対戦終了とする（残り秒数を表示する）。終了の表示が出たあとでも、誰かが「ゲーム選択に戻る」を押す前に戻ってきたら、そのまま続きから遊べる
- 切れている間にみんながゲーム選択に戻っていたら（「ゲーム選択に戻る」は切れている人には届かない）、戻ってきた人もゲーム選択に移る。前のゲームを送り直して、みんなをそのゲームに引き戻すことはしない。中継役は、自分が抜けたゲーム（ゲーム選択に戻った・次のゲームを始めた）のシードを覚えておき、そのゲームを持って戻ってきた人には「ゲーム選択に戻る」を送る（`hostHelloReply`）。中継役が知らないゲーム（中継役が入れかわった直後など）なら、今までどおり送ってもらって続ける
- 切れた本人の画面には「通信が途切れました。つなぎ直しています…」（部屋にはつながっているが、中継役と直接つながっていないときは「部屋の人とつなぎ直しています…」）と出す。ゲーム選択でも同じ文を出す
- スマホは画面を消したりアプリを切り替えたりすると、通信が切れても「つながったまま」に見えることがあるので、生存確認をする（実装は `src/platform/online/link.ts`）
  - 直接の接続（DataChannel）：4秒ごとに確かめ合い、15秒何も届かなければ切れたとみなす。中継役は申し込み直し、ほかの人は部屋経由で中継役に「つなぎ直して」と頼む
  - 部屋の WebSocket：20秒ごとに確かめ、5秒以内に返事がなければすぐつなぎ直す（返事は部屋のサーバーが自動で返す）
  - 画面に戻ってきたとき・ネットにつながったとき・スリープから戻ったときは、待たずにすぐ確かめる
  - 部屋にいるのに直接つながらないまま15秒たった相手とは、もう一度つなぎ直す
  - 接続情報には申し込みごとの番号を付け、古い申し込みの答えや候補は使わない
- 部屋を出た人の番号は、後から入った人が使うことがある。その番号の人が部屋に戻ってきたら「部屋を出た人」としては扱わない

### 2.6 作らないもの

- ユーザー登録・アカウント機能
- マッチング、人の強さのランキング、観戦機能（ゲームの人気の順（2.8）は出す）
- チート対策（家族対戦のため不要）

### 2.7 共通画面

画面は「トップ」「ゲーム選択」「ゲーム中」の3つ。移るのは隣の画面へ1つずつで、ゲーム中からトップへ直接は行かない（部屋を出るときは、いったんゲーム選択に戻ってから）。

```
トップ  ⇄  ゲーム選択  ⇄  ゲーム中
   「部屋を作る」「部屋に入る」→   「始める」→
   ←「部屋を出る」               ←「ゲーム選択に戻る」
```

「部屋」は、4桁の部屋コードで集まった人たちのこと（画面の名前には使わない）。画面に出す言葉で「部屋」を使うのは、部屋を作る・部屋に入る・部屋を出る（と部屋コード）だけ。ゲーム中も部屋の中にいる

- トップ：「遊んでいる部屋」（今遊んでいる部屋の一覧。部屋コードと人数。選ぶとその部屋に入る）／「部屋を作る」（一人で遊ぶときも部屋を作る）。ゲームの一覧と人気のゲームはトップには出さず、ゲーム選択で出す
- ゲーム選択：部屋に入ったら、まずこの画面。部屋を作った人も、あとから入った人も同じ画面。下のメニューに部屋コードと「部屋を出る」（「部屋を出る？ はい／やめる」で確かめてからトップに戻る）
  - 部屋にいる人数と名前・色（1人のときは「ほかの人は、トップの『遊んでいる部屋』から選んで入れます」も）、招待リンク、「あなたの名前」「あなたの色」、ゲームの種類（えらぶと、その種類のゲームだけがならぶ。自分の画面だけ。だれかが別の種類のゲームをえらんだら、その種類に合わせる。いちばん前に「人気」があり、えらぶと遊ばれた回数の多いゲーム10個が順位と回数つきでならび、そのままえらんで遊べる（まだだれも遊んでいなければ「人気」は出さない。2.8）。「人気」を見ているときは、だれかがえらんだゲームが人気の中にあれば「人気」のまま）、ゲーム（対応する人数）、自分の席（2人か、一人で2席のゲームのとき。「あなたのチーム」「あなたの色」など）、CPU（席の数を選べるゲームのとき）、ゲームの開始オプション
  - 画面の下の欄（いつも出しておき、上のものはその上でスクロールする）：えらんでいるゲームの名前と「始める」、説明、タップで開く遊び方、「設定を見る」（席・CPU・開始オプションがあるとき。押すとその欄までスクロールする）。人数が合わないなど始められないわけもここに出す。ゲームをえらんだら、スクロールしなくても説明を読んでそのまま始められる
  - ゲームの途中で入ってきた人：「ゲーム中です」と出して、終わるまで待つ（この人はゲーム中には入っていない）
- ゲーム中：ゲームモジュールの画面（自分の側が手前になる向き）と、下のメニューに部屋コード・自分の席（「あなたは黒」など）・手番・「ゲーム選択に戻る」。この画面には「部屋を出る」は置かない
  - 「ゲーム選択に戻る」はみんなそろってゲーム選択に戻る。勝負がつく前は「ゲームをやめる？ はい／続ける」で確かめる
  - 手番の表示と降参ボタンはゲーム画面側に置く（基盤は降参を受け取る onResign を渡す）。降参ボタンは自分の欄だけ。勝負がついたあと（相手が降参したときも）や、つながっていなくて操作できない間は出さない。降参のないゲームでは置かない（ころころレース）
  - 結果：勝敗表示（「あなたの勝ち」など）と、その理由・くわしい記録（あれば）、「画面を見る」「もう一度」（同じゲーム・同じ設定で、みんなそろって次のゲームを始める。みんなが押すまで待つ）、その下に小さく「ゲーム選択に戻る」
    - スタンプと「もう一度」は中継役が中継する（`stamp`・`again` メッセージ。送った人は中継役がつなぎ先から決める）。スタンプは決まった番号だけ受け付ける（`cleanStamp`）。「もう一度」はどのゲームのあとか（シード）をつけて送る（`againReady`）
    - 最後の一手が見えるように、勝負がついてから約0.7秒あけて出す。ゲームの画面が動きの途中（`onBusyChange` で伝える。他の人や CPU の動きを順に見せている間など）なら、終わるのを待ってから出す
    - 「画面を見る」で、盤に重ねずに盤の下の細い帯（勝敗・「結果 ›」・「もう一度」。2人以上なら、その下に参加した人ごとの色の丸と名前、「もう一度！」か「まだ」と、小さなスタンプのボタンの列）にする。「もう一度」を押してほかの人を待っているあいだも、スタンプは送れる。ゲーム選択に戻るのは下のメニューから。帯の勝敗をタップすると元に戻る
  - 誰かが部屋を出たり、接続が戻らなかったりしてゲームが終わったとき：「ゲーム終了」とその理由、「ゲーム選択に戻る」
- 部屋コード・再接続用の合言葉・ゲーム（開始オプション・シード・人数・名前・履歴・席・席の色）はブラウザ（localStorage）に保存し、リロードしても続きから遊べる。部屋を出ると消す（自分の名前と色は残す）。使うのはアドレスに同じ部屋コードがあるとき（読み込み直し）と、トップで同じ部屋を選んだときだけ

### 2.8 遊ばれた回数

人気のゲームがわかるように、ゲームが遊ばれた回数を数える。名前など、だれが遊んだかわかるものは送らない。

- 1回のゲームの id は「部屋コード-シード」（`playId`）。同じ id は何度知らせても1回として数える
- 遊んだ回数：「始める」か「もう一度」でゲームを始めた人（「もう一度」は中継役）のブラウザが `POST /api/stats/play`（ゲーム・人の数・CPU の数）で知らせる
- 最後まで遊んだ回数：結果が出たら、部屋の人のブラウザが `POST /api/stats/finish` で知らせる。始めた回数との差が、勝負がつく前にやめた回数
- ゲーム選択の「人気」は `GET /api/stats`（ゲームごとの遊んだ回数・最後まで遊んだ回数。遊ばれた回数の多い順）から出す（部屋に入るたびに読む）
- 知らせられなくても遊ぶのには困らないので、失敗しても画面には何も出さない
- プレビュー（PR ごと）の数は本番と別
- 遊んだあとの評価（「たのしかった？」）は作らない（一度作って、やめた）

## 3. ゲーム

ゲームごとのルール・駒・画面の仕様は、それぞれの仕様書に書く。2〜4人のゲームの多くは、種類ごとの仕様書にまとめている。

| ゲーム | id | 仕様書 |
|---|---|---|
| いぬねこ将棋 | `inuneko` | [games/inuneko.md](games/inuneko.md) |
| リバーシ | `reversi` | [games/reversi.md](games/reversi.md) |
| ころころレース | `tilt` | [games/tilt.md](games/tilt.md) |
| はこ取り | `boxes` | [games/boxes.md](games/boxes.md) |
| ペアさがし | `pairs` | [games/pairs.md](games/pairs.md) |
| わんにゃんすごろく | `sugoroku` | [games/sugoroku.md](games/sugoroku.md) |
| いろぬり陣地 | `paint` | [games/paint.md](games/paint.md) |
| つなげて4 | `connect` | [games/connect.md](games/connect.md) |
| カードだし | `cards` | [games/cards.md](games/cards.md) |
| サイコロ役づくり | `yacht` | [games/yacht.md](games/yacht.md) |
| れんだきょうそう | `renda` | [games/action.md#renda](games/action.md#renda) |
| ぴったり10びょう | `stopwatch` | [games/action.md#stopwatch](games/action.md#stopwatch) |
| もぐらたたき | `mole` | [games/action.md#mole](games/action.md#mole) |
| じゅんばんタッチ | `order` | [games/brain.md#order](games/brain.md#order) |
| けいさんバトル | `calc` | [games/brain.md#calc](games/brain.md#calc) |
| いろことば | `stroop` | [games/brain.md#stroop](games/brain.md#stroop) |
| おぼえてならべ | `simon` | [games/brain.md#simon](games/brain.md#simon) |
| じゃんけんバトル | `rps` | [games/mind.md#rps](games/mind.md#rps) |
| まんなか当て | `average` | [games/mind.md#average](games/mind.md#average) |
| ひとりだけの数 | `unique` | [games/mind.md#unique](games/mind.md#unique) |
| おかしの山とり | `nim` | [games/board.md#nim](games/board.md#nim) |
| たねまきリング | `mancala` | [games/board.md#mancala](games/board.md#mancala) |
| ふりつづけ | `pig` | [games/dice.md#pig](games/dice.md#pig) |
| ふたしめ | `shutbox` | [games/dice.md#shutbox](games/dice.md#shutbox) |
| ジョーカーのこし | `oldmaid` | [games/cards-party.md#oldmaid](games/cards-party.md#oldmaid) |
| あつめてカード | `gofish` | [games/cards-party.md#gofish](games/cards-party.md#gofish) |
| トリックとり | `tricks` | [games/cards-party.md#tricks](games/cards-party.md#tricks) |
| ならべてカード | `sevens` | [games/cards-party.md#sevens](games/cards-party.md#sevens) |
| かいだん出し | `climb` | [games/cards-party.md#climb](games/cards-party.md#climb) |
| カードゴルフ | `cardgolf` | [games/cards-party.md#cardgolf](games/cards-party.md#cardgolf) |
| たしざん取り | `sumcapture` | [games/cards-party.md#sumcapture](games/cards-party.md#sumcapture) |
| うそっこ出し | `cheat` | [games/cards-party.md#cheat](games/cards-party.md#cheat) |
| へびのじんち | `snake` | [games/board.md#snake](games/board.md#snake) |
| かこみどり | `surround` | [games/board.md#surround](games/board.md#surround) |
| じらいさがし | `mines` | [games/board.md#mines](games/board.md#mines) |
| となりとり | `neighbors` | [games/board.md#neighbors](games/board.md#neighbors) |
| ぴょんぴょんおひっこし | `halma` | [games/board.md#halma](games/board.md#halma) |
| おしだしずもう | `pushout` | [games/board.md#pushout](games/board.md#pushout) |
| かさねて陣取り | `stacks` | [games/board.md#stacks](games/board.md#stacks) |
| ふねさがし | `battleship` | [games/board.md#battleship](games/board.md#battleship) |
| かべおきレース | `walls` | [games/board.md#walls](games/board.md#walls) |
| サイコロ合戦 | `dicewar` | [games/dice.md#dicewar](games/dice.md#dicewar) |
| はやおし | `hayaoshi` | [games/action.md#hayaoshi](games/action.md#hayaoshi) |
| まとあて | `darts` | [games/action.md#darts](games/action.md#darts) |
| だるまさんがころんだ | `daruma` | [games/action.md#daruma](games/action.md#daruma) |
| フルーツキャッチ | `fruit` | [games/action.md#fruit](games/action.md#fruit) |
| ジャンプでよけて | `runner` | [games/action.md#runner](games/action.md#runner) |
| ブロックくずし | `breakout` | [games/action.md#breakout](games/action.md#breakout) |
| えあわせかるた | `karuta` | [games/action.md#karuta](games/action.md#karuta) |
| なかまはずれ | `odd` | [games/brain.md#odd](games/brain.md#odd) |
| かぞえてみよう | `count` | [games/brain.md#count](games/brain.md#count) |
| どのカップ？ | `shell` | [games/brain.md#shell](games/brain.md#shell) |
| めいろきょうそう | `maze` | [games/brain.md#maze](games/brain.md#maze) |
| ライトけし | `lights` | [games/brain.md#lights](games/brain.md#lights) |
| とくちょうならべ | `quarto` | [games/board.md#quarto](games/board.md#quarto) |
| こおりわり | `ice` | [games/board.md#ice](games/board.md#ice) |
| ゆきがっせん | `artillery` | [games/board.md#artillery](games/board.md#artillery) |
| いきおいレース | `vector` | [games/board.md#vector](games/board.md#vector) |
| とおせんぼ | `domino` | [games/board.md#domino](games/board.md#domino) |
| おうまさんよそう | `horses` | [games/dice.md#horses](games/dice.md#horses) |
| なかよし？ひとりじめ？ | `trust` | [games/mind.md#trust](games/mind.md#trust) |
| えらんでビンゴ | `bingo` | [games/mind.md#bingo](games/mind.md#bingo) |
| いろあてコード | `code` | [games/brain.md#code](games/brain.md#code) |
| ならべかえことば | `anagram` | [games/words.md#anagram](games/words.md#anagram) |
| ことばさがし | `wordsearch` | [games/words.md#wordsearch](games/words.md#wordsearch) |
| ことばあて | `hangman` | [games/words.md#hangman](games/words.md#hangman) |
| ふくわらい | `fukuwarai` | [games/words.md#fukuwarai](games/words.md#fukuwarai) |
| つみあげタワー | `tower` | [games/action.md#tower](games/action.md#tower) |
| リズムタップ | `rhythm` | [games/action.md#rhythm](games/action.md#rhythm) |
| きんぎょすくい | `kingyo` | [games/action.md#kingyo](games/action.md#kingyo) |
| スライドパズル | `slide` | [games/brain.md#slide](games/brain.md#slide) |
| おとあてクイズ | `tone` | [games/brain.md#tone](games/brain.md#tone) |
| てんびんパズル | `balance` | [games/brain.md#balance](games/brain.md#balance) |
| ピラミッドけし | `pyramid` | [games/cards-party.md#pyramid](games/cards-party.md#pyramid) |
| まわしどり | `draft` | [games/cards-party.md#draft](games/cards-party.md#draft) |
| せりおとし | `auction` | [games/cards-party.md#auction](games/cards-party.md#auction) |
| かぶかぶマーケット | `stock` | [games/dice.md#stock](games/dice.md#stock) |
| ふってかく | `rollwrite` | [games/dice.md#rollwrite](games/dice.md#rollwrite) |
| ききゅうレース | `balloonrace` | [games/mind.md#balloonrace](games/mind.md#balloonrace) |
| おしごとえらび | `workers` | [games/mind.md#workers](games/mind.md#workers) |
| れんさばくはつ | `chain` | [games/board.md#chain](games/board.md#chain) |
| かどつなぎ | `corners` | [games/board.md#corners](games/board.md#corners) |
| にわづくり | `garden` | [games/board.md#garden](games/board.md#garden) |
| いろあつめ | `colors` | [games/cards-party.md#colors](games/cards-party.md#colors) |
| そろえて出し | `rummy` | [games/cards-party.md#rummy](games/cards-party.md#rummy) |
| あみだづくり | `amida` | [games/mind.md#amida](games/mind.md#amida) |
| ボウリング | `bowling` | [games/action.md#bowling](games/action.md#bowling) |
| プログラムロボ | `robot` | [games/brain.md#robot](games/brain.md#robot) |
| かぶせて三目 | `kabuse` | [games/duo.md#kabuse](games/duo.md#kabuse) |
| はさみしょうぎ | `hasami` | [games/duo.md#hasami](games/duo.md#hasami) |
| チェッカー | `checkers` | [games/duo.md#checkers](games/duo.md#checkers) |
| ならべてとる | `mill` | [games/duo.md#mill](games/duo.md#mill) |
| どうぶつ大将 | `jungle` | [games/duo.md#jungle](games/duo.md#jungle) |
| つなぎばし | `hex` | [games/duo.md#hex](games/duo.md#hex) |
| とっぱレース | `breakthrough` | [games/duo.md#breakthrough](games/duo.md#breakthrough) |
| おおかみとひつじ | `wolf` | [games/duo.md#wolf](games/duo.md#wolf) |
| スーパーまるばつ | `ultimate` | [games/duo.md#ultimate](games/duo.md#ultimate) |
| かずあてバトル | `numbers` | [games/duo.md#numbers](games/duo.md#numbers) |
| はたとり | `flags` | [games/duo.md#flags](games/duo.md#flags) |
| にせものアーティスト | `fakeartist` | [games/words.md#fakeartist](games/words.md#fakeartist) |
