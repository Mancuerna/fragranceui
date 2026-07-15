(() => {
  "use strict";

  const ROOT_ID = "fragrance-ui-root";
  const PRODUCT_SELECTOR = 'main [itemscope][itemtype$="/Product"]';
  const numberFormatter = new Intl.NumberFormat("es-ES");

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
  markOriginalContent(product, originalTop);
  product.insertBefore(dashboard.root, originalTop);
  markPageRemainder(product, dashboard.root);
  document.body.classList.add("fui-page-active");

  wireInteractions(dashboard.root, product);
  monitorAggregateData(product, dashboard.dynamicViews);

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
    const image = productRoot.querySelector(
      'img[itemprop="image"][src*="/mdimg/perfume-thumbs/"][src*="375x500."]'
    );
    const brand = cleanText(brandNode && brandNode.textContent);
    const headingText = getDirectText(heading);
    const description = cleanText(descriptionNode && descriptionNode.textContent);

    return {
      title: stripTrailingBrand(headingText, brand) || headingText || document.title,
      brand: brand || "Fragrantica",
      brandUrl: safeUrl(brandLink && brandLink.href),
      gender: cleanText(heading && heading.querySelector("span")?.textContent),
      year: extractYear(description) || extractYear(document.title),
      description,
      perfumers: collectPerfumers(productRoot, description),
      imageUrl: safeUrl(image && (image.currentSrc || image.src)),
      imageAlt: cleanText(image && image.alt),
      rating: readNumber(
        aggregate && aggregate.querySelector('[itemprop="ratingValue"]')?.textContent
      ),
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
        const name = cleanText(image?.alt || link.querySelector("span")?.textContent);
        const url = safeUrl(link.href);

        if (!name || !url || new URL(url).pathname.replace(/\/$/, "") === "/perfumistas") {
          return null;
        }

        const identity = `${name.toLocaleLowerCase()}|${url}`;
        if (seen.has(identity)) {
          return null;
        }

        seen.add(identity);
        return {
          name,
          url,
          imageUrl: safeUrl(image && (image.currentSrc || image.src))
        };
      })
      .filter(Boolean);

    if (perfumers.length) {
      return perfumers;
    }

    const fallback = description.match(
      /La Nariz detr\u00e1s de (?:esta )?frag(?:r)?ancia (?:es|son) ([^.;]+)/i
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
          width: clamp(readNumber(bar.style.width) || 50, 8, 100),
          color: validColor(bar.style.backgroundColor) || "#b67832"
        };
      })
      .filter(Boolean);
  }

  function collectNotes(productRoot) {
    const definitions = [
      ["top", "Salida"],
      ["middle", "Coraz\u00f3n"],
      ["base", "Fondo"]
    ];
    const groups = definitions
      .map(([key, fallbackTitle]) => {
        const host = productRoot.querySelector(`pyramid-level-new[notes="${key}"]`);
        if (!host) {
          return null;
        }

        const title = cleanText(host.parentElement?.querySelector("h4")?.textContent);
        return {
          key,
          title: title || fallbackTitle,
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

    return [...pyramid.querySelectorAll("h4")]
      .map((heading, index) => {
        const container = heading.parentElement?.parentElement;
        return {
          key: definitions[index]?.[0] || `group-${index}`,
          title: cleanText(heading.textContent) || definitions[index]?.[1] || "Notas",
          notes: collectNoteLinks(container)
        };
      })
      .filter((group) => group.notes.length);
  }

  function collectNoteLinks(container) {
    if (!container) {
      return [];
    }

    const seen = new Set();
    return [...container.querySelectorAll('a[href*="/notas/"]')]
      .map((link) => {
        const image = link.querySelector('img[src*="/mdimg/sastojci/"]');
        const label = cleanText(
          link.querySelector(".pyramid-note-label")?.textContent ||
            image?.alt ||
            link.textContent
        );
        const identity = `${safeUrl(link.href)}|${label}`;

        if (!label || seen.has(identity)) {
          return null;
        }

        seen.add(identity);
        return {
          label,
          url: safeUrl(link.href),
          imageUrl: safeUrl(image && (image.currentSrc || image.src))
        };
      })
      .filter(Boolean);
  }

  function buildDashboard(data) {
    const root = create("section", {
      id: ROOT_ID,
      className: "fui-root",
      attrs: {
        "aria-label": `Resumen moderno de ${data.title}`
      }
    });
    const shell = create("div", { className: "fui-shell" });
    const masthead = create("header", { className: "fui-masthead" });
    const toolbar = create("div", { className: "fui-toolbar" });
    const monogram = create("span", { className: "fui-monogram", text: "F / UI" });
    const nav = create("nav", {
      className: "fui-nav",
      attrs: { "aria-label": "Navegaci\u00f3n del perfume" }
    });

    [
      ["Resumen", `#${ROOT_ID}`],
      ["Notas", "#fui-notes"],
      ["Rendimiento", "#fui-performance"],
      ["Rese\u00f1as", "#all-reviews"]
    ].forEach(([label, href]) => {
      nav.append(create("a", { text: label, attrs: { href } }));
    });

    const originalButton = create("button", {
      className: "fui-original-toggle",
      text: "Mostrar original",
      attrs: {
        type: "button",
        "aria-pressed": "false"
      }
    });

    append(toolbar, monogram, nav, originalButton);

    const hero = create("div", { className: "fui-hero" });
    const identity = create("div", { className: "fui-identity" });
    const eyebrowParts = [data.brand, data.year].filter(Boolean);
    const brand = data.brandUrl
      ? create("a", {
          className: "fui-eyebrow",
          text: eyebrowParts.join(" / "),
          attrs: { href: data.brandUrl }
        })
      : create("p", { className: "fui-eyebrow", text: eyebrowParts.join(" / ") });
    const title = create("h1", { text: data.title });
    const gender = create("p", {
      className: "fui-gender",
      text: data.gender || "Perfume"
    });
    const perfumers = buildPerfumers(data.perfumers);
    const metricRow = create("div", { className: "fui-metrics" });

    metricRow.append(
      buildMetric(data.rating ? data.rating.toFixed(2) : "-", "puntuaci\u00f3n"),
      buildMetric(data.votes ? formatNumber(data.votes) : "-", "votos"),
      buildMetric(data.reviews ? formatNumber(data.reviews) : "-", "rese\u00f1as")
    );
    append(identity, brand, title, gender, perfumers, metricRow);

    const bottle = create("div", { className: "fui-bottle" });
    if (data.imageUrl) {
      bottle.append(
        create("img", {
          attrs: {
            src: data.imageUrl,
            alt: data.imageAlt || data.title,
            width: "375",
            height: "500"
          }
        })
      );
    }

    const snapshot = create("aside", { className: "fui-snapshot" });
    const ratingBlock = create("div", { className: "fui-rating-block" });
    const ratingRing = create("div", {
      className: "fui-rating-ring",
      attrs: {
        role: "img",
        "aria-label": data.rating
          ? `${data.rating.toFixed(2)} de 5`
          : "Puntuaci\u00f3n no disponible"
      }
    });
    ratingRing.style.setProperty(
      "--fui-rating-angle",
      `${clamp(((data.rating || 0) / 5) * 360, 0, 360)}deg`
    );
    ratingRing.append(
      create("span", {
        text: data.rating ? data.rating.toFixed(2) : "-"
      })
    );
    const ratingCopy = create("div");
    append(
      ratingCopy,
      create("strong", { text: "Veredicto de la comunidad" }),
      create("span", {
        text: data.votes ? `${formatNumber(data.votes)} valoraciones` : "Sin datos"
      })
    );
    append(ratingBlock, ratingRing, ratingCopy);

    const accordTitle = create("div", { className: "fui-card-heading" });
    append(
      accordTitle,
      create("span", { text: "01" }),
      create("h2", { text: "Acordes principales" })
    );
    const accords = create("div", { className: "fui-accords" });
    data.accords.slice(0, 7).forEach((accord) => {
      const row = create("div", { className: "fui-accord" });
      const rowLabel = create("div", { className: "fui-accord-label" });
      append(
        rowLabel,
        create("span", { text: accord.label }),
        create("small", { text: `${Math.round(accord.width)}%` })
      );
      const track = create("div", { className: "fui-accord-track" });
      const fill = create("span", { className: "fui-accord-fill" });
      fill.style.setProperty("--fui-accord-width", `${accord.width}%`);
      fill.style.setProperty("--fui-accord-color", accord.color);
      track.append(fill);
      append(row, rowLabel, track);
      accords.append(row);
    });
    append(snapshot, ratingBlock, accordTitle, accords);
    append(hero, identity, bottle, snapshot);

    const description = buildDescription(data.description);
    append(masthead, toolbar, hero, description);

    const overview = create("div", { className: "fui-overview" });
    const notesView = buildNotesPanel(data.notes);
    const performanceView = buildDynamicPanel(
      "fui-performance",
      "03",
      "Rendimiento",
      "Duraci\u00f3n y estela seg\u00fan la comunidad"
    );
    append(overview, notesView, performanceView.section);

    const communityView = buildDynamicPanel(
      "fui-community",
      "04",
      "Valoraciones de usuarios",
      "Preferencias, ocasiones y perfil"
    );
    communityView.section.classList.add("fui-community");

    const footer = create("div", { className: "fui-footer" });
    append(
      footer,
      create("span", { text: "Fragrance UI / Vista enfocada" }),
      create("a", { text: "Leer todas las rese\u00f1as", attrs: { href: "#all-reviews" } })
    );

    append(shell, masthead, overview, communityView.section, footer);
    root.append(shell);

    renderEmptyDynamic(performanceView.body, "Cargando datos de rendimiento");
    renderEmptyDynamic(communityView.body, "Cargando valoraciones de usuarios");

    return {
      root,
      dynamicViews: {
        performance: performanceView.body,
        community: communityView.body
      }
    };
  }

  function buildMetric(value, label) {
    const metric = create("div", { className: "fui-metric" });
    append(metric, create("strong", { text: value }), create("span", { text: label }));
    return metric;
  }

  function buildPerfumers(perfumers) {
    if (!perfumers.length) {
      return null;
    }

    const section = create("div", { className: "fui-perfumers" });
    const list = create("div", { className: "fui-perfumer-list" });
    section.append(create("span", { className: "fui-perfumer-label", text: "Perfumista" }));

    perfumers.forEach((perfumer) => {
      const node = create(perfumer.url ? "a" : "span", {
        className: "fui-perfumer",
        attrs: perfumer.url ? { href: perfumer.url } : {}
      });
      if (perfumer.imageUrl) {
        node.append(
          create("img", {
            attrs: {
              src: perfumer.imageUrl,
              alt: "",
              loading: "lazy",
              width: "36",
              height: "36"
            }
          })
        );
      }
      node.append(create("span", { text: perfumer.name }));
      list.append(node);
    });

    section.append(list);
    return section;
  }

  function buildDescription(text) {
    const details = create("details", { className: "fui-description" });
    const summary = create("summary");
    append(
      summary,
      create("span", { text: "En pocas palabras" }),
      create("strong", { text: "Leer descripci\u00f3n" })
    );
    details.append(summary);
    details.append(
      create("p", {
        text: text || "La descripci\u00f3n de esta fragancia no est\u00e1 disponible."
      })
    );
    return details;
  }

  function buildNotesPanel(groups) {
    const section = create("section", {
      id: "fui-notes",
      className: "fui-panel fui-notes-panel"
    });
    const heading = buildPanelHeading(
      "02",
      "Pir\u00e1mide olfativa",
      "La composici\u00f3n, de arriba a fondo"
    );
    const body = create("div", { className: "fui-note-groups" });

    if (!groups.length) {
      body.append(
        create("p", {
          className: "fui-empty-copy",
          text: "No se pudieron leer las notas de esta fragancia."
        })
      );
    }

    groups.forEach((group, groupIndex) => {
      const groupNode = create("div", { className: `fui-note-group fui-note-${group.key}` });
      const label = create("div", { className: "fui-note-group-title" });
      append(
        label,
        create("span", { text: String(groupIndex + 1).padStart(2, "0") }),
        create("h3", { text: group.title })
      );
      const notes = create("div", { className: "fui-note-list" });

      group.notes.forEach((note) => {
        const node = create("a", {
          className: "fui-note",
          attrs: {
            href: note.url || "#",
            title: note.label
          }
        });
        if (note.imageUrl) {
          node.append(
            create("img", {
              attrs: {
                src: note.imageUrl,
                alt: "",
                loading: "lazy",
                width: "44",
                height: "44"
              }
            })
          );
        }
        node.append(create("span", { text: note.label }));
        notes.append(node);
      });
      append(groupNode, label, notes);
      body.append(groupNode);
    });

    append(section, heading, body);
    return section;
  }

  function buildDynamicPanel(id, number, title, subtitle) {
    const section = create("section", { id, className: "fui-panel" });
    const body = create("div", { className: "fui-dynamic-body" });
    append(section, buildPanelHeading(number, title, subtitle), body);
    return { section, body };
  }

  function buildPanelHeading(number, title, subtitle) {
    const heading = create("div", { className: "fui-panel-heading" });
    const copy = create("div");
    append(copy, create("h2", { text: title }), create("p", { text: subtitle }));
    append(heading, create("span", { text: number }), copy);
    return heading;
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
    container.replaceChildren();

    container.append(
      buildDistributionCard(
        "Longevidad",
        longevity,
        ["30 min - 1 h", "1 - 2 h", "3 - 6 h", "7 - 12 h", "M\u00e1s de 12 h"],
        "warm"
      ),
      buildDistributionCard(
        "Estela",
        sillage,
        ["Suave", "Moderada", "Intensa", "Enorme"],
        "cool"
      )
    );

    if (!hasValues(longevity) && !hasValues(sillage)) {
      renderEmptyDynamic(
        container,
        "Los datos de rendimiento a\u00fan no est\u00e1n disponibles"
      );
    }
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
    container.replaceChildren();

    container.append(
      buildDistributionCard(
        "Puntuaci\u00f3n",
        ratings,
        ["Me encanta", "Me gusta", "Indiferente", "No me gusta", "La odio"],
        "rose"
      ),
      buildDistributionCard(
        "Cuando usarlo",
        seasons,
        ["Invierno", "Primavera", "Verano", "Oto\u00f1o", "D\u00eda", "Noche"],
        "green",
        true
      ),
      buildDistributionCard(
        "Perfil percibido",
        gender,
        ["Femenino", "Femenino unisex", "Unisex", "Masculino unisex", "Masculino"],
        "blue"
      )
    );

    if (!hasValues(ratings) && !hasValues(seasons) && !hasValues(gender)) {
      renderEmptyDynamic(
        container,
        "Las valoraciones detalladas a\u00fan no est\u00e1n disponibles"
      );
    }
  }

  function buildDistributionCard(title, values, labels, tone, compareToMax = false) {
    const card = create("article", { className: `fui-distribution fui-tone-${tone}` });
    const total = values.reduce((sum, value) => sum + value, 0);
    const max = Math.max(...values, 1);
    const dominantIndex = values.indexOf(Math.max(...values));
    const header = create("div", { className: "fui-distribution-head" });
    const copy = create("div");
    append(
      copy,
      create("span", { text: title }),
      create("strong", {
        text: total && dominantIndex >= 0 ? labels[dominantIndex] : "Sin datos"
      })
    );
    append(
      header,
      copy,
      create("small", { text: total ? formatNumber(total) : "-" })
    );
    card.append(header);

    const bars = create("div", { className: "fui-bars" });
    values.forEach((value, index) => {
      const row = create("div", { className: "fui-bar-row" });
      const label = create("div", { className: "fui-bar-label" });
      append(
        label,
        create("span", { text: labels[index] }),
        create("small", { text: value ? formatNumber(value) : "0" })
      );
      const track = create("div", { className: "fui-bar-track" });
      const fill = create("span", { className: "fui-bar-fill" });
      const denominator = compareToMax ? max : total || 1;
      fill.style.setProperty(
        "--fui-bar-width",
        `${clamp((value / denominator) * 100, value ? 3 : 0, 100)}%`
      );
      track.append(fill);
      append(row, label, track);
      bars.append(row);
    });
    card.append(bars);
    return card;
  }

  function renderEmptyDynamic(container, message) {
    container.replaceChildren();
    const empty = create("div", { className: "fui-loading" });
    append(
      empty,
      create("span", { className: "fui-loading-mark" }),
      create("p", { text: message })
    );
    container.append(empty);
  }

  function monitorAggregateData(productRoot, views) {
    let completeDataLoaded = false;

    const readEncryptedData = async () => {
      try {
        const envelope = FragranceUICrypto.extractStatusEnvelope();
        if (!envelope) {
          return false;
        }

        const decoded = await FragranceUICrypto.decryptStatus(envelope);
        const status = decoded?.status || decoded;
        if (!status || Number(status.perfume_id) !== getPerfumeId()) {
          return false;
        }

        renderAggregate(status, views);
        completeDataLoaded = true;
        return true;
      } catch (error) {
        console.warn("Fragrance UI could not decrypt aggregate data", error);
        return false;
      }
    };

    const readRenderedWidgets = () => {
      if (completeDataLoaded) {
        return;
      }

      const fallback = collectRenderedAggregate(productRoot);
      if (fallback) {
        renderAggregate(fallback, views);
      }
    };

    void readEncryptedData();

    const observed = [
      productRoot.querySelector(".fui-native-ratings"),
      productRoot.querySelector("likes-rating-new"),
      productRoot.querySelector("seasons-rating-new"),
      productRoot.querySelector('lazy-section-new[section-id="performance"]'),
      productRoot.querySelector('lazy-section-new[section-id="demographics"]')
    ].filter(Boolean);
    let renderTimer;
    const observer = new MutationObserver(() => {
      window.clearTimeout(renderTimer);
      renderTimer = window.setTimeout(readRenderedWidgets, 150);
    });
    observed.forEach((node) => observer.observe(node, { childList: true, subtree: true }));
    window.setTimeout(readRenderedWidgets, 800);
    window.setTimeout(() => {
      if (completeDataLoaded) {
        return;
      }

      const fallback = collectRenderedAggregate(productRoot);
      if (!fallback) {
        renderEmptyDynamic(views.performance, "No se pudieron cargar los datos");
        renderEmptyDynamic(views.community, "No se pudieron cargar las valoraciones");
      }
    }, 5000);
    window.setTimeout(() => observer.disconnect(), 30000);
  }

  function collectRenderedAggregate(productRoot) {
    const ratingCards = [
      ...productRoot.querySelectorAll(".fui-native-ratings .tw-rating-card")
    ];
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
      return readInteger(countNode && countNode.textContent) || 0;
    });
    return hasValues(values) ? values : null;
  }

  function extractLastInteger(node) {
    const candidates = [...node.querySelectorAll("span")]
      .map((span) => readCompactCount(span.textContent))
      .filter((value) => value !== null);
    return candidates.at(-1) || 0;
  }

  function markOriginalContent(productRoot, top) {
    top.classList.add("fui-original-heading");
    const hero = top.nextElementSibling;
    hero?.classList.add("fui-original-hero");

    const monetization = hero?.nextElementSibling;
    if (
      monetization &&
      (monetization.querySelector("vue-encrypt-postscribe") ||
        monetization.querySelector(".freeStarFragrantica"))
    ) {
      monetization.classList.add("fui-monetization");
    }

    const aggregate = productRoot.querySelector('[itemprop="aggregateRating"]');
    const ratingsSection = findDirectProductChild(productRoot, aggregate);
    if (ratingsSection) {
      ratingsSection.id = ratingsSection.id || "fui-native-ratings";
      ratingsSection.classList.add("fui-native-ratings");
    }
  }

  function markPageLayout(productRoot) {
    const productColumn = productRoot.parentElement;
    const pageGrid = productColumn?.parentElement;
    const sidebar = document.getElementById("fragranticaes_perfume_mrec_1")?.parentElement;

    if (productColumn && pageGrid) {
      productColumn.classList.add("fui-product-column");
      pageGrid.classList.add("fui-page-grid");
    }

    if (sidebar && sidebar.parentElement === pageGrid) {
      sidebar.classList.add("fui-sidebar");
    }
  }

  function markPageRemainder(productRoot, dashboardRoot) {
    [...productRoot.children].forEach((child) => {
      if (child === dashboardRoot || child.matches("initialize-status-data")) {
        return;
      }

      child.setAttribute("data-fui-page-content", "");
      child.hidden = true;
    });
  }

  function wireInteractions(root, productRoot) {
    const button = root.querySelector(".fui-original-toggle");
    const setOriginalVisibility = (showing) => {
      document.body.classList.toggle("fui-show-original", showing);
      productRoot.querySelectorAll(":scope > [data-fui-page-content]").forEach((node) => {
        node.hidden = !showing;
      });
      if (button) {
        button.setAttribute("aria-pressed", String(showing));
        button.textContent = showing ? "Ocultar original" : "Mostrar original";
      }
    };

    button?.addEventListener("click", () => {
      setOriginalVisibility(!document.body.classList.contains("fui-show-original"));
    });

    root.querySelectorAll('a[href^="#"]').forEach((link) => {
      link.addEventListener("click", (event) => {
        const target = document.querySelector(link.getAttribute("href"));
        if (!target) {
          return;
        }
        event.preventDefault();
        if (target.closest("[data-fui-page-content][hidden]")) {
          setOriginalVisibility(true);
        }
        window.requestAnimationFrame(() => {
          target.scrollIntoView({ behavior: "smooth", block: "start" });
        });
      });
    });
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
      if (value !== null && value !== undefined && value !== "") {
        node.setAttribute(name, String(value));
      }
    });
    return node;
  }

  function append(parent, ...children) {
    children.filter(Boolean).forEach((child) => parent.append(child));
    return parent;
  }

  function findDirectProductChild(productRoot, node) {
    let current = node;
    while (current && current.parentElement !== productRoot) {
      current = current.parentElement;
    }
    return current && current.parentElement === productRoot ? current : null;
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
    if (!brand || !title.toLocaleLowerCase().endsWith(brand.toLocaleLowerCase())) {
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

  function safeUrl(value) {
    if (!value) {
      return "";
    }
    try {
      const url = new URL(value, window.location.href);
      return ["http:", "https:"].includes(url.protocol) ? url.href : "";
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
