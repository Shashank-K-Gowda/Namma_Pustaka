import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });

export async function getKannadaSummary(bookTitle: string, author: string, category: string) {
  const prompt = `You are a helpful library assistant for rural primary schools in Karnataka, India. 
  Provide a simple, engaging summary of the book "${bookTitle}" by "${author}" in Kannada language. 
  The summary should be suitable for a child (ages 6-12). 
  Keep it under 3 sentences. 
  Focus on why the book is exciting to read.`;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
    });
    return response.text || "ಸಾರಾಂಶ ಸಿದ್ಧವಿಲ್ಲ. ದಯವಿಟ್ಟು ನಂತರ ಪ್ರಯತ್ನಿಸಿ.";
  } catch (error) {
    console.error("Gemini summary error:", error);
    return "ಸಾರಾಂಶ ಸಿದ್ಧವಿಲ್ಲ. ದಯವಿಟ್ಟು ನಂತರ ಪ್ರಯತ್ನಿಸಿ."; 
  }
}

export async function getInsideLook(bookTitle: string, author: string) {
  const prompt = `You are a storyteller for rural school children in Karnataka. 
  The book is "${bookTitle}" by "${author}". 
  Create an exciting "Inside Look" or "First Page Teaser" (ಒಳನೋಟ) in Kannada language. 
  It should be about 2-3 short, poetic sentences that make a child want to open the book. 
  End with a question like 'ಮುಂದೇನಾಗಬಹುದು?' (What happens next?).`;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
    });
    return response.text || "ಈ ಪುಸ್ತಕದ ಒಳನೋಟ ಸಿದ್ಧವಿಲ್ಲ.";
  } catch (error) {
    console.error("Gemini inside look error:", error);
    return "ಈ ಪುಸ್ತಕದ ಒಳನೋಟ ಸಿದ್ಧವಿಲ್ಲ.";
  }
}

export async function getBookDetailsFromAI(query: string) {
  const prompt = `You are a library assistant. Based on the user query: "${query}", suggest a book title, author, and category (Story, Science, History, or Biography). 
  Return the response in JSON format like this:
  {
    "title": "Book Title",
    "author": "Author Name",
    "category": "Story",
    "summary": "Short English summary"
  }`;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
      config: {
        responseMimeType: "application/json"
      }
    });
    
    const text = response.text;
    if (text) {
      return JSON.parse(text);
    }
    throw new Error("No text found in Gemini response");
  } catch (error) {
    console.error("Gemini details error:", error);
    return null;
  }
}
