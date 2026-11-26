# CLAUDE.md — Liquid Glass Web Lab

## 1. Présentation du projet

### Nom du projet
**Liquid Glass Web Lab**

### Vision

Ce projet est un laboratoire expérimental dédié à l'exploration, la conception et l'implémentation du Liquid Glass sur le Web.

L'objectif est d'étudier jusqu'où les technologies Web modernes permettent de reproduire et même d'explorer les comportements visuels du Liquid Glass, notamment ceux popularisés par Apple dans ses interfaces récentes.

Il ne s'agit pas simplement d'appliquer du `backdrop-filter: blur()` à quelques composants.

Nous voulons expérimenter la création d'un véritable système de matériaux visuels inspirés du verre : transparence, réfraction, distorsion, reflets lumineux, profondeur, fusion des surfaces et interactions dynamiques.

Le projet doit également permettre d'observer comment une interface Web complète peut être transformée par cette approche esthétique.

---

## 2. Objectifs principaux

Le laboratoire doit répondre à quatre grandes questions :

1. Jusqu'où peut-on reproduire le Liquid Glass avec HTML et CSS ?
2. Quels effets nécessitent SVG, Canvas ou WebGL ?
3. Peut-on construire une bibliothèque de composants Liquid Glass réutilisables ?
4. Quel serait le résultat d'une refonte complète d'une application Web avec ce langage visuel ?

L'approche doit être expérimentale, progressive et documentée.

Ne pas chercher à reproduire Apple pixel par pixel. S'inspirer de ses principes visuels tout en développant notre propre interprétation.

---

## 3. Direction artistique

### Principes visuels

L'interface doit explorer les caractéristiques suivantes :

- Transparence naturelle.
- Flou de l'arrière-plan.
- Réfraction et déformation optique.
- Reflets lumineux.
- Bordures translucides.
- Profondeur et superposition des surfaces.
- Dégradés lumineux.
- Effets de lumière ambiante.
- Animations fluides.
- Interactions sensibles au mouvement du curseur.
- Surfaces vitrées qui semblent réagir à leur environnement.

### Références

Étudier particulièrement :

- Apple Liquid Glass.
- visionOS.
- Glassmorphism.
- Interfaces spatiales.
- Interfaces utilisant des shaders WebGL.

Attention : ne pas confondre Glassmorphism et Liquid Glass. Le premier constitue une référence visuelle, tandis que notre expérimentation doit chercher à aller plus loin dans la simulation des propriétés optiques.

### Identité visuelle

Privilégier :

- Une interface moderne et immersive.
- Des fonds riches en couleurs et en profondeur.
- Des surfaces vitrées bien différenciées.
- Une typographie nette et lisible.
- Des contrastes maîtrisés.
- Des animations discrètes et naturelles.

Ne pas tomber dans l'excès de transparence, les effets lumineux permanents ou les interfaces surchargées.

---

## 4. Architecture du laboratoire

Le laboratoire doit être organisé en plusieurs espaces.

### A. Playground — Expérimentation visuelle

Créer un espace permettant d'expérimenter les différents paramètres du matériau Liquid Glass.

Il doit permettre de modifier visuellement :

- Intensité du flou.
- Niveau de transparence.
- Saturation.
- Intensité des reflets.
- Épaisseur des bordures.
- Intensité de la distorsion.
- Couleur du matériau.
- Rayon des coins.
- Ombres et profondeur.
- Intensité des effets lumineux.

Les modifications doivent être visibles immédiatement.

Prévoir plusieurs arrière-plans afin de tester le comportement des composants dans différents environnements : clair, sombre, coloré, photographique et dégradé.

### B. Component Gallery — Bibliothèque de composants

Construire une bibliothèque de composants Liquid Glass réutilisables.

Composants à expérimenter :

**Navigation**
- GlassNavbar
- GlassDock
- GlassSidebar
- GlassTabBar

**Actions**
- GlassButton
- GlassIconButton
- GlassToggle
- GlassSwitch
- GlassSegmentedControl

**Conteneurs**
- GlassCard
- GlassPanel
- GlassContainer
- GlassPopover

**Interactions**
- GlassModal
- GlassDropdown
- GlassTooltip
- GlassContextMenu

**Formulaires**
- GlassInput
- GlassSearch
- GlassSelect

Chaque composant doit posséder une démonstration visuelle et plusieurs états : normal, hover, active, focus et disabled lorsque cela s'applique.

### C. Effects Lab — Laboratoire des effets optiques

C'est une partie particulièrement importante du projet.

Expérimenter séparément les différentes techniques de rendu.

**CSS**
- backdrop-filter.
- mix-blend-mode.
- gradients.
- box-shadow.
- pseudo-elements.
- transitions et animations.

**SVG**
- feTurbulence.
- feDisplacementMap.
- feGaussianBlur.
- filtres personnalisés.
- cartes de déplacement.

**WebGL / Shaders**
- Réfraction simulée.
- Distorsion des textures.
- Déformation des coordonnées UV.
- Reflets lumineux.
- Effets dépendant de la position du curseur.
- Simulation de surfaces courbes.

Ne pas utiliser WebGL systématiquement. Chaque technique doit être évaluée en fonction de son utilité, de son coût et de sa complexité.

### D. Full Interface Redesign — Refonte complète

Créer une interface Web complète utilisant exclusivement notre langage visuel Liquid Glass.

Cette interface doit servir de démonstration réelle de la bibliothèque construite.

Elle doit comprendre :

- Une navigation complète.
- Une sidebar ou un système de navigation flottant.
- Un tableau de bord.
- Des cartes de statistiques.
- Des graphiques.
- Des tableaux de données.
- Des formulaires.
- Des fenêtres modales.
- Des menus contextuels.
- Des notifications.
- Des interactions entre les différents composants.

L'interface ne doit pas ressembler à une simple page de démonstration. Elle doit donner l'impression d'être une véritable application prête à être utilisée.

---

## 5. Approche technique

### Philosophie

Adopter une architecture progressive.

Ne pas commencer directement par les shaders complexes.

Commencer par identifier ce qui est réalisable nativement en CSS, puis introduire SVG et WebGL uniquement lorsque les résultats CSS ne sont pas suffisants.

### Technologies envisageables

- React ou Next.js selon le projet existant.
- TypeScript.
- CSS moderne.
- SVG Filters.
- Canvas API si nécessaire.
- WebGL pour les effets optiques avancés.
- Three.js si son utilisation apporte une réelle valeur.
- Framer Motion ou une solution légère pour les animations si nécessaire.

Ne pas multiplier les dépendances inutilement.

### Architecture des matériaux

Concevoir un système centralisé de matériaux.

Exemple conceptuel :

```ts
type GlassMaterial = {
  blur: number;
  opacity: number;
  saturation: number;
  distortion: number;
  refraction: number;
  reflection: number;
  borderOpacity: number;
  radius: number;
  depth: number;
};
```

Prévoir plusieurs variantes de matériaux :

- Regular Glass
- Clear Glass
- Frosted Glass
- Liquid Glass
- Deep Glass

Ces variantes doivent avoir des caractéristiques visuelles distinctes.

Les composants doivent pouvoir recevoir un matériau en propriété sans devoir réimplémenter les effets.

---

## 6. Expérimentation et comparaison

Le projet doit permettre de comparer différentes implémentations d'un même composant.

Par exemple :

**Glass Card**

1. Version CSS uniquement.
2. Version CSS avec gradients et reflets.
3. Version SVG avec distorsion.
4. Version WebGL avec réfraction simulée.

Pour chaque version, documenter :

- La qualité visuelle.
- La complexité technique.
- Les performances.
- La compatibilité navigateur.
- Les limitations.
- Les cas d'utilisation recommandés.

L'objectif est de comprendre les avantages et les inconvénients de chaque approche.

Ne pas déclarer une implémentation meilleure uniquement parce qu'elle utilise une technologie plus complexe.

---

## 7. Performance et compatibilité

La qualité visuelle ne doit jamais être obtenue au détriment de l'expérience utilisateur.

Prendre en compte :

- Les smartphones d'entrée de gamme.
- Les navigateurs modernes.
- Les écrans haute résolution.
- Les différentes densités de pixels.
- Les performances GPU.
- Les animations.
- Les surfaces superposées.
- La consommation de ressources.

Prévoir :

- Des alternatives sans backdrop-filter.
- Des solutions de repli pour les effets SVG.
- Une réduction des effets sur les appareils moins performants.
- Une prise en charge de prefers-reduced-motion.
- Une gestion correcte du contraste et de la lisibilité.

Ne jamais supposer qu'un effet fonctionne de manière identique sur tous les navigateurs.

---

## 8. Expérience utilisateur

Le Liquid Glass ne doit pas être utilisé partout sans réflexion.

Conserver une hiérarchie visuelle claire.

Les éléments interactifs doivent être immédiatement identifiables.

Les textes doivent rester lisibles quel que soit l'arrière-plan.

Les effets doivent renforcer la compréhension de l'interface et non la compliquer.

Porter une attention particulière aux transitions entre les surfaces, à la profondeur et à la cohérence des interactions.

---

## 9. Méthodologie de développement

Travailler par étapes.

### Phase 1 — Exploration

- Examiner le projet existant.
- Identifier les technologies disponibles.
- Étudier les références visuelles.
- Identifier les techniques nécessaires.
- Définir l'architecture du laboratoire.

Ne pas commencer par une refonte complète.

### Phase 2 — Premier moteur de matériaux

- Créer les premiers matériaux CSS.
- Expérimenter les transparences.
- Ajouter les reflets.
- Ajouter les ombres.
- Tester les arrière-plans.
- Centraliser les paramètres.

### Phase 3 — Effets avancés

- Explorer les filtres SVG.
- Tester les déformations.
- Expérimenter la réfraction.
- Explorer WebGL et les shaders.
- Comparer les différentes approches.

### Phase 4 — Bibliothèque de composants

- Construire les composants réutilisables.
- Définir leurs variantes.
- Ajouter les interactions.
- Tester les différents états.
- Documenter leur utilisation.

### Phase 5 — Refonte complète

- Concevoir une interface cohérente.
- Réutiliser les composants.
- Appliquer les matériaux.
- Construire les interactions.
- Vérifier l'expérience globale.

### Phase 6 — Optimisation

- Tester les performances.
- Corriger les problèmes de rendu.
- Vérifier la compatibilité.
- Améliorer l'accessibilité.
- Documenter les limitations.

---

## 10. Règles de travail pour l'agent

Tu dois te comporter comme un ingénieur Front-end spécialisé dans le rendu graphique et l'expérimentation des interfaces.

Quelques règles impératives :

1. Comprendre avant d'implémenter.
2. Expérimenter avant de généraliser.
3. Ne pas multiplier les dépendances.
4. Ne pas simuler des fonctionnalités qui ne fonctionnent pas réellement.
5. Ne pas confondre un simple flou avec une véritable simulation de réfraction.
6. Documenter les techniques utilisées.
7. Tester les composants dans plusieurs environnements.
8. Privilégier les composants réutilisables.
9. Éviter les effets visuels qui nuisent à la lisibilité.
10. Ne pas réaliser toute l'application dans un seul composant.
11. Ne pas sacrifier les performances pour obtenir un effet visuel.
12. Ne pas réécrire inutilement une architecture déjà fonctionnelle.

Si le projet contient déjà du code, commence par l'analyser et conserve ce qui peut être réutilisé.

Ne prends pas de décisions irréversibles sans nécessité.

---

## 11. Livrables attendus

À terme, nous devons disposer de :

- Un laboratoire Liquid Glass fonctionnel.
- Un Playground interactif.
- Une bibliothèque de composants réutilisables.
- Un laboratoire d'effets optiques CSS, SVG et WebGL.
- Une interface complète réalisée avec notre système.
- Une documentation technique.
- Une comparaison des différentes techniques.
- Des recommandations concernant les performances et la compatibilité.

---

## 12. Objectif final

Le résultat doit démontrer qu'il est possible de concevoir une expérience Web complète autour d'un système de matériaux inspiré du Liquid Glass.

Nous ne cherchons pas uniquement à reproduire une esthétique.

Nous voulons comprendre les mécanismes techniques, expérimenter les possibilités des navigateurs, identifier les limites actuelles et construire un système de composants qui pourra éventuellement être réutilisé dans de futurs projets.

**La priorité est l'expérimentation, la qualité du rendu et la compréhension technique.**

Ne cherche pas à terminer rapidement. Cherche à produire quelque chose de techniquement intéressant, visuellement remarquable et réellement fonctionnel.