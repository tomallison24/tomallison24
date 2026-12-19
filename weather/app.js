// weather's own script, moved out of index.html so the page's
// Content-Security-Policy can allow only this site's own files (script-src 'self').
// Two designs, picked in Settings > Design (the sheet the place name opens): Vintage (the default) and Standard
// (Sea glass), kept on this phone (../home/design.js, as in Clock). Vintage draws in the Retro
// colours (CSS variables from index.html's #vintage block) with a sky of flat shapes; Standard,
// Weather's own glowing colours and gradient skies. Everything else is the same in both.
'use strict';
// Refuse to run inside another site's frame; this same site may (see Mail's app.js for why).
if (window.top !== window.self && (() => { try { return window.top.location.origin !== location.origin; } catch { return true; } })()) {
  document.body.textContent = 'Weather can’t be opened inside another page.';
  throw new Error('Weather refuses to run inside a frame');
}
// Which design is on (design.js), read at each draw, and the screen and any open sheet redrawn on a change
// (aos:design, at the bottom). vintage(): a flat design - Vintage, or Layers and Tron, which repaint it.
const look = () => (window.aosDesign ? aosDesign.get() : 'vintage');
const vintage = () => look() !== 'glass';
const pearl = () => look() === 'layers';   // Pearl (its id is Layers'): the weather drawn in lines of light (PEARL, below)
// The data (NWS, Open-Meteo) is in data.js, shared with Home's weather pill.
const { SEV, getJSON, ymd, inUS, fetchBase, store } = WXD;   // store: wx.* in localStorage (data.js has the same one); the rest of WXD is data.js's own

// ---- MDI paths (@mdi/js 7.4.47), inlined so the app draws offline ----
const MDI = {"weather-sunny":"M12,7A5,5 0 0,1 17,12A5,5 0 0,1 12,17A5,5 0 0,1 7,12A5,5 0 0,1 12,7M12,9A3,3 0 0,0 9,12A3,3 0 0,0 12,15A3,3 0 0,0 15,12A3,3 0 0,0 12,9M12,2L14.39,5.42C13.65,5.15 12.84,5 12,5C11.16,5 10.35,5.15 9.61,5.42L12,2M3.34,7L7.5,6.65C6.9,7.16 6.36,7.78 5.94,8.5C5.5,9.24 5.25,10 5.11,10.79L3.34,7M3.36,17L5.12,13.23C5.26,14 5.53,14.78 5.95,15.5C6.37,16.24 6.91,16.86 7.5,17.37L3.36,17M20.65,7L18.88,10.79C18.74,10 18.47,9.23 18.05,8.5C17.63,7.78 17.1,7.15 16.5,6.64L20.65,7M20.64,17L16.5,17.36C17.09,16.85 17.62,16.22 18.04,15.5C18.46,14.77 18.73,14 18.87,13.21L20.64,17M12,22L9.59,18.56C10.33,18.83 11.14,19 12,19C12.82,19 13.63,18.83 14.37,18.56L12,22Z","weather-night":"M17.75,4.09L15.22,6.03L16.13,9.09L13.5,7.28L10.87,9.09L11.78,6.03L9.25,4.09L12.44,4L13.5,1L14.56,4L17.75,4.09M21.25,11L19.61,12.25L20.2,14.23L18.5,13.06L16.8,14.23L17.39,12.25L15.75,11L17.81,10.95L18.5,9L19.19,10.95L21.25,11M18.97,15.95C19.8,15.87 20.69,17.05 20.16,17.8C19.84,18.25 19.5,18.67 19.08,19.07C15.17,23 8.84,23 4.94,19.07C1.03,15.17 1.03,8.83 4.94,4.93C5.34,4.53 5.76,4.17 6.21,3.85C6.96,3.32 8.14,4.21 8.06,5.04C7.79,7.9 8.75,10.87 10.95,13.06C13.14,15.26 16.1,16.22 18.97,15.95M17.33,17.97C14.5,17.81 11.7,16.64 9.53,14.5C7.36,12.31 6.2,9.5 6.04,6.68C3.23,9.82 3.34,14.64 6.35,17.66C9.37,20.67 14.19,20.78 17.33,17.97Z","weather-partly-cloudy":"M12.74,5.47C15.1,6.5 16.35,9.03 15.92,11.46C17.19,12.56 18,14.19 18,16V16.17C18.31,16.06 18.65,16 19,16A3,3 0 0,1 22,19A3,3 0 0,1 19,22H6A4,4 0 0,1 2,18A4,4 0 0,1 6,14H6.27C5,12.45 4.6,10.24 5.5,8.26C6.72,5.5 9.97,4.24 12.74,5.47M11.93,7.3C10.16,6.5 8.09,7.31 7.31,9.07C6.85,10.09 6.93,11.22 7.41,12.13C8.5,10.83 10.16,10 12,10C12.7,10 13.38,10.12 14,10.34C13.94,9.06 13.18,7.86 11.93,7.3M13.55,3.64C13,3.4 12.45,3.23 11.88,3.12L14.37,1.82L15.27,4.71C14.76,4.29 14.19,3.93 13.55,3.64M6.09,4.44C5.6,4.79 5.17,5.19 4.8,5.63L4.91,2.82L7.87,3.5C7.25,3.71 6.65,4.03 6.09,4.44M18,9.71C17.91,9.12 17.78,8.55 17.59,8L19.97,9.5L17.92,11.73C18.03,11.08 18.05,10.4 18,9.71M3.04,11.3C3.11,11.9 3.24,12.47 3.43,13L1.06,11.5L3.1,9.28C3,9.93 2.97,10.61 3.04,11.3M19,18H16V16A4,4 0 0,0 12,12A4,4 0 0,0 8,16H6A2,2 0 0,0 4,18A2,2 0 0,0 6,20H19A1,1 0 0,0 20,19A1,1 0 0,0 19,18Z","weather-night-partly-cloudy":"M22,10.28C21.74,10.3 21.5,10.31 21.26,10.31C19.32,10.31 17.39,9.57 15.91,8.09C14.25,6.44 13.5,4.19 13.72,2C13.77,1.53 13.22,1 12.71,1C12.57,1 12.44,1.04 12.32,1.12C12,1.36 11.66,1.64 11.36,1.94C9.05,4.24 8.55,7.66 9.84,10.46C8.31,11.11 7.13,12.43 6.69,14.06L6,14A4,4 0 0,0 2,18A4,4 0 0,0 6,22H19A3,3 0 0,0 22,19A3,3 0 0,0 19,16C18.42,16 17.88,16.16 17.42,16.45L17.5,15.5C17.5,15.28 17.5,15.05 17.46,14.83C19.14,14.67 20.77,13.94 22.06,12.64C22.38,12.34 22.64,12 22.88,11.68C23.27,11.13 22.65,10.28 22.04,10.28M19,18A1,1 0 0,1 20,19A1,1 0 0,1 19,20H6A2,2 0 0,1 4,18A2,2 0 0,1 6,16H8.5V15.5C8.5,13.94 9.53,12.64 10.94,12.18C11.1,12.13 11.26,12.09 11.43,12.06C11.61,12.03 11.8,12 12,12C12.23,12 12.45,12.03 12.66,12.07C12.73,12.08 12.8,12.1 12.87,12.13C13,12.16 13.15,12.2 13.28,12.25C13.36,12.28 13.44,12.32 13.5,12.36C13.63,12.41 13.74,12.47 13.84,12.54C13.92,12.59 14,12.64 14.07,12.7C14.17,12.77 14.25,12.84 14.34,12.92C14.41,13 14.5,13.05 14.55,13.12C14.63,13.2 14.69,13.29 14.76,13.37C14.82,13.45 14.89,13.53 14.94,13.62C15,13.71 15.04,13.8 15.09,13.9C15.14,14 15.2,14.08 15.24,14.18C15.41,14.59 15.5,15.03 15.5,15.5V18M16.83,12.86C15.9,11.16 14.08,10 12,10H11.87C11.41,9.19 11.14,8.26 11.14,7.29C11.14,6.31 11.39,5.37 11.86,4.55C12.21,6.41 13.12,8.14 14.5,9.5C15.86,10.88 17.58,11.79 19.45,12.14C18.66,12.6 17.76,12.84 16.83,12.86Z","weather-cloudy":"M6,19A5,5 0 0,1 1,14A5,5 0 0,1 6,9C7,6.65 9.3,5 12,5C15.43,5 18.24,7.66 18.5,11.03L19,11A4,4 0 0,1 23,15A4,4 0 0,1 19,19H6M19,13H17V12A5,5 0 0,0 12,7C9.5,7 7.45,8.82 7.06,11.19C6.73,11.07 6.37,11 6,11A3,3 0 0,0 3,14A3,3 0 0,0 6,17H19A2,2 0 0,0 21,15A2,2 0 0,0 19,13Z","weather-rainy":"M6,14.03A1,1 0 0,1 7,15.03C7,15.58 6.55,16.03 6,16.03C3.24,16.03 1,13.79 1,11.03C1,8.27 3.24,6.03 6,6.03C7,3.68 9.3,2.03 12,2.03C15.43,2.03 18.24,4.69 18.5,8.06L19,8.03A4,4 0 0,1 23,12.03C23,14.23 21.21,16.03 19,16.03H18C17.45,16.03 17,15.58 17,15.03C17,14.47 17.45,14.03 18,14.03H19A2,2 0 0,0 21,12.03A2,2 0 0,0 19,10.03H17V9.03C17,6.27 14.76,4.03 12,4.03C9.5,4.03 7.45,5.84 7.06,8.21C6.73,8.09 6.37,8.03 6,8.03A3,3 0 0,0 3,11.03A3,3 0 0,0 6,14.03M12,14.15C12.18,14.39 12.37,14.66 12.56,14.94C13,15.56 14,17.03 14,18C14,19.11 13.1,20 12,20A2,2 0 0,1 10,18C10,17.03 11,15.56 11.44,14.94C11.63,14.66 11.82,14.4 12,14.15M12,11.03L11.5,11.59C11.5,11.59 10.65,12.55 9.79,13.81C8.93,15.06 8,16.56 8,18A4,4 0 0,0 12,22A4,4 0 0,0 16,18C16,16.56 15.07,15.06 14.21,13.81C13.35,12.55 12.5,11.59 12.5,11.59","weather-pouring":"M9,12C9.53,12.14 9.85,12.69 9.71,13.22L8.41,18.05C8.27,18.59 7.72,18.9 7.19,18.76C6.65,18.62 6.34,18.07 6.5,17.54L7.78,12.71C7.92,12.17 8.47,11.86 9,12M13,12C13.53,12.14 13.85,12.69 13.71,13.22L11.64,20.95C11.5,21.5 10.95,21.8 10.41,21.66C9.88,21.5 9.56,20.97 9.7,20.43L11.78,12.71C11.92,12.17 12.47,11.86 13,12M17,12C17.53,12.14 17.85,12.69 17.71,13.22L16.41,18.05C16.27,18.59 15.72,18.9 15.19,18.76C14.65,18.62 14.34,18.07 14.5,17.54L15.78,12.71C15.92,12.17 16.47,11.86 17,12M17,10V9A5,5 0 0,0 12,4C9.5,4 7.45,5.82 7.06,8.19C6.73,8.07 6.37,8 6,8A3,3 0 0,0 3,11C3,12.11 3.6,13.08 4.5,13.6V13.59C5,13.87 5.14,14.5 4.87,14.96C4.59,15.43 4,15.6 3.5,15.32V15.33C2,14.47 1,12.85 1,11A5,5 0 0,1 6,6C7,3.65 9.3,2 12,2C15.43,2 18.24,4.66 18.5,8.03L19,8A4,4 0 0,1 23,12C23,13.5 22.2,14.77 21,15.46V15.46C20.5,15.73 19.91,15.57 19.63,15.09C19.36,14.61 19.5,14 20,13.72V13.73C20.6,13.39 21,12.74 21,12A2,2 0 0,0 19,10H17Z","weather-snowy":"M6,14A1,1 0 0,1 7,15A1,1 0 0,1 6,16A5,5 0 0,1 1,11A5,5 0 0,1 6,6C7,3.65 9.3,2 12,2C15.43,2 18.24,4.66 18.5,8.03L19,8A4,4 0 0,1 23,12A4,4 0 0,1 19,16H18A1,1 0 0,1 17,15A1,1 0 0,1 18,14H19A2,2 0 0,0 21,12A2,2 0 0,0 19,10H17V9A5,5 0 0,0 12,4C9.5,4 7.45,5.82 7.06,8.19C6.73,8.07 6.37,8 6,8A3,3 0 0,0 3,11A3,3 0 0,0 6,14M7.88,18.07L10.07,17.5L8.46,15.88C8.07,15.5 8.07,14.86 8.46,14.46C8.85,14.07 9.5,14.07 9.88,14.46L11.5,16.07L12.07,13.88C12.21,13.34 12.76,13.03 13.29,13.17C13.83,13.31 14.14,13.86 14,14.4L13.41,16.59L15.6,16C16.14,15.86 16.69,16.17 16.83,16.71C16.97,17.24 16.66,17.79 16.12,17.93L13.93,18.5L15.54,20.12C15.93,20.5 15.93,21.15 15.54,21.54C15.15,21.93 14.5,21.93 14.12,21.54L12.5,19.93L11.93,22.12C11.79,22.66 11.24,22.97 10.71,22.83C10.17,22.69 9.86,22.14 10,21.6L10.59,19.41L8.4,20C7.86,20.14 7.31,19.83 7.17,19.29C7.03,18.76 7.34,18.21 7.88,18.07Z","weather-snowy-rainy":"M18.5,18.67C18.5,19.96 17.5,21 16.25,21C15,21 14,19.96 14,18.67C14,17.12 16.25,14.5 16.25,14.5C16.25,14.5 18.5,17.12 18.5,18.67M4,17.36C3.86,16.82 4.18,16.25 4.73,16.11L7,15.5L5.33,13.86C4.93,13.46 4.93,12.81 5.33,12.4C5.73,12 6.4,12 6.79,12.4L8.45,14.05L9.04,11.8C9.18,11.24 9.75,10.92 10.29,11.07C10.85,11.21 11.17,11.78 11,12.33L10.42,14.58L12.67,14C13.22,13.83 13.79,14.15 13.93,14.71C14.08,15.25 13.76,15.82 13.2,15.96L10.95,16.55L12.6,18.21C13,18.6 13,19.27 12.6,19.67C12.2,20.07 11.54,20.07 11.15,19.67L9.5,18L8.89,20.27C8.75,20.83 8.18,21.14 7.64,21C7.08,20.86 6.77,20.29 6.91,19.74L7.5,17.5L5.26,18.09C4.71,18.23 4.14,17.92 4,17.36M1,11A5,5 0 0,1 6,6C7,3.65 9.3,2 12,2C15.43,2 18.24,4.66 18.5,8.03L19,8A4,4 0 0,1 23,12A4,4 0 0,1 19,16A1,1 0 0,1 18,15A1,1 0 0,1 19,14A2,2 0 0,0 21,12A2,2 0 0,0 19,10H17V9A5,5 0 0,0 12,4C9.5,4 7.45,5.82 7.06,8.19C6.73,8.07 6.37,8 6,8A3,3 0 0,0 3,11C3,11.85 3.35,12.61 3.91,13.16C4.27,13.55 4.26,14.16 3.88,14.54C3.5,14.93 2.85,14.93 2.47,14.54C1.56,13.63 1,12.38 1,11Z","weather-fog":"M3,15H13A1,1 0 0,1 14,16A1,1 0 0,1 13,17H3A1,1 0 0,1 2,16A1,1 0 0,1 3,15M16,15H21A1,1 0 0,1 22,16A1,1 0 0,1 21,17H16A1,1 0 0,1 15,16A1,1 0 0,1 16,15M1,12A5,5 0 0,1 6,7C7,4.65 9.3,3 12,3C15.43,3 18.24,5.66 18.5,9.03L19,9C21.19,9 22.97,10.76 23,13H21A2,2 0 0,0 19,11H17V10A5,5 0 0,0 12,5C9.5,5 7.45,6.82 7.06,9.19C6.73,9.07 6.37,9 6,9A3,3 0 0,0 3,12C3,12.35 3.06,12.69 3.17,13H1.1L1,12M3,19H5A1,1 0 0,1 6,20A1,1 0 0,1 5,21H3A1,1 0 0,1 2,20A1,1 0 0,1 3,19M8,19H21A1,1 0 0,1 22,20A1,1 0 0,1 21,21H8A1,1 0 0,1 7,20A1,1 0 0,1 8,19Z","weather-hail":"M6,14A1,1 0 0,1 7,15A1,1 0 0,1 6,16A5,5 0 0,1 1,11A5,5 0 0,1 6,6C7,3.65 9.3,2 12,2C15.43,2 18.24,4.66 18.5,8.03L19,8A4,4 0 0,1 23,12A4,4 0 0,1 19,16H18A1,1 0 0,1 17,15A1,1 0 0,1 18,14H19A2,2 0 0,0 21,12A2,2 0 0,0 19,10H17V9A5,5 0 0,0 12,4C9.5,4 7.45,5.82 7.06,8.19C6.73,8.07 6.37,8 6,8A3,3 0 0,0 3,11A3,3 0 0,0 6,14M10,18A2,2 0 0,1 12,20A2,2 0 0,1 10,22A2,2 0 0,1 8,20A2,2 0 0,1 10,18M14.5,16A1.5,1.5 0 0,1 16,17.5A1.5,1.5 0 0,1 14.5,19A1.5,1.5 0 0,1 13,17.5A1.5,1.5 0 0,1 14.5,16M10.5,12A1.5,1.5 0 0,1 12,13.5A1.5,1.5 0 0,1 10.5,15A1.5,1.5 0 0,1 9,13.5A1.5,1.5 0 0,1 10.5,12Z","weather-lightning":"M6,16A5,5 0 0,1 1,11A5,5 0 0,1 6,6C7,3.65 9.3,2 12,2C15.43,2 18.24,4.66 18.5,8.03L19,8A4,4 0 0,1 23,12A4,4 0 0,1 19,16H18A1,1 0 0,1 17,15A1,1 0 0,1 18,14H19A2,2 0 0,0 21,12A2,2 0 0,0 19,10H17V9A5,5 0 0,0 12,4C9.5,4 7.45,5.82 7.06,8.19C6.73,8.07 6.37,8 6,8A3,3 0 0,0 3,11A3,3 0 0,0 6,14H7A1,1 0 0,1 8,15A1,1 0 0,1 7,16H6M12,11H15L13,15H15L11.25,22L12,17H9.5L12,11Z","weather-lightning-rainy":"M4.5,13.59C5,13.87 5.14,14.5 4.87,14.96C4.59,15.44 4,15.6 3.5,15.33V15.33C2,14.47 1,12.85 1,11A5,5 0 0,1 6,6C7,3.65 9.3,2 12,2C15.43,2 18.24,4.66 18.5,8.03L19,8A4,4 0 0,1 23,12A4,4 0 0,1 19,16A1,1 0 0,1 18,15A1,1 0 0,1 19,14A2,2 0 0,0 21,12A2,2 0 0,0 19,10H17V9A5,5 0 0,0 12,4C9.5,4 7.45,5.82 7.06,8.19C6.73,8.07 6.37,8 6,8A3,3 0 0,0 3,11C3,12.11 3.6,13.08 4.5,13.6V13.59M9.5,11H12.5L10.5,15H12.5L8.75,22L9.5,17H7L9.5,11M17.5,18.67C17.5,19.96 16.5,21 15.25,21C14,21 13,19.96 13,18.67C13,17.12 15.25,14.5 15.25,14.5C15.25,14.5 17.5,17.12 17.5,18.67Z","weather-windy":"M4,10A1,1 0 0,1 3,9A1,1 0 0,1 4,8H12A2,2 0 0,0 14,6A2,2 0 0,0 12,4C11.45,4 10.95,4.22 10.59,4.59C10.2,5 9.56,5 9.17,4.59C8.78,4.2 8.78,3.56 9.17,3.17C9.9,2.45 10.9,2 12,2A4,4 0 0,1 16,6A4,4 0 0,1 12,10H4M19,12A1,1 0 0,0 20,11A1,1 0 0,0 19,10C18.72,10 18.47,10.11 18.29,10.29C17.9,10.68 17.27,10.68 16.88,10.29C16.5,9.9 16.5,9.27 16.88,8.88C17.42,8.34 18.17,8 19,8A3,3 0 0,1 22,11A3,3 0 0,1 19,14H5A1,1 0 0,1 4,13A1,1 0 0,1 5,12H19M18,18H4A1,1 0 0,1 3,17A1,1 0 0,1 4,16H18A3,3 0 0,1 21,19A3,3 0 0,1 18,22C17.17,22 16.42,21.66 15.88,21.12C15.5,20.73 15.5,20.1 15.88,19.71C16.27,19.32 16.9,19.32 17.29,19.71C17.47,19.89 17.72,20 18,20A1,1 0 0,0 19,19A1,1 0 0,0 18,18Z","weather-windy-variant":"M6,6L6.69,6.06C7.32,3.72 9.46,2 12,2A5.5,5.5 0 0,1 17.5,7.5L17.42,8.45C17.88,8.16 18.42,8 19,8A3,3 0 0,1 22,11A3,3 0 0,1 19,14H6A4,4 0 0,1 2,10A4,4 0 0,1 6,6M6,8A2,2 0 0,0 4,10A2,2 0 0,0 6,12H19A1,1 0 0,0 20,11A1,1 0 0,0 19,10H15.5V7.5A3.5,3.5 0 0,0 12,4A3.5,3.5 0 0,0 8.5,7.5V8H6M18,18H4A1,1 0 0,1 3,17A1,1 0 0,1 4,16H18A3,3 0 0,1 21,19A3,3 0 0,1 18,22C17.17,22 16.42,21.66 15.88,21.12C15.5,20.73 15.5,20.1 15.88,19.71C16.27,19.32 16.9,19.32 17.29,19.71C17.47,19.89 17.72,20 18,20A1,1 0 0,0 19,19A1,1 0 0,0 18,18Z","alert-circle-outline":"M11,15H13V17H11V15M11,7H13V13H11V7M12,2C6.47,2 2,6.5 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M12,20A8,8 0 0,1 4,12A8,8 0 0,1 12,4A8,8 0 0,1 20,12A8,8 0 0,1 12,20Z","water-percent":"M12,3.25C12,3.25 6,10 6,14C6,17.32 8.69,20 12,20A6,6 0 0,0 18,14C18,10 12,3.25 12,3.25M14.47,9.97L15.53,11.03L9.53,17.03L8.47,15.97M9.75,10A1.25,1.25 0 0,1 11,11.25A1.25,1.25 0 0,1 9.75,12.5A1.25,1.25 0 0,1 8.5,11.25A1.25,1.25 0 0,1 9.75,10M14.25,14.5A1.25,1.25 0 0,1 15.5,15.75A1.25,1.25 0 0,1 14.25,17A1.25,1.25 0 0,1 13,15.75A1.25,1.25 0 0,1 14.25,14.5Z","navigation":"M12,2L4.5,20.29L5.21,21L12,18L18.79,21L19.5,20.29L12,2Z","umbrella-outline":"M12,4C8.9,4 6.18,6.03 5.3,9H18.7C17.82,6.04 15.09,4 12,4M12,2A9,9 0 0,1 21,11H13V19A3,3 0 0,1 10,22A3,3 0 0,1 7,19V18H9V19A1,1 0 0,0 10,20A1,1 0 0,0 11,19V11H3A9,9 0 0,1 12,2Z","navigation-variant":"M21 3L3 10.53V11.5L9.84 14.16L12.5 21H13.46L21 3Z","weather-sunset-up":"M3,12H7A5,5 0 0,1 12,7A5,5 0 0,1 17,12H21A1,1 0 0,1 22,13A1,1 0 0,1 21,14H3A1,1 0 0,1 2,13A1,1 0 0,1 3,12M15,12A3,3 0 0,0 12,9A3,3 0 0,0 9,12H15M12,2L14.39,5.42C13.65,5.15 12.84,5 12,5C11.16,5 10.35,5.15 9.61,5.42L12,2M3.34,7L7.5,6.65C6.9,7.16 6.36,7.78 5.94,8.5C5.5,9.24 5.25,10 5.11,10.79L3.34,7M20.65,7L18.88,10.79C18.74,10 18.47,9.23 18.05,8.5C17.63,7.78 17.1,7.15 16.5,6.64L20.65,7M12.71,16.3L15.82,19.41C16.21,19.8 16.21,20.43 15.82,20.82C15.43,21.21 14.8,21.21 14.41,20.82L12,18.41L9.59,20.82C9.2,21.21 8.57,21.21 8.18,20.82C7.79,20.43 7.79,19.8 8.18,19.41L11.29,16.3C11.5,16.1 11.74,16 12,16C12.26,16 12.5,16.1 12.71,16.3Z","weather-sunset-down":"M3,12H7A5,5 0 0,1 12,7A5,5 0 0,1 17,12H21A1,1 0 0,1 22,13A1,1 0 0,1 21,14H3A1,1 0 0,1 2,13A1,1 0 0,1 3,12M15,12A3,3 0 0,0 12,9A3,3 0 0,0 9,12H15M12,2L14.39,5.42C13.65,5.15 12.84,5 12,5C11.16,5 10.35,5.15 9.61,5.42L12,2M3.34,7L7.5,6.65C6.9,7.16 6.36,7.78 5.94,8.5C5.5,9.24 5.25,10 5.11,10.79L3.34,7M20.65,7L18.88,10.79C18.74,10 18.47,9.23 18.05,8.5C17.63,7.78 17.1,7.15 16.5,6.64L20.65,7M12.71,20.71L15.82,17.6C16.21,17.21 16.21,16.57 15.82,16.18C15.43,15.79 14.8,15.79 14.41,16.18L12,18.59L9.59,16.18C9.2,15.79 8.57,15.79 8.18,16.18C7.79,16.57 7.79,17.21 8.18,17.6L11.29,20.71C11.5,20.9 11.74,21 12,21C12.26,21 12.5,20.9 12.71,20.71Z","chevron-down":"M7.41,8.58L12,13.17L16.59,8.58L18,10L12,16L6,10L7.41,8.58Z","chevron-up":"M7.41,15.41L12,10.83L16.59,15.41L18,14L12,8L6,14L7.41,15.41Z","magnify":"M9.5,3A6.5,6.5 0 0,1 16,9.5C16,11.11 15.41,12.59 14.44,13.73L14.71,14H15.5L20.5,19L19,20.5L14,15.5V14.71L13.73,14.44C12.59,15.41 11.11,16 9.5,16A6.5,6.5 0 0,1 3,9.5A6.5,6.5 0 0,1 9.5,3M9.5,5C7,5 5,7 5,9.5C5,12 7,14 9.5,14C12,14 14,12 14,9.5C14,7 12,5 9.5,5Z","crosshairs-gps":"M12,8A4,4 0 0,1 16,12A4,4 0 0,1 12,16A4,4 0 0,1 8,12A4,4 0 0,1 12,8M3.05,13H1V11H3.05C3.5,6.83 6.83,3.5 11,3.05V1H13V3.05C17.17,3.5 20.5,6.83 20.95,11H23V13H20.95C20.5,17.17 17.17,20.5 13,20.95V23H11V20.95C6.83,20.5 3.5,17.17 3.05,13M12,5A7,7 0 0,0 5,12A7,7 0 0,0 12,19A7,7 0 0,0 19,12A7,7 0 0,0 12,5Z","close":"M19,6.41L17.59,5L12,10.59L6.41,5L5,6.41L10.59,12L5,17.59L6.41,19L12,13.41L17.59,19L19,17.59L13.41,12L19,6.41Z","refresh":"M17.65,6.35C16.2,4.9 14.21,4 12,4A8,8 0 0,0 4,12A8,8 0 0,0 12,20C15.73,20 18.84,17.45 19.73,14H17.65C16.83,16.33 14.61,18 12,18A6,6 0 0,1 6,12A6,6 0 0,1 12,6C13.66,6 15.14,6.69 16.22,7.78L13,11H20V4L17.65,6.35Z","cog-outline":"M12,8A4,4 0 0,1 16,12A4,4 0 0,1 12,16A4,4 0 0,1 8,12A4,4 0 0,1 12,8M12,10A2,2 0 0,0 10,12A2,2 0 0,0 12,14A2,2 0 0,0 14,12A2,2 0 0,0 12,10M10,22C9.75,22 9.54,21.82 9.5,21.58L9.13,18.93C8.5,18.68 7.96,18.34 7.44,17.94L4.95,18.95C4.73,19.03 4.46,18.95 4.34,18.73L2.34,15.27C2.21,15.05 2.27,14.78 2.46,14.63L4.57,12.97L4.5,12L4.57,11L2.46,9.37C2.27,9.22 2.21,8.95 2.34,8.73L4.34,5.27C4.46,5.05 4.73,4.96 4.95,5.05L7.44,6.05C7.96,5.66 8.5,5.32 9.13,5.07L9.5,2.42C9.54,2.18 9.75,2 10,2H14C14.25,2 14.46,2.18 14.5,2.42L14.87,5.07C15.5,5.32 16.04,5.66 16.56,6.05L19.05,5.05C19.27,4.96 19.54,5.05 19.66,5.27L21.66,8.73C21.79,8.95 21.73,9.22 21.54,9.37L19.43,11L19.5,12L19.43,13L21.54,14.63C21.73,14.78 21.79,15.05 21.66,15.27L19.66,18.73C19.54,18.95 19.27,19.04 19.05,18.95L16.56,17.95C16.04,18.34 15.5,18.68 14.87,18.93L14.5,21.58C14.46,21.82 14.25,22 14,22H10M11.25,4L10.88,6.61C9.68,6.86 8.62,7.5 7.85,8.39L5.44,7.35L4.69,8.65L6.8,10.2C6.4,11.37 6.4,12.64 6.8,13.8L4.68,15.36L5.43,16.66L7.86,15.62C8.63,16.5 9.68,17.14 10.87,17.38L11.24,20H12.76L13.13,17.39C14.32,17.14 15.37,16.5 16.14,15.62L18.57,16.66L19.32,15.36L17.2,13.81C17.6,12.64 17.6,11.37 17.2,10.2L19.31,8.65L18.56,7.35L16.15,8.39C15.38,7.5 14.32,6.86 13.12,6.62L12.75,4H11.25Z","alert":"M13 14H11V9H13M13 18H11V16H13M1 21H23L12 2L1 21Z","chevron-right":"M8.59,16.58L13.17,12L8.59,7.41L10,6L16,12L10,18L8.59,16.58Z","plus":"M19,13H13V19H11V13H5V11H11V5H13V11H19V13Z","airplane":"M21,16V14L13,9V3.5A1.5,1.5 0 0,0 11.5,2A1.5,1.5 0 0,0 10,3.5V9L2,14V16L10,13.5V19L8,20.5V22L11.5,21L15,22V20.5L13,19V13.5L21,16Z"};
// Storm icons are drawn in three colours, the way weather apps usually show them: the cloud in
// the icon's own colour, a yellow bolt and light blue drops (in Vintage, a mustard bolt and teal
// drops: the classes wv-bolt and wv-drops, coloured by the #vintage style block over the fill).
// Each glyph is one path, so it is cut where the bolt and the drops begin.
const STORM_PARTS = {
  'weather-lightning': [['M12,11H15', '#FFD60A', 'wv-bolt']],
  'weather-lightning-rainy': [['M9.5,11H12.5', '#FFD60A', 'wv-bolt'], ['M17.5,18.67', '#9FD3FF', 'wv-drops']]
};
const GEAR = '<svg class="gear" viewBox="0 0 24 24" stroke-width="1.7" width="14" height="14" aria-hidden="true" style="fill:none;stroke:currentColor;stroke-linecap:round;stroke-linejoin:round"><circle cx="12" cy="12" r="3"/><path d="M12 3.5l1.3 2.3 2.6-.7.6 2.6 2.6.6-.7 2.6 2.3 1.3-2.3 1.3.7 2.6-2.6.6-.6 2.6-2.6-.7L12 20.5l-1.3-2.3-2.6.7-.6-2.6-2.6-.6.7-2.6L3.5 12l2.3-1.3-.7-2.6 2.6-.6.6-2.6 2.6.7z"/></svg>';   // the gear every aOS app's Settings button has (Orders' line drawing)
// Refresh is the one line drawing every aOS app uses (DESIGN.md rule 13), not Material's filled arrow
const REFRESH = '<path d="M20 11.2a8 8 0 0 0-14.6-4.4L4 8.4"/><path d="M4 3.8v4.6h4.6"/><path d="M4 12.8a8 8 0 0 0 14.6 4.4l1.4-1.6"/><path d="M20 20.2v-4.6h-4.6"/>';
// Pearl: each kind of weather as a line of light on a 64 x 64 grid, in place of Material's filled shapes (stroke in
// screen pixels, so it is a hairline at every size). The hero's sun turns slowly, its clouds drift and its rain falls
// (#vintage block's Pearl rules; still with Reduce Motion). A cloud in front of the sun or the moon hides what's behind it.
const PL_CLOUD = 'M19 47h27a9 9 0 0 0 1-17.9A13 13 0 0 0 22.5 26 10.5 10.5 0 0 0 19 47z';
const plRays = (cx, cy, r1, r2, n = 8) => '<g class="pl-rays">' + Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2;
  return `<path d="M${(cx + Math.cos(a) * r1).toFixed(1)} ${(cy + Math.sin(a) * r1).toFixed(1)}L${(cx + Math.cos(a) * r2).toFixed(1)} ${(cy + Math.sin(a) * r2).toFixed(1)}"/>`; }).join('') + '</g>';
const plCloud = (dy = 0) => `<g class="pl-drift"><path d="${PL_CLOUD}"${dy ? ` transform="translate(0,${dy})"` : ''}/></g>`;
const plDrops = (xs, len = 7) => xs.map((x, i) => `<path class="pl-drop" style="animation-delay:${(i * 0.9).toFixed(1)}s" d="M${x} 46l-2 ${len}"/>`).join('');
const plFlakes = xs => xs.map((x, i) => `<circle class="pl-flake" style="animation-delay:${(i * 1.6).toFixed(1)}s" cx="${x}" cy="49" r="1.3"/>`).join('');
const PL_MOON = (cx, cy, r) => `<path d="M${cx + r * 0.35} ${cy - r}A${r} ${r} 0 1 0 ${cx + r} ${cy + r * 0.5}A${r * 0.82} ${r * 0.82} 0 0 1 ${cx + r * 0.35} ${cy - r}z"/>`;
let plN = 0;
const plBehind = inner => { const id = 'plc' + (++plN); return `<clipPath id="${id}"><path clip-rule="evenodd" d="M0 0H64V64H0z${PL_CLOUD}"/></clipPath><g clip-path="url(#${id})">${inner}</g>`; };
const PEARL = {
  'weather-sunny': () => `${plRays(32, 32, 17, 23)}<circle cx="32" cy="32" r="11"/>`,
  'weather-night': () => PL_MOON(30, 32, 15),
  'weather-partly-cloudy': () => plBehind(`${plRays(40, 22, 11, 15)}<circle cx="40" cy="22" r="7"/>`) + plCloud(),
  'weather-night-partly-cloudy': () => plBehind(PL_MOON(39, 22, 9)) + plCloud(),
  'weather-cloudy': () => plCloud(),
  'weather-rainy': () => plCloud(-7) + plDrops([24, 32, 40]),
  'weather-pouring': () => plCloud(-7) + plDrops([20, 27, 34, 41], 10),
  'weather-snowy': () => plCloud(-7) + plFlakes([24, 32, 40]),
  'weather-snowy-rainy': () => plCloud(-7) + plDrops([24, 40]) + plFlakes([32]),
  'weather-hail': () => plCloud(-7) + [24, 32, 40].map((x, i) => `<circle class="pl-flake" style="animation-delay:${i * 0.7}s" cx="${x}" cy="49" r="2"/>`).join(''),
  'weather-lightning': () => plCloud(-7) + '<path class="pl-bolt" d="M34 40l-5 9h7l-4 9"/>',
  'weather-lightning-rainy': () => plCloud(-7) + '<path class="pl-bolt" d="M33 40l-5 9h7l-4 9"/>' + plDrops([22, 43]),
  'weather-fog': () => '<g class="pl-drift"><path d="M14 26h36M18 34h32M14 42h30"/></g>',
  'weather-windy': () => '<g class="pl-drift"><path d="M10 26h28a6 6 0 1 0-6-6M10 34h38a6 6 0 1 1-6 6M10 42h20"/></g>',
  'weather-windy-variant': () => '<g class="pl-drift"><path d="M10 26h28a6 6 0 1 0-6-6M10 34h38a6 6 0 1 1-6 6M10 42h20"/></g>',
  alert: () => '<path d="M32 12 55 51H9z"/><path d="M32 27v12M32 45.5v.5"/>',   // a warning, in its severity's colour
};
const svg = (name, size, style) => {
  if (pearl() && PEARL[name]) return `<svg class="i pl" viewBox="0 0 64 64" width="${size}" height="${size}" style="${style || ''}" fill="none" stroke="currentColor" aria-hidden="true">${PEARL[name]()}</svg>`;
  if (name === 'refresh') return `<svg class="i" viewBox="0 0 24 24" width="${size}" height="${size}" style="${style || ''}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${REFRESH}</svg>`;
  const d = MDI[name] || MDI['weather-cloudy'];
  let paths = `<path fill="currentColor" d="${d}"/>`;
  const cuts = (STORM_PARTS[name] || []).map(([at, fill, cls]) => [d.indexOf(at), fill, cls]).filter(([i]) => i > 0).sort((a, b) => a[0] - b[0]);
  if (cuts.length) paths = `<path fill="currentColor" d="${d.slice(0, cuts[0][0])}"/>`
    + cuts.map(([i, fill, cls], k) => `<path fill="${fill}" class="${cls}" d="${d.slice(i, k + 1 < cuts.length ? cuts[k + 1][0] : d.length)}"/>`).join('');
  return `<svg class="i" viewBox="0 0 24 24" width="${size}" height="${size}" style="${style || ''}" aria-hidden="true">${paths}</svg>`;
};

// ---- Condition lookups: w_vars / w3_vars from favorites.yaml, verbatim ----
const V = {
  icons: {
    sunny: 'weather-sunny', 'clear-night': 'weather-night', partlycloudy: 'weather-partly-cloudy',
    'partlycloudy-night': 'weather-night-partly-cloudy', cloudy: 'weather-cloudy', rainy: 'weather-rainy',
    pouring: 'weather-pouring', snowy: 'weather-snowy', 'snowy-rainy': 'weather-snowy-rainy', fog: 'weather-fog',
    hail: 'weather-hail', lightning: 'weather-lightning', 'lightning-rainy': 'weather-lightning-rainy',
    windy: 'weather-windy', 'windy-variant': 'weather-windy-variant', exceptional: 'alert-circle-outline'
  },
  tints: {
    sunny: '#FFD60A', 'clear-night': '#F2F2F7', partlycloudy: '#FFFFFF', rainy: '#BFE3FF', pouring: '#BFE3FF',
    'snowy-rainy': '#BFE3FF', lightning: '#FFFFFF', 'lightning-rainy': '#FFFFFF'   // storms: a white cloud; the bolt and drops get their own colours (STORM_PARTS)
  },
  // Vintage: the icons' colours, for the cards and lists (CSS variables, so light and dark each get their own)
  retroTints: {
    sunny: 'var(--wv-sun)', 'clear-night': 'var(--wv-moon)', partlycloudy: 'var(--wv-ink)', cloudy: 'var(--wv-ink)', rainy: 'var(--wv-rain)',
    pouring: 'var(--wv-rain)', snowy: 'var(--wv-rain)', 'snowy-rainy': 'var(--wv-rain)', hail: 'var(--wv-rain)', fog: 'var(--wv-olive)',
    windy: 'var(--wv-olive)', 'windy-variant': 'var(--wv-olive)', exceptional: 'var(--wv-orange)', lightning: 'var(--wv-ink)', 'lightning-rainy': 'var(--wv-ink)'   // storms: an ink cloud; the bolt and drops get their own colours (STORM_PARTS)
  },
  words: {
    sunny: 'Sunny', 'clear-night': 'Clear', partlycloudy: 'Partly cloudy', cloudy: 'Cloudy', rainy: 'Rain',
    pouring: 'Heavy rain', snowy: 'Snow', 'snowy-rainy': 'Sleet', fog: 'Fog', hail: 'Hail',
    lightning: 'Thunderstorms', 'lightning-rainy': 'Thunderstorms', windy: 'Windy', 'windy-variant': 'Windy',
    exceptional: 'Severe'
  },
  vivid: {
    sunny: 'linear-gradient(160deg, #1E6FD9 0%, #3F9BF0 55%, #7CC4FA 100%)',
    'clear-night': 'linear-gradient(160deg, #0B1026 0%, #1B2350 55%, #3A3470 100%)',
    partlycloudy: 'linear-gradient(160deg, #2F6FC4 0%, #5A98DE 55%, #9CC3EC 100%)',
    'partlycloudy-night': 'linear-gradient(160deg, #111A33 0%, #24335A 55%, #3F4C74 100%)',
    cloudy: 'linear-gradient(160deg, #4B5B70 0%, #6E7F94 55%, #97A6B7 100%)',
    'cloudy-night': 'linear-gradient(160deg, #1E2632 0%, #333E4E 55%, #4B5768 100%)',
    windy: 'linear-gradient(160deg, #3F6E8C 0%, #6594B0 55%, #93BACF 100%)',
    'windy-variant': 'linear-gradient(160deg, #3F6E8C 0%, #6594B0 55%, #93BACF 100%)',
    fog: 'linear-gradient(160deg, #5E6772 0%, #838C97 55%, #AAB2BB 100%)',
    rainy: 'linear-gradient(160deg, #26364D 0%, #3E5470 55%, #62788F 100%)',
    pouring: 'linear-gradient(160deg, #1B283B 0%, #304560 55%, #4E647E 100%)',
    hail: 'linear-gradient(160deg, #26364D 0%, #3E5470 55%, #62788F 100%)',
    lightning: 'linear-gradient(160deg, #1D1A33 0%, #33305A 55%, #524E7A 100%)',
    'lightning-rainy': 'linear-gradient(160deg, #1D1A33 0%, #33305A 55%, #524E7A 100%)',
    snowy: 'linear-gradient(160deg, #5C7394 0%, #8FA7C4 55%, #C7D6E8 100%)',
    'snowy-rainy': 'linear-gradient(160deg, #4A5F7C 0%, #7890AD 55%, #A6B8CC 100%)',
    exceptional: 'linear-gradient(160deg, #6B1F2A 0%, #9A3440 55%, #C4586A 100%)'
  },
  glows: {
    sunny: 'rgba(30,111,217,0.55)', 'clear-night': 'rgba(58,52,112,0.60)', partlycloudy: 'rgba(47,111,196,0.50)',
    'partlycloudy-night': 'rgba(36,51,90,0.60)', cloudy: 'rgba(75,91,112,0.45)', 'cloudy-night': 'rgba(30,38,50,0.60)',
    windy: 'rgba(63,110,140,0.50)', 'windy-variant': 'rgba(63,110,140,0.50)', fog: 'rgba(94,103,114,0.45)',
    rainy: 'rgba(38,54,77,0.60)', pouring: 'rgba(27,40,59,0.65)', hail: 'rgba(38,54,77,0.60)',
    lightning: 'rgba(51,48,90,0.65)', 'lightning-rainy': 'rgba(51,48,90,0.65)', snowy: 'rgba(92,115,148,0.50)',
    'snowy-rainy': 'rgba(74,95,124,0.50)', exceptional: 'rgba(154,52,64,0.60)'
  },
  // Vintage: each condition's flat colour group in place of the gradient: the #vintage style block gives
  // each group a disc (the sun, the moon, a cloud...) and a tinted ground, in the Retro colours
  // (data-c on <html> and on the hour and day heroes).
  groups: {
    sunny: 'sun', 'clear-night': 'night', partlycloudy: 'sun', 'partlycloudy-night': 'night', cloudy: 'cloud', 'cloudy-night': 'night',
    windy: 'wind', 'windy-variant': 'wind', fog: 'fog', rainy: 'rain', pouring: 'rain', hail: 'rain',
    lightning: 'storm', 'lightning-rainy': 'storm', snowy: 'snow', 'snowy-rainy': 'snow', exceptional: 'alert'
  }
};
// The design's sky for a condition (a gradient in Standard, a colour group in Vintage) and its
// icon colours: a glowing tint in Standard, flat Retro ink in Vintage.
const skies = () => vintage() ? V.groups : V.vivid;
const tintOf = c => vintage() ? (V.retroTints[c] || 'var(--wv-ink)') : (V.tints[c] || '#FFFFFF');
const glowing = (tint, blur, alpha) => vintage() ? `color:${tint};` : `color:${tint};filter:drop-shadow(0 0 ${blur}px ${tint}${alpha});`;
const SUN = () => vintage() ? 'var(--wv-sun)' : '#FFD60A';
// The hour and day sheets' hero: the sky's gradient in Standard; its colour group's disc in Vintage.
const heroBg = sky => vintage() ? `data-c="${sky}" style="--k:0"` : `style="background:${sky};--k:0"`;

// ---- Sun: the sunrise equation, so day/night is astronomical everywhere ----
// (NWS's isDaytime is a fixed 6am-6pm split, not the sun.) Accurate to about
// a minute, which is all a column labelled "7:04AM" needs.
function sunEvents(lat, lon, fromMs, days) {
  const rad = Math.PI / 180, out = [];
  const jd0 = fromMs / 86400000 + 2440587.5;
  const n0 = Math.floor(jd0 - 2451545.0 + 0.0008);
  for (let n = n0 - 1; n <= n0 + days; n++) {
    const js = n - lon / 360;
    const M = (357.5291 + 0.98560028 * js) % 360;
    const C = 1.9148 * Math.sin(M * rad) + 0.02 * Math.sin(2 * M * rad) + 0.0003 * Math.sin(3 * M * rad);
    const L = (M + C + 180 + 102.9372) % 360;
    const jt = 2451545.0 + js + 0.0053 * Math.sin(M * rad) - 0.0069 * Math.sin(2 * L * rad);
    const dec = Math.asin(Math.sin(L * rad) * Math.sin(23.4397 * rad));
    const cosw = (Math.sin(-0.833 * rad) - Math.sin(lat * rad) * Math.sin(dec)) / (Math.cos(lat * rad) * Math.cos(dec));
    const toS = j => Math.round((j - 2440587.5) * 86400);
    if (cosw < -1) out.push({ rise: toS(jt - 0.5), set: toS(jt + 0.5), polar: true });      // midnight sun: day all day, no sunrise to show
    else if (cosw <= 1) {
      const w = Math.acos(cosw) / rad / 360;
      out.push({ rise: toS(jt - w), set: toS(jt + w) });
    }                                                                           // cosw > 1: polar night
  }
  return out;
}
const isDayAt = (ev, t) => ev.some(e => t >= e.rise && t < e.set);

// ---- State ----
// Saved data can be damaged (a full disk, an old build, hand edits); trust only what has the right shape.
const okPlace = p => p && Number.isFinite(p.lat) && Number.isFinite(p.lon) && typeof p.name === 'string';
function valid(v, kind) {
  if (kind === 'list') return Array.isArray(v) ? v.filter(okPlace) : [];
  if (kind === 'place') return okPlace(v) ? v : null;
  return v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).filter(([, b]) => b && Array.isArray(b.hourly) && Array.isArray(b.daily) && b.cur)) : {};
}
const S = {
  loc: null,                              // the place on screen: { mode: 'gps' | 'city' | 'trip', lat, lon, name }
  places: valid(store.get('places', []), 'list'),     // saved cities: [{ lat, lon, name, sub }]
  trip: null,                             // where your next trip goes (loadTrip): { lat, lon, name, sub, from, to }; never saved, not one of the 12
  here: valid(store.get('here', null), 'place'),      // the last GPS fix: { lat, lon, name }
  cache: valid(store.get('cache', {}), 'map'),        // place key -> BASE + { fetchedAt, key }
  units: store.get('units', 'us'),
  data: null,                             // the on-screen place's BASE
  alertOpen: {},
  view: ['now', 'feels', 'humidity', 'wind', 'radar'].includes(store.get('view', 'now')) ? store.get('view', 'now') : 'now',   // the timeline: now | feels | humidity | wind | radar (remembered; the old Rain view lands on now)
  loading: false,
  locating: false,
  error: null,
  heroRise: true,                         // the hero slides in on first paint and on a new place, not on every refresh
  seq: 0                                  // bumped when the place changes, so a late answer for the old one is dropped
};
const keyOf = p => `${p.lat.toFixed(3)},${p.lon.toFixed(3)}`;
const locKey = () => S.loc ? keyOf(S.loc) : '';
// Older versions kept one place and one forecast. Carry them over.
(function migrate() {
  const old = store.get('loc', null), oldBase = store.get('base', null);
  if (old && old.mode === 'city' && !S.places.some(p => keyOf(p) === keyOf(old))) S.places.push({ lat: old.lat, lon: old.lon, name: old.name });
  if (old && old.mode === 'gps' && old.lat != null && !S.here) S.here = { lat: old.lat, lon: old.lon, name: old.name || 'My Location' };
  if (oldBase && oldBase.key && !S.cache[oldBase.key]) S.cache[oldBase.key] = oldBase;
  try { localStorage.removeItem('wx.loc'); localStorage.removeItem('wx.base'); localStorage.removeItem('wx.pt'); } catch (e) {}
  store.set('places', S.places);
  if (S.here) store.set('here', S.here);
  store.set('cache', S.cache);
})();
// Weather opens to where you are: the last GPS fix first, then it re-locates.
if (S.here) { S.loc = { mode: 'gps', lat: S.here.lat, lon: S.here.lon, name: S.here.name }; S.data = S.cache[locKey()] || null; }
const MAX_PLACES = 12;
function saveCache() {
  const keep = new Set(S.places.map(keyOf));
  if (S.here) keep.add(keyOf(S.here));
  if (S.trip) keep.add(keyOf(S.trip));
  if (S.loc) keep.add(locKey());
  for (const k of Object.keys(S.cache)) if (!keep.has(k)) delete S.cache[k];
  store.set('cache', S.cache);
}

// Raining now (by the model, or by the station or forecast behind the current conditions):
// "Rain stops at 4:15PM" at the first dry quarter, or "Rain through 6:15PM" when it doesn't
// stop in the six hours there are. Dry now: "Rain at 3:45PM" when rain is due within two
// hours, else nothing. Worked out on every repaint, so it moves on with the clock; a forecast
// over 90 minutes old says nothing.
const RAINY = ['rainy', 'pouring', 'lightning-rainy', 'snowy-rainy', 'hail'];
function soonLine(b, now) {
  const s = Array.isArray(b.soon) ? b.soon.filter(x => Array.isArray(x) && Number.isFinite(x[0])) : [];   // saved data may be damaged
  if (!s.length || !b.fetchedAt || now - b.fetchedAt / 1000 > 5400) return null;
  const cur = s.findIndex(([t]) => t <= now && now < t + 900);
  if (cur < 0) return null;
  const word = k => k === 2 ? 'Snow' : 'Rain';
  const after = s.slice(cur + 1);
  const seen = b.cur && RAINY.includes(b.cur.c) ? 1 : b.cur && b.cur.c === 'snowy' ? 2 : 0;
  const k = s[cur][1] || seen;
  if (k) {
    if (!after.length) return null;
    const dry = after.find(([, x]) => !x);
    return dry ? `${word(k)} stops at ${minFmt(dry[0], b.tz)}` : `${word(k)} through ${minFmt(s[s.length - 1][0] + 900, b.tz)}`;
  }
  const wetSlot = after.find(([t, x]) => x && t < now + 7200);
  return wetSlot ? `${word(wetSlot[1])} at ${minFmt(wetSlot[0], b.tz)}` : null;
}

async function reverseName(lat, lon) {
  try {
    const j = await getJSON(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`, { headers: {} });
    return j.city || j.locality || j.principalSubdivision || null;
  } catch (e) { return null; }
}

function locate(maxAge = 60 * 1000) {
  return new Promise((res, rej) => {
    if (!navigator.geolocation) return rej(new Error('Location is not available in this browser.'));
    // The browser's own timeout does not count time spent on the permission prompt, so add one.
    const giveUp = setTimeout(() => rej(new Error('Could not get your location.')), 30000);
    navigator.geolocation.getCurrentPosition(
      p => { clearTimeout(giveUp); res({ lat: p.coords.latitude, lon: p.coords.longitude }); },
      e => { clearTimeout(giveUp); rej(new Error(e.code === 1 ? 'Location is off: allow it in Settings, or search for a city.' : 'Could not get your location.')); },
      { enableHighAccuracy: false, timeout: 12000, maximumAge: maxAge }   // a fix at most a minute old: you may have travelled
    );
  });
}

async function refresh(force) {
  if (!S.loc || (S.loading && Date.now() - S.loadingSince < 45000)) return render();   // a request that has been out for 45s is treated as lost
  const fresh = S.data && S.data.v === 3 && S.data.key === locKey() && Date.now() - S.data.fetchedAt < 10 * 60 * 1000;
  if (fresh && !force) return render();
  const seq = ++S.seq;
  S.loading = true; S.loadingSince = Date.now(); S.error = null; render();
  let loc = S.loc;
  try {
    // Where you are now. The screen keeps showing the last forecast until the new one is in.
    // If location is off, say so and carry on with the last known position.
    if (loc.mode === 'gps') {
      try { loc = Object.assign({}, loc, await locate()); S.locError = null; }
      catch (e) { S.locError = e.message || 'Location unavailable.'; }
    }
    if (seq !== S.seq) return;
    const base = await fetchBase(loc.lat, loc.lon);
    const key = keyOf(loc);
    if (loc.mode === 'gps') {
      const name = base.place || (loc.name && loc.name !== 'My Location' && S.cache[key] ? loc.name : null) || (await reverseName(loc.lat, loc.lon)) || 'My Location';
      loc = Object.assign({}, loc, { name });
    }
    const data = Object.assign(base, { fetchedAt: Date.now(), key });
    S.cache[key] = data;
    if (seq !== S.seq) { saveCache(); return; }       // you moved on to another place while this loaded
    S.loc = loc; S.data = data;
    if (loc.mode === 'gps') { S.here = { lat: loc.lat, lon: loc.lon, name: loc.name }; store.set('here', S.here); }
    saveCache();
  } catch (e) {
    if (seq === S.seq) S.error = e.message || String(e);
  }
  if (seq !== S.seq) return;
  S.loading = false;
  render();
  prefetchOthers();
}

// So the pills can show every place's temperature, quietly top up the others.
let prefetching = false;
async function prefetchOthers() {
  if (prefetching) return;
  prefetching = true;
  try {
    const list = [S.here && { lat: S.here.lat, lon: S.here.lon }, S.trip].concat(S.places).filter(Boolean);
    for (const p of list) {
      const key = keyOf(p), c = S.cache[key];
      if (key === locKey() || (c && c.v === 3 && Date.now() - c.fetchedAt < 30 * 60 * 1000)) continue;
      try {
        const base = await fetchBase(p.lat, p.lon);
        if (base) { S.cache[key] = Object.assign(base, { fetchedAt: Date.now(), key }); saveCache(); }   // saved as we go: iOS may suspend the app mid-loop
        if (S.loc && S.data && S.data.key === locKey()) render();
      } catch (e) { /* the next open tries again */ }
    }
    saveCache();
  } finally { prefetching = false; }
}

// ---- Places: where you are, plus the cities you saved ----
const placeIds = () => ['here'].concat(S.trip ? ['trip'] : [], S.places.map((p, i) => 'p' + i));
const currentId = () => !S.loc ? '' : S.loc.mode === 'gps' ? 'here' : S.loc.mode === 'trip' ? 'trip' : 'p' + S.places.findIndex(p => keyOf(p) === locKey());

function switchTo(loc) {
  const ids = placeIds(), from = ids.indexOf(currentId());
  S.seq++; S.loading = false; S.locating = false; S.error = null;
  S.loc = loc;
  S.data = S.cache[locKey()] || null;
  S.dir = ids.indexOf(currentId()) >= from ? 1 : -1;
  S.swap = true; S.heroRise = true;
  render();
  refresh(false);
}
function pickPlace(id) {
  if (id === 'here') return goHere();
  const p = id === 'trip' ? S.trip : S.places[+id.slice(1)];
  if (!p) return;
  if (currentId() === id) { return refresh(true); }
  switchTo({ mode: id === 'trip' ? 'trip' : 'city', lat: p.lat, lon: p.lon, name: p.name });
}
function goHere() {
  if (!S.here) return autoLocate(false);
  if (currentId() === 'here') { return refresh(true); }
  switchTo({ mode: 'gps', lat: S.here.lat, lon: S.here.lon, name: S.here.name });
}
const placeFrom = r => ({ lat: +(+r.latitude).toFixed(4), lon: +(+r.longitude).toFixed(4), name: r.name, sub: [r.admin1, r.country].filter(Boolean).join(', ') });
const canAdd = r => { const p = placeFrom(r); return S.places.length < MAX_PLACES || S.places.some(q => keyOf(q) === keyOf(p)); };
function addPlace(r) {
  const p = placeFrom(r);
  let i = S.places.findIndex(q => keyOf(q) === keyOf(p));
  if (i < 0) {
    if (S.places.length >= MAX_PLACES) return;
    S.places.push(p); i = S.places.length - 1;
    store.set('places', S.places);
  }
  pickPlace('p' + i);
}
// Remove a city and say so, with Undo (DESIGN.md, rule 9): from the pill's menu (swipe it left) or Your places.
function deletePlace(i) {
  const gone = S.places[i];
  if (!gone) return;
  const wasHere = currentId() === 'p' + i;
  removePlace(i);
  toast('Removed ' + shortName(gone.name) + '.', () => {
    if (S.places.some(q => keyOf(q) === keyOf(gone)) || S.places.length >= MAX_PLACES) return;
    S.places.splice(Math.min(i, S.places.length), 0, gone); store.set('places', S.places);
    if (wasHere) pickPlace('p' + S.places.indexOf(gone)); else render();
    if (wrap.classList.contains('open')) placesList.innerHTML = placesRows();
  });
}
// The one toast (role="status", so VoiceOver reads it): above the pill (above its menu, while that's open, so you can
// carry on), gone after 4 seconds, with Undo.
let toastTimer = null, toastUndo = null;
function placeToast() {
  const t = document.getElementById('toast');
  if (t.hidden) return;
  t.style.bottom = placeMenu.hidden ? '' : Math.round(innerHeight - placeMenu.getBoundingClientRect().top + 10) + 'px';
}
function toast(text, undo) {
  const t = document.getElementById('toast');
  document.getElementById('toastText').textContent = text;
  toastUndo = undo || null;
  document.getElementById('toastUndo').hidden = !undo;
  t.hidden = false; placeToast();
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; toastUndo = null; }, 4000);
}
document.getElementById('toastUndo').addEventListener('click', e => {
  e.stopPropagation();
  const u = toastUndo; toastUndo = null; clearTimeout(toastTimer); document.getElementById('toast').hidden = true;
  if (u) u();
});
function removePlace(i) {
  const gone = S.places[i];
  if (!gone) return;
  const wasHere = currentId() === 'p' + i;
  S.places.splice(i, 1);
  store.set('places', S.places);
  delete S.cache[keyOf(gone)]; saveCache();
  if (wasHere) goHere(); else render();
}

// ---- Trip: where you're going next, from your Travel bookings ----
// aOS keeps each person's Travel layer (the bookings Calendar shows) in their family account
// (functions/aOS/api, GET layer): signed in, Weather reads it, once an hour at most, picks the next
// trip and geocodes its destination the way a search is. It is a place while the trip is ahead or on,
// never saved (not one of the 12, not in wx.places). Signed out, no Travel, no trip, or any error: nothing.
const TRIP_TTL = 60 * 60 * 1000;
let tripRead = { at: 0, bookings: null, busy: null };
const tripGeo = {};   // a destination's name -> the place found for it (or null), for this open
const dayMs = s => Date.parse(s + 'T12:00');   // a yyyy-mm-dd as local noon
// A booking's first and last day, or null: a cancelled or undated one is no part of a trip.
function tripSpan(b) {
  if (!b || typeof b !== 'object' || b.status === 'cancelled') return null;
  const day = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : '';
  const [a0, z0] = b.type === 'flight' ? [b.dep, b.arr] : b.type === 'hotel' ? [b.checkIn, b.checkOut] : b.type === 'car' ? [b.pickup, b.dropoff] : [b.start, b.end];
  const a = day(a0), z = day(z0) || a;
  return a && !isNaN(dayMs(a)) ? { a, z: z < a ? a : z, b } : null;
}
// The next trip: bookings that chain day to day make one; the first that hasn't ended yet. Its destination is
// where the outbound flight(s) land on the first flying day, else a hotel's city; its days, first to last.
function nextTrip(bookings, now) {
  const spans = (Array.isArray(bookings) ? bookings : []).map(tripSpan).filter(Boolean).sort((x, y) => x.a < y.a ? -1 : x.a > y.a ? 1 : 0);
  const groups = [];
  for (const s of spans) {
    const g = groups[groups.length - 1];
    if (g && dayMs(s.a) <= dayMs(g.z) + 86400e3) { g.items.push(s.b); if (s.z > g.z) g.z = s.z; } else groups.push({ a: s.a, z: s.z, items: [s.b] });
  }
  const today = new Date(now).toLocaleDateString('en-CA');
  const g = groups.find(x => x.z >= today);
  if (!g) return null;
  const flights = g.items.filter(b => b.type === 'flight' && typeof b.dep === 'string').sort((x, y) => x.dep < y.dep ? -1 : 1);
  let name = '';
  if (flights.length) {
    const first = flights[0].dep.slice(0, 10), out = flights.filter(f => f.dep.slice(0, 10) === first);
    const last = out[out.length - 1];
    name = last.toName || '';
  }
  if (!name) {
    const h = g.items.find(b => b.type === 'hotel' && (b.city || b.address));
    if (h) { const parts = String(h.city || h.address).split(',').map(s => s.trim()).filter(Boolean); name = h.city ? parts[0] || '' : parts.length >= 3 ? parts[parts.length - 2].replace(/\s+\d{5}(-\d{4})?$/, '') : ''; }
  }
  name = name.replace(/\s+(JFK|LaGuardia|O'Hare|Midway|Hobby|Heathrow|Gatwick|Orly|Dulles|National|Love Field)$/i, '').trim();
  if (!name) return null;
  const [city, region] = name.split(',').map(s => s.trim());
  return { city, region: region || '', from: g.a, to: g.z };
}
// The destination as a place, by the same geocoder a search uses; a region after a comma ("Portland, Maine")
// picks among the matches, a name no match knows ("Dallas/Fort Worth") is tried again up to its first break.
async function geocodeTrip(t) {
  const find = async name => {
    const j = await getJSON(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=8&language=en&format=json`, { headers: {} });
    const list = (j && j.results || []).filter(r => Number.isFinite(+r.latitude) && Number.isFinite(+r.longitude) && r.name);
    return list.find(r => t.region && r.admin1 && r.admin1.toLowerCase() === t.region.toLowerCase()) || list[0] || null;
  };
  let r = await find(t.city);
  const cut = t.city.split(/\s*[\/-]\s*/)[0];
  if (!r && cut && cut !== t.city) r = await find(cut);
  return r && placeFrom(r);
}
const tripDates = t => {
  const f = s => new Date(dayMs(s)).toLocaleDateString([], { month: 'short', day: 'numeric' });
  return t.from === t.to ? f(t.from) : f(t.from) + ' – ' + f(t.to);
};
async function loadTrip(force) {
  const acct = window.AllisonOS && AllisonOS.account;
  if (!acct || !acct.token()) { setTrip(null); return; }                 // signed out: nothing, and nobody is asked
  if (tripRead.busy) return tripRead.busy;
  if (force || Date.now() - tripRead.at > TRIP_TTL) {
    tripRead.busy = (async () => {
      try {
        const r = await acct.fetch('../aOS/api/layer', { headers: { Accept: 'application/json' }, cache: 'no-store' }, { quiet: true });
        if (!r.ok) throw new Error('layer-' + r.status);
        const j = await r.json(), L = j && j.layers && j.layers.travel;
        tripRead = { at: Date.now(), bookings: (L && L.data && Array.isArray(L.data.bookings)) ? L.data.bookings : [], busy: null };
      } catch (e) { tripRead = { at: Date.now(), bookings: null, busy: null }; }   // no account routes here, no layer, offline: try again in an hour
    })();
    await tripRead.busy;
  }
  const t = nextTrip(tripRead.bookings, Date.now());
  if (!t) return setTrip(null);
  const k = t.city + '|' + t.region;
  try { if (!(k in tripGeo)) tripGeo[k] = await geocodeTrip(t); } catch (e) { return; }   // the geocoder didn't answer: keep what is shown, try again next time
  const p = tripGeo[k];
  setTrip(p && Object.assign({}, p, { from: t.from, to: t.to }));
}
function setTrip(t) {
  const was = S.trip && keyOf(S.trip), is = t && keyOf(t);
  if (was === is && JSON.stringify(S.trip) === JSON.stringify(t)) return;
  S.trip = t || null;
  if (S.loc && S.loc.mode === 'trip' && !is) { saveCache(); return goHere(); }   // the trip is over (or you signed out) while it was on screen
  if (S.loc && S.loc.mode === 'trip' && was !== is) { S.loc = { mode: 'trip', lat: t.lat, lon: t.lon, name: t.name }; S.data = S.cache[locKey()] || null; refresh(false); }
  if (S.loc && S.data) render();
  if (wrap.classList.contains('open')) placesList.innerHTML = placesRows();
  prefetchOthers();
}
addEventListener('aos:account', () => loadTrip(true));

// The first open, or a tap on My Location before there is a fix: ask where you are.
async function autoLocate(fallback) {
  const seq = ++S.seq;
  S.locating = true; S.loading = false; S.error = null; S.loc = null; S.data = null; render();   // a forecast still loading for the old place is dropped (seq), so it mustn't hold refresh() back for 45 s
  try {
    const p = await locate();
    if (seq !== S.seq) return;                         // you picked a place while it was still finding you
    const name = (await reverseName(p.lat, p.lon)) || 'My Location';
    if (seq !== S.seq) return;
    S.here = { lat: p.lat, lon: p.lon, name }; store.set('here', S.here); lastFix = Date.now();
    S.locError = null; S.locating = false;
    S.loc = { mode: 'gps', lat: p.lat, lon: p.lon, name };
    S.data = S.cache[locKey()] || null;
    S.heroRise = true;
    refresh(true);
  } catch (e) {
    if (seq !== S.seq) return;
    S.locating = false;
    if (fallback && S.places.length) {                 // no location permission, but you have saved places: open the first
      const q = S.places[0];
      S.loc = { mode: 'city', lat: q.lat, lon: q.lon, name: q.name };
      S.data = S.cache[locKey()] || null;
      S.heroRise = true;
      render(); refresh(false);
    } else { S.error = e.message || String(e); render(); }
  }
}

// Where you are, checked again each time Weather opens or comes back to the front (at most every 5 minutes), whatever
// place is on screen and however fresh its forecast, so Current location follows you when you travel: a fix at most a
// minute old, and moved more than 1.5 km, Current location is the new town (on screen at once if it was showing; a
// forecast still loading for the old spot is dropped). Never asks someone who hasn't let Weather find them, or turned it
// off; a fix that fails while Current location is on screen says so in the line at the bottom, as before.
const RELOCATE_EVERY = 5 * 60 * 1000;
let lastFix = 0;
const kmBetween = (a, b) => { const r = Math.PI / 180, x = (b.lon - a.lon) * r * Math.cos((a.lat + b.lat) / 2 * r), y = (b.lat - a.lat) * r; return Math.hypot(x, y) * 6371; };
async function relocate() {
  if (!S.here || !navigator.geolocation || Date.now() - lastFix < RELOCATE_EVERY) return;
  try { if (navigator.permissions && (await navigator.permissions.query({ name: 'geolocation' })).state === 'denied') return; } catch (e) {}
  lastFix = Date.now();
  let p;
  try { p = await locate(); S.locError = null; }
  catch (e) { if (S.loc && S.loc.mode === 'gps') { S.locError = e.message || 'Location unavailable.'; render(); } return; }
  if (kmBetween(S.here, p) < 1.5) return;
  const name = (await reverseName(p.lat, p.lon)) || 'My Location';
  S.here = { lat: p.lat, lon: p.lon, name }; store.set('here', S.here);
  if (S.loc && S.loc.mode === 'gps') {
    S.seq++; S.loading = false; S.error = null;
    S.loc = { mode: 'gps', lat: p.lat, lon: p.lon, name };
    S.data = S.cache[locKey()] || null; S.heroRise = true;
    render(); refresh(true);
  } else render();
}

// ---- BASE -> the shapes the card templates read ----
// entity ~ weather.forecast_home, fc ~ sensor.signal_weather, sun ~ sun.sun.
function model(b) {
  const metric = S.units === 'metric';
  const T = f => metric ? (f - 32) * 5 / 9 : f;
  const Ti = f => Math.round(T(f));
  const now = Date.now() / 1000;
  const ev = sunEvents(b.lat, b.lon, now * 1000, 8);
  const night = !isDayAt(ev, now);
  const nightFace = (c, dark) => (c === 'sunny' && dark) ? 'clear-night' : c;
  const rr = r => b.rKind === 'pop' ? Math.round(r) : (metric ? Math.round(r * 25.4 * 10) / 10 : r);
  const kmh = metric ? 1.609344 : 1;
  const hourly = b.hourly.filter(h => h.t > now - 3600).map(h => ({ t: h.t, c: nightFace(h.c, !isDayAt(ev, h.t + 1800)), p: Ti(h.pF), r: rr(h.r), dark: !isDayAt(ev, h.t + 1800),
    fl: h.fF == null ? null : Ti(h.fF), hum: h.hum == null ? null : Math.round(h.hum), w: h.mph == null ? null : Math.round(h.mph * kmh), deg: h.deg == null ? null : h.deg }));
  const today = ymd(now, b.tz);
  const daily = b.daily.filter(d => ymd(d.t, b.tz) >= today).map(d => ({ t: d.t, c: d.c, h: Ti(d.hF), l: Ti(d.lF), r: rr(d.r), dt: d.dt || '', nt: d.nt || '' }));
  const next = k => ev.filter(e => !e.polar).map(e => e[k]).filter(t => t > now).sort((x, y) => x - y)[0];
  return {
    entity: {
      state: nightFace(b.cur.c, night),
      attributes: {
        temperature: b.cur.tF == null ? null : T(b.cur.tF),
        feels_like: b.cur.fF == null ? null : T(b.cur.fF),
        humidity: b.cur.hum,
        wind_speed: b.cur.mph == null ? null : (metric ? b.cur.mph * 1.609344 : b.cur.mph),
        wind_speed_unit: metric ? 'km/h' : 'mph',
        wind_bearing: b.cur.deg,
        temperature_unit: metric ? '°C' : '°F',
        precipitation_unit: b.rKind === 'pop' ? '%' : (metric ? 'mm' : 'in')
      }
    },
    fc: { hourly, daily },
    sun: { night, next_rising: next('rise'), next_setting: next('set') },
    tz: b.tz, rKind: b.rKind, alerts: b.alerts || [], soon: soonLine(b, now)
  };
}

// ---- The card. Each function is its favorites.yaml template, ported. ----
// Rain is shown only when it is worth a glance: any amount (Open-Meteo), or a
// chance of 20% or more (NWS) - below 20% NWS leaves rain out of its own
// forecasts.
const wet = (m, r) => m.rKind === 'pop' ? r >= 20 : r > 0;

let heroSky = '';
function w3Hero(m) {
  const { entity, fc, sun } = m;
  const today = (fc.daily || [])[0] || {};
  const night = sun.night;
  const c = entity.state;
  const a = entity.attributes;
  const has = list => list.indexOf(c) >= 0;
  const icon = (night && V.icons[c + '-night']) || V.icons[c] || 'weather-cloudy';
  const tint = tintOf(c);
  const words = V.words[c] || c;
  const temp = a.temperature == null ? '--' : Math.round(a.temperature);
  const hl = today.h != null ? `H:${today.h}°&nbsp;&nbsp;L:${today.l}°` : '';
  const sk = skies(), sky = (night && sk[c + '-night']) || sk[c] || sk.cloudy;

  // Seeded, so the markup is identical on every repaint.
  let seed = 11;
  const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
  let fx = '';
  const n = (k, f) => { for (let i = 0; i < k; i++) fx += f(i); };

  if (!night && has(['sunny', 'partlycloudy', 'windy', 'windy-variant'])) {
    fx += '<div class="w3-rays"></div><div class="w3-sun"></div>';
  }
  if (night && has(['clear-night', 'sunny', 'partlycloudy', 'windy', 'windy-variant'])) {
    fx += '<div class="w3-moon"></div>';
    n(has(['clear-night', 'sunny']) ? 28 : 14, () => {
      const s = 1 + rnd() * 1.6;
      return `<i class="w3-star" style="left:${(rnd() * 100).toFixed(1)}%;top:${(rnd() * 62).toFixed(1)}%;width:${s.toFixed(1)}px;height:${s.toFixed(1)}px;animation-duration:${(2 + rnd() * 3).toFixed(2)}s;animation-delay:-${(rnd() * 4).toFixed(2)}s;"></i>`;
    });
  }
  const clouds = ({ partlycloudy: 3, cloudy: 5, rainy: 4, pouring: 5, hail: 4, lightning: 4, 'lightning-rainy': 5, snowy: 3, 'snowy-rainy': 4, windy: 2, 'windy-variant': 2, exceptional: 3 })[c] || 0;
  const ca = night ? 0.28 : (has(['rainy', 'pouring', 'hail', 'lightning', 'lightning-rainy']) ? 0.38 : 0.55);
  n(clouds, () => {
    const w = 140 + rnd() * 160, d = 45 + rnd() * 50;
    return `<div class="w3-cloud" style="top:${(rnd() * 55 - 10).toFixed(1)}%;width:${w.toFixed(0)}px;height:${(w * 0.45).toFixed(0)}px;opacity:${(ca * (0.6 + rnd() * 0.4)).toFixed(2)};animation-duration:${d.toFixed(1)}s;animation-delay:-${(rnd() * d).toFixed(1)}s;"></div>`;
  });
  const drops = ({ rainy: 28, 'lightning-rainy': 40, pouring: 60, 'snowy-rainy': 16, hail: 24 })[c] || 0;
  n(drops, () => {
    const d = (c === 'pouring' ? 0.55 : 0.8) + rnd() * 0.45;
    return `<i class="w3-drop" style="left:${(rnd() * 115).toFixed(1)}%;height:${(10 + rnd() * 12).toFixed(0)}px;opacity:${(0.35 + rnd() * 0.5).toFixed(2)};animation-duration:${d.toFixed(2)}s;animation-delay:-${(rnd() * d).toFixed(2)}s;"></i>`;
  });
  const flakes = ({ snowy: 34, 'snowy-rainy': 16 })[c] || 0;
  n(flakes, () => {
    const s = 2 + rnd() * 3.5, d = 7 + rnd() * 7;
    return `<i class="w3-flake" style="left:${(rnd() * 100).toFixed(1)}%;width:${s.toFixed(1)}px;height:${s.toFixed(1)}px;opacity:${(0.5 + rnd() * 0.5).toFixed(2)};animation-duration:${d.toFixed(1)}s;animation-delay:-${(rnd() * d).toFixed(1)}s;"></i>`;
  });
  if (has(['lightning', 'lightning-rainy'])) fx += '<div class="w3-flash"></div>';
  if (c === 'fog') n(4, i => `<div class="w3-fog" style="top:${10 + i * 22}%;height:${(34 + rnd() * 20).toFixed(0)}px;animation-duration:${(14 + rnd() * 10).toFixed(1)}s;animation-delay:-${(rnd() * 10).toFixed(1)}s;"></div>`);
  if (has(['windy', 'windy-variant'])) n(9, () => {
    const d = 1.6 + rnd() * 1.6;
    return `<i class="w3-gust" style="top:${(10 + rnd() * 80).toFixed(1)}%;width:${(60 + rnd() * 90).toFixed(0)}px;animation-duration:${d.toFixed(2)}s;animation-delay:-${(rnd() * d * 2).toFixed(2)}s;"></i>`;
  });

  const move = has(['lightning', 'lightning-rainy']) ? 'w3-flicker' : (night ? 'w3-glow' : (c === 'sunny' ? 'w3-spin-slow' : 'w3-bob'));
  const chip = (ic, txt, extra, cls) => `<div class="w3-chip">${svg(ic, 17, extra || '').replace('class="i"', `class="i ${cls || ''}"`)}${txt}</div>`;   // .w3-chip: glass, or a flat cream pill in Vintage
  const chips = [];
  if (a.humidity != null) chips.push(chip('water-percent', Math.round(a.humidity) + '%'));
  if (a.wind_speed != null) {
    const rot = ((a.wind_bearing || 0) + 180) % 360;
    chips.push(chip('navigation', `${Math.round(a.wind_speed)} ${a.wind_speed_unit || ''}`, `--w3-rot:${rot}deg;transform:rotate(${rot}deg);animation:w3-sway 3s ease-in-out infinite alternate;`, 'w3-sway'));
  }
  // Rain starting or stopping in the next two hours takes the rain chip's place.
  if (m.soon) chips.push(chip('umbrella-outline', m.soon));
  else if (today.r != null) chips.push(chip('umbrella-outline', !wet(m, today.r) ? 'Dry today' : m.rKind === 'pop' ? `${today.r}% chance` : `${today.r} ${a.precipitation_unit || ''}`));

  const gps = S.loc && S.loc.mode === 'gps';
  // Drawn by render(): in Standard the gradient fills the whole screen; in Vintage the disc sits behind the
  // top of the page and takes its colour from <html data-c> (the #vintage style block).
  heroSky = vintage() ? `<div class="w3-sky"></div>${fx}` : `<div class="w3-sky" style="background:${sky};"></div>${fx}`;
  return `
    <div class="w3-in${S.heroRise ? ' rise' : ''}">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;">
        <div style="display:flex;flex-direction:column;align-items:flex-start;min-width:0;">
          <button class="w3-place" data-action="location" aria-label="Places" style="font-size:19px;font-weight:600;letter-spacing:-0.3px;line-height:1.2;max-width:100%;">${gps ? svg('navigation-variant', 14, 'opacity:0.9;') : ''}<span${S.loc.name && S.loc.name !== 'My Location' ? ' translate="no"' : ''} style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(S.loc.name || 'My Location')}</span>${svg('chevron-down', 20, 'opacity:0.95;margin-left:-1px;')}</button>
          <div class="w3-temp" style="font-size:${String(temp).length >= 3 ? 62 : 76}px;line-height:0.95;margin-top:14px;font-variant-numeric:tabular-nums;">${temp}<span style="opacity:0.9;">°</span></div>
        </div>
        <div class="w3-side" style="display:flex;flex-direction:column;align-items:flex-end;text-align:right;flex:none;">
          <div class="w3-ico ${move}">${svg(icon, 56, vintage() ? 'color:var(--wv-disc-ink);' : glowing(tint, 10, '99'))}</div>
          <div style="font-size:18px;font-weight:600;letter-spacing:-0.3px;margin-top:10px;line-height:1.2;">${words}</div>
          <div style="font-size:16px;font-weight:500;letter-spacing:-0.1px;opacity:0.92;margin-top:4px;line-height:1.2;">${hl}</div>
        </div>
      </div>
      ${chips.length ? `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:24px;">${chips.join('')}</div>` : ''}
    </div>`;
}


// ---- Pearl: Horizon. No cards: the weather drawn in light on Pearl's ground. ----
// The condition in light over the temperature, centred; a line that says what the rain will do; the next 24 hours
// as one line of light, like a horizon, each hour's weather and temperature over it, the rain hanging under it with its chance under
// each hour; the week as lines of light alone. Short hairlines part them (data-pl-line: ../home/pearl.js lights them
// where your eyes rest and draws the dust into them). Feels like, humidity, wind and radar keep their own views.
const plSmooth = pts => pts.map((p, i) => { if (!i) return `M${p[0].toFixed(1)} ${p[1].toFixed(1)}`; const q = pts[i - 1], k = (p[0] - q[0]) / 2;
  return `C${(q[0] + k).toFixed(1)} ${q[1].toFixed(1)} ${(p[0] - k).toFixed(1)} ${p[1].toFixed(1)} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`; }).join('');
const plIcon = (c, dark) => (dark && V.icons[c + '-night']) || V.icons[c] || 'weather-cloudy';
// what the rain will do in the next 12 hours, in a line
function plRain(m) {
  const hrs = (m.fc.hourly || []).slice(0, 12), at = t => hrFmt(t, m.tz), pop = m.rKind === 'pop';
  const i = hrs.findIndex(h => wet(m, h.r));
  if (i < 0) return 'Dry for the next 12 hours.';
  const top = Math.max(...hrs.slice(i).map(h => h.r)), word = pop && top < 50 ? 'A chance of rain' : 'Rain likely';
  const j = hrs.findIndex((h, k) => k > i && !wet(m, h.r));
  if (i === 0) return j < 0 ? 'Rain now, on through the next 12 hours.' : `Rain now, easing by ${at(hrs[j].t)}.`;
  return j < 0 ? `${word} from ${at(hrs[i].t)}, on into the night.` : `${word} from ${at(hrs[i].t)}, easing by ${at(hrs[j].t)}.`;
}
function plHero(m) {
  const { entity, fc, sun } = m, a = entity.attributes, c = entity.state, today = (fc.daily || [])[0] || {};
  const temp = a.temperature == null ? '--' : Math.round(a.temperature), gps = S.loc && S.loc.mode === 'gps';
  const more = [a.wind_speed != null ? `Wind ${Math.round(a.wind_speed)} ${a.wind_speed_unit || ''}${a.wind_bearing != null ? ' from the ' + compassLong(a.wind_bearing) : ''}` : '',
    a.humidity != null ? `humidity ${Math.round(a.humidity)}%` : ''].filter(Boolean).join(', ');
  heroSky = '';
  return `<div class="w3-in pl-hero${S.heroRise ? ' rise' : ''}">
      <div class="w3-ico pl-gl">${svg(plIcon(c, sun.night), 76)}</div>
      <button class="w3-place pl-place" data-action="location" aria-label="Places">${gps ? svg('navigation-variant', 12) : ''}<span${S.loc.name && S.loc.name !== 'My Location' ? ' translate="no"' : ''}>${esc(S.loc.name || 'My Location')}</span>${svg('chevron-down', 16)}</button>
      <div class="w3-temp pl-t">${temp}°</div>
      <div class="pl-cond">${V.words[c] || c}${today.h != null ? ` <em>· H ${today.h}° L ${today.l}°</em>` : ''}</div>
    </div>
    <div class="pl-short" data-pl-line></div>
    <p class="pl-say">${plRain(m)}${more ? ` <span>${more[0].toUpperCase() + more.slice(1)}.</span>` : ''}</p>`;
}
function plHours(m) {
  const { entity, tz } = m, head = viewHead(m), seq = hourSeq(m), hrs = seq.filter(x => x.kind === 'hour');
  if (!hrs.length) return head + '<div style="font-size:16px;opacity:0.75;padding:10px 0;">Forecast unavailable</div>';
  const a = entity.attributes, unit = a.precipitation_unit || '', metric = (a.temperature_unit || '').indexOf('C') >= 0, pop = m.rKind === 'pop';
  const W = 58, PAD = 22, BASE = 112, H = 160, w = PAD * 2 + W * hrs.length;
  const vs = hrs.map(x => x.v), lo = Math.min(...vs), span = Math.max(metric ? 5 : 9, Math.max(...vs) - lo);
  const X = i => PAD + W * i + W / 2, Y = v => 48 + (1 - (v - lo) / span) * 38, xAt = t => X(0) + (t - hrs[0].t) / 3600 * W;
  const pts = hrs.map((x, i) => [X(i), Y(x.v)]);
  let out = `<line x1="0" y1="${BASE}" x2="${w}" y2="${BASE}" class="pl-base"/><line x1="${X(0)}" y1="14" x2="${X(0)}" y2="${BASE}" class="pl-nowl"/>`
    + `<path class="pl-hline" d="${plSmooth(pts)}"/>`;
  hrs.forEach((x, i) => {
    const [px, py] = pts[i], ic = plIcon(x.c, x.dark);
    out += `<circle cx="${px}" cy="${py}" r="${i ? 1.8 : 3}" class="pl-pt"/><text x="${px}" y="${(py - 10).toFixed(1)}">${x.v}°</text>`
      + `<text class="pl-h" x="${px}" y="${BASE - 9}">${x.now ? 'Now' : hrOf(x.t, tz) === 0 ? dayFmt(x.t, tz) : hrFmt(x.t, tz)}</text>`;
    out += `<g transform="translate(${px - 10} 2)">${svg(ic, 20)}</g>`;   // each hour's weather, in light, over its temperature
    const f = Math.min(1, Math.max(0, pop ? x.r / 100 : x.r / (unit === 'mm' ? 6 : 0.25)));
    if (pop ? x.r >= 5 : x.r > 0) {   // the rain under the line, and its chance under each hour
      const n = Math.max(1, Math.min(5, Math.ceil(f * 5))), len = 5 + f * 16, dry = wet(m, x.r) ? '' : ' dry';
      for (let k = 0; k < n; k++) out += `<line class="pl-drop${dry}" x1="${(px - (n - 1) * 3 + k * 6).toFixed(1)}" y1="${BASE + 5}" x2="${(px - (n - 1) * 3 + k * 6 - 1.5).toFixed(1)}" y2="${(BASE + 5 + len * (0.75 + 0.25 * ((k * 7) % 3) / 2)).toFixed(1)}"/>`;
      out += `<text class="pl-r${dry}" x="${px}" y="${BASE + 36}">${x.r}${unit}</text>`;
    }
  });
  seq.filter(x => x.kind === 'rise' || x.kind === 'set').forEach(x => {
    const px = xAt(x.t);
    out += `<line class="pl-mkl" x1="${px}" y1="${BASE - 3}" x2="${px}" y2="${BASE + 3}"/><text class="pl-mk" x="${px}" y="${H - 6}">${x.kind === 'rise' ? 'Sunrise' : 'Sunset'} ${minFmt(x.t, tz)}</text>`;
  });
  const hits = hrs.map((x, i) => `<div class="pl-hc" data-hour="${x.t}" role="button" tabindex="0" aria-label="Details for ${x.now ? 'now' : hrFmt(x.t, tz)}" style="left:${X(i) - W / 2}px;width:${W}px"></div>`).join('');
  return head + `<div class="hx pl-hz"><div class="hx-tray" id="hxTray"><div class="pl-hzin" style="width:${w}px;height:${H}px"><svg class="pl-hzsvg" width="${w}" height="${H}" aria-hidden="true">${out}</svg>${hits}</div></div></div>`;
}
function plDays(m) {
  const { entity, fc, tz } = m, days = (fc.daily || []).slice(0, 7);
  if (!days.length) return '';
  const unit = entity.attributes.precipitation_unit || '', cur = entity.attributes.temperature;
  const min = Math.min(...days.map(d => d.l)), max = Math.max(...days.map(d => d.h)), pos = t => ((t - min) / Math.max(1, max - min) * 100).toFixed(1);
  const rows = days.map((d, i) => {
    const name = i === 0 ? 'Today' : dayFmt(d.t, tz), a = pos(d.l), b = pos(d.h);
    const now = i === 0 && cur != null && d.h > d.l ? `<u style="left:${((Math.min(Math.max(cur, d.l), d.h) - d.l) / (d.h - d.l) * 100).toFixed(1)}%"></u>` : '';
    return `<div class="pl-w" data-day="${i}" role="button" tabindex="0" aria-label="Details for ${i === 0 ? 'today' : dayLong(d.t, tz)}">
      <span class="pl-wn">${name}</span>${svg(V.icons[d.c] || 'weather-cloudy', 20)}
      <span class="pl-wr"><s style="left:calc(${a}% - 6px)">${d.l}°</s><i style="left:${a}%;width:${(b - a).toFixed(1)}%">${now}</i><b style="left:calc(${b}% + 6px)">${d.h}°</b></span>
      <span class="pl-wp">${wet(m, d.r) ? d.r + unit : ''}</span></div>`;
  });
  return `<div class="pl-short" data-pl-line></div><div class="w3-dhead">7-day forecast</div><div class="pl-week">${rows.join('')}</div>`;
}

// Which way an hour's icon moves, by its weather.
function hourMotion(c, dark) {
  if (c === 'sunny') return 'spin';
  if (c === 'clear-night') return 'moon';
  if (c === 'rainy' || c === 'pouring' || c === 'hail') return 'rain';
  if (c === 'snowy' || c === 'snowy-rainy') return 'snow';
  if (c === 'lightning' || c === 'lightning-rainy') return 'zap';
  if (c === 'windy' || c === 'windy-variant') return 'wind';
  if (c === 'fog') return 'fog';
  return dark ? 'moon' : 'bob';
}

// The five views of the timeline, switched by the little buttons above it.
const VIEWS = [['now', 'Hourly', 'thermo'], ['feels', 'Feels like', 'smile'], ['humidity', 'Humidity', 'drop'], ['wind', 'Wind', 'wind'], ['radar', 'Radar', 'radar']];
const LINE = {
  thermo: '<path d="M14 14.76V3.5a2.5 2.5 0 0 0-5 0v11.26a4.5 4.5 0 1 0 5 0z"/>',
  smile: '<circle cx="12" cy="12" r="9.5"/><path d="M8 14.2s1.5 2.3 4 2.3 4-2.3 4-2.3"/><path d="M9 9.4h.01M15 9.4h.01"/>',
  drop: '<path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/>',
  wind: '<path d="M9.59 4.59A2 2 0 1 1 11 8H2m10.59 11.41A2 2 0 1 0 14 16H2m15.73-8.27A2.5 2.5 0 1 1 19.5 12H2"/>',
  radar: '<circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="12" r="4.8"/><path d="M12 12L18.6 5.4"/>',
  text: '<path d="M4 6h16M4 12h16M4 18h10"/>'
};
const line = (n, size) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${LINE[n]}</svg>`;
function viewHead(m) {
  const unit = m.entity.attributes.wind_speed_unit || 'mph';
  const title = { now: 'Hourly', feels: 'Feels like', humidity: 'Humidity', wind: `Wind<small>${unit}</small>`, radar: 'Radar' }[S.view];
  return `<div class="hx-head"><div class="hx-title">${title}</div><div class="vsw" id="vsw" role="group" aria-label="Timeline view">${
    VIEWS.map(([id, label, ic]) => `<button data-view="${id}" aria-label="${label}" title="${label}" aria-pressed="${S.view === id}">${line(ic, 19)}</button>`).join('')}</div></div>`;
}
const compass = d => d == null ? '–' : ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(d / 45) % 8];
const dampWord = h => h < 30 ? 'Dry' : h < 60 ? 'Comfy' : h < 75 ? 'Humid' : 'Muggy';

// Time labels for a place's own clock (its time zone, not the phone's).
const hrFmt = (t, tz) => new Date(t * 1000).toLocaleTimeString([], { hour: 'numeric', timeZone: tz }).replace(/\s/g, '');   // \s also catches the narrow no-break space newer browsers put before AM/PM
const minFmt = (t, tz) => new Date(t * 1000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', timeZone: tz }).replace(/\s/g, '');
// hrOf and hourFrac read the hour back as a number, so they ask for a fixed 24-hour
// clock (en-GB's '18', '18:30'); nothing they make is shown.
const hrOf = (t, tz) => +new Date(t * 1000).toLocaleTimeString('en-GB', { hour: '2-digit', hour12: false, timeZone: tz }).slice(0, 2) % 24;
const dayFmt = (t, tz) => new Date(t * 1000).toLocaleDateString([], { weekday: 'short', timeZone: tz });
const dayLong = (t, tz) => new Date(t * 1000).toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric', timeZone: tz });
// Hours since that place's midnight, minutes included (6:30PM is 18.5).
const hourFrac = (t, tz) => {
  const [h, mi] = new Date(t * 1000).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: tz }).split(':');
  return (+h % 24) + (+mi) / 60;
};
const compassLong = d => d == null ? '' : ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'][Math.round(d / 45) % 8];

// The next 24 hours as the timeline and the popup both read them: each hour with
// its temperature (v), feels like (fv), humidity (hv), wind speed (wv) and
// direction (wd), plus the next sunrise and sunset slotted in between.
function hourSeq(m) {
  const { entity, fc, sun } = m;
  const hrs = (fc.hourly || []).slice(0, 24);
  if (!hrs.length) return [];
  const marks = [];
  if (sun.next_rising) marks.push({ t: sun.next_rising, kind: 'rise' });
  if (sun.next_setting) marks.push({ t: sun.next_setting, kind: 'set' });
  const first = hrs[0].t, last = hrs[hrs.length - 1].t;
  const a = entity.attributes, cur = a.temperature;
  return hrs.map((h, i) => {
    const now = i === 0;
    return Object.assign({}, h, { kind: 'hour', now,
      v: now && cur != null ? Math.round(cur) : h.p,
      fv: now && a.feels_like != null ? Math.round(a.feels_like) : h.fl,
      hv: now && a.humidity != null ? Math.round(a.humidity) : h.hum,
      wv: now && a.wind_speed != null ? Math.round(a.wind_speed) : h.w,
      wd: now && a.wind_bearing != null ? a.wind_bearing : h.deg });
  }).concat(marks.filter(k => k.t > first && k.t < last)).sort((x, y) => x.t - y.t);
}

// 24 hours in a tray you scroll sideways. Each column: time, a moving icon,
// the value riding on a curve, and one small extra underneath. Which value
// (temperature, feels like, humidity, wind) is the view chosen above; Radar
// swaps the tray for a map (radarSync draws it).
function w3Hours(m) {
  const { entity, tz } = m;
  const head = viewHead(m);
  if (S.view === 'radar') return head + '<div class="hx rd" id="rd"></div>';
  const mode = S.view;
  const seq = hourSeq(m);
  if (!seq.length) return head + '<div style="font-size:16px;opacity:0.75;padding:10px 0;">Forecast unavailable</div>';
  const a = entity.attributes, cur = a.temperature;
  const unit = a.precipitation_unit || '';
  const metric = (a.temperature_unit || '').indexOf('C') >= 0;
  const pick = x => mode === 'feels' ? x.fv : mode === 'humidity' ? x.hv : mode === 'wind' ? x.wv : x.v;
  if (seq.some(x => x.kind === 'hour' && pick(x) == null)) return head + `<div class="hx"><div class="hx-empty">${S.loading ? 'Updating…' : 'Reconnect to load this view'}</div></div>`;

  // Curve height for each column: higher is higher. A sunrise or sunset has no
  // value of its own, so the line just passes through at the average of its neighbours.
  const vs = seq.filter(x => x.kind === 'hour').map(pick);
  const lo = Math.min.apply(null, vs), hi = Math.max.apply(null, vs);
  // A quiet stretch should look flat, not dramatic.
  const span = Math.max(mode === 'humidity' ? 25 : mode === 'wind' ? (metric ? 16 : 10) : (metric ? 5 : 9), hi - lo);
  const Y_TOP = 30, Y_BOT = 60;                       // px inside the 70px curve cell
  const yOf = v => Y_BOT - (v - lo) / span * (Y_BOT - Y_TOP);
  const along = y => seq.map((x, i) => {
    if (x.kind === 'hour') return y(x);
    let p = i - 1, n = i + 1;
    while (p > 0 && seq[p].kind !== 'hour') p--;
    while (n < seq.length - 1 && seq[n].kind !== 'hour') n++;
    return (y(seq[p]) + y(seq[n])) / 2;
  });
  const ys = along(x => yOf(pick(x)));
  // Hourly and Feels like: the chance of rain has a line of its own under the temperatures, on
  // its own scale (0-100%, or up to 0.25 in / 6 mm an hour for Open-Meteo), since it has nothing
  // to do with how warm it is. Its figure shows from 5% (any amount for Open-Meteo), faded below
  // 20%; under that the line runs on with no figure.
  const rainRow = mode === 'now' || mode === 'feels';
  const R_TOP = 20, R_BOT = 44;                       // px inside the 60px rain cell: 16px under 0%, so the line clears the Now box's rounded corners
  const rys = rainRow ? along(x => R_BOT - Math.min(1, Math.max(0, m.rKind === 'pop' ? x.r / 100 : x.r / (unit === 'mm' ? 6 : 0.25))) * (R_BOT - R_TOP)) : null;

  const fmt = t => hrFmt(t, tz), fmtM = t => minFmt(t, tz), hourOf = t => hrOf(t, tz), dayOf = t => dayFmt(t, tz);
  const curveSvg = (i, Y = ys, cls = 'hx-line', h = 70) => {
    const yl = i ? (Y[i - 1] + Y[i]) / 2 : Y[i], yr = i < seq.length - 1 ? (Y[i] + Y[i + 1]) / 2 : Y[i];
    return `<svg viewBox="0 0 100 ${h}" preserveAspectRatio="none" aria-hidden="true"><path class="${cls}" pathLength="1" d="M0 ${yl.toFixed(1)} L50 ${Y[i].toFixed(1)} L100 ${yr.toFixed(1)}"/></svg>`;
  };
  const rainCell = i => {
    const x = seq[i], y = rys[i];
    const show = x.kind === 'hour' && (m.rKind === 'pop' ? x.r >= 5 : x.r > 0), dry = wet(m, x.r) ? '' : ' dry';
    return `<div class="hx-rc">${curveSvg(i, rys, 'hx-rline', 60)}${show ? `<div class="hx-rdot${dry}" style="top:${y.toFixed(1)}px"></div><div class="hx-pct${dry}" style="top:${(y - 17).toFixed(1)}px">${x.r}${unit}</div>` : ''}</div>`;
  };
  const cols = seq.map((x, i) => {
    const cls = `hx-col${x.now ? ' hx-now' : ''}`;
    const st = `style="--i:${Math.min(i, 14)}"`;
    // Only the current hour's icon moves; the others hold still so the tray stays calm.
    const mv = k => x.now ? ' hx-m-' + k : '';
    if (x.kind !== 'hour') {
      const rise = x.kind === 'rise';
      return `<div class="${cls}" ${st}>
        <div class="hx-time sm">${fmtM(x.t)}</div>
        <div class="hx-ico">${svg(rise ? 'weather-sunset-up' : 'weather-sunset-down', 25, glowing(SUN(), 7, '99'))}</div>
        <div class="hx-curve">${curveSvg(i)}</div>
        ${rainRow ? rainCell(i) : `<div class="hx-rain"><div class="hx-lbl sm">${rise ? 'Sunrise' : 'Sunset'}</div></div>`}
      </div>`;
    }
    const v = pick(x);
    const label = x.now ? 'Now' : (hourOf(x.t) === 0 ? `<span class="hx-day">${dayOf(x.t)}</span>` : fmt(x.t));
    let ico, shown, extra = '';
    if (mode === 'humidity') {
      ico = `<div class="hx-ico${mv('bob')}">${svg('water-percent', 25, vintage() ? 'color:var(--wv-rain);' : glowing('#9FD8FF', 7, '88'))}</div>`;
      shown = v + '%';
      extra = `<div class="hx-bar" style="height:${Math.round(4 + Math.min(1, v / 100) * 13)}px${vintage() ? '' : ';background:linear-gradient(180deg,#B8F0FF,#37B6D9);box-shadow:0 0 10px rgba(55,182,217,.55)'}"></div><div class="hx-lbl">${dampWord(v)}</div>`;   // Vintage: flat teal (#vintage)
    } else if (mode === 'wind') {
      const rot = ((x.wd || 0) + 180) % 360, dur = Math.max(0.9, Math.min(3.2, 3.2 - v / (metric ? 16 : 10))).toFixed(2);
      ico = `<div class="hx-ico"><span class="hx-rot" style="transform:rotate(${x.wd == null ? 0 : rot}deg)">${svg('navigation', 21, `${vintage() ? 'color:var(--wv-ink);' : 'color:#fff;filter:drop-shadow(0 0 6px rgba(255,255,255,.45));'}${x.now ? `animation:hx-swayr ${dur}s ease-in-out infinite alternate;` : ''}`)}</span></div>`;
      shown = String(v);
      extra = `<div class="hx-lbl">${compass(x.wd)}</div>`;
    } else {
      const icon = (x.dark && V.icons[x.c + '-night']) || V.icons[x.c] || 'weather-cloudy';
      const tint = tintOf(x.c);
      ico = `<div class="hx-ico${mv(hourMotion(x.c, x.dark))}">${svg(icon, 26, glowing(tint, 7, '66'))}</div>`;
      shown = v + '°';
    }
    return `<div class="${cls}" ${st} data-hour="${x.t}" role="button" tabindex="0" aria-label="Details for ${x.now ? 'now' : fmt(x.t)}">
      <div class="hx-time">${label}</div>
      ${ico}
      <div class="hx-curve">${curveSvg(i)}<div class="hx-dot" style="top:${ys[i].toFixed(1)}px"></div><div class="hx-temp" style="top:${(ys[i] - 27).toFixed(1)}px">${shown}</div></div>
      ${rainRow ? rainCell(i) : `<div class="hx-rain">${extra}</div>`}
    </div>`;
  });
  return head + `<div class="hx"><div class="hx-tray" id="hxTray">${cols.join('')}</div></div>`;
}

// ---- Radar: NEXRAD reflectivity over a dark map, the last 50 minutes on a loop ----
// Radar tiles: the Iowa Environmental Mesonet's cache of the NWS NEXRAD national
// mosaic (the continental US). Map: CARTO's dark tiles, from OpenStreetMap data.
const R = { z: 7, idx: 0, playing: false, timer: null, touched: false, place: '', offs: [], hrrr: null };
// The loop is "Now" (the latest NEXRAD radar, IEM's ready-made tiles) and then the next four
// hours, which are a forecast, not radar: the NWS HRRR model's simulated reflectivity, which
// IEM draws every 15 minutes out to 18 hours. Offsets are minutes: 0 is now, negative is ahead.
const RADAR_OFFSETS = [0];
const RADAR_AHEAD = Array.from({ length: 16 }, (_, i) => (i + 1) * 15);   // every 15 minutes out to 4 hours
// Forecast frames are numbered from the model run's start, so that time is read first
// (IEM's refd_1080.json, model_init_utc). IEM doesn't let other sites read that file, so it
// comes through this site's own helper (functions/weather/api, on Cloudflare); a direct read
// is tried first in case that ever changes. Without it there are no forecast frames rather
// than mislabelled ones.
async function hrrrInit() {
  if (R.hrrr && Date.now() - R.hrrr.at < 10 * 60000) return R.hrrr.init;
  let j = null;
  try { j = await getJSON('https://mesonet.agron.iastate.edu/data/gis/images/4326/hrrr/refd_1080.json', { headers: {} }); }
  // Weather's route, named from the site root's side so it is the same from the old Weather Vintage address
  catch (e) { j = await getJSON('../weather/api/hrrr', { headers: { 'X-Weather': '1' }, cache: 'no-store', credentials: 'same-origin' }); }
  const v = String((j && j.model_init_utc) || '');
  const init = /^\d{12}$/.test(v) ? Date.UTC(+v.slice(0, 4), +v.slice(4, 6) - 1, +v.slice(6, 8), +v.slice(8, 10), +v.slice(10, 12)) : Date.parse(v);
  if (!Number.isFinite(init)) throw new Error('No HRRR run time');
  R.hrrr = { init, at: Date.now() };
  return init;
}
function hrrrTile(ahead, init, z, x, y) {
  const f = Math.round((Date.now() + ahead * 60000 - init) / 60000 / 15) * 15;   // forecast minute from the run's start
  if (f < 0 || f > 1080) return null;
  const run = new Date(init).toISOString().slice(0, 16).replace(/[-T:]/g, '');
  return `https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/hrrr::REFD-F${String(f).padStart(4, '0')}-${run}/${z}/${x}/${y}.png`;
}
const radarTile = (off, z, x, y) => `https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/nexrad-n0q-900913/${z}/${x}/${y}.png`;
const spanLabel = m => m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${m % 60 ? ' ' + m % 60 + 'm' : ''}`;
const agoLabel = off => !off ? 'Now' : off > 0 ? `${spanLabel(off)} ago` : `in ${spanLabel(-off)}`;
// CARTO has required a (free) key since late August 2026; without one every tile is
// stamped "API KEY REQUIRED". Map keys are meant to sit in web pages like this one.
const CARTO_KEY = 'cb1_48id_1_0ed95665ed15e6f191380e40';
const baseTile = (z, x, y) => `https://${'abcd'[(x + y) % 4]}.basemaps.cartocdn.com/dark_all/${z}/${x}/${y}.png?key=${CARTO_KEY}`;
function stopRadar() { clearTimeout(R.timer); R.timer = null; R.playing = false; const b = document.querySelector('.rd-play'); if (b) b.textContent = '▶'; }
// The scrubber's white fill runs up to its thumb: --p is how far along it is, 0 to 1.
const scrubFill = sc => sc.style.setProperty('--p', +sc.max ? Math.min(1, sc.value / sc.max) : 0);
function radarShow(i) {
  R.idx = i;
  document.querySelectorAll('#rd .rd-fr').forEach((f, k) => f.classList.toggle('on', k === i));
  const sc = document.getElementById('rdScrub'), tm = document.getElementById('rdTime');
  if (sc) { sc.value = i; scrubFill(sc); }
  const fr = document.querySelectorAll('#rd .rd-fr')[i];
  if (tm) tm.textContent = agoLabel(R.offs[i]) + (fr && !fr.ok && fr.bad < fr.n ? ' · loading' : '');
  const kind = document.getElementById('rdKind');
  if (kind) kind.hidden = !(R.offs[i] < 0);
}
function radarPlay(on) {
  clearTimeout(R.timer); R.playing = on;
  const b = document.querySelector('.rd-play'); if (b) b.textContent = on ? '❚❚' : '▶';
  if (!on) return;
  const step = () => {
    if (!document.getElementById('rd') || document.hidden) return stopRadar();
    // Step to the next picture that has arrived, so a slow or missing one never shows as a blank map.
    const frs = document.querySelectorAll('#rd .rd-fr'), n = R.offs.length;
    let j = (R.idx + 1) % n;
    for (let k = 0; k < n && frs[j] && !frs[j].ok; k++) j = (j + 1) % n;
    radarShow(j);
    R.timer = setTimeout(step, R.idx === n - 1 ? 1500 : 500);
  };
  R.timer = setTimeout(step, 500);
}
// Draw the map for the place on screen. Called after every repaint; it only does
// anything when the place or the zoom is not the one already drawn.
function radarSync() {
  const box = document.getElementById('rd');
  if (!box || !S.loc || !box.clientWidth) return;
  const sig = locKey() + '|' + R.z + '|' + Math.floor(Date.now() / 300000);      // a new picture every five minutes
  if (box.dataset.sig === sig) return;
  box.dataset.sig = sig;
  const wasPlaying = R.playing;
  if (R.place !== locKey()) { R.place = locKey(); R.touched = false; }
  stopRadar();
  box.innerHTML = '';
  const { lat, lon } = S.loc;
  if (!inUS(lat, lon)) {
    box.innerHTML = '<div class="rd-note"><b>Radar covers the continental US</b></div>';
    return;
  }
  const W = box.clientWidth, H = box.clientHeight, z = R.z, n = 2 ** z;
  const cx = (lon + 180) / 360 * n, la = lat * Math.PI / 180;
  const cy = (1 - Math.log(Math.tan(la) + 1 / Math.cos(la)) / Math.PI) / 2 * n;
  const ox = W / 2 - cx * 256, oy = H / 2 - cy * 256;
  const xs = [], ys = [];
  for (let x = Math.floor(cx - W / 512); x <= Math.floor(cx + W / 512); x++) xs.push(x);
  for (let y = Math.floor(cy - H / 512); y <= Math.floor(cy + H / 512); y++) if (y >= 0 && y < n) ys.push(y);
  const tiles = { base: [0, 0], radar: [0, 0] };       // [loaded, failed]
  const dead = f => !f.ok && f.n > 0 && f.bad >= f.n;  // every tile of this frame failed
  const layer = (cls, kind, url) => {
    const d = document.createElement('div'); d.className = cls; d.ok = 0; d.bad = 0; d.n = 0;
    for (const ty of ys) for (const tx of xs) {
      const im = new Image();
      im.className = 'rd-t'; im.alt = ''; im.decoding = 'async'; im.draggable = false;
      im.style.left = (ox + tx * 256).toFixed(1) + 'px'; im.style.top = (oy + ty * 256).toFixed(1) + 'px';
      d.n++;
      im.onload = () => { tiles[kind][0]++; if (!d.ok++ && d.classList.contains('on')) radarShow(R.idx); };   // first picture in: drop "loading"
      im.onerror = () => { tiles[kind][1]++; d.bad++; im.style.display = 'none'; };
      im.src = url(((tx % n) + n) % n, ty);
      d.appendChild(im);
    }
    return d;
  };
  box.appendChild(layer('rd-base', 'base', (x, y) => baseTile(z, x, y)));
  R.offs = RADAR_OFFSETS.slice();
  R.idx = Math.min(R.idx, R.offs.length - 1);
  R.offs.forEach((off, k) => box.appendChild(layer('rd-fr' + (k === R.idx ? ' on' : ''), 'radar', (x, y) => radarTile(off, z, x, y))));
  const ui = document.createElement('div');
  ui.innerHTML = `<div class="rd-dot"></div>
    <div class="rd-zoom"><button data-rz="1" aria-label="Zoom in">+</button><button data-rz="-1" aria-label="Zoom out">−</button></div>
    <div class="rd-bar"><button class="rd-play" data-rplay aria-label="Play or pause the loop">▶</button>
      <input id="rdScrub" type="range" min="0" max="${R.offs.length - 1}" step="1" value="${R.idx}" aria-label="Radar time"><span class="rd-time" id="rdTime"></span></div>
    <span class="rd-kind" id="rdKind" hidden>Forecast</span>
    <div class="rd-attr">© OpenStreetMap © CARTO · Radar: NWS NEXRAD, forecast: NWS HRRR, via Iowa Environmental Mesonet</div>`;
  while (ui.firstChild) box.appendChild(ui.firstChild);
  radarShow(R.idx);
  // The forecast frames go in after "Now" once the model run's time is known.
  hrrrInit().then(init => {
    if (document.getElementById('rd') !== box || box.dataset.sig !== sig) return;
    let last = [...box.querySelectorAll('.rd-fr')].pop();
    for (const ahead of RADAR_AHEAD) {
      if (!hrrrTile(ahead, init, z, 0, 0)) continue;
      const fr = layer('rd-fr ahead', 'radar', (x, y) => hrrrTile(ahead, init, z, x, y));
      last.after(fr); last = fr;
      R.offs.push(-ahead);
    }
    const sc = document.getElementById('rdScrub');
    if (sc) { sc.max = R.offs.length - 1; scrubFill(sc); }
    setTimeout(() => {                                   // forecast frames whose every tile failed are dropped too
      if (document.getElementById('rd') !== box || box.dataset.sig !== sig) return;
      const frs = [...box.querySelectorAll('.rd-fr')], showing = R.offs[R.idx];
      for (let k = frs.length - 1; k >= 0; k--) if (dead(frs[k]) && R.offs[k] < 0) { frs[k].remove(); R.offs.splice(k, 1); }
      const sc2 = document.getElementById('rdScrub');
      if (sc2) { sc2.max = R.offs.length - 1; scrubFill(sc2); }
      const at = R.offs.indexOf(showing);
      if (at >= 0) R.idx = at; else radarShow(Math.min(R.idx, R.offs.length - 1));
    }, 9000);
  }).catch(() => {
    // No run time: show the latest radar on its own, and say why the loop is missing.
    if (document.getElementById('rd') !== box || box.dataset.sig !== sig || box.querySelector('.rd-note')) return;
    box.insertAdjacentHTML('beforeend', '<div class="rd-note over small">No radar forecast right now: showing the latest radar.</div>');
  });
  // Start the loop for you, unless you have already played, paused or scrubbed it; a redraw keeps it playing if it was.
  if (wasPlaying || (!R.touched && !calm())) setTimeout(() => {
    if (document.getElementById('rd') !== box || box.dataset.sig !== sig || (R.touched && !wasPlaying)) return;
    if (!wasPlaying) { const frs = [...box.querySelectorAll('.rd-fr')], k = frs.findIndex(f => f.ok); radarShow(k < 0 ? R.offs.length - 1 : k); }
    radarPlay(true);
  }, wasPlaying ? 300 : 1800);
  // If nothing arrived, say so rather than leave a blank map. Frames whose every tile failed
  // are dropped, so the loop and the slider only hold pictures that exist. Frames still on their
  // way are kept (the loop skips them until they arrive): IEM draws forecast tiles when first
  // asked, so the later hours can take a while, and dropping them on a timer cut the loop short.
  setTimeout(() => {
    if (document.getElementById('rd') !== box || box.dataset.sig !== sig || box.querySelector('.rd-note:not(.small)')) return;
    const frs = [...box.querySelectorAll('.rd-fr')], showing = R.offs[R.idx];
    for (let k = frs.length - 1; k >= 0; k--) if (dead(frs[k]) && (R.offs[k] > 50 || R.offs[k] < 0)) { frs[k].remove(); R.offs.splice(k, 1); }
    const sc = document.getElementById('rdScrub');
    if (sc) { sc.max = R.offs.length - 1; scrubFill(sc); }
    const at = R.offs.indexOf(showing);
    radarShow(at >= 0 ? at : R.offs.length - 1);
    if (!tiles.base[0] && !tiles.radar[0]) {
      stopRadar();
      box.querySelectorAll('.rd-note.small').forEach(n => n.remove());   // nothing loaded at all: that is the message, not the forecast
      box.insertAdjacentHTML('beforeend', '<div class="rd-note over"><b>Radar couldn’t load</b>Check your connection, or <a href="https://radar.weather.gov/" target="_blank" rel="noopener">open the NWS radar</a>.</div>');
    } else if (!tiles.radar[0]) {
      box.querySelectorAll('.rd-note.small').forEach(n => n.remove());
      box.insertAdjacentHTML('beforeend', '<div class="rd-note over small">Radar images aren’t available right now.</div>');
    }
  }, 9000);
}

// A temperature's colour on the five-stop Celsius ramp: cold blue through green to hot orange
// (in Vintage, cold teal through olive and mustard to hot burnt orange, the Retro colours).
// Absolute, so 30° looks the same in any week.
const pearlDark = () => { const t = document.documentElement.dataset.theme; return t === 'dark' || (t !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches); };
function rampOf(m) {
  const f = (m.entity.attributes.temperature_unit || '').indexOf('F') >= 0;
  const all = {
    vintage: [[0, [47, 128, 138]], [10, [64, 152, 134]], [18, [137, 152, 48]], [25, [227, 167, 47]], [32, [216, 87, 42]]],
    layers: pearlDark()   // Pearl: quiet - ice blue, through white (carbon by day), to a soft amber
      ? [[0, [126, 168, 255]], [10, [150, 200, 238]], [18, [214, 226, 240]], [25, [240, 210, 162]], [32, [240, 164, 132]]]
      : [[0, [62, 104, 186]], [10, [72, 124, 156]], [18, [92, 98, 110]], [25, [166, 124, 64]], [32, [176, 88, 64]]],
    grid: [[0, [96, 125, 160]], [10, [140, 160, 185]], [18, [168, 174, 184]], [25, [251, 96, 73]], [32, [228, 31, 36]]],   // cold steel to hot red
    glass: [[0, [122, 184, 255]], [10, [90, 200, 250]], [18, [126, 217, 87]], [25, [255, 214, 10]], [32, [255, 159, 10]]],
    material: [[0, [66, 133, 244]], [10, [36, 193, 224]], [18, [52, 168, 83]], [25, [251, 188, 4]], [32, [234, 67, 53]]],   // Google's blue, through green and yellow, to its red
  };
  const stops = all[look()] || all.vintage;   // a look with no ramp of its own takes Vintage's, never none
  return t => {
    const c = f ? (t - 32) * 5 / 9 : t;
    if (c <= stops[0][0]) return `rgb(${stops[0][1]})`;
    for (let i = 1; i < stops.length; i++) {
      if (c <= stops[i][0]) {
        const k = (c - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]);
        const rgb = stops[i - 1][1].map((a, j) => Math.round(a + (stops[i][1][j] - a) * k));
        return `rgb(${rgb})`;
      }
    }
    return `rgb(${stops[stops.length - 1][1]})`;
  };
}

// Range bars against the week's own min/max, coloured by ABSOLUTE
// temperature through the five-stop Celsius ramp; a dot on Today marks now.
function wDays(m) {
  const { entity, fc, tz } = m;
  const days = (fc.daily || []).slice(0, 7);
  if (!days.length) return '';
  const unit = entity.attributes.precipitation_unit || '';
  const ramp = rampOf(m);
  const min = Math.min.apply(null, days.map(d => d.l));
  const max = Math.max.apply(null, days.map(d => d.h));
  const span = Math.max(1, max - min);
  // A column per day: the high over a bar that runs down to the low, every bar on the same
  // scale (the week's own lowest low to highest high), so the week's shape shows at a glance.
  const CH = 128;                                     // px of bar for the week's whole range
  const yOf = t => (1 - (t - min) / span) * CH;
  const cur = entity.attributes.temperature;
  const cols = days.map((d, i) => {
    const name = i === 0 ? 'Today' : new Date(d.t * 1000).toLocaleDateString([], { weekday: 'short', timeZone: tz });
    const icon = V.icons[d.c] || 'weather-cloudy';
    const tint = tintOf(d.c);
    const top = yOf(d.h), len = Math.max(6, yOf(d.l) - top);
    const now = i === 0 && cur != null && d.h > d.l
      ? `<i class="dc-now" style="top:${((1 - (Math.min(Math.max(cur, d.l), d.h) - d.l) / (d.h - d.l)) * 100).toFixed(1)}%"></i>` : '';
    return `<div class="dc" data-day="${i}" role="button" tabindex="0" aria-label="Details for ${i === 0 ? 'today' : dayLong(d.t, tz)}">
      <div class="dc-n">${name}</div>
      <div class="dc-ic">${svg(icon, 24, `color:${tint};`)}</div>
      <div class="dc-r">${wet(m, d.r) ? d.r + unit : ''}</div>
      <div class="dc-area" style="height:${CH + 48}px">
        <div class="dc-hi" style="top:${top.toFixed(1)}px">${d.h}°</div>
        <div class="dc-bar" style="top:${(top + 22).toFixed(1)}px;height:${len.toFixed(1)}px;background:linear-gradient(0deg,${ramp(d.l)},${ramp(d.h)})">${now}</div>
        <div class="dc-lo" style="top:${(top + 26 + len).toFixed(1)}px">${d.l}°</div>
      </div>
    </div>`;
  });
  return `<div class="w3-dhead">7-day forecast</div><div class="dcols">${cols.join('')}</div>`;
}

// Active NWS watches/warnings/advisories for this point, most severe first.
function alertCards(m) {
  const rank = SEV;
  const vin = vintage();
  const tint = vin ? { Extreme: 'var(--wv-al-hi)', Severe: 'var(--wv-al-hi)', Moderate: 'var(--wv-al-mid)' } : { Extreme: '#FF453A', Severe: '#FF453A', Moderate: '#FF9F0A' };
  return m.alerts.slice().sort((a, b) => (rank[a.severity] ?? 4) - (rank[b.severity] ?? 4)).map((a, i) => {
    const c = tint[a.severity] || (vin ? 'var(--wv-al-lo)' : '#FFD60A');
    // NWS leaves out a field now and then: a nameless alert is a "Weather alert", and an end that is not a date shows its severity instead
    const ends = a.ends ? new Date(a.ends) : null;
    const until = ends && !isNaN(ends) ? 'Until ' + ends.toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit', timeZone: m.tz }) : a.severity || '';
    const event = a.event || 'Weather alert';
    const key = event + '|' + a.ends;
    const open = !!S.alertOpen[key];
    return `<div class="alert${open ? ' open' : ''}">
      <button data-alert="${esc(key)}" aria-expanded="${open}">
        <span class="dot" style="background:${vin ? `color-mix(in srgb, ${c} 16%, transparent)` : c + '22'};color:${c};">${svg('alert', 20)}</span>
        <span class="t"><b${a.event ? ' translate="no"' : ''}>${esc(event)}</b><small>${esc(until)}</small></span>
        <span class="chev">${svg('chevron-right', 20)}</span>
      </button>
      <div class="body" translate="no">${esc([a.desc, a.instr].filter(Boolean).join('\n\n'))}</div>
    </div>`;
  }).join('');
}

// ---- Render: build strings, touch the DOM only where a string changed ----
const esc = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
const app = document.getElementById('app');
const parts = {};
function slot(id, tag, cls) {
  let el = document.getElementById(id);
  if (!el) { el = document.createElement(tag); el.id = id; if (cls) el.className = cls; }
  return el;
}
function put(el, html) { if (parts[el.id] !== html) { el.innerHTML = html; parts[el.id] = html; } }

// The places pill at the bottom, the same floating menu as Sports': one pill naming the place on screen (Current
// location for where you are, wherever that is; the trip and your cities by name), with its
// icon (the arrow for where you are, the plane for the trip, a city's weather), and a tap opens the menu upwards: every
// place in the swipe's order, with its temperature and a tick by the one on screen, then Add a city under a line,
// which opens Your places with the search ready. Swiping the card still moves between places, and the pill follows.
// Drawn on every render, hidden until there is a place on screen, and gone while a sheet is open.
const vbar = document.getElementById('vbar'), placeBtn = document.getElementById('placeBtn'), placeMenu = document.getElementById('placeMenu');
const shortName = s => String(s || '').split(',')[0].trim();
const CHEV = '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" style="transform:rotate(180deg)"><path fill="currentColor" d="' + MDI['chevron-down'] + '"/></svg>';
const TICK = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.6 12.8l4.3 4.3a.7.7 0 0 0 1 0L19.4 7.6"/></svg>';
// a place's name, how VoiceOver reads it, its icon and its temperature now (from the forecast kept for it, if any)
function placeInfo(id) {
  const p = id === 'here' ? S.here : id === 'trip' ? S.trip : S.places[+id.slice(1)];
  // where you are is called Current location, not its town (VoiceOver adds the town); the trip and your cities by name
  const town = id === 'here' && S.here && S.here.name && S.here.name !== 'My Location' ? S.here.name : '';
  const name = id === 'here' ? 'Current location' : (p && p.name) || '';
  const label = id === 'here' ? (town ? 'Current location, ' + town : 'Current location') : id === 'trip' ? 'Trip, ' + name : name;
  const c = p && S.cache[keyOf(p)] && S.cache[keyOf(p)].cur && S.cache[keyOf(p)].cur.tF != null ? S.cache[keyOf(p)] : null;
  let icon = id === 'here' ? 'navigation-variant' : id === 'trip' ? 'airplane' : 'weather-partly-cloudy';
  if (c && id !== 'here' && id !== 'trip') {
    const night = !isDayAt(sunEvents(c.lat, c.lon, Date.now(), 2), Date.now() / 1000);
    const k = c.cur.c === 'sunny' && night ? 'clear-night' : c.cur.c;
    icon = (night && V.icons[k + '-night']) || V.icons[k] || 'weather-cloudy';
  }
  const temp = c ? Math.round(S.units === 'metric' ? (c.cur.tF - 32) * 5 / 9 : c.cur.tF) + '°' : '';
  const keep = id === 'here' ? '' : ' translate="no"';   // a city stays as it is
  return { name, label, icon, temp, keep };
}
function drawPlaceMenu() {
  swOpenRow = null;
  const cur = currentId();
  placeMenu.innerHTML = placeIds().map(id => {
    const on = id === cur, f = placeInfo(id);
    const item = `<button type="button" role="menuitemradio" data-place="${id}" aria-checked="${on}" aria-selected="${on}" aria-label="${esc(f.label + (f.temp ? ', ' + f.temp : ''))}"${id[0] === 'p' ? ' aria-keyshortcuts="Delete"' : ''}>
      <span class="ic">${svg(f.icon, 20, '')}</span><span class="k"${f.keep}>${esc(shortName(f.name))}</span>${f.temp ? `<span class="sub">${f.temp}</span>` : ''}<span class="tick">${TICK}</span></button>`;
    // a saved city can be swiped left to Delete (Current location and the trip can't: they aren't yours to remove)
    return id[0] === 'p' ? `<div class="pm-sw" data-sw="${id}"><button type="button" class="pm-del" data-del="${id.slice(1)}" tabindex="-1" aria-hidden="true">Delete</button>${item}</div>` : item;
  }).join('') + `<hr><button type="button" role="menuitem" data-place-add aria-label="Add a city"><span class="ic">${svg('plus', 20, '')}</span><span class="k">Add a city</span></button>`;
  placeToast();
}
function closePlaceMenu() { swOpenRow = null; placeMenu.hidden = true; placeBtn.setAttribute('aria-expanded', 'false'); placeToast(); }
function drawPill() {
  const show = !!S.loc;
  if (vbar.hidden === show) { vbar.hidden = !show; document.body.classList.toggle('docked', show); if (!show) closePlaceMenu(); }
  if (!show) return;
  const f = placeInfo(currentId() || 'here');
  const name = document.getElementById('pbName'), ic = document.getElementById('pbIcon');
  if (name.textContent !== shortName(f.name)) name.textContent = shortName(f.name);
  if (f.keep) name.setAttribute('translate', 'no'); else name.removeAttribute('translate');
  if (ic.dataset.t !== f.icon) { ic.dataset.t = f.icon; ic.innerHTML = svg(f.icon, 18, ''); }
  placeBtn.setAttribute('aria-label', 'Places: ' + f.label);
  if (!placeBtn.querySelector('.vb-chev svg')) placeBtn.querySelector('.vb-chev').innerHTML = CHEV;
  if (!placeMenu.hidden && !swOpenRow) drawPlaceMenu();   // a row swiped open stays open
}
placeBtn.addEventListener('click', e => {
  e.stopPropagation();
  if (!placeMenu.hidden) return closePlaceMenu();
  drawPlaceMenu(); placeMenu.hidden = false; placeBtn.setAttribute('aria-expanded', 'true'); placeToast();
  const on = placeMenu.querySelector('[aria-selected="true"]');
  if (on) { on.scrollIntoView({ block: 'nearest' }); if (e.detail === 0) on.focus(); }   // from the keyboard, the focus goes into the menu
});
placeMenu.addEventListener('click', e => {
  e.stopPropagation();
  if (swSuppress) return;
  const del = e.target.closest('[data-del]');
  if (del) { swClose(); return deletePlace(+del.dataset.del); }
  if (swOpenRow) { const was = swOpenRow; swClose(); if (was.contains(e.target)) return; }   // a tap on a row left open puts it back
  if (e.target.closest('[data-place-add]')) { closePlaceMenu(); openSheet(); return addCity(); }
  const b = e.target.closest('[data-place]');
  if (!b) return;
  closePlaceMenu();
  if (b.dataset.place !== currentId()) pickPlace(b.dataset.place);
});
// Swipe a saved city left, as a row in Mail or Notes: Delete is shown in the space it leaves, a short swipe leaves it
// open, all the way deletes it at once; up and down still scroll the menu.
let swOpenRow = null, swSuppress = false;
const DEL_W = 84;
function swSet(row, dx, animate) {
  const item = row.querySelector('[data-place]'), del = row.querySelector('.pm-del');
  item.style.transition = del.style.transition = animate ? '' : 'none';
  item.style.transform = dx ? `translateX(${dx}px)` : '';
  del.style.width = Math.max(0, -dx) + 'px';
  row.classList.toggle('show', dx < 0);
}
function swClose() { if (swOpenRow) { swSet(swOpenRow, 0, true); swOpenRow = null; } }
(function () {
  let row = null, x0 = 0, y0 = 0, dx = 0, base = 0, axis = null;
  placeMenu.addEventListener('touchstart', e => {
    const r = e.target.closest('.pm-sw');
    if (swOpenRow && swOpenRow !== r) swClose();
    if (!r || e.touches.length !== 1) { row = null; return; }
    row = r; x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; dx = 0; axis = null;
    base = swOpenRow === r ? -DEL_W : 0;
  }, { passive: true });
  placeMenu.addEventListener('touchmove', e => {
    if (!row) return;
    const mx = e.touches[0].clientX - x0, my = e.touches[0].clientY - y0;
    if (!axis) { if (Math.abs(mx) < 10 && Math.abs(my) < 10) return; axis = Math.abs(mx) > Math.abs(my) * 1.2 ? 'x' : 'y'; if (axis === 'y') { row = null; return; } }
    e.preventDefault();
    dx = Math.min(0, Math.max(-row.offsetWidth, base + mx));
    swSet(row, dx, false);
    row.classList.toggle('armed', -dx > row.offsetWidth * 0.6);
  }, { passive: false });
  const end = () => {
    if (!row || axis !== 'x') { row = null; return; }
    const r = row; row = null; r.classList.remove('armed');
    swSuppress = true; setTimeout(() => { swSuppress = false; }, 80);
    if (-dx > r.offsetWidth * 0.6) { swOpenRow = null; swSet(r, -r.offsetWidth, true); setTimeout(() => deletePlace(+r.dataset.sw.slice(1)), 160); return; }
    if (-dx > 48) { swSet(r, -DEL_W, true); swOpenRow = r; r.querySelector('.pm-del').tabIndex = 0; }
    else { swSet(r, 0, true); if (swOpenRow === r) swOpenRow = null; }
  };
  placeMenu.addEventListener('touchend', end);
  placeMenu.addEventListener('touchcancel', end);
})();
// up and down move along the menu, Delete (or Backspace) removes the saved city with the focus, with Undo; Escape (or
// a tap anywhere else) closes it
placeMenu.addEventListener('keydown', e => {
  const city = (e.key === 'Delete' || e.key === 'Backspace') && e.target.closest('.pm-sw [data-place]');
  if (city) { e.preventDefault(); deletePlace(+city.dataset.place.slice(1)); const next = placeMenu.querySelector('[data-place]'); if (next) next.focus(); return; }
  const items = [...placeMenu.querySelectorAll('button:not(.pm-del)')], i = items.indexOf(document.activeElement);
  const n = e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowUp' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : null;
  if (n == null) return;
  e.preventDefault();
  items[(n + items.length) % items.length].focus();
});
document.addEventListener('click', e => { if (!placeMenu.hidden && !e.target.closest('#vbar')) closePlaceMenu(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !placeMenu.hidden) { closePlaceMenu(); placeBtn.focus(); } });
const skyEl = document.getElementById('sky');
// Messages and the welcome screen sit on the plain dark background; while a place loads, the last sky stays.
function renderShell(inner, keepSky) {
  for (const k in parts) delete parts[k];
  if (!keepSky) { skyEl.hidden = true; skyEl.innerHTML = ''; delete parts.sky; document.body.style.background = ''; delete document.documentElement.dataset.c; }
  app.innerHTML = inner;
}
// Vintage: the disc and shapes of the sky sit behind the hero, wherever the alerts above it leave it, and
// scroll away with the page. (In Standard the sky fills the screen, where its style sheet puts it.)
function placeSky() {
  const c = document.getElementById('card');
  if (!vintage()) { skyEl.style.top = ''; skyEl.style.removeProperty('--pad'); return; }
  if (!c || skyEl.hidden) return;
  const at = Math.max(0, Math.round(c.getBoundingClientRect().top + window.scrollY)), y = Math.max(0, at - 120);   // a little room above the card, so the disc is not cut off at the top
  skyEl.style.top = y + 'px'; skyEl.style.setProperty('--pad', (at - y) + 'px');
}
window.addEventListener('resize', placeSky);
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function render() { draw(); drawPill(); }
function draw() {
  if (!S.loc) return S.locating ? renderShell(`<div class="skeleton" aria-hidden="true"><p class="locating">Finding where you are…</p></div>${S.places.length ? `<div class="row-c"><button class="pill" data-action="location">${svg('magnify', 18)}Choose a place</button></div>` : ''}`) : renderWelcome();
  if (!S.data || S.data.key !== locKey()) {
    if (S.error) return renderMsg('Couldn’t load the forecast', esc(S.error), true);
    return renderShell('<div class="skeleton" aria-hidden="true"></div>', true);
  }
  const m = model(S.data);
  const night = m.sun.night, c = m.entity.state;
  const sk = skies(), sky = (night && sk[c + '-night']) || sk[c] || sk.cloudy;

  const card = slot('card', 'section', 'w3-card');
  const hero = slot('hero', 'div', 'w3-hero');
  const hours = slot('hours', 'div', 'w3-hours');
  const days = slot('days', 'div', 'w3-days');
  const foot = slot('foot', 'div', 'foot');
  const alerts = slot('alerts', 'div', 'alerts');
  if (!card.contains(days)) { card.replaceChildren(hero, hours, days); }
  if (!app.contains(card) || app.firstElementChild !== alerts) { app.replaceChildren(alerts, card, foot); }

  put(hero, pearl() ? plHero(m) : w3Hero(m));
  skyEl.hidden = false;
  put(skyEl, heroSky);
  if (vintage()) { document.documentElement.dataset.c = sky; document.body.style.background = ''; }   // the colour group: the ground, and the disc behind the top of the page (#vintage)
  else { document.body.style.background = sky; delete document.documentElement.dataset.c; }          // the same colours under the sky layer, for the bounce at either end of the page
  S.heroRise = false;
  // Keep the tray where you left it: remember which hour is at its left edge, and after a
  // repaint (or the hour rolling over) put that same hour back there. A new place starts at "Now".
  const tray = document.getElementById('hxTray');
  let anchor = null;
  if (tray && !S.swap && tray.scrollLeft > 4) {
    const edge = tray.getBoundingClientRect().left, c = [...tray.querySelectorAll('[data-hour]')].find(c => c.getBoundingClientRect().right > edge + 6);
    if (c) anchor = { t: c.dataset.hour, d: c.getBoundingClientRect().left - edge };
  }
  put(hours, pearl() && S.view === 'now' ? plHours(m) : w3Hours(m));
  const tray2 = document.getElementById('hxTray');
  if (tray2 && anchor) {
    const c = tray2.querySelector(`[data-hour="${anchor.t}"]`);
    tray2.scrollLeft = c ? tray2.scrollLeft + c.getBoundingClientRect().left - tray2.getBoundingClientRect().left - anchor.d : 0;
  }
  const vsw = document.getElementById('vsw');
  slide(vsw, vsw && vsw.querySelector('[aria-pressed="true"]'), 'wxview', { jump: !S.vswPlaced });
  S.vswPlaced = true;
  if (S.view === 'radar') radarSync(); else stopRadar();
  if (S.swap) {                                       // a new place slides in from the side you swiped toward
    S.swap = false;
    const swiped = S.swipeIn; S.swipeIn = false;
    if (!calm()) {
      skyEl.animate([{ opacity: 0.25 }, { opacity: 1 }], { duration: 480, easing: 'ease-out' });
      const w = card.offsetWidth;   // after a swipe it comes in from the edge the old one left by; after a tap, from a little way off
      card.animate([{ opacity: swiped ? 0.35 : 0, transform: `translateX(${(S.dir || 1) * (swiped ? w : w * 0.3)}px)` }, { opacity: 1, transform: 'none' }],
        { duration: swiped ? 360 : 420, easing: 'cubic-bezier(.22,1,.36,1)' });
    }
  }
  put(days, pearl() ? plDays(m) : wDays(m));

  const at = new Date(S.data.fetchedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const status = S.loading ? `${svg('refresh', 14, '').replace('class="i"', 'class="i spin"')} Updating…`
    : S.error ? `Offline · showing ${at}`
    : S.locError && S.loc.mode === 'gps' ? `Location unavailable · last known place · ${at}`
    : `${S.data.src}${S.data.note ? ' (' + S.data.note + ')' : ''} · ${at}`;
  put(alerts, alertCards(m));
  placeSky();
  put(foot, `<button data-action="refresh" aria-label="Refresh">${S.loading ? '' : svg('refresh', 14)}${status}</button><span aria-hidden="true">·</span><button data-action="location" aria-label="Settings">${GEAR}Settings</button>`);
}

function renderMsg(title, body, retry) {
  renderShell(`<div class="msg"><b>${title}</b>${body}<div class="row">
    ${retry ? `<button class="pill primary" data-action="refresh">${svg('refresh', 18)}Try again</button>` : ''}
    <button class="pill" data-action="location">${svg('magnify', 18)}Choose a place</button></div></div>`);
}

function renderWelcome() {
  renderShell(`<div class="msg"><b>Weather</b>Use your location, or search for a city.<div class="row">
    <button class="pill primary" data-action="gps">${svg('crosshairs-gps', 18)}Use my location</button>
    <button class="pill" data-action="location">${svg('magnify', 18)}Search</button></div>
    ${S.error ? `<p class="note" style="margin:12px 0 0;">${esc(S.error)}</p>` : ''}</div>`);
}

// ---- Settings: the sheet the place name and the Places button open ----
// As in every app (../home/settings.js): Design · Your places (the search, My Location, the trip, your cities) · Units.
// Drawn once: the search's answers, your places and the units are put in again in place, so what's typed stays.
const wrap = document.getElementById('sheetWrap');
{
  const St = window.AllisonOS.settings;
  document.getElementById('setBody').innerHTML = (window.aosDesign ? St.section('Design', St.raw(aosDesign.picker(), { id: 'designBox' })) : '')
    + St.section('Your places', [
      St.input({ id: 'q', type: 'search', title: 'Add a city', placeholder: 'City name', attrs: 'autocomplete="off" enterkeyhint="search"' }),
      St.raw('<div class="list" id="results"></div>'),
      St.raw('<div class="list" id="placesList"></div>'),
    ])
    + St.section('Units', St.choice({ id: 'units', title: 'Temperature, wind and rain', options: [['us', '°F · mph · in'], ['metric', '°C · km/h · mm']], value: S.units }));
  // Units: as picked, at once
  document.getElementById('setBody').addEventListener('click', e => {
    if (!e.target.closest('#units')) return;
    const u = St.pick(e);
    if (u && S.units !== u) { S.units = u; store.set('units', S.units); syncUnits(); placesList.innerHTML = placesRows(); render(); }
  });
}
const q = document.getElementById('q');
const results = document.getElementById('results');
const placesList = document.getElementById('placesList');
document.querySelector('.sheet h2 button').innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.6 12.8l4.3 4.3a.7.7 0 0 0 1 0L19.4 7.6"/></svg>';   // Done

// The sheet's list: My Location first, your next trip's destination while there is one (its dates under
// the name, no remove: it comes from Travel), then each saved city with its weather, and a way to remove it.
function placesRows() {
  const cur = currentId();
  const row = (id, key, title, sub, here, removable, trip) => {
    const c = S.cache[key] && S.cache[key].cur && S.cache[key].cur.tF != null ? S.cache[key] : null;
    const t = c ? Math.round(S.units === 'metric' ? (c.cur.tF - 32) * 5 / 9 : c.cur.tF) + '°' : '';
    // The same day-or-night face the card wears: a clear sky at night is a moon, not a sun.
    let face = null;
    if (c) {
      const night = !isDayAt(sunEvents(c.lat, c.lon, Date.now(), 2), Date.now() / 1000);
      const k = c.cur.c === 'sunny' && night ? 'clear-night' : c.cur.c;
      face = { icon: (night && V.icons[k + '-night']) || V.icons[k] || 'weather-cloudy', tint: tintOf(k), words: V.words[k] || '' };
    }
    const icon = here ? svg('navigation-variant', 24, 'color:var(--accent);') : trip ? svg('airplane', 24, 'color:var(--accent);')
      : svg(face ? face.icon : 'weather-partly-cloudy', 26, face ? `color:${face.tint};` : 'color:var(--muted);');
    const words = face && !trip ? face.words : '';   // the trip row keeps its dates
    const keep = s => s && s !== 'My Location' ? ' translate="no"' : '';   // a city stays as it is
    return `<div class="prow${cur === id ? ' on' : ''}"><button class="pmain" data-pick-place="${id}">${icon}<span class="pn"><b${here ? '' : keep(title)}>${esc(title)}</b><small${words || trip || (here && (!S.here || S.locError)) ? '' : keep(sub)}>${esc(words || sub || '')}</small></span><span class="pr-t">${t}</span></button>${removable ? `<button class="prm" data-remove="${id.slice(1)}" aria-label="Remove ${esc(title)}">${svg('close', 18)}</button>` : ''}</div>`;
  };
  return row('here', S.here && keyOf(S.here), 'My Location', S.locError ? 'Location unavailable · tap to retry' : (S.here ? S.here.name : 'Tap to find where you are'), true, false)
    + (S.trip ? row('trip', keyOf(S.trip), S.trip.name, 'Trip · ' + tripDates(S.trip), false, false, true) : '')
    + S.places.map((p, i) => row('p' + i, keyOf(p), p.name, p.sub, false, true)).join('');
}
function openSheet() {
  placesList.innerHTML = placesRows();
  syncUnits();
  wrap.classList.add('open');
  lockBehind(wrap);
}
// The pill's +: Your places opened (its dropdown too, as Settings' sections fold) and the search ready to type in,
// while the tap still counts, so a phone brings up its keyboard.
function addCity() {
  const d = q.closest('details'); if (d) d.open = true;
  q.focus({ preventScroll: true });
  q.scrollIntoView({ block: 'nearest' });
}
const hourWrap = document.getElementById('hourWrap');
const hourBody = document.getElementById('hourBody');
const hourTitle = document.getElementById('hourTitle');
const hourNav = hourWrap.querySelectorAll('[data-hstep]');
hourNav[0].innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
hourNav[1].innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';
hourWrap.querySelector('.hnav [data-close]').innerHTML = svg('close', 18);

// Tap an hour: a Liquid Glass sheet with everything about it, and arrows to step through the day.
function fillHour() {
  if (!S.data) return closeSheet();
  const m = model(S.data), hrs = hourSeq(m).filter(x => x.kind === 'hour');
  if (!hrs.length) return closeSheet();
  let i = hrs.findIndex(x => x.t >= S.hourT);          // the hour you tapped may have passed since
  if (i < 0) i = hrs.length - 1;
  const x = hrs[i], tz = m.tz, a = m.entity.attributes, metric = (a.temperature_unit || '').indexOf('C') >= 0;
  S.hourT = x.t;
  hourTitle.textContent = x.now ? 'Now' : `${dayFmt(x.t, tz)} ${hrFmt(x.t, tz)}`;
  navState(hourNav, i === 0, i === hrs.length - 1);
  const sk = skies(), sky = (x.dark && sk[x.c + '-night']) || sk[x.c] || sk.cloudy;
  const icon = (x.dark && V.icons[x.c + '-night']) || V.icons[x.c] || 'weather-cloudy';
  const tint = tintOf(x.c);
  const unitW = a.wind_speed_unit || 'mph';
  const tile = (k, ico, label, value, sub, extra) => `<div class="hd-tile" style="--k:${k}"><div class="hd-k">${ico}${label}</div><div class="hd-v">${value}</div><div class="hd-s">${sub || '&nbsp;'}</div></div>`;
  const d = x.fv == null ? null : x.fv - x.v;
  const rain = m.rKind === 'pop' ? `${Math.round(x.r)}%` : (x.r > 0 ? `${x.r} ${a.precipitation_unit || ''}` : 'None');
  const rot = ((x.wd || 0) + 180) % 360;
  const tiles = [
    tile(1, line('smile', 17), 'Feels like', x.fv == null ? '–' : x.fv + '°', d == null ? '' : d > 0 ? `${d}° warmer than the air` : d < 0 ? `${-d}° cooler than the air` : 'Same as the air'),
    tile(2, line('drop', 17), 'Humidity', x.hv == null ? '–' : x.hv + '%', x.hv == null ? '' : dampWord(x.hv)),
    tile(3, line('wind', 17), 'Wind', x.wv == null ? '–' : `<span class="hd-arrow" style="transform:rotate(${x.wd == null ? 0 : rot}deg)">${svg('navigation', 22, '')}</span>${x.wv}<small> ${unitW}</small>`, x.wd == null ? '' : `From the ${compassLong(x.wd)}`),
    tile(4, svg('umbrella-outline', 17, ''), m.rKind === 'pop' ? 'Chance of rain' : 'Rain', rain, wet(m, x.r) ? '' : (m.rKind === 'pop' ? 'Unlikely' : 'Dry hour'))
  ];
  const rise = m.sun.next_rising, set = m.sun.next_setting;
  const daylight = rise && set ? `<div class="hd-tile wide" style="--k:5"><div class="hd-k">${svg('weather-sunset-up', 18, `color:${SUN()};`)}Sunrise</div><div class="hd-v">${minFmt(rise, tz)}</div></div><div class="hd-tile wide" style="--k:5"><div class="hd-k">${svg('weather-sunset-down', 18, `color:${SUN()};`)}Sunset</div><div class="hd-v">${minFmt(set, tz)}</div></div>` : '';
  hourBody.innerHTML = `<div class="hd-hero" ${heroBg(sky)}>
      <div><div class="hd-temp">${x.v}<span>°</span></div><div class="hd-words">${(x.dark && x.c === 'sunny') ? 'Clear' : (V.words[x.c] || x.c)}</div></div>
      ${svg(icon, 76, vintage() ? 'color:var(--wv-disc-ink);' : glowing(tint, 12, '99'))}
    </div>
    <div class="hd-grid">${tiles.join('')}${daylight}</div>${x.now ? nowSource(S.data.cur.how, tz, metric) : ''}`;
  hourBody.scrollTop = 0;
}
// Where Now's temperature came from, so it can be checked against another app.
function nowSource(how, tz, metric) {
  if (!how) return '';
  const st = how.name ? `${esc(how.name)} (${esc(how.st)})` : esc(how.st || 'the nearest station');
  const km = how.km == null ? '' : metric ? `${Math.round(how.km)} km` : `${Math.round(how.km / 1.609344)} mi`;
  const deg = d => `${d > 0 ? '+' : d < 0 ? '−' : '±'}${Math.abs(Math.round(metric ? d * 5 / 9 : d))}°`;
  const txt = how.kind === 'corrected' ? `NWS forecast, adjusted ${deg(how.adj)} by ${st} at ${minFmt(how.at, tz)}, ${km} away.`
    : how.kind === 'station' ? `From ${st} at ${minFmt(how.at, tz)}, ${km} away.`
    : 'NWS forecast for this spot.';
  return `<p class="note">${txt}</p>`;
}
function openHour(t) { S.hourT = t; fillHour(); hourWrap.classList.add('open'); lockBehind(hourWrap); }
function stepHour(dir) {
  const m = model(S.data), hrs = hourSeq(m).filter(x => x.kind === 'hour');
  const i = hrs.findIndex(x => x.t >= S.hourT), n = Math.max(0, Math.min(hrs.length - 1, (i < 0 ? hrs.length - 1 : i) + dir));
  S.hourT = hrs[n].t; fillHour();
}

const dayWrap = document.getElementById('dayWrap');
const dayBody = document.getElementById('dayBody');
const dayTitle = document.getElementById('dayTitle');
const dayNav = dayWrap.querySelectorAll('[data-dstep]');
dayNav[0].innerHTML = hourNav[0].innerHTML; dayNav[1].innerHTML = hourNav[1].innerHTML;
dayWrap.querySelector('.hnav [data-close]').innerHTML = svg('close', 18);

// One day, hour by hour, on a midnight-to-midnight axis: the temperature as a line in the
// ramp's colours, rain as bars along the bottom, night shaded, and Now marked on today
// (whose line starts at the current hour - the hours gone are not in the forecast).
function dayChart(m, hrs, rise, set) {
  const tz = m.tz, ramp = rampOf(m), metric = (m.entity.attributes.temperature_unit || '').indexOf('C') >= 0;
  const X0 = 6, X1 = 314, YT = 34, YB = 96, RB = 134, RH = 26;
  const x = f => X0 + f / 24 * (X1 - X0);
  const seen = new Set(), pts = [];
  for (const h of hrs) {                               // a clock-change day repeats an hour; keep the first
    const f = hourFrac(h.t, tz), k = Math.floor(f);
    if (h.p == null || seen.has(k)) continue;
    seen.add(k); pts.push({ f: k, h });
  }
  if (pts.length < 2) return '<div class="dd-none">Hour-by-hour detail isn\'t available for this day yet.</div>';
  const vs = pts.map(p => p.h.p), lo = Math.min.apply(null, vs), hi = Math.max.apply(null, vs);
  const span = Math.max(metric ? 4 : 7, hi - lo), base = lo - (span - (hi - lo)) / 2;   // a quiet day stays flat
  const y = v => YB - (v - base) / span * (YB - YT);
  const P = pts.map(p => [x(p.f + 0.5), y(p.h.p)]);
  // A smooth curve through every hour (whole degrees would otherwise look like stairs), flat
  // at each peak and trough so it never bulges past the day's real high or low.
  const ms = P.slice(1).map((q, i) => (q[1] - P[i][1]) / (q[0] - P[i][0]));
  const tg = P.map((q, i) => i === 0 ? ms[0] : i === P.length - 1 ? ms[i - 1] : ms[i - 1] * ms[i] < 0 ? 0 : (ms[i - 1] + ms[i]) / 2);
  let d = `M${P[0][0].toFixed(1)},${P[0][1].toFixed(1)}`;
  for (let i = 1; i < P.length; i++) {
    const [x0, y0] = P[i - 1], [x1, y1] = P[i], k = (x1 - x0) / 3;
    d += ` C${(x0 + k).toFixed(1)},${(y0 + tg[i - 1] * k).toFixed(1)} ${(x1 - k).toFixed(1)},${(y1 - tg[i] * k).toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}`;
  }
  const area = `${d} L${P[P.length - 1][0].toFixed(1)},${RB} L${P[0][0].toFixed(1)},${RB} Z`;
  const grad = [0, 1, 2, 3, 4].map(k => `<stop offset="${k / 4}" stop-color="${ramp(base + span * k / 4)}"/>`).join('');
  // Night: from the sun when it rises and sets that day, else hour by hour.
  let night = '';
  const band = (a, b) => b > a ? `<rect x="${x(a).toFixed(1)}" y="${YT - 26}" width="${(x(b) - x(a)).toFixed(1)}" height="${RB - YT + 26}" rx="6" fill="rgba(0,8,30,0.22)" class="dd-night"/>` : '';
  if (rise && set) night = band(0, hourFrac(rise, tz)) + band(hourFrac(set, tz), 24);
  else night = pts.filter(p => p.h.dark).map(p => band(p.f, p.f + 1)).join('');
  const wetH = h => m.rKind === 'pop' ? h.r / 100 : Math.min(1, h.r / (metric ? 5 : 0.2));
  const bars = pts.filter(p => p.h.r > 0).map(p => {
    const hgt = Math.max(2, wetH(p.h) * RH);
    return `<rect x="${(x(p.f) + 1.5).toFixed(1)}" y="${(RB - hgt).toFixed(1)}" width="${(x(1) - X0 - 3).toFixed(1)}" height="${hgt.toFixed(1)}" rx="2" fill="#5AC8FA" class="dd-rain" opacity="${(0.45 + 0.5 * wetH(p.h)).toFixed(2)}"/>`;
  }).join('');
  const hiP = pts.reduce((b, p) => p.h.p > b.h.p ? p : b), loP = pts.reduce((b, p) => p.h.p < b.h.p ? p : b);
  const cx = p => Math.min(X1 - 14, Math.max(X0 + 14, x(p.f + 0.5)));
  const mark = (p, above) => `<circle cx="${x(p.f + 0.5).toFixed(1)}" cy="${y(p.h.p).toFixed(1)}" r="4" fill="#fff" class="dd-pt"/>`
    + `<text class="lbl" x="${cx(p).toFixed(1)}" y="${(y(p.h.p) + (above ? -10 : 20)).toFixed(1)}" text-anchor="middle">${p.h.p}°</text>`;
  const marks = hi === lo ? mark(hiP, true) : mark(hiP, true) + mark(loP, false);
  const clock = H => new Date(Date.UTC(2000, 0, 1, H)).toLocaleTimeString([], { hour: 'numeric', timeZone: 'UTC' }).replace(/\s/g, '');
  const ticks = [6, 12, 18].map(H => `<line x1="${x(H)}" x2="${x(H)}" y1="${RB}" y2="${RB + 4}" stroke="rgba(255,255,255,0.3)" class="dd-tick"/><text x="${x(H)}" y="${RB + 17}" text-anchor="middle">${clock(H)}</text>`).join('');
  const nowF = hourFrac(Date.now() / 1000, tz);
  const nowM = ymd(Date.now() / 1000, tz) === ymd(pts[0].h.t, tz)
    ? `<line x1="${x(nowF).toFixed(1)}" x2="${x(nowF).toFixed(1)}" y1="${YT - 18}" y2="${RB}" stroke="#fff" class="dd-now" stroke-width="1.5" stroke-dasharray="2 3" opacity="0.75"/><text x="${Math.max(X0 + 12, x(nowF)).toFixed(1)}" y="${YT - 22}" text-anchor="middle">Now</text>` : '';
  return `<svg class="dd-chart" viewBox="0 0 320 156" role="img" aria-label="Temperature from ${lo}° to ${hi}° through the day">
      <defs><linearGradient id="ddT" gradientUnits="userSpaceOnUse" x1="0" y1="${YB}" x2="0" y2="${YT}">${grad}</linearGradient>
        <linearGradient id="ddA" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" class="dd-fade" stop-opacity="${vintage() ? 0.18 : 0.16}"/><stop offset="1" stop-color="#fff" class="dd-fade" stop-opacity="0"/></linearGradient></defs>
      ${night}
      <line x1="${X0}" x2="${X1}" y1="${RB}" y2="${RB}" stroke="rgba(255,255,255,0.22)" class="dd-base"/>
      ${bars}
      <path d="${area}" fill="url(#ddA)"/>
      <path d="${d}" fill="none" stroke="url(#ddT)" stroke-width="3.5" stroke-linecap="round"/>
      ${nowM}${marks}${ticks}
    </svg>
    <div class="dd-key"><span><i style="background:linear-gradient(90deg,${ramp(lo)},${ramp(hi)})"></i>Temperature</span><span><i ${vintage() ? 'class="dd-rain"' : 'style="background:#5AC8FA"'}></i>${m.rKind === 'pop' ? 'Chance of rain' : 'Rain'}</span><span><i ${vintage() ? 'class="dd-night"' : 'style="background:rgba(0,8,30,0.45)"'}></i>Night</span></div>`;   // Vintage: coloured by #vintage
}

// Tap a day: the hour popup's Liquid Glass sheet, for a whole day, with arrows to step through the week.
function fillDay() {
  if (!S.data) return closeSheet();
  const m = model(S.data), tz = m.tz, days = (m.fc.daily || []).slice(0, 7);
  if (!days.length) return closeSheet();
  let i = days.findIndex(d => ymd(d.t, tz) === S.dayKey);
  if (i < 0) i = S.dayKey < ymd(days[0].t, tz) ? 0 : days.length - 1;   // the day you opened may have passed since
  const d = days[i], key = ymd(d.t, tz), a = m.entity.attributes;
  const today = key === ymd(Date.now() / 1000, tz);
  S.dayKey = key;
  dayTitle.textContent = today ? 'Today' : dayLong(d.t, tz);
  navState(dayNav, i === 0, i === days.length - 1);
  const hrs = (m.fc.hourly || []).filter(h => ymd(h.t, tz) === key);
  const ev = sunEvents(S.data.lat, S.data.lon, Date.now(), 9).filter(e => !e.polar);
  const rise = ev.map(e => e.rise).find(t => ymd(t, tz) === key), set = ev.map(e => e.set).find(t => ymd(t, tz) === key);
  const sk = skies(), sky = sk[d.c] || sk.cloudy, icon = V.icons[d.c] || 'weather-cloudy', tint = tintOf(d.c);
  const tile = (k, ico, label, value, sub) => `<div class="hd-tile" style="--k:${k}"><div class="hd-k">${ico}${label}</div><div class="hd-v">${value}</div><div class="hd-s">${sub || '&nbsp;'}</div></div>`;
  const most = k => hrs.filter(h => h[k] != null).reduce((b, h) => !b || h[k] > b[k] ? h : b, null);
  const vals = k => hrs.map(h => h[k]).filter(v => v != null);
  const tiles = [];

  const top = most('r');
  if (m.rKind === 'pop') tiles.push(tile(2, svg('umbrella-outline', 17, ''), 'Chance of rain', `${Math.round(d.r)}%`,
    wet(m, d.r) && top && top.r >= 20 ? `Most likely around ${hrFmt(top.t, tz)}` : 'Unlikely'));
  else tiles.push(tile(2, svg('umbrella-outline', 17, ''), 'Rain', d.r > 0 ? `${d.r}<small> ${a.precipitation_unit || ''}</small>` : 'None',
    d.r > 0 ? (top && top.r > 0 ? `Heaviest around ${hrFmt(top.t, tz)}` : 'Total for the day') : 'A dry day'));
  const w = most('w');
  if (w) tiles.push(tile(3, line('wind', 17), 'Wind',
    `${w.deg == null ? '' : `<span class="hd-arrow" style="transform:rotate(${(w.deg + 180) % 360}deg)">${svg('navigation', 22, '')}</span>`}${w.w}<small> ${a.wind_speed_unit || 'mph'}</small>`,
    `Strongest at ${hrFmt(w.t, tz)}${w.deg == null ? '' : `, from the ${compass(w.deg)}`}`));
  const hu = vals('hum');
  if (hu.length) {
    const avg = Math.round(hu.reduce((s, v) => s + v, 0) / hu.length), hlo = Math.min.apply(null, hu), hhi = Math.max.apply(null, hu);
    tiles.push(tile(4, line('drop', 17), 'Humidity', `${avg}%`, hlo === hhi ? dampWord(avg) : `${dampWord(avg)}, ${hlo}–${hhi}%`));
  }
  const fl = vals('fl');
  if (fl.length) {
    const flo = Math.min.apply(null, fl), fhi = Math.max.apply(null, fl);
    tiles.push(tile(5, line('smile', 17), 'Feels like', `${fhi}°`, flo === fhi ? 'All day' : `Down to ${flo}°`));
  }
  if (rise && set) {
    const len = Math.round((set - rise) / 60);
    tiles.push(`<div class="hd-tile wide" style="--k:6"><div class="hd-k">${svg('weather-sunset-up', 18, `color:${SUN()};`)}Sunrise</div><div class="hd-v">${minFmt(rise, tz)}</div></div><div class="hd-tile wide" style="--k:6"><div class="hd-k">${svg('weather-sunset-down', 18, `color:${SUN()};`)}Sunset</div><div class="hd-v">${minFmt(set, tz)}</div><div class="hd-s">${Math.floor(len / 60)}h ${len % 60}m of daylight</div></div>`);
  }
  if (d.dt || d.nt) tiles.push(`<div class="hd-tile full" style="--k:7"><div class="hd-k">${line('text', 17)}Forecast</div>`
    + (d.dt ? `<p class="dd-txt"><b>${today ? 'Today' : 'Day'}</b><span translate="no">${esc(d.dt)}</span></p>` : '')
    + (d.nt ? `<p class="dd-txt"><b>${today ? 'Tonight' : 'Night'}</b><span translate="no">${esc(d.nt)}</span></p>` : '')
    + '<div class="hd-s">National Weather Service</div></div>');

  dayBody.innerHTML = `<div class="hd-hero" ${heroBg(sky)}>
      <div><div class="hd-temp" aria-label="High ${d.h}°, low ${d.l}°">${d.h}<span>°</span><em>${d.l}°</em></div><div class="hd-words">${V.words[d.c] || d.c}</div></div>
      ${svg(icon, 76, vintage() ? 'color:var(--wv-disc-ink);' : glowing(tint, 12, '99'))}
    </div>
    <div class="hd-grid"><div class="hd-tile full" style="--k:1"><div class="hd-k">${line('thermo', 17)}Through the day</div>${dayChart(m, hrs, rise, set)}</div>${tiles.join('')}</div>`;
  dayBody.scrollTop = 0;
}
function openDay(i) {
  if (!S.data) return;
  const m = model(S.data), d = (m.fc.daily || [])[i];
  if (!d) return;
  S.dayKey = ymd(d.t, m.tz); fillDay(); dayWrap.classList.add('open'); lockBehind(dayWrap);
}
function stepDay(dir) {
  const m = model(S.data), days = (m.fc.daily || []).slice(0, 7);
  const i = days.findIndex(d => ymd(d.t, m.tz) === S.dayKey), n = Math.max(0, Math.min(days.length - 1, (i < 0 ? 0 : i) + dir));
  S.dayKey = ymd(days[n].t, m.tz); fillDay();
}

// Disable a sheet's arrow at the first or last item without losing keyboard focus: a
// focused button that becomes disabled drops focus out of the sheet.
function navState(btns, atStart, atEnd) {
  const lost = (atStart && document.activeElement === btns[0]) || (atEnd && document.activeElement === btns[1]);
  btns[0].disabled = atStart; btns[1].disabled = atEnd;
  if (lost) (btns[atStart ? 1 : 0].disabled ? btns[0].closest('.sheet') : btns[atStart ? 1 : 0]).focus({ preventScroll: true });
}

let lastFocus = null;
function lockBehind(sheetWrap) {
  lastFocus = document.activeElement;
  closePlaceMenu(); app.inert = true; vbar.inert = true;                  // keys and screen readers stay inside the sheet
  document.documentElement.classList.add('sheet-up');   // and the places pill goes while it's open (the way out floats where it was)
  const sh = sheetWrap.querySelector('.sheet'); sh.tabIndex = -1; sh.focus({ preventScroll: true });
}
function closeSheet() {
  wrap.classList.remove('open'); hourWrap.classList.remove('open'); dayWrap.classList.remove('open'); q.blur();
  document.documentElement.classList.remove('sheet-up'); vbar.inert = false;
  if (app.inert) { app.inert = false; if (lastFocus && lastFocus.isConnected) lastFocus.focus({ preventScroll: true }); lastFocus = null; }
}
// The sliding glass thumb under the units switch (home/slide.js, loaded first).
const slide = (window.AllisonOS && window.AllisonOS.slide) || (() => {});
const units = document.getElementById('units');   // the Units choice in Settings
function syncUnits() {
  for (const b of units.querySelectorAll('[role="radio"]')) b.setAttribute('aria-checked', String(b.dataset.value === S.units));
}

// Settings > Design, the first section: Vintage, Standard, Layers or Tron, at once and just on this phone
// (../home/design.js). The screen and any open sheet are drawn again in the design picked, and the view
// buttons' and the places pill's sliding thumbs measured again (Futura and the system font are different widths).
if (window.aosDesign) aosDesign.bind(document.getElementById('designBox'));
window.addEventListener('aos:design', () => {
  S.vswPlaced = false;                                  // the view buttons' thumb jumps to its place, rather than sliding from where it was
  render();
  if (hourWrap.classList.contains('open')) fillHour();
  if (dayWrap.classList.contains('open')) fillDay();
  if (wrap.classList.contains('open')) placesList.innerHTML = placesRows();
  requestAnimationFrame(() => { const vsw = document.getElementById('vsw'); if (vsw) slide(vsw, vsw.querySelector('[aria-pressed="true"]'), 'wxview', { jump: true }); });
});

let searchTimer, searchSeq = 0;
q.addEventListener('input', () => {
  clearTimeout(searchTimer);
  const term = q.value.trim();
  if (term.length < 2) { searchSeq++; results.innerHTML = ''; return; }   // and drop any answer still on its way
  searchTimer = setTimeout(async () => {
    const seq = ++searchSeq;
    try {
      const j = await getJSON(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(term)}&count=8&language=en&format=json`, { headers: {} });
      if (seq !== searchSeq) return;
      const list = j.results || [];
      results.innerHTML = list.length ? list.map((p, i) =>
        `<button data-pick="${i}">${svg('weather-partly-cloudy', 20, 'color:var(--muted);')}<span translate="no">${esc(p.name)}<small>${esc([p.admin1, p.country].filter(Boolean).join(', '))}</small></span></button>`
      ).join('') : '<button disabled><span>No matches</span></button>';
      results._list = list;
    } catch (e) {
      if (seq === searchSeq) results.innerHTML = '<button disabled><span>Search is unavailable offline</span></button>';
    }
  }, 250);
});

// ---- Events ----
document.addEventListener('click', e => {
  const t = e.target.closest('[data-action],[data-close],[data-pick],[data-pick-place],[data-remove],[data-alert],[data-view],[data-rz],[data-rplay],[data-hour],[data-hstep],[data-day],[data-dstep]');
  if (!t) return;
  if (t.hasAttribute('data-close')) return closeSheet();
  if (t.dataset.view) {
    if (S.view !== t.dataset.view) { S.view = t.dataset.view; store.set('view', S.view); stopRadar(); render(); }
    return;
  }
  if (t.dataset.hour) return openHour(+t.dataset.hour);
  if (t.dataset.hstep) return stepHour(+t.dataset.hstep);
  if (t.dataset.day != null) return openDay(+t.dataset.day);
  if (t.dataset.dstep) return stepDay(+t.dataset.dstep);
  if (t.dataset.rz) { R.touched = true; R.z = Math.max(5, Math.min(9, R.z + +t.dataset.rz)); return radarSync(); }
  if (t.hasAttribute('data-rplay')) { R.touched = true; return radarPlay(!R.playing); }
  if (t.dataset.alert != null) { S.alertOpen[t.dataset.alert] = !S.alertOpen[t.dataset.alert]; return render(); }
  if (t.dataset.pick != null) {
    const p = results._list[+t.dataset.pick];
    if (!canAdd(p)) { results.innerHTML = `<button disabled><span>Remove a place to add another (${MAX_PLACES} at most).</span></button>`; return; }
    q.value = ''; results.innerHTML = '';
    closeSheet();
    return addPlace(p);
  }
  if (t.dataset.pickPlace != null) { closeSheet(); return pickPlace(t.dataset.pickPlace); }
  if (t.dataset.remove != null) { deletePlace(+t.dataset.remove); placesList.innerHTML = placesRows(); return; }
  switch (t.dataset.action) {
    case 'refresh': refresh(true); break;
    case 'location': openSheet(); break;
    case 'add': openSheet(); addCity(); break;
    case 'gps': closeSheet(); autoLocate(false); break;
  }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') closeSheet();
  const h = (e.key === 'Enter' || e.key === ' ') && e.target.closest && e.target.closest('[data-hour],[data-day]');
  if (h) { e.preventDefault(); h.dataset.hour ? openHour(+h.dataset.hour) : openDay(+h.dataset.day); }
});
document.addEventListener('input', e => { if (e.target.id === 'rdScrub') { R.touched = true; radarPlay(false); radarShow(+e.target.value); } });

// Drag the forecast card sideways to move between places. It follows your finger,
// gives a little at the first and last place, springs back if you let go early,
// and otherwise slides away while the next place slides in from the other side.
// The hourly tray, the radar and the view buttons keep their own gestures.
let drag = null, pendingSwipe = null;
app.addEventListener('touchstart', e => {
  drag = null;
  const card = document.getElementById('card');
  if (!card || !card.isConnected || e.touches.length !== 1 || !card.contains(e.target) || e.target.closest('#hxTray, #rd, .vsw')) return;
  // A quick second swipe: finish the first switch now (it redraws the card, so only after checking where the touch landed).
  if (pendingSwipe) pendingSwipe();
  const t = e.touches[0];
  // The rest of this touch is heard on the element it started on: if a repaint replaces that
  // element mid-drag, its events no longer bubble up to the app, but they still reach it.
  const el = e.target;
  drag = { card: document.getElementById('card'), el, x0: t.clientX, y0: t.clientY, x: t.clientX, t: e.timeStamp, dx: 0, vx: 0, axis: null };
  el.addEventListener('touchmove', moveDrag, { passive: false });
  el.addEventListener('touchend', endDrag, { passive: true });
  el.addEventListener('touchcancel', endDrag, { passive: true });
}, { passive: true });
function moveDrag(e) {
  const d = drag;
  if (!d) return;
  const t = e.touches[0], dx = t.clientX - d.x0, dy = t.clientY - d.y0;
  if (!d.axis) {
    if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
    d.axis = Math.abs(dx) > Math.abs(dy) * 1.2 ? 'x' : 'y';
  }
  if (d.axis !== 'x') return;
  e.preventDefault();                                   // the page should not scroll while the card is being dragged
  const dt = Math.max(1, e.timeStamp - d.t);
  d.vx = 0.7 * ((t.clientX - d.x) / dt) + 0.3 * d.vx; d.x = t.clientX; d.t = e.timeStamp;
  const ids = placeIds(), i = ids.indexOf(currentId());
  const atEnd = (dx > 0 && i <= 0) || (dx < 0 && i >= ids.length - 1);
  d.dx = atEnd ? dx * 0.22 : dx;
  if (calm()) return;
  d.card.style.transform = `translateX(${d.dx}px)`;
  d.card.style.opacity = String(1 - Math.min(0.3, Math.abs(d.dx) / d.card.offsetWidth * 0.45));
}
function endDrag() {
  const d = drag; drag = null;
  if (!d) return;
  d.el.removeEventListener('touchmove', moveDrag); d.el.removeEventListener('touchend', endDrag); d.el.removeEventListener('touchcancel', endDrag);
  if (d.axis !== 'x') return;
  const w = d.card.offsetWidth, ids = placeIds(), i = ids.indexOf(currentId());
  const dir = d.dx < 0 ? 1 : -1, next = ids[i + dir];
  const flick = Math.abs(d.vx) > 0.4 && Math.sign(d.vx) === Math.sign(d.dx);
  const go = !!next && (Math.abs(d.dx) > w * 0.25 || flick);
  const from = { transform: `translateX(${d.dx}px)`, opacity: d.card.style.opacity || '1' };
  d.card.style.transform = ''; d.card.style.opacity = '';
  if (calm()) { if (go) pickPlace(next); return; }
  if (!go) { d.card.animate([from, { transform: 'none', opacity: 1 }], { duration: 340, easing: 'cubic-bezier(.2,.9,.3,1.12)' }); return; }
  const out = d.card.animate([from, { transform: `translateX(${-dir * w}px)`, opacity: 0.35 }],
    { duration: Math.max(120, Math.min(220, (w - Math.abs(d.dx)) / Math.max(0.6, Math.abs(d.vx)))), easing: 'cubic-bezier(.3,0,.7,.7)', fill: 'forwards' });
  const fromId = currentId();
  pendingSwipe = () => {
    pendingSwipe = null;
    if (currentId() === fromId) { S.swipeIn = true; pickPlace(next); }   // unless the pill or the sheet already went somewhere else
    out.cancel();
  };
  out.onfinish = () => { if (pendingSwipe) pendingSwipe(); };
}


// Refresh when the app comes back to the front and every 15 minutes while
// open; refresh() itself skips the network if the data is under 10 min old.
document.addEventListener('visibilitychange', () => { if (!document.hidden) { refresh(false); loadTrip(false); relocate(); } });
setInterval(() => { if (!document.hidden) refresh(false); }, 15 * 60 * 1000);
// The hourly strip's "Now" and the sun marks move with the clock, not the
// data; re-render each minute so they roll over without a fetch.
setInterval(() => { if (!document.hidden && S.data) render(); }, 60 * 1000);

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

// Ipsy in aOS (../aOS/home-tab.js) reads the forecast and shows a place here: ipsy-tools.js, offered as
// AllisonOS.ipsyTools (Weather has no chat of its own).
if (window.WeatherIpsy) (window.AllisonOS = window.AllisonOS || {}).ipsyTools = { app: 'weather', name: 'Weather', ...window.WeatherIpsy({
  S, keyOf, fetchBase, saveCache, soonLine, getJSON, pickPlace,
  setView: v => { if (S.view !== v) { S.view = v; store.set('view', v); stopRadar(); render(); } } }) };

// Open to where you are: the last known place at once, then its fresh forecast.
if (S.loc) { render(); refresh(false); relocate(); }
else autoLocate(true);
loadTrip(false);   // and where you're going next, from Travel, when signed in
