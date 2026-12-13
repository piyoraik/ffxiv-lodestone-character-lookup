import axios from "axios";
import * as cheerio from "cheerio";

const LODESTONE_BASE_URL = "https://jp.finalfantasyxiv.com";

export type CreatorInfo = {
  name: string;
  world: string;
};

export type CharacterSearchStatus = "ok" | "private" | "ng";

export type CharacterSearchReason =
  | "search_hidden"
  | "not_found"
  | "empty_html"
  | "structure_mismatch"
  | "http_error";

export type CharacterSearchResult =
  | { status: "ok"; characterUrl: string }
  | { status: "private"; reason: CharacterSearchReason }
  | { status: "ng"; reason: CharacterSearchReason };

/**
 * Lodestone のキャラクター検索URLを生成します。
 * 例:
 * `https://jp.finalfantasyxiv.com/lodestone/character/?q=Noah+Stella&worldname=Asura&...`
 */
export function buildLodestoneSearchUrl(info: CreatorInfo): string {
  const url = new URL("/lodestone/character/", LODESTONE_BASE_URL);
  const params = url.searchParams;

  params.set("q", info.name);
  params.set("worldname", info.world);
  params.set("classjob", "");
  params.set("race_tribe", "");

  // Lodestone の検索フォームが投げるパラメータに寄せています。
  params.append("gcid", "1");
  params.append("gcid", "2");
  params.append("gcid", "3");
  params.append("gcid", "0");

  params.append("blog_lang", "ja");
  params.append("blog_lang", "en");
  params.append("blog_lang", "de");
  params.append("blog_lang", "fr");

  params.set("order", "");
  return url.toString();
}

function normalizeSpaces(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

function extractWorldName(worldRaw: string): string {
  return worldRaw.split("[")[0]?.trim() ?? "";
}

/**
 * キャラクター検索結果HTMLから、キャラクターURLを取得します。
 *
 * - `expected` が指定されている場合は、検索結果一覧（`div.entry`）から名前・ワールドが完全一致するキャラを優先して探します。
 * - `expected` が未指定の場合は、従来通り先頭に表示されるキャラクターURLを返します。
 */
function parseCharacterResultFromSearchHtml(html: string, expected?: CreatorInfo): CharacterSearchResult {
  const raw = html.trim();
  if (!raw) return { status: "ng", reason: "empty_html" };

  const $ = cheerio.load(raw);

  if (expected) {
    const expectedName = normalizeSpaces(expected.name);
    const expectedWorld = expected.world.trim().toLowerCase();
    let entryLinkCount = 0;

    for (const el of $("div.entry").toArray()) {
      const entry = $(el);
      const href = entry.find("a.entry__link").first().attr("href");
      if (!href) continue;
      entryLinkCount++;

      const name = normalizeSpaces(entry.find("p.entry__name").first().text());
      const world = extractWorldName(entry.find("p.entry__world").first().text()).toLowerCase();
      if (name === expectedName && world === expectedWorld) {
        return { status: "ok", characterUrl: new URL(href, LODESTONE_BASE_URL).toString() };
      }
    }

    if (entryLinkCount > 0) {
      return { status: "private", reason: "not_found" };
    }
    if ($("div.entry").length === 0 && $("li.entry").length === 0) {
      return { status: "private", reason: "search_hidden" };
    }
    return { status: "private", reason: "not_found" };
  }

  const href = $("a.entry__link").first().attr("href");
  if (href) return { status: "ok", characterUrl: new URL(href, LODESTONE_BASE_URL).toString() };

  if ($("li.entry").length === 0) {
    return { status: "private", reason: "search_hidden" };
  }

  return { status: "ng", reason: "structure_mismatch" };
}

/**
 * Lodestone のキャラクター検索を行い、検索結果の状態を返します。
 *
 * `expected`（名前・ワールド）を渡すと、部分一致で複数ヒットした場合でも
 * 検索結果一覧から完全一致するキャラクターを特定します。
 */
export async function fetchTopCharacterResult(
  searchUrl: string,
  expected?: CreatorInfo
): Promise<CharacterSearchResult> {
  try {
    const response = await axios.get<string>(searchUrl, {
      responseType: "text",
      headers: {
        Accept: "text/html,application/xhtml+xml",
        "Accept-Language": "ja,en;q=0.8",
        "User-Agent": "ffxiv-lodestone-character-lookup (+https://github.com/piyoraik/ffxiv-lodestone-character-lookup)"
      },
      timeout: 30_000
    });

    return parseCharacterResultFromSearchHtml(response.data, expected);
  } catch {
    return { status: "ng", reason: "http_error" };
  }
}
