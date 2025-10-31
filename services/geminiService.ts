import { GoogleGenAI, Modality, GenerateContentResponse, Part } from "@google/genai";

if (!process.env.API_KEY) {
    console.warn("API_KEY environment variable not set. The application will not function.");
}

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY as string });
const editModelName = 'gemini-2.5-flash-image';
const generationModelName = 'imagen-4.0-generate-001';

export interface EditedImageResult {
    imageUrl: string | null;
    text: string | null;
}

export const editImage = async (
    base64ImageData: string,
    mimeType: string,
    prompt: string,
    maskBase64Data?: string | null,
    referenceImagePayload?: { base64: string; mimeType: string } | null
): Promise<EditedImageResult> => {
    try {
        const parts: Part[] = [];
        let engineeredPrompt = prompt;

        // Create a more descriptive prompt for the model based on the provided inputs.
        if (maskBase64Data && referenceImagePayload) {
            engineeredPrompt = `Using the second image as a reference for style/content, apply this request to the first image, but only in the areas marked by the third (mask) image: "${prompt}"`;
        } else if (maskBase64Data) {
            engineeredPrompt = `Apply this request to the first image, but only in the areas marked by the second (mask) image: "${prompt}"`;
        } else if (referenceImagePayload) {
            engineeredPrompt = `Using the second image as a reference for style/content, apply this request to the first image: "${prompt}"`;
        }

        // Add the prompt text first.
        parts.push({text: engineeredPrompt});

        // Add the primary image.
        parts.push({inlineData: { data: base64ImageData, mimeType: mimeType }});

        // Add the reference image if it exists.
        if (referenceImagePayload) {
            parts.push({inlineData: { data: referenceImagePayload.base64, mimeType: referenceImagePayload.mimeType }});
        }

        // Add the mask image if it exists.
        if (maskBase64Data) {
            const maskBase64 = maskBase64Data.split(',')[1];
            parts.push({ inlineData: { data: maskBase64, mimeType: 'image/png' }});
        }
        
        const response: GenerateContentResponse = await ai.models.generateContent({
            model: editModelName,
            contents: { parts: parts },
            config: {
                responseModalities: [Modality.IMAGE, Modality.TEXT],
            },
        });

        const result: EditedImageResult = { imageUrl: null, text: null };

        const responseParts = response.candidates?.[0]?.content?.parts;
        if (responseParts) {
            for (const part of responseParts) {
                if (part.text) {
                    result.text = part.text;
                } else if (part.inlineData) {
                    const base64ImageBytes: string = part.inlineData.data;
                    const imageMimeType = part.inlineData.mimeType;
                    result.imageUrl = `data:${imageMimeType};base64,${base64ImageBytes}`;
                }
            }
        }
        
        if (!result.imageUrl) {
            const blockReason = response.candidates?.[0]?.finishReason;
            if (blockReason && blockReason !== 'STOP') {
                 throw new Error(`Request was blocked. Reason: ${blockReason}. The AI may have refused the request due to safety policies.`);
            }
            throw new Error("The AI did not return an image. It may have refused the request or encountered an issue.");
        }

        return result;

    } catch (error) {
        console.error("Error editing image with Gemini API:", error);
        if (error instanceof Error) {
            throw new Error(`Failed to edit image: ${error.message}`);
        }
        throw new Error("An unknown error occurred while editing the image.");
    }
};


export const generateImage = async (
    prompt: string,
    aspectRatio: string
): Promise<string> => {
    try {
        const response = await ai.models.generateImages({
            model: generationModelName,
            prompt: prompt,
            config: {
              numberOfImages: 1,
              outputMimeType: 'image/png', // Use PNG for better quality
              aspectRatio: aspectRatio as "1:1" | "16:9" | "9:16" | "4:3" | "3:4",
            },
        });
        
        if (response.generatedImages && response.generatedImages.length > 0) {
            const base64ImageBytes: string = response.generatedImages[0].image.imageBytes;
            return `data:image/png;base64,${base64ImageBytes}`;
        }

        // It's unlikely to get here without an error, but good to have a fallback.
        throw new Error("The AI did not return an image.");

    } catch (error) {
        console.error("Error generating image with Imagen API:", error);
        if (error instanceof Error) {
            // Check for specific error messages if available, otherwise use a generic one.
             if (error.message.includes('SAFETY')) {
                 throw new Error(`Request was blocked due to safety policies. Please modify your prompt.`);
             }
            throw new Error(`Failed to generate image: ${error.message}`);
        }
        throw new Error("An unknown error occurred while generating the image.");
    }
};