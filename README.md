# The Capital of the World

A single-player walk through an imagined Istanbul at sunset, with a companion. Share a simit, find the cat on the quay and meet for tea at Galata Tower. The album collects a scene from each stop. Stay to explore after the last one.

## Play

Use a WebGL 2 browser. Install Bun and Node.js 22.12 or newer. No API keys, accounts, hosted maps or model downloads are needed at runtime.

```sh
bun install --frozen-lockfile
bun run dev
```

For a double-clickable copy run `bun run offline`, then open `dist/Istanbul.html` in a browser. For static hosting use `bun run build` and serve `dist` over HTTP. `bun run preview` serves a build locally. Browser storage keeps album photos and mission progress, not the current vehicle or player position. Private windows and local file storage rules vary by browser.

- WASD or arrows: walk, accelerate, reverse and steer. Shift: run or swim faster. Drag: look. Scroll: zoom on foot.
- E or Space: interact, board or leave. H: horn. The ferry and tram stop on a schedule. Step off when the prompt returns.
- M: map and travel, including taxi and motorboat pickups. J: memories. Esc: settings, jacket colors, audio, and graphics. Eco lowers resolution and turns off shadows.
- Touch: left stick to move, drag the scene to look, press the context button to interact. Use the top or side menu for the map, memories and settings.

## Scope and checks

This is a compact, stylized waterfront prototype, not a geographic reconstruction. Streets, landmarks, characters, textures, music and water are generated locally. The two shores, bridge and three story stops form one continuous district. The older broad terrain and custom photo/model import tools are not part of this build. Traffic and pedestrians are ambient; vehicle handling and static collisions are arcade-style, not full rigid-body simulations.

`bun test` runs the simulation and actor tests. `bun run lint` type-checks the game. The simulation steps at 90 Hz independently of rendering, with bounded catch-up. Geometry is batched by material, with spatial cells for buildings and position-based culling of pedestrians. Auto quality tracks frame time and reduces pixel cost under sustained load. The 3D renderer is Three.js, under its MIT license.
