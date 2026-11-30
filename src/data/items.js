/** item kinds: [display name, colour] */
export const ITEM = {
  food: ['can of beans', 0xa87b52],
  bread: ['bread', 0xc99a63],
  water: ['water', 0x6f9dc0],
  med: ['bandages', 0xf2ece2],
  bat: ['batteries', 0x5d544b],
  keep: ['', 0x4c86b6],
  pistol: ['pistol', 0x3f3830],
  rifle: ['rifle', 0x3f3830],
  grenade: ['grenade', 0x55573f],
  apple: ['apple', 0xb03a2e],
  dates: ['dates', 0x5d3a1a],
  cheese: ['cheese', 0xe7c86a],
  chocolate: ['chocolate', 0x4b2e1e],
  knife: ['knife', 0x9aa5b1],
  crowbar: ['crowbar', 0x8a7a5c],
};

export const FOOD_KINDS = new Set(['food', 'bread', 'apple', 'dates', 'cheese', 'chocolate']);

/* weapons can be found and carried, never fired: they are a burden to trade away or have buried */
export const ARMS = {
  pistol: { rations: 2, seen: 1.12 },
  rifle: { rations: 4, seen: 1.3 },
  grenade: { rations: 1, seen: 1.08 },
  knife: { rations: 1, seen: 1.05 },
  crowbar: { rations: 2, seen: 1.1 },
};
export const ARM_KINDS = [
  'pistol',
  'rifle',
  'grenade',
  'knife',
  'crowbar',
  'pistol',
  'grenade',
  'knife',
  'crowbar',
  'rifle',
  'pistol',
  'grenade',
];
