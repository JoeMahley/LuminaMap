# LuminaMap — Architectural Projection Mapping Studio

Lightweight, zero-dependency browser-based architectural projection mapping studio in Vanilla ES Modules, WebGL2, HTML5 Canvas, and CSS. Works offline as an installable Progressive Web App (PWA) or locally via `run.bat`.

## Highlights
- **Dual-Window Sync (`index.html` + `output.html`):** Real-time `BroadcastChannel` + `IndexedDB` media sync with pure `#000000` borderless projector output (zero overlays, zero outlines, zero labels).
- **Project House Photo & 4-Corner Calibration:** Trace surfaces indoors on a flat house photo (`Fit` uncropped or `Crop` fill), then project the photo live onto your house, warp with 4 master corners or side perspective handles (`Pinch` / `Widen` / `Alt+Drag`), and click **✓ Save Calibration**.
- **Mapping Surfaces & Photoshop-Style Controls:** Perspective-correct Quads, freeform N-point Polygons, `3×3`/`4×4`/`5×5` Catmull-Rom curved Grids, Z-ordered Blackout Masks, click-and-drag viewport panning, `Shift+Click` add point, `Alt+Click` remove point, and `Arrow` (`1px`) / `Shift+Arrow` (`10px`) / `Ctrl+Arrow` (`0.25px`) micro-nudging.
- **Shaders & Architectural Physics Tricks:** Neon Perimeter Outline Tracer, Gradient, Plasma, Weather, Starfield, Brick Pulse, Window Bounce, Sill Waterfall, Laser Ricochet, Holiday Snowdrift (continuous growing static snow mounds & icicles), Bouncing Ornaments, Festive Fireworks, and 3 Gingerbread House animations (Piping Bag Frosting, Gumdrops & Peppermints, Candy Canes & Cookies).
- **Offline H.264 MP4 Export (`1280×800` default):** Exports calibrated, pure projector output directly to `.mp4` (`avc1`) via WebCodecs + built-in ISO-BMFF muxer.

## Running LuminaMap
- **Hosted Web App (Recommended):** Open your GitHub Pages / Cloudflare Pages URL in Chrome or Edge. Click the **Install** icon in the address bar to add LuminaMap as a standalone offline desktop app (works outdoors with no Wi-Fi!).
- **Local Fallback:** Double-click `run.bat` (or run `python server.py`).

## Adding or Fine-Tuning Animations (`js/animations/`)
Each physics animation lives in its own standalone file under `js/animations/`:
- `window-bounce.js`, `sill-waterfall.js`, `laser-ricochet.js`
- `holiday-snowdrift.js`, `holiday-ornaments.js`, `holiday-fireworks.js`
- `gingerbread-frosting.js`, `gingerbread-gumdrops.js`, `gingerbread-canes.js`

To add a brand-new animation:
1. Duplicate any file in `js/animations/` and customize `id`, `name`, `params`, `step()`, and `render()`.
2. Import and add it to `PHYSICS_ANIMATIONS` in `js/animations/index.js` (and add its path to `APP_SHELL` in `sw.js`).
3. Commit and push to GitHub—the live web app updates automatically!

## Privacy Note
All house photos, videos, calibrations, and `.json` project saves stay **100% local in your browser** (`IndexedDB` & `localStorage`) and are never uploaded to any server.
