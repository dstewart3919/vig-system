# VIG system

Vehicle interior generator. Shape a cabin volume and it builds a working interior to fit: 30 vehicles (cars, trucks, vans, limousine, buses, tank, troop carrier, jets, helicopters, airliner, yacht, starship) in 14 styles.

Live: https://dstewart3919.github.io/vig-system/

## Using it

- **Shape**: drag points on the side, top or front view. Rows and seats follow the space.
- **Regenerate** reshuffles everything that isn't pinned on the Parts tab. **Surprise me** changes the vehicle, style and body too.
- **Tap** doors, windows, seats, switches and screens to work them. **Sit in** takes any seat; **Drive** or **Fly** runs the gauges and controls.
- **Save the model** writes one GLB in metres, front along +Z, floor at zero. Moving parts are named nodes with their own pivots, and those that open or fold have animation clips.

## Running it

Plain ES modules, no build step. Serve the folder over HTTP (for example `python3 -m http.server`) and open it. three.js 0.160.0 loads from jsDelivr.

## Files

| Path | What |
| --- | --- |
| `js/volume.js`, `js/shell.js` | Cabin volume, and the liner cut around windows, doors and hatches |
| `js/layouts.js` | One layout program per kind of vehicle |
| `js/styles.js` | Vehicles, styles, colourways and the random choices |
| `js/seats.js`, `dash.js`, `controls.js`, `fittings.js` | The parts |
| `js/displays.js`, `js/sim.js` | Screens and gauges, and the running simulation |
| `js/light.js`, `materials.js`, `stage.js` | Cabin light, material slots, renderer |
| `js/shape.js`, `export.js`, `app.js` | Shape editor, GLB export, interface |
| `matlib.json`, `mats/`, `js/matkit.js` | 946 materials from [material-manager](https://github.com/dstewart3919/material-manager) plus 43 new "Vehicle interior" ones (ids starting `cabin.`) |
| `tools/` | Scripts used to make the new materials and to stress-test the generator; paths inside are from the build workspace |
