/**
 * LuminaMap — Modular Physics Animations Registry
 *
 * To add a brand-new animation:
 *  1. Create a new file in js/animations/ (copy any existing one as a template).
 *  2. Import it below and add it to PHYSICS_ANIMATIONS.
 *  It will automatically appear in the Inspector dropdown, WebGL2 renderer,
 *  Projector Output, and 1280x800 MP4 exporter!
 */

import windowBounce from './window-bounce.js';
import sillWaterfall from './sill-waterfall.js';
import laserRicochet from './laser-ricochet.js';
import holidaySnowdrift from './holiday-snowdrift.js';
import holidayOrnaments from './holiday-ornaments.js';
import holidayFireworks from './holiday-fireworks.js';
import gingerbreadFrosting from './gingerbread-frosting.js';
import gingerbreadGumdrops from './gingerbread-gumdrops.js';
import gingerbreadCanes from './gingerbread-canes.js';
import christmasWonderland from './christmas-wonderland.js';

export const PHYSICS_ANIMATIONS = [
  windowBounce,
  sillWaterfall,
  laserRicochet,
  holidaySnowdrift,
  holidayOrnaments,
  holidayFireworks,
  gingerbreadFrosting,
  gingerbreadGumdrops,
  gingerbreadCanes,
  christmasWonderland,
];

export const PHYSICS_ANIMATION_MAP = new Map(
  PHYSICS_ANIMATIONS.map((anim) => [anim.id, anim])
);
