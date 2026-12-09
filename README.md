# Image Resize Tool

A browser-based image resize and editing application. Images are processed locally in the browser; this application does not upload selected image files to an application server.

## Resize and crop

- Import a local image using the file picker or drag-and-drop.
- Crop presets: Original, Free, 1:1, 4:5, 3:4, 3:2, 4:3, 16:9, 9:16 and 21:9, plus a custom ratio and left/centre/right/top/middle/bottom crop anchors.
- Resize to exact pixel width and height, lock/unlock aspect ratio, resize by percentage, or fit within maximum width/height bounds with optional upscaling.
- Fit/Contain, Fill/Cover and Stretch output modes, with Original, Full HD, 2K, 4K, Square, Portrait and Story presets.
- Choose nearest-neighbour, balanced or high browser smoothing; set custom PPI and calculate print size.
- Set transparent, white, black or custom output backgrounds; optimise JPEG/WebP/AVIF quality toward a target file size where supported.
- Adjust crop width, height, horizontal position and vertical position.
- Rotate and flip the image.
- Export at original resolution, Full HD (1920px), 2K (2560px) or 4K (3840px on the longest edge).

The crop UI currently uses presets and numeric sliders; it does not yet provide a draggable crop marquee.

## Image editing

- Add editable text, image, shape and frame layers.
- Select layers from the layer panel or canvas; drag to position and resize with the corner handle.
- Show/hide, lock/unlock, duplicate, delete and reorder layers.
- Adjust layer opacity, rotation and blend mode (Normal, Multiply, Screen, Overlay, Lighten and Darken).
- Text controls: content, colour, font family, size, weight, alignment, italic, shadow and outline.
- Shape tools: rectangle, ellipse, line and star, with fill and stroke settings.
- Frame styles: classic, double, Polaroid, film strip and neon.
- Image adjustments: brightness, contrast, saturation, blur, grayscale, sepia, hue, invert, vignette and grain.
- Presets: Original, Mono, Warm, Cool, Fade, Punch, Vintage, Dream and Negative.
- Undo/redo and hold-to-compare with the original.

Layer masks, smart selections, brush retouching, healing, liquify, AI object removal and persistent multi-document project storage are not currently implemented.

## Export formats

- PNG
- JPEG with adjustable quality
- WebP with adjustable quality

Large images and 4K output can require substantial device memory. Output dimensions are limited to 16,000px per edge and 100 megapixels. PNG/JPEG exports embed the selected PPI density; canvas re-encoding removes original EXIF and embedded ICC metadata. AVIF depends on browser encoder support.

## Technology

- React 19, TypeScript and Vite
- Canvas 2D for image composition and export
- Lucide React icons

## Run locally

Requires Node.js compatible with the engine version in `package.json`.

```bash
npm install
npm run dev
npm run typecheck
npm run build
```

## Deployment

GitHub Actions runs TypeScript checks and a production Vite build on pushes to `main`. The Pages workflow builds `dist/` and deploys that Vite output.

- [Open Image Resize Tool](https://mayank198010.github.io/IMAGE-EDITOR/)
- [GitHub Actions](https://github.com/MAYANK198010/IMAGE-EDITOR/actions)

## Technical references

- [Canvas 2D API](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API)
- [Photopea: layers](https://www.photopea.com/learn/layers)
- [Photopea: adjustments and filters](https://www.photopea.com/learn/adjustments-filters)
