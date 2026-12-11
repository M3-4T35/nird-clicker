# 🐧 NIRD Clicker - GPT MEN'S

**Jeu clicker éducatif sur le logiciel libre** créé pour la Nuit de l'Info 2024.

Libère ton village de la domination propriétaire en cliquant et en recrutant des défenseurs du libre !

## 🚀 Démarrage rapide

### 1. Installation
```bash
npm install
```

### 2. Configuration de la base de données (pour le leaderboard)
```bash
# Initialiser MySQL
sudo mysql < init_database.sql

# Configurer l'environnement
cp .env.example .env
# Modifier .env avec vos paramètres MySQL
```

### 3. Lancer le jeu
```bash
npm run dev  # utilise nodemon
```
# Accéder à http://localhost:3000
```

## 🎮 Fonctionnalités

| Fonctionnalité | Description |
|----------------|-------------|
| **Clicker** | Clique pour gagner des points de libération |
| **Upgrades** | 8 types d'upgrades (Éco-délégué → Libération Totale) |
| **Prestige** | Système de rebirth avec bonus permanents |
| **Boss** | Combats contre Windows Update, GAFAM, etc. |
| **Quiz NIRD** | Questions sur le logiciel libre |
| **Skins** | Personnalise ton curseur (Tux, GNU, Firefox...) |
| **Missions** | Défis quotidiens à compléter |
| **Thèmes** | Mode clair/sombre/hacker |
| **Encyclopédie** | Apprends sur le logiciel libre |
| **Tutoriel** | Guide interactif pour les nouveaux joueurs |
| **Leaderboard** | Classement mondial des joueurs |
| **Succès** | 15+ achievements à débloquer |
| **Konami Code** | Easter egg secret 🎉 |

## 🔧 Configuration

### Variables d'environnement (.env)
```env
NODE_ENV=development
PORT=3000
DB_HOST=localhost
DB_USER=root
DB_PASS=
DB_NAME=nird_clicker
LEADERBOARD_ENABLED=true
```

## 🐛 Debug (Console navigateur)

```javascript
window.DEBUG.getState()      // Voir l'état du jeu
window.DEBUG.addScore(1000)  // Ajouter des points
window.DEBUG.triggerBoss()   // Déclencher un boss
window.DEBUG.resetGame()     // Reset total
```

## 📁 Structure du projet

```
├── index.js              # Serveur Express + API leaderboard
├── pseudoFilter.js       # Filtre des pseudos du leaderboard
├── banned-words.example.json # Format de la liste de mots interdits
├── init_database.sql     # Script d'initialisation MySQL (hors Docker)
├── .env                  # Configuration locale (ignoré par git)
├── .env.example          # Template de configuration
├── Dockerfile            # Image de l'application
├── docker-compose.yml    # App + MariaDB (self-host)
├── docker.env.example    # Secrets du déploiement Docker
└── public/
    ├── index.html        # Page principale
    ├── styles/style.css  # Styles + thèmes
    ├── images/           # Assets graphiques
    └── js/
        ├── main.js       # Initialisation
        ├── gameData.js   # Données (upgrades, boss, quiz...)
        ├── gameLogic.js  # Logique du jeu
        ├── ui.js         # Interface utilisateur
        └── events.js     # Événements spéciaux
```

## 🚀 Déploiement (Docker)

Le jeu tourne avec Docker Compose : l'application Node et une base MariaDB
pour le leaderboard. Seul le port local `127.0.0.1:3010` est exposé ; un
reverse-proxy (Apache, nginx…) sert le site en HTTPS.

```bash
cp docker.env.example .env                  # puis mettre des mots de passe forts
cp banned-words.example.json banned-words.json   # puis remplir la liste
chmod 600 .env
docker compose up -d --build
```

- `.env` contient `DB_PASSWORD` et `DB_ROOT_PASSWORD` (générer avec `openssl rand -hex 24`).
- `banned-words.json` est privé (ignoré par git) et monté dans le conteneur.
  Sans lui, seul le format des pseudos est vérifié. Après modification :
  `docker restart nird-clicker`.
- Mise à jour : récupérer le code puis relancer `docker compose up -d --build`.

Exemple de reverse-proxy Apache (HTTPS ensuite avec `certbot --apache`) :

```apache
<VirtualHost *:80>
    ServerName nird.example.fr
    ProxyPreserveHost On
    ProxyPass / http://127.0.0.1:3010/
    ProxyPassReverse / http://127.0.0.1:3010/
</VirtualHost>
```

## 📜 Licence

MIT - Logiciel libre ! 🐧

---

*Fait avec ❤️ par l'équipe GPT MEN'S pour la Nuit de l'Info 2024*
