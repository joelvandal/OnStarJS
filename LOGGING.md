# Système de Logging d'Authentification GM

Ce document explique le système de logging complet implémenté pour tracer toutes les actions d'authentification GM avec captures d'écran et journalisation des événements réseau.

## Vue d'ensemble

Le système de logging capture automatiquement:

- **Captures d'écran** à chaque étape importante de l'authentification
- **Événements d'authentification** avec timestamps et détails
- **Événements réseau CDP** (requêtes/réponses HTTP complètes)
- **Cookies** avant et après les actions principales
- **Résumé de session** avec statistiques

## Structure des dossiers

Les logs sont organisés par email d'utilisateur:

```
logs/
└── {email}/
    ├── screenshots/
    │   └── {session-id}/
    │       ├── 001_{timestamp}_auth-page-loaded.png
    │       ├── 002_{timestamp}_before-email-entry.png
    │       ├── 003_{timestamp}_after-email-entry.png
    │       ├── 004_{timestamp}_password-page-loaded.png
    │       ├── 005_{timestamp}_before-password-entry.png
    │       ├── 006_{timestamp}_before-signin-click.png
    │       ├── 007_{timestamp}_after-signin-submitted.png
    │       ├── 008_{timestamp}_mfa-page-loaded.png (si MFA)
    │       ├── 009_{timestamp}_before-mfa-submit.png (si MFA)
    │       ├── 010_{timestamp}_after-mfa-success.png (si MFA)
    │       └── error-*.png (en cas d'erreur)
    ├── network/
    │   └── {session-id}/
    │       ├── network_events.json
    │       ├── cookies_before-signin_{timestamp}.json
    │       └── cookies_after-signin_{timestamp}.json
    ├── events/
    │   └── {session-id}/
    │       └── auth_events.json
    └── summary_{session-id}.json
```

## Fichiers générés

### 1. Screenshots (PNG)

Captures d'écran complètes à chaque étape:

- Numérotés séquentiellement (001, 002, 003...)
- Nommés avec timestamp et description
- Format: `{numéro}_{timestamp}_{étape}.png`

### 2. Auth Events (JSON)

Timeline complète des événements d'authentification:

```json
[
  {
    "timestamp": 1699564123456,
    "step": "auth-start",
    "action": "Authentication sequence started",
    "details": {
      "maxRetries": 5,
      "username": "user@example.com"
    }
  },
  {
    "timestamp": 1699564125789,
    "step": "page-loaded",
    "action": "Auth page loaded",
    "details": {
      "url": "https://...",
      "title": "Sign in - Microsoft"
    },
    "screenshotPath": "/path/to/screenshot.png"
  }
]
```

### 3. Network Events (JSON)

Requêtes et réponses HTTP complètes:

```json
[
  {
    "timestamp": 1699564123456,
    "type": "request",
    "url": "https://login.microsoftonline.com/...",
    "method": "POST",
    "headers": {...},
    "postData": "..."
  },
  {
    "timestamp": 1699564123567,
    "type": "response",
    "url": "https://login.microsoftonline.com/...",
    "statusCode": 302,
    "headers": {...},
    "responseBody": "..."
  }
]
```

### 4. Cookies (JSON)

État des cookies à chaque étape importante:

```json
[
  {
    "name": "ESTSAUTH",
    "value": "...",
    "domain": ".login.microsoftonline.com",
    "path": "/",
    "expires": 1699650523,
    "httpOnly": true,
    "secure": true
  }
]
```

### 5. Session Summary (JSON)

Résumé de la session d'authentification:

```json
{
  "email": "user@example.com",
  "sessionId": "2024-11-15T10-30-45-123Z",
  "startTime": "2024-11-15T10:30:45.123Z",
  "endTime": "2024-11-15T10:31:15.456Z",
  "duration": "30.33s",
  "success": true,
  "error": null,
  "stats": {
    "totalEvents": 25,
    "totalNetworkEvents": 142,
    "screenshotsTaken": 10
  },
  "directories": {
    "base": "/var/www/html/backend-nodejs/logs/user@example.com",
    "screenshots": "/var/www/html/backend-nodejs/logs/user@example.com/screenshots/2024-11-15T10-30-45-123Z",
    "network": "/var/www/html/backend-nodejs/logs/user@example.com/network/2024-11-15T10-30-45-123Z",
    "events": "/var/www/html/backend-nodejs/logs/user@example.com/events/2024-11-15T10-30-45-123Z"
  }
}
```

## Événements capturés

### Événements d'authentification principaux

| Étape                  | Description                             | Screenshot |
| ---------------------- | --------------------------------------- | ---------- |
| `auth-start`           | Début de la séquence d'authentification | ❌         |
| `page-loaded`          | Page d'authentification chargée         | ✅         |
| `email-field-found`    | Champ email localisé                    | ✅         |
| `email-entered`        | Email saisi                             | ✅         |
| `password-page-loaded` | Page mot de passe chargée               | ✅         |
| `password-field-found` | Champ mot de passe localisé             | ✅         |
| `password-entered`     | Mot de passe saisi                      | ✅         |
| `signin-submitted`     | Formulaire de connexion soumis          | ✅         |
| `mfa-page-loaded`      | Page MFA chargée (si applicable)        | ✅         |
| `mfa-code-entered`     | Code TOTP saisi (si MFA)                | ✅         |
| `mfa-success`          | MFA complété avec succès                | ✅         |
| `auth-success`         | Authentification réussie                | ❌         |
| `auth-failure`         | Échec après toutes les tentatives       | ❌         |

### Événements d'erreur

| Étape                      | Description                          | Screenshot |
| -------------------------- | ------------------------------------ | ---------- |
| `submit-credentials-error` | Erreur lors de la soumission         | ✅         |
| `mfa-error`                | Erreur lors du MFA                   | ✅         |
| `auth-attempt-failed`      | Tentative d'authentification échouée | ❌         |

## Monitoring réseau CDP

Le système capture tous les événements réseau via Chrome DevTools Protocol (CDP):

- **Requêtes HTTP**: URL, méthode, headers, body
- **Réponses HTTP**: Status code, headers, body (pour OAuth/token requests)
- **Redirects**: Toutes les redirections 301/302
- **Échecs de requête**: Requêtes qui ont échoué

Les événements importants (contenant "oauth", "token", ou "auth") incluent le response body complet.

## Gestion de l'espace disque

### Taille approximative par session

- Screenshots: ~500KB - 2MB par image (10-15 images) = **5-30 MB**
- Network events: ~100KB - 1MB
- Auth events: ~10-50KB
- Cookies: ~5-20KB
- **Total par session: 6-32 MB**

### Recommandations

- Nettoyer les logs des sessions réussies après 7-30 jours
- Conserver les logs des sessions échouées pour debug
- Implémenter une rotation automatique des logs si nécessaire

## Accès aux logs

### Via le filesystem

```bash
# Voir tous les utilisateurs avec logs
ls -la /var/www/html/backend-nodejs/logs/

# Voir les sessions d'un utilisateur
ls -la /var/www/html/backend-nodejs/logs/user@example.com/

# Voir les screenshots d'une session
ls -la /var/www/html/backend-nodejs/logs/user@example.com/screenshots/2024-11-15T10-30-45-123Z/
```

### Via MySQL (optionnel)

Les chemins vers les logs peuvent être ajoutés dans la table `command_queue` pour permettre l'accès depuis l'interface admin.

## Debugging

### Vérifier si le logging fonctionne

```bash
# Chercher les logs récents
find /var/www/html/backend-nodejs/logs/ -type f -name "*.json" -mtime -1

# Voir le dernier summary
find /var/www/html/backend-nodejs/logs/ -type f -name "summary_*.json" -exec ls -lt {} + | head -1
```

### Analyser une session échouée

1. Trouver le dossier de l'utilisateur: `logs/{email}/`
2. Identifier la session échouée via `summary_*.json` (success: false)
3. Consulter les screenshots dans l'ordre numérique
4. Analyser `auth_events.json` pour la timeline
5. Vérifier `network_events.json` pour les erreurs réseau

## Code d'implémentation

Le logging est géré par la classe `AuthLogger` (`src/utils/AuthLogger.ts`) et intégré automatiquement dans `GMAuth.ts`.

### Désactiver le logging (si nécessaire)

Pour désactiver temporairement le logging, commenter l'initialisation dans `GMAuth.ts`:

```typescript
// Désactiver le logging
// if (!this.authLogger) {
//   this.authLogger = new AuthLogger(this.config.username);
//   await this.authLogger.initialize();
// }
```

## Sécurité et confidentialité

⚠️ **Important**: Les logs contiennent des informations sensibles:

- URLs complètes avec paramètres
- Headers HTTP (peuvent contenir tokens temporaires)
- Cookies de session
- Screenshots des pages d'authentification

**Recommandations de sécurité**:

1. Protéger l'accès au dossier `logs/` (permissions 700)
2. Ne jamais commiter les logs dans Git
3. Nettoyer régulièrement les anciens logs
4. Chiffrer les logs si stockés à long terme
5. Limiter l'accès aux logs aux admins uniquement

## Support et maintenance

Pour toute question ou problème avec le système de logging, vérifier:

1. Les permissions du dossier `logs/`
2. L'espace disque disponible
3. Les logs d'erreur dans la console (préfixés `[AuthLogger]`)
