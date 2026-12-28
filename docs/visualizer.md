# Contractor Visualizer

The Visualizer now has a browser-rendered Three.js 3D Room Studio and the existing My Room Photo mode. No inference API, server GPU, external runtime CDN, model download or new database fields are required. Catalogue images must be flat tile faces with a same-origin URL or permissive CORS.

## Room Studio
- Six original procedural furnished room templates with an assembled cutaway house; dimensions are editable and the house layout responds to them. This is a demonstration house, not an architectural CAD plan.
- Individual selectable wall/floor/ceiling finishes; real product texture repetition at catalogued millimetre scale, straight/staggered/diagonal and ratio-compatible herringbone layout, rotation, grout and roughness.
- Paint, per-room finish storage scoped to contractor id, whole-house overview, orbit/interior camera and interior step controls, furniture/roof visibility, lighting, image export and share where supported.
- Calculator uses entered dimensions, deduction area, tile size, waste, tiles per box and optional price per box. It estimates coverage and boxes, not installation cut layouts. Confirm actual seller pack/price/quantity; only recognised cart units receive calculated quantities.
- My Room Photo retains the prior manual perspective warp. Local gradient-based quick suggestions may identify a visible straight boundary, but cannot reliably recognise complex rooms or mask furniture. Manual correction is available. Photo pixels remain on device.
- Three.js is pinned, MIT-licensed. Procedural models and textures were authored for this module. Replace or supplement them with owned/licensed GLB assets and baked lighting for higher visual realism as required. No proprietary reference assets were copied.

## Verification checklist
Run `node --test tests/visualizer.test.mjs`, then `pnpm install --frozen-lockfile && pnpm build`. On desktop and Android/iOS browser with WebGL 2:
1. Sign in as contractor and launch Visualizer. Room meshes should appear, drag/orbit and zoom should work.
2. Switch rooms/whole house and choose each surface via buttons or tap. Pick real catalogue textures and check material scale, grout, rotation and alternate layout; other surfaces must stay unchanged.
3. Change dimensions, paint, furniture, lighting and before/after; save/share a preview; reload and verify local state.
4. Check calculator against known measurements and box size; confirm the correct item/quantity in cart.
5. Switch My Room Photo, choose a photo, use quick suggestion or manual corners and confirm image export. Switching modes must preserve photo state.
6. Test a restricted browser without WebGL and a broken cross-origin texture; error/fallback must be visible.
7. Verify the original admin product texture fields and all existing contractor screens still work.

No dedicated photogrammetry, AI segmentation, exact CAD geometry, project sync across devices, or real-time ray tracing is included.
