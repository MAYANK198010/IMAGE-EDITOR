import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent } from "react";
import {
  ArrowDownToLine, ArrowDown, ArrowUp, Eye, EyeOff, FlipHorizontal, FlipVertical,
  Image as ImageIcon, Layers3, Lock, LockOpen, Plus, RotateCcw, Trash2, Type,
  Copy, Crop, Square, Frame, Undo2, Redo2,
  Maximize2, ZoomIn, ZoomOut, Upload, WandSparkles,
} from "lucide-react";
import type { AdjustmentState, EditableLayer, ImageEditDocument, ShapeLayer, FrameLayer } from "./types";
import {
  DEFAULT_ADJUSTMENTS, FILTER_PRESETS, FULL_CROP, clamp, createFrameLayer,
  createImageLayer, createShapeLayer, createTextLayer, hitTestLayer, makeId,
  renderImageDocument, rotatedDimensions,
} from "./image-renderer";

type Props = { onStatus: (message: string) => void };

const INITIAL_DOCUMENT: ImageEditDocument = {
  adjustments: DEFAULT_ADJUSTMENTS,
  crop: FULL_CROP,
  rotation: 0,
  flipX: false,
  flipY: false,
  layers: [],
  selectedLayerId: null,
};

type DragState = {
  id: string;
  startX: number;
  startY: number;
  initial: EditableLayer;
  resizing: boolean;
};

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export default function ImageStudio({ onStatus }: Props) {
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [imageName, setImageName] = useState("Untitled image");
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [doc, setDoc] = useState<ImageEditDocument>(INITIAL_DOCUMENT);
  const [history, setHistory] = useState<ImageEditDocument[]>([]);
  const [future, setFuture] = useState<ImageEditDocument[]>([]);
  const [zoom, setZoom] = useState(1);
  const [showOriginal, setShowOriginal] = useState(false);
  const [imageTab, setImageTab] = useState<"resize" | "layers" | "effects" | "crop" | "export">("resize");
  const [exportFormat, setExportFormat] = useState<"image/png" | "image/jpeg" | "image/webp" | "image/avif">("image/png");
  const [quality, setQuality] = useState(92);
  const [outputWidth, setOutputWidth] = useState(1920);
  const [outputHeight, setOutputHeight] = useState(1080);
  const [aspectLocked, setAspectLocked] = useState(true);
  const [resizePercent, setResizePercent] = useState(100);
  const [resizeMode, setResizeMode] = useState<"contain" | "cover" | "stretch">("contain");
  const [fitAlignment, setFitAlignment] = useState<"center" | "top" | "bottom" | "left" | "right">("center");
  const [maxWidth, setMaxWidth] = useState(1920);
  const [maxHeight, setMaxHeight] = useState(1080);
  const [allowUpscale, setAllowUpscale] = useState(false);
  const [customCropWidth, setCustomCropWidth] = useState(16);
  const [customCropHeight, setCustomCropHeight] = useState(9);
  const [resampling, setResampling] = useState<"high" | "balanced" | "nearest">("high");
  const [ppi, setPpi] = useState(300);
  const [backgroundMode, setBackgroundMode] = useState<"transparent" | "white" | "black" | "custom">("transparent");
  const [backgroundColor, setBackgroundColor] = useState("#ffffff");
  const [targetFileSizeKB, setTargetFileSizeKB] = useState("");
  const [lastExportBytes, setLastExportBytes] = useState<number | null>(null);
  const [exporting, setExporting] = useState(false);
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);

  const baseInputRef = useRef<HTMLInputElement>(null);
  const overlayInputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const overlayUrls = useRef<string[]>([]);
  const latestDoc = useRef(doc);

  useEffect(() => { latestDoc.current = doc; }, [doc]);

  useEffect(() => {
    if (!imageUrl) {
      setImage(null);
      return;
    }
    let cancelled = false;
    const element = new window.Image();
    element.onload = () => {
      if (cancelled) return;
      setImage(element);
      setOutputWidth(element.naturalWidth);
      setOutputHeight(element.naturalHeight);
      setResizePercent(100);
      setLastExportBytes(null);
      setDoc(INITIAL_DOCUMENT);
      setHistory([]);
      setFuture([]);
      onStatus("Image loaded. Add text, frames, shapes or image layers.");
    };
    element.onerror = () => {
      if (!cancelled) onStatus("This image could not be decoded by the browser.");
    };
    element.src = imageUrl;
    return () => { cancelled = true; element.onload = null; element.onerror = null; URL.revokeObjectURL(imageUrl); };
  }, [imageUrl, onStatus]);

  const previewDimensions = useMemo(() => {
    const longest = Math.max(outputWidth, outputHeight, 1);
    const factor = Math.min(1, 1400 / longest);
    return {
      width: Math.max(1, Math.round(outputWidth * factor)),
      height: Math.max(1, Math.round(outputHeight * factor)),
    };
  }, [outputWidth, outputHeight]);

  useEffect(() => {
    if (!image) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const background = backgroundMode === "white" ? "#ffffff"
      : backgroundMode === "black" ? "#000000"
      : backgroundMode === "custom" ? backgroundColor
      : exportFormat === "image/jpeg" ? "#ffffff" : null;
    try {
      renderImageDocument(canvas, image, doc, {
        targetWidth: previewDimensions.width,
        targetHeight: previewDimensions.height,
        resizeMode,
        alignment: fitAlignment,
        background,
        resampling,
        selection: !showOriginal,
        previewOriginal: showOriginal,
      });
    } catch (error) {
      onStatus(error instanceof Error ? `Preview error: ${error.message}` : "Could not render the image preview.");
    }
  }, [image, doc, showOriginal, onStatus, previewDimensions, resizeMode, resampling, backgroundMode, backgroundColor, exportFormat]);

  useEffect(() => () => {
    overlayUrls.current.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  const pushHistory = useCallback((snapshot = latestDoc.current) => {
    setHistory((items) => [...items.slice(-49), snapshot]);
    setFuture([]);
  }, []);

  const commit = useCallback((updater: (current: ImageEditDocument) => ImageEditDocument) => {
    pushHistory(latestDoc.current);
    setDoc((current) => updater(current));
  }, [pushHistory]);

  const selectedLayer = useMemo(
    () => doc.layers.find((layer) => layer.id === doc.selectedLayerId),
    [doc.layers, doc.selectedLayerId],
  );

  const updateLayer = (id: string, updater: (layer: EditableLayer) => EditableLayer, keepHistory = true) => {
    if (keepHistory) pushHistory();
    setDoc((current) => ({
      ...current,
      layers: current.layers.map((layer) => layer.id === id ? updater(layer) : layer),
    }));
  };

  const loadBaseImage = (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      onStatus("Choose an image file such as PNG, JPG, WebP or GIF.");
      return;
    }
    setImage(null);
    setSourceFile(file);
    setImageUrl(URL.createObjectURL(file));
    setImageName(file.name);
    setZoom(1);
  };

  const addLayer = (layer: EditableLayer) => {
    commit((current) => ({
      ...current,
      layers: [...current.layers, layer],
      selectedLayerId: layer.id,
    }));
    onStatus(`${layer.name} added. Drag it on the canvas to position it.`);
  };

  const addText = () => addLayer(createTextLayer("Your headline"));
  const addShape = (shape: "rectangle" | "ellipse" | "line" | "star") => addLayer(createShapeLayer(shape));
  const addFrame = (style: "classic" | "polaroid" | "film" | "neon" | "double") => addLayer(createFrameLayer(style));

  const addImageOverlay = (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      onStatus("Choose an image file for the image layer.");
      return;
    }
    const url = URL.createObjectURL(file);
    overlayUrls.current.push(url);
    const element = new window.Image();
    element.onload = () => {
      const layer = createImageLayer(element, url, file.name);
      addLayer(layer);
    };
    element.onerror = () => {
      URL.revokeObjectURL(url);
      overlayUrls.current = overlayUrls.current.filter((entry) => entry !== url);
      onStatus("The image layer could not be decoded.");
    };
    element.src = url;
  };

  const undo = () => {
    if (!history.length) return;
    const previous = history[history.length - 1];
    setFuture((items) => [...items, doc]);
    setHistory((items) => items.slice(0, -1));
    setDoc(previous);
    onStatus("Image change undone");
  };

  const redo = () => {
    if (!future.length) return;
    const next = future[future.length - 1];
    setHistory((items) => [...items, doc]);
    setFuture((items) => items.slice(0, -1));
    setDoc(next);
    onStatus("Image change restored");
  };

  const resetAdjustments = () => {
    commit((current) => ({ ...current, adjustments: DEFAULT_ADJUSTMENTS }));
    onStatus("Image effects reset");
  };

  const applyPreset = (values: Partial<AdjustmentState>) => {
    commit((current) => ({
      ...current,
      adjustments: { ...DEFAULT_ADJUSTMENTS, ...values },
    }));
    onStatus("Filter preset applied");
  };

  const setCropRatio = (ratio: "original" | "free" | "1:1" | "4:5" | "3:4" | "3:2" | "4:3" | "16:9" | "9:16" | "21:9") => {
    if (!image || ratio === "free") return;
    if (ratio === "original") {
      commit((current) => ({ ...current, crop: FULL_CROP }));
      return;
    }
    const dimensions = rotatedDimensions(image, doc.rotation);
    const imageRatio = dimensions.width / dimensions.height;
    const ratios: Record<Exclude<typeof ratio, "original" | "free">, number> = { "1:1": 1, "4:5": 4 / 5, "3:4": 3 / 4, "3:2": 3 / 2, "4:3": 4 / 3, "16:9": 16 / 9, "9:16": 9 / 16, "21:9": 21 / 9 };
    const target = ratios[ratio];
    const width = target > imageRatio ? 1 : target / imageRatio;
    const height = target > imageRatio ? imageRatio / target : 1;
    commit((current) => ({
      ...current,
      crop: { x: (1 - width) / 2, y: (1 - height) / 2, width, height },
    }));
    onStatus(`Crop ratio set to ${ratio}`);
  };

  const updateCrop = (key: keyof ImageEditDocument["crop"], value: number) => {
    pushHistory();
    setDoc((current) => {
      const crop = { ...current.crop, [key]: value };
      crop.width = clamp(crop.width, 0.15, 1);
      crop.height = clamp(crop.height, 0.15, 1);
      crop.x = clamp(crop.x, 0, 1 - crop.width);
      crop.y = clamp(crop.y, 0, 1 - crop.height);
      return { ...current, crop };
    });
  };

  const rotate = (degrees: number) => {
    commit((current) => ({ ...current, rotation: (current.rotation + degrees + 360) % 360, crop: FULL_CROP }));
  };

  const changeAdjustment = (key: keyof AdjustmentState, value: number) => {
    setDoc((current) => ({ ...current, adjustments: { ...current.adjustments, [key]: value } }));
  };

  const onCanvasPointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    const canvas = event.currentTarget;
    if (!canvas.width || !canvas.height) return;
    const { x, y } = mapPreviewPoint(event.clientX, event.clientY, canvas);
    const sourceWidth = croppedSourceSize.width || canvas.width;
    const sourceHeight = croppedSourceSize.height || canvas.height;
    const active = doc.layers.find((layer) => layer.id === doc.selectedLayerId);
    let targetId: string | null = null;
    let resizing = false;

    if (active && !active.locked) {
      const right = (active.x + active.width) * sourceWidth;
      const bottom = (active.y + active.height) * sourceHeight;
      if (Math.abs(x - right) < 18 && Math.abs(y - bottom) < 18) {
        targetId = active.id;
        resizing = true;
      }
    }
    if (!targetId) targetId = hitTestLayer(doc.layers, x, y, sourceWidth, sourceHeight);

    if (!targetId) {
      setDoc((current) => ({ ...current, selectedLayerId: null }));
      return;
    }
    const layer = doc.layers.find((item) => item.id === targetId);
    if (!layer) return;
    setDoc((current) => ({ ...current, selectedLayerId: targetId }));
    if (layer.locked) return;
    pushHistory(doc);
    dragRef.current = { id: targetId, startX: x, startY: y, initial: layer, resizing };
    canvas.setPointerCapture(event.pointerId);
  };

  const onCanvasPointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    const canvas = event.currentTarget;
    if (!drag || !canvas.width || !canvas.height) return;
    const { x, y } = mapPreviewPoint(event.clientX, event.clientY, canvas);
    const sourceWidth = croppedSourceSize.width || canvas.width;
    const sourceHeight = croppedSourceSize.height || canvas.height;
    const dx = (x - drag.startX) / sourceWidth;
    const dy = (y - drag.startY) / sourceHeight;

    setDoc((current) => ({
      ...current,
      layers: current.layers.map((layer) => {
        if (layer.id !== drag.id) return layer;
        if (drag.resizing) {
          return {
            ...layer,
            width: clamp(drag.initial.width + dx, 0.04, 1 - drag.initial.x),
            height: clamp(drag.initial.height + dy, 0.04, 1 - drag.initial.y),
          };
        }
        return {
          ...layer,
          x: clamp(drag.initial.x + dx, -0.25, 1.1),
          y: clamp(drag.initial.y + dy, -0.25, 1.1),
        };
      }),
    }));
  };

  const onCanvasPointerUp = (event: PointerEvent<HTMLCanvasElement>) => {
    dragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  };

  const reorderLayer = (layerId: string, direction: -1 | 1) => {
    commit((current) => {
      const index = current.layers.findIndex((layer) => layer.id === layerId);
      const next = index + direction;
      if (index < 0 || next < 0 || next >= current.layers.length) return current;
      const layers = [...current.layers];
      [layers[index], layers[next]] = [layers[next], layers[index]];
      return { ...current, layers };
    });
  };

  const duplicateLayer = (layer: EditableLayer) => {
    const duplicate = { ...layer, id: makeId(), name: `${layer.name} copy`, x: clamp(layer.x + 0.025, 0, 0.9), y: clamp(layer.y + 0.025, 0, 0.9) } as EditableLayer;
    addLayer(duplicate);
  };

  const removeLayer = (layerId: string) => {
    commit((current) => ({
      ...current,
      layers: current.layers.filter((layer) => layer.id !== layerId),
      selectedLayerId: current.selectedLayerId === layerId ? null : current.selectedLayerId,
    }));
    onStatus("Layer removed");
  };


  const croppedSourceSize = useMemo(() => {
    if (!image) return { width: 0, height: 0 };
    const size = rotatedDimensions(image, doc.rotation);
    return {
      width: Math.max(1, Math.round(size.width * doc.crop.width)),
      height: Math.max(1, Math.round(size.height * doc.crop.height)),
    };
  }, [image, doc.rotation, doc.crop.width, doc.crop.height]);

  const mapPreviewPoint = (clientX: number, clientY: number, canvas: HTMLCanvasElement) => {
    const rect = canvas.getBoundingClientRect();
    const outputX = (clientX - rect.left) * (canvas.width / rect.width);
    const outputY = (clientY - rect.top) * (canvas.height / rect.height);
    const sourceWidth = croppedSourceSize.width || canvas.width;
    const sourceHeight = croppedSourceSize.height || canvas.height;
    if (resizeMode === "stretch") {
      return {
        x: outputX * sourceWidth / canvas.width,
        y: outputY * sourceHeight / canvas.height,
      };
    }
    const factor = resizeMode === "cover"
      ? Math.max(canvas.width / sourceWidth, canvas.height / sourceHeight)
      : Math.min(canvas.width / sourceWidth, canvas.height / sourceHeight);
    const drawWidth = sourceWidth * factor;
    const drawHeight = sourceHeight * factor;
    return {
      x: (outputX - (canvas.width - drawWidth) / 2) / factor,
      y: (outputY - (canvas.height - drawHeight) / 2) / factor,
    };
  };

  const updateOutputWidth = (value: number) => {
    const width = clamp(Math.round(value || 1), 1, 16000);
    setOutputWidth(width);
    if (aspectLocked && outputWidth > 0 && outputHeight > 0) {
      setOutputHeight(clamp(Math.round(width / (outputWidth / outputHeight)), 1, 16000));
    }
    setLastExportBytes(null);
  };

  const updateOutputHeight = (value: number) => {
    const height = clamp(Math.round(value || 1), 1, 16000);
    setOutputHeight(height);
    if (aspectLocked && outputWidth > 0 && outputHeight > 0) {
      setOutputWidth(clamp(Math.round(height * (outputWidth / outputHeight)), 1, 16000));
    }
    setLastExportBytes(null);
  };

  const applyPercent = (value = resizePercent) => {
    if (!croppedSourceSize.width || !croppedSourceSize.height) return;
    const factor = clamp(value, 1, 800) / 100;
    setOutputWidth(clamp(Math.round(croppedSourceSize.width * factor), 1, 16000));
    setOutputHeight(clamp(Math.round(croppedSourceSize.height * factor), 1, 16000));
    setAspectLocked(true);
    setLastExportBytes(null);
  };

  const applyMaxBounds = () => {
    if (!croppedSourceSize.width || !croppedSourceSize.height) return;
    const maxW = clamp(Math.round(maxWidth || 1), 1, 16000);
    const maxH = clamp(Math.round(maxHeight || 1), 1, 16000);
    const factor = Math.min(maxW / croppedSourceSize.width, maxH / croppedSourceSize.height, allowUpscale ? 100 : 1);
    setOutputWidth(Math.max(1, Math.round(croppedSourceSize.width * factor)));
    setOutputHeight(Math.max(1, Math.round(croppedSourceSize.height * factor)));
    setAspectLocked(true);
    setResizeMode("contain");
    setFitAlignment("center");
    setLastExportBytes(null);
  };

  const applyCustomCropRatio = () => {
    if (!image) return;
    const ratioWidth = clamp(Math.round(customCropWidth || 1), 1, 1000);
    const ratioHeight = clamp(Math.round(customCropHeight || 1), 1, 1000);
    const dimensions = rotatedDimensions(image, doc.rotation);
    const imageRatio = dimensions.width / dimensions.height;
    const targetRatio = ratioWidth / ratioHeight;
    const width = targetRatio > imageRatio ? 1 : targetRatio / imageRatio;
    const height = targetRatio > imageRatio ? imageRatio / targetRatio : 1;
    commit((current) => ({
      ...current,
      crop: { x: (1 - width) / 2, y: (1 - height) / 2, width, height },
    }));
    onStatus("Custom crop ratio applied: " + ratioWidth + ":" + ratioHeight);
  };

  const applyDimensionPreset = (preset: "original" | "hd" | "2k" | "4k" | "square" | "portrait" | "story") => {
    const sizes = {
      original: croppedSourceSize,
      hd: { width: 1920, height: 1080 },
      "2k": { width: 2560, height: 1440 },
      "4k": { width: 3840, height: 2160 },
      square: { width: 1080, height: 1080 },
      portrait: { width: 1080, height: 1350 },
      story: { width: 1080, height: 1920 },
    };
    const size = sizes[preset];
    if (size.width && size.height) {
      setOutputWidth(size.width);
      setOutputHeight(size.height);
      setAspectLocked(false);
      setResizeMode("contain");
      setLastExportBytes(null);
    }
  };

  const canvasToBlob = (canvas: HTMLCanvasElement, type: string, qualityValue: number): Promise<Blob> =>
    new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error("The browser could not encode this image format."));
      }, type, type === "image/png" ? undefined : qualityValue);
    });

  const crc32 = (bytes: Uint8Array) => {
    let crc = 0xffffffff;
    for (const byte of bytes) {
      crc ^= byte;
      for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
    return (crc ^ 0xffffffff) >>> 0;
  };

  const addPpiMetadata = async (blob: Blob): Promise<Blob> => {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    if (blob.type === "image/png" && bytes.length > 33) {
      const chunk = new Uint8Array(21);
      const view = new DataView(chunk.buffer);
      view.setUint32(0, 9, false);
      chunk.set([112, 72, 89, 115], 4);
      const pixelsPerMeter = Math.round(ppi / 0.0254);
      view.setUint32(8, pixelsPerMeter, false);
      view.setUint32(12, pixelsPerMeter, false);
      chunk[16] = 1;
      view.setUint32(17, crc32(chunk.subarray(4, 17)), false);
      const ihdrLength = new DataView(bytes.buffer, bytes.byteOffset).getUint32(8, false);
      const insertAt = 8 + 12 + ihdrLength;
      const result = new Uint8Array(bytes.length + chunk.length);
      result.set(bytes.subarray(0, insertAt), 0);
      result.set(chunk, insertAt);
      result.set(bytes.subarray(insertAt), insertAt + chunk.length);
      return new Blob([result], { type: "image/png" });
    }

    if (blob.type === "image/jpeg" && bytes.length > 2) {
      const jfif = new Uint8Array([
        0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00,
        0x01, 0x02, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
      ]);
      const dpi = clamp(Math.round(ppi), 1, 65535);
      let result = bytes;
      let segmentIndex = 2;
      let found = false;
      while (segmentIndex + 4 < bytes.length && bytes[segmentIndex] === 0xff) {
        const marker = bytes[segmentIndex + 1];
        const segmentLength = (bytes[segmentIndex + 2] << 8) | bytes[segmentIndex + 3];
        if (marker === 0xe0 && segmentLength >= 16 &&
            String.fromCharCode(...bytes.subarray(segmentIndex + 4, segmentIndex + 9)) === "JFIF\u0000") {
          result = bytes.slice();
          result[segmentIndex + 11] = 1;
          result[segmentIndex + 12] = (dpi >> 8) & 0xff;
          result[segmentIndex + 13] = dpi & 0xff;
          result[segmentIndex + 14] = (dpi >> 8) & 0xff;
          result[segmentIndex + 15] = dpi & 0xff;
          found = true;
          break;
        }
        if (marker === 0xda || segmentLength < 2) break;
        segmentIndex += 2 + segmentLength;
      }
      if (!found) {
        jfif[12] = (dpi >> 8) & 0xff;
        jfif[13] = dpi & 0xff;
        jfif[14] = (dpi >> 8) & 0xff;
        jfif[15] = dpi & 0xff;
        const joined = new Uint8Array(bytes.length + jfif.length);
        joined.set(bytes.subarray(0, 2), 0);
        joined.set(jfif, 2);
        joined.set(bytes.subarray(2), 2 + jfif.length);
        result = joined;
      }
      return new Blob([result], { type: "image/jpeg" });
    }
    return blob;
  };

  const exportImage = async () => {
    if (!image) {
      onStatus("Import an image before exporting.");
      return;
    }
    if (outputWidth < 1 || outputHeight < 1 || outputWidth > 16000 || outputHeight > 16000) {
      onStatus("Output dimensions must be between 1 and 16,000 pixels.");
      return;
    }
    if (outputWidth * outputHeight > 100_000_000) {
      onStatus("This output exceeds the 100-megapixel safety limit. Reduce the dimensions.");
      return;
    }
    setExporting(true);
    try {
      const output = document.createElement("canvas");
      const background = backgroundMode === "white" ? "#ffffff"
        : backgroundMode === "black" ? "#000000"
        : backgroundMode === "custom" ? backgroundColor
        : exportFormat === "image/jpeg" ? "#ffffff" : null;

      renderImageDocument(output, image, doc, {
        targetWidth: outputWidth,
        targetHeight: outputHeight,
        resizeMode,
        alignment: fitAlignment,
        background,
        resampling,
        selection: false,
      });

      let blob: Blob;
      let actualQuality = quality / 100;
      let exportNotice = "";
      const targetKB = Number(targetFileSizeKB);
      if (targetFileSizeKB.trim() && Number.isFinite(targetKB) && targetKB > 0 &&
          (exportFormat === "image/jpeg" || exportFormat === "image/webp" || exportFormat === "image/avif")) {
        let low = 0.2;
        let high = 0.98;
        let best: Blob | null = null;
        let bestQuality = low;
        for (let attempt = 0; attempt < 8; attempt += 1) {
          const candidateQuality = attempt === 0 ? high : (low + high) / 2;
          const candidate = await canvasToBlob(output, exportFormat, candidateQuality);
          if (candidate.type !== exportFormat) throw new Error("This browser does not support the selected export format.");
          if (candidate.size <= targetKB * 1024) {
            best = candidate;
            bestQuality = candidateQuality;
            low = candidateQuality;
          } else {
            high = candidateQuality;
          }
        }
        if (best) {
          blob = best;
          actualQuality = bestQuality;
        } else {
          blob = await canvasToBlob(output, exportFormat, 0.2);
          actualQuality = 0.2;
          exportNotice = "Target size could not be reached; exported at minimum quality.";
        }
      } else {
        blob = await canvasToBlob(output, exportFormat, quality / 100);
        if (blob.type !== exportFormat) {
          throw new Error("This browser does not support the selected export format. Choose a supported format.");
        }
      }

      if (exportFormat === "image/png" || exportFormat === "image/jpeg") {
        blob = await addPpiMetadata(blob);
      }
      const extension = exportFormat === "image/jpeg" ? "jpg"
        : exportFormat === "image/webp" ? "webp"
        : exportFormat === "image/avif" ? "avif" : "png";
      const sizeLabel = (blob.size / 1024).toFixed(1) + " KB";
      downloadBlob(blob, imageName.replace(/\.[^.]+$/, "") + "-" + outputWidth + "x" + outputHeight + "." + extension);
      setLastExportBytes(blob.size);
      const qualityLabel = exportFormat === "image/png" ? "lossless" : Math.round(actualQuality * 100) + "% quality";
      onStatus("Export complete · " + outputWidth + " × " + outputHeight + "px · " + sizeLabel + " · " + qualityLabel + " · " + ppi + " PPI" + (exportNotice ? " · " + exportNotice : ""));
    } catch (error) {
      onStatus(error instanceof Error ? error.message : "The browser could not export this image. Try a smaller size.");
    } finally {
      setExporting(false);
    }
  };


  const layer = selectedLayer;

  return (
    <div className="studio-grid image-studio">
      <aside className="studio-toolbar">
        <button onClick={() => baseInputRef.current?.click()}><Upload/><span>Open</span></button>
        <button onClick={addText} disabled={!image}><Type/><span>Text</span></button>
        <button onClick={() => addShape("rectangle")} disabled={!image}><Square/><span>Shape</span></button>
        <button onClick={() => addFrame("classic")} disabled={!image}><Frame/><span>Frame</span></button>
        <button onClick={() => overlayInputRef.current?.click()} disabled={!image}><ImageIcon/><span>Image layer</span></button>
      </aside>

      <section className="studio-main">
        <div className="studio-toolbar-row">
          <div className="doc-label"><ImageIcon size={15}/><span>{imageName}</span></div>
          <div className="studio-actions">
            <button className="mini-tool" onClick={undo} disabled={!history.length} title="Undo"><Undo2 size={15}/></button>
            <button className="mini-tool" onClick={redo} disabled={!future.length} title="Redo"><Redo2 size={15}/></button>
            <button className="mini-tool" onClick={() => rotate(-90)} disabled={!image} title="Rotate left"><RotateCcw size={15}/></button>
            <button className="mini-tool" onClick={() => commit((current) => ({ ...current, flipX: !current.flipX }))} disabled={!image} title="Flip horizontally"><FlipHorizontal size={15}/></button>
            <button className="mini-tool" onClick={() => commit((current) => ({ ...current, flipY: !current.flipY }))} disabled={!image} title="Flip vertically"><FlipVertical size={15}/></button>
            <button className="mini-tool" onClick={() => setZoom((value) => clamp(value - 0.1, 0.3, 2))} title="Zoom out"><ZoomOut size={15}/></button>
            <span className="zoom-readout">{Math.round(zoom * 100)}%</span>
            <button className="mini-tool" onClick={() => setZoom((value) => clamp(value + 0.1, 0.3, 2))} title="Zoom in"><ZoomIn size={15}/></button>
            <button className="mini-tool" onClick={() => setZoom(1)} title="Fit"><Maximize2 size={15}/></button>
            <button className="mini-tool original-button" onMouseDown={() => setShowOriginal(true)} onMouseUp={() => setShowOriginal(false)} onMouseLeave={() => setShowOriginal(false)} onTouchStart={() => setShowOriginal(true)} onTouchEnd={() => setShowOriginal(false)} disabled={!image} title="Hold to see original"><Eye size={15}/></button>
          </div>
        </div>
        <div className={dragging ? "studio-canvas-area is-dragging" : "studio-canvas-area"}
          onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => { event.preventDefault(); setDragging(false); loadBaseImage(event.dataTransfer.files[0]); }}>
          {image ? (
            <div className="studio-canvas-wrap" style={{ transform: `scale(${zoom})` }}>
              <canvas
                ref={canvasRef}
                className="editor-canvas"
                onPointerDown={onCanvasPointerDown}
                onPointerMove={onCanvasPointerMove}
                onPointerUp={onCanvasPointerUp}
                onPointerCancel={onCanvasPointerUp}
                aria-label="Interactive image composition"
              />
            </div>
          ) : (
            <div className="studio-empty">
              <div className="empty-art"><Layers3 size={37}/></div>
              <h2>Start with an image</h2>
              <p>Open a photo, then add independent text, image, shape and frame layers.</p>
              <button className="primary-button" onClick={() => baseInputRef.current?.click()}><Upload size={16}/> Import image</button>
              <small>PNG · JPG · WEBP · GIF</small>
            </div>
          )}
          <div className="studio-canvas-footer">
            <span>{image ? outputWidth.toLocaleString() + " × " + outputHeight.toLocaleString() + " px output" : "No image loaded"}</span>
            <span>{doc.layers.length} editable layer{doc.layers.length === 1 ? "" : "s"}</span>
          </div>
        </div>
        <div className="studio-bottom">
          <div className="bottom-heading"><strong>FILTERS & EFFECTS</strong><small>Non-destructive image adjustments</small></div>
          <div className="filter-preset-row">
            {FILTER_PRESETS.map((preset) => (
              <button key={preset.name} onClick={() => applyPreset(preset.values)} disabled={!image}>
                <span className={`filter-tile filter-${preset.name.toLowerCase()}`}>{imageUrl && <img src={imageUrl} alt=""/>}</span>
                <small>{preset.name}</small>
              </button>
            ))}
          </div>
        </div>
      </section>

      <aside className="studio-properties">
        <div className="property-tabs resize-tabs">
          {(["resize", "layers", "effects", "crop", "export"] as const).map((tab) => (
            <button key={tab} className={imageTab === tab ? "active" : ""} onClick={() => setImageTab(tab)}>
              {tab === "resize" ? <Maximize2 size={14}/> : tab === "layers" ? <Layers3 size={14}/> : tab === "effects" ? <WandSparkles size={14}/> : tab === "crop" ? <Crop size={14}/> : <ArrowDownToLine size={14}/>}
              {tab}
            </button>
          ))}
        </div>


        {imageTab === "resize" && (
          <div className="property-section resize-panel">
            <div className="resize-panel-intro">
              <div className="resize-kicker">IMAGE DIMENSIONS</div>
              <div className="resize-source-line">{image ? "Source " + image.naturalWidth + " × " + image.naturalHeight + "px" : "Import an image to begin"}</div>
            </div>
            <div className="resize-dimensions-grid">
              <label className="field-control">Width (px)<input type="number" min="1" max="16000" value={outputWidth} disabled={!image} onChange={(event) => updateOutputWidth(Number(event.target.value))}/></label>
              <label className="field-control">Height (px)<input type="number" min="1" max="16000" value={outputHeight} disabled={!image} onChange={(event) => updateOutputHeight(Number(event.target.value))}/></label>
            </div>
            <button className={aspectLocked ? "aspect-lock active" : "aspect-lock"} onClick={() => setAspectLocked((value) => !value)} disabled={!image}>
              <span>{aspectLocked ? "Aspect ratio locked" : "Aspect ratio unlocked"}</span><span className="aspect-lock-pill">{aspectLocked ? "ON" : "OFF"}</span>
            </button>
            <div className="ratio-readout"><span>Output ratio</span><strong>{outputHeight > 0 ? (outputWidth / outputHeight).toFixed(3) : "—"} : 1</strong></div>
            <div className="resize-section-divider"/>
            <div className="resize-subheading">QUICK DIMENSION PRESETS</div>
            <div className="dimension-presets">
              {([
                ["Original", "original"], ["Full HD", "hd"], ["2K", "2k"], ["4K", "4k"],
                ["Square", "square"], ["Portrait", "portrait"], ["Story", "story"],
              ] as const).map(([label, value]) => <button key={value} onClick={() => applyDimensionPreset(value)} disabled={!image}>{label}</button>)}
            </div>
            <div className="resize-section-divider"/>
            <div className="resize-subheading">FIT WITHIN MAXIMUM BOUNDS</div>
            <div className="resize-dimensions-grid">
              <label className="field-control">Maximum width<input type="number" min="1" max="16000" value={maxWidth} onChange={(event) => setMaxWidth(clamp(Number(event.target.value), 1, 16000))} disabled={!image}/></label>
              <label className="field-control">Maximum height<input type="number" min="1" max="16000" value={maxHeight} onChange={(event) => setMaxHeight(clamp(Number(event.target.value), 1, 16000))} disabled={!image}/></label>
            </div>
            <label className="check-setting"><input type="checkbox" checked={allowUpscale} onChange={(event) => setAllowUpscale(event.target.checked)} disabled={!image}/> Allow upscaling above original size</label>
            <button className="apply-bounds-button" onClick={applyMaxBounds} disabled={!image}>Fit within {maxWidth} × {maxHeight}</button>

            <div className="resize-section-divider"/>
            <div className="resize-subheading">PERCENTAGE RESIZE</div>
            <div className="resize-percent-row">
              <input aria-label="Resize percentage" type="number" min="1" max="800" value={resizePercent} onChange={(event) => setResizePercent(clamp(Number(event.target.value), 1, 800))} disabled={!image}/>
              <span>%</span><button onClick={() => applyPercent()} disabled={!image}>Apply</button>
            </div>
            <div className="resize-percent-quick">
              {[25, 50, 75, 100, 125, 200].map((value) => <button key={value} onClick={() => { setResizePercent(value); applyPercent(value); }} disabled={!image}>{value}%</button>)}
            </div>
            <div className="resize-section-divider"/>
            <div className="resize-subheading">HOW TO FIT THE IMAGE</div>
            <div className="resize-mode-options">
              {([
                ["contain", "Fit / contain", "Show the whole image"],
                ["cover", "Fill / cover", "Fill the frame and crop overflow"],
                ["stretch", "Stretch", "Force exact dimensions"],
              ] as const).map(([value, label, help]) => (
                <button key={value} className={resizeMode === value ? "selected" : ""} onClick={() => setResizeMode(value)} disabled={!image}>
                  <span>{label}</span><small>{help}</small>
                </button>
              ))}
            </div>
            <label className="field-control">Canvas alignment
              <select value={fitAlignment} onChange={(event) => setFitAlignment(event.target.value as typeof fitAlignment)}>
                <option value="center">Center</option><option value="top">Top</option>
                <option value="bottom">Bottom</option><option value="left">Left</option><option value="right">Right</option>
              </select>
            </label>
            <div className="resize-section-divider"/>
            <div className="resize-subheading">PRINT SIZE</div>
            <label className="field-control">Resolution (PPI)
              <input type="number" min="1" max="2400" value={ppi} onChange={(event) => setPpi(clamp(Number(event.target.value) || 1, 1, 2400))}/>
              <small>Common values: 72, 96, 150, 200, 240, 300 and 600 PPI</small>
            </label>
            <div className="print-size-card">
              <div><span>Print width</span><strong>{(outputWidth / ppi).toFixed(2)} in</strong></div>
              <div><span>Print height</span><strong>{(outputHeight / ppi).toFixed(2)} in</strong></div>
              <small>Calculated from pixels ÷ PPI. PNG/JPEG exports embed this density metadata.</small>
            </div>
            <div className="resize-section-divider"/>
            <div className="resize-subheading">RESAMPLING</div>
            <label className="field-control">Interpolation
              <select value={resampling} onChange={(event) => setResampling(event.target.value as typeof resampling)}>
                <option value="high">High quality · browser best</option>
                <option value="balanced">Balanced · medium smoothing</option>
                <option value="nearest">Nearest neighbour · pixel art</option>
              </select>
            </label>
            <label className="field-control">Canvas background
              <select value={backgroundMode} onChange={(event) => setBackgroundMode(event.target.value as typeof backgroundMode)}>
                <option value="transparent">Transparent</option><option value="white">White</option>
                <option value="black">Black</option><option value="custom">Custom colour</option>
              </select>
            </label>
            {backgroundMode === "custom" && <label className="field-control">Background colour<input type="color" value={backgroundColor} onChange={(event) => setBackgroundColor(event.target.value)}/></label>}
            <p className="empty-hint">Contain adds background space when needed. Cover crops overflow. Stretch may distort proportions. Nearest neighbour preserves hard pixel edges.</p>
          </div>
        )}

        {imageTab === "layers" && (
          <div className="property-section">
            <div className="property-heading"><strong>Layers</strong><button onClick={addText} disabled={!image} aria-label="Add text layer"><Plus size={15}/></button></div>
            {!doc.layers.length && <p className="empty-hint">No overlay layers yet. Add text, a shape, a frame or another image.</p>}
            <div className="layer-list">
              {[...doc.layers].reverse().map((item) => (
                <div key={item.id} className={doc.selectedLayerId === item.id ? "layer-card selected" : "layer-card"}>
                  <button className="layer-select" onClick={() => setDoc((current) => ({ ...current, selectedLayerId: item.id }))}>
                    {item.type === "text" ? <Type size={15}/> : item.type === "shape" ? <Square size={15}/> : item.type === "frame" ? <Frame size={15}/> : <ImageIcon size={15}/>}
                    <span>{item.name}</span>
                  </button>
                  <button className="layer-icon" onClick={() => updateLayer(item.id, (old) => ({ ...old, visible: !old.visible }))} title={item.visible ? "Hide layer" : "Show layer"}>
                    {item.visible ? <Eye size={14}/> : <EyeOff size={14}/>}
                  </button>
                  <button className="layer-icon" onClick={() => updateLayer(item.id, (old) => ({ ...old, locked: !old.locked }))} title={item.locked ? "Unlock layer" : "Lock layer"}>
                    {item.locked ? <Lock size={14}/> : <LockOpen size={14}/>}
                  </button>
                  <button className="layer-icon" onClick={() => duplicateLayer(item)} title="Duplicate"><Copy size={13}/></button>
                  <button className="layer-icon" onClick={() => removeLayer(item.id)} title="Delete"><Trash2 size={13}/></button>
                </div>
              ))}
            </div>
            {layer && (
              <div className="layer-properties">
                <div className="property-heading"><strong>Selected: {layer.name}</strong></div>
                <label className="field-control">Layer name<input value={layer.name} onChange={(event) => updateLayer(layer.id, (old) => ({ ...old, name: event.target.value }), false)} onBlur={() => pushHistory()} /></label>
                <label className="range-control"><span><b>Opacity</b><output>{Math.round(layer.opacity * 100)}%</output></span><input type="range" min="0" max="1" step="0.01" value={layer.opacity} onChange={(event) => updateLayer(layer.id, (old) => ({ ...old, opacity: Number(event.target.value) }), false)} onPointerDown={() => pushHistory()} /></label>
                <label className="range-control"><span><b>Rotation</b><output>{layer.rotation}°</output></span><input type="range" min="-180" max="180" value={layer.rotation} onChange={(event) => updateLayer(layer.id, (old) => ({ ...old, rotation: Number(event.target.value) }), false)} onPointerDown={() => pushHistory()} /></label>
                <label className="field-control">Blend mode<select value={layer.blend} onChange={(event) => updateLayer(layer.id, (old) => ({ ...old, blend: event.target.value as GlobalCompositeOperation }))}><option value="source-over">Normal</option><option value="multiply">Multiply</option><option value="screen">Screen</option><option value="overlay">Overlay</option><option value="lighten">Lighten</option><option value="darken">Darken</option></select></label>
                <div className="layer-order-actions"><button onClick={() => reorderLayer(layer.id, -1)}><ArrowDown size={14}/> Send back</button><button onClick={() => reorderLayer(layer.id, 1)}><ArrowUp size={14}/> Bring forward</button></div>
                {layer.type === "text" && (
                  <>
                    <label className="field-control">Text<textarea rows={3} value={layer.text} onChange={(event) => updateLayer(layer.id, (old) => old.type === "text" ? { ...old, text: event.target.value } : old, false)} onBlur={() => pushHistory()} /></label>
                    <div className="two-fields">
                      <label className="field-control">Text colour<input type="color" value={layer.color} onChange={(event) => updateLayer(layer.id, (old) => old.type === "text" ? { ...old, color: event.target.value } : old)} /></label>
                      <label className="field-control">Font<select value={layer.fontFamily} onChange={(event) => updateLayer(layer.id, (old) => old.type === "text" ? { ...old, fontFamily: event.target.value } : old)}><option>Arial</option><option>Georgia</option><option>Impact</option><option>Verdana</option><option>Courier New</option></select></label>
                    </div>
                    <label className="range-control"><span><b>Size</b><output>{Math.round(layer.fontSize * 100)}% width</output></span><input type="range" min="2" max="18" step="0.5" value={layer.fontSize * 100} onChange={(event) => updateLayer(layer.id, (old) => old.type === "text" ? { ...old, fontSize: Number(event.target.value) / 100 } : old)} onPointerDown={() => pushHistory()} /></label>
                    <div className="two-fields">
                      <label className="field-control">Weight<select value={layer.fontWeight} onChange={(event) => updateLayer(layer.id, (old) => old.type === "text" ? { ...old, fontWeight: event.target.value } : old)}><option value="400">Regular</option><option value="700">Bold</option><option value="900">Black</option></select></label>
                      <label className="field-control">Align<select value={layer.align} onChange={(event) => updateLayer(layer.id, (old) => old.type === "text" ? { ...old, align: event.target.value as CanvasTextAlign } : old)}><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select></label>
                    </div>
                    <label className="check-setting"><input type="checkbox" checked={layer.italic} onChange={(event) => updateLayer(layer.id, (old) => old.type === "text" ? { ...old, italic: event.target.checked } : old)}/> Italic</label>
                    <label className="check-setting"><input type="checkbox" checked={layer.shadow} onChange={(event) => updateLayer(layer.id, (old) => old.type === "text" ? { ...old, shadow: event.target.checked } : old)}/> Shadow</label>
                    <div className="two-fields">
                      <label className="field-control">Outline<input type="color" value={layer.outline} onChange={(event) => updateLayer(layer.id, (old) => old.type === "text" ? { ...old, outline: event.target.value } : old)} /></label>
                      <label className="range-control"><span><b>Outline width</b><output>{layer.outlineWidth}</output></span><input type="range" min="0" max="6" value={layer.outlineWidth} onChange={(event) => updateLayer(layer.id, (old) => old.type === "text" ? { ...old, outlineWidth: Number(event.target.value) } : old)} /></label>
                    </div>
                  </>
                )}
                {layer.type === "shape" && (
                  <>
                    <label className="field-control">Shape<select value={layer.shape} onChange={(event) => updateLayer(layer.id, (old) => old.type === "shape" ? { ...old, shape: event.target.value as ShapeLayer["shape"] } : old)}><option value="rectangle">Rectangle</option><option value="ellipse">Ellipse</option><option value="line">Line</option><option value="star">Star</option></select></label>
                    <div className="two-fields">
                      <label className="field-control">Fill<input type="color" value={layer.fill === "transparent" ? "#000000" : layer.fill} onChange={(event) => updateLayer(layer.id, (old) => old.type === "shape" ? { ...old, fill: event.target.value } : old)} /></label>
                      <label className="field-control">Stroke<input type="color" value={layer.stroke} onChange={(event) => updateLayer(layer.id, (old) => old.type === "shape" ? { ...old, stroke: event.target.value } : old)} /></label>
                    </div>
                    <label className="range-control"><span><b>Stroke width</b><output>{layer.strokeWidth}</output></span><input type="range" min="0" max="8" step="0.2" value={layer.strokeWidth} onChange={(event) => updateLayer(layer.id, (old) => old.type === "shape" ? { ...old, strokeWidth: Number(event.target.value) } : old)} /></label>
                  </>
                )}
                {layer.type === "frame" && (
                  <>
                    <label className="field-control">Frame style<select value={layer.style} onChange={(event) => updateLayer(layer.id, (old) => old.type === "frame" ? { ...old, style: event.target.value as FrameLayer["style"] } : old)}><option value="classic">Classic border</option><option value="double">Double line</option><option value="polaroid">Polaroid</option><option value="film">Film strip</option><option value="neon">Neon glow</option></select></label>
                    <div className="two-fields">
                      <label className="field-control">Primary<input type="color" value={layer.color} onChange={(event) => updateLayer(layer.id, (old) => old.type === "frame" ? { ...old, color: event.target.value } : old)} /></label>
                      <label className="field-control">Secondary<input type="color" value={layer.secondaryColor} onChange={(event) => updateLayer(layer.id, (old) => old.type === "frame" ? { ...old, secondaryColor: event.target.value } : old)} /></label>
                    </div>
                    <label className="range-control"><span><b>Thickness</b><output>{layer.thickness}</output></span><input type="range" min="1" max="20" value={layer.thickness} onChange={(event) => updateLayer(layer.id, (old) => old.type === "frame" ? { ...old, thickness: Number(event.target.value) } : old)} /></label>
                  </>
                )}
                {layer.type === "image" && <p className="empty-hint">Drag this image on the canvas. Resize it using the small handle in the lower-right corner.</p>}
              </div>
            )}
          </div>
        )}

        {imageTab === "effects" && (
          <div className="property-section">
            <div className="property-heading"><strong>Image adjustments</strong><button onClick={resetAdjustments} disabled={!image}>Reset</button></div>
            {([
              ["Brightness", "brightness", 0, 200, "%"],
              ["Contrast", "contrast", 0, 200, "%"],
              ["Saturation", "saturation", 0, 200, "%"],
              ["Blur", "blur", 0, 18, "px"],
              ["Grayscale", "grayscale", 0, 100, "%"],
              ["Sepia", "sepia", 0, 100, "%"],
              ["Hue", "hue", -180, 180, "°"],
              ["Invert", "invert", 0, 100, "%"],
              ["Vignette", "vignette", 0, 100, "%"],
              ["Film grain", "grain", 0, 60, "%"],
            ] as const).map(([label, key, min, max, unit]) => (
              <label className="range-control effect-slider" key={key}>
                <span><b>{label}</b><output>{doc.adjustments[key]}{unit}</output></span>
                <input type="range" min={min} max={max} value={doc.adjustments[key]} onPointerDown={() => pushHistory()} onChange={(event) => changeAdjustment(key, Number(event.target.value))} onPointerUp={() => onStatus(`${label} updated`)} disabled={!image}/>
              </label>
            ))}
          </div>
        )}

        {imageTab === "crop" && (
          <div className="property-section">
            <div className="property-heading"><strong>Crop & framing</strong><button onClick={() => setCropRatio("original")} disabled={!image}>Reset</button></div>
            <div className="crop-ratios">
              {(["original", "free", "1:1", "4:5", "3:4", "3:2", "4:3", "16:9", "9:16", "21:9"] as const).map((ratio) => <button key={ratio} onClick={() => setCropRatio(ratio)} disabled={!image}>{ratio === "original" ? "Original" : ratio === "free" ? "Free" : ratio}</button>)}
            </div>
            <div className="custom-ratio-row">
              <label className="field-control">Custom ratio width<input type="number" min="1" max="1000" value={customCropWidth} onChange={(event) => setCustomCropWidth(Number(event.target.value))} disabled={!image}/></label>
              <span>:</span>
              <label className="field-control">Custom ratio height<input type="number" min="1" max="1000" value={customCropHeight} onChange={(event) => setCustomCropHeight(Number(event.target.value))} disabled={!image}/></label>
              <button onClick={applyCustomCropRatio} disabled={!image}>Apply</button>
            </div>
            <div className="crop-anchor-actions">
              <span>Crop anchor</span>
              <div>
                <button onClick={() => updateCrop("x", 0)} disabled={!image}>Left</button>
                <button onClick={() => updateCrop("x", (1 - doc.crop.width) / 2)} disabled={!image}>Center</button>
                <button onClick={() => updateCrop("x", 1 - doc.crop.width)} disabled={!image}>Right</button>
              </div>
              <div>
                <button onClick={() => updateCrop("y", 0)} disabled={!image}>Top</button>
                <button onClick={() => updateCrop("y", (1 - doc.crop.height) / 2)} disabled={!image}>Middle</button>
                <button onClick={() => updateCrop("y", 1 - doc.crop.height)} disabled={!image}>Bottom</button>
              </div>
            </div>
            {([
              ["Width", "width"],
              ["Height", "height"],
              ["Horizontal", "x"],
              ["Vertical", "y"],
            ] as const).map(([label, key]) => (
              <label className="range-control effect-slider" key={key}>
                <span><b>{label}</b><output>{Math.round(doc.crop[key] * 100)}%</output></span>
                <input type="range" min={key === "width" || key === "height" ? 15 : 0} max={key === "width" || key === "height" ? 100 : 85} value={doc.crop[key] * 100} onPointerDown={() => pushHistory()} onChange={(event) => updateCrop(key, Number(event.target.value) / 100)} disabled={!image}/>
              </label>
            ))}
            <p className="empty-hint">Crop remains editable until export. Drag overlay layers directly on the preview.</p>
          </div>
        )}


        {imageTab === "export" && (
          <div className="property-section">
            <div className="property-heading"><strong>Export image</strong></div>
            <label className="field-control">File format
              <select value={exportFormat} onChange={(event) => setExportFormat(event.target.value as typeof exportFormat)}>
                <option value="image/png">PNG · lossless</option><option value="image/jpeg">JPEG · photo</option>
                <option value="image/webp">WebP · modern web</option><option value="image/avif">AVIF · browser-dependent</option>
              </select>
            </label>
            <label className="range-control effect-slider">
              <span><b>Quality</b><output>{quality}%</output></span>
              <input type="range" min="20" max="100" value={quality} onChange={(event) => setQuality(Number(event.target.value))} disabled={exportFormat === "image/png"}/>
            </label>
            <label className="field-control">Target file size (KB)
              <input type="number" min="1" max="100000" placeholder="No target — use quality setting" value={targetFileSizeKB} onChange={(event) => setTargetFileSizeKB(event.target.value)} disabled={exportFormat === "image/png"}/>
            </label>
            <label className="field-control">Output colour space<select value="srgb" disabled><option value="srgb">sRGB · browser canvas</option></select></label>
            <div className="export-facts">
              <div><span>Output dimensions</span><strong>{outputWidth.toLocaleString()} × {outputHeight.toLocaleString()} px</strong></div>
              <div><span>Resolution metadata</span><strong>{ppi} PPI</strong></div>
              <div><span>Estimated print size</span><strong>{(outputWidth / ppi).toFixed(2)} × {(outputHeight / ppi).toFixed(2)} in</strong></div>
              {sourceFile && <div><span>Original file</span><strong>{(sourceFile.size / 1024).toFixed(1)} KB</strong></div>}
              {lastExportBytes !== null && <div><span>Last exported file</span><strong>{(lastExportBytes / 1024).toFixed(1)} KB</strong></div>}
            </div>
            <p className="empty-hint">PNG and JPEG include the selected PPI density metadata. Canvas export re-encodes the image and removes original EXIF and embedded ICC metadata; output uses the browser's sRGB canvas pipeline. AVIF depends on browser encoder support.</p>
            {exporting && <div className="export-progress"><span>Preparing export…</span><i/></div>}
            <button className="primary-button export-wide" onClick={() => void exportImage()} disabled={!image || exporting}>
              <ArrowDownToLine size={16}/> {exporting ? "Exporting…" : "Export " + outputWidth + " × " + outputHeight}
            </button>
          </div>
        )}

      </aside>

      <input ref={baseInputRef} type="file" accept="image/*" hidden onChange={(event) => loadBaseImage(event.target.files?.[0])}/>
      <input ref={overlayInputRef} type="file" accept="image/*" hidden onChange={(event) => addImageOverlay(event.target.files?.[0])}/>
    </div>
  );
}
