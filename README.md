<p align="center">
  <img src="icons/128.png" width="72" height="72" alt="">
</p>

<h1 align="center">Fragrance UI</h1>

<p align="center">
  A quieter way to explore Fragrantica Spain in Chrome and Brave.<br>
  See the notes, accords and community ratings together, with the original page one click away.
</p>

<p align="center">
  <a href="#install"><strong>Install</strong></a> &nbsp;·&nbsp;
  <a href="docs/compact.png">Compact view</a> &nbsp;·&nbsp;
  <a href="#privacy">Privacy</a> &nbsp;·&nbsp;
  <a href="#development">Development</a>
</p>

[![Fragrance UI showing Terre d’Hermès, its citrus and woody accords, note pyramid and community charts](docs/desktop.png)](docs/desktop.png)

## Explore a fragrance

- **Start with the scent.** See the bottle, perfumer, release year and rating. Expand *Descripción* for the full story or *Más acordes* for longer accord lists.
- **Follow the notes.** Browse the opening, heart and base. Select an ingredient to visit its Fragrantica page.
- **Read the votes.** Compare longevity and sillage, then see which seasons and times of day people prefer. Accord percentages reflect relative bar lengths on the site.
- **Join the conversation.** *Reseñas* jumps to the original reviews. *Mostrar original* restores the full page for voting and browsing. Choose *Volver al resumen* to return.

<details>
  <summary>See the layout in a narrow browser window</summary>
  <p align="center">
    <img src="docs/compact.png" width="355" alt="Compact layout with the bottle beside the perfume name and charts stacked below the notes">
  </p>
</details>

The screenshots show the extension running on a local example based on [Terre d’Hermès on Fragrantica](https://www.fragrantica.es/perfume/Hermes/Terre-d-Hermes-17.html). They use public product and ingredient images with illustrative vote data.

## Install

1. Download the **fragrance-ui** ZIP from the **Assets** section of [GitHub Releases](../../releases). Choose the extension ZIP and skip GitHub’s source archives.
2. Open `chrome://extensions` in Chrome or `brave://extensions` in Brave. Turn on **Developer mode**.
3. Drag the ZIP from your file manager onto the extensions page. If your browser does not accept ZIPs, extract it to a permanent folder, click **Load unpacked** and select the folder containing `manifest.json`.
4. Open or refresh a [perfume page](https://www.fragrantica.es/perfume/Hermes/Terre-d-Hermes-17.html).

The interface is in Spanish and runs only on `https://*.fragrantica.es/perfume/*`. It targets desktop browsers based on Chromium 111 or newer. ZIP drag and drop was tested in Chrome for Testing on Linux.

GitHub installations require manual updates. For an unpacked installation, replace the files in the same folder and click **Reload** on the extensions page. For a ZIP installation, remove the old copy before dropping in the new one. See [Chrome’s distribution guide](https://developer.chrome.com/docs/extensions/how-to/distribute) for store installation options.

## Privacy

Fragrance UI reads the current perfume page and processes its aggregate votes locally using Web Crypto. It can also read the rendered voting widgets. The browser may load images referenced by the page. The extension has no analytics, account, background service or persistent storage. It requests no additional extension API permissions.

Focus mode hides the sidebar and ad placements visually. Fragrantica’s own scripts and network requests can still run.

## Development

Load the repository root with **Load unpacked** to work on the extension directly. No build step is required. After editing a file, reload the extension and refresh the perfume tab.

The browser tests use synthetic pages and a temporary profile. With Node.js 24 installed, run

```sh
npm ci
npx playwright install chromium
npm test
```

To build a ZIP and a SHA-256 checksum in `dist/`, run

```sh
python3 scripts/package.py
```

The [release workflow](.github/workflows/release.yml) checks the packaged extension on pull requests and pushes to `main`. To publish a release, update the version in `manifest.json` and push the matching tag (for example, `v0.6.0`). GitHub Actions publishes the ZIP and checksum only after the browser tests pass and the tag matches.

Fragrance UI is an independent project with no affiliation with Fragrantica.
