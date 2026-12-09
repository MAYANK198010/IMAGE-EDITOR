import { useCallback, useState } from "react";
import {
  Aperture, ArrowDownToLine, CircleHelp, Image as ImageIcon, Sparkles,
} from "lucide-react";
import ImageStudio from "./editor/ImageStudio";

export default function App() {
  const [status, setStatus] = useState("Ready");
  const [helpOpen, setHelpOpen] = useState(false);

  const reportStatus = useCallback((message: string) => {
    setStatus(message);
  }, []);

  return (
    <div className="app-shell frameforge-shell image-resize-shell">
      <header className="topbar">
        <a className="brand" href="#" aria-label="Image Resize Tool home">
          <span className="brand-mark"><Aperture size={19} /></span>
          <span className="brand-copy">
            <strong>IMAGE RESIZE TOOL</strong>
            <small>IMAGE WORKSPACE</small>
          </span>
        </a>

        <div className="top-actions">
          <span className="local-state"><i /> Images stay on this device</span>
          <button className="quiet-button" onClick={() => setHelpOpen(true)}>
            <CircleHelp size={16} /> Guide
          </button>
          <span className="studio-edition"><Sparkles size={13}/> Resize · Edit · Export</span>
        </div>
      </header>

      <main className="workspace frameforge-workspace image-resize-workspace">
        <ImageStudio onStatus={reportStatus} />
      </main>

      <footer className="app-statusbar">
        <span className="status-live" />
        <span>{status}</span>
        <span className="statusbar-right">
          <ImageIcon size={13}/>
          Image resize project
        </span>
      </footer>

      {helpOpen && (
        <div className="modal-backdrop" onClick={() => setHelpOpen(false)}>
          <section className="modal-card help-card" onClick={(event) => event.stopPropagation()}>
            <div className="modal-heading">
              <strong>Image Resize Tool guide</strong>
              <button onClick={() => setHelpOpen(false)}>×</button>
            </div>
            <h3><ImageIcon size={15}/> Resize and crop</h3>
            <p>Import an image, choose a crop ratio, adjust the crop area with the controls, and export at original, Full HD, 2K or 4K long-edge resolution.</p>
            <h3><Sparkles size={15}/> Edit your image</h3>
            <p>Add text, image overlays, shapes and frames. Arrange layers, change opacity and blend modes, and adjust brightness, contrast, saturation, blur, hue, vignette and grain.</p>
            <h3><ArrowDownToLine size={15}/> Export</h3>
            <p>Export PNG, JPEG or WebP. JPEG and WebP quality can be adjusted. Large images may require substantial device memory. Your images are processed locally in this browser.</p>
            <button className="primary-button" onClick={() => setHelpOpen(false)}>Got it</button>
          </section>
        </div>
      )}
    </div>
  );
}
