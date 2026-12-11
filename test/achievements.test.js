const assert = require("node:assert/strict");
const test = require("node:test");
const axios = require("axios");

const {
  buildLodestoneSearchUrl,
  fetchTopCharacterResult,
  fetchAchievementDetailsByCategory,
  getAchievementCategoryDefinitions,
  getAchievementDefinitions,
  getAllAchievementDefinitions,
  getAchievementCategoryId
} = require("../dist");

test("buildLodestoneSearchUrl includes name and world", () => {
  const url = buildLodestoneSearchUrl({ name: "Test Name", world: "World" });
  assert.ok(url.includes("q=Test+Name"));
  assert.ok(url.includes("worldname=World"));
});

test("category definitions expose ids", () => {
  const categories = getAchievementCategoryDefinitions();
  const ids = new Map(categories.map((c) => [c.category, c.categoryId]));
  assert.equal(ids.get("raids"), 4);
  assert.equal(ids.get("field_ops"), 71);
  assert.equal(ids.get("dungeons"), 2);
});

test("definitions aggregate across categories", () => {
  const raids = getAchievementDefinitions("raids");
  const fieldOps = getAchievementDefinitions("field_ops");
  const dungeons = getAchievementDefinitions("dungeons");
  const battleGeneral = getAchievementDefinitions("battle_general");
  const all = getAllAchievementDefinitions();

  assert.ok(raids.length > 0);
  assert.ok(fieldOps.length > 0);
  assert.ok(dungeons.length > 0);
  assert.ok(battleGeneral.length > 0);
  assert.equal(all.length, raids.length + fieldOps.length + dungeons.length + battleGeneral.length);
});

test("category id lookup", () => {
  assert.equal(getAchievementCategoryId("raids"), 4);
  assert.equal(getAchievementCategoryId("field_ops"), 71);
  assert.equal(getAchievementCategoryId("dungeons"), 2);
  assert.equal(getAchievementCategoryId("battle_general"), 1);
  assert.equal(getAchievementCategoryId("unknown"), undefined);
});

test("each category has unique achievement names", () => {
  for (const cat of getAchievementCategoryDefinitions()) {
    const names = cat.achievements.map((a) => a.name);
    const unique = new Set(names);
    assert.equal(
      unique.size,
      names.length,
      `Duplicate achievement name found in category: ${cat.category}`
    );
  }
});

test("includes 2026 high-end achievements", () => {
  const raidNames = new Set(getAchievementDefinitions("raids").map((a) => a.name));
  const fieldOpsNames = new Set(getAchievementDefinitions("field_ops").map((a) => a.name));
  const dungeonNames = new Set(getAchievementDefinitions("dungeons").map((a) => a.name));
  const battleNames = new Set(getAchievementDefinitions("battle_general").map((a) => a.name));

  assert.ok(raidNames.has("絶妖星乱舞を踊破せし者"));
  assert.ok(raidNames.has("暗闇の雲を晴らしし者"));
  assert.ok(fieldOpsNames.has("魔の塔を制覇せし者：ランク1"));
  assert.ok(fieldOpsNames.has("魔の塔を完全制覇せし者：ランク1"));
  assert.ok(fieldOpsNames.has("グンヒルドの剣"));
  assert.ok(fieldOpsNames.has("サポートジョブキング"));
  assert.ok(dungeonNames.has("異聞商客物語を制覇せし者"));
  assert.ok(battleNames.has("次元の狭間を極めし青魔道士"));
  assert.ok(battleNames.has("希望の園を極めし青魔道士"));
  assert.ok(battleNames.has("闘獣練マスター"));
  assert.ok(battleNames.has("闘獣練グランドマスター"));
});

test("fetchAchievementDetailsByCategory respects includeRequirements option", async () => {
  const target = axios.default ?? axios;
  const originalGet = target.get;
  const requestedUrls = [];

  target.get = async (url) => {
    requestedUrls.push(url);
    if (url.includes("/achievement/detail/")) {
      return {
        data: `<p class="achievement__base--text">道化師の奏でる楽章に終止線を打つ</p>`
      };
    }
    return {
      data: `<ul><li class="entry"><a href="/lodestone/character/12345/achievement/detail/999/"><p class="entry__activity__txt">絶妖星乱舞を踊破せし者</p><time class="entry__activity__time">ldst_strftime(1782864000, 'YMD')</time></a></li></ul>`
    };
  };

  try {
    const withoutReq = await fetchAchievementDetailsByCategory(
      "https://jp.finalfantasyxiv.com/lodestone/character/12345/",
      "raids",
      { includeRequirements: false }
    );
    assert.equal(withoutReq.status, "ok");
    assert.equal(requestedUrls.length, 1);
    assert.equal(withoutReq.achievements.raids.length, 1);
    assert.equal(withoutReq.achievements.raids[0].name, "絶妖星乱舞を踊破せし者");
    assert.equal(withoutReq.achievements.raids[0].requirement, undefined);

    requestedUrls.length = 0;
    const withReq = await fetchAchievementDetailsByCategory(
      "https://jp.finalfantasyxiv.com/lodestone/character/12345/",
      "raids",
      { includeRequirements: true }
    );
    assert.equal(withReq.status, "ok");
    assert.equal(requestedUrls.length, 2);
    assert.equal(withReq.achievements.raids[0].requirement, "道化師の奏でる楽章に終止線を打つ");
  } finally {
    target.get = originalGet;
  }
});

test("fetchTopCharacterResult finds exact name/world match beyond first search hit", async () => {
  const target = axios.default ?? axios;
  const originalGet = target.get;

  target.get = async () => ({
    data: `
      <div class="entry">
        <a class="entry__link" href="/lodestone/character/11111/">
          <p class="entry__name">Tanassy Yamada</p>
          <p class="entry__world">Pandaemonium [Mana]</p>
        </a>
      </div>
      <div class="entry">
        <a class="entry__link" href="/lodestone/character/22222/">
          <p class="entry__name">As Nassy</p>
          <p class="entry__world">Pandaemonium [Mana]</p>
        </a>
      </div>
    `
  });

  try {
    const exact = await fetchTopCharacterResult(
      "https://jp.finalfantasyxiv.com/lodestone/character/?q=As+Nassy&worldname=Pandaemonium",
      { name: "As Nassy", world: "Pandaemonium" }
    );
    assert.equal(exact.status, "ok");
    assert.equal(exact.characterUrl, "https://jp.finalfantasyxiv.com/lodestone/character/22222/");

    const missing = await fetchTopCharacterResult(
      "https://jp.finalfantasyxiv.com/lodestone/character/?q=No+Such&worldname=Pandaemonium",
      { name: "No Such", world: "Pandaemonium" }
    );
    assert.equal(missing.status, "private");
    assert.equal(missing.reason, "not_found");
  } finally {
    target.get = originalGet;
  }
});
