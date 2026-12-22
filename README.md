# salem-pro-admin-visitor-tracking

Salim's website and games: https://salimpro.vercel.app

- `src/`: the site (plain HTML, CSS and JavaScript; only the 3D island has a build step)
  - `assets/games.js`: the six score games; `assets/studio.js`: Mayya & Malak's world
  - `assets/isle.js` and `assets/ocean.css`: the front page (Salim's Island, the pet hunt, the passport, the sea)
  - `assets/island.js`: the 3D island, **built** from `island/island.js`; do not edit it by hand
- `island/`: source of the 3D island. To build: `npm i three@0.188 esbuild` in any folder, then `island/build.sh <that folder>`
- `preview/`: screenshots

To try it on a computer: `cd src && python3 -m http.server 8000`, then open http://localhost:8000

The admin page (`admin.html`) is on the live site but is not in this repository yet.
Pushing here does not publish the site.
