/** Delivery bike of the loading screen, facing right. The wheel is its own drawing so it can turn. */
export const BIKE = { width: 120, height: 84, wheel: 24, wheelX: [16, 84], wheelY: 58 };

export const WHEEL_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.8" fill="#fff" stroke="#08264f" stroke-width="4"/><path d="M12 5v14M5.9 8.5l12.200 7M5.900 15.500l12.200-7" stroke="#9fb0c6" stroke-width="1.300"/><circle cx="12" cy="12" r="2.600" fill="#08264f"/></svg>`;

export const BIKE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 84" fill="none" stroke-linecap="round" stroke-linejoin="round">
<path d="M12 22L20 1l5 2-7 19z" fill="#d9a066"/><path d="M20 1l5 2-.8 2.200-5-2z" fill="#b87f45"/>
<path d="M26 22V7" stroke="#9fb0c6" stroke-width="4.500"/><path d="M33 22V11" stroke="#7d8aa0" stroke-width="4.500"/>
<rect x="4" y="18" width="38" height="28" rx="4" fill="#08264f"/><path d="M4 26h38" stroke="#fff" stroke-opacity=".25" stroke-width="1.500"/><rect x="15" y="31" width="16" height="8" rx="2" fill="#fff"/><path d="M19 35h8" stroke="#f26522" stroke-width="2.400"/>
<path d="M28 70h30" stroke="#5b6b82" stroke-width="4"/>
<path d="M14 58c0-7 6-10 13-10h30c5 0 7 3 8 7l1.500 6H80l6-26" stroke="#f26522" stroke-width="5"/>
<path d="M14 58c0-7 6-10 13-10h30c5 0 7 3 8 7l2 8H42c-2-7-7-11-14-11-6 0-11 2-14 6z" fill="#f26522"/>
<path d="M86 34l9 34" stroke="#5b6b82" stroke-width="4"/><path d="M84 61c2-6 8-9 14-7 5 1 8 4 10 8-7-4-15-5-24-1z" fill="#f26522"/>
<path d="M80 62l6-28 5 1-3 27z" fill="#f26522"/><circle cx="91.500" cy="39" r="3" fill="#ffe3a8"/>
<path d="M44 46.500h17" stroke="#0b2447" stroke-width="5"/>
<path d="M53 42l16 3 4 14" stroke="#0b2447" stroke-width="8"/><path d="M72 61h7" stroke="#08264f" stroke-width="5"/>
<path d="M53 41l5-18" stroke="#3b6fb6" stroke-width="13"/><path d="M59 24l9 11 15-2" stroke="#2f5d9e" stroke-width="5.500"/>
<path d="M82 33l7-3" stroke="#0b2447" stroke-width="3.500"/><circle cx="83.500" cy="33" r="2.800" fill="#e8b48c"/>
<path d="M63 15.500l-1 4" stroke="#e8b48c" stroke-width="5"/><circle cx="65" cy="10.500" r="6.500" fill="#e8b48c"/>
<path d="M56 11.500C56 5 60 1.500 65 1.500S73.500 5 73.500 9H66c-1.500 0-2 1-2 2.500V15c-4 1-8 0-8-3.500z" fill="#f26522"/><path d="M67 9h7.500" stroke="#0b2447" stroke-width="2"/>
</svg>`;
