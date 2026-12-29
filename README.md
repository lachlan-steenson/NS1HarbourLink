# NS1 — The Harbour Link

## Run it
Double-click `index.html` (needs internet for the map, fonts, photos and 3D library), or:

    python3 -m http.server 8000      then open http://localhost:8000

## Publish it
Upload the whole folder to any static host (Netlify, Cloudflare Pages, GitHub Pages). No build step.

## Add before launch
- Vehicle model: assets/models/minibus.glb (see the README there)
- Frutiger: fonts/ (see the README there)
- Optional: your own photos of High Street, the climb, Greenwood Plaza and Walker Street

## Third parties
- Map: OpenFreeMap tiles with MapLibre GL JS. OpenFreeMap's terms require the person
  integrating its public service to be 18 or over and able to agree to them; an
  organisation's representative needs authority to bind it. Read https://openfreemap.org/tos/
  Keep the on-map attribution. To change provider, edit STYLE in js/map.js.
- Three.js 0.160.0 (jsDelivr), MapLibre 5.12.0 (cdnjs), Source Sans 3 (Google Fonts)
- Photos from Wikimedia Commons, CC BY-SA 4.0, credited on the page

## Edit
index.html (words), css/styles.css (design), js/data.js (route and timetable,
generated from the KML and GTFS), js/map.js, js/vehicle.js, js/app.js
