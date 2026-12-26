import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Crop,
  ZoomIn,
  ZoomOut,
  RotateCw,
  RotateCcw,
  Check,
  X,
  Move,
} from 'lucide-react';

interface ImageCropModalProps {
  isOpen: boolean;
  imageSrc: string | null;
  title?: string;
  outputDim?: number;
  maxLength?: number;
  onCancel: () => void;
  onApply: (croppedDataUrl: string) => void;
}

const VIEW_SIZE = 256;

function getBaseScale(img: HTMLImageElement, rotation: number): number {
  const swapped = rotation === 90 || rotation === 270;
  const effW = swapped ? img.height : img.width;
  const effH = swapped ? img.width : img.height;
  return Math.max(VIEW_SIZE / Math.max(1, effW), VIEW_SIZE / Math.max(1, effH));
}

function clampPanOffset(
  img: HTMLImageElement,
  rotation: number,
  zoom: number,
  nextX: number,
  nextY: number
): { x: number; y: number } {
  const swapped = rotation === 90 || rotation === 270;
  const effW = swapped ? img.height : img.width;
  const effH = swapped ? img.width : img.height;
  const baseScale = getBaseScale(img, rotation);
  const dispW = effW * baseScale * zoom;
  const dispH = effH * baseScale * zoom;
  const maxX = Math.max(0, (dispW - VIEW_SIZE) / 2);
  const maxY = Math.max(0, (dispH - VIEW_SIZE) / 2);
  return {
    x: Math.min(maxX, Math.max(-maxX, nextX)),
    y: Math.min(maxY, Math.max(-maxY, nextY)),
  };
}

function renderCropToCanvas(
  canvas: HTMLCanvasElement,
  targetSize: number,
  img: HTMLImageElement,
  rotation: number,
  zoom: number,
  offsetX: number,
  offsetY: number
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, targetSize, targetSize);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetSize, targetSize);

  const ratio = targetSize / VIEW_SIZE;
  const drawScale = getBaseScale(img, rotation) * zoom * ratio;

  ctx.save();
  ctx.translate(targetSize / 2 + offsetX * ratio, targetSize / 2 + offsetY * ratio);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.drawImage(
    img,
    (-img.width * drawScale) / 2,
    (-img.height * drawScale) / 2,
    img.width * drawScale,
    img.height * drawScale
  );
  ctx.restore();
}

export const ImageCropModal: React.FC<ImageCropModalProps> = ({
  isOpen,
  imageSrc,
  title = 'Crop Student Photo',
  outputDim = 180,
  maxLength = 28000,
  onCancel,
  onApply,
}) => {
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragStartRef = useRef<{ x: number; y: number; offX: number; offY: number } | null>(
    null
  );

  const [loadedImg, setLoadedImg] = useState<HTMLImageElement | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [rotation, setRotation] = useState<number>(0);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  useEffect(() => {
    if (!isOpen || !imageSrc) {
      setLoadedImg(null);
      setLoadError(null);
      return;
    }

    let cancelled = false;
    setLoadError(null);
    setZoom(1);
    setRotation(0);
    setOffset({ x: 0, y: 0 });

    const img = new Image();
    img.onload = () => {
      if (!cancelled) {
        setLoadedImg(img);
      }
    };
    img.onerror = () => {
      if (!cancelled) {
        setLoadError('Could not load the selected image. Please try another photo.');
      }
    };
    img.src = imageSrc;

    return () => {
      cancelled = true;
    };
  }, [isOpen, imageSrc]);

  const drawPreview = useCallback(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas || !loadedImg) return;
    renderCropToCanvas(
      canvas,
      canvas.width,
      loadedImg,
      rotation,
      zoom,
      offset.x,
      offset.y
    );
  }, [loadedImg, rotation, zoom, offset]);

  useEffect(() => {
    drawPreview();
  }, [drawPreview]);

  if (!isOpen || !imageSrc) return null;

  const handleZoomChange = (nextZoomRaw: number) => {
    const nextZoom = Math.min(3, Math.max(1, Number(nextZoomRaw.toFixed(2))));
    setZoom(nextZoom);
    if (loadedImg) {
      setOffset((prev) => clampPanOffset(loadedImg, rotation, nextZoom, prev.x, prev.y));
    }
  };

  const handleRotate = () => {
    const nextRot = (rotation + 90) % 360;
    setRotation(nextRot);
    if (loadedImg) {
      setOffset((prev) => clampPanOffset(loadedImg, nextRot, zoom, prev.x, prev.y));
    }
  };

  const handleReset = () => {
    setZoom(1);
    setRotation(0);
    setOffset({ x: 0, y: 0 });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!loadedImg) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      offX: offset.x,
      offY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragStartRef.current || !loadedImg) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setOffset(
      clampPanOffset(
        loadedImg,
        rotation,
        zoom,
        dragStartRef.current.offX + dx,
        dragStartRef.current.offY + dy
      )
    );
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragStartRef.current) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if capture already released
      }
      dragStartRef.current = null;
    }
  };

  const handleApplyCrop = () => {
    if (!loadedImg) return;
    const outCanvas = document.createElement('canvas');
    outCanvas.width = outputDim;
    outCanvas.height = outputDim;
    renderCropToCanvas(outCanvas, outputDim, loadedImg, rotation, zoom, offset.x, offset.y);

    let quality = 0.84;
    let result = outCanvas.toDataURL('image/jpeg', quality);
    while (result.length > maxLength && quality > 0.36) {
      quality -= 0.08;
      result = outCanvas.toDataURL('image/jpeg', quality);
    }

    if (result.length > maxLength) {
      setLoadError('Cropped photo is too large. Please try another image.');
      return;
    }

    onApply(result);
  };

  return (
    <div className="fixed inset-0 z-[60] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-sm w-full overflow-hidden animate-fadeIn text-xs">
        {/* Header */}
        <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950 text-white px-4 py-3 flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-2">
            <Crop className="w-4 h-4 text-emerald-400" />
            <h4 className="font-bold text-sm">{title}</h4>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          {loadError ? (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl font-semibold text-center">
              {loadError}
            </div>
          ) : (
            <>
              <div className="text-[11px] text-slate-600 flex items-center justify-center gap-1.5 font-medium">
                <Move className="w-3.5 h-3.5 text-emerald-700" />
                <span>Drag image to center face • Pinch/slide below to zoom</span>
              </div>

              {/* Square Interactive Crop Viewport */}
              <div className="flex justify-center">
                <div className="relative w-[256px] h-[256px] rounded-2xl overflow-hidden border-2 border-emerald-600 shadow-inner bg-slate-100 select-none">
                  <canvas
                    ref={previewCanvasRef}
                    width={VIEW_SIZE * 2}
                    height={VIEW_SIZE * 2}
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerEnd}
                    onPointerCancel={handlePointerEnd}
                    style={{ width: VIEW_SIZE, height: VIEW_SIZE, touchAction: 'none' }}
                    className="cursor-grab active:cursor-grabbing block"
                  />
                  {/* Subtle Alignment Grid + Circular Portrait Guide Overlay */}
                  <div className="pointer-events-none absolute inset-0">
                    <div className="w-full h-full grid grid-cols-3 grid-rows-3">
                      <div className="border-r border-b border-white/25" />
                      <div className="border-r border-b border-white/25" />
                      <div className="border-b border-white/25" />
                      <div className="border-r border-b border-white/25" />
                      <div className="border-r border-b border-white/25" />
                      <div className="border-b border-white/25" />
                      <div className="border-r border-white/25" />
                      <div className="border-r border-white/25" />
                      <div />
                    </div>
                    <div className="absolute inset-2 rounded-full border border-emerald-300/60" />
                  </div>
                </div>
              </div>

              {/* Zoom & Rotate Controls */}
              <div className="space-y-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleZoomChange(zoom - 0.15)}
                    className="p-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 cursor-pointer"
                    title="Zoom Out"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <input
                    type="range"
                    min="1"
                    max="3"
                    step="0.05"
                    value={zoom}
                    onChange={(e) => handleZoomChange(parseFloat(e.target.value))}
                    className="flex-1 accent-emerald-700 cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() => handleZoomChange(zoom + 0.15)}
                    className="p-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 cursor-pointer"
                    title="Zoom In"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                  <span className="font-mono font-bold text-[11px] text-slate-700 w-10 text-right">
                    {Math.round(zoom * 100)}%
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleRotate}
                    className="flex-1 py-1.5 px-2.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <RotateCw className="w-3.5 h-3.5 text-blue-700" />
                    <span>Rotate 90°</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleReset}
                    className="flex-1 py-1.5 px-2.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-slate-600" />
                    <span>Reset</span>
                  </button>
                </div>
              </div>
            </>
          )}

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onCancel}
              className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!loadedImg || Boolean(loadError)}
              onClick={handleApplyCrop}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-500 hover:to-emerald-600 text-white font-bold inline-flex items-center gap-1.5 shadow cursor-pointer disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Save Cropped Photo</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
