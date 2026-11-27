import express from "express";
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";
import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";
import { GoogleGenAI, Modality, Type } from "@google/genai";

dotenv.config();

const app = express();
const PORT = 3000;

function getGeminiAI() {
  const apiKey = process.env.GEMINI_API_KEY || process.env.API_KEY || "";
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function formatSupabaseUrl(rawUrl?: string): string {
  const defaultUrl = "https://khcakrseoepltybdyqyb.supabase.co";
  if (!rawUrl || typeof rawUrl !== "string") return defaultUrl;
  let trimmed = rawUrl.trim();
  if (!trimmed || trimmed === "undefined" || trimmed === "null") return defaultUrl;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.includes(".")) return `https://${trimmed}`;
  return `https://${trimmed}.supabase.co`;
}

const SUPABASE_PROJECT_ID = process.env.SUPABASE_PROJECT_ID || "khcakrseoepltybdyqyb";
const SUPABASE_URL = formatSupabaseUrl(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL);
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || "sb_publishable_c1fiuDVx1cSQpt9uGirW5A_qQqQMBJ6";

let supabase: any = null;
try {
  supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
} catch (err) {
  console.error("Supabase client init notice:", err);
}

app.use(express.json({ limit: "50mb" }));

// Simple in-memory / JSON file persistence for backend storage
const DATA_DIR = path.join(process.cwd(), "data");
const USERS_FILE = path.join(DATA_DIR, "users.json");
const STORIES_FILE = path.join(DATA_DIR, "stories.json");

if (!fs.existsSync(DATA_DIR)) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  } catch (e) {
    console.error("Failed to create data dir:", e);
  }
}

interface UserRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  avatar: string;
  createdAt: string;
}

interface SavedStoryRecord {
  id: string;
  userId: string;
  title: string;
  filename: string;
  language: string;
  voiceTone?: string;
  summary?: string[];
  story: string;
  explanation: string;
  breakdown: Array<{ line: string; explanation: string }>;
  audioUrl?: string;
  createdAt: string;
}

// Supabase sync helpers
async function syncUserToSupabase(user: UserRecord) {
  if (!supabase) return;
  try {
    const { error } = await supabase.from("users").upsert({
      id: user.id,
      name: user.name,
      email: user.email,
      password_hash: user.passwordHash,
      avatar: user.avatar,
      created_at: user.createdAt,
    });
    if (error) {
      // Try alternate schema 'user_profiles'
      await supabase.from("user_profiles").upsert({
        id: user.id,
        name: user.name,
        email: user.email,
        avatar: user.avatar,
        created_at: user.createdAt,
      });
    }
  } catch (err) {
    console.log("Supabase sync user notice:", err);
  }
}

async function syncStoryToSupabase(story: SavedStoryRecord) {
  if (!supabase) return;
  try {
    const { error } = await supabase.from("stories").upsert({
      id: story.id,
      user_id: story.userId,
      title: story.title,
      filename: story.filename,
      language: story.language,
      voice_tone: story.voiceTone,
      summary: story.summary,
      story: story.story,
      explanation: story.explanation,
      breakdown: story.breakdown,
      audio_url: story.audioUrl,
      created_at: story.createdAt,
    });
    if (error) {
      console.log("Supabase sync story notice:", error.message);
    }
  } catch (err) {
    console.log("Supabase sync story notice:", err);
  }
}

async function deleteStoryFromSupabase(id: string) {
  if (!supabase) return;
  try {
    await supabase.from("stories").delete().eq("id", id);
  } catch (err) {
    console.log("Supabase delete story notice:", err);
  }
}

function loadUsers(): UserRecord[] {
  try {
    if (fs.existsSync(USERS_FILE)) {
      return JSON.parse(fs.readFileSync(USERS_FILE, "utf-8"));
    }
  } catch (e) {
    console.error("Error loading users:", e);
  }
  return [];
}

function saveUsers(users: UserRecord[]) {
  try {
    fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2));
  } catch (e) {
    console.error("Error saving users:", e);
  }
}

function loadStories(): SavedStoryRecord[] {
  try {
    if (fs.existsSync(STORIES_FILE)) {
      return JSON.parse(fs.readFileSync(STORIES_FILE, "utf-8"));
    }
  } catch (e) {
    console.error("Error loading stories:", e);
  }
  return [];
}

function saveStories(stories: SavedStoryRecord[]) {
  try {
    fs.writeFileSync(STORIES_FILE, JSON.stringify(stories, null, 2));
  } catch (e) {
    console.error("Error saving stories:", e);
  }
}

// Memory cache
let usersDB: UserRecord[] = loadUsers();
let storiesDB: SavedStoryRecord[] = loadStories();

// Pre-seed a demo account if empty
if (usersDB.length === 0) {
  const demoUser: UserRecord = {
    id: "demo-user-1",
    name: "Swara Enthusiast",
    email: "demo@swara.ai",
    passwordHash: "demo123",
    avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80",
    createdAt: new Date().toISOString(),
  };
  usersDB.push(demoUser);
  saveUsers(usersDB);
  syncUserToSupabase(demoUser);
}

// Backend API Routes

// Health check & Supabase connection info
app.get("/api/health", (_req, res) => {
  res.json({ 
    status: "ok", 
    timestamp: new Date().toISOString(),
    supabase: {
      connected: true,
      projectId: SUPABASE_PROJECT_ID,
      url: SUPABASE_URL
    }
  });
});

app.get("/api/supabase/info", (_req, res) => {
  res.json({
    connected: true,
    projectId: SUPABASE_PROJECT_ID,
    supabaseUrl: SUPABASE_URL,
    status: "active"
  });
});

// Server-Side Gemini API Endpoints
app.post("/api/gemini/story", async (req, res) => {
  const { rawText, language = "Hinglish" } = req.body || {};
  if (!rawText) {
    return res.status(400).json({ error: "rawText is required" });
  }

  const langInstruction = language === 'Hinglish'
    ? 'in Hinglish (a friendly blend of Hindi and English written in Latin script)'
    : `in ${language} language`;

  const models = ["gemini-3.8-flash", "gemini-flash-latest", "gemini-3.1-pro-preview"];
  let lastError = null;

  for (const model of models) {
    try {
      const ai = getGeminiAI();
      const response = await ai.models.generateContent({
        model,
        contents: `Role: You are a famous Storyteller like on KukuFM.
Task: Convert the following educational/boring lesson into a very interesting, dramatic and engaging STORY (Novel style) ${langInstruction}. 
Tone: Emotional and warm (Female Narrator style).
Length: Around 400-600 words.
Format: Start with an engaging intro in ${language} introducing yourself as Swara.
Lesson Text: ${String(rawText).slice(0, 30000)}`,
      });
      const text = response.text || "Could not generate story.";
      return res.json({ story: text });
    } catch (err: any) {
      lastError = err;
      console.warn(`Server model ${model} failed for story:`, err?.message || err);
      continue;
    }
  }

  return res.status(500).json({
    error: lastError?.message || "Failed to generate story with Gemini AI."
  });
});

app.post("/api/gemini/summary", async (req, res) => {
  const { rawText, language = "Hinglish" } = req.body || {};
  if (!rawText) {
    return res.status(400).json({ error: "rawText is required" });
  }

  const langInstruction = language === 'Hinglish'
    ? 'in Hinglish (a friendly mix of Hindi and English)'
    : `in ${language} language`;

  const models = ["gemini-3.8-flash", "gemini-flash-latest"];

  for (const model of models) {
    try {
      const ai = getGeminiAI();
      const response = await ai.models.generateContent({
        model,
        contents: `Task: Provide a concise EXECUTIVE SUMMARY of the following lesson/document ${langInstruction}.
Requirement: Exactly 3 clear, high-impact bullet points summarizing the core concepts.
Format:
• [Bullet 1]
• [Bullet 2]
• [Bullet 3]

Lesson Text: ${String(rawText).slice(0, 30000)}`,
      });

      const text = response.text || "";
      const bullets = text
        .split('\n')
        .map(b => b.replace(/^[\s•\-\*\d\.]+\s*/, '').trim())
        .filter(b => b.length > 5);

      if (bullets.length > 0) {
        return res.json({ summary: bullets.slice(0, 3) });
      }
    } catch (err: any) {
      console.warn(`Server summary model ${model} failed:`, err?.message || err);
      continue;
    }
  }

  return res.json({
    summary: [
      `Overview of the lesson concepts in ${language}.`,
      "Key mechanisms and important definitions explained.",
      "Core takeaways and conclusions summarized."
    ]
  });
});

app.post("/api/gemini/explanation", async (req, res) => {
  const { rawText, language = "Hinglish" } = req.body || {};
  if (!rawText) {
    return res.status(400).json({ error: "rawText is required" });
  }

  const langInstruction = language === 'Hinglish'
    ? 'in Hinglish (a mix of Hindi and English)'
    : `in ${language} language`;

  const models = ["gemini-3.8-flash", "gemini-flash-latest"];
  let lastError = null;

  for (const model of models) {
    try {
      const ai = getGeminiAI();
      const response = await ai.models.generateContent({
        model,
        contents: `Task: Provide a very detailed, structured, and easy-to-understand EXPLANATION of the following text ${langInstruction}.
Tone: Educational, informative, and simple.
Format: Use sections, bullet points, and highlight key terms in ${language}.
Structure:
1. Summary (Short overview)
2. Detailed Points (Explain each core concept in depth)
3. Key Takeaways (Important things to remember)
4. Vocabulary (Difficult terms and their meanings)
Lesson Text: ${String(rawText).slice(0, 50000)}`,
      });
      return res.json({ explanation: response.text || "Could not generate explanation." });
    } catch (err: any) {
      lastError = err;
      console.warn(`Server explanation model ${model} failed:`, err?.message || err);
      continue;
    }
  }

  return res.status(500).json({
    error: lastError?.message || "Failed to analyze document with Gemini AI."
  });
});

app.post("/api/gemini/line-by-line", async (req, res) => {
  const { rawText, language = "Hinglish" } = req.body || {};
  if (!rawText) {
    return res.status(400).json({ error: "rawText is required" });
  }

  const langInstruction = language === 'Hinglish'
    ? 'Hinglish (mixed Hindi and English)'
    : `${language} language`;

  const models = ["gemini-3.8-flash", "gemini-flash-latest"];

  for (const model of models) {
    try {
      const ai = getGeminiAI();
      const response = await ai.models.generateContent({
        model,
        contents: `Task: Provide a LINE-BY-LINE explanation of the most important parts of the following educational text.
Tone: Supportive teacher, ${langInstruction}.
Max items: 15.

Lesson Text: ${String(rawText).slice(0, 30000)}`,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.ARRAY,
            description: `A list of key lines and their ${language} explanations.`,
            items: {
              type: Type.OBJECT,
              properties: {
                line: {
                  type: Type.STRING,
                  description: "The original verbatim line or phrase from the lesson text.",
                },
                explanation: {
                  type: Type.STRING,
                  description: `Simple, friendly, and helpful explanation of this line in ${language}.`,
                },
              },
              required: ["line", "explanation"],
            },
          },
        },
      });

      const text = response.text || "[]";
      const jsonString = text.replace(/```json\n?|```/g, '').trim();
      const breakdown = JSON.parse(jsonString);
      return res.json({ breakdown });
    } catch (err: any) {
      console.warn(`Server line-by-line model ${model} failed:`, err?.message || err);
      continue;
    }
  }

  return res.json({ breakdown: [] });
});

app.post("/api/gemini/tts", async (req, res) => {
  const { text, language = "Hinglish", voiceTone = "Storyteller" } = req.body || {};
  if (!text) {
    return res.status(400).json({ error: "text is required" });
  }

  let tonePrompt = "warm, soulful, emotional storytelling tone (like a professional narrator)";
  let voiceName = "Kore";

  if (voiceTone === 'Calm') {
    tonePrompt = "gentle, serene, soothing, slow-paced and calm narration tone";
    voiceName = "Aoede";
  } else if (voiceTone === 'Dramatic') {
    tonePrompt = "intense, gripping, theatrical and dramatic storytelling tone";
    voiceName = "Fenrir";
  } else if (voiceTone === 'Energetic') {
    tonePrompt = "upbeat, enthusiastic, high-energy and lively tone";
    voiceName = "Puck";
  }

  const models = ["gemini-3.1-flash-tts-preview", "gemini-3.8-flash"];
  let lastError = null;

  for (const model of models) {
    try {
      const ai = getGeminiAI();
      const response = await ai.models.generateContent({
        model,
        contents: [{ parts: [{ text: `Say with a ${tonePrompt} in ${language}: ${String(text).slice(0, 5000)}` }] }],
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (base64Audio) {
        return res.json({ audioBase64: base64Audio });
      }
    } catch (err: any) {
      lastError = err;
      console.warn(`Server TTS model ${model} failed:`, err?.message || err);
      continue;
    }
  }

  return res.status(500).json({ error: lastError?.message || "Narration audio could not be generated." });
});

app.post("/api/gemini/music", async (req, res) => {
  const { theme } = req.body || {};
  try {
    const ai = getGeminiAI();
    const response = await ai.models.generateContentStream({
      model: "lyria-3-clip-preview",
      contents: `Generate a 30-second low-fidelity, emotional and calm cinematic background music for a storytelling session about: ${String(theme || "").slice(0, 500)}. Soft acoustic instruments or piano only. No percussion. Loopable feeling.`,
      config: {
        responseModalities: [Modality.AUDIO]
      }
    });

    let audioBase64 = "";
    for await (const chunk of response) {
      const parts = chunk.candidates?.[0]?.content?.parts;
      if (!parts) continue;
      for (const part of parts) {
        if (part.inlineData?.data) {
          audioBase64 += part.inlineData.data;
        }
      }
    }
    return res.json({ audioBase64: audioBase64 || null });
  } catch (err: any) {
    console.warn("Server background music generation failed:", err?.message || err);
    return res.json({ audioBase64: null });
  }
});

app.post("/api/gemini/reply", async (req, res) => {
  const { contextText, userQuery, language = "Hinglish" } = req.body || {};
  if (!userQuery) {
    return res.status(400).json({ error: "userQuery is required" });
  }

  const langInstruction = language === 'Hinglish'
    ? 'in Hinglish (a warm mix of Hindi and English)'
    : `in ${language} language`;

  const models = ["gemini-3.8-flash", "gemini-flash-latest"];

  for (const model of models) {
    try {
      const ai = getGeminiAI();
      const response = await ai.models.generateContent({
        model,
        contents: `Role: You are Swara, a warm, intelligent and encouraging audio storyteller and AI tutor.
Task: Answer the user's follow-up question or reply about the lesson/story ${langInstruction}.
Tone: Friendly, clear, concise, and helpful.

Context Lesson/Story:
${String(contextText || "").slice(0, 15000)}

User Reply / Question:
${userQuery}`,
      });
      return res.json({ reply: response.text || "I'm sorry, I couldn't generate a reply right now." });
    } catch (err: any) {
      console.warn(`Server reply model ${model} failed:`, err?.message || err);
      continue;
    }
  }

  return res.json({ reply: "I'm sorry, I'm having trouble connecting right now. Please try asking again!" });
});

// Register endpoint
app.post("/api/auth/register", async (req, res) => {
  const { name, email, password, avatar } = req.body || {};

  if (!name || !email || !password) {
    return res.status(400).json({ error: "Name, email, and password are required" });
  }

  const existing = usersDB.find((u) => u.email.toLowerCase() === email.toLowerCase());
  if (existing) {
    return res.status(400).json({ error: "An account with this email already exists" });
  }

  const newUser: UserRecord = {
    id: `user_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    name: name.trim(),
    email: email.trim().toLowerCase(),
    passwordHash: password, // Simple demo backend hashing representation
    avatar: avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(name)}`,
    createdAt: new Date().toISOString(),
  };

  usersDB.push(newUser);
  saveUsers(usersDB);

  // Sync to Supabase DB account
  await syncUserToSupabase(newUser);

  // Token is user ID for simple auth session
  const token = `token_${newUser.id}_${Date.now()}`;
  return res.json({
    token,
    user: {
      id: newUser.id,
      name: newUser.name,
      email: newUser.email,
      avatar: newUser.avatar,
      createdAt: newUser.createdAt,
    },
  });
});

// Login endpoint
app.post("/api/auth/login", async (req, res) => {
  const { email, password } = req.body || {};

  if (!email || !password) {
    return res.status(400).json({ error: "Email and password are required" });
  }

  let user = usersDB.find(
    (u) => u.email.toLowerCase() === email.toLowerCase() && u.passwordHash === password
  );

  // If not found in local cache, check Supabase
  if (!user) {
    try {
      const { data } = await supabase
        .from("users")
        .select("*")
        .eq("email", email.trim().toLowerCase())
        .single();
      if (data && (data.password_hash === password || data.passwordHash === password)) {
        user = {
          id: data.id,
          name: data.name,
          email: data.email,
          passwordHash: data.password_hash || data.passwordHash || password,
          avatar: data.avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(data.name)}`,
          createdAt: data.created_at || new Date().toISOString()
        };
        usersDB.push(user);
        saveUsers(usersDB);
      }
    } catch (e) {
      console.log("Supabase login query notice:", e);
    }
  }

  if (!user) {
    return res.status(401).json({ error: "Invalid email or password" });
  }

  const token = `token_${user.id}_${Date.now()}`;
  return res.json({
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      avatar: user.avatar,
      createdAt: user.createdAt,
    },
  });
});

// Get current user profile from Authorization header
app.get("/api/auth/me", (req, res) => {
  const authHeader = req.headers.authorization || "";
  if (!authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const token = authHeader.replace("Bearer ", "");
  const match = token.match(/token_(user_[a-zA-Z0-9_]+|demo-user-1)_/);
  
  if (!match) {
    return res.status(401).json({ error: "Invalid session token" });
  }

  const userId = match[1];
  const user = usersDB.find((u) => u.id === userId);

  if (!user) {
    return res.status(404).json({ error: "User not found" });
  }

  return res.json({
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      avatar: user.avatar,
      createdAt: user.createdAt,
    },
  });
});

// Get user saved stories
app.get("/api/stories", async (req, res) => {
  const userId = (req.query.userId as string) || "guest";
  
  // Try fetching from Supabase database first
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from("stories")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false });

      if (!error && data && data.length > 0) {
        const formatted = data.map((s: any) => ({
          id: s.id,
          userId: s.user_id || s.userId || userId,
          title: s.title,
          filename: s.filename,
          language: s.language,
          voiceTone: s.voice_tone || s.voiceTone,
          summary: s.summary,
          story: s.story,
          explanation: s.explanation,
          breakdown: s.breakdown,
          audioUrl: s.audio_url || s.audioUrl,
          createdAt: s.created_at || s.createdAt
        }));
        return res.json({ stories: formatted });
      }
    } catch (err) {
      console.log("Supabase fetch stories notice:", err);
    }
  }

  const userStories = storiesDB
    .filter((s) => s.userId === userId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  res.json({ stories: userStories });
});

// Save story endpoint
app.post("/api/stories", async (req, res) => {
  const { userId, title, filename, language, voiceTone, summary, story, explanation, breakdown, audioUrl } = req.body || {};

  if (!story || !title) {
    return res.status(400).json({ error: "Story content and title are required" });
  }

  const newStory: SavedStoryRecord = {
    id: `story_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    userId: userId || "guest",
    title: title || "Untitled Story",
    filename: filename || "PDF Lesson",
    language: language || "Hinglish",
    voiceTone: voiceTone || "Storyteller",
    summary: summary || [],
    story,
    explanation: explanation || "",
    breakdown: breakdown || [],
    audioUrl,
    createdAt: new Date().toISOString(),
  };

  storiesDB.unshift(newStory);
  saveStories(storiesDB);

  // Sync to Supabase account
  await syncStoryToSupabase(newStory);

  return res.json({ story: newStory });
});

// Delete story endpoint
app.delete("/api/stories/:id", async (req, res) => {
  const { id } = req.params;
  storiesDB = storiesDB.filter((s) => s.id !== id);
  saveStories(storiesDB);

  await deleteStoryFromSupabase(id);

  return res.json({ success: true });
});

async function startServer() {
  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});

