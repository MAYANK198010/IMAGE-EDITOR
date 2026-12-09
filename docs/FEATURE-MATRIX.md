# Image Resize Tool — feature inventory

This document describes the image-only scope of the application. It is an implementation inventory, not a claim that every possible professional image-editing feature is available.

## Product scope

Image Resize Tool focuses on resizing, cropping, image adjustments, editable overlays and image export. Video editing, video timelines, audio tools and video export are not part of this application.

## Current image capabilities

| Category | Available functionality | Notes |
|---|---|---|
| Import | Local image file picker and drag-and-drop | Browser-supported image formats |
| Resize/export dimensions | Exact pixel width/height, ratio lock, percentage, maximum-bound fit with optional upscale, Original, Full HD, 2K, 4K, Square, Portrait and Story presets | 1–16,000px per edge and 100MP safety cap |
| Crop | Original, Free, preset ratios, custom ratio and crop-position anchors | Numeric crop controls; draggable crop marquee is still not implemented |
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
| Export formats | PNG, JPEG, WebP and AVIF when browser-supported | Encoder capability checked; JPEG/WebP/AVIF quality controls |
| Resize modes | Fit/Contain, Fill/Cover and Stretch | Background is configurable for empty canvas areas |
| Resampling | Nearest neighbour, balanced and high browser smoothing | Uses Canvas 2D smoothing controls; not a custom Lanczos kernel |
| Print settings | Custom PPI input and calculated print width/height | PNG pHYs and JPEG JFIF density metadata are embedded |
| File size | Target KB quality search for JPEG/WebP/AVIF | Best achievable quality is selected; PNG target size is not adjustable |
| Metadata and colour | Normalized canvas export and browser sRGB canvas pipeline | Original EXIF/ICC metadata is removed by canvas re-encoding, not preserved |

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
