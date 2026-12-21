# 🔍 Système de Logging d'Authentification GM - Guide d'utilisation

## Vue d'ensemble

Votre bibliothèque OnStarJS dispose maintenant d'un **système complet de logging** qui capture automatiquement toutes les actions d'authentification GM avec:

- ✅ **Captures d'écran à chaque page affichée**
- ✅ **Logs de tous les événements réseau (requêtes/réponses HTTP)**
- ✅ **Sauvegarde des cookies**
- ✅ **Organisation par email utilisateur**
- ✅ **Résumés de session avec statistiques**

## 🚀 Démarrage rapide

### 1. Le logging est automatique

Le système s'active automatiquement lors de toute authentification. **Aucune configuration supplémentaire n'est nécessaire!**

```javascript
// Votre code existant fonctionne exactement comme avant
const OnStar = require("onstarjs2").default;

const onstar = OnStar.create({
  username: "user@example.com",
  password: "password",
  // ... autres configs
});

// Le logging se fait automatiquement en arrière-plan
await onstar.getAccountVehicles();
```

### 2. Visualiser les logs

```bash
cd /var/www/html/backend-nodejs/OnStarJS

# Lister tous les utilisateurs avec logs
./view-logs.sh

# Voir les sessions d'un utilisateur spécifique
./view-logs.sh user@example.com
```

### 3. Accéder aux fichiers

Les logs sont organisés par email:

```bash
logs/
└── user@example.com/
    ├── summary_2025-11-15T10-30-45-123Z.json  # Résumé de la session
    ├── screenshots/2025-11-15T10-30-45-123Z/  # Captures d'écran
    ├── network/2025-11-15T10-30-45-123Z/      # Événements réseau
    └── events/2025-11-15T10-30-45-123Z/       # Timeline des événements
```

## 📸 Captures d'écran

À chaque étape importante, une capture d'écran est automatiquement sauvegardée:

1. **Page d'authentification Microsoft** chargée
2. **Avant saisie email**
3. **Après saisie email** (avant clic Continue)
4. **Page password** chargée
5. **Avant saisie password**
6. **Avant clic Sign In**
7. **Après soumission** des credentials
8. **Page MFA** (si applicable)
9. **Avant soumission TOTP** (si MFA)
10. **Après MFA** (succès/échec)

### Exemple de noms de fichiers:

```
001_1699564123456_auth-page-loaded.png
002_1699564125789_before-email-entry.png
003_1699564127234_after-email-entry.png
...
```

## 📊 Fichiers générés

### 1. Summary (JSON)

Résumé complet de la session d'authentification:

```json
{
  "email": "user@example.com",
  "sessionId": "2025-11-15T10-30-45-123Z",
  "startTime": "2025-11-15T10:30:45.123Z",
  "endTime": "2025-11-15T10:31:15.456Z",
  "duration": "30.33s",
  "success": true,
  "stats": {
    "totalEvents": 25,
    "totalNetworkEvents": 142,
    "screenshotsTaken": 10
  }
}
```

### 2. Auth Events (JSON)

Timeline complète des événements:

```json
[
  {
    "timestamp": 1699564123456,
    "step": "page-loaded",
    "action": "Auth page loaded",
    "details": {
      "url": "https://login.microsoftonline.com/...",
      "title": "Sign in - Microsoft"
    },
    "screenshotPath": "/path/to/screenshot.png"
  }
]
```

### 3. Network Events (JSON)

Toutes les requêtes/réponses HTTP capturées:

```json
[
  {
    "timestamp": 1699564123456,
    "type": "request",
    "url": "https://login.microsoftonline.com/...",
    "method": "POST",
    "headers": {...}
  },
  {
    "timestamp": 1699564123567,
    "type": "response",
    "statusCode": 302,
    "headers": {...}
  }
]
```

### 4. Cookies (JSON)

État des cookies avant/après les actions principales:

```bash
network/2025-11-15T10-30-45-123Z/
├── cookies_before-signin_1699564123456.json
└── cookies_after-signin_1699564129876.json
```

## 🔧 Commandes utiles

### Lister tous les utilisateurs

```bash
./view-logs.sh
```

### Voir les sessions d'un utilisateur

```bash
./view-logs.sh user@example.com
```

### Voir les événements d'une session

```bash
cat logs/user@example.com/events/[session-id]/auth_events.json | jq
```

### Voir les événements réseau

```bash
cat logs/user@example.com/network/[session-id]/network_events.json | jq
```

### Compter les screenshots

```bash
ls logs/user@example.com/screenshots/[session-id]/ | wc -l
```

### Trouver les sessions échouées

```bash
find logs/ -name "summary_*.json" -exec grep -l '"success":false' {} \;
```

## 🐛 Debugging

### Analyser une authentification échouée

1. **Identifier la session échouée:**

   ```bash
   ./view-logs.sh user@example.com
   # Chercher le status ❌ ÉCHEC
   ```

2. **Consulter les screenshots dans l'ordre:**

   ```bash
   cd logs/user@example.com/screenshots/[session-id]/
   ls -1
   # Ouvrir les images une par une
   ```

3. **Analyser la timeline des événements:**

   ```bash
   cat logs/user@example.com/events/[session-id]/auth_events.json | jq '.[] | {timestamp, step, action}'
   ```

4. **Vérifier les événements réseau:**

   ```bash
   cat logs/user@example.com/network/[session-id]/network_events.json | jq '.[] | select(.type=="response" and .statusCode >= 400)'
   ```

5. **Lire le résumé:**
   ```bash
   cat logs/user@example.com/summary_[session-id].json | jq
   ```

## 🧹 Maintenance

### Nettoyer les anciens logs (sessions réussies)

```bash
# Supprimer les logs de plus de 30 jours (sessions réussies uniquement)
find logs/ -name "summary_*.json" -mtime +30 -exec grep -l '"success":true' {} \; | while read file; do
    dir=$(dirname "$file")
    echo "Suppression de $dir"
    # Décommentez la ligne suivante pour effectuer la suppression
    # rm -rf "$dir"
done
```

### Vérifier l'espace disque utilisé

```bash
du -sh logs/
du -sh logs/*
```

### Archiver les logs d'un utilisateur

```bash
tar -czf logs_user@example.com_$(date +%Y%m%d).tar.gz logs/user@example.com/
```

## 🔒 Sécurité

⚠️ **Important**: Les logs contiennent des données sensibles:

- Screenshots des pages d'authentification
- Cookies de session
- URLs avec paramètres OAuth
- Headers HTTP

**Recommandations:**

1. **Protéger l'accès au dossier:**

   ```bash
   chmod 700 logs/
   ```

2. **Ne jamais commit dans Git** (déjà configuré dans `.gitignore`)

3. **Nettoyer régulièrement** les anciens logs

4. **Limiter l'accès** aux admins uniquement

5. **Chiffrer** si stockage long terme nécessaire

## 📈 Espace disque

**Par session d'authentification:**

- Screenshots: ~5-30 MB
- Network events: ~100KB - 1MB
- Auth events: ~10-50KB
- **Total: ~6-32 MB**

**Recommandation:** Nettoyer les logs réussis après 7-30 jours.

## 🧪 Tester le système

```bash
# Exécuter le script de test
node test-logger.cjs

# Résultat attendu:
# ✅ Logger initialisé avec succès
# ✅ Événement "test-start" loggé
# ✅ Événement réseau "request" loggé
# ✅ Résumé généré avec succès
# ✅ Tous les tests ont réussi!
```

## 📚 Documentation complète

Pour plus de détails, consultez:

1. **`LOGGING.md`**: Documentation technique complète
2. **`IMPLEMENTATION_SUMMARY.md`**: Détails d'implémentation
3. **`src/utils/AuthLogger.ts`**: Code source avec commentaires

## ❓ Questions fréquentes

### Le logging ralentit-il l'authentification?

Non, l'impact est minimal (~1-2 secondes supplémentaires pour capturer les screenshots et sauvegarder les événements).

### Puis-je désactiver le logging?

Oui, en commentant l'initialisation dans `src/auth/GMAuth.ts` ligne 1314-1327. Mais ce n'est pas recommandé car les logs sont très utiles pour le debugging.

### Les logs sont-ils automatiquement supprimés?

Non, vous devez implémenter votre propre politique de nettoyage selon vos besoins.

### Que faire si le dossier logs/ devient trop gros?

Utilisez les scripts de maintenance ci-dessus pour archiver ou supprimer les anciens logs des sessions réussies.

### Les logs peuvent-ils être consultés depuis l'interface admin?

Pas encore, mais vous pouvez facilement ajouter les chemins de logs dans la table MySQL `command_queue` pour permettre l'accès depuis l'interface.

## 🎯 Prochaines étapes suggérées

1. **Intégration MySQL**: Ajouter les chemins dans `command_queue`
2. **Interface Web**: Créer une page admin pour visualiser les logs
3. **Rotation automatique**: Script cron pour nettoyage
4. **Alertes**: Notifications sur échecs répétés
5. **Analytics**: Dashboard avec statistiques

## ✨ Résumé

Vous disposez maintenant d'un système de logging complet et automatique qui:

- ✅ Capture **toutes** les actions d'authentification
- ✅ Sauvegarde des **screenshots à chaque étape**
- ✅ Enregistre **tous les événements réseau**
- ✅ Organise les logs **par email utilisateur**
- ✅ Génère des **résumés de session**
- ✅ Fonctionne **automatiquement sans configuration**

**Le système est prêt à l'emploi!** 🚀

---

_Pour toute question ou problème, consultez la documentation technique dans `LOGGING.md` ou examinez le code source dans `src/utils/AuthLogger.ts`._
