import { SHIRITORI_WORDS } from "../../platform/kit/words";
import { JA_WORDS } from "./ja-words";

/**
 * 言葉なぞりで使う言葉。ひらがな（日本語）・アルファベット（英語）・漢字（中国語）。
 * 英語と中国語は「言葉:日本語訳」で書く
 */
export type Lang = "ja" | "en" | "zh";
export const LANGS: readonly Lang[] = ["ja", "en", "zh"];
export const LANG_NAMES: Record<Lang, string> = { ja: "ひらがな", en: "英語", zh: "中国語" };

const pairs = (text: string): [string, string][] =>
  text
    .trim()
    .split(/\s+/)
    .map((p) => p.split(":") as [string, string]);

const EN = pairs(`
cat:ねこ dog:いぬ cow:牛 pig:ぶた hen:めんどり fox:キツネ bear:クマ lion:ライオン tiger:トラ wolf:オオカミ deer:シカ duck:アヒル
frog:カエル fish:魚 bird:鳥 owl:フクロウ bee:ハチ ant:アリ bat:コウモリ rat:ネズミ mouse:ネズミ horse:馬 sheep:ヒツジ goat:ヤギ
camel:ラクダ zebra:シマウマ panda:パンダ koala:コアラ monkey:サル rabbit:ウサギ snake:ヘビ whale:クジラ shark:サメ crab:カニ
seal:アザラシ eagle:ワシ crow:カラス swan:白鳥 snail:カタツムリ turtle:カメ spider:クモ worm:ミミズ
apple:りんご egg:たまご milk:牛乳 rice:ご飯 bread:パン cake:ケーキ tea:お茶 jam:ジャム pie:パイ bean:豆 corn:トウモロコシ
meat:肉 soup:スープ salt:塩 sugar:砂糖 honey:はちみつ lemon:レモン melon:メロン peach:もも grape:ぶどう pear:なし plum:すもも
banana:バナナ orange:オレンジ cherry:さくらんぼ onion:タマネギ potato:ジャガイモ tomato:トマト carrot:ニンジン butter:バター
cheese:チーズ candy:あめ cookie:クッキー juice:ジュース pizza:ピザ nut:木の実 ham:ハム oil:油 ice:氷 water:水
arm:腕 leg:脚 hand:手 foot:足 head:頭 face:顔 eye:目 ear:耳 nose:鼻 lip:くちびる mouth:口 hair:髪 neck:首 back:背中 toe:足の指
knee:ひざ tooth:歯 heart:心臓
hat:ぼうし cap:キャップ bag:かばん box:箱 cup:カップ pen:ペン map:地図 key:かぎ bed:ベッド desk:机 chair:いす door:ドア book:本
ball:ボール kite:たこ（凧） bell:ベル clock:時計 lamp:ランプ coat:コート shoe:くつ sock:くつ下 ring:指輪 toy:おもちゃ doll:人形
drum:たいこ piano:ピアノ phone:電話 table:テーブル spoon:スプーン fork:フォーク knife:ナイフ dish:お皿 pot:なべ bottle:びん
glass:コップ paper:紙 card:カード gift:プレゼント letter:手紙 photo:写真 camera:カメラ window:窓 house:家 home:家 room:部屋
wall:かべ roof:屋根 bath:おふろ soap:せっけん towel:タオル brush:ブラシ comb:くし
car:車 bus:バス bike:自転車 boat:ボート ship:船 train:電車 plane:飛行機 taxi:タクシー truck:トラック rocket:ロケット
sun:太陽 moon:月 star:星 sky:空 sea:海 rain:雨 snow:雪 wind:風 tree:木 leaf:葉っぱ rose:バラ lake:湖 river:川 hill:丘 rock:岩
sand:砂 stone:石 cloud:雲 fire:火 earth:地球 land:陸 grass:草 flower:花 forest:森 island:島 storm:嵐 wave:波 mud:どろ
red:赤 blue:青 pink:ピンク green:緑 white:白 black:黒 gold:金 brown:茶色 gray:灰色
one:1 two:2 three:3 four:4 five:5 six:6 seven:7 eight:8 nine:9 ten:10
run:走る walk:歩く jump:跳ぶ swim:泳ぐ sing:歌う read:読む eat:食べる sit:座る cry:泣く fly:飛ぶ play:遊ぶ sleep:寝る
cook:料理する draw:描く talk:話す see:見る make:作る open:開ける stop:止まる help:助ける love:愛する like:好き
big:大きい small:小さい hot:暑い cold:冷たい new:新しい old:古い good:よい bad:悪い fast:速い slow:遅い tall:背が高い long:長い
short:短い happy:うれしい sad:悲しい cute:かわいい funny:おもしろい warm:あたたかい dark:暗い kind:やさしい
day:日 night:夜 week:週 year:年 time:時間 today:今日 baby:赤ちゃん boy:男の子 girl:女の子 man:男の人 king:王様 queen:女王
mom:お母さん dad:お父さん friend:友だち family:家族 name:名前 school:学校 park:公園 shop:店 zoo:動物園 farm:農場 game:ゲーム
song:歌 music:音楽 art:美術 word:言葉 city:都市 town:町 road:道 bridge:橋 garden:庭
lamb:子ヒツジ puppy:子犬 kitten:子ねこ chick:ひよこ pony:子馬 hippo:カバ gorilla:ゴリラ parrot:オウム dolphin:イルカ octopus:タコ
squid:イカ jelly:ゼリー lizard:トカゲ beetle:カブトムシ insect:昆虫 animal:動物 pet:ペット tail:しっぽ wing:つばさ horn:角 nest:巣
food:食べ物 lunch:昼ご飯 dinner:夕ご飯 snack:おやつ salad:サラダ steak:ステーキ curry:カレー noodle:めん sushi:すし bacon:ベーコン
sauce:ソース pepper:コショウ peanut:ピーナッツ grapes:ぶどう kiwi:キウイ mango:マンゴー coffee:コーヒー cola:コーラ donut:ドーナツ
chips:ポテトチップス jelly:ゼリー toast:トースト
body:体 finger:指 thumb:親指 elbow:ひじ chin:あご cheek:ほお skin:はだ bone:骨 blood:血 brain:脳 voice:声 smile:えがお
clothes:服 shirt:シャツ pants:ズボン skirt:スカート dress:ドレス jacket:ジャケット boots:ブーツ scarf:マフラー glove:手ぶくろ
button:ボタン pocket:ポケット watch:うで時計 umbrella:かさ wallet:さいふ money:お金 coin:コイン
pencil:えんぴつ eraser:消しゴム ruler:じょうぎ notebook:ノート crayon:クレヨン paint:絵の具 glue:のり tape:テープ
class:クラス lesson:授業 test:テスト homework:宿題 answer:答え question:質問 idea:考え story:物語 page:ページ
math:算数 science:理科 english:英語 history:歴史 club:クラブ team:チーム teacher:先生 student:生徒 doctor:医者 nurse:看護師
cook:料理人 farmer:農家 police:警察 pilot:パイロット singer:歌手 artist:画家 baker:パン屋さん
sofa:ソファ shelf:たな mirror:かがみ pillow:まくら blanket:もうふ stairs:階段 floor:ゆか garage:ガレージ fence:さく gate:門
radio:ラジオ robot:ロボット computer:コンピューター video:ビデオ movie:映画 picture:絵 poster:ポスター
station:駅 airport:空港 hospital:病院 library:図書館 museum:博物館 bank:銀行 market:市場 store:店 hotel:ホテル church:教会
temple:お寺 castle:城 tower:塔 street:通り corner:角 map:地図 country:国 world:世界 japan:日本
beach:浜辺 ocean:海 desert:さばく jungle:ジャングル cave:どうくつ valley:谷 pond:池 field:野原 plant:植物 seed:種 root:根
sunny:晴れ rainy:雨ふり cloudy:くもり windy:風が強い snowy:雪ふり spring:春 summer:夏 autumn:秋 fall:秋 winter:冬
morning:朝 noon:正午 evening:夕方 month:月 hour:1時間 minute:分 second:秒 date:日付 birthday:誕生日 party:パーティー
sport:スポーツ soccer:サッカー tennis:テニス golf:ゴルフ ski:スキー skate:スケート race:競走 goal:ゴール win:勝つ lose:負ける
dance:おどる smile:ほほえむ laugh:笑う wash:洗う clean:きれいにする drink:飲む write:書く listen:聞く speak:話す look:見る
climb:登る throw:投げる catch:つかまえる kick:ける push:押す pull:引く carry:運ぶ build:建てる grow:育つ plant:植える
come:来る give:あげる take:取る find:見つける keep:持っておく think:考える know:知る learn:学ぶ study:勉強する teach:教える
buy:買う sell:売る pay:はらう send:送る call:呼ぶ meet:会う visit:たずねる wait:待つ start:始める finish:終える
close:閉める turn:回る move:動く ride:乗る drive:運転する sail:ほを上げて進む dream:夢 hope:希望 wish:願い
nice:すてき great:すごい pretty:きれい ugly:みにくい young:若い rich:お金持ち poor:まずしい busy:いそがしい free:ひまな
easy:かんたん hard:むずかしい quiet:静か loud:うるさい clean:清潔な dirty:よごれた full:いっぱい empty:からっぽ heavy:重い
light:軽い strong:強い weak:弱い sweet:あまい sour:すっぱい bitter:にがい spicy:からい soft:やわらかい round:丸い
angry:おこった sleepy:ねむい hungry:おなかがすいた thirsty:のどがかわいた tired:つかれた sick:病気の
yellow:黄色 purple:むらさき silver:銀色 color:色 circle:円 square:四角 line:線 shape:形
right:右 left:左 up:上 down:下 top:上 inside:中 near:近い far:遠い here:ここ there:そこ
mother:母 father:父 sister:姉妹 brother:兄弟 aunt:おば uncle:おじ cousin:いとこ child:子ども people:人々 woman:女の人 lady:女の人
prince:王子 princess:王女 ghost:おばけ monster:かいじゅう dragon:りゅう magic:まほう hero:ヒーロー
`);

const ZH = pairs(`
熊猫:パンダ 老虎:トラ 狮子:ライオン 大象:ゾウ 猴子:サル 兔子:ウサギ 小狗:子犬 小猫:子ねこ 金鱼:金魚 乌龟:カメ 蝴蝶:チョウ
蜜蜂:ミツバチ 长颈鹿:キリン 企鹅:ペンギン 狐狸:キツネ 老鼠:ネズミ 小鸟:小鳥 熊:クマ
鸡蛋:たまご 牛奶:牛乳 米饭:ご飯 面包:パン 面条:めん 饺子:ギョーザ 包子:肉まん 苹果:りんご 香蕉:バナナ 西瓜:すいか 葡萄:ぶどう
草莓:いちご 橘子:みかん 蛋糕:ケーキ 果汁:ジュース 绿茶:緑茶 红茶:紅茶 咖啡:コーヒー 巧克力:チョコレート 冰淇淋:アイスクリーム
白菜:白菜 土豆:ジャガイモ 西红柿:トマト 胡萝卜:ニンジン 好吃:おいしい
太阳:太陽 月亮:月 星星:星 天空:空 白云:白い雲 下雨:雨が降る 下雪:雪が降る 大海:海 高山:高い山 花朵:花 大树:大きな木
树叶:木の葉 森林:森 春天:春 夏天:夏 秋天:秋 冬天:冬 天气:天気 风车:風車 山水:山と川の景色 火山:火山 雨天:雨の日
爸爸:お父さん 妈妈:お母さん 哥哥:お兄さん 姐姐:お姉さん 弟弟:弟 妹妹:妹 爷爷:おじいさん 奶奶:おばあさん 朋友:友だち
老师:先生 学生:学生 学校:学校 医生:お医者さん 家人:家族 大人:大人 小孩:子ども 大家:みんな 公园:公園 商店:店 医院:病院
中国:中国 日本:日本 北京:北京 上海:上海 东京:東京 中文:中国語 日文:日本語 英文:英語
电话:電話 电视:テレビ 电脑:パソコン 手机:スマホ 汽车:車 火车:汽車 飞机:飛行機 自行车:自転車 书包:ランドセル 铅笔:えんぴつ
本子:ノート 桌子:机 椅子:いす 门口:入口 窗户:窓 杯子:コップ 雨伞:かさ 帽子:ぼうし 衣服:服 鞋子:くつ 眼镜:めがね
钥匙:かぎ 礼物:プレゼント 大门:正門
眼睛:目 耳朵:耳 鼻子:鼻 嘴巴:口 头发:髪 手指:指 大手:大きな手 小手:小さな手
你好:こんにちは 谢谢:ありがとう 再见:さようなら 喜欢:好き 高兴:うれしい 可爱:かわいい 大小:大きさ 上下:上と下 左右:左と右
开心:楽しい 唱歌:歌を歌う 跳舞:おどる 游泳:泳ぐ 睡觉:寝る 吃饭:ご飯を食べる 喝水:水を飲む 看书:本を読む 写字:字を書く
画画:絵をかく 跑步:走る 上学:学校へ行く 回家:家に帰る 上车:車に乗る 下车:車を降りる 开门:ドアを開ける 关门:ドアを閉める
今天:今日 明天:明日 昨天:昨日 早上:朝 晚上:夜 中午:昼 时间:時間 新年:新年 生日:誕生日 一天:1日 天天:毎日
红色:赤 白色:白 黑色:黒 蓝色:青 绿色:緑 黄色:黄色 红花:赤い花 白天:昼間 一二三:1・2・3
`);

export interface Dict {
  /** 言葉（盤の文字と同じ書き方。英語は大文字） */
  words: string[];
  /** 日本語訳（日本語のときは空） */
  meaning: Map<string, string>;
  /** 一番短い・長い言葉の文字の数 */
  min: number;
  max: number;
}
function dictOf(list: [string, string][], min: number, max: number): Dict {
  const ok = list.filter(([w]) => [...w].length >= min && [...w].length <= max);
  return { words: [...new Set(ok.map(([w]) => w))], meaning: new Map(ok), min, max };
}
export const DICTS: Record<Lang, Dict> = {
  ja: dictOf([...SHIRITORI_WORDS, ...JA_WORDS.trim().split(/\s+/)].map((w) => [w, ""]), 2, 8),
  en: dictOf(EN.map(([w, m]) => [w.toUpperCase(), m]), 3, 8),
  zh: dictOf(ZH, 2, 4),
};
export const langOf = (x: unknown): Lang => (LANGS.includes(x as Lang) ? (x as Lang) : "ja");
