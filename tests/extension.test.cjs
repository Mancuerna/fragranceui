const assert = require("node:assert/strict");
const { before, after, test } = require("node:test");
const path = require("node:path");
const { chromium } = require("playwright");

const extension = path.resolve(process.env.EXTENSION_DIR || ".");
const root = "#fragrance-ui-root";
const url = "https://www.fragrantica.es/perfume/Test/Example-123.html";
let browser;

before(async () => {
  browser = await chromium.launchPersistentContext("", {
    channel: "chromium",
    headless: true,
    reducedMotion: "reduce",
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`]
  });
  browser.setDefaultTimeout(4000);
});
after(async () => browser?.close());

function product(extra = "", name = "Nº 1") {
  return `<!doctype html><meta charset="utf-8"><main><div><div itemscope itemtype="https://schema.org/Product">
    <div id="toptop"><h1 itemprop="name">${name} Test <span>para Mujeres</span></h1></div>
    <a href="/brand"><span itemprop="brand" itemscope><span itemprop="name">Test</span></span></a>
    <p id="perfume-description-content" itemprop="description">Nº 1 se lanzó en 2010.</p>
    <div itemprop="aggregateRating"><meta itemprop="ratingValue" content="4,25">
      <meta itemprop="ratingCount" content="12,345"><a href="#all-reviews">Reseñas (42)</a></div>
    <div id="private" hidden>Hidden by the site</div>${extra}
  </div></div></main>`;
}

async function visit(t, html, address = url) {
  const page = await browser.newPage();
  t.after(() => page.close());
  await page.route("**/*", route => route.request().isNavigationRequest()
    ? route.fulfill({ contentType: "text/html", body: html })
    : route.abort());
  await page.goto(address);
  return page;
}

test("focus mode is reversible and preserves site visibility", async t => {
  const page = await visit(t, product('<div id="all-reviews">Reviews</div>'));
  const dashboard = page.locator(root);
  await dashboard.waitFor();
  assert.equal(await dashboard.locator("h1").innerText(), "Nº 1");
  assert.match(await dashboard.innerText(), /4,25[\s\S]*12\.345 votos/);
  assert.equal(await page.locator("#toptop").isVisible(), false);
  await dashboard.locator("summary").click();
  assert.equal(await dashboard.locator("details p").isVisible(), true);
  await dashboard.locator("nav a[href='#all-reviews']").click();
  assert.equal(await page.locator("#all-reviews").isVisible(), true);
  assert.equal(await page.locator("#private").isVisible(), false);
  assert.equal(await dashboard.locator("h1").isVisible(), false);
  await dashboard.getByRole("button", { name: "Volver al resumen" }).click();
  assert.equal(await dashboard.locator("h1").isVisible(), true);
  assert.equal(await page.locator("#all-reviews").isVisible(), false);
  await dashboard.getByRole("button", { name: "Mostrar original" }).click();
  assert.equal(await page.locator("#toptop").isVisible(), true);
});

test("review deep links open the native page even with delayed reviews", async t => {
  const page = await visit(t, product(), url + "#all-reviews");
  await page.locator("body.fui-show-original").waitFor();
  await page.locator(".fui-product").evaluate(node => {
    node.insertAdjacentHTML("beforeend", '<div id="all-reviews">Reviews</div>');
  });
  await page.locator("#all-reviews").waitFor();
  await page.locator(root + " button").click();
  assert.equal(page.url(), url);
});

test("late widgets and notes render once, including compact vote counts", async t => {
  const page = await visit(t, product());
  await page.locator(root).waitFor();
  await page.locator(".fui-product").evaluate(node => {
    const link = '<a href="/notas/Orange">Naranja</a>';
    node.insertAdjacentHTML("beforeend", `
      <pyramid-level-new notes="top">${link}${link}</pyramid-level-new>
      <likes-rating-new><div>${["1,2k", 400, 50, 20, 1]
        .map(n => `<div><span>${n}</span></div>`).join("")}</div></likes-rating-new>`);
  });
  const note = page.locator("#fui-notes a");
  await note.waitFor();
  assert.equal(await note.innerText(), "Naranja");
  assert.equal(await page.locator("#fui-community article").count(), 1);
  assert.equal(await page.locator("#fui-community small").first().innerText(), "1.200");
  assert.equal(await page.locator("#fui-performance article").count(), 0);
});

test("legacy note groups stay separate and unsafe URLs are inert", async t => {
  const page = await visit(t, product(`<div id="pyramid">
    <h4>Notas de Salida</h4><a href="/notas/1">Naranja</a>
    <h4>Base</h4><a href="javascript:void('/notas/2')">Cedro</a></div>`));
  await page.locator(root).waitFor();
  assert.deepEqual(await page.locator(".fui-note-list").allTextContents(), ["Naranja", "Cedro"]);
  assert.equal(await page.locator(".fui-note-list a").count(), 1);
});

test("narrow containers handle long words, many accords and missing images", async t => {
  const page = await visit(t, product(`
    <img itemprop="image" src="/missing.jpg">
    <div>${'<div><div style="width: 75%">amaderado</div></div>'.repeat(9)}</div>
    <a href="/accords-search/?f_from_perfume_id=123">Search</a>`, "Unbroken".repeat(12)));
  const dashboard = page.locator(root);
  await dashboard.waitFor();
  await page.locator(".fui-bottle").waitFor({ state: "detached" });
  await dashboard.locator(".fui-accords summary").click();
  assert.equal(await page.locator(".fui-accord:visible").count(), 9);
  for (const width of [280, 320, 390, 561, 751, 901, 1200]) {
    await dashboard.evaluate((el, size) => { el.style.width = size + "px"; }, width);
    assert.equal(await dashboard.evaluate(el => el.scrollWidth <= el.clientWidth), true, `width ${width}`);
  }
});

test("unrecognized markup is untouched", async t => {
  const page = await visit(t, "<main>Unexpected layout</main>");
  assert.equal(await page.locator(root).count(), 0);
  assert.equal(await page.locator("body").getAttribute("class"), null);
});

test("performance charts use actual counts and omit missing distributions", async t => {
  const page = await visit(t, product(`
    <div id="performance"><div class="tw-perf-card"><div class="mt-3 space-y-2">
      ${[2, 5, "1,5k", 20, 0].map(n => `<div><span>Duration</span><span>${n}</span></div>`).join("")}
    </div></div></div>`));
  const chart = page.locator("#fui-performance article");
  await chart.waitFor();
  assert.equal(await chart.locator("strong").innerText(), "3 – 6 h");
  assert.deepEqual(await chart.locator("small").allTextContents(), ["2", "5", "1.500", "20", "0"]);
});

test("a wrapped heading still works and new native sections follow the current view", async t => {
  const html = product().replace(/<div id="toptop">.*?<\/div>/, "<div>$&</div>");
  const page = await visit(t, html);
  await page.locator(root).waitFor();
  await page.locator(".fui-product").evaluate(node => {
    node.insertAdjacentHTML("beforeend", '<div id="late">Loaded by the site</div>');
  });
  assert.equal(await page.locator("#late").isVisible(), false);
  await page.locator(root + " button").click();
  assert.equal(await page.locator("#late").isVisible(), true);
});
