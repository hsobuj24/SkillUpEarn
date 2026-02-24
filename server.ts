import express from "express";
import { createServer as createViteServer } from "vite";
import cookieParser from "cookie-parser";
import db from "./src/db.ts";
import { GoogleGenAI, Type } from "@google/genai";

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());
  app.use(cookieParser());

  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

  // Middleware to get or create user by fingerprint
  app.use(async (req, res, next) => {
    const fingerprint = req.headers['x-fingerprint'] as string;
    if (fingerprint) {
      let user = db.prepare('SELECT * FROM users WHERE fingerprint = ?').get(fingerprint) as any;
      if (!user) {
        const info = db.prepare('INSERT INTO users (fingerprint) VALUES (?)').run(fingerprint);
        user = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
      }
      (req as any).user = user;
    }
    next();
  });

  // API Routes
  app.get("/api/user", (req, res) => {
    if (!(req as any).user) return res.status(401).json({ error: "Fingerprint required" });
    res.json((req as any).user);
  });

  app.get("/api/links/active", (req, res) => {
    // Logic for rotation:
    // 1. Check if any link is currently 'active' and has < 200 batch clicks
    // 2. If not, find a 'pending' or 'cooldown' (if cooldown expired) link and make it active
    
    const now = new Date().toISOString();
    
    // Update cooldowns
    db.prepare("UPDATE links SET status = 'pending', cooldown_until = NULL WHERE status = 'cooldown' AND cooldown_until <= ?").run(now);

    // Find active link
    let activeLink = db.prepare("SELECT * FROM links WHERE status = 'active' AND expires_at > ?").get(now) as any;

    if (activeLink && activeLink.current_batch_clicks >= 200) {
      const cooldownUntil = new Date(Date.now() + 20 * 60 * 1000).toISOString();
      db.prepare("UPDATE links SET status = 'cooldown', cooldown_until = ?, current_batch_clicks = 0 WHERE id = ?").run(cooldownUntil, activeLink.id);
      activeLink = null;
    }

    if (!activeLink) {
      activeLink = db.prepare("SELECT * FROM links WHERE status = 'pending' AND expires_at > ? ORDER BY created_at ASC LIMIT 1").get(now) as any;
      if (activeLink) {
        db.prepare("UPDATE links SET status = 'active' WHERE id = ?").run(activeLink.id);
      }
    }

    res.json(activeLink || null);
  });

  app.post("/api/links/submit", async (req, res) => {
    const { url, title, image } = req.body;
    const user = (req as any).user;
    if (!user) return res.status(401).json({ error: "Unauthorized" });

    const expiresAt = new Date(Date.now() + 20 * 60 * 60 * 1000).toISOString();
    const info = db.prepare('INSERT INTO links (user_id, fb_url, title, image, expires_at) VALUES (?, ?, ?, ?, ?)').run(user.id, url, title, image, expiresAt);
    
    res.json({ id: info.lastInsertRowid });
  });

  app.post("/api/clicks/start", (req, res) => {
    const { linkId } = req.body;
    const user = (req as any).user;
    if (!user) return res.status(401).json({ error: "Unauthorized" });

    const info = db.prepare('INSERT INTO clicks (user_id, link_id, fingerprint) VALUES (?, ?, ?)').run(user.id, linkId, user.fingerprint);
    res.json({ clickId: info.lastInsertRowid });
  });

  app.post("/api/clicks/verify", (req, res) => {
    const { clickId } = req.body;
    const user = (req as any).user;
    if (!user) return res.status(401).json({ error: "Unauthorized" });

    const click = db.prepare('SELECT * FROM clicks WHERE id = ? AND user_id = ?').get(clickId, user.id) as any;
    if (!click) return res.status(404).json({ error: "Click not found" });

    const startTime = new Date(click.started_at).getTime();
    const duration = (Date.now() - startTime) / 1000;

    if (duration < 30) {
      return res.status(400).json({ error: "Too fast! Stay longer on the page." });
    }

    db.prepare("UPDATE clicks SET status = 'verified', completed_at = ? WHERE id = ?").run(new Date().toISOString(), clickId);
    db.prepare("UPDATE links SET total_clicks = total_clicks + 1, current_batch_clicks = current_batch_clicks + 1 WHERE id = ?").run(click.link_id);
    db.prepare("UPDATE users SET points = points + 10 WHERE id = ?").run(user.id);

    // Check if link finished
    const link = db.prepare('SELECT * FROM links WHERE id = ?').get(click.link_id) as any;
    if (link.total_clicks >= link.max_clicks) {
      db.prepare("UPDATE links SET status = 'completed' WHERE id = ?").run(link.id);
    }

    res.json({ success: true, points: 10 });
  });

  app.get("/api/ai/comments", async (req, res) => {
    const { topic } = req.query;
    try {
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: `Generate 5 diverse, natural-sounding Facebook comments about: ${topic}. Keep them short and positive. Return as a JSON array of strings.`,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.ARRAY,
            items: { type: Type.STRING }
          }
        }
      });
      res.json(JSON.parse(response.text));
    } catch (error) {
      res.status(500).json({ error: "AI failed" });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static("dist"));
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
