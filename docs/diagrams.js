// Small drafting plates for the five controlled experiments. Each drawing
// inherits its label colour and marks the quantity being varied in orange.
window.experimentDiagrams = (() => {
  "use strict";
  const plate = drawing => `<svg aria-hidden="true" focusable="false" viewBox="0 0 96 64"
    fill="none" stroke="currentColor" stroke-width="1.35" stroke-linejoin="round"
    stroke-linecap="round">${drawing}</svg>`;
  const repeat = (n, draw) => Array.from({length:n}, (_,i) => draw(i)).join("");
  const accent = "var(--orange, #ff894d)";

  // The two arcs share Earth's centre below the drawing. A radial dimension
  // runs from the limb to the upper orbit.
  const altitudeKm = plate(`
    <path d="M6 36Q10 31 14 29M51 13Q72 12 91 23" stroke-dasharray="4 3"/>
    <path d="M6 46Q44 12 91 35" opacity=".54"/>
    <path d="M6 56Q44 28 91 49"/>
    <path d="M14 55Q40 38 79 49M29 56Q46 51 64 53" opacity=".36"/>
    <g transform="translate(32 19) rotate(-20)">
      <path d="M-20 -4H-9V4H-20ZM9 -4H20V4H9Z" fill="currentColor" fill-opacity=".13"/>
      <path d="M-15 -4V4M15 -4V4M-9 0H-5M5 0H9"/>
      <path d="M-5 -6H5V5H-5ZM-3 5V8H3V5M0 -6V-10"/>
      <circle r="2.4"/>
    </g>
    <g stroke="${accent}" stroke-width="1.75">
      <path d="M71 16L66 43M67 20L71 16L73 21M64 38L66 43L70 39"/>
    </g>`);

  // Exploded view of a launch adapter, enclosed payload and raised top deck.
  const massKg = plate(`
    <path d="M20 25L48 11L76 25V44L48 58L20 44ZM48 11V30L20 44M48 30L76 44"
      stroke-dasharray="2 3" opacity=".48"/>
    <path d="M20 25L48 39L76 25M20 25V44L48 58L76 44V25M48 39V58"/>
    <path d="M20 25L48 39V58L20 44Z" fill="currentColor" fill-opacity=".11" stroke="none"/>
    <path d="M23 31L44 41.5V52L23 41.5ZM53 40L71 31M53 44L71 35M53 48L71 39" opacity=".55"/>
    <g transform="translate(0 -3)" stroke="${accent}" fill="${accent}">
      <path d="M34 26L48 19L62 26L48 33Z" fill-opacity=".48"/>
      <path d="M34 26L48 33V40L34 33Z" fill-opacity=".22"/>
      <path d="M48 33L62 26V33L48 40Z" fill-opacity=".09"/>
    </g>
    <path d="M20 16L48 2L76 16L70 19L48 8L26 19ZM20 16V22M76 16V22"/>
    <path d="M31 13L36 15M37 10L42 12M43 7L48 9" opacity=".6"/>`);

  // Orthographic view. The dimension lines bracket the silhouette in the
  // plane perpendicular to the airflow.
  const areaM2 = plate(`
    <path d="M9 15V9M77 15V9M80 19H89M80 47H89" opacity=".52"/>
    <path d="M10 11H76M14 8L10 11L14 14M72 8L76 11L72 14M86 20V46M83 24L86 20L89 24M83 42L86 46L89 42"
      stroke="${accent}" stroke-width="1.6"/>
    <path d="M9 19H77V47H9Z" stroke-dasharray="2 3" opacity=".46"/>
    <path d="M9 23H29V43H9ZM57 23H77V43H57ZM33 21H53V45H33Z"
      fill="${accent}" fill-opacity=".16"/>
    <path d="M29 33H33M53 33H57M36 21V18H50V21M39 45V49H47V45"/>
    <path d="M9 33H29M57 33H77M16 23V43M22 23V43M64 23V43M70 23V43" opacity=".6"/>
    <circle cx="43" cy="33" r="6.8"/><circle cx="43" cy="33" r="3.2" stroke="${accent}"/>
    <path d="M12 53H74M43 53V56" opacity=".34"/>`);

  // Section through a blunt body. The stagnation point separates the
  // streamlines and the arrow gives the direction of the force on the body.
  const cd = plate(`
    <path d="M5 32H32M5 24H16Q28 24 37 15T58 6H90M5 40H16Q28 40 37 49T58 58H90" opacity=".56"/>
    <path d="M5 16H21Q27 16 33 10L38 6M5 48H21Q27 48 33 54L38 58" opacity=".32"/>
    <path d="M5 28H21C37 28 36 12 56 12H90M5 36H21C37 36 36 52 56 52H90" opacity=".88"/>
    <path d="M43 17Q27 32 43 47" stroke="${accent}" stroke-width="2"/>
    <path d="M49 17L68 24V40L49 47Q39 32 49 17Z" fill="currentColor" fill-opacity=".1"/>
    <path d="M52 18Q43 32 52 46M58 21Q52 32 58 43M68 27H73V37H68" opacity=".65"/>
    <path d="M54 32H90M84 28L90 32L84 36" stroke="${accent}" stroke-width="1.9"/>
    <path d="M61 16Q67 19 81 19H90M61 48Q67 45 81 45H90" stroke-dasharray="3 3" opacity=".46"/>`);

  // Constant-altitude shells. Dot count per shell increases towards Earth.
  const densityScale = plate(`
    <path d="M5 22Q48 -8 91 22M5 35Q48 5 91 35" stroke-dasharray="3 4" opacity=".4"/>
    <path d="M5 46Q48 16 91 46" opacity=".64"/>
    <path d="M5 59Q48 29 91 59" stroke-width="1.8"/>
    <path d="M19 56Q48 41 77 56M30 57Q48 50 66 57" opacity=".38"/>
    <g fill="${accent}" stroke="none">
      ${[4,7,11,15].map((count,row)=>repeat(count,i=>{
        const x=8+80*(i+.5*(row%2))/(count-1+row%2);
        const y=[13.5,25,35.5,40][row]+.0081*(x-48)**2;
        return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="1.3" opacity="${[.58,.78,1,1][row]}"/>`;
      })).join("")}
    </g>`);

  return { altitudeKm, massKg, areaM2, cd, densityScale };
})();
