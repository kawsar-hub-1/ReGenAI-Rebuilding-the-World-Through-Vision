import React, { useState, useCallback, ChangeEvent, useRef, useMemo } from 'react';
import { fileToBase64 } from './utils/fileUtils';
import { editImage, EditedImageResult, generateImage } from './services/geminiService';
import { UploadIcon, MagicWandIcon, ResetIcon, UndoIcon, RedoIcon, DownloadIcon, BrushIcon, CloseIcon, ImageIcon, SparklesIcon } from './components/icons';
import MaskEditor from './components/MaskEditor';

// --- Helper & UI Components ---

const Header: React.FC = () => (
    <header className="text-center p-6 border-b border-gray-700/50">
        <h1 className="text-4xl md:text-5xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-purple-400 to-indigo-500">
            AI Photo Studio
        </h1>
        <p className="mt-2 text-gray-400 max-w-2xl mx-auto">
            Generate and edit images with text prompts, masking, filters, and full edit history.
        </p>
    </header>
);

interface ImageViewerProps {
    imageUrl: string;
    onClose: () => void;
}
const ImageViewer: React.FC<ImageViewerProps> = ({ imageUrl, onClose }) => {
    React.useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                onClose();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [onClose]);

    return (
        <div
            className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-[100]"
            onClick={onClose}
            role="dialog"
            aria-modal="true"
        >
            <div className="relative w-auto h-auto max-w-[90vw] max-h-[90vh]" onClick={e => e.stopPropagation()}>
                <img
                    src={imageUrl}
                    alt="Enlarged view"
                    className="object-contain w-full h-full max-w-[90vw] max-h-[90vh] rounded-lg shadow-2xl"
                />
                 <button
                    onClick={onClose}
                    className="absolute -top-3 -right-3 p-2 bg-gray-800 rounded-full text-white/80 hover:bg-gray-700 hover:text-white transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 focus:ring-offset-gray-900"
                    aria-label="Close image viewer"
                >
                    <CloseIcon className="w-6 h-6" />
                </button>
            </div>
        </div>
    );
};


interface ImageUploaderProps {
    onImageUpload: (file: File) => void;
    disabled: boolean;
}
const ImageUploader: React.FC<ImageUploaderProps> = ({ onImageUpload, disabled }) => {
    const fileInputRef = useRef<HTMLInputElement>(null);

    const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            onImageUpload(e.target.files[0]);
        }
    };

    const handleDrop = (e: React.DragEvent<HTMLLabelElement>) => {
        e.preventDefault();
        e.stopPropagation();
        if (disabled) return;
        if (e.dataTransfer.files && e.dataTransfer.files[0]) {
            onImageUpload(e.dataTransfer.files[0]);
        }
    };
    
    const handleDragOver = (e: React.DragEvent<HTMLLabelElement>) => {
        e.preventDefault();
        e.stopPropagation();
    };

    return (
        <div className="w-full">
            <label 
                onDrop={handleDrop}
                onDragOver={handleDragOver}
                htmlFor="file-upload" 
                className={`flex flex-col items-center justify-center w-full h-48 border-2 border-dashed rounded-lg transition-colors
                ${disabled ? 'cursor-not-allowed bg-gray-800/50 border-gray-700' : 'cursor-pointer bg-gray-800 border-gray-600 hover:border-indigo-500 hover:bg-gray-700'}`}
            >
                <div className="flex flex-col items-center justify-center pt-5 pb-6 text-gray-400">
                    <UploadIcon className="w-10 h-10 mb-3" />
                    <p className="mb-2 text-sm"><span className="font-semibold">Click to upload</span> or drag and drop</p>
                    <p className="text-xs">PNG, JPG, GIF or WEBP</p>
                </div>
                <input ref={fileInputRef} id="file-upload" type="file" className="hidden" onChange={handleFileChange} accept="image/*" disabled={disabled} />
            </label>
        </div>
    );
};

interface ImageDisplayProps {
    imageUrl: string;
    label: string;
    onClick?: () => void;
}

const ImageDisplay: React.FC<ImageDisplayProps> = ({ imageUrl, label, onClick }) => (
    <div className={`w-full relative group ${onClick ? 'cursor-zoom-in' : ''}`} onClick={onClick}>
        <img src={imageUrl} alt={label} className="w-full h-auto object-contain rounded-lg shadow-lg bg-gray-800/50" />
        <div className="absolute top-2 left-2 bg-black/50 text-white text-xs font-bold px-2 py-1 rounded">
            {label}
        </div>
        {onClick && (
             <div className="absolute inset-0 bg-black/60 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity rounded-lg">
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-12 h-12 text-white/80">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607zM10.5 7.5v6m3-3h-6" />
                </svg>
            </div>
        )}
    </div>
);


const ImagePlaceholder: React.FC<{ label: string }> = ({ label }) => (
    <div className="w-full h-full min-h-[20rem] bg-gray-800/50 rounded-lg flex flex-col items-center justify-center">
         <div className="absolute top-2 left-2 bg-black/50 text-white text-xs font-bold px-2 py-1 rounded">
            {label}
        </div>
        <ImageIcon className="w-16 h-16 text-gray-600" />
    </div>
);

const LoadingOverlay: React.FC<{text?: string}> = ({ text = "Applying AI magic..." }) => (
    <div className="absolute inset-0 bg-gray-900/80 backdrop-blur-sm flex flex-col items-center justify-center z-20 rounded-lg">
        <MagicWandIcon className="w-12 h-12 text-indigo-400 animate-pulse" />
        <p className="mt-4 text-lg font-semibold text-gray-300">{text}</p>
        <p className="text-sm text-gray-400">This may take a moment.</p>
    </div>
);

const IconButton: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement>> = ({ children, ...props }) => (
    <button
        {...props}
        className="p-2 rounded-md bg-gray-700 hover:bg-gray-600 disabled:bg-gray-700/50 disabled:cursor-not-allowed disabled:text-gray-500 text-gray-300 transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 focus:ring-offset-gray-800"
    >
        {children}
    </button>
);

const FilterButton: React.FC<{ name: string; onClick: () => void; disabled: boolean }> = ({ name, onClick, disabled }) => (
    <button
        onClick={onClick}
        disabled={disabled}
        className="px-3 py-2 text-sm font-medium text-center text-indigo-200 bg-indigo-900/50 rounded-lg hover:bg-indigo-800/60 focus:ring-2 focus:outline-none focus:ring-indigo-500 disabled:bg-gray-700/50 disabled:text-gray-500 disabled:cursor-not-allowed transition-colors"
    >
        {name}
    </button>
);

type Mode = 'edit' | 'generate';

// --- Main Application Component ---
export default function App() {
    const [mode, setMode] = useState<Mode>('edit');

    // Editor State
    const [originalImage, setOriginalImage] = useState<File | null>(null);
    const [originalImageUrl, setOriginalImageUrl] = useState<string | null>(null);
    const [prompt, setPrompt] = useState<string>('');
    const [history, setHistory] = useState<EditedImageResult[]>([]);
    const [historyIndex, setHistoryIndex] = useState<number>(-1);
    const [mask, setMask] = useState<string | null>(null);
    const [isMaskEditorOpen, setIsMaskEditorOpen] = useState<boolean>(false);
    const [referenceImage, setReferenceImage] = useState<File | null>(null);
    const [referenceImageUrl, setReferenceImageUrl] = useState<string | null>(null);

    // Generator State
    const [generationPrompt, setGenerationPrompt] = useState<string>('');
    const [generatedImageUrl, setGeneratedImageUrl] = useState<string | null>(null);
    const [aspectRatio, setAspectRatio] = useState('1:1');

    // Shared State
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);
    const [imageToView, setImageToView] = useState<string | null>(null);
    
    const currentEditedResult = useMemo(() => history[historyIndex], [history, historyIndex]);

    const handleImageUpload = useCallback((file: File) => {
        if (isLoading) return;
        setOriginalImage(file);
        setOriginalImageUrl(URL.createObjectURL(file));
        setHistory([]);
        setHistoryIndex(-1);
        setMask(null);
        setError(null);
    }, [isLoading]);

    const handleReferenceImageUpload = useCallback((e: ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            if (isLoading) return;
            setReferenceImage(e.target.files[0]);
            setReferenceImageUrl(URL.createObjectURL(e.target.files[0]));
        }
    }, [isLoading]);

    const handleEditImage = useCallback(async (editPrompt: string) => {
        if (!originalImage || !editPrompt.trim() || isLoading) return;

        setIsLoading(true);
        setError(null);
        
        try {
            const { base64, mimeType } = await fileToBase64(originalImage);
            
            let referenceImagePayload: { base64: string, mimeType: string } | null = null;
            if (referenceImage) {
                referenceImagePayload = await fileToBase64(referenceImage);
            }

            const result = await editImage(base64, mimeType, editPrompt, mask, referenceImagePayload);
            
            const newHistory = history.slice(0, historyIndex + 1);
            setHistory([...newHistory, result]);
            setHistoryIndex(newHistory.length);

        } catch (e) {
            const errorMessage = e instanceof Error ? e.message : 'An unknown error occurred.';
            setError(`Error: ${errorMessage}`);
        } finally {
            setIsLoading(false);
        }
    }, [originalImage, isLoading, mask, history, historyIndex, referenceImage]);

    const handleGenerateImage = useCallback(async () => {
        if (!generationPrompt.trim() || isLoading) return;
        setIsLoading(true);
        setError(null);
        setGeneratedImageUrl(null);

        try {
            const imageUrl = await generateImage(generationPrompt, aspectRatio);
            setGeneratedImageUrl(imageUrl);
        } catch (e) {
            const errorMessage = e instanceof Error ? e.message : 'An unknown error occurred.';
            setError(`Error: ${errorMessage}`);
        } finally {
            setIsLoading(false);
        }
    }, [generationPrompt, aspectRatio, isLoading]);

    const handleApplyPrompt = () => handleEditImage(prompt);
    
    const handleApplyFilter = (filterPrompt: string) => {
        setPrompt(filterPrompt);
        handleEditImage(filterPrompt);
    };
    
    const handleUndo = () => {
        if (historyIndex > -1) {
            setHistoryIndex(historyIndex - 1);
        }
    };
    
    const handleRedo = () => {
        if (historyIndex < history.length - 1) {
            setHistoryIndex(historyIndex + 1);
        }
    };

    const handleReset = useCallback(() => {
        // Editor state
        setOriginalImage(null);
        setOriginalImageUrl(null);
        setHistory([]);
        setHistoryIndex(-1);
        setMask(null);
        setPrompt('');
        setReferenceImage(null);
        setReferenceImageUrl(null);
        // Generator state
        setGenerationPrompt('');
        setGeneratedImageUrl(null);
        // Shared state
        setError(null);
        setIsLoading(false);
    }, []);
    
    const switchMode = (newMode: Mode) => {
        if(isLoading) return;
        handleReset();
        setMode(newMode);
    }

    const canEdit = !!originalImage && prompt.trim().length > 0 && !isLoading;
    const canGenerate = generationPrompt.trim().length > 0 && !isLoading;
    const canUndo = historyIndex > -1;
    const canRedo = historyIndex < history.length - 1;

    const TabButton: React.FC<{ active: boolean; onClick: () => void; children: React.ReactNode }> = ({ active, onClick, children }) => (
         <button onClick={onClick} className={`flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium rounded-t-lg border-b-2 transition-colors focus:outline-none ${active ? 'border-indigo-500 text-indigo-300' : 'border-transparent text-gray-400 hover:text-gray-200 hover:border-gray-500'}`}>
            {children}
         </button>
    );

    return (
        <div className="min-h-screen bg-gray-900 text-gray-100 flex flex-col">
            {imageToView && (
                <ImageViewer 
                    imageUrl={imageToView}
                    onClose={() => setImageToView(null)}
                />
            )}
            
            {isMaskEditorOpen && originalImageUrl && (
                <MaskEditor
                    imageUrl={originalImageUrl}
                    isOpen={isMaskEditorOpen}
                    onClose={() => setIsMaskEditorOpen(false)}
                    onSave={(maskDataUrl) => {
                        setMask(maskDataUrl);
                        setIsMaskEditorOpen(false);
                    }}
                />
            )}

            <Header />
            <main className="flex-grow p-4 md:p-8">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 max-w-7xl mx-auto">
                    {/* Left Column: Controls */}
                    <div className="flex flex-col gap-6 p-6 bg-gray-800 rounded-lg shadow-2xl">
                        <div className="flex border-b border-gray-700">
                           <TabButton active={mode === 'edit'} onClick={() => switchMode('edit')}><BrushIcon /> Image Editor</TabButton>
                           <TabButton active={mode === 'generate'} onClick={() => switchMode('generate')}><SparklesIcon /> Image Generator</TabButton>
                        </div>

                        {mode === 'edit' && (
                           <>
                             <div className="space-y-2">
                                <h2 className="text-xl font-semibold text-indigo-300">1. Upload Image</h2>
                                 {originalImageUrl ? (
                                    <div className="mt-4 relative group w-full max-w-xs mx-auto">
                                        <img src={originalImageUrl} alt="Original preview" className="rounded-md shadow-md" />
                                         <button
                                            onClick={handleReset}
                                            className="absolute top-2 right-2 p-1.5 bg-black/50 rounded-full text-white/80 hover:text-white hover:bg-black/70 transition-all opacity-0 group-hover:opacity-100"
                                            aria-label="Remove image and reset"
                                        >
                                            <ResetIcon className="w-5 h-5" />
                                        </button>
                                    </div>
                                ) : (
                                    <ImageUploader onImageUpload={handleImageUpload} disabled={isLoading} />
                                )}
                            </div>

                            <div className="space-y-4">
                                <h2 className={`text-xl font-semibold ${originalImage ? 'text-indigo-300' : 'text-gray-500'}`}>2. Edit Tools</h2>
                                 <div className="p-4 bg-gray-900/50 rounded-lg space-y-4">
                                    <div>
                                        <h3 className="font-semibold mb-2 text-gray-300">Masking (Optional)</h3>
                                        <div className="flex items-center gap-4">
                                            <button onClick={() => setIsMaskEditorOpen(true)} disabled={!originalImage || isLoading} className="flex-1 inline-flex items-center justify-center px-4 py-2 border border-gray-600 text-sm font-medium rounded-md shadow-sm text-gray-300 bg-gray-700 hover:bg-gray-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors">
                                                <BrushIcon className="w-5 h-5 mr-2" />
                                                {mask ? 'Edit Mask' : 'Create Mask'}
                                            </button>
                                            {mask && (
                                                <div className="flex items-center gap-2">
                                                    <img src={mask} alt="Mask preview" className="w-10 h-10 rounded-md border-2 border-indigo-400" />
                                                    <button onClick={() => setMask(null)} className="text-xs text-gray-400 hover:text-red-400 transition-colors">Clear</button>
                                                </div>
                                            )}
                                        </div>
                                        <p className="text-xs text-gray-500 mt-2">Use the brush to select the area you want the AI to edit.</p>
                                    </div>
                                    <hr className="border-gray-700" />
                                    <div>
                                        <h3 className="font-semibold mb-2 text-gray-300">Reference Image (Optional)</h3>
                                        <div className="flex items-center gap-4">
                                            <label htmlFor="reference-image-upload" className={`flex-1 inline-flex items-center justify-center px-4 py-2 border border-gray-600 text-sm font-medium rounded-md shadow-sm text-gray-300 bg-gray-700 transition-colors ${!originalImage || isLoading ? 'opacity-50 cursor-not-allowed' : 'hover:bg-gray-600 cursor-pointer'}`}>
                                                <ImageIcon className="w-5 h-5 mr-2" />
                                                Upload Reference
                                            </label>
                                            <input id="reference-image-upload" type="file" className="hidden" onChange={handleReferenceImageUpload} accept="image/*" disabled={!originalImage || isLoading} />
                                            
                                            {referenceImageUrl && (
                                                <div className="flex items-center gap-2">
                                                    <img src={referenceImageUrl} alt="Reference preview" className="w-10 h-10 rounded-md border-2 border-indigo-400" />
                                                    <button onClick={() => { setReferenceImage(null); setReferenceImageUrl(null); }} className="text-xs text-gray-400 hover:text-red-400 transition-colors">Clear</button>
                                                </div>
                                            )}
                                        </div>
                                        <p className="text-xs text-gray-500 mt-2">Use an image for style or content reference. Describe how to use it in your prompt.</p>
                                    </div>
                                    <hr className="border-gray-700" />
                                    <div>
                                        <h3 className="font-semibold mb-2 text-gray-300">Describe Your Edit</h3>
                                        <textarea
                                            value={prompt}
                                            onChange={(e) => setPrompt(e.target.value)}
                                            placeholder="e.g., 'Add a pirate hat to the cat', 'make the sky purple', 'turn this into a watercolor painting'..."
                                            rows={3}
                                            disabled={!originalImage || isLoading}
                                            className="w-full p-3 bg-gray-700 border border-gray-600 rounded-md focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                        />
                                    </div>
                                    
                                    <div>
                                        <h3 className="font-semibold mb-2 text-gray-300">AI Filters</h3>
                                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                                            <FilterButton name="Enhance" onClick={() => handleApplyFilter('Subtly enhance the photo quality, improving lighting, colors, and sharpness.')} disabled={!originalImage || isLoading} />
                                            <FilterButton name="Vintage" onClick={() => handleApplyFilter('Apply a vintage film look, with faded colors and slight grain.')} disabled={!originalImage || isLoading} />
                                            <FilterButton name="Cinematic" onClick={() => handleApplyFilter('Give this image a cinematic look, with dramatic lighting and color grading.')} disabled={!originalImage || isLoading} />
                                            <FilterButton name="B&W" onClick={() => handleApplyFilter('Convert this to a high-contrast black and white photo.')} disabled={!originalImage || isLoading} />
                                            <FilterButton name="Pop Art" onClick={() => handleApplyFilter('Transform this image into a vibrant, colorful pop art style like Andy Warhol.')} disabled={!originalImage || isLoading} />
                                            <FilterButton name="Surreal" onClick={() => handleApplyFilter('Make this image surreal and dreamlike.')} disabled={!originalImage || isLoading} />
                                        </div>
                                    </div>
                                 </div>
                            </div>

                            <div className="mt-auto pt-4 flex flex-col sm:flex-row gap-4">
                                <button
                                    onClick={handleApplyPrompt}
                                    disabled={!canEdit}
                                    className="w-full inline-flex items-center justify-center px-6 py-3 border border-transparent text-base font-medium rounded-md shadow-sm text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 focus:ring-offset-gray-800 disabled:bg-indigo-500/50 disabled:cursor-not-allowed transition-all"
                                >
                                    <MagicWandIcon className="w-5 h-5 mr-2" />
                                    {isLoading ? 'Editing...' : 'Apply Edit'}
                                </button>
                            </div>
                           </>
                        )}
                        
                        {mode === 'generate' && (
                            <>
                                <div className="space-y-2">
                                    <h2 className="text-xl font-semibold text-indigo-300">1. Describe Your Image</h2>
                                    <textarea
                                        value={generationPrompt}
                                        onChange={(e) => setGenerationPrompt(e.target.value)}
                                        placeholder="e.g., 'A photorealistic portrait of an astronaut riding a horse on Mars', 'a cute watercolor illustration of a fox in a forest'..."
                                        rows={5}
                                        disabled={isLoading}
                                        className="w-full p-3 bg-gray-700 border border-gray-600 rounded-md focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                    />
                                </div>
                                
                                <div className="space-y-2">
                                    <h2 className="text-xl font-semibold text-indigo-300">2. Settings</h2>
                                    <div className="p-4 bg-gray-900/50 rounded-lg">
                                        <label htmlFor="aspect-ratio" className="block text-sm font-medium text-gray-300 mb-2">Aspect Ratio</label>
                                        <select
                                            id="aspect-ratio"
                                            value={aspectRatio}
                                            onChange={(e) => setAspectRatio(e.target.value)}
                                            disabled={isLoading}
                                            className="w-full p-2 bg-gray-700 border border-gray-600 rounded-md focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-colors disabled:opacity-50"
                                        >
                                            <option value="1:1">Square (1:1)</option>
                                            <option value="16:9">Widescreen (16:9)</option>
                                            <option value="9:16">Portrait (9:16)</option>
                                            <option value="4:3">Landscape (4:3)</option>
                                            <option value="3:4">Tall (3:4)</option>
                                        </select>
                                    </div>
                                </div>

                                <div className="mt-auto pt-4 flex flex-col sm:flex-row gap-4">
                                    <button
                                        onClick={handleGenerateImage}
                                        disabled={!canGenerate}
                                        className="w-full inline-flex items-center justify-center px-6 py-3 border border-transparent text-base font-medium rounded-md shadow-sm text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 focus:ring-offset-gray-800 disabled:bg-indigo-500/50 disabled:cursor-not-allowed transition-all"
                                    >
                                        <SparklesIcon className="w-5 h-5 mr-2" />
                                        {isLoading ? 'Generating...' : 'Generate Image'}
                                    </button>
                                </div>
                            </>
                        )}
                    </div>

                    {/* Right Column: Results */}
                    <div className="flex flex-col gap-6 p-6 bg-gray-800 rounded-lg shadow-2xl min-h-[30rem] relative">
                         {isLoading && <LoadingOverlay text={mode === 'generate' ? 'Generating your vision...' : 'Applying AI magic...'} />}
                         <div className="flex items-center justify-between pb-4 border-b border-gray-700/60">
                            <h2 className="text-xl font-semibold text-indigo-300">Result</h2>
                            <div className="flex items-center gap-2">
                                {mode === 'edit' && (
                                    <>
                                        <IconButton onClick={handleUndo} disabled={!canUndo || isLoading} aria-label="Undo"><UndoIcon /></IconButton>
                                        <IconButton onClick={handleRedo} disabled={!canRedo || isLoading} aria-label="Redo"><RedoIcon /></IconButton>
                                    </>
                                )}
                                <a
                                    href={mode === 'edit' ? currentEditedResult?.imageUrl ?? '#' : generatedImageUrl ?? '#'}
                                    download="ai-generated-image.png"
                                    className={`inline-flex items-center gap-2 px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 focus:ring-offset-gray-800 transition-all ${
                                        (mode === 'edit' && !currentEditedResult?.imageUrl) || (mode === 'generate' && !generatedImageUrl) || isLoading ? 'opacity-50 cursor-not-allowed' : ''
                                    }`}
                                    onClick={(e) => {
                                        const url = mode === 'edit' ? currentEditedResult?.imageUrl : generatedImageUrl;
                                        if (!url) e.preventDefault();
                                    }}
                                    aria-disabled={(mode === 'edit' && !currentEditedResult?.imageUrl) || (mode === 'generate' && !generatedImageUrl) || isLoading}
                                >
                                    <DownloadIcon /> Download
                                </a>
                            </div>
                         </div>
                         {error && (
                            <div className="m-auto text-center p-4 bg-red-900/50 border border-red-700 rounded-lg">
                                <h3 className="font-bold text-red-300">An Error Occurred</h3>
                                <p className="text-sm text-red-400 mt-1">{error}</p>
                            </div>
                        )}
                        {!isLoading && !error && mode === 'edit' && (
                             <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center flex-grow">
                                {originalImageUrl ? (
                                    <ImageDisplay imageUrl={originalImageUrl} label="Original" />
                                ) : (
                                    <ImagePlaceholder label="Original Image" />
                                )}

                                {currentEditedResult?.imageUrl ? (
                                    <ImageDisplay 
                                        imageUrl={currentEditedResult.imageUrl} 
                                        label="Edited"
                                        onClick={() => setImageToView(currentEditedResult.imageUrl)}
                                    />
                                ) : (
                                     historyIndex === -1 ? <ImagePlaceholder label="AI Edited Image" /> : <ImageDisplay imageUrl={originalImageUrl!} label="Original" />
                                )}
                            </div>
                        )}
                         {!isLoading && !error && mode === 'generate' && (
                            <div className="flex items-center justify-center flex-grow">
                                {generatedImageUrl ? (
                                    <ImageDisplay
                                        imageUrl={generatedImageUrl}
                                        label="Generated"
                                        onClick={() => setImageToView(generatedImageUrl)}
                                    />
                                ) : (
                                    <ImagePlaceholder label="Generated Image" />
                                )}
                            </div>
                        )}
                         {mode === 'edit' && currentEditedResult?.text && !isLoading && (
                            <div className="mt-auto p-4 bg-gray-700/50 rounded-lg">
                                <p className="text-sm text-gray-300 italic">{currentEditedResult.text}</p>
                            </div>
                        )}
                    </div>
                </div>
            </main>
        </div>
    );
}