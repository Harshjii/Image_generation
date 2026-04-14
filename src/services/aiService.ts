import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

export async function mergeImages(userImageBase64: string, celebrityName: string, poseDescription: string): Promise<string> {
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash-image',
      contents: {
        parts: [
          {
            inlineData: {
              data: userImageBase64.split(',')[1], // Remove data:image/png;base64,
              mimeType: 'image/png',
            },
          },
          {
            text: `Create a realistic photo of this person standing next to ${celebrityName}. ${poseDescription}. Both should look natural, with the same lighting and perspective. High quality, 4k, realistic shadows, cinematic look. The person in the uploaded image should be clearly visible and recognizable next to the celebrity.`,
          },
        ],
      },
    });

    for (const part of response.candidates[0].content.parts) {
      if (part.inlineData) {
        return `data:image/png;base64,${part.inlineData.data}`;
      }
    }
    
    throw new Error("No image generated in response");
  } catch (error) {
    console.error("AI Merge Error:", error);
    throw error;
  }
}
