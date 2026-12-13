// Chargement des modules
require("dotenv").config();
const express = require("express");
const { validatePseudo } = require("./pseudoFilter");
const app = express();

// Derrière le reverse-proxy Apache : req.ip = IP réelle du client
app.set("trust proxy", "loopback");

// Middleware pour parser le JSON
app.use(express.json());

// Configuration
const PORT = process.env.PORT || 3000;
const isProduction = process.env.NODE_ENV === "production";
const leaderboardEnabled = process.env.LEADERBOARD_ENABLED === "true";

// Pool de connexions MySQL (uniquement si activé)
let pool = null;

async function initDB() {
  if (!leaderboardEnabled) {
    console.log("ℹ️  Leaderboard désactivé (LEADERBOARD_ENABLED=false)");
    return;
  }

  try {
    const mysql = require("mysql2/promise");
    
    // Utiliser DB_URL (format: mysql://user:password@host:port/database)
    const dbUrl = process.env.DB_URL;
    if (!dbUrl) {
      throw new Error("DB_URL non définie");
    }

    pool = mysql.createPool({
      uri: dbUrl,
      waitForConnections: true,
      connectionLimit: 10,
      connectTimeout: 10000
    });

    // Créer la table si elle n'existe pas
    const createTableSQL = `
      CREATE TABLE IF NOT EXISTS leaderboard (
        id INT AUTO_INCREMENT PRIMARY KEY,
        pseudo VARCHAR(50) NOT NULL,
        score BIGINT NOT NULL DEFAULT 0,
        total_clicks INT NOT NULL DEFAULT 0,
        prestige_level INT NOT NULL DEFAULT 0,
        boss_defeated INT NOT NULL DEFAULT 0,
        play_time INT NOT NULL DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_score (score DESC),
        INDEX idx_pseudo (pseudo)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `;

    await pool.execute(createTableSQL);
    console.log("✅ Base de données connectée et table leaderboard prête !");
  } catch (err) {
    console.error("❌ Erreur de connexion à la base de données:", err.message);
    console.log("ℹ️  Le leaderboard sera désactivé");
    pool = null;
  }
}

// Ne pas modifier le numéro du port
const server = app.listen(PORT, function () {
  console.log(`🖥️  NIRD Clicker - Mode ${isProduction ? "PRODUCTION" : "DÉVELOPPEMENT"}`);
  console.log(`C'est parti ! En attente de connexion sur le port ${PORT}...`);
  console.log(`Se connecter à l'application en local : http://localhost:${PORT}`);
  initDB();
});

// ============================================
// API LEADERBOARD
// ============================================

// Middleware pour vérifier si le leaderboard est actif
function checkLeaderboard(req, res, next) {
  if (!pool) {
    return res.status(503).json({ 
      success: false, 
      error: "Leaderboard non disponible",
      disabled: true 
    });
  }
  next();
}

// GET /api/leaderboard - Récupérer le top 50
app.get("/api/leaderboard", checkLeaderboard, async (req, res) => {
  try {
    const [rows] = await pool.execute(
      "SELECT pseudo, score, total_clicks, prestige_level, boss_defeated, play_time, created_at FROM leaderboard ORDER BY score DESC LIMIT 50"
    );
    res.json({ success: true, leaderboard: rows });
  } catch (err) {
    console.error("Erreur leaderboard:", err);
    res.status(500).json({ success: false, error: "Erreur serveur" });
  }
});

// Limite simple des soumissions : 10 par minute et par IP
const submitHits = new Map();
function limitSubmissions(req, res, next) {
  const now = Date.now();
  const hits = (submitHits.get(req.ip) || []).filter((t) => now - t < 60000);
  if (hits.length >= 10) {
    return res.status(429).json({ success: false, error: "Trop de soumissions, réessaie dans une minute" });
  }
  hits.push(now);
  submitHits.set(req.ip, hits);
  next();
}
setInterval(() => {
  const now = Date.now();
  for (const [ip, hits] of submitHits) {
    if (hits.every((t) => now - t >= 60000)) submitHits.delete(ip);
  }
}, 60000).unref();

const isCount = (v) => v === undefined || (Number.isSafeInteger(v) && v >= 0);

// POST /api/leaderboard - Soumettre un score
app.post("/api/leaderboard", limitSubmissions, checkLeaderboard, async (req, res) => {
  try {
    const { pseudo, score, totalClicks, prestigeLevel, bossDefeated, playTime } = req.body;

    // Validation (filtre restrictif, voir pseudoFilter.js)
    const check = validatePseudo(pseudo);
    if (!check.ok) {
      return res.status(400).json({ success: false, error: check.error });
    }
    if (!Number.isSafeInteger(score) || score < 0) {
      return res.status(400).json({ success: false, error: "Score invalide" });
    }
    if (![totalClicks, prestigeLevel, bossDefeated, playTime].every(isCount)) {
      return res.status(400).json({ success: false, error: "Statistiques invalides" });
    }

    const cleanPseudo = check.pseudo;

    // Vérifier si le joueur existe déjà
    const [existing] = await pool.execute(
      "SELECT id, score FROM leaderboard WHERE pseudo = ?",
      [cleanPseudo]
    );

    if (existing.length > 0) {
      // Mettre à jour seulement si le score est meilleur
      if (score > existing[0].score) {
        await pool.execute(
          "UPDATE leaderboard SET score = ?, total_clicks = ?, prestige_level = ?, boss_defeated = ?, play_time = ? WHERE pseudo = ?",
          [score, totalClicks || 0, prestigeLevel || 0, bossDefeated || 0, playTime || 0, cleanPseudo]
        );
        res.json({ success: true, message: "Nouveau record !", updated: true });
      } else {
        res.json({ success: true, message: "Score existant meilleur", updated: false });
      }
    } else {
      // Nouveau joueur
      await pool.execute(
        "INSERT INTO leaderboard (pseudo, score, total_clicks, prestige_level, boss_defeated, play_time) VALUES (?, ?, ?, ?, ?, ?)",
        [cleanPseudo, score, totalClicks || 0, prestigeLevel || 0, bossDefeated || 0, playTime || 0]
      );
      res.json({ success: true, message: "Score enregistré !", updated: true });
    }
  } catch (err) {
    console.error("Erreur submit score:", err);
    res.status(500).json({ success: false, error: "Erreur serveur" });
  }
});

// GET /api/leaderboard/rank/:pseudo - Récupérer le rang d'un joueur
app.get("/api/leaderboard/rank/:pseudo", checkLeaderboard, async (req, res) => {
  try {
    const pseudo = req.params.pseudo;

    const [rows] = await pool.execute(
      `SELECT 
        (SELECT COUNT(*) + 1 FROM leaderboard WHERE score > (SELECT score FROM leaderboard WHERE pseudo = ?)) as rank,
        score, total_clicks, prestige_level, boss_defeated
      FROM leaderboard WHERE pseudo = ?`,
      [pseudo, pseudo]
    );

    if (rows.length > 0 && rows[0].rank) {
      res.json({ success: true, ...rows[0] });
    } else {
      res.json({ success: false, error: "Joueur non trouvé" });
    }
  } catch (err) {
    console.error("Erreur rank:", err);
    res.status(500).json({ success: false, error: "Erreur serveur" });
  }
});

// GET /api/status - Status du serveur
app.get("/api/status", (req, res) => {
  res.json({
    status: "ok",
    environment: isProduction ? "production" : "development",
    leaderboard: pool !== null
  });
});

// Configuration d'express pour utiliser le répertoire "public"
// /.well-known (security.txt) : express.static ignore les dossiers commençant par un point
app.use("/.well-known", express.static("public/.well-known"));
app.use(express.static("public"));

app.get("/", function (req, res) {
  res.sendFile(__dirname + "/public/index.html");
});
