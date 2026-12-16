(() => {
  "use strict";

  const ROOT_ID = "fragrance-ui-root";
  const PRODUCT_SELECTOR = 'main [itemscope][itemtype$="/Product"]';
  const numberFormatter = new Intl.NumberFormat("es-ES", { useGrouping: "always" });

  // Only these static paths are used for artwork. Page content stays in text nodes.
  const paths = {
    logo: "M12 12C-1 13 3-1 10 5C14 9 10 15 14 19C21 25 25 11 12 12ZM12 12C11-1 25 3 19 10C15 14 9 10 5 14C-1 21 13 25 12 12Z",
    switch: "M3 5h18v14H3z M9 5v14",
    arrow: "M5 12h14m-6-6 6 6-6 6",
    notes: "M12 3 2 20h20L12 3ZM6 14h12M9 9h6",
    accords: "M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5",
    performance: "M21 13a9 9 0 1 1-9-9 9 9 0 0 1 9 9ZM12 8v5l3 2M10 1h4",
    community: "M15 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM3 20c0-8 16-8 16 0M18 5q5 3 0 6M20 15q3 1 3 5",
    star: "M12 1.5l3.2 6.7 7.3 1-5.3 5.2 1.3 7.3-6.5-3.5-6.5 3.5 1.3-7.3-5.3-5.2 7.3-1Z"
  };

  if (window.top !== window || document.getElementById(ROOT_ID)) {
    return;
  }

  const product = document.querySelector(PRODUCT_SELECTOR);
  const originalTop = product && product.querySelector("#toptop");

  if (!product || !originalTop) {
    return;
  }

  const pageData = collectPageData(product, originalTop);
  const dashboard = buildDashboard(pageData);

  markPageLayout(product);
  product.prepend(dashboard.root);
  document.body.classList.add("fui-page-active");

  wireInteractions(dashboard.root, product);
  monitorPage(product, dashboard, pageData.notes);

  function collectPageData(productRoot, top) {
    const heading = top.querySelector('h1[itemprop="name"]');
    const brandNode = productRoot.querySelector(
      '[itemprop="brand"][itemscope] [itemprop="name"]'
    );
    const brandLink = brandNode && brandNode.closest("a[href]");
    const descriptionNode = productRoot.querySelector(
      '#perfume-description-content[itemprop="description"]'
    );
    const aggregate = productRoot.querySelector('[itemprop="aggregateRating"]');
    const ratingCount = aggregate && aggregate.querySelector('[itemprop="ratingCount"]');
    const reviewLink = aggregate && aggregate.querySelector('a[href="#all-reviews"]');
    const image =
      productRoot.querySelector('img[itemprop="image"][src*="375x500."]') ||
      productRoot.querySelector('img[itemprop="image"]');
    const brand = cleanText(brandNode && brandNode.textContent);
    const headingText = getDirectText(heading) || cleanText(heading?.textContent);
    const description = cleanText(descriptionNode && descriptionNode.textContent);

    const score = aggregate?.querySelector('[itemprop="ratingValue"]');
    return {
      title: stripTrailingBrand(headingText, brand) || headingText || document.title,
      brand: brand || "Fragrantica",
      brandUrl: safeUrl(brandLink && brandLink.href),
      gender: cleanText(heading && heading.querySelector("span")?.textContent),
      year: description.match(/(?:lanzó|lanzada) en ((?:19|20)\d{2})/i)?.[1] ||
        extractYear(document.title) || extractYear(description),
      description,
      perfumers: collectPerfumers(productRoot, description),
      imageUrl: imageSource(image),
      imageAlt: cleanText(image && image.alt),
      rating: readNumber(score?.getAttribute("content") || score?.textContent),
      votes: readInteger(
        ratingCount && (ratingCount.getAttribute("content") || ratingCount.textContent)
      ),
      reviews: readInteger(reviewLink && reviewLink.textContent),
      accords: collectAccords(productRoot),
      notes: collectNotes(productRoot)
    };
  }

  function collectPerfumers(productRoot, description) {
    const seen = new Set();
    const perfumers = [...productRoot.querySelectorAll('a[href*="/perfumistas/"]')]
      .map((link) => {
        const image = link.querySelector("img");
        const name = cleanText(link.querySelector("span")?.textContent || image?.alt);
        const url = safeUrl(link.href);

        if (!name || !url || new URL(url).pathname.replace(/\/$/, "") === "/perfumistas") {
          return null;
        }

        if (seen.has(url)) return null;
        seen.add(url);
        return {
          name,
          url,
          imageUrl: imageSource(image)
        };
      })
      .filter(Boolean);

    if (perfumers.length) {
      return perfumers;
    }

    const fallback = description.match(
      /La Nariz detrás de (?:esta )?frag(?:r)?ancia (?:es|son) ([^.;]+)/i
    )?.[1];

    return fallback
      ? fallback
          .split(/,\s*|\s+y\s+/i)
          .map(cleanText)
          .filter(Boolean)
          .map((name) => ({ name, url: "", imageUrl: "" }))
      : [];
  }

  function collectAccords(productRoot) {
    const searchLink = productRoot.querySelector(
      'a[href*="/accords-search/"][href*="f_from_perfume_id="]'
    );
    const bars = searchLink && searchLink.previousElementSibling;

    if (!bars) {
      return [];
    }

    return [...bars.children]
      .map((wrapper) => {
        const bar = wrapper.firstElementChild;
        const label = cleanText(bar && bar.textContent);

        if (!bar || !label) {
          return null;
        }

        return {
          label,
          width: bar.style.width.endsWith("%") ? clamp(readNumber(bar.style.width), 0, 100) : null,
          color: validColor(bar.style.backgroundColor) || "#b67832"
        };
      })
      .filter(Boolean);
  }

  function collectNotes(productRoot) {
    const definitions = [
      ["top", "Salida"],
      ["middle", "Corazón"],
      ["base", "Fondo"]
    ];
    const groups = definitions
      .map(([key, fallbackTitle]) => {
        const host = productRoot.querySelector(`pyramid-level-new[notes="${key}"]`);
        if (!host) {
          return null;
        }

        return {
          title: fallbackTitle,
          notes: collectNoteLinks(host)
        };
      })
      .filter((group) => group && group.notes.length);

    if (groups.length) {
      return groups;
    }

    const pyramid = [...productRoot.querySelectorAll('[id="pyramid"]')].find((node) =>
      node.querySelector('a[href*="/notas/"]')
    );

    if (!pyramid) {
      return [];
    }

    if (!pyramid.querySelector("h4")) {
      return [{ title: "Notas", notes: collectNoteLinks(pyramid) }];
    }
    // Older layouts use siblings or wrappers of different depths.
    const groupsByHeading = [];
    for (const node of pyramid.querySelectorAll('h4, a[href*="/notas/"]')) {
      if (node.matches("h4")) {
        groupsByHeading.push({ title: cleanText(node.textContent) || "Notas", links: [] });
      } else {
        groupsByHeading.at(-1)?.links.push(node);
      }
    }
    return groupsByHeading
      .map(({ title, links }) => ({ title, notes: parseNoteLinks(links) }))
      .filter((group) => group.notes.length);
  }

  function collectNoteLinks(container) {
    return parseNoteLinks([...container.querySelectorAll('a[href*="/notas/"]')]);
  }

  function parseNoteLinks(links) {
    const seen = new Set();
    return links
      .map((link) => {
        const image = link.querySelector("img");
        const label = cleanText(
          link.querySelector(".pyramid-note-label")?.textContent ||
            image?.alt ||
            link.textContent
        );
        const url = safeUrl(link.href);
        const identity = url || label;

        if (!label || seen.has(identity)) {
          return null;
        }

        seen.add(identity);
        return {
          label,
          url,
          imageUrl: imageSource(image)
        };
      })
      .filter(Boolean);
  }

  function icon(name) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const path = document.createElementNS(svg.namespaceURI, "path");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    path.setAttribute("d", paths[name]);
    svg.append(path);
    return svg;
  }

  function buildDashboard(data) {
    const root = create("section", {
      id: ROOT_ID,
      attrs: { lang: "es", "aria-label": `Resumen de ${data.title}` }
    });
    const toolbar = create("div", { className: "fui-toolbar" });
    const wordmark = create("span", { className: "fui-wordmark" });
    wordmark.append(icon("logo"), "Fragrance UI");
    const nav = create("nav", { attrs: { "aria-label": "Secciones del perfume" } });
    for (const [label, href] of [
      ["Resumen", `#${ROOT_ID}`],
      ["Notas", "#fui-notes"],
      ["Rendimiento", "#fui-performance"],
      ["Reseñas", "#all-reviews"]
    ]) {
      nav.append(create("a", { text: label, attrs: { href } }));
    }
    const toggle = create("button", {
      className: "fui-original-toggle",
      attrs: { type: "button" }
    });
    toggle.append(icon("switch"), "Mostrar original");
    toolbar.append(wordmark, nav, toggle);

    const hero = create("div", { className: "fui-hero" });
    if (data.imageUrl) {
      const bottle = create("div", { className: "fui-bottle" });
      const image = create("img", {
        attrs: { src: data.imageUrl, alt: data.imageAlt || data.title, width: 375, height: 500 }
      });
      image.addEventListener("error", () => bottle.remove(), { once: true });
      bottle.append(image);
      hero.append(bottle);
    }

    const identity = create("div", { className: "fui-identity" });
    const brand = create(data.brandUrl ? "a" : "span", {
      className: "fui-brand", text: data.brand, attrs: { href: data.brandUrl }
    });
    const meta = [data.year, data.gender.replace(/^para\s+/i, "")].filter(Boolean);
    identity.append(brand, create("h1", { text: data.title }));
    if (meta.length) {
      identity.append(create("p", { className: "fui-meta", text: meta.join("  ·  ") }));
    }
    identity.append(buildRating(data));
    if (data.perfumers.length) identity.append(buildPerfumers(data.perfumers));
    if (data.description) {
      const details = create("details", { className: "fui-description" });
      details.append(
        create("summary", { text: "Descripción" }),
        create("p", { text: data.description })
      );
      identity.append(details);
    }
    hero.append(identity);
    if (data.accords.length) hero.append(buildAccords(data.accords));

    const overview = create("div", { className: "fui-overview" });
    const notes = panel("notes", "Pirámide olfativa");
    const performance = panel("performance", "Rendimiento");
    const community = panel("community", "Valoraciones de la comunidad");
    renderNotes(data.notes, notes.body);
    renderEmptyDynamic(performance.body, "Cargando rendimiento…");
    renderEmptyDynamic(community.body, "Cargando valoraciones…");
    overview.append(notes.section, performance.section);
    const reviews = create("a", {
      className: "fui-reviews", text: "Leer las reseñas", attrs: { href: "#all-reviews" }
    });
    reviews.append(icon("arrow"));
    community.section.append(reviews);
    root.append(toolbar, hero, overview, community.section);
    root.addEventListener("error", (event) => {
      if (event.target instanceof HTMLImageElement) event.target.remove();
    }, true);
    return { root, notes: notes.body, performance: performance.body, community: community.body };
  }

  function buildRating({ rating, votes, reviews }) {
    const block = create("div", { className: "fui-rating" });
    if (rating > 0 && rating <= 5) {
      const score = rating.toFixed(2).replace(".", ",");
      const stars = create("span", { className: "fui-stars", attrs: { "aria-hidden": "true" } });
      const base = create("span");
      for (let i = 0; i < 5; i++) base.append(icon("star"));
      const fill = base.cloneNode(true);
      fill.style.clipPath = `inset(0 ${100 - rating * 20}% 0 0)`;
      stars.append(base, fill);
      block.append(create("strong", { text: score, attrs: { role: "img", "aria-label": `${score} de 5` } }), stars);
    } else {
      block.append("Sin puntuación");
    }
    const counts = create("div", { className: "fui-counts" });
    if (votes) counts.append(`${formatNumber(votes)} ${votes === 1 ? "voto" : "votos"}`);
    if (reviews) {
      if (votes) counts.append(" · ");
      counts.append(create("a", {
        text: `${formatNumber(reviews)} ${reviews === 1 ? "reseña" : "reseñas"}`,
        attrs: { href: "#all-reviews" }
      }));
    }
    if (counts.childNodes.length) block.append(counts);
    return block;
  }

  function buildAccords(accords) {
    const section = create("section", { className: "fui-accords" });
    const heading = create("h2");
    heading.append(icon("accords"), "Acordes principales");
    section.append(heading);
    const extra = create("details");
    extra.append(create("summary", { text: "Más acordes" }));
    accords.forEach(({ label, width, color }, index) => {
      const row = create("div", { className: "fui-accord" });
      row.append(create("span", { text: label }));
      if (width !== null) {
        row.append(create("small", { text: `${Math.round(width)}%` }), track(width, color));
      }
      (index < 7 ? section : extra).append(row);
    });
    if (accords.length > 7) section.append(extra);
    return section;
  }

  function track(width, color) {
    const bar = create("span", { className: "fui-track", attrs: { "aria-hidden": "true" } });
    bar.style.setProperty("--width", `${width}%`);
    if (color) bar.style.setProperty("--tone", color);
    return bar;
  }

  function buildPerfumers(perfumers) {
    const list = create("div", { className: "fui-perfumers" });
    list.append(create("span", { text: perfumers.length > 1 ? "Perfumistas" : "Perfumista" }));
    for (const { name, url, imageUrl } of perfumers) {
      list.append(profileLink(name, url, imageUrl, 32));
    }
    return list;
  }

  function profileLink(text, href, src, size) {
    const node = create(href ? "a" : "span", { attrs: { href } });
    if (src) {
      node.append(create("img", {
        attrs: { src, alt: "", width: size, height: size, loading: "lazy" }
      }));
    }
    node.append(create("span", { text }));
    return node;
  }

  function panel(name, title) {
    const section = create("section", { id: `fui-${name}`, className: "fui-panel" });
    const heading = create("h2");
    heading.append(icon(name), title);
    const body = create("div", { className: "fui-body" });
    section.append(heading, body);
    return { section, body };
  }

  function renderNotes(groups, container) {
    container.replaceChildren();
    if (!groups.length) {
      renderEmptyDynamic(container, "No hay notas disponibles.");
      return;
    }
    for (const group of groups) {
      const row = create("div", { className: "fui-note-group" });
      const list = create("div", { className: "fui-note-list" });
      for (const { label, url, imageUrl } of group.notes) {
        list.append(profileLink(label, url, imageUrl, 48));
      }
      row.append(create("h3", { text: group.title.replace(/^Notas de /i, "") }), list);
      container.append(row);
    }
  }

  function renderAggregate(status, views) {
    if (!status || typeof status !== "object") {
      return;
    }

    renderPerformance(status, views.performance);
    renderCommunity(status, views.community);
  }

  function renderPerformance(status, container) {
    const longevity = objectToValues(status.longevity, ["1", "2", "3", "4", "5"]);
    const sillage = objectToValues(status.sillage, ["1", "2", "3", "4"]);
    renderDistributions(container, [
      ["Duración", longevity, ["30 min – 1 h", "1 – 2 h", "3 – 6 h", "7 – 12 h", "Más de 12 h"], "warm"],
      ["Estela", sillage, ["Suave", "Moderada", "Intensa", "Enorme"], "cool"]
    ], "Aún no hay datos de rendimiento.");
  }

  function renderCommunity(status, container) {
    const ratings = objectToValues(status.rating, ["5", "4", "3", "2", "1"]);
    const seasons = [
      status.winter,
      status.spring,
      status.summer,
      status.autumn,
      status.day,
      status.night
    ].map(toCount);
    const genderSource = status.gender || {};
    const gender = [
      genderSource.female,
      genderSource.female_unisex,
      genderSource.unisex,
      genderSource.male_unisex,
      genderSource.male
    ].map(toCount);
    renderDistributions(container, [
      ["Puntuación", ratings, ["Me encanta", "Me gusta", "Indiferente", "No me gusta", "La odio"], "rose"],
      ["Cuándo usarlo", seasons, ["Invierno", "Primavera", "Verano", "Otoño", "Día", "Noche"], "green", true],
      ["Perfil percibido", gender, ["Femenino", "Femenino unisex", "Unisex", "Masculino unisex", "Masculino"], "blue"]
    ], "Aún no hay valoraciones detalladas.");
  }

  function renderDistributions(container, cards, emptyMessage) {
    container.replaceChildren();
    for (const [title, values, labels, tone, compareToMax] of cards) {
      if (!hasValues(values)) continue;
      const card = create("article", { className: `fui-distribution fui-tone-${tone}` });
      const max = Math.max(...values);
      const denominator = compareToMax ? max : values.reduce((sum, value) => sum + value, 0);
      const heading = create("h3", { text: title });
      heading.append(create("strong", { text: labels[values.indexOf(max)] }));
      card.append(heading);
      values.forEach((value, index) => {
        const row = create("div", { className: "fui-bar" });
        row.append(
          create("span", { text: labels[index] }),
          track((value / denominator) * 100),
          create("small", { text: formatNumber(value) })
        );
        card.append(row);
      });
      container.append(card);
    }
    if (!container.childElementCount) renderEmptyDynamic(container, emptyMessage);
  }

  function renderEmptyDynamic(container, text) {
    container.replaceChildren(create("p", { className: "fui-empty", text }));
  }

  // Vue can replace entire widgets after document_idle. Observe their parent,
  // ignore our own updates and stop watching once the initial render settles.
  function monitorPage(productRoot, views, initialNotes) {
    let notesKey = JSON.stringify(initialNotes);
    let statusKey = "";
    let embeddedStatus;
    let timer;

    function refresh() {
      const notes = collectNotes(productRoot);
      const key = JSON.stringify(notes);
      if (notes.length && key !== notesKey) {
        notesKey = key;
        renderNotes(notes, views.notes);
      }
      refreshRatings();
    }

    function refreshRatings() {
      const fallback = collectRenderedAggregate(productRoot);
      if (!embeddedStatus && !fallback) return;
      // Only retain the aggregate fields used by the dashboard.
      const status = { ...fallback, ...embeddedStatus };
      const key = JSON.stringify(status);
      if (key !== statusKey) {
        statusKey = key;
        renderAggregate(status, views);
      }
    }

    const widgetSelector = [
      "pyramid-level-new", "#pyramid", ".tw-rating-card", "likes-rating-new",
      "seasons-rating-new", "#performance", ".tw-perf-card"
    ].join(",");
    function touchesWidget(change) {
      const target = change.target;
      if (views.root.contains(target)) return false;
      const element = target.nodeType === Node.ELEMENT_NODE ? target : target.parentElement;
      if (element?.closest(widgetSelector)) return true;
      return [...change.addedNodes].some(node =>
        node.nodeType === Node.ELEMENT_NODE &&
        (node.matches(widgetSelector) || node.querySelector(widgetSelector))
      );
    }
    const observer = new MutationObserver((changes) => {
      if (timer || !changes.some(touchesWidget)) return;
      timer = window.setTimeout(() => {
        timer = null;
        refresh();
      }, 200);
    });
    observer.observe(productRoot, {
      childList: true, subtree: true, characterData: true, attributeFilter: ["src", "data-src"]
    });
    window.setTimeout(() => observer.disconnect(), 30000);
    window.setTimeout(() => {
      if (!statusKey) renderAggregate({}, views);
    }, 5000);
    refresh();

    async function readStatus() {
      try {
        const envelope = FragranceUICrypto.extractStatusEnvelope();
        if (!envelope) return;
        const decoded = await FragranceUICrypto.decryptStatus(envelope);
        const status = decoded?.status || decoded;
        const id = getPerfumeId();
        if (!id || Number(status?.perfume_id) !== id) return;
        const keys = [
          "longevity", "sillage", "gender", "rating",
          "winter", "spring", "summer", "autumn", "day", "night"
        ];
        embeddedStatus = Object.fromEntries(
          keys.filter(key => status[key] != null).map(key => [key, status[key]])
        );
        refreshRatings();
      } catch {
        // The visible widgets remain available if the site's data format changes.
      }
    }
    void readStatus();
  }

  function collectRenderedAggregate(productRoot) {
    const ratingCards = productRoot.querySelectorAll(".tw-rating-card");
    const rating =
      extractFixedWidget(productRoot.querySelector("likes-rating-new"), 5) ||
      extractRenderedRatingCard(ratingCards[0], 5);
    const seasons =
      extractFixedWidget(productRoot.querySelector("seasons-rating-new"), 6) ||
      extractRenderedRatingCard(ratingCards[1], 6);
    const performanceCards = [...productRoot.querySelectorAll("#performance .tw-perf-card")];
    const longevity = extractPerformanceWidget(performanceCards[0], 5);
    const sillage = extractPerformanceWidget(performanceCards[1], 4);

    if (![rating, seasons, longevity, sillage].some(Boolean)) {
      return null;
    }

    return {
      rating: rating && {
        5: rating[0],
        4: rating[1],
        3: rating[2],
        2: rating[3],
        1: rating[4]
      },
      winter: seasons?.[0],
      spring: seasons?.[1],
      summer: seasons?.[2],
      autumn: seasons?.[3],
      day: seasons?.[4],
      night: seasons?.[5],
      longevity: arrayToObject(longevity),
      sillage: arrayToObject(sillage)
    };
  }

  function extractFixedWidget(host, expectedCount) {
    const items = host?.firstElementChild
      ? [...host.firstElementChild.children].slice(0, expectedCount)
      : [];
    if (items.length !== expectedCount) {
      return null;
    }

    const values = items.map((item) => extractLastInteger(item));
    return hasValues(values) ? values : null;
  }

  function extractRenderedRatingCard(card, expectedCount) {
    if (!card) {
      return null;
    }

    const chart = [...card.querySelectorAll('[class~="justify-evenly"]')].find(
      (node) => node.children.length >= expectedCount
    );
    const items = chart ? [...chart.children].slice(0, expectedCount) : [];
    if (items.length !== expectedCount) {
      return null;
    }

    const values = items.map((item) => extractLastInteger(item));
    return hasValues(values) ? values : null;
  }

  function extractPerformanceWidget(card, expectedCount) {
    if (!card) {
      return null;
    }

    const chart = card.querySelector('[class~="mt-3"][class~="space-y-2"]');
    const rows = chart ? [...chart.children].slice(0, expectedCount) : [];
    if (rows.length !== expectedCount) {
      return null;
    }

    const values = rows.map((row) => {
      const countNode = row.children[1];
      return readCompactCount(countNode?.textContent) || 0;
    });
    return hasValues(values) ? values : null;
  }

  function extractLastInteger(node) {
    const candidates = [...node.querySelectorAll("span")]
      .map((span) => readCompactCount(span.textContent))
      .filter((value) => value !== null);
    return candidates.at(-1) || 0;
  }

  function markPageLayout(productRoot) {
    productRoot.classList.add("fui-product");
    const column = productRoot.parentElement;
    column.classList.add("fui-product-column");
    const sidebar = document.getElementById("fragranticaes_perfume_mrec_1")?.parentElement;
    if (sidebar && sidebar.parentElement === column.parentElement && sidebar !== column) {
      sidebar.classList.add("fui-sidebar");
    }
  }

  function wireInteractions(root, productRoot) {
    const button = root.querySelector(".fui-original-toggle");
    const originalClass = "fui-show-original";
    let reviewObserver;

    function showOriginal(show) {
      reviewObserver?.disconnect();
      document.body.classList.toggle(originalClass, show);
      button.lastChild.textContent = show ? "Volver al resumen" : "Mostrar original";
    }
    function scrollToSection(target) {
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      target.scrollIntoView({ behavior: reduced ? "instant" : "smooth", block: "start" });
    }
    function openReviews() {
      showOriginal(true);
      const reviews = document.getElementById("all-reviews");
      if (reviews) {
        scrollToSection(reviews);
        return;
      }
      // A lazy review section may only mount after the original is visible.
      const observer = new MutationObserver(() => {
        const target = document.getElementById("all-reviews");
        if (!target) return;
        observer.disconnect();
        scrollToSection(target);
      });
      reviewObserver = observer;
      observer.observe(productRoot, { childList: true, subtree: true });
      window.setTimeout(() => observer.disconnect(), 5000);
    }
    button.addEventListener("click", () => {
      const show = !document.body.classList.contains(originalClass);
      showOriginal(show);
      if (!show && location.hash === "#all-reviews") {
        history.replaceState(history.state, "", location.pathname + location.search);
      }
      scrollToSection(root);
    });
    root.querySelectorAll('a[href^="#"]').forEach((link) => {
      link.addEventListener("click", (event) => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        if (link.hash === "#all-reviews") {
          openReviews();
        } else {
          scrollToSection(document.getElementById(link.hash.slice(1)));
        }
      });
    });
    function handleHash() {
      if (location.hash === "#all-reviews") openReviews();
      else if (root.contains(document.getElementById(location.hash.slice(1)))) showOriginal(false);
    }
    window.addEventListener("hashchange", handleHash);
    handleHash();
  }

  function create(tag, options = {}) {
    const node = document.createElement(tag);
    if (options.id) {
      node.id = options.id;
    }
    if (options.className) {
      node.className = options.className;
    }
    if (options.text !== undefined) {
      node.textContent = options.text;
    }
    Object.entries(options.attrs || {}).forEach(([name, value]) => {
      if (value !== null && value !== undefined && (value !== "" || name === "alt")) {
        node.setAttribute(name, String(value));
      }
    });
    return node;
  }

  function getDirectText(node) {
    if (!node) {
      return "";
    }
    return cleanText(
      [...node.childNodes]
        .filter((child) => child.nodeType === Node.TEXT_NODE)
        .map((child) => child.textContent)
        .join(" ")
    );
  }

  function stripTrailingBrand(title, brand) {
    if (!brand || !title.toLocaleLowerCase().endsWith(" " + brand.toLocaleLowerCase())) {
      return title;
    }
    return cleanText(title.slice(0, title.length - brand.length));
  }

  function extractYear(text) {
    return cleanText(text).match(/\b(?:19|20)\d{2}\b/)?.[0] || "";
  }

  function getPerfumeId() {
    return Number(window.location.pathname.match(/-(\d+)\.html$/)?.[1] || 0);
  }

  function cleanText(value) {
    return String(value || "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function imageSource(image) {
    return safeUrl(image?.dataset.src || image?.currentSrc || image?.getAttribute("src"));
  }

  function safeUrl(value) {
    if (!value) {
      return "";
    }
    try {
      const url = new URL(value, window.location.href);
      return url.protocol === "https:" && !url.username && !url.password ? url.href : "";
    } catch (_error) {
      return "";
    }
  }

  function validColor(value) {
    return value && CSS.supports("color", value) ? value : "";
  }

  function readNumber(value) {
    const normalized = String(value || "").replace(",", ".");
    const result = Number.parseFloat(normalized.replace(/[^\d.-]/g, ""));
    return Number.isFinite(result) ? result : 0;
  }

  function readInteger(value) {
    const digits = String(value || "").replace(/[^\d]/g, "");
    if (!digits) {
      return 0;
    }
    const result = Number.parseInt(digits, 10);
    return Number.isFinite(result) ? result : 0;
  }

  function readCompactCount(value) {
    const text = cleanText(value).toLocaleLowerCase();
    const match = text.match(/([\d.,]+)\s*([km])?$/i);
    if (!match) {
      return null;
    }

    if (!match[2]) {
      return readInteger(match[1]);
    }

    const numeric = Number.parseFloat(match[1].replace(",", "."));
    if (!Number.isFinite(numeric)) {
      return null;
    }

    return Math.round(numeric * (match[2].toLowerCase() === "m" ? 1000000 : 1000));
  }

  function toCount(value) {
    const number = Number(value);
    return Number.isFinite(number) && number > 0 ? number : 0;
  }

  function objectToValues(source, keys) {
    return keys.map((key) => toCount(source && source[key]));
  }

  function arrayToObject(values) {
    if (!values) {
      return undefined;
    }
    return values.reduce((result, value, index) => {
      result[index + 1] = value;
      return result;
    }, {});
  }

  function hasValues(values) {
    return Array.isArray(values) && values.some((value) => toCount(value) > 0);
  }

  function clamp(value, minimum, maximum) {
    return Math.min(Math.max(value, minimum), maximum);
  }

  function formatNumber(value) {
    return numberFormatter.format(value);
  }
})();
