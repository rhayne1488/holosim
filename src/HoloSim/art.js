// Official talent art, loaded straight from hololive's official site when shown (nothing is downloaded
// into this repo, same as the One Piece wiki pictures). Paths come from hololive.hololivepro.com/en/talents
// (list thumbnails) and each talent's page (the image marked 全身画像, "full-body image"), Dec 2026.
import { BOXES } from "./boxes.js";
import { OUTFITS } from "./outfits.js";
const BASE = "https://hololive.hololivepro.com/wp-content/uploads/";
// name -> [square portrait, full-body sprite]
const ART = {
  "Tokino Sora": ["2020/06/Tokino-Sora_list_thumb.png", "2020/06/Tokino-Sora_pr-img_01.webp"],
  "Roboco": ["2020/06/Robocosan_list_thumb.png", "2020/06/Robocosan_pr-img_01.webp"],
  "Aki Rosenthal": ["2020/06/Aki-Rosenthal_list_thumb.png", "2020/06/Aki-Rosenthal_pr-img_01.webp"],
  "Akai Haato": ["2020/06/Akai-Haato_list_thumb.png", "2020/06/Akai-Haato_pr-img_01.webp"],
  "Shirakami Fubuki": ["2020/06/Shirakami-Fubuki_list_thumb.png", "2020/06/Shirakami-Fubuki_pr-img_01.webp"],
  "Natsuiro Matsuri": ["2020/06/Natsuiro-Matsuri_list_thumb.png", "2020/06/Natsuiro-Matsuri_pr-img_01.webp"],
  "Nakiri Ayame": ["2020/06/Nakiri-Ayame_list_thumb.png", "2020/06/Nakiri-Ayame_pr-img_01.webp"],
  "Yuzuki Choco": ["2020/06/Yuzuki-Choco_list_thumb.png", "2020/06/Yuzuki-Choco_pr-img_01.webp"],
  "Oozora Subaru": ["2020/06/Oozora-Subaru_list_thumb.png", "2020/06/Oozora-Subaru_pr-img_01.webp"],
  "AZKi": ["2020/06/AZKi_list_thumb.png", "2020/06/AZKi_pr-img_01.webp"],
  "Ookami Mio": ["2020/06/Ookami-Mio_thumb.png", "2020/06/Ookami-Mio_pr-img_01.webp"],
  "Sakura Miko": ["2020/06/Sakura-Miko_talent_list_thumb.png", "2020/06/Sakura-Miko_pr-img_01.webp"],
  "Nekomata Okayu": ["2020/06/Nekomata-Okayu_list_thumb.png", "2020/06/Nekomata-Okayu_pr-img_01.png"],
  "Inugami Korone": ["2020/06/Inugami-Korone_talent_list_thumb.png", "2020/06/Inugami-Korone_pr-img_01.png"],
  "Hoshimachi Suisei": ["2020/06/Hoshimachi-Suisei_list_thumb.png", "2020/06/Hoshimachi-Suisei_pr-img_01.png"],
  "Usada Pekora": ["2020/06/Usada-Pekora_list_thumb.png", "2020/06/Usada-Pekora_pr-img_01.webp"],
  "Shiranui Flare": ["2020/06/Shiranui-Flare_list_thumb.png", "2020/06/Shiranui-Flare_pr-img_01.png"],
  "Shirogane Noel": ["2020/06/Shirogane-Noel_list_thumb.png", "2020/06/Shirogane-Noel_pr-img_01.webp"],
  "Houshou Marine": ["2020/06/Houshou-Marine_list_thumb.png", "2020/06/Houshou-Marine_pr-img_01.webp"],
  "Tsunomaki Watame": ["2020/06/Tsunomaki-Watame_talent_list_thumb.png", "2020/06/Tsunomaki-Watame_pr-img_01.webp"],
  "Tokoyami Towa": ["2020/06/Tokoyami-Towa_list_thumb.png", "2020/06/Tokoyami-Towa_pr-img_01.webp"],
  "Himemori Luna": ["2020/06/Himemori-Luna_list_thumb.png", "2020/06/Himemori-Luna_pr-img_01.webp"],
  "Yukihana Lamy": ["2020/06/Yukihana-Lamy_list_thumb.png", "2020/06/Yukihana-Lamy_pr-img_01.webp"],
  "Momosuzu Nene": ["2020/06/Momosuzu-Nene_talent_list_thumb.png", "2020/06/Momosuzu-Nene_pr-img_01.webp"],
  "Shishiro Botan": ["2020/07/Shishiro-Botan_list_thumb.png", "2020/07/Shishiro-Botan_pr-img_01.webp"],
  "Omaru Polka": ["2020/07/Omaru-Polka_list_thumb.png", "2020/07/Omaru-Polka_pr-img_01.webp"],
  "La+ Darknesss": ["2020/07/La-Darknesss_list_thumb.png", "2020/07/La-Darknesss_pr-img_01.webp"],
  "Takane Lui": ["2020/07/Takane-Lui_list_thumb.png", "2020/07/Takane-Lui_pr-img_01.webp"],
  "Hakui Koyori": ["2020/07/Hakui-Koyori_list_thumb.png", "2020/07/Hakui-Koyori_pr-img_01.webp"],
  "Kazama Iroha": ["2020/07/Kazama-Iroha_talent_list_thumb.png", "2020/07/Kazama-Iroha_pr-img_01.png"],
  "Ayunda Risu": ["2020/07/Ayunda-Risu_list_thumb.png", "2020/07/Ayunda-Risu_pr-img_01.webp"],
  "Moona Hoshinova": ["2020/07/Moona-Hoshinova_list_thumb.png", "2020/07/Moona-Hoshinova_pr-img_01.webp"],
  "Airani Iofifteen": ["2020/07/Airani-Iofifteen_list_thumb.png", "2020/07/Airani-Iofifteen_pr-img_01.webp"],
  "Kureiji Ollie": ["2020/07/Kureiji-Ollie_list_thumb.png", "2020/07/Kureiji-Ollie_pr-img_01.png"],
  "Anya Melfissa": ["2020/07/Anya-Melfissa_list_thumb.png", "2020/07/Anya-Melfissa_pr-img_01.png"],
  "Pavolia Reine": ["2020/07/Pavolia-Reine_list_thumb.png", "2020/07/Pavolia-Reine_pr-img_01.png"],
  "Vestia Zeta": ["2020/07/Vestia-Zeta_list_thumb.png", "2020/07/Vestia-Zeta_pr-img_01.webp"],
  "Kaela Kovalskia": ["2020/07/Kaela-Kovalskia_list_thumb.png", "2020/07/Kaela-Kovalskia_pr-img_01.webp"],
  "Kobo Kanaeru": ["2020/07/Kobo-Kanaeru_list_thumb.png", "2020/07/Kobo-Kanaeru_pr-img_01.webp"],
  "Mori Calliope": ["2020/07/Mori-Calliope_list_thumb.png", "2020/07/Mori-Calliope_pr-img_01.webp"],
  "Takanashi Kiara": ["2020/07/Takanashi-Kiara_list_thumb.png", "2020/07/Takanashi-Kiara_pr-img_01.webp"],
  "Ninomae Ina'nis": ["2020/07/Ninomae-Inanis_list_thumb.png", "2020/07/Ninomae-Inanis_pr-img_01.webp"],
  "IRyS": ["2020/07/IRyS_list_thumb.png", "2020/07/IRyS_pr-img_01.webp"],
  "Ouro Kronii": ["2020/07/Ouro-Kronii_list_thumb.png", "2020/07/Ouro-Kronii_pr-img_01.webp"],
  "Hakos Baelz": ["2020/07/Hakos-Baelz_list_thumb.png", "2020/07/Hakos-Baelz_pr-img_01.webp"],
  "Shiori Novella": ["2021/07/Shiori-Novella_list_thumb.png", "2021/07/Shiori-Novella_pr-img_01.webp"],
  "Koseki Bijou": ["2021/07/Koseki-Bijou_list_thumb.png", "2021/07/Koseki-Bijou_pr-img_01.webp"],
  "Nerissa Ravencroft": ["2021/07/Nerissa-Ravencroft_list_thumb.png", "2021/07/Nerissa-Ravencroft_pr-img_01.webp"],
  "Fuwawa Abyssgard": ["2021/07/Fuwawa-Abyssgard_list_thumb.png", "2021/07/Fuwawa-Abyssgard_pr-img_01.webp"],
  "Mococo Abyssgard": ["2021/07/Mococo-Abyssgard_list_thumb.png", "2021/07/Mococo-Abyssgard_pr-img_01.webp"],
  "Elizabeth Rose Bloodflame": ["2023/07/Elizabeth-Rose-Bloodflame_list_thumb.png", "2023/07/Elizabeth-Rose-Bloodflame_pr-img_01.webp"],
  "Gigi Murin": ["2023/07/Gigi-Murin_list_thumb.png", "2023/07/Gigi-Murin_pr-img_01.webp"],
  "Cecilia Immergreen": ["2023/07/Cecilia-Immergreen_list_thumb.png", "2023/07/Cecilia-Immergreen_pr-img_01.webp"],
  "Raora Panthera": ["2023/07/Raora-Panthera_list_thumb.png", "2023/07/Raora-Panthera_pr-img_01.webp"],
  "Otonose Kanade": ["2023/09/Otonose-Kanade_list_thumb.png", "2023/09/Otonose-Kanade_pr-img_01_a.png"],
  "Ichijou Ririka": ["2023/09/Ichijou-Ririka_list_thumb.png", "2023/09/Ichijou-Ririka_pr-img_01_a.webp"],
  "Juufuutei Raden": ["2023/09/Juufuutei-Raden_list_thumb.png", "2023/09/Juufuutei-Raden_pr-img_01_a.webp"],
  "Todoroki Hajime": ["2023/09/Todoroki-Hajime_list_thumb.png", "2023/09/Todoroki-Hajime_pr-img_01_a.webp"],
  "Isaki Riona": ["2023/09/Isaki-Riona_list_thumb.png", "2023/09/Isaki-Riona_pr-img_01_a.png"],
  "Koganei Niko": ["2023/09/Koganei-Niko_list_thumb.png", "2023/09/Koganei-Niko_pr-img_01_a.png"],
  "Mizumiya Su": ["2023/09/Mizumiya-Su_list_thumb.png", "2023/09/Mizumiya-Su_pr-img_01_a.png"],
  "Rindo Chihaya": ["2023/09/Rindo-Chihaya_list_thumb.png", "2023/09/Rindo-Chihaya_pr-img_01_a.png"],
  "Kikirara Vivi": ["2023/09/Kikirara-Vivi_list_thumb.png", "2023/09/Kikirara-Vivi_pr-img_01_a.webp"],
  "Achichi Mela": ["2023/09/Achichi-Mela_list_thumb.png", "2023/09/Achichi-Mela_pr-img_01.webp"],
  "Sorashina Sopia": ["2023/09/Sorashina-Sopia_list_thumb.png", "2023/09/Sorashina-Sopia_pr-img_01.webp"],
  "Suzuna Tsuzuri": ["2023/09/Suzuna-Tsuzuri_list_thumb.png", "2023/09/Suzuna-Tsuzuri_pr-img_01.webp"],
  "Hyakuto Kyoko": ["2023/09/Hyakuto-Kyoko_list_thumb.png", "2023/09/Hyakuto-Kyoko_pr-img_01.webp"],
  "Izuki Michiru": ["2025/09/Izuki-Michiru_list_thumb.png", "2025/09/Izuki-Michiru_pr-img_01.png"],
  "Hanazono Sayaka": ["2023/09/Hanazono-Sayaka_list_thumb.png", "2023/09/Hanazono-Sayaka_pr-img_01.png"],
  "Kazeshiro Yuki": ["2023/09/Hanazono-Sayaka_list_thumb-1.png", "2023/09/Kazeshiro-Yuki_pr-img_01.png"],
};

export const portraitOf = (name) => (ART[name] ? BASE + ART[name][0] : "");
export const spriteOf = (name) => (ART[name] ? BASE + ART[name][1] : "");

// What she wears depends on where she is: her default at HQ and when streaming, a stage outfit in the 3D Studio,
// casual clothes in town (a kimono is in the mix on Sundays), loungewear at home. Each entry lists outfit kinds
// to try in order; she falls back to her default when she has none of them. The pick is fixed per talent per
// day, so her outfit doesn't flicker between turns.
const WEAR = { "3D Studio": ["s"], Akihabara: ["c"], Shibuya: ["c"], "Karaoke Box": ["c"], "Home (offline)": ["h", "c"], "Your Apartment": ["h", "c"],
  "Kanda Shrine": ["kc"], "Odaiba Beach": ["w", "c"], "Convention Hall": ["sc"] };
const KIND = { s: "a stage outfit", c: "casual clothes", h: "loungewear", k: "a kimono", w: "a swimsuit" };
export function outfitOf(name, place, day = 1) {
  const sunday = day % 7 === 0;
  for (const kinds of WEAR[place] || []) {
    const pool = (OUTFITS[name] || []).filter((o) => (kinds === "c" && sunday ? "ck" : kinds).includes(o[0]));
    if (!pool.length) continue;
    const seed = [...name].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) | 0, day);
    const pick = pool[Math.abs(seed) % pool.length];
    return { kind: KIND[pick[0]], src: BASE + pick.slice(2), crop: cropOf(pick.slice(2)) };
  }
  return { kind: "her usual outfit", src: spriteOf(name), crop: cropOf(ART[name]?.[1]) };
}
// The official images come on different canvases (some square with empty space around the character), so each
// is cropped to its character (CSS object-view-box) and they all show at the same height.
function cropOf(path) {
  const b = BOXES[path];
  return b ? `inset(${b.split(" ").map((v) => `${v}%`).join(" ")})` : undefined;
}
