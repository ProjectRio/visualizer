// Host-independent park. Both the OBS driver and the frontend own their
// camera, clock and WebGLRenderer. Neither needs to know how a park is drawn.
import { buildStadium } from './stadium.js';
import { buildHazards } from './hazards.js';
import { buildInfield } from './diamond.js';

export function buildPark(json, theme, options = {}) {
  const built = buildStadium(json, theme, options);
  const { gardenSurfaces, jungleSurfaces } = built;
  const hazards = buildHazards(json.Park, theme, { ...options, gardenSurfaces, jungleSurfaces, channelHeight:built.channelHeight, castleSurfaces: built.castleSurfaces });
  built.group.add(hazards.group);
  if (built.village) {
    const sails = hazards.group.getObjectByName('mill-sails');
    // Retain the pyrio axle position, now relative to the tower pivot.
    if (sails) built.village.tower.attach(sails);
  }
  built.glow.push(...hazards.glow);
  built.pulsing.push(...hazards.pulsing);
  const boxes = buildInfield(built.group, json, theme, { ...options, jungleSurfaces });
  hazards.update(0);
  return { ...built, hazards, boxes };
}
