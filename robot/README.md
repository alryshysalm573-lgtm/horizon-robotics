# Robot table (Our Journey)
The interactive 3D table used by index.html and ar.html. The robot is an illustration, not the team's robot.

- Text on the table: `data-marks` (exactly five), `data-layers` (exactly four) and `data-next` on `.cut__view`.
- Styles: `table.css`. Shapes, colours and path: `source/cut/`.
- Build after changing `source/`: `npm i --no-save three@0.188 esbuild`, then `sh build.sh`.
- `img/` holds stills of the scene, shown before it loads, without JavaScript or without a graphics card. If a station changes, photograph them again.
- three.js is used under the MIT licence.
