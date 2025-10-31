/**
 * Converts a File object to a base64 string and extracts its MIME type.
 * @param file The image file to convert.
 * @returns A promise that resolves to an object containing the base64 string and MIME type.
 */
export const fileToBase64 = (file: File): Promise<{ base64: string; mimeType: string }> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => {
      const result = reader.result as string;
      // result is in the format "data:image/jpeg;base64,LzlqLzRBQ...""
      // We need to extract the part after the comma for the API
      const base64 = result.split(',')[1];
      if (!base64) {
        reject(new Error("Could not extract base64 string from file."));
        return;
      }
      resolve({ base64, mimeType: file.type });
    };
    reader.onerror = (error) => reject(error);
  });
};
