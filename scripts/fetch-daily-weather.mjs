/**
 * Skrypt GitHub Actions: pobiera aktualną pogodę nad kampusem ALK w Warszawie
 * i pyta model Gemini (gemini-3.1-flash-lite) o decyzję atmosferyczną dla gry.
 * Zapisuje wynik do pliku data/weather.json używanego przez GitHub Pages.
 */

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const OUTPUT_PATH = path.resolve(__dirname, "..", "data", "weather.json");

const MODEL_NAME = "gemini-3.1-flash-lite";
const VALID_WEATHERS = ["rain", "sunny", "snow", "night", "cloudy"];

async function fetchWarsawWeather() {
  // Dokładne współrzędne Akademii Leona Koźmińskiego (ul. Jagiellońska 57/59, Warszawa)
  const url =
    "https://api.open-meteo.com/v1/forecast?latitude=52.2667&longitude=21.0236&current=temperature_2m,weather_code,is_day,cloud_cover,precipitation,snowfall&timezone=Europe%2FWarsaw";

  const resp = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!resp.ok) {
    throw new Error(`Open-Meteo HTTP ${resp.status}`);
  }
  const data = await resp.json();
  const c = data?.current;
  if (!c) {
    throw new Error("Brak obiektu current w odpowiedzi Open-Meteo");
  }

  return {
    temperature: typeof c.temperature_2m === "number" ? c.temperature_2m : 10,
    weatherCode: typeof c.weather_code === "number" ? c.weather_code : 3,
    isDay: typeof c.is_day === "number" ? c.is_day : 1,
    cloudCover: typeof c.cloud_cover === "number" ? c.cloud_cover : 50,
    precipitation: typeof c.precipitation === "number" ? c.precipitation : 0,
    snowfall: typeof c.snowfall === "number" ? c.snowfall : 0,
  };
}

function getWarsawTimestamp() {
  return new Intl.DateTimeFormat("pl-PL", {
    timeZone: "Europe/Warsaw",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date());
}

async function main() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error(
      "[BŁĄD] Brak zmiennej środowiskowej GEMINI_API_KEY. Dodaj sekret GEMINI_API_KEY w GitHub Settings -> Secrets and variables -> Actions."
    );
    process.exit(1);
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });

  let liveWarsaw = null;
  try {
    liveWarsaw = await fetchWarsawWeather();
    console.log("[Weather] Pobrano dane meteo z Warszawy (ALK):", liveWarsaw);
  } catch (err) {
    console.warn("[Weather] Nie udało się pobrać Open-Meteo, używam czasu lokalnego:", err.message);
  }

  const warsawTime = getWarsawTimestamp();
  const prompt = liveWarsaw
    ? `Aktualne dane pogodowe dla kampusu Akademii Leona Koźmińskiego w Warszawie (ul. Jagiellońska 57/59), czas lokalny: ${warsawTime}. Temperatura: ${liveWarsaw.temperature}°C, kod WMO: ${liveWarsaw.weatherCode}, dzień(1)/noc(0): ${liveWarsaw.isDay}, zachmurzenie: ${liveWarsaw.cloudCover}%, opady deszczu: ${liveWarsaw.precipitation} mm, opady śniegu: ${liveWarsaw.snowfall} cm. Wybierz jeden z pięciu stanów gry pasujący do tych warunków: rain, sunny, snow, night lub cloudy.`
    : `Czas lokalny na kampusie Akademii Leona Koźmińskiego w Warszawie: ${warsawTime}. Na podstawie pory roku i dnia wybierz realistyczny stan pogody spośród: rain, sunny, snow, night, cloudy.`;

  const systemInstruction = [
    "Jesteś silnikiem atmosferycznym gry 2D 'Kozminski Escape: Polowanie na ECTS' osadzonej na kampusie Akademii Leona Koźmińskiego (ALK) w Warszawie.",
    "Wybierz dokładnie jeden z pięciu stanów pogody:",
    "- rain: Deszczowa szaruga, śliska posadzka na Patio ALK (zmniejszone tarcie), narzekający profesor.",
    "- sunny: Złociste promienie słońca, pewny chód studenta i łagodniejszy egzaminator.",
    "- snow: Prószący śnieg i zimowe zaspy wokół Budynku D.",
    "- night: Nocne zakuwanie w bibliotece pod osłoną gwiazd.",
    "- cloudy: Umiarkowana aura i standardowe warunki na kampusie.",
    "Zwróć wyłącznie poprawny JSON po polsku w żartobliwym klimacie akademickim ALK.",
  ].join("\n");

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: prompt,
    config: {
      systemInstruction,
      thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          weather: {
            type: Type.STRING,
            enum: VALID_WEATHERS,
            description: "Wybrany stan pogody na kampusie ALK.",
          },
          title: {
            type: Type.STRING,
            description: "Krótki, klimatyczny tytuł aury po polsku (max 5 słów).",
          },
          description: {
            type: Type.STRING,
            description: "Jedno zwięzłe zdanie opisujące pogodę na kampusie ALK (max 110 znaków).",
          },
          professorQuote: {
            type: Type.STRING,
            description: "Krótka, zabawna kwestia Prof. Egzaminatora dopasowana do pogody (w cudzysłowie „...”).",
          },
          intensity: {
            type: Type.NUMBER,
            description: "Intensywność efektu pogodowego z przedziału 0.6 do 1.0.",
          },
        },
        required: ["weather", "title", "description", "professorQuote", "intensity"],
      },
    },
  });

  const rawText = (response.text ?? "").trim();
  if (!rawText) {
    throw new Error("Gemini zwróciło pustą odpowiedź.");
  }

  const parsed = JSON.parse(rawText);
  if (!VALID_WEATHERS.includes(parsed.weather)) {
    throw new Error(`Nieprawidłowy typ pogody z Gemini: ${parsed.weather}`);
  }

  const intensity =
    typeof parsed.intensity === "number" && Number.isFinite(parsed.intensity)
      ? Math.max(0.6, Math.min(1.0, parsed.intensity))
      : 0.85;

  const output = {
    weather: parsed.weather,
    title: String(parsed.title || "").trim() || parsed.weather,
    description: String(parsed.description || "").trim(),
    professorQuote: String(parsed.professorQuote || "").trim(),
    intensity,
    model: MODEL_NAME,
    source: "github-actions-daily",
    updatedAt: new Date().toISOString(),
    updatedAtWarsaw: warsawTime,
    liveWarsaw,
  };

  await fs.mkdir(path.dirname(OUTPUT_PATH), { recursive: true });
  await fs.writeFile(OUTPUT_PATH, `${JSON.stringify(output, null, 2)}\n`, "utf8");
  console.log("[Weather] Zapisano decyzję Gemini do data/weather.json:", output);
}

main().catch((err) => {
  console.error("[BŁĄD] Nie udało się zaktualizować pogody:", err);
  process.exit(1);
});
