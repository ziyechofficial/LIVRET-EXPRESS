# LIVRET EXPRESS

Plateforme professionnelle de gestion logistique et de livraison pour les commerçants au Tchad.

## Socle technique (Étape 1)

- **Framework** : Next.js (App Router), React, TypeScript
- **Style** : Tailwind CSS (identité vert forêt, vert émeraude et orange ambre)
- **Mobile** : Préparation PWA (`public/manifest.json` et `public/sw.js`)
- **Backend / Base de données** : Prêt pour Supabase (PostgreSQL, Auth, Storage, sans ORM redondant)

## Profils prévus dans l'architecture

1. `direction` — Direction
2. `admin` — Administrateur (inclut les opérations d'entrepôt selon permissions)
3. `merchant_standard` — Commerçant Standard
4. `merchant_pro` — Commerçant PRO
5. `merchant_pro_max` — Commerçant PRO MAX
6. `closer` — Closer (agent de confirmation)
7. `courier` — Livreur

## Fichiers visuels à fournir avant l'intégration finale

- Placez le fichier original du logo **LIVRET EXPRESS** dans `public/images/logo-livret-express.png`.
- Placez les icônes PWA (`icon-192x192.png` et `icon-512x512.png`) dans `public/icons/`.

## Commandes locales (une fois Node.js installé)

```bash
npm install
npm run dev
```
