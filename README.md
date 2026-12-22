# Bot Discord

Bot Discord complet pour gérer un serveur : protection, modération, giveaways, tickets, rangs, logs et rôles. Il est disponible en français, en anglais et en espagnol.

## Fonctionnalités

- **Protection** : anti-raid, anti-bot, anti-lien, anti-spam, mots interdits, protection des salons, des rôles et des permissions
- **Modération** : ban, kick, mute, avertissements, blacklist, verrouillage des salons
- **Giveaways et tickets**
- **Confessions** : anonymes ou non, avec image et fil de commentaires
- **Rangs** : rôles selon les messages, le temps en vocal ou les invitations
- **Rôles** : menu de rôles, rôles personnalisés, rôle soutien
- **Salons** : vocaux temporaires, vérification, message de bienvenue, logs
- **Copie de serveur** : enregistre un serveur dans un fichier et le recharge ailleurs

## Installation

Il faut [Node.js](https://nodejs.org) 22 ou plus récent.

1. Crée une application sur le [portail développeur Discord](https://discord.com/developers/applications).
2. Dans l'onglet **Bot**, copie le token et active les intents **Presence**, **Server Members** et **Message Content**.
3. Copie `.env.example` sous le nom `.env` et colle ton token après `DISCORD_TOKEN=`.
4. Lance le bot :

```
npm install
npm start
```

Sous Windows, tu peux aussi double-cliquer sur `lancer.bat`.

Invite ensuite le bot avec la permission **Administrateur**, puis place son rôle tout en haut de la liste des rôles.

> Ne partage jamais ton fichier `.env`.

## Configuration

Les réglages généraux sont dans `config.js`. Relance le bot après chaque changement.

| Réglage | Rôle |
| --- | --- |
| `langue` | `'fr'`, `'en'` ou `'es'` |
| `prefixe` | Préfixe par défaut des commandes |
| `statut.etat` | `'online'`, `'idle'`, `'dnd'` ou `'invisible'` |
| `statut.liens` | Liens ou textes affichés à tour de rôle dans le statut |
| `statut.secondes` | Temps entre deux liens (5 minimum) |
| `lienInvitation` | Lien donné par `+invitebot` (vide : lien créé automatiquement) |
| `minutesVerifSoutien` | Temps entre deux vérifications du rôle soutien |

Exemple :

```js
statut: {
  etat: 'dnd',
  liens: ['discord.gg/mon-serveur', 'monsite.fr'],
  secondes: 10,
},
```

Les réglages de chaque serveur se font sur Discord, avec `+config` pour les voir et `+set clé valeur` pour les modifier.

## Commandes

`+help` affiche toutes les commandes par catégorie, et `+help commande` en explique une seule. Presque toutes sont réservées aux administrateurs.

| Commande | Effet |
| --- | --- |
| `+protect` | Voir et régler les protections |
| `+wl @membre` | Ajouter un membre ou un bot de confiance |
| `+punish derank/kick/ban` | Choisir la sanction des protections |
| `+giveaway 1h 1 Nitro` | Lancer un giveaway |
| `+guild moi/ici/id/off` | Choisir la guild (tag de serveur) qui donne le rôle soutien |
| `+ticket` | Envoyer le panneau des tickets |
| `+confession #salon` | Envoyer le panneau des confessions (elles arrivent dans le salon choisi) |
| `+confession bas on/off` | Remettre le panneau en bas du salon après chaque confession |
| `+logscreate` | Créer les salons de logs |
| `+save` | Enregistrer le serveur dans un fichier |
| `+load` | Remplacer le serveur par un serveur enregistré |

## Protections

Les protections les plus strictes sont désactivées au départ. Avant de les activer, ajoute tes bots et tes administrateurs de confiance avec `+wl`, sinon ils seront sanctionnés.

Seuls le propriétaire du serveur et les membres ajoutés avec `+wl` peuvent régler les protections du serveur.

## Messages personnalisés

Chaque fichier `offres/nom.json` devient une commande `+nom`. Copie `offres/exemple.json` pour créer le tien, et place tes images dans le même dossier.

## Données

Le bot enregistre ses données dans des fichiers `.json` et dans le dossier `backups/`. Ils sont exclus de Git, comme le fichier `.env`.

## Attention

- `+load` supprime tous les salons et les rôles du serveur, sans retour possible.
- `+dmall` envoie un message privé à tous les membres. Discord peut bloquer un bot qui en abuse.

## Licence

Ce projet est sous licence [MIT](LICENSE).
