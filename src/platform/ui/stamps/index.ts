/**
 * スタンプの絵（家族のキャラクターに、言葉に合わせた表情や小物をつけたオリジナルの SVG）。
 * スタンプごとに別の絵にする。むぎおは顔を変えず、周りに小物を足すだけ。
 */
import fun from "./fun.svg?url";
import congrats from "./congrats.svg?url";
import frustrated from "./frustrated.svg?url";
import again from "./again.svg?url";
import next from "./next.svg?url";
import bye from "./bye.svg?url";

export const STAMP_ICONS = { fun, congrats, frustrated, again, next, bye } as const;
