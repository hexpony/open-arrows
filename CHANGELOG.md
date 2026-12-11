# Changelog

## Unreleased

These changes are in the development source and are not included in the published `v1.0.0` download.

### Gameplay and recovery

- Generate boards in a Web Worker, with cancellation and visible error recovery. Stale generation results and delayed outcomes cannot replace or end a newer run.
- Save one unfinished run locally and restore it through Continue, including its seed, configuration, removed arrows, hearts, timer, moves, and mistakes. Validate the saved schema and regenerated board before restoring it.
- Preserve the full unsigned 32-bit seed in its display code and make restart reproduce the generated board.
- Handle very small and one-cell-wide custom boards, with a solvable fallback when generation quality targets cannot be met.
- Keep blocked arrows visible when blocker-flash and bump animations overlap. Preserve logical progress independently of animation timing.
- Make Reduced Motion apply to hints, camera movement, arrow escapes, and UI animation. Allow large custom boards to zoom to a readable scale.

### Assets and distribution

- Retry failed sound effects with a cooldown and a finite request budget, while keeping successfully loaded sounds cached. An explicit sound-effect toggle starts a fresh retry budget.
- Resolve public assets against the deployment base and support `PUBLIC_BASE_PATH` for subdirectory hosting.
- Bundle Fredoka and JetBrains Mono locally, preserving the font families and weights without external Google Fonts requests. Include their license texts in the web bundle.
- Permit browser zoom outside the game canvas and remove global touch-gesture suppression.
- Remove unused template dependencies and the unused `src/assets` copy plugin. Document how to serve the web ZIP and the limits of offline reloads.

### Validation and documentation

- Enable JavaScript checking through `checkJs`, using gradual typing.
- Add Node regression tests for generator invariants, deterministic restart, worker lifecycle, saves, engine state, reduced motion, audio retries, and deployment URLs.
- Add browser smoke tests and use Bun 1.4.5 with Node.js 24 for the documented development workflow.
- Describe the actual preference and run-storage fields in the privacy policy and remove the universal frame-rate claim.

## 1.0.0

The initial published release provides the PixiJS puzzle game, preset and custom boards, configurable hearts, audio controls, and a downloadable static web bundle.

[Release and download](https://github.com/hexpony/open-arrows/releases/tag/v1.0.0)
