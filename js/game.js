/**
 * KOZMINSKI ESCAPE: POLOWANIE NA ECTS
 * Główny silnik gry (js/game.js)
 * Akademia Leona Koźmińskiego (ALK) w Warszawie
 * Zawiera system dynamicznej pogody i mechaniki kampusu sterowanej przez Gemini
 */

(function () {
  'use strict';

  // --- Elementy DOM ---
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');

  // Offscreen canvas dla maski nocnej (wydajne renderowanie 60 FPS)
  const nightMaskCanvas = document.createElement('canvas');
  nightMaskCanvas.width = canvas.width;
  nightMaskCanvas.height = canvas.height;
  const nightMaskCtx = nightMaskCanvas.getContext('2d');

  // HUD
  const ectsCounterEl = document.getElementById('ects-counter');
  const ectsProgressBarEl = document.getElementById('ects-progress-bar');
  const staminaBarEl = document.getElementById('stamina-bar');
  const staminaStatusEl = document.getElementById('stamina-status-text');
  const campusStatusEl = document.getElementById('campus-status');
  const audioToggleBtn = document.getElementById('btn-audio-toggle');
  const audioIconEl = document.getElementById('audio-icon');
  const pauseToggleBtn = document.getElementById('btn-pause-toggle');
  const pauseIconEl = document.getElementById('pause-icon');

  // Pasek dynamicznej aury Gemini
  const weatherPanelEl = document.getElementById('weather-panel');
  const weatherIconEl = document.getElementById('weather-icon');
  const weatherModeLabelEl = document.getElementById('weather-mode-label');
  const weatherTitleEl = document.getElementById('weather-title');
  const weatherEffectTagEl = document.getElementById('weather-effect-tag');
  const weatherDescEl = document.getElementById('weather-description');
  const weatherFormEl = document.getElementById('weather-gemini-form');
  const weatherCueInputEl = document.getElementById('weather-cue-input');
  const btnGeminiWeather = document.getElementById('btn-gemini-weather');
  const btnGeminiWeatherLabel = document.getElementById('btn-gemini-weather-label');
  const btnWarsawLive = document.getElementById('btn-warsaw-live');
  const weatherErrorEl = document.getElementById('weather-error');

  // Dymek profesora
  const speechBubbleEl = document.getElementById('speech-bubble');
  const professorQuoteEl = document.getElementById('professor-quote');

  // Wskaźnik bonusu
  const buffIndicatorEl = document.getElementById('active-buff-indicator');
  const buffIconEl = document.getElementById('buff-icon');
  const buffNameEl = document.getElementById('buff-name');
  const buffTimerEl = document.getElementById('buff-timer');

  // Modale
  const startModal = document.getElementById('start-modal');
  const gameOverModal = document.getElementById('game-over-modal');
  const victoryModal = document.getElementById('victory-modal');

  // Przyciski modali
  const btnStartGame = document.getElementById('btn-start-game');
  const btnRestartGame = document.getElementById('btn-restart-game');
  const btnVictoryRestart = document.getElementById('btn-victory-restart');

  // Statystyki końcowe
  const failEctsEl = document.getElementById('fail-ects-score');
  const failTimeEl = document.getElementById('fail-time-score');
  const failCoffeesEl = document.getElementById('fail-coffees-score');
  const victoryEctsEl = document.getElementById('victory-ects-score');
  const victoryTimeEl = document.getElementById('victory-time-score');

  // Przyciski dotykowe (#mobile-controls)
  const btnUp = document.getElementById('btn-up');
  const btnDown = document.getElementById('btn-down');
  const btnLeft = document.getElementById('btn-left');
  const btnRight = document.getElementById('btn-right');
  const btnSprint = document.getElementById('btn-sprint');

  // Przycisk Artylerii (odrzut profesora do kąta mapy)
  const btnArtillery = document.getElementById('btn-artillery');
  const artilleryStatusBadge = document.getElementById('artillery-status-badge');
  const btnMobileArtillery = document.getElementById('btn-mobile-artillery');

  let artilleryCooldown = 0;
  const ARTILLERY_COOLDOWN_TIME = 10.0;
  let screenShakeDuration = 0;
  let blastParticles = [];

  // --- Stan Rozgrywki ---
  const TARGET_ECTS = 30;
  let gameState = 'START'; // 'START', 'PLAYING', 'PAUSED', 'GAMEOVER', 'VICTORY'
  let ectsCollected = 0;
  let coffeesDrunk = 0;
  let startTime = 0;
  let elapsedTime = 0;
  let lastFrameTime = performance.now();

  // Sterowanie
  const keys = {
    up: false,
    down: false,
    left: false,
    right: false,
    sprint: false
  };

  // --- Konfiguracja 5 stanów pogodowych (Decyzja Gemini) ---
  const WEATHER_CONFIG = {
    rain: {
      icon: '🌧️',
      label: 'DESZCZ',
      effectChip: 'Śliskie Patio · -tarcie',
      defaultTitle: 'Deszczowa szaruga nad ALK',
      defaultDesc: 'Śliska posadzka na Patio ALK (zmniejszone tarcie), padające krople i narzekający profesor.',
      playerSpeedMult: 1.0,
      staminaRegenMult: 1.0,
      professorSpeedMult: 1.04,
      professorDetectRadius: 265,
      quoteInterval: 6.4,
      quotes: [
        "„Co za ulewa! Przemokła mi czerwona teczka z poprawkami, a pan się ślizga po Patio!”",
        "„Panie Kowalski! W taką szarugę biegać bez parasola po Zielonym Patio?! Natychmiast do sali!”",
        "„Buty przemoczone, protokoły wilgotne, a indeks nadal pusty! Skandal!”",
        "„Uwaga, na Patio ALK jest ślisko jak na wykładzie z pochodnych finansowych!”",
        "„Przez ten deszcz spóźniłem się z katedry! Zaraz wpiszę panu poprawkę na wrzesień!”"
      ]
    },
    sunny: {
      icon: '☀️',
      label: 'SŁOŃCE',
      effectChip: 'Pewny chód · Łagodny Prof.',
      defaultTitle: 'Złociste promienie nad ALK',
      defaultDesc: 'Złociste promienie słońca, pewny chód studenta (+10%) i łagodniejszy egzaminator.',
      playerSpeedMult: 1.1,
      staminaRegenMult: 1.22,
      professorSpeedMult: 0.82,
      professorDetectRadius: 205,
      quoteInterval: 9.6,
      quotes: [
        "„Piękne słońce dziś nad Jagiellońską... może dam panu jeszcze chwilę na ten esej!”",
        "„Złota pogoda na Patio ALK! Nawet egzamin z Mikroekonomii wydaje się dziś łagodniejszy.”",
        "„Panie kolego, widzę pewny krok studenta! Jeszcze kilka ECTS i będzie wpis!”",
        "„W takie słońce nie chce się biegać z czerwoną teczką... ale regulamin to regulamin!”",
        "„Korzystajcie ze słońca przed sesją — w cieniu Auli Głównej czekają protokoły!”"
      ]
    },
    snow: {
      icon: '❄️',
      label: 'ŚNIEG',
      effectChip: 'Zaspy wokół Bud. D',
      defaultTitle: 'Zimowa zamieć w ALK',
      defaultDesc: 'Prószący śnieg i zimowe zaspy wokół Budynku D spowalniające przejście.',
      playerSpeedMult: 0.97,
      staminaRegenMult: 0.95,
      professorSpeedMult: 0.95,
      professorDetectRadius: 245,
      quoteInterval: 8.0,
      quotes: [
        "„Zaspy wokół Budynku D po kolana! Sesja zimowa nie bierze jeńców!”",
        "„Śnieg zasypał wejście do Katedry Finansów, ale moje kolokwium się odbędzie!”",
        "„Panie Kowalski, w tych zaspach przy Budynku D daleko pan nie ucieknie!”",
        "„Mróz szczypie w indeks! Niech pan nie grzęźnie w śniegu przed Salą D-101!”",
        "„Kto nie odśnieżył ścieżki pod Budynkiem D?! Proszę się natychmiast zatrzymać!”"
      ]
    },
    night: {
      icon: '🌙',
      label: 'NOC',
      effectChip: 'Biblioteka +stamina · Gwiazdy',
      defaultTitle: 'Nocne zakuwanie w Bibliotece',
      defaultDesc: 'Nocne zakuwanie w Budynku C pod osłoną gwiazd. Mniejszy zasięg wzroku egzaminatora.',
      playerSpeedMult: 1.0,
      staminaRegenMult: 1.0,
      professorSpeedMult: 0.94,
      professorDetectRadius: 215,
      quoteInterval: 8.2,
      quotes: [
        "„Jest po północy! Kto jeszcze zakuwa w Bibliotece Budynku C pod gwiazdami?!”",
        "„Panie Kowalski, w świetle nocnych lampek widzę pańskie notatki z makroekonomii!”",
        "„Nocna sesja w bibliotece nie zwalnia z oddania pracy na czas!”",
        "„Gwiazdy nad Patio ALK, a pan nadal poluje na brakujące ECTS po zmroku?!”",
        "„Ochrona miała zamknąć kampus, ale egzaminator dyżuruje całą noc!”"
      ]
    },
    cloudy: {
      icon: '☁️',
      label: 'ZACHMURZENIE',
      effectChip: 'Standardowe warunki',
      defaultTitle: 'Umiarkowana aura kampusu',
      defaultDesc: 'Umiarkowana aura i standardowe warunki na kampusie Akademii Leona Koźmińskiego.',
      playerSpeedMult: 1.0,
      staminaRegenMult: 1.0,
      professorSpeedMult: 1.0,
      professorDetectRadius: 260,
      quoteInterval: 8.5,
      quotes: [
        "„Panie Kowalski! Termin oddania eseju minął wczoraj o północy!”",
        "„Czy pan myśli, że zaliczy pan Finanse Behawioralne bieganiem po Patio?!”",
        "„W Dziekanacie już drukują dla pana protokół wrześniowy!”",
        "„Proszę się natychmiast zatrzymać, Egzamin z Mikroekonomii nie poczeka!”",
        "„Gdzie jest pańska analiza SWOT i bibliografia w formacie APA?!”",
        "„Widzę pana za automatem z kawą w Budynku D!”",
        "„Brak obecności na wykładzie oznacza zerówkę!”",
        "„Kolego, punkty ECTS same się nie obronią!”"
      ]
    }
  };

  // Aktualny stan dynamicznej pogody (sterowany przez Gemini)
  const weatherState = {
    type: 'cloudy',
    title: WEATHER_CONFIG.cloudy.defaultTitle,
    description: WEATHER_CONFIG.cloudy.defaultDesc,
    intensity: 0.85,
    source: 'default',
    liveWarsaw: null,
    isLoading: false
  };

  // Zimowe zaspy wokół Budynku D (aktywne przy pogodzie 'snow')
  const snowdrifts = [
    { x: 38, y: 122, rx: 32, ry: 20 },
    { x: 132, y: 36, rx: 46, ry: 22 },
    { x: 235, y: 76, rx: 36, ry: 25 },
    { x: 246, y: 218, rx: 34, ry: 25 },
    { x: 105, y: 238, rx: 48, ry: 22 },
    { x: 215, y: 152, rx: 28, ry: 21 }
  ];

  // Cząsteczki i warstwy atmosferyczne na Canvasie
  const weatherParticles = {
    raindrops: [],
    rainRipples: [],
    snowflakes: [],
    snowFootprints: [],
    sunMotes: [],
    stars: [],
    clouds: []
  };

  function initWeatherParticles() {
    // Krople deszczu
    weatherParticles.raindrops = [];
    for (let i = 0; i < 105; i++) {
      weatherParticles.raindrops.push({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        len: 10 + Math.random() * 12,
        speed: 360 + Math.random() * 210,
        wind: -58 - Math.random() * 25,
        alpha: 0.28 + Math.random() * 0.42
      });
    }

    // Płatki śniegu
    weatherParticles.snowflakes = [];
    for (let i = 0; i < 90; i++) {
      weatherParticles.snowflakes.push({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        r: 1.4 + Math.random() * 2.8,
        speedY: 28 + Math.random() * 44,
        driftPhase: Math.random() * Math.PI * 2,
        driftAmp: 14 + Math.random() * 24,
        alpha: 0.45 + Math.random() * 0.5
      });
    }

    // Złote pyłki w promieniach słońca
    weatherParticles.sunMotes = [];
    for (let i = 0; i < 32; i++) {
      weatherParticles.sunMotes.push({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        r: 1.2 + Math.random() * 2.4,
        vx: 8 + Math.random() * 14,
        vy: -5 + Math.random() * 10,
        phase: Math.random() * Math.PI * 2
      });
    }

    // Gwiazdy nocne
    weatherParticles.stars = [];
    for (let i = 0; i < 75; i++) {
      weatherParticles.stars.push({
        x: 16 + Math.random() * (canvas.width - 32),
        y: 16 + Math.random() * (canvas.height - 32),
        r: 0.9 + Math.random() * 1.7,
        phase: Math.random() * Math.PI * 2,
        twinkleSpeed: 1.5 + Math.random() * 3.0
      });
    }

    // Przesuwające się cienie chmur
    weatherParticles.clouds = [];
    for (let i = 0; i < 5; i++) {
      weatherParticles.clouds.push({
        x: Math.random() * (canvas.width + 260) - 130,
        y: 65 + i * 95 + (Math.random() - 0.5) * 35,
        rx: 95 + Math.random() * 75,
        ry: 38 + Math.random() * 26,
        speed: 14 + Math.random() * 14
      });
    }

    weatherParticles.rainRipples = [];
    weatherParticles.snowFootprints = [];
  }

  let quoteTimer = 0;
  let quoteDisplayTime = 0;
  let footprintTimer = 0;

  // Strefy Kampusu ALK
  const zones = [
    { name: "Budynek D · Katedra Finansów", x: 0, y: 0, w: 260, h: 260, color: "#0d1b33" },
    { name: "Budynek A · Aula Główna", x: 540, y: 0, w: 260, h: 260, color: "#10213d" },
    { name: "Zielone Patio ALK", x: 260, y: 140, w: 280, h: 260, color: "#063022" },
    { name: "Budynek C · Biblioteka i Dziekanat", x: 0, y: 280, w: 260, h: 260, color: "#0f1d38" },
    { name: "Kawiarnia & Bistro Koźmiński", x: 540, y: 280, w: 260, h: 260, color: "#25180d" }
  ];

  // Ściany i Przeszkody w Kampusie (kolizje)
  const obstacles = [
    // Budynek D: meble katedry
    { x: 50, y: 50, w: 50, h: 35, label: "Katedra ALK" },
    { x: 150, y: 120, w: 40, h: 60, label: "Sala D-101" },
    // Budynek A: aula
    { x: 610, y: 60, w: 70, h: 35, label: "Rektorat" },
    { x: 690, y: 140, w: 45, h: 50, label: "Gabloty ALK" },
    // Zielone Patio: donice z roślinnością
    { x: 310, y: 190, w: 45, h: 35, label: "Patio ALK" },
    { x: 445, y: 190, w: 45, h: 35, label: "Patio ALK" },
    { x: 375, y: 310, w: 50, h: 35, label: "Ławka Patio" },
    // Budynek C: regały
    { x: 60, y: 350, w: 60, h: 45, label: "Biblioteka" },
    { x: 160, y: 420, w: 45, h: 50, label: "Dziekanat" },
    // Bistro ALK: kawiarnia
    { x: 600, y: 360, w: 50, h: 45, label: "Lada Bistro" },
    { x: 700, y: 410, w: 45, h: 45, label: "Stoliki Bistro" }
  ];

  // Gracz (Student)
  const player = {
    x: 400,
    y: 270,
    vx: 0,
    vy: 0,
    radius: 14,
    baseSpeed: 3.2,
    sprintSpeed: 5.6,
    stamina: 100,
    maxStamina: 100,
    staminaDrain: 28,
    staminaRegen: 20,
    isExhausted: false,
    speedBuffDuration: 0,
    shieldBuffDuration: 0,
    direction: { x: 0, y: 1 },
    envStatusLabel: ''
  };

  // Egzaminator (Profesor)
  const professor = {
    x: 670,
    y: 90,
    radius: 15,
    speed: 2.3,
    baseSpeed: 2.3,
    alertSpeed: 3.6,
    isChasing: false,
    direction: { x: -1, y: 0 },
    patrolTarget: { x: 120, y: 220 },
    patrolTimer: 0,
    freezeDuration: 0,
    stepCycle: 0
  };

  // Przedmioty do zebrania
  let items = [];

  // --- Pomocnicze funkcje stref kampusu ---
  function isOnPatio(x, y) {
    return x >= 260 && x <= 540 && y >= 140 && y <= 400;
  }

  function isInLibrary(x, y) {
    return x >= 0 && x <= 260 && y >= 280 && y <= 540;
  }

  function isInSnowdrift(x, y) {
    if (weatherState.type !== 'snow') return false;
    for (const d of snowdrifts) {
      const nx = (x - d.x) / d.rx;
      const ny = (y - d.y) / d.ry;
      if (nx * nx + ny * ny <= 1.0) {
        return true;
      }
    }
    return false;
  }

  function getCurrentZoneName() {
    for (const z of zones) {
      if (player.x >= z.x && player.x <= z.x + z.w && player.y >= z.y && player.y <= z.y + z.h) {
        return z.name;
      }
    }
    return 'Korytarz Kampusu ALK';
  }

  // --- Integracja z Gemini: Dynamiczna transformacja UI i mechaniki ---
  function showWeatherError(message) {
    if (!weatherErrorEl) return;
    if (!message) {
      weatherErrorEl.textContent = '';
      weatherErrorEl.classList.add('hidden');
      return;
    }
    weatherErrorEl.textContent = message;
    weatherErrorEl.classList.remove('hidden');
  }

  function setWeatherLoading(loading) {
    weatherState.isLoading = loading;
    if (weatherPanelEl) {
      weatherPanelEl.classList.toggle('is-loading', loading);
    }
    if (btnGeminiWeather) {
      btnGeminiWeather.disabled = loading;
    }
    if (btnWarsawLive) {
      btnWarsawLive.disabled = loading;
    }
    if (btnGeminiWeatherLabel) {
      btnGeminiWeatherLabel.textContent = loading ? 'Analiza...' : 'Gemini';
    }
  }

  function applyWeatherDecision(decision, options) {
    const opts = options || {};
    const weatherType = WEATHER_CONFIG[decision.weather] ? decision.weather : 'cloudy';
    const cfg = WEATHER_CONFIG[weatherType];

    weatherState.type = weatherType;
    weatherState.title = decision.title || cfg.defaultTitle;
    weatherState.description = decision.description || cfg.defaultDesc;
    weatherState.intensity =
      typeof decision.intensity === 'number' && Number.isFinite(decision.intensity)
        ? Math.max(0.6, Math.min(1.0, decision.intensity))
        : 0.85;
    weatherState.source = decision.source || 'campus-gm';
    weatherState.liveWarsaw = decision.liveWarsaw || null;

    // 1. Dynamiczna transformacja interfejsu (atrybut data-weather na <body>)
    document.body.setAttribute('data-weather', weatherType);

    if (weatherIconEl) weatherIconEl.textContent = cfg.icon;
    if (weatherModeLabelEl) weatherModeLabelEl.textContent = cfg.label;
    if (weatherTitleEl) weatherTitleEl.textContent = weatherState.title;
    if (weatherEffectTagEl) {
      let chip = cfg.effectChip;
      if (weatherState.liveWarsaw && typeof weatherState.liveWarsaw.temperature === 'number') {
        chip = `${chip} · ${Math.round(weatherState.liveWarsaw.temperature)}°C ALK`;
      }
      if (decision.updatedAtWarsaw) {
        chip = `${chip} · ${decision.updatedAtWarsaw}`;
      }
      weatherEffectTagEl.textContent = chip;
    }
    if (weatherDescEl) {
      weatherDescEl.textContent = weatherState.description;
    }

    // Wyczyść ślady po poprzedniej aurze
    weatherParticles.rainRipples = [];
    weatherParticles.snowFootprints = [];

    // 2. Dźwięk i cytat profesora wygenerowany przez Gemini
    if (!opts.silent && window.SoundSystem && gameState === 'PLAYING') {
      window.SoundSystem.play('weather');
    }

    if (decision.professorQuote) {
      if (gameState === 'PLAYING') {
        triggerProfessorQuote(decision.professorQuote, { skipFreeze: true });
      } else if (professorQuoteEl) {
        professorQuoteEl.textContent = decision.professorQuote;
      }
    }
  }

  async function loadDailyWeatherFile(options) {
    try {
      const resp = await fetch(`./data/weather.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!resp.ok) return null;
      const data = await resp.json();
      if (data && WEATHER_CONFIG[data.weather]) {
        applyWeatherDecision(data, options);
        return data;
      }
      return null;
    } catch {
      return null;
    }
  }

  async function requestGeminiWeather(mode, userCue, options) {
    if (weatherState.isLoading) return;
    setWeatherLoading(true);
    showWeatherError('');

    try {
      const response = await fetch('/api/weather/decide', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: mode || 'dynamic',
          userCue: userCue || '',
          ectsCollected,
          currentZone: getCurrentZoneName(),
          previousWeather: weatherState.type
        })
      });

      // Statyczny hosting (np. GitHub Pages) nie ma endpointu /api/* — pobierz dzienny plik z GitHub Actions
      if (response.status === 404 || response.status === 405) {
        const daily = await loadDailyWeatherFile(options);
        if (!daily) {
          showWeatherError('Nie znaleziono pliku data/weather.json ani backendu /api/weather/decide.');
        } else if (mode === 'custom' || mode === 'dynamic') {
          showWeatherError(
            'Tryb GitHub Pages (statyczny): pogoda Gemini (gemini-3.1-flash-lite) aktualizuje się automatycznie codziennie o 12:00 przez GitHub Actions (data/weather.json).'
          );
        }
        return;
      }

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        const errMsg =
          (payload && typeof payload.error === 'string' && payload.error) ||
          `Błąd serwera Gemini (${response.status}). Spróbuj ponownie.`;
        showWeatherError(errMsg);
        return;
      }

      applyWeatherDecision(payload, options);
    } catch (err) {
      const daily = await loadDailyWeatherFile(options);
      if (!daily) {
        showWeatherError(
          'Brak połączenia z serwerem Gemini (/api/weather/decide) i brak pliku data/weather.json.'
        );
      }
      console.error('[Gemini Weather] Fetch error:', err);
    } finally {
      setWeatherLoading(false);
    }
  }

  function spawnItems() {
    items = [];
    for (let i = 0; i < 14; i++) {
      spawnItem('ECTS');
    }
    for (let i = 0; i < 3; i++) {
      spawnItem('COFFEE');
    }
    for (let i = 0; i < 2; i++) {
      spawnItem('SHIELD');
    }
  }

  function spawnItem(type) {
    let valid = false;
    let x = 0, y = 0;
    let tries = 0;

    while (!valid && tries < 100) {
      tries++;
      x = 35 + Math.random() * (canvas.width - 70);
      y = 35 + Math.random() * (canvas.height - 70);

      const collidesObstacle = obstacles.some(obs =>
        x > obs.x - 18 && x < obs.x + obs.w + 18 &&
        y > obs.y - 18 && y < obs.y + obs.h + 18
      );

      const tooClose = items.some(item => {
        const dx = item.x - x;
        const dy = item.y - y;
        return Math.sqrt(dx * dx + dy * dy) < 32;
      });

      if (!collidesObstacle && !tooClose) {
        valid = true;
      }
    }

    if (valid) {
      items.push({
        x: x,
        y: y,
        radius: type === 'ECTS' ? 10 : 12,
        type: type,
        pulseOffset: Math.random() * Math.PI * 2
      });
    }
  }

  // --- Zarządzanie stanem i modalami ---
  function showModal(modal) {
    [startModal, gameOverModal, victoryModal].forEach(m => m.classList.add('hidden'));
    if (modal) {
      modal.classList.remove('hidden');
    }
  }

  function formatTime(seconds) {
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  }

  function triggerProfessorQuote(text, options) {
    const opts = options || {};
    const cfg = WEATHER_CONFIG[weatherState.type] || WEATHER_CONFIG.cloudy;
    const pool = cfg.quotes;
    const quote = text || pool[Math.floor(Math.random() * pool.length)];
    professorQuoteEl.textContent = quote;
    speechBubbleEl.classList.remove('hidden-dialogue');
    quoteDisplayTime = 4.4;

    // Po trudnym pytaniu profesor na moment zamiera (cyber-freeze)
    if (!opts.skipFreeze && Math.random() < 0.45 && gameState === 'PLAYING') {
      professor.freezeDuration = 1.8;
      if (window.SoundSystem) window.SoundSystem.play('freeze');
    }
  }

  function startGame() {
    gameState = 'PLAYING';
    ectsCollected = 0;
    coffeesDrunk = 0;
    startTime = performance.now();
    elapsedTime = 0;
    quoteTimer = 0;

    // Reset HUD ECTS
    ectsCounterEl.textContent = '0';
    ectsProgressBarEl.style.width = '0%';

    // Reset gracza
    player.x = 400;
    player.y = 270;
    player.vx = 0;
    player.vy = 0;
    player.stamina = player.maxStamina;
    player.isExhausted = false;
    player.speedBuffDuration = 0;
    player.shieldBuffDuration = 0;
    player.envStatusLabel = '';

    // Reset profesora na otwartej przestrzeni
    professor.x = 670;
    professor.y = 90;
    professor.speed = professor.baseSpeed;
    professor.isChasing = false;
    professor.freezeDuration = 0;
    professor.patrolTarget = { x: 120, y: 220 };
    freePositionIfNeeded(professor);

    // Wygeneruj przedmioty na kampusie
    spawnItems();

    // Reset Artylerii
    artilleryCooldown = 0;
    screenShakeDuration = 0;
    blastParticles = [];
    if (artilleryStatusBadge) {
      artilleryStatusBadge.textContent = 'GOTOWA';
      artilleryStatusBadge.classList.add('ready');
    }
    if (btnArtillery) {
      btnArtillery.classList.remove('on-cooldown');
      btnArtillery.disabled = false;
    }
    if (btnMobileArtillery) {
      btnMobileArtillery.classList.remove('on-cooldown');
      btnMobileArtillery.disabled = false;
    }

    // Ukrycie modali
    showModal(null);

    const cfg = WEATHER_CONFIG[weatherState.type] || WEATHER_CONFIG.cloudy;
    const introQuote =
      weatherState.type === 'rain'
        ? "„Leje jak z cebra na Patio ALK, ale kolokwium z Zasad Ekonomii nie poczeka!”"
        : weatherState.type === 'sunny'
          ? "„Piękne słońce nad kampusem! Rozpoczynamy kolokwium — tym razem w łagodnym tempie!”"
          : weatherState.type === 'snow'
            ? "„Zaspy pod Budynkiem D nie uratują pana przed sesją zimową!”"
            : weatherState.type === 'night'
              ? "„Nocne zakuwanie w Bibliotece ALK! Zobaczymy, kto wytrzyma do świtu!”"
              : "„Rozpoczynamy kolokwium z Zasad Ekonomii! Nikomu nie pozwolę uciec!”";

    triggerProfessorQuote(introQuote, { skipFreeze: true });

    if (window.SoundSystem) {
      window.SoundSystem.init();
    }

    // Jeśli pogoda nie została jeszcze pobrana z Gemini, poproś Gemini o decyzję na start
    if (weatherState.source === 'default' && !weatherState.isLoading) {
      requestGeminiWeather('live', '');
    }

    // Zadbaj o fokus poza polem input
    if (weatherCueInputEl && document.activeElement === weatherCueInputEl) {
      weatherCueInputEl.blur();
    }
    void cfg;
  }

  function gameOver() {
    gameState = 'GAMEOVER';
    failEctsEl.textContent = ectsCollected;
    failTimeEl.textContent = formatTime(elapsedTime);
    failCoffeesEl.textContent = coffeesDrunk;
    showModal(gameOverModal);

    if (window.SoundSystem) {
      window.SoundSystem.play('hit');
    }
  }

  function victory() {
    gameState = 'VICTORY';
    victoryEctsEl.textContent = TARGET_ECTS;
    victoryTimeEl.textContent = formatTime(elapsedTime);
    showModal(victoryModal);

    if (window.SoundSystem) {
      window.SoundSystem.play('win');
    }
  }

  function isTypingInInput() {
    const active = document.activeElement;
    return active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA');
  }

  // --- Obsługa Sterowania Klawiaturą ---
  window.addEventListener('keydown', (e) => {
    if (isTypingInInput()) return;

    if (e.code === 'KeyW' || e.code === 'ArrowUp') keys.up = true;
    if (e.code === 'KeyS' || e.code === 'ArrowDown') keys.down = true;
    if (e.code === 'KeyA' || e.code === 'ArrowLeft') keys.left = true;
    if (e.code === 'KeyD' || e.code === 'ArrowRight') keys.right = true;
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'Space') keys.sprint = true;

    // Klawisz R: Artyleria (odrzut profesora)
    if (e.code === 'KeyR') fireArtillery();

    // Klawisz G: Poproś Gemini o nową decyzję pogodową
    if (e.code === 'KeyG') requestGeminiWeather('dynamic', '');

    if (e.code === 'KeyM') toggleAudio();
    if (e.code === 'KeyP' || e.code === 'Escape') togglePause();
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'KeyW' || e.code === 'ArrowUp') keys.up = false;
    if (e.code === 'KeyS' || e.code === 'ArrowDown') keys.down = false;
    if (e.code === 'KeyA' || e.code === 'ArrowLeft') keys.left = false;
    if (e.code === 'KeyD' || e.code === 'ArrowRight') keys.right = false;
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'Space') keys.sprint = false;
  });

  // Podpięcie formularza aury Gemini
  if (weatherFormEl) {
    weatherFormEl.addEventListener('submit', (e) => {
      e.preventDefault();
      const cue = weatherCueInputEl ? weatherCueInputEl.value.trim() : '';
      if (cue) {
        requestGeminiWeather('custom', cue);
        if (weatherCueInputEl) {
          weatherCueInputEl.value = '';
          weatherCueInputEl.blur();
        }
      } else {
        requestGeminiWeather('dynamic', '');
      }
    });
  }

  if (btnWarsawLive) {
    btnWarsawLive.addEventListener('click', () => {
      if (weatherCueInputEl) weatherCueInputEl.blur();
      requestGeminiWeather('live', '');
    });
  }

  // Tworzenie cząsteczek eksplozji retro
  function createBlast(x, y) {
    const colors = ['#f2a900', '#ffc740', '#ef4444', '#f8fafc', '#dc2626'];
    for (let i = 0; i < 22; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.8 + Math.random() * 4.5;
      blastParticles.push({
        x: x,
        y: y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 3 + Math.random() * 4,
        color: colors[Math.floor(Math.random() * colors.length)],
        life: 0.5 + Math.random() * 0.35,
        maxLife: 0.85
      });
    }
  }

  // Funkcja Artylerii - odrzuca wykładowcę w najdalszy kąt mapy
  function fireArtillery() {
    if (gameState !== 'PLAYING' || artilleryCooldown > 0) return;

    const corners = [
      { x: 45, y: 135, name: "Narożnik Budynku D" },
      { x: 745, y: 55, name: "Narożnik Auli Głównej" },
      { x: 50, y: 490, name: "Narożnik Dziekanatu" },
      { x: 745, y: 490, name: "Narożnik Bistro ALK" }
    ];

    let farthestCorner = corners[0];
    let maxDist = -1;
    for (const c of corners) {
      const d = Math.hypot(player.x - c.x, player.y - c.y);
      if (d > maxDist) {
        maxDist = d;
        farthestCorner = c;
      }
    }

    const oldX = professor.x;
    const oldY = professor.y;

    professor.x = farthestCorner.x;
    professor.y = farthestCorner.y;
    professor.direction = { x: 0, y: 0 };
    professor.patrolTarget = { x: canvas.width / 2, y: canvas.height / 2 };
    freePositionIfNeeded(professor);

    professor.freezeDuration = 2.4;
    professor.isChasing = false;

    screenShakeDuration = 0.45;
    createBlast(oldX, oldY);
    createBlast(farthestCorner.x, farthestCorner.y);

    if (window.SoundSystem) {
      window.SoundSystem.play('artillery');
    }

    const artilleryQuotes = [
      "„Co to za nalot?! Kto zatwierdził manewr artyleryjski w Budynku D?!”",
      "„Znowu remont w Dziekanacie?! Zostałem odrzucony na drugi koniec kampusu!”",
      "„Zarządzenie Rektora: Natychmiastowa dyslokacja do kąta sali!”",
      "„Panie Kowalski! Użycie artylerii na kolokwium jest niezgodne z regulaminem ALK!”",
      "„Ewakuacja do narożnika! Zabezpieczyć protokoły egzaminacyjne!”"
    ];
    triggerProfessorQuote(artilleryQuotes[Math.floor(Math.random() * artilleryQuotes.length)]);

    artilleryCooldown = ARTILLERY_COOLDOWN_TIME;
  }

  // --- Obsługa Przycisków Dotykowych (#mobile-controls) ---
  function bindTouchBtn(element, keyName) {
    if (!element) return;
    const startHandler = (e) => {
      e.preventDefault();
      keys[keyName] = true;
      element.classList.add('active');
    };
    const endHandler = (e) => {
      e.preventDefault();
      keys[keyName] = false;
      element.classList.remove('active');
    };

    element.addEventListener('pointerdown', startHandler);
    element.addEventListener('pointerup', endHandler);
    element.addEventListener('pointercancel', endHandler);
    element.addEventListener('pointerleave', endHandler);
  }

  bindTouchBtn(btnUp, 'up');
  bindTouchBtn(btnDown, 'down');
  bindTouchBtn(btnLeft, 'left');
  bindTouchBtn(btnRight, 'right');
  bindTouchBtn(btnSprint, 'sprint');

  if (btnArtillery) {
    btnArtillery.addEventListener('click', fireArtillery);
  }
  if (btnMobileArtillery) {
    btnMobileArtillery.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      fireArtillery();
    });
  }

  function toggleAudio() {
    if (window.SoundSystem) {
      const isMuted = window.SoundSystem.toggleMute();
      audioIconEl.textContent = isMuted ? '🔇' : '🔊';
      audioToggleBtn.title = isMuted ? "Włącz dźwięk (M)" : "Wycisz dźwięk (M)";
    }
  }
  audioToggleBtn.addEventListener('click', toggleAudio);

  function togglePause() {
    if (gameState === 'PLAYING') {
      gameState = 'PAUSED';
      pauseIconEl.textContent = '▶';
    } else if (gameState === 'PAUSED') {
      gameState = 'PLAYING';
      pauseIconEl.textContent = '⏸';
      lastFrameTime = performance.now();
    }
  }
  pauseToggleBtn.addEventListener('click', togglePause);

  btnStartGame.addEventListener('click', startGame);
  btnRestartGame.addEventListener('click', startGame);
  btnVictoryRestart.addEventListener('click', startGame);

  // --- Kolizje prostokąt - okrąg ---
  function checkCircleRectCollision(cx, cy, cr, rx, ry, rw, rh) {
    const testX = Math.max(rx, Math.min(cx, rx + rw));
    const testY = Math.max(ry, Math.min(cy, ry + rh));
    const distX = cx - testX;
    const distY = cy - testY;
    return (distX * distX + distY * distY) < (cr * cr);
  }

  function isPositionBlocked(x, y, radius) {
    if (x - radius < 10 || x + radius > canvas.width - 10 ||
        y - radius < 10 || y + radius > canvas.height - 10) {
      return true;
    }
    for (const obs of obstacles) {
      if (checkCircleRectCollision(x, y, radius, obs.x, obs.y, obs.w, obs.h)) {
        return true;
      }
    }
    return false;
  }

  function freePositionIfNeeded(entity) {
    if (!isPositionBlocked(entity.x, entity.y, entity.radius)) return;
    for (let r = 5; r <= 80; r += 5) {
      for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 4) {
        const nx = entity.x + Math.cos(angle) * r;
        const ny = entity.y + Math.sin(angle) * r;
        if (!isPositionBlocked(nx, ny, entity.radius)) {
          entity.x = nx;
          entity.y = ny;
          return;
        }
      }
    }
  }

  // --- Aktualizacja cząsteczek pogodowych (działa nawet w tle ekranu startowego) ---
  function updateWeatherEffects(dt) {
    const type = weatherState.type;
    const intensity = weatherState.intensity;

    if (type === 'rain') {
      for (const drop of weatherParticles.raindrops) {
        drop.x += drop.wind * dt * intensity;
        drop.y += drop.speed * dt * intensity;
        if (drop.y > canvas.height + 15 || drop.x < -20) {
          // Kropla rozpryskuje się na Patio ALK
          if (isOnPatio(drop.x, drop.y - 10) && Math.random() < 0.35 && weatherParticles.rainRipples.length < 36) {
            weatherParticles.rainRipples.push({
              x: drop.x,
              y: Math.min(395, Math.max(145, drop.y - 10)),
              r: 2,
              maxR: 11 + Math.random() * 8,
              alpha: 0.55
            });
          }
          drop.x = Math.random() * (canvas.width + 90);
          drop.y = -15 - Math.random() * 40;
        }
      }
      for (let i = weatherParticles.rainRipples.length - 1; i >= 0; i--) {
        const rp = weatherParticles.rainRipples[i];
        rp.r += 24 * dt;
        rp.alpha -= 0.9 * dt;
        if (rp.alpha <= 0 || rp.r >= rp.maxR) {
          weatherParticles.rainRipples.splice(i, 1);
        }
      }
    } else if (type === 'snow') {
      const t = performance.now() * 0.0014;
      for (const flake of weatherParticles.snowflakes) {
        flake.y += flake.speedY * dt * intensity;
        flake.x += Math.sin(t + flake.driftPhase) * flake.driftAmp * dt;
        if (flake.y > canvas.height + 8) {
          flake.y = -8;
          flake.x = Math.random() * canvas.width;
        }
        if (flake.x < -10) flake.x = canvas.width + 10;
        if (flake.x > canvas.width + 10) flake.x = -10;
      }
      for (let i = weatherParticles.snowFootprints.length - 1; i >= 0; i--) {
        const fp = weatherParticles.snowFootprints[i];
        fp.life -= dt;
        if (fp.life <= 0) {
          weatherParticles.snowFootprints.splice(i, 1);
        }
      }
    } else if (type === 'sunny') {
      for (const mote of weatherParticles.sunMotes) {
        mote.x += mote.vx * dt;
        mote.y += mote.vy * dt;
        if (mote.x > canvas.width + 10) mote.x = -10;
        if (mote.y < -10) mote.y = canvas.height + 10;
        if (mote.y > canvas.height + 10) mote.y = -10;
      }
    } else if (type === 'cloudy') {
      for (const cloud of weatherParticles.clouds) {
        cloud.x += cloud.speed * dt;
        if (cloud.x - cloud.rx > canvas.width + 40) {
          cloud.x = -cloud.rx - 40;
        }
      }
    }
  }

  // --- Aktualizacja Fizyki & Logiki Gry ---
  function update(dt) {
    updateWeatherEffects(dt);

    if (gameState !== 'PLAYING') return;

    const weatherCfg = WEATHER_CONFIG[weatherState.type] || WEATHER_CONFIG.cloudy;
    elapsedTime = (performance.now() - startTime) / 1000;

    // 0. Obsługa cooldownu Artylerii i wstrząsu ekranu
    if (artilleryCooldown > 0) {
      artilleryCooldown -= dt;
      if (artilleryCooldown <= 0) {
        artilleryCooldown = 0;
        if (artilleryStatusBadge) {
          artilleryStatusBadge.textContent = 'GOTOWA';
          artilleryStatusBadge.classList.add('ready');
        }
        if (btnArtillery) {
          btnArtillery.classList.remove('on-cooldown');
          btnArtillery.disabled = false;
        }
        if (btnMobileArtillery) {
          btnMobileArtillery.classList.remove('on-cooldown');
          btnMobileArtillery.disabled = false;
        }
      } else {
        if (artilleryStatusBadge) {
          artilleryStatusBadge.textContent = `${Math.ceil(artilleryCooldown)}s`;
          artilleryStatusBadge.classList.remove('ready');
        }
        if (btnArtillery) {
          btnArtillery.classList.add('on-cooldown');
          btnArtillery.disabled = true;
        }
        if (btnMobileArtillery) {
          btnMobileArtillery.classList.add('on-cooldown');
          btnMobileArtillery.disabled = true;
        }
      }
    } else {
      if (artilleryStatusBadge && !artilleryStatusBadge.classList.contains('ready')) {
        artilleryStatusBadge.textContent = 'GOTOWA';
        artilleryStatusBadge.classList.add('ready');
      }
    }

    if (screenShakeDuration > 0) {
      screenShakeDuration -= dt;
    }

    for (let i = blastParticles.length - 1; i >= 0; i--) {
      const p = blastParticles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.life -= dt;
      if (p.life <= 0) {
        blastParticles.splice(i, 1);
      }
    }

    // 1. Dymek z wypowiedziami profesora (częstotliwość i tematyka zależna od pogody Gemini)
    if (quoteDisplayTime > 0) {
      quoteDisplayTime -= dt;
      if (quoteDisplayTime <= 0) {
        speechBubbleEl.classList.add('hidden-dialogue');
      }
    }
    quoteTimer += dt;
    if (quoteTimer > weatherCfg.quoteInterval) {
      quoteTimer = 0;
      triggerProfessorQuote();
    }

    // 2. Obsługa staminy i sprintu gracza (uwzględnia słońce oraz nocne zakuwanie w bibliotece)
    const isSprintKey = keys.sprint;
    const isMoving = keys.up || keys.down || keys.left || keys.right;
    const nightLibraryBonus = weatherState.type === 'night' && isInLibrary(player.x, player.y);

    let isSprinting = false;
    if (isSprintKey && isMoving && player.stamina > 0 && !player.isExhausted) {
      isSprinting = true;
      player.stamina -= player.staminaDrain * dt;
      if (player.stamina <= 0) {
        player.stamina = 0;
        player.isExhausted = true;
      }
    } else {
      const regenMult = weatherCfg.staminaRegenMult * (nightLibraryBonus ? 1.3 : 1.0);
      player.stamina += player.staminaRegen * regenMult * dt;
      if (player.stamina >= player.maxStamina) {
        player.stamina = player.maxStamina;
        player.isExhausted = false;
      } else if (player.stamina > 25) {
        player.isExhausted = false;
      }
    }

    const staminaPercent = (player.stamina / player.maxStamina) * 100;
    staminaBarEl.style.width = `${staminaPercent}%`;
    if (player.isExhausted) {
      staminaBarEl.classList.add('exhausted');
      staminaStatusEl.textContent = 'WYCZERPANY!';
      staminaStatusEl.style.color = '#ef4444';
    } else {
      staminaBarEl.classList.remove('exhausted');
      staminaStatusEl.textContent = isSprinting
        ? 'SPRINTUJESZ!'
        : nightLibraryBonus
          ? 'BIBLIOTEKA +STAMINA'
          : 'GOTOWY (SHIFT)';
      staminaStatusEl.style.color = isSprinting ? '#ffc740' : nightLibraryBonus ? '#a5b4fc' : '#10b981';
    }

    // 3. Obsługa buffów gracza
    let speedMultiplier = weatherCfg.playerSpeedMult;
    if (player.speedBuffDuration > 0) {
      player.speedBuffDuration -= dt;
      speedMultiplier *= 1.55;
    }
    if (player.shieldBuffDuration > 0) {
      player.shieldBuffDuration -= dt;
    }

    if (player.speedBuffDuration > 0) {
      buffIndicatorEl.classList.remove('hidden');
      buffIconEl.textContent = '☕';
      buffNameEl.textContent = 'Espresso ALK (+55% prędkości)';
      buffTimerEl.textContent = `${Math.ceil(player.speedBuffDuration)}s`;
    } else if (player.shieldBuffDuration > 0) {
      buffIndicatorEl.classList.remove('hidden');
      buffIconEl.textContent = '🪪';
      buffNameEl.textContent = 'Legitymacja ALK (Nietykalność)';
      buffTimerEl.textContent = `${Math.ceil(player.shieldBuffDuration)}s`;
    } else {
      buffIndicatorEl.classList.add('hidden');
    }

    // 4. Ruch Gracza (Studenta) z fizyką pogodową
    let moveX = 0;
    let moveY = 0;
    if (keys.up) moveY -= 1;
    if (keys.down) moveY += 1;
    if (keys.left) moveX -= 1;
    if (keys.right) moveX += 1;

    if (moveX !== 0 && moveY !== 0) {
      moveX *= 0.7071;
      moveY *= 0.7071;
    }

    const onSlipperyPatio = weatherState.type === 'rain' && isOnPatio(player.x, player.y);
    const inSnowdrift = isInSnowdrift(player.x, player.y);

    // W zaspach wokół Budynku D ruch jest spowolniony
    if (inSnowdrift) {
      speedMultiplier *= isSprinting || player.speedBuffDuration > 0 ? 0.84 : 0.66;
    }

    // Etykieta środowiskowa nad studentem
    if (onSlipperyPatio) {
      player.envStatusLabel = '💧 ŚLISKIE PATIO';
    } else if (inSnowdrift) {
      player.envStatusLabel = '❄️ ZASPA BUD. D';
    } else if (nightLibraryBonus) {
      player.envStatusLabel = '📚 NOCNA BIBLIOTEKA';
    } else {
      player.envStatusLabel = '';
    }

    const currentSpeed = (isSprinting ? player.sprintSpeed : player.baseSpeed) * speedMultiplier;
    const desiredVx = moveX * currentSpeed;
    const desiredVy = moveY * currentSpeed;

    if (onSlipperyPatio) {
      // Zmniejszone tarcie na mokrej posadzce Patio ALK — realistyczny poślizg / bezwładność
      const response = isMoving ? 1 - Math.exp(-3.4 * dt) : 1 - Math.exp(-1.55 * dt);
      player.vx += (desiredVx - player.vx) * response;
      player.vy += (desiredVy - player.vy) * response;
      if (!isMoving && Math.hypot(player.vx, player.vy) < 0.08) {
        player.vx = 0;
        player.vy = 0;
      }
    } else if (weatherState.type === 'rain') {
      // Poza Patio lekka wilgoć posadzki
      const response = 1 - Math.exp(-13 * dt);
      player.vx += (desiredVx - player.vx) * response;
      player.vy += (desiredVy - player.vy) * response;
    } else {
      // Pewny chód w słońcu, chmurach, nocy i śniegu
      player.vx = desiredVx;
      player.vy = desiredVy;
    }

    if (moveX !== 0 || moveY !== 0) {
      player.direction.x = moveX;
      player.direction.y = moveY;
    }

    const frameScale = dt * 60;
    const nextPlayerX = player.x + player.vx * frameScale;
    const nextPlayerY = player.y + player.vy * frameScale;

    if (!isPositionBlocked(nextPlayerX, player.y, player.radius)) {
      player.x = nextPlayerX;
    } else {
      player.vx = 0;
    }
    if (!isPositionBlocked(player.x, nextPlayerY, player.radius)) {
      player.y = nextPlayerY;
    } else {
      player.vy = 0;
    }

    // Ślady na mokrym Patio lub w śniegu
    const actualSpeed = Math.hypot(player.vx, player.vy);
    footprintTimer += dt;
    if (actualSpeed > 0.6 && footprintTimer > 0.14) {
      footprintTimer = 0;
      if (onSlipperyPatio && weatherParticles.rainRipples.length < 44) {
        weatherParticles.rainRipples.push({
          x: player.x,
          y: player.y + 9,
          r: 3,
          maxR: 15,
          alpha: 0.65
        });
      } else if (weatherState.type === 'snow' && weatherParticles.snowFootprints.length < 40) {
        weatherParticles.snowFootprints.push({
          x: player.x + (Math.random() - 0.5) * 6,
          y: player.y + 9,
          r: inSnowdrift ? 3.5 : 2.3,
          life: 2.2,
          maxLife: 2.2
        });
      }
    }

    // 5. Aktualizacja strefy kampusu w HUD
    campusStatusEl.textContent = getCurrentZoneName();

    // 6. RUCH I SZTUCZNA INTELIGENCJA PROFESORA (EGZAMINATORA)
    if (professor.freezeDuration > 0) {
      professor.freezeDuration -= dt;
    } else {
      const distToPlayer = Math.hypot(player.x - professor.x, player.y - professor.y);
      const profSnowMult = isInSnowdrift(professor.x, professor.y) ? 0.78 : 1.0;
      const profWeatherMult = weatherCfg.professorSpeedMult * profSnowMult;

      if (player.shieldBuffDuration > 0) {
        professor.isChasing = false;
        professor.speed = professor.baseSpeed * 0.75 * profWeatherMult;
      } else if (distToPlayer < weatherCfg.professorDetectRadius) {
        professor.isChasing = true;
        professor.speed = professor.alertSpeed * profWeatherMult;
      } else {
        professor.isChasing = false;
        professor.speed = professor.baseSpeed * profWeatherMult;
      }

      let targetX = player.x;
      let targetY = player.y;

      if (!professor.isChasing) {
        professor.patrolTimer += dt;
        const distToPatrol = Math.hypot(professor.patrolTarget.x - professor.x, professor.patrolTarget.y - professor.y);

        if (distToPatrol < 40 || professor.patrolTimer > 7.0) {
          professor.patrolTimer = 0;
          const patrolSpots = [
            { x: 120, y: 100 },
            { x: 670, y: 100 },
            { x: 400, y: 160 },
            { x: 400, y: 380 },
            { x: 130, y: 460 },
            { x: 670, y: 460 }
          ];
          const nextSpot = patrolSpots[Math.floor(Math.random() * patrolSpots.length)];
          professor.patrolTarget = nextSpot;
        }

        targetX = professor.patrolTarget.x;
        targetY = professor.patrolTarget.y;
      }

      const baseAngle = Math.atan2(targetY - professor.y, targetX - professor.x);
      const angleOffsets = [0, 0.45, -0.45, 0.9, -0.9, 1.4, -1.4, Math.PI / 2, -Math.PI / 2];
      let moved = false;

      for (const offset of angleOffsets) {
        const testAngle = baseAngle + offset;
        const stepDist = professor.speed * frameScale;
        const nextX = professor.x + Math.cos(testAngle) * stepDist;
        const nextY = professor.y + Math.sin(testAngle) * stepDist;

        if (!isPositionBlocked(nextX, nextY, professor.radius)) {
          professor.x = nextX;
          professor.y = nextY;
          professor.direction.x = Math.cos(testAngle);
          professor.direction.y = Math.sin(testAngle);
          moved = true;
          break;
        }
      }

      if (!moved) {
        freePositionIfNeeded(professor);
      }

      professor.stepCycle += dt * 8;
    }

    // 7. Sprawdzenie złapania studenta przez Profesora
    const currentDist = Math.hypot(player.x - professor.x, player.y - professor.y);
    if (currentDist < player.radius + professor.radius) {
      if (player.shieldBuffDuration <= 0 && professor.freezeDuration <= 0) {
        gameOver();
        return;
      }
    }

    // 8. Zbieranie przedmiotów
    for (let i = items.length - 1; i >= 0; i--) {
      const item = items[i];
      const dist = Math.hypot(player.x - item.x, player.y - item.y);

      if (dist < player.radius + item.radius) {
        if (item.type === 'ECTS') {
          ectsCollected++;
          ectsCounterEl.textContent = ectsCollected;
          const pct = Math.min(100, (ectsCollected / TARGET_ECTS) * 100);
          ectsProgressBarEl.style.width = `${pct}%`;

          if (window.SoundSystem) window.SoundSystem.play('ects');

          if (ectsCollected >= TARGET_ECTS) {
            victory();
            return;
          }
          spawnItem('ECTS');
        } else if (item.type === 'COFFEE') {
          coffeesDrunk++;
          player.speedBuffDuration = 6.0;
          player.stamina = player.maxStamina;

          if (window.SoundSystem) window.SoundSystem.play('coffee');
          triggerProfessorQuote("„Kawa nie pomoże panu napisać kolokwium szybciej!”");
          setTimeout(() => {
            if (gameState === 'PLAYING' || gameState === 'PAUSED') {
              spawnItem('COFFEE');
            }
          }, 11000);
        } else if (item.type === 'SHIELD') {
          player.shieldBuffDuration = 5.0;

          if (window.SoundSystem) window.SoundSystem.play('shield');
          triggerProfessorQuote("„Legitymacja ważna, ale niech pan uważa na frekwencję!”");
          setTimeout(() => {
            if (gameState === 'PLAYING' || gameState === 'PAUSED') {
              spawnItem('SHIELD');
            }
          }, 15000);
        }

        items.splice(i, 1);
      }
    }
  }

  // --- Renderowanie warstw pogodowych (pod postaciami) ---
  function renderWeatherUnderlay(nowSec) {
    const type = weatherState.type;

    if (type === 'rain') {
      // Mokry połysk na Zielonym Patio ALK (śliska posadzka)
      const patioGrad = ctx.createLinearGradient(260, 140, 540, 400);
      patioGrad.addColorStop(0, 'rgba(56, 189, 248, 0.22)');
      patioGrad.addColorStop(0.5, 'rgba(14, 165, 233, 0.12)');
      patioGrad.addColorStop(1, 'rgba(125, 211, 252, 0.24)');
      ctx.fillStyle = patioGrad;
      ctx.fillRect(260, 140, 280, 260);

      // Lśniące kałuże na Patio
      ctx.fillStyle = 'rgba(125, 211, 252, 0.18)';
      const puddles = [
        { x: 305, y: 265, rx: 32, ry: 14 },
        { x: 472, y: 280, rx: 36, ry: 16 },
        { x: 400, y: 176, rx: 28, ry: 11 },
        { x: 335, y: 358, rx: 30, ry: 13 }
      ];
      for (const pd of puddles) {
        ctx.beginPath();
        ctx.ellipse(pd.x, pd.y, pd.rx, pd.ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Kręgi na wodzie (rozpryski kropel i kroków)
      for (const rp of weatherParticles.rainRipples) {
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(186, 230, 253, ${Math.max(0, rp.alpha)})`;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    } else if (type === 'sunny') {
      // Słoneczne ożywienie Zielonego Patio
      ctx.fillStyle = 'rgba(251, 191, 36, 0.12)';
      ctx.fillRect(260, 140, 280, 260);
    } else if (type === 'snow') {
      // Mroźna poświata na terenie Budynku D
      ctx.fillStyle = 'rgba(224, 242, 254, 0.14)';
      ctx.fillRect(0, 0, 268, 268);

      // Zimowe zaspy wokół Budynku D
      for (const d of snowdrifts) {
        ctx.save();
        // Miękki cień zaspy
        ctx.beginPath();
        ctx.ellipse(d.x + 3, d.y + 4, d.rx, d.ry, 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
        ctx.fill();

        // Korpus zaspy
        const driftGrad = ctx.createRadialGradient(
          d.x - d.rx * 0.25,
          d.y - d.ry * 0.25,
          4,
          d.x,
          d.y,
          d.rx
        );
        driftGrad.addColorStop(0, 'rgba(248, 250, 252, 0.88)');
        driftGrad.addColorStop(0.65, 'rgba(186, 230, 253, 0.72)');
        driftGrad.addColorStop(1, 'rgba(125, 211, 252, 0.25)');
        ctx.beginPath();
        ctx.ellipse(d.x, d.y, d.rx, d.ry, 0, 0, Math.PI * 2);
        ctx.fillStyle = driftGrad;
        ctx.fill();

        ctx.strokeStyle = 'rgba(240, 249, 255, 0.6)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.restore();
      }

      // Ślady stóp na śniegu
      for (const fp of weatherParticles.snowFootprints) {
        const a = Math.max(0, fp.life / fp.maxLife) * 0.45;
        ctx.beginPath();
        ctx.arc(fp.x, fp.y, fp.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(148, 163, 184, ${a})`;
        ctx.fill();
      }
    } else if (type === 'night') {
      // Ciepłe światło lampek nocnego zakuwania w Bibliotece (Budynek C)
      const libGlow = ctx.createRadialGradient(115, 385, 14, 115, 385, 145);
      libGlow.addColorStop(0, 'rgba(251, 191, 36, 0.32)');
      libGlow.addColorStop(0.55, 'rgba(245, 158, 11, 0.14)');
      libGlow.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = libGlow;
      ctx.fillRect(0, 275, 270, 265);

      // Migoczące gwiazdy widoczne na otwartym Patio i obrzeżach
      for (const st of weatherParticles.stars) {
        const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(nowSec * st.twinkleSpeed + st.phase));
        ctx.beginPath();
        ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(224, 231, 255, ${twinkle * 0.72})`;
        ctx.fill();
      }
    } else if (type === 'cloudy') {
      // Łagodne przesuwające się cienie chmur nad kampusem
      for (const cl of weatherParticles.clouds) {
        const g = ctx.createRadialGradient(cl.x, cl.y, 12, cl.x, cl.y, cl.rx);
        g.addColorStop(0, 'rgba(15, 23, 42, 0.24)');
        g.addColorStop(1, 'rgba(15, 23, 42, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(cl.x, cl.y, cl.rx, cl.ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // --- Renderowanie warstw pogodowych (nad postaciami) ---
  function renderWeatherOverlay(nowSec) {
    const type = weatherState.type;
    const intensity = weatherState.intensity;

    if (type === 'rain') {
      // Deszczowa szaruga (chłodna, wilgotna atmosfera)
      ctx.fillStyle = `rgba(12, 34, 64, ${0.2 * intensity})`;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Padające ukośne krople deszczu na canvasie
      ctx.lineWidth = 1.3;
      ctx.lineCap = 'round';
      for (const drop of weatherParticles.raindrops) {
        ctx.strokeStyle = `rgba(186, 230, 253, ${drop.alpha * intensity})`;
        ctx.beginPath();
        ctx.moveTo(drop.x, drop.y);
        ctx.lineTo(drop.x + drop.wind * 0.032, drop.y + drop.len);
        ctx.stroke();
      }
    } else if (type === 'sunny') {
      // Złociste promienie słońca płynące ukośnie przez kampus
      ctx.save();
      const pulse = 0.85 + 0.15 * Math.sin(nowSec * 1.4);
      const beamAlpha = 0.14 * intensity * pulse;
      const beams = [
        { x: 60, w: 135 },
        { x: 280, w: 170 },
        { x: 540, w: 140 }
      ];
      for (const b of beams) {
        const grad = ctx.createLinearGradient(b.x, 0, b.x + 170, canvas.height);
        grad.addColorStop(0, `rgba(253, 224, 71, ${beamAlpha * 1.4})`);
        grad.addColorStop(0.55, `rgba(251, 191, 36, ${beamAlpha * 0.7})`);
        grad.addColorStop(1, 'rgba(251, 191, 36, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(b.x, 0);
        ctx.lineTo(b.x + b.w, 0);
        ctx.lineTo(b.x + b.w + 180, canvas.height);
        ctx.lineTo(b.x + 180, canvas.height);
        ctx.closePath();
        ctx.fill();
      }

      // Złote pyłki w słońcu
      for (const mote of weatherParticles.sunMotes) {
        const a = 0.35 + 0.35 * Math.sin(nowSec * 2.2 + mote.phase);
        ctx.beginPath();
        ctx.arc(mote.x, mote.y, mote.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(254, 240, 138, ${a})`;
        ctx.fill();
      }
      ctx.restore();
    } else if (type === 'snow') {
      // Chłodna zimowa poświata
      ctx.fillStyle = `rgba(186, 230, 253, ${0.07 * intensity})`;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Prószący śnieg
      for (const flake of weatherParticles.snowflakes) {
        ctx.beginPath();
        ctx.arc(flake.x, flake.y, flake.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(248, 250, 252, ${flake.alpha * intensity})`;
        ctx.fill();
      }
    } else if (type === 'night') {
      // Nocna maska mroku z ciepłymi strefami światła (latarka studenta + lampki w Bibliotece)
      nightMaskCtx.globalCompositeOperation = 'source-over';
      nightMaskCtx.clearRect(0, 0, canvas.width, canvas.height);
      nightMaskCtx.fillStyle = `rgba(2, 6, 23, ${0.72 * intensity})`;
      nightMaskCtx.fillRect(0, 0, canvas.width, canvas.height);

      nightMaskCtx.globalCompositeOperation = 'destination-out';

      const punchLight = (lx, ly, rOuter, strength) => {
        const g = nightMaskCtx.createRadialGradient(lx, ly, 10, lx, ly, rOuter);
        g.addColorStop(0, `rgba(0, 0, 0, ${strength})`);
        g.addColorStop(0.6, `rgba(0, 0, 0, ${strength * 0.55})`);
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
        nightMaskCtx.fillStyle = g;
        nightMaskCtx.beginPath();
        nightMaskCtx.arc(lx, ly, rOuter, 0, Math.PI * 2);
        nightMaskCtx.fill();
      };

      // Latarka studenta
      punchLight(player.x, player.y, 160, 0.96);
      // Nocne lampki w Bibliotece (Budynek C)
      punchLight(115, 385, 155, 0.92);
      punchLight(190, 455, 110, 0.8);
      // Delikatne podświetlenie herbu ALK i profesora
      punchLight(400, 270, 82, 0.55);
      punchLight(professor.x, professor.y, 78, 0.65);

      // Subtelna poświata punktów ECTS w ciemności
      for (const item of items) {
        punchLight(item.x, item.y, 34, 0.5);
      }

      ctx.drawImage(nightMaskCanvas, 0, 0);

      // Migoczące gwiazdy nad mrokiem (osłona gwiazd)
      for (let i = 0; i < weatherParticles.stars.length; i += 2) {
        const st = weatherParticles.stars[i];
        const twinkle = 0.25 + 0.75 * Math.abs(Math.sin(nowSec * st.twinkleSpeed + st.phase));
        ctx.beginPath();
        ctx.arc(st.x, st.y, st.r * 0.95, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(224, 231, 255, ${twinkle * 0.55})`;
        ctx.fill();
      }
    } else if (type === 'cloudy') {
      ctx.fillStyle = 'rgba(148, 163, 184, 0.05)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
  }

  // --- Renderowanie Świata Gry (Canvas 2D) ---
  function render() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const nowSec = performance.now() * 0.001;
    const weatherCfg = WEATHER_CONFIG[weatherState.type] || WEATHER_CONFIG.cloudy;

    ctx.save();
    if (screenShakeDuration > 0) {
      const shakeMag = Math.min(10, screenShakeDuration * 16);
      const sx = (Math.random() - 0.5) * shakeMag;
      const sy = (Math.random() - 0.5) * shakeMag;
      ctx.translate(sx, sy);
    }

    // 1. Tło Kampusu - Poszczególne Budynki i Strefy
    for (const z of zones) {
      ctx.fillStyle = z.color;
      ctx.fillRect(z.x, z.y, z.w, z.h);

      ctx.strokeStyle = "rgba(255, 255, 255, 0.04)";
      ctx.lineWidth = 1;
      ctx.strokeRect(z.x, z.y, z.w, z.h);

      ctx.fillStyle = "rgba(255, 255, 255, 0.16)";
      ctx.font = "bold 11px 'Plus Jakarta Sans', sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
      ctx.fillText(z.name.toUpperCase(), z.x + 14, z.y + 24);
    }

    // 2. Zielone Patio ALK - Trawa i Centralna Strefa
    ctx.fillStyle = weatherState.type === 'sunny'
      ? "rgba(16, 185, 129, 0.28)"
      : weatherState.type === 'snow'
        ? "rgba(148, 197, 219, 0.18)"
        : "rgba(16, 185, 129, 0.18)";
    ctx.fillRect(260, 140, 280, 260);

    // Warstwa pogodowa na podłożu (kałuże, zaspy przy Bud. D, gwiazdy/lampki, cienie chmur)
    renderWeatherUnderlay(nowSec);

    // Herb / Fontanna w centrum Patio
    ctx.beginPath();
    ctx.arc(400, 270, 28, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(0, 34, 68, 0.75)";
    ctx.fill();
    ctx.strokeStyle = weatherState.type === 'snow' ? "#bae6fd" : "#f2a900";
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.fillStyle = "#ffc740";
    ctx.font = "bold 13px 'Plus Jakarta Sans', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("ALK", 400, 270);

    // 3. Przeszkody Kampusu (Biurka, Stoły, Donice Patio)
    for (const obs of obstacles) {
      ctx.fillStyle = "rgba(0, 0, 0, 0.5)";
      ctx.fillRect(obs.x + 4, obs.y + 4, obs.w, obs.h);

      ctx.fillStyle = "#001a33";
      ctx.fillRect(obs.x, obs.y, obs.w, obs.h);

      ctx.strokeStyle = obs.label.includes("Patio")
        ? "#10b981"
        : weatherState.type === 'snow'
          ? "rgba(186, 230, 253, 0.75)"
          : "rgba(242, 169, 0, 0.5)";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(obs.x, obs.y, obs.w, obs.h);

      // Czapy śnieżne na meblach podczas śnieżycy
      if (weatherState.type === 'snow') {
        ctx.fillStyle = "rgba(240, 249, 255, 0.78)";
        ctx.fillRect(obs.x + 1, obs.y + 1, obs.w - 2, 5);
      }

      // Ciepła lampka na regale Biblioteki w nocy
      if (weatherState.type === 'night' && obs.label === 'Biblioteka') {
        ctx.beginPath();
        ctx.arc(obs.x + obs.w / 2, obs.y + 8, 5, 0, Math.PI * 2);
        ctx.fillStyle = "#fde047";
        ctx.fill();
      }

      ctx.fillStyle = "rgba(255, 255, 255, 0.65)";
      ctx.font = "9px 'Plus Jakarta Sans', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(obs.label, obs.x + obs.w / 2, obs.y + obs.h / 2 + (weatherState.type === 'snow' ? 2 : 0));
    }

    // 4. Przedmioty do zebrania (ECTS, Kawa, Legitymacja)
    const timeNow = performance.now() * 0.0035;
    for (const item of items) {
      const pulse = Math.sin(timeNow + item.pulseOffset) * 2.2;
      const r = item.radius + pulse;

      ctx.beginPath();
      ctx.arc(item.x, item.y, r + 5, 0, Math.PI * 2);
      if (item.type === 'ECTS') {
        ctx.fillStyle = weatherState.type === 'night' ? "rgba(251, 191, 36, 0.45)" : "rgba(242, 169, 0, 0.3)";
      } else if (item.type === 'COFFEE') {
        ctx.fillStyle = "rgba(245, 158, 11, 0.35)";
      } else {
        ctx.fillStyle = "rgba(0, 75, 135, 0.4)";
      }
      ctx.fill();

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = `${Math.floor(r * 1.55)}px sans-serif`;
      let icon = "📜";
      if (item.type === 'COFFEE') icon = "☕";
      if (item.type === 'SHIELD') icon = "🪪";
      ctx.fillText(icon, item.x, item.y);
    }

    // 5. Rysowanie Profesora (Egzaminatora)
    ctx.beginPath();
    ctx.ellipse(professor.x, professor.y + 12, professor.radius, professor.radius * 0.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
    ctx.fill();

    if (professor.isChasing) {
      ctx.beginPath();
      ctx.arc(professor.x, professor.y, weatherCfg.professorDetectRadius - 25, 0, Math.PI * 2);
      ctx.strokeStyle = weatherState.type === 'sunny' ? "rgba(251, 191, 36, 0.22)" : "rgba(220, 38, 38, 0.22)";
      ctx.lineWidth = 1;
      ctx.setLineDash([6, 6]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (professor.freezeDuration > 0) {
      ctx.beginPath();
      ctx.arc(professor.x, professor.y, professor.radius + 6, 0, Math.PI * 2);
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = "rgba(56, 189, 248, 0.35)";
      ctx.fill();

      ctx.fillStyle = "#38bdf8";
      ctx.font = "bold 13px 'Plus Jakarta Sans', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("❄️ FREEZE", professor.x, professor.y - 25);
    }

    ctx.beginPath();
    ctx.arc(professor.x, professor.y, professor.radius, 0, Math.PI * 2);
    ctx.fillStyle = professor.isChasing
      ? (weatherState.type === 'sunny' ? "#ea580c" : "#dc2626")
      : "#002244";
    ctx.fill();
    ctx.strokeStyle = "#f2a900";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.font = "16px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("👨‍🏫", professor.x, professor.y - 1);

    // Czerwona teczka z poprawkami
    ctx.fillStyle = "#ef4444";
    ctx.fillRect(professor.x + 8, professor.y + 3, 9, 6);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1;
    ctx.strokeRect(professor.x + 8, professor.y + 3, 9, 6);

    if (professor.isChasing && professor.freezeDuration <= 0) {
      ctx.fillStyle = weatherState.type === 'rain' ? "#38bdf8" : "#ef4444";
      ctx.font = "bold 16px 'Plus Jakarta Sans', sans-serif";
      ctx.fillText(weatherState.type === 'rain' ? "☔!" : "!", professor.x, professor.y - 24);
    }

    // 6. Rysowanie Gracza (Studenta)
    ctx.beginPath();
    ctx.ellipse(player.x, player.y + 11, player.radius, player.radius * 0.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
    ctx.fill();

    if (player.shieldBuffDuration > 0) {
      ctx.beginPath();
      ctx.arc(player.x, player.y, player.radius + 8, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(56, 189, 248, 0.85)";
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = "rgba(56, 189, 248, 0.22)";
      ctx.fill();
    }

    ctx.beginPath();
    ctx.arc(player.x, player.y, player.radius, 0, Math.PI * 2);
    ctx.fillStyle = player.speedBuffDuration > 0 ? "#f2a900" : "#004b87";
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.font = "15px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("🧑‍🎓", player.x, player.y - 1);

    // 7. Cząsteczki eksplozji Artylerii
    for (const p of blastParticles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 8. Warstwa atmosferyczna nad światem (deszcz, promienie słońca, śnieg, nocna maska i gwiazdy)
    renderWeatherOverlay(nowSec);

    // Subtelny wskaźnik środowiskowy przy studencie (np. śliskie Patio / zaspa / nocna biblioteka)
    if (gameState === 'PLAYING' && player.envStatusLabel) {
      ctx.save();
      ctx.font = "bold 9.5px 'JetBrains Mono', monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const labelY = Math.max(20, player.y - 25);
      const metrics = ctx.measureText(player.envStatusLabel);
      const padW = metrics.width + 12;
      ctx.fillStyle = "rgba(10, 17, 40, 0.82)";
      ctx.fillRect(player.x - padW / 2, labelY - 8, padW, 16);
      ctx.strokeStyle =
        weatherState.type === 'rain'
          ? "#38bdf8"
          : weatherState.type === 'snow'
            ? "#bae6fd"
            : "#818cf8";
      ctx.lineWidth = 1;
      ctx.strokeRect(player.x - padW / 2, labelY - 8, padW, 16);
      ctx.fillStyle = "#f8fafc";
      ctx.fillText(player.envStatusLabel, player.x, labelY);
      ctx.restore();
    }

    ctx.restore(); // Przywrócenie transformacji ekranu (screen shake)

    // Ekran pauzy
    if (gameState === 'PAUSED') {
      ctx.fillStyle = "rgba(10, 17, 40, 0.75)";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.fillStyle = "#ffc740";
      ctx.font = "bold 26px 'Plus Jakarta Sans', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("PAUZA", canvas.width / 2, canvas.height / 2 - 12);

      ctx.fillStyle = "#f8fafc";
      ctx.font = "13px 'Plus Jakarta Sans', sans-serif";
      ctx.fillText("Wciśnij P lub ESC aby kontynuować", canvas.width / 2, canvas.height / 2 + 20);
    }
  }

  // --- Główna Pętla Gry ---
  function gameLoop(currentTimestamp) {
    const dt = Math.min((currentTimestamp - lastFrameTime) / 1000, 0.1);
    lastFrameTime = currentTimestamp;

    update(dt);
    render();

    requestAnimationFrame(gameLoop);
  }

  // Inicjalizacja cząsteczek pogody: najpierw sprawdź dzienny plik GitHub Actions (data/weather.json),
  // a jeśli jeszcze nie został wygenerowany przez Actions, zapytaj serwerowy endpoint Gemini
  initWeatherParticles();
  applyWeatherDecision(
    {
      weather: 'cloudy',
      title: WEATHER_CONFIG.cloudy.defaultTitle,
      description: WEATHER_CONFIG.cloudy.defaultDesc,
      intensity: 0.85,
      source: 'default'
    },
    { silent: true }
  );
  loadDailyWeatherFile({ silent: true }).then((daily) => {
    if (!daily || daily.source === 'awaiting-github-action') {
      requestGeminiWeather('live', '', { silent: true });
    }
  });

  // Uruchomienie pętli gry
  requestAnimationFrame(gameLoop);
})();
