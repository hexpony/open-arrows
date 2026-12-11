# Privacy Policy

Open Arrows is an open-source game that generates and runs puzzles on your device. This policy describes the current source in this repository. A previously published release may have different behavior; consult the policy at that release's Git tag. Separate websites and services used to host or distribute the game have their own policies.

## In brief

- No account is needed.
- Preferences and one unfinished run are saved locally using browser `localStorage`.
- The game does not send gameplay telemetry, saved runs, or preferences to a game operator and does not include advertising or tracking cookies.
- Fonts and audio are bundled with the current source's build. Loading a hosted copy or opening GitHub links still involves network connections, as described below.

## Data saved by the game

The game uses two storage keys:

| Storage key | Saved data | Purpose |
| --- | --- | --- |
| `open-arrows:v1.2` | Chosen difficulty; custom-board mode, width, and height; starting heart count; music and sound-effect toggles and volumes; haptics; reduced motion; arrow tail style and size | Restore your preferences |
| `open-arrows:run:v1` | Save-schema and generator versions; puzzle seed; the run's difficulty, dimensions, and starting hearts; remaining hearts; elapsed seconds; removed arrow IDs; moves and mistakes | Restore one unfinished puzzle through Continue |

The game does not keep a persistent high-score table, completed-run history, account profile, or cloud backup. Completing or losing a run clears its saved-run entry. A new puzzle replaces the unfinished run after generation succeeds. Invalid or incompatible saved runs are ignored or rejected during restoration.

Local storage belongs to the current site origin and browser profile. It is not synchronized by the game between devices or browsers. Saving is best effort: browser settings, private browsing behavior, storage limits, or clearing site data can prevent saving or remove progress. When a run cannot be saved, the game displays a warning. You can remove both entries by clearing this site's data in your browser settings; this also removes preferences and cannot be undone by the game.

The game does not ask you for an account, name, email address, precise location, or payment information. It generates levels and game content locally on your device.

## Connections outside the game

The current build includes its scripts, worker, images, audio, and font files. A hosted copy loads these files from the website or its configured asset host. There is no request to Google Fonts or a separate audio service in the current source.

Once the required files are available, puzzle generation and gameplay run on your device. The game does not include a service worker or offline-installation cache, so a fresh load or reload of a hosted copy may still need a connection to its host. A complete downloaded bundle can be served locally without an external connection.

- **GitHub links:** The game links to the [project repository](https://github.com/hexpony/open-arrows) and its privacy-policy page. Opening these links connects to GitHub, which may process technical information such as your IP address and browser/device information under its own privacy practices.
- **Web Hosting:** If you play a web-hosted copy of Open Arrows, your browser must connect to that host to load the game files. The site operator or hosting provider may process technical connection information, such as IP addresses and request logs, which is separate from the game's local storage and governed by the host's policies.
- **Issue Reporting:** If you submit feedback or bug reports on GitHub, the text and attachments you choose to share are public and handled by GitHub under their terms and privacy statement.

## Device access and changes

The game does not request personal information from players. Local saved data is protected by the security of your device and browser profile; people or software with access to that profile may be able to read or change its local storage.

Open Arrows is free and open-source software licensed under the **GNU General Public License v3.0 (GPLv3)**. If the game's data practices change, this policy may be updated accordingly.
