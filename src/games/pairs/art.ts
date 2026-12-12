/** ペア探しのカードの絵（オリジナル）。家族のキャラクター3つと、ここで描いた9つ */
import { CHARACTER_ICONS } from "../../characters";
import apple from "./art/apple.svg?url";
import bone from "./art/bone.svg?url";
import cloud from "./art/cloud.svg?url";
import fish from "./art/fish.svg?url";
import flower from "./art/flower.svg?url";
import heart from "./art/heart.svg?url";
import moon from "./art/moon.svg?url";
import mushroom from "./art/mushroom.svg?url";
import star from "./art/star.svg?url";

/** 絵の番号 → 絵と名前（engine の cards の値が番号） */
export const FACES: { src: string; name: string }[] = [
  { src: CHARACTER_ICONS.mugio, name: "たれ耳のいぬ" },
  { src: CHARACTER_ICONS.mameshiba, name: "立ち耳のいぬ" },
  { src: CHARACTER_ICONS.munchkin, name: "ねこ" },
  { src: bone, name: "ほね" },
  { src: fish, name: "さかな" },
  { src: star, name: "星" },
  { src: heart, name: "ハート" },
  { src: moon, name: "おつきさま" },
  { src: flower, name: "おはな" },
  { src: mushroom, name: "きのこ" },
  { src: cloud, name: "くも" },
  { src: apple, name: "りんご" },
];
