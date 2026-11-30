/* Balance settings. Edit these to tune the game. */

/** underground: lantern drain per second, hunger/thirst multipliers, speed in the dark, supplies below */
export const UB = {
  lantern: 0.5,
  hunger: 1.6,
  wade: 1.35,
  dark: 0.55,
  loot: 15,
  battery: 30,
  sleep: 1.35,
  dead: 0.55,
};

/** food distribution: opening hours, queue speed, stock, scramble */
export const DC = {
  open: 8,
  close: 15,
  step: 4.2,
  ahead: 7,
  stock: 10,
  breakUp: 0.4,
  waves: 2,
  perWave: 7,
};

/** night looters: how strong shouting, light and the pot are */
export const RC = {
  chance: 0.5,
  wake: 0.45,
  shout: 0.22,
  shoutR: 13,
  shoutCd: 2.5,
  bang: 0.34,
  bangR: 18,
  bangCd: 5.5,
  nervous: 0.015,
  calm: 0.03,
  light: 0.14,
  lightR: 11,
  steal: 5,
  away: 0.35,
};

/** donkey cart: how often, speed, hours */
export const KC = { gap: [70, 140], speed: 5.2, from: 6, to: 20, wait: 14, hunger: 0.5, seen: 0.5 };

/** air strikes: frequency, warning time, damage radius */
export const AS = { gap: [75, 150], night: 0.75, warn: 7, lethal: 9, reach: 24 };
