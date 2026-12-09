# Image Resize Tool — feature inventory

This document describes the image-only scope of the application. It is an implementation inventory, not a claim that every possible professional image-editing feature is available.

## Product scope

Image Resize Tool focuses on resizing, cropping, image adjustments, editable overlays and image export. Video editing, video timelines, audio tools and video export are not part of this application.

## Current image capabilities

| Category | Available functionality | Notes |
|---|---|---|
| Import | Local image file picker and drag-and-drop | Browser-supported image formats |
| Resize/export dimensions | Original, 1920px, 2560px and 3840px long-edge presets | Output dimensions constrained by browser/device memory |
| Crop | Original, Free, 1:1, 4:5, 16:9 and 9:16 presets | Numeric controls for crop dimensions and position; no draggable crop marquee |
| Transform | Rotate and horizontal/vertical flip | Non-destructive document state before export |
| Layers | Text, image, shape and frame layers | Select, drag, resize, reorder, hide, lock, duplicate and delete |
| Layer appearance | Opacity, rotation and blend modes | Normal, Multiply, Screen, Overlay, Lighten and Darken |
| Text | Content, colour, font family, size, weight, alignment, italic, shadow and outline | Editable text layers |
| Shapes | Rectangle, ellipse, line and star | Fill and stroke settings |
| Frames | Classic, double, Polaroid, film strip and neon | Editable frame layers |
| Adjustments | Brightness, contrast, saturation, blur, grayscale, sepia, hue and invert | Applied by the image renderer |
| Finishing effects | Vignette and film grain | Adjustable intensity |
| Presets | Original, Mono, Warm, Cool, Fade, Punch, Vintage, Dream and Negative | Preset-based image looks |
| History | Undo, redo and original-image comparison | Image document editing history |
| Export formats | PNG, JPEG and WebP | JPEG/WebP quality controls |

## Not currently implemented

- Draggable crop marquee and crop handles.
- Layer masks and clipping masks.
- Smart selections and object selection.
- Brush-based retouching, healing and clone stamp.
- Liquify and perspective correction.
- Persistent multi-document project save/reopen.
- Batch image processing.
- AI background removal, object removal and generative fill.

## Architecture

- **Image document:** canvas dimensions, crop, rotation, flips, adjustments and layers.
- **Layer:** stable ID, type, transform, visibility, lock, opacity, blend mode and z-order.
- **Renderer:** renders document state to the working canvas and to export dimensions.
- **History:** maintains undo/redo state for supported edits.
- **Export:** flattens the rendered composition into PNG, JPEG or WebP.

Original image files are kept as browser-local sources until the user exports a flattened result.

## Planned priorities

| Priority | Work | Expected outcome |
|---|---|---|
| P0 | Real draggable crop marquee and handles | Direct crop interaction |
| P0 | Batch resize and format conversion | Process multiple images consistently |
| P1 | Persistent image documents and recovery | Save and reopen image projects |
| P1 | Layer masks and clipping masks | More precise image compositing |
| P1 | Resize by exact width/height and lock aspect ratio | Pixel-accurate resizing |
| P2 | Retouching tools and perspective correction | More advanced image editing |
| P2 | AI background/object tools | Optional assisted image editing |

## Technical references

- [Canvas 2D API](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API)
- [Photopea: layers](https://www.photopea.com/learn/layers)
- [Photopea: adjustments and filters](https://www.photopea.com/learn/adjustments-filters)
