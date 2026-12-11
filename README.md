<p align="center">
  <img src="public/open-arrows.png" alt="Open Arrows logo" width="96" />
</p>

<h1 align="center">Open Arrows</h1>

<p align="center">
  Minimalist arrow-escape puzzle game powered by PixiJS with guaranteed-solvable procedural levels.
</p>

Tap arrows whose path is clear to slide them off the board. Every generated board is guaranteed solvable—no guessing required.

<div align="center">

## Download

Latest release: **[v1.0.0](https://github.com/hexpony/open-arrows/releases/tag/v1.0.0)** · [All releases](https://github.com/hexpony/open-arrows/releases)

### Web

<a href="https://github.com/hexpony/open-arrows/releases/download/v1.0.0/open-arrows-v1.0.0-web.zip"><img src="docs/badges/web.svg" alt="Download web static bundle" width="190" height="48"></a>

</div>

The published `v1.0.0` download predates the changes in [Unreleased](CHANGELOG.md#unreleased), including Continue, cancellable generation, and self-hosted fonts. The rest of this README describes the current development source.

### Run a downloaded web bundle

Extract the ZIP and serve the extracted directory with a static web server. For example, run this command **inside the directory containing `index.html`** if Python 3 is installed:

```bash
python3 -m http.server 8080 --bind 127.0.0.1
```

Then open [http://127.0.0.1:8080/](http://127.0.0.1:8080/). Opening `index.html` directly with `file://` is not supported; use a static server so modules and game assets load correctly. The published ZIP is configured for the root of the web server; see [Deployment](#deployment) to build for a subdirectory.

## Screenshots

<table>
  <tr>
    <td align="center">
      <img src="docs/screenshots/mobile-menu.png" alt="Start menu on mobile" width="240" />
      <br />
      <sub>Start menu</sub>
    </td>
    <td align="center">
      <img src="docs/screenshots/mobile-gameplay.png" alt="Gameplay on mobile" width="240" />
      <br />
      <sub>Gameplay</sub>
    </td>
    <td align="center">
      <img src="docs/screenshots/mobile-settings.png" alt="Settings on mobile" width="240" />
      <br />
      <sub>Settings</sub>
    </td>
  </tr>
</table>

## Difficulties

| Level | Difficulty | Grid size |
| --- | --- | --- |
| 1 | Easy | 14×10 |
| 2 | Casual | 18×14 |
| 3 | Normal | 24×20 |
| 4 | Tricky | 32×28 |
| 5 | Hard | 44×38 |
| 6 | Very Hard | 60×54 |
| 7 | Expert | 84×76 |
| 8 | Insane | 112×104 |
| 9 | Impossible | 150×150 |
| Custom | Custom | 1–999 × 1–999 |

You can also choose a starting heart count from `1` to `99`, or `∞` for unlimited hearts.

Large custom boards require more generation time and memory. Generation runs in a Web Worker, and the loading screen has a Cancel button. Frame rate and loading time depend on the device and board; choose a smaller board if performance is poor.

## How to play

1. Choose a preset difficulty (or **Custom** grid size) and starting hearts, then select **PLAY**.
2. Tap an arrow whose forward path to the edge of the board is unobstructed to release it.
3. If another arrow blocks its path, the tapped arrow bumps back and costs one heart (unless Unlimited Hearts is active).
4. Clear all arrows from the board before running out of hearts.

### Continue an unfinished puzzle

An unfinished run is saved in your browser. Select **CONTINUE** on the home screen to restore its board, remaining arrows, hearts, elapsed time, moves, and mistakes. Returning to the menu preserves the run. Starting another puzzle replaces it after the new board is ready, and winning or losing clears the completed run.

Saving depends on browser storage being available. If a save warning appears, keep the page open to preserve the in-memory run. Clearing site data removes saved progress and preferences. Saves are local to the same browser profile and site address; they do not sync between devices. See the [Privacy Policy](PRIVACY-POLICY.md) for the exact stored data.

## Controls

### Touch

- **Tap**: Release an arrow.
- **Drag and pinch**: Pan across the board and zoom in or out.
- **Bottom dock**: Hint, toggle grid, and reset camera.

### Mouse and keyboard

- **Click**: Release an arrow.
- **Drag / Scroll wheel / `+` `-`**: Pan and zoom the board.
- **`H`**: Use a hint.
- **`G`**: Toggle grid overlay.
- **`0`**: Reset camera zoom and position.
- **`R` / `N`**: Restart current level / generate a new random level.
- **`Esc`**: Cancel generation, or close Settings or a confirmation dialog.

## Features

- **Guaranteed-solvable RNG**: Every preset and custom board is generated with a valid escape order.
- **PixiJS renderer**: Pan, zoom, and animate arrows, with a readable zoom range for large custom boards.
- **Custom boards & hearts**: Configure any grid size (`1×1` to `999×999`) and heart count.
- **Autosave & Continue**: Resume one unfinished puzzle with its progress and original configuration.
- **Cancellable generation**: Create levels off the UI thread, cancel a slow request, and recover from generation errors.
- **Audio & accessibility**: Separate music and SFX volume sliders, haptics toggle, reduced motion for both the board and UI, and customizable arrow tail/size.
- **Bundled assets**: Audio and the Fredoka/JetBrains Mono fonts are included in the build, without external font-service requests.

## Development

Built with React, PixiJS, Vite, and Tailwind CSS.

Use **Bun 1.4.5** and **Node.js 24**, matching the CI environment. Bun and the committed `bun.lock` are the canonical installation path.

```bash
bun install --frozen-lockfile
bun run dev        # development server on port 3000
bun run typecheck  # TypeScript checks JS/JSX through checkJs
bun run test       # Node regression tests
bun run build      # production bundle in dist/
bun run check      # typecheck, Node tests, and production build
```

`checkJs` is enabled for the application, with gradual typing rather than strict mode. The `lint` script is a compatibility alias for type checking; it does not run a separate style linter.

The Node suite covers generator geometry and solvability, deterministic restart, small and narrow custom boards, worker cancellation/error handling, saved-run validation, engine state/animation regressions, audio retries, and asset URLs. Browser smoke tests exercise the built application:

```bash
bunx playwright install chromium
bun run test:e2e
```

Run the browser tests separately from `bun run check`. On Linux machines missing browser system libraries, use Playwright's `install --with-deps chromium` setup command.

## Deployment

Build with `bun run build` and publish the contents of `dist/` to a static host. The default base path is `/`, suitable for a site served at the root of its domain. For local inspection of a build, run `bun run preview` and open the URL it prints.

For a subdirectory such as `https://example.com/open-arrows/`, build with the matching `PUBLIC_BASE_PATH`:

```bash
PUBLIC_BASE_PATH=/open-arrows/ bun run build
PUBLIC_BASE_PATH=/open-arrows/ bun run preview
```

These environment-variable examples use a POSIX shell. `PUBLIC_BASE_PATH` can also be set in a local `.env.production` file. Deploy the resulting files at the same subdirectory. Public assets, audio, fonts, and worker bundles use the configured base; changing the hosting path requires a matching build.

The current source makes no external font or audio service requests. A complete bundle served on your own device can be played without an internet connection. There is no service worker or installable offline cache: reopening a web-hosted copy while offline depends on what the browser has cached, so offline reloads are not guaranteed.

## License

Licensed under the [GNU General Public License v3.0](LICENSE).

Third-party audio and font credits are listed in [NOTICE](NOTICE). Font license texts are included in `public/licenses/` and in the built web bundle under `licenses/`.

<details>
<summary><sub>Credits</sub></summary>

- <sub>Code: AI-generated with Gemini 4 Neon and Hydrogen in Antigravity.</sub>

</details>
