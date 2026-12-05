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

You can also choose starting hearts (`1`, `3`, `5`, `∞` unlimited, or any custom count up to `99`).

## How to play

1. Choose a preset difficulty (or **Custom** grid size) and starting hearts, then select **PLAY**.
2. Tap an arrow whose forward path to the edge of the board is unobstructed to release it.
3. If another arrow blocks its path, the tapped arrow bumps back and costs one heart (unless Unlimited Hearts is active).
4. Clear all arrows from the board before running out of hearts.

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
- **`Esc`**: Close Settings or confirmation dialog.

## Features

- **Guaranteed-solvable RNG**: Every preset and custom board is generated with a valid escape order.
- **60fps+ PixiJS renderer**: Smooth panning, zooming, and arrow animations even on large `150×150` grids.
- **Custom boards & hearts**: Configure any grid size (`1×1` to `999×999`) and heart count.
- **Audio & accessibility**: Separate music and SFX volume sliders, haptics toggle, reduced motion toggle, and customizable arrow tail/size.

## Development

Built with React, PixiJS, Vite, and Tailwind CSS.

```bash
npm install
npm run dev    # start local dev server
npm run lint   # typecheck with tsc --noEmit
npm run build  # build production bundle into dist/
```

## License

Licensed under the [GNU General Public License v3.0](LICENSE).

<details>
<summary><sub>Credits</sub></summary>

- <sub>Code: AI-generated with Gemini 4 Neon and Hydrogen in Antigravity.</sub>

</details>
