import { SHIRITORI_WORDS } from "../../platform/kit/words";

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
  ja: dictOf(SHIRITORI_WORDS.map((w) => [w, ""]), 2, 6),
  en: dictOf(EN.map(([w, m]) => [w.toUpperCase(), m]), 3, 6),
  zh: dictOf(ZH, 2, 4),
};
export const langOf = (x: unknown): Lang => (LANGS.includes(x as Lang) ? (x as Lang) : "ja");
