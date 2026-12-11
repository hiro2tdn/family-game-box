/**
 * スタンプの絵（家族のキャラクターに、言葉に合わせた表情や小物をつけたオリジナルの SVG）。
 * スタンプごとに別の絵にする。むぎおは顔を変えず、周りに小物を足すだけ。
 * このフォルダ直下はゲームのあと（結果）、`start/` はゲームの前（ゲームのページ）のスタンプ
 */
import fun from "./fun.svg?url";
import congrats from "./congrats.svg?url";
import frustrated from "./frustrated.svg?url";
import again from "./again.svg?url";
import next from "./next.svg?url";
import bye from "./bye.svg?url";
import hello from "./start/hello.svg?url";
import rival from "./start/rival.svg?url";
import wait from "./start/wait.svg?url";
import letsplay from "./start/letsplay.svg?url";
import nice from "./start/nice.svg?url";
import cheer from "./start/cheer.svg?url";

export const STAMP_ICONS = { fun, congrats, frustrated, again, next, bye, hello, rival, wait, letsplay, nice, cheer } as const;
