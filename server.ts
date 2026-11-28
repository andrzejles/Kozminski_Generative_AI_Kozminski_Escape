import "dotenv/config";
import express from "express";
import type { Request, Response } from "express";
import path from "path";
import { fileURLToPath } from "url";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const VALID_WEATHERS = ["rain", "sunny", "snow", "night", "cloudy"] as const;
type WeatherType = (typeof VALID_WEATHERS)[number];

interface LiveWarsawWeather {
  temperature: number;
  weatherCode: number;
  isDay: number;
  cloudCover: number;
  precipitation: number;
  snowfall: number;
}

interface WeatherDecisionPayload {
  weather: WeatherType;
  title: string;
  description: string;
  professorQuote: string;
  intensity: number;
}

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("MISSING_GEMINI_API_KEY");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

async function fetchWarsawWeather(): Promise<LiveWarsawWeather | null> {
  try {
    // Dokładne współrzędne Akademii Leona Koźmińskiego (ul. Jagiellońska 57/59, Warszawa)
    const url =
      "https://api.open-meteo.com/v1/forecast?latitude=52.2667&longitude=21.0236&current=temperature_2m,weather_code,is_day,cloud_cover,precipitation,snowfall&timezone=Europe%2FWarsaw";
    const resp = await fetch(url, { signal: AbortSignal.timeout(2500) });
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      current?: {
        temperature_2m?: number;
        weather_code?: number;
        is_day?: number;
        cloud_cover?: number;
        precipitation?: number;
        snowfall?: number;
      };
    };
    const c = data.current;
    if (!c) return null;
    return {
      temperature: typeof c.temperature_2m === "number" ? c.temperature_2m : 10,
      weatherCode: typeof c.weather_code === "number" ? c.weather_code : 3,
      isDay: typeof c.is_day === "number" ? c.is_day : 1,
      cloudCover: typeof c.cloud_cover === "number" ? c.cloud_cover : 50,
      precipitation: typeof c.precipitation === "number" ? c.precipitation : 0,
      snowfall: typeof c.snowfall === "number" ? c.snowfall : 0,
    };
  } catch {
    return null;
  }
}

function getWarsawLocalTimeString(): string {
  try {
    return new Intl.DateTimeFormat("pl-PL", {
      timeZone: "Europe/Warsaw",
      weekday: "long",
      day: "numeric",
      month: "long",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date());
  } catch {
    return new Date().toISOString();
  }
}

async function callGeminiWithRetry<T>(fn: () => Promise<T>, maxAttempts = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const status =
        typeof err === "object" && err !== null && "status" in err
          ? Number((err as { status?: unknown }).status)
          : 0;
      const retryable = status === 0 || status >= 500;
      if (!retryable || attempt === maxAttempts) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 450 * attempt));
    }
  }
  throw lastError;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "64kb" }));

  // Endpoint decyzyjny Gemini dla dynamicznej aury kampusu ALK
  app.post("/api/weather/decide", async (req: Request, res: Response) => {
    try {
      const ai = createGeminiClient();

      const body = (req.body ?? {}) as Record<string, unknown>;
      const rawCue = typeof body.userCue === "string" ? body.userCue.trim().slice(0, 240) : "";
      const mode =
        body.mode === "live" || body.mode === "dynamic" || body.mode === "custom"
          ? body.mode
          : rawCue
            ? "custom"
            : "live";
      const ectsCollected =
        typeof body.ectsCollected === "number" && Number.isFinite(body.ectsCollected)
          ? Math.max(0, Math.min(30, Math.floor(body.ectsCollected)))
          : 0;
      const currentZone =
        typeof body.currentZone === "string"
          ? body.currentZone.trim().slice(0, 80)
          : "Zielone Patio ALK";
      const previousWeather =
        typeof body.previousWeather === "string" &&
        (VALID_WEATHERS as readonly string[]).includes(body.previousWeather)
          ? body.previousWeather
          : "";

      const warsawTime = getWarsawLocalTimeString();
      const liveWarsaw = mode === "live" ? await fetchWarsawWeather() : null;

      let contextInstruction = "";
      if (mode === "custom" && rawCue) {
        contextInstruction = `Gracz wpisał opis aury lub scenariusza na kampusie ALK: "${rawCue}". Na podstawie tego opisu wybierz najlepiej pasujący stan pogody z 5 dozwolonych: rain, sunny, snow, night, cloudy.`;
      } else if (mode === "live") {
        if (liveWarsaw) {
          contextInstruction = `Aktualne dane pogodowe dla kampusu Akademii Leona Koźmińskiego w Warszawie (ul. Jagiellońska 57/59), czas lokalny: ${warsawTime}. Temperatura: ${liveWarsaw.temperature}°C, kod WMO: ${liveWarsaw.weatherCode}, dzień(1)/noc(0): ${liveWarsaw.isDay}, zachmurzenie: ${liveWarsaw.cloudCover}%, opady: ${liveWarsaw.precipitation} mm, opady śniegu: ${liveWarsaw.snowfall} cm. Dopasuj stan gry do tych rzeczywistych warunków (np. snowfall>0 -> snow, precipitation>0 lub deszczowy kod WMO -> rain, isDay===0 -> night, niskie zachmurzenie w dzień -> sunny, inaczej cloudy).`;
        } else {
          contextInstruction = `Czas lokalny w Warszawie (kampus ALK): ${warsawTime}. Brak odczytu ze stacji meteo — na podstawie pory dnia, miesiąca i klimatu sesji na ALK wybierz realistyczny stan pogody spośród: rain, sunny, snow, night, cloudy.`;
        }
      } else {
        contextInstruction = `Tryb dynamicznej zmiany pogody przez Mistrza Gry na kampusie ALK (Warszawa, czas: ${warsawTime}). Student zebrał dotąd ${ectsCollected}/30 ECTS i znajduje się w strefie: ${currentZone}. Poprzednia pogoda to: "${previousWeather || "brak"}". Wybierz NOWY, inny niż poprzedni stan spośród [rain, sunny, snow, night, cloudy], który ciekawie odmieni rozgrywkę.`;
      }

      const systemInstruction = [
        "Jesteś silnikiem atmosferycznym gry 2D 'Kozminski Escape: Polowanie na ECTS' osadzonej na kampusie Akademii Leona Koźmińskiego (ALK) w Warszawie (Budynek D, Budynek A, Budynek C Biblioteka, Zielone Patio ALK, Bistro).",
        "Musisz podjąć decyzję wybierając dokładnie jeden z pięciu trybów pogody:",
        "- rain: Deszczowa szaruga, śliska posadzka na Patio ALK (zmniejszone tarcie), narzekający profesor.",
        "- sunny: Złociste promienie słońca, pewny chód studenta i łagodniejszy egzaminator.",
        "- snow: Prószący śnieg i zimowe zaspy wokół Budynku D.",
        "- night: Nocne zakuwanie w bibliotece pod osłoną gwiazd.",
        "- cloudy: Umiarkowana aura i standardowe warunki na kampusie.",
        "Odpowiadaj wyłącznie zwięzłym, poprawnym obiektem JSON po polsku, w żartobliwym akademickim klimacie ALK.",
      ].join("\n");

      const response = await callGeminiWithRetry(() =>
        ai.models.generateContent({
          model: "gemini-3.1-flash-lite",
          contents: contextInstruction,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                weather: {
                  type: Type.STRING,
                  enum: ["rain", "sunny", "snow", "night", "cloudy"],
                  description: "Wybrany stan pogody/pory dnia na kampusie ALK.",
                },
                title: {
                  type: Type.STRING,
                  description: "Krótki, klimatyczny tytuł aury po polsku (max 5 słów).",
                },
                description: {
                  type: Type.STRING,
                  description:
                    "Jedno krótkie zdanie opisujące atmosferę na kampusie ALK (max 110 znaków).",
                },
                professorQuote: {
                  type: Type.STRING,
                  description:
                    "Krótka, zabawna wypowiedź Prof. Egzaminatora dopasowana do pogody (w cudzysłowie „...”).",
                },
                intensity: {
                  type: Type.NUMBER,
                  description: "Intensywność efektu pogodowego z przedziału 0.6 do 1.0.",
                },
              },
              required: ["weather", "title", "description", "professorQuote", "intensity"],
            },
          },
        })
      );

      const rawText = (response.text ?? "").trim();
      if (!rawText) {
        return res.status(502).json({
          error: "Gemini zwróciło pustą odpowiedź. Spróbuj ponownie.",
        });
      }

      const parsed = JSON.parse(rawText) as Partial<WeatherDecisionPayload>;
      const weather = parsed.weather;
      if (!weather || !(VALID_WEATHERS as readonly string[]).includes(weather)) {
        return res.status(502).json({
          error: "Gemini zwróciło nieprawidłowy typ pogody. Spróbuj ponownie.",
        });
      }

      const intensity =
        typeof parsed.intensity === "number" && Number.isFinite(parsed.intensity)
          ? Math.max(0.6, Math.min(1.0, parsed.intensity))
          : 0.85;

      return res.json({
        weather,
        title: typeof parsed.title === "string" && parsed.title.trim() ? parsed.title.trim() : weather,
        description:
          typeof parsed.description === "string" && parsed.description.trim()
            ? parsed.description.trim()
            : "",
        professorQuote:
          typeof parsed.professorQuote === "string" && parsed.professorQuote.trim()
            ? parsed.professorQuote.trim()
            : "",
        intensity,
        source: mode === "live" && liveWarsaw ? "live-warsaw" : mode === "custom" ? "custom-cue" : "campus-gm",
        liveWarsaw,
      });
    } catch (err: unknown) {
      if (err instanceof Error && err.message === "MISSING_GEMINI_API_KEY") {
        return res.status(500).json({
          error:
            "Brak skonfigurowanego klucza GEMINI_API_KEY na serwerze. Ustaw klucz w panelu Settings > Secrets.",
        });
      }

      const status =
        typeof err === "object" && err !== null && "status" in err
          ? Number((err as { status?: unknown }).status)
          : 500;
      const errMsg = err instanceof Error ? err.message : "Nieznany błąd Gemini API";

      if (status === 400 || status === 403 || errMsg.includes("API_KEY_INVALID") || errMsg.includes("PERMISSION_DENIED")) {
        return res.status(status >= 400 && status < 500 ? status : 403).json({
          error: "Nieprawidłowy lub odrzucony klucz Gemini API. Sprawdź klucz w Settings > Secrets.",
        });
      }
      if (status === 429 || errMsg.includes("RESOURCE_EXHAUSTED")) {
        return res.status(429).json({
          error: "Przekroczono limit zapytań Gemini API. Spróbuj ponownie za chwilę.",
        });
      }

      console.error("[/api/weather/decide] Error:", err);
      return res.status(500).json({
        error: `Nie udało się pobrać decyzji pogodowej z Gemini: ${errMsg}`,
      });
    }
  });

  // Serwowanie frontendu (Vite middleware w dev, dist + zasoby gry w prod)
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use("/css", express.static(path.resolve(__dirname, "css")));
    app.use("/js", express.static(path.resolve(__dirname, "js")));
    app.use("/data", express.static(path.resolve(__dirname, "data")));
    app.use(express.static(distDir));
    app.get("*", (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[Kozminski Escape] Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
