import React, { useRef, useEffect, useState, useCallback } from 'react';

interface MaskEditorProps {
    isOpen: boolean;
    onClose: () => void;
    onSave: (maskDataUrl: string) => void;
    imageUrl: string;
}

const MaskEditor: React.FC<MaskEditorProps> = ({ isOpen, onClose, onSave, imageUrl }) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const contextRef = useRef<CanvasRenderingContext2D | null>(null);
    const [isDrawing, setIsDrawing] = useState(false);
    const [brushSize, setBrushSize] = useState(40);
    const imageRef = useRef<HTMLImageElement | null>(null);

    // Load the image
    useEffect(() => {
        const image = new Image();
        image.crossOrigin = "anonymous";
        image.src = imageUrl;
        image.onload = () => {
            imageRef.current = image;
            if (canvasRef.current) {
                // Resize canvas to fit the image while maintaining aspect ratio
                const canvas = canvasRef.current;
                const maxWidth = window.innerWidth * 0.8;
                const maxHeight = window.innerHeight * 0.7;
                const ratio = Math.min(maxWidth / image.width, maxHeight / image.height);
                canvas.width = image.width * ratio;
                canvas.height = image.height * ratio;

                const context = canvas.getContext('2d');
                if (context) {
                    context.clearRect(0, 0, canvas.width, canvas.height);
                    context.drawImage(image, 0, 0, canvas.width, canvas.height);
                    context.lineCap = 'round';
                    context.lineJoin = 'round';
                    context.globalAlpha = 0.5; // for the drawing overlay
                    context.strokeStyle = 'rgba(239, 68, 68, 1)'; // red
                    contextRef.current = context;
                }
            }
        };
    }, [imageUrl]);

    useEffect(() => {
        if (contextRef.current) {
            contextRef.current.lineWidth = brushSize;
        }
    }, [brushSize]);

    const getCoords = (e: React.MouseEvent): { x: number; y: number } => {
        const canvas = canvasRef.current;
        if (!canvas) return { x: 0, y: 0 };
        const rect = canvas.getBoundingClientRect();
        return {
            x: e.clientX - rect.left,
            y: e.clientY - rect.top,
        };
    };

    const startDrawing = useCallback((e: React.MouseEvent) => {
        const context = contextRef.current;
        if (!context) return;
        const { x, y } = getCoords(e);
        context.beginPath();
        context.moveTo(x, y);
        setIsDrawing(true);
    }, []);

    const draw = useCallback((e: React.MouseEvent) => {
        if (!isDrawing || !contextRef.current) return;
        const context = contextRef.current;
        const { x, y } = getCoords(e);
        context.lineTo(x, y);
        context.stroke();
    }, [isDrawing]);

    const stopDrawing = useCallback(() => {
        const context = contextRef.current;
        if (!context) return;
        context.closePath();
        setIsDrawing(false);
    }, []);

    const handleSave = () => {
        const image = imageRef.current;
        const originalCanvas = canvasRef.current;
        if (!image || !originalCanvas) return;
        
        // Create a new in-memory canvas for the mask
        const maskCanvas = document.createElement('canvas');
        maskCanvas.width = image.width;
        maskCanvas.height = image.height;
        const maskCtx = maskCanvas.getContext('2d');

        if (!maskCtx) return;

        // Create a black background
        maskCtx.fillStyle = 'black';
        maskCtx.fillRect(0, 0, maskCanvas.width, maskCanvas.height);
        
        // Create a temporary canvas to get the drawn strokes
        const tempCanvas = document.createElement('canvas');
        tempCanvas.width = originalCanvas.width;
        tempCanvas.height = originalCanvas.height;
        const tempCtx = tempCanvas.getContext('2d');
        if(!tempCtx) return;

        // Draw original image on temp canvas to get original pixels
        tempCtx.drawImage(originalCanvas, 0, 0);
        const originalImageData = tempCtx.getImageData(0, 0, tempCanvas.width, tempCanvas.height);
        
        // Redraw base image and then draw mask strokes again to get clean strokes
        tempCtx.clearRect(0, 0, tempCanvas.width, tempCanvas.height);
        tempCtx.drawImage(image, 0, 0, tempCanvas.width, tempCanvas.height);
        const baseImageData = tempCtx.getImageData(0, 0, tempCanvas.width, tempCanvas.height);

        // Compare the two to find where the user drew
        for (let i = 0; i < originalImageData.data.length; i += 4) {
             if (originalImageData.data[i] !== baseImageData.data[i] ||
                originalImageData.data[i + 1] !== baseImageData.data[i + 1] ||
                originalImageData.data[i + 2] !== baseImageData.data[i + 2]) {
                // This pixel was drawn on, mark it white in the mask
                const x = (i / 4) % tempCanvas.width;
                const y = Math.floor((i / 4) / tempCanvas.width);

                const scaleX = image.width / tempCanvas.width;
                const scaleY = image.height / tempCanvas.height;

                maskCtx.fillStyle = 'white';
                maskCtx.fillRect(x * scaleX, y * scaleY, scaleX, scaleY);
            }
        }
        
        onSave(maskCanvas.toDataURL('image/png'));
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-gray-900/80 backdrop-blur-sm flex items-center justify-center z-50" onMouseDown={onClose}>
            <div className="bg-gray-800 rounded-lg shadow-2xl p-6 flex flex-col gap-4 w-auto max-w-[90vw] max-h-[90vh]" onMouseDown={e => e.stopPropagation()}>
                <h2 className="text-xl font-bold text-indigo-300">Create Mask</h2>
                <div className="relative w-full h-full overflow-auto">
                    <canvas
                        ref={canvasRef}
                        onMouseDown={startDrawing}
                        onMouseMove={draw}
                        onMouseUp={stopDrawing}
                        onMouseLeave={stopDrawing}
                        className="cursor-crosshair rounded-md"
                    />
                </div>
                <div className="flex items-center justify-between gap-4">
                     <div className="flex items-center gap-3">
                        <label htmlFor="brushSize" className="text-sm font-medium text-gray-300">Brush Size:</label>
                        <input
                            type="range"
                            id="brushSize"
                            min="5"
                            max="100"
                            value={brushSize}
                            onChange={(e) => setBrushSize(Number(e.target.value))}
                            className="w-48"
                        />
                        <span className="text-sm text-gray-400">{brushSize}px</span>
                    </div>
                    <div className="flex gap-4">
                        <button onClick={onClose} className="px-6 py-2 border border-gray-600 text-base font-medium rounded-md shadow-sm text-gray-300 bg-gray-700 hover:bg-gray-600">Cancel</button>
                        <button onClick={handleSave} className="px-6 py-2 border border-transparent text-base font-medium rounded-md shadow-sm text-white bg-indigo-600 hover:bg-indigo-700">Save Mask</button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default MaskEditor;
