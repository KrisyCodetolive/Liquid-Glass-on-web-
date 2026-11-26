# Liquid Glass Lab

Laboratoire d'expérimentation du **Liquid Glass sur le web** (transparence, réfraction, reflets, mouvements « liquides »), appliqué à la refonte de l'interface **Genius Pay** (API de paiement et de transfert d'argent).

Le projet répond à une question : *pourquoi cet effet, si présent sur iOS, est-il si rare sur le web ?* Chaque page explore une technique différente et ses limites. Le brief complet du laboratoire est dans [claude.md](claude.md).

HTML, CSS et JavaScript « vanilla » : aucune dépendance, aucun build.

---

## Lancer le projet

```bash
./lancer.sh                  # ouvre tabbar.html
./lancer.sh lock.html        # ouvre une page précise
./lancer.sh dashboard.html 9000   # page + port
```

Le script sert le dossier sur `http://localhost:8765` et ouvre Chrome. Il est nécessaire avec Chrome installé en Flatpak, qui n'a pas accès à `~/Bureau` en `file://`. Ctrl+C arrête le serveur.

Sans le script : `python3 -m http.server 8765`, puis ouvrir `http://localhost:8765/lock.html`.

---

## Les pages

| Page | Expérience | Technique principale |
|---|---|---|
| [lock.html](lock.html) | **04 · Écran d'accueil (lock screen)** : notifications, volume collecté, top apps | Verre CSS + réfraction SVG |
| [dashboard.html](dashboard.html) | **03 · Tableau de bord** d'une application | Verre CSS + réfraction SVG |
| [tabbar.html](tabbar.html) | **02 · Barre de tabs** avec goutte de sélection | WebGL2 (shader) |
| [index.html](index.html) | **01 · Pile** : bouton « + », pop-up, éléments empilés | CSS + filtre SVG |

Le parcours principal est **lock.html → dashboard.html** : un clic sur une application ouvre son tableau de bord, et le bouton de l'application (en haut à droite du tableau de bord) ramène à l'écran d'accueil.

### 04 · Écran d'accueil — `lock.html`
- **Volume collecté** : grande capsule de verre centrale (somme de toutes les applications), qui s'incline légèrement vers le curseur.
- **Top apps** : la liste des applications. « + Nouvelle » crée une application, qui est mémorisée.
- **Notifications** : panneau avec son état vide.
- **Barre du haut** : interrupteur de thème et profil.
- **En bas** : le bouton « Obtenir vos clés API ».

### 03 · Tableau de bord — `dashboard.html`
- **Barre du haut** : recherche (Ctrl/⌘ K, filtre les transactions), bouton « Personnaliser », interrupteur de thème, notifications, application courante.
- **Carte Genius Pay** : solde disponible, collecté, en attente, puce et numéro masqué. Un clic la retourne avec une goutte qui s'étend, et le dos affiche le **code marchand**. « Copier le code » la remet à l'endroit.
- **Actions rapides** : Retirer, Clés API, Docs. Le bouton « + » permet d'en épingler d'autres (8 disponibles).
- **Volume encaissé** : courbes lissées et animées (Semaine / Mois / Année). Les boutons-tags affichent ou masquent les courbes (seul Volume est visible par défaut). Au survol, un point suit chaque courbe visible, avec une petite carte de valeurs.
- **Dernières transactions** de l'application.
- **Personnaliser** : mode édition façon écran d'accueil iOS. Les widgets frémissent ; on peut les glisser-déposer sur deux colonnes, les retirer (−), en ajouter depuis un tiroir, ou réinitialiser. La disposition est mémorisée.

### 02 · Barre de tabs — `tabbar.html`
Rendu entièrement en **WebGL2**. La réfraction est exacte, car le shader dessine lui-même le fond. Une goutte de sélection s'étire entre les onglets, et le bouton « + » se transforme en menu par un col liquide (union lisse de deux SDF). Les réglages sont modifiables en direct depuis la console, par exemple `LG.dropStrength = 30`.

### 01 · Pile — `index.html`
La première expérience : bouton « + » en verre, pop-up qui naît du bouton (animation FLIP) et éléments qui s'empilent.

---

## Organisation des fichiers

```
lock.html  lock.css  lock.js        Écran d'accueil
dashboard.html  dashboard.css  dashboard.js   Tableau de bord (et système de design partagé)
apps.js                             Données des applications, partagées par lock et dashboard
icons.js                            Icônes Iconly « Bulk » (+ icône « App » maison)
tabbar.html  tabbar.js              Expérience WebGL2
index.html  style.css  app.js       Première expérience (pile)
fonts/                              Polices auto-hébergées + licences
lancer.sh                           Serveur local + ouverture de Chrome
claude.md                           Brief du laboratoire
```

- **`dashboard.css`** contient aussi le système de design partagé (variables, matériau de verre, interrupteur, puces d'icônes) : `lock.html` le charge, puis ajoute `lock.css`.
- **`lock.js`** reprend à l'identique trois blocs de `dashboard.js` : le moteur de réfraction, les pastilles « gouttes » et le toast. Il a été assemblé à partir de ce fichier : en cas de modification de ces blocs, il faut reporter le changement dans les deux fichiers.

---

## Comment c'est construit

### Le matériau « verre »
Toute surface `.glass` combine :
1. **`backdrop-filter`** : flou et saturation de ce qui est derrière ;
2. un **fond translucide** et un **liseré** d'un pixel, avec des ombres intérieures pour l'épaisseur ;
3. un **reflet de bord** (`::before`, masque) dont l'intensité se règle avec `--rim` ;
4. une **ombre portée** douce.

Les variables de thème (`--glass`, `--card`, `--tint1`, `--tint2`, `--line`, `--shadow`…) sont définies pour `:root` (sombre) et `[data-theme="light"]` (clair).

### La réfraction
Pour chaque élément `[data-glass]`, le JavaScript dessine sur un `<canvas>` une **carte de déplacement** : la normale du bord arrondi, avec un profil convexe. Cette carte alimente un filtre SVG `feDisplacementMap`, appliqué au fond via `backdrop-filter: url(#…)`. Le contenu réfracté est donc **la vraie page** : le HTML reste vivant, sélectionnable et accessible.

- Les réglages par type de surface sont dans l'objet `KINDS` (`panel`, `pill`, `lens`, `knob`) : largeur du biseau, force et aberration chromatique.
- La taille CSS des éléments animés ne change jamais, sinon la carte serait recalculée à chaque image : on n'anime que `transform`.
- Les petites franges colorées (aberration) sont désactivées sur les pastilles, car elles assombrissaient le verre posé dans une carte semi-transparente.

### Le mouvement « liquide »
Les pastilles (menu, sélecteurs, interrupteur) sont pilotées par des **ressorts** et non par des durées fixes. La pastille gonfle sur place (`GROW_MS`, `GROW_SCALE`), son avant part, son arrière suit (`FOLLOW_LAG`), puis elle se dégonfle en arrivant. Les réglages sont en haut du bloc « 2. Pastille » de `dashboard.js`.

### Les courbes
Les échantillons sont lissés par une spline Catmull-Rom convertie en courbes de Bézier. Le point qui suit le curseur est calculé sur la **même spline**, il reste donc exactement sur la courbe. Le changement de période se fait par un morphing des données.

---

## Raccourcis et liens utiles

| Action | Où |
|---|---|
| **L** : afficher / masquer les réglages du labo (réfraction ou CSS seul, police) | dashboard |
| **Ctrl/⌘ K** : rechercher une transaction | dashboard |
| **Échap** : fermer une fenêtre, sortir du mode édition | partout |
| **Tab** + **flèches** : suivre les points d'une courbe, déplacer un widget en mode édition (Suppr pour le retirer) | dashboard |
| **Entrée** sur la carte : la retourner | dashboard |

Pour changer la touche des réglages du labo, il faut modifier `LAB_KEY` dans `dashboard.js` (`'*'` = n'importe quelle touche).

**Liens de test**, à ajouter à l'adresse :
- `lock.html#light` : thème clair.
- `dashboard.html?app=<id>` : ouvre une application.
- `dashboard.html#light`, `#edit`, `#tray`, `#lab`, `#flip`, `#qa`, `#year`, `#nav3`, `#hover`, `#font2` : thème clair, mode édition, tiroir de widgets, réglages, carte retournée, actions rapides, période Année, 4ᵉ item du menu, survol de la carte, 3ᵉ police.

---

## Données

`apps.js` expose `window.LGApps` (`load`, `add`, `get`, `current`, `setCurrent`). Une application a la forme suivante :

```js
{ id: 'cine2babi', name: 'Ciné2Babi', tx: 0, xof: 0, pending: 10,
  code: 'GP-7K42-QX9M', last4: '4248',
  transactions: [{ id: 'STUDY-625c1874eb2e', d: '18/11 · 08:45', amt: 1000, st: 'En attente' }] }
```

Toutes les données sont des **données de démonstration**, enregistrées dans le navigateur. Pour brancher l'API Genius Pay, il faut remplacer ces fonctions en gardant la même structure. Les courbes viennent de `makeData()` dans `dashboard.js`.

Clés `localStorage` utilisées :

| Clé | Contenu |
|---|---|
| `lg-apps` | Les applications |
| `lg-app` | L'application courante |
| `lg-dash-theme` | Le thème, partagé par lock et dashboard |
| `lg-dash-font` | La police choisie |
| `lg-dash-layout` | La disposition des widgets |
| `lg-dash-qa` | Les actions rapides épinglées |
| `lg-theme` | Le thème de `tabbar.html` |
| `lg-stack` | Les éléments de `index.html` |

Pour repartir de zéro, il suffit de vider le stockage du site dans les outils de développement.

---

## Compatibilité et limites

- **La réfraction SVG** (`backdrop-filter: url()`) ne fonctionne que dans **Chromium** (Chrome, Edge, Brave…). Firefox et Safari affichent la version « CSS seul » (flou et transparence), sans déformation. C'est une des raisons pour lesquelles le Liquid Glass est rare sur le web.
- **WebGL** (`tabbar.html`) réfracte parfaitement ce qu'il dessine lui-même, mais pas le reste de la page HTML : le verre ne peut pas « voir » le DOM sans le transformer d'abord en image.
- **Sur un fond uni**, la réfraction n'a rien à déformer : elle se lit surtout sur les bords et sur les éléments qui passent sous une pastille.
- **Accessibilité** : `prefers-reduced-motion` coupe les animations, `prefers-reduced-transparency` remplace le verre par un fond plein. Les contrôles ont des rôles ARIA et fonctionnent au clavier.
- **Tests** : faits en Chrome, en version desktop. La version mobile (barre de menu en bas) n'a pas été testée sur un vrai appareil.

---

## Crédits et licences

- **Icônes** : [Iconly](https://iconly.pro), set « Bulk », © Piqo Design, licence **CC BY 4.0**, via le paquet `react-iconly` 2.2.10 (MIT). L'icône « App » est un dessin maison dans le même style.
- **Polices**, toutes sous licence **SIL Open Font License 1.1** (textes dans [fonts/](fonts/)) : Manrope (par défaut), Instrument Sans, Plus Jakarta Sans, Geist et Geist Mono. Sur les appareils Apple, l'option « Système » utilise SF Pro. Le fichier `instrument-serif-latin-400-italic.woff2` n'est plus utilisé et peut être supprimé.
- **Genius Pay** : les noms et contenus de démonstration viennent de l'interface d'origine, à des fins de maquette.
