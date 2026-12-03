# Rami – Règles du jeu

> Langue : français (brouillon, traduction non relue) · Version originale allemande : [regeln.md](regeln.md) · English: [rules.en.md](rules.en.md)
> Statut : brouillon v0.6 – règles maison définies par le responsable du projet. Pas des règles « officielles ». En cas de doute, la version allemande fait foi.

## 1. Matériel et joueurs

- 2 à 8 joueurs, **2 à 6 recommandés**.
- 2 jeux de rami de 55 cartes = **110 cartes** : 2 × 52 cartes (trèfle, pique, cœur, carreau ; 2–10, Valet, Dame, Roi, As) + **6 jokers**.
- **Avertissement à partir de 7 joueurs :** il ne reste que peu de cartes dans la pioche.

| Joueurs | distribuées (n × 12 + 1) | restant dans la pioche |
|---|---|---|
| 6 | 73 | 37 |
| 7 | 85 | 25 |
| 8 | 97 | 13 |

- **Ordre des couleurs :** trèfle ♣ > pique ♠ > cœur ♥ > carreau ♦.
  Il sert à trier la main et à poser un groupe (même valeur), afin que l’on voie clairement quelle carte un joker représente.

## 2. Distribution et ordre de jeu

- Les joueurs choisissent librement le premier donneur (p. ex. le plus âgé ou le plus jeune) ; l’app le demande. **En multijoueur**, il est tiré au sort.
- Le donneur change à chaque manche **dans le sens des aiguilles d’une montre**.
- Chaque joueur reçoit **12 cartes**. Le joueur **à gauche du donneur** reçoit **13 cartes**, commence et défausse d’abord une carte. **Cette première défausse compte comme son premier tour.**
- On joue **dans le sens des aiguilles d’une montre**.
- Les cartes restantes forment la **pioche**, face cachée ; les cartes défaussées forment la **défausse**, face visible.

## 3. Les 8 manches (contrats de manche)

| Manche | Contrat | Signification |
|---|---|---|
| 1 | Suite de 3 | une suite d’au moins 3 cartes |
| 2 | Groupe de 3 | un groupe de 3 cartes |
| 3 | 3/3 | une suite d’au moins 3 **et** un groupe de 3 |
| 4 | Suite de 4 | une suite d’au moins 4 cartes |
| 5 | Groupe de 4 | un groupe de 4 cartes |
| 6 | 4/4 | une suite d’au moins 4 **et** un groupe de 4 |
| 7 | Suite de 7 | une suite d’au moins 7 cartes |
| 8 | Main | après avoir pioché, 13 cartes : poser d’un coup 12 cartes en combinaisons valides quelconques et défausser la 13e |

Les combinaisons plus longues que demandé sont permises (l’option 9.5 peut le restreindre).
La liste des manches peut être librement modifiée avec l’option 9.13.

## 4. Déroulement d’un tour

1. **Piocher :** la carte du dessus de la pioche **ou** la carte du dessus de la défausse.
   - Une carte prise à la défausse ne doit pas forcément être utilisée tout de suite (option 9.7).
   - Elle ne peut **pas être redéfaussée pendant le même tour**.
2. **Poser / ajouter** (facultatif, voir section 5).
3. **Défausser :** chaque tour se termine en défaussant exactement une carte – **même quand on termine**.
   Conséquence : il faut toujours garder une carte à défausser.

Si la pioche est vide, la défausse est mélangée **sauf sa carte du dessus** et sert de nouvelle pioche ; la carte du dessus reste face visible.

**Manche sans gagnant :** quand la pioche est **vide pour la sixième fois**, la manche se termine sans que personne n’ait terminé. Tous les joueurs comptent leurs cartes restantes (section 8).

### 4.1 Minuteur de tour écoulé
Si le minuteur (option 9.3) arrive à zéro, l’app termine le tour automatiquement :
1. Si le joueur n’a pas encore pioché : piocher dans la **pioche**.
2. Défausser une carte **au hasard** de la main. Toute carte est possible, mais avec une pondération :

| Carte | Poids |
|---|---|
| carte isolée qui ne va dans aucune combinaison | 4 |
| carte faisant partie d’une combinaison possible | 2 |
| joker | 1 |

## 5. Poser (« ouvrir ») et ajouter

- Pendant le **premier tour de table** (premier tour de chaque joueur dans une manche), **personne ne peut ouvrir** (désactivable avec l’option 9.12).
- Le **contrat de la manche doit être posé d’un coup**.
- Après avoir ouvert, on peut – **dès le même tour** et aux tours suivants – **poser d’autres combinaisons** et **ajouter aux combinaisons des autres joueurs**, y compris avec des jokers.
- On peut **échanger des jokers** dès le tour où l’on ouvre.
- **Main :** dans les manches 1–7, on peut, à partir du deuxième tour de table, ouvrir et terminer en un seul tour (voir option 9.2).
- Les cartes valablement posées ou ajoutées ne peuvent **pas être reprises**.

## 6. Combinaisons

### 6.1 Suite
- Cartes d’**une seule couleur** qui se suivent sans interruption.
- L’As peut être placé **en bas** (A-2-3), **en haut** (Q-K-A) et **en faisant le tour** (K-A-2).
- La longueur n’est **pas limitée**. Une suite peut dépasser 13 cartes et se répéter (p. ex. … K-A-2 … K-A), ce qui est possible avec 2 jeux. L’option 9.6 limite cela.

### 6.2 Groupe
- Cartes de **même valeur**, **chaque couleur au plus une fois**.
- Un groupe de 4 contient donc les quatre couleurs.
- Il est posé dans l’ordre des couleurs ♣ ♠ ♥ ♦ ; un joker se place à la position de la couleur qu’il représente.

### 6.3 Jokers
- Un joker peut représenter n’importe quelle carte. Le joueur décide laquelle en posant ; un joker au bout d’une suite représente exactement la carte de ce bout (p. ex. le 4 dans joker-5-6-7).
- **Les jokers ne peuvent jamais être directement côte à côte** – ni dans les suites, ni dans les groupes. Au début ou à la fin d’une combinaison, ils sont permis.
- Groupe de 3 : **au plus 1 joker**. Groupe de 4 : **au plus 2 jokers**. Si un groupe de 3 passe à 4 cartes par un ajout, la limite pour 4 s’applique (au plus 2 jokers, pas côte à côte).
- Dans les suites (y compris en manche 7), le nombre n’est limité que par la règle « pas côte à côte ».
- **Échanger un joker :** seulement si l’on **a déjà ouvert soi-même** (y compris dans le même tour), et seulement contre **exactement la carte que le joker représente** – dans ses propres combinaisons comme dans celles des autres. Le joker récupéré ne doit pas forcément être posé tout de suite (option 9.4).
- Les jokers peuvent être **défaussés** et **pris** à la défausse (option 9.8).

## 7. Vérification et contestation

- **Par défaut :** l’app permet aussi les poses incorrectes. Un tour n’est vérifié que lorsqu’un joueur appuie sur **« Contester »**.
- On peut contester **jusqu’à ce que le joueur suivant pioche une carte**. Ensuite, le tour reste acquis, même s’il était incorrect.
- **Tour incorrect contesté :** le tour est **annulé sans pénalité**. Le joueur **garde la carte qu’il a piochée** et rejoue son tour.
- **Tour correct contesté (contestation injustifiée) :** c’est noté dans le journal de la partie, sans conséquence par défaut (option 9.10).
- **Option 9.9 :** vérification automatique – les poses incorrectes sont alors impossibles.

## 8. Décompte des points

- La manche se termine dès qu’un joueur termine.
- **Le joueur qui termine : 0 point.**
- Tous les autres marquent la somme de leurs cartes restantes en **points positifs** :

| Carte | Points |
|---|---|
| 2–10 | valeur faciale |
| Valet, Dame, Roi | 10 |
| As | 11 |
| Joker | 50 |

- Après 8 manches, le joueur qui a **le moins de points** gagne.
- **Égalité :** points égaux = même place.

### 8.1 Un joueur quitte la partie

**En jouant dans l’app (en local et en multijoueur) :**
- Quitter la partie est considéré comme du jeu déloyal.
- À la fin de la partie, le joueur reçoit **500 points de plus que le total du plus mauvais joueur encore en jeu** et finit donc dernier.
- Le départ est enregistré dans le compte du joueur. **Plus de 6 parties en ligne quittées au cours des 3 derniers mois** → marque visible (⚠ à côté du nom), sans autre conséquence. Seul le jeu en ligne compte, car le serveur y constate lui-même le départ (départ volontaire, 5 minutes d’absence, 3 tours manqués) ; les parties locales sont enregistrées mais ne comptent pas pour la marque.
- Les autres joueurs continuent. S’il ne reste **qu’un seul joueur**, la partie se termine immédiatement.
- Joueurs invités : rien n’est enregistré sur le serveur.

**En comptant les points d’une vraie partie (marqueur de points) :**
- Bouton **« Un joueur est parti »**.
- Pas de points de pénalité, pas d’enregistrement, pas de marque.
- Le joueur **ne figure pas au classement final**, puisqu’il a abandonné.

## 9. Règles optionnelles

Chaque option peut être activée ou désactivée individuellement.

| N° | Option | Par défaut |
|---|---|---|
| 9.1 | **Rami voleur :** les combinaisons posées – y compris celles des autres joueurs – peuvent être réarrangées ; on peut séparer des suites ou en prendre des cartes isolées pour ses propres combinaisons. Chaque combinaison doit ensuite encore compter au moins 3 cartes qui se suivent. Un joker ne peut pas être déplacé (il garde sa carte), seulement échangé. Détails ci-dessous. | désactivée |
| 9.2 | **Bonus « main » :** si un joueur pose tout d’un coup et termine dans les manches 1–7, **les cartes restantes de tous les autres joueurs comptent double**. Pas en manche 8. | désactivée |
| 9.3 | **Minuteur de tour :** limite de temps par tour, réglable (par défaut **60 secondes**). Facultatif en local, obligatoire en multijoueur. À l’expiration, voir 4.1. | local désactivé / en ligne activé |
| 9.4 | Un joker échangé doit être posé dans le même tour. | désactivée |
| 9.5 | Pour ouvrir, les combinaisons doivent avoir exactement la longueur exigée. | désactivée |
| 9.6 | **Longueur des suites limitée :** 13 cartes au plus, aucune carte en double dans une suite. | désactivée |
| 9.7 | Une carte prise à la défausse doit être utilisée dans le même tour. | désactivée |
| 9.8 | Les jokers ne peuvent pas être défaussés / pas être pris à la défausse. | désactivée |
| 9.9 | Vérification automatique de chaque tour au lieu de « Contester ». | désactivée |
| 9.10 | Points de pénalité pour une contestation injustifiée (5 par défaut, réglable), ajoutés au score de cette manche. | désactivée |
| 9.11 | **Règles spéciales pour la manche 8**, activables individuellement : **(a)** points doublés en manche 8 ; **(b)** pas de prise à la défausse en manche 8 ; **(c)** ouverture permise dès le premier tour de table en manche 8. | toutes désactivées |
| 9.12 | **Autoriser l’ouverture au premier tour de table.** | désactivée (= l’interdiction s’applique) |
| 9.13 | **Liste des manches librement modifiable :** définir soi-même les contrats, le nombre et l’ordre des manches (variantes personnalisées). | désactivée (= 8 manches standard) |
| 9.14 | **Mode entraînement :** cartes visibles et conseils pour débutants. Ne compte pas pour les statistiques. Détails ci-dessous. | désactivée |

### 9.1 Le rami voleur en détail

- Seul un joueur qui **a déjà ouvert lui-même** (y compris dans le même tour) peut réarranger.
- Le **contrat de la manche** doit être posé depuis **sa propre main** au moment d’ouvrir ; les cartes de la table ne comptent pas pour cela.
- Les cartes prises sur la table doivent **retourner sur la table dans le même tour** – dans des combinaisons nouvelles ou existantes. Les prendre en main n’est pas permis.
- À la fin du tour, **chaque combinaison sur la table doit être valide**. Une combinaison peut aussi être **entièrement défaite** si toutes ses cartes se retrouvent dans d’autres combinaisons.
- Exemples : couper une suite (3-4-5-6-7-8 → 3-4-5 et 6-7-8), prendre les cartes au bout d’une suite tant qu’il reste 3 cartes qui se suivent, prendre une carte d’un groupe de 4.
- Un **joker ne se déplace pas** : il ne peut ni être pris sur la table ni être déplacé dans une autre combinaison, et il **garde sa carte**. On peut réarranger les cartes autour de lui tant qu’il représente ensuite la même carte (p. ex. 5♥ 6♥ ★ 8♥ 9♥ 10♥ avec ★ = 7♥ → 5♥ 6♥ ★ et 8♥ 9♥ 10♥). Il ne quitte la table que par un échange (6.3).
- Les combinaisons nouvellement formées appartiennent au joueur qui les construit ; celles qui sont modifiées gardent leur propriétaire.
- Un joueur qui **termine** de cette façon gagne la manche comme d’habitude – à condition qu’il lui reste une carte à défausser.

### 9.14 Le mode entraînement en détail

- **Cartes visibles :** toutes les mains sont visibles par tous ; il n’est pas nécessaire de passer l’appareil face cachée.
- **Conseils :** les combinaisons dans la main sont signalées ; l’app indique si vous pouvez ouvrir ou ce qui vous manque encore ; les coups incorrects sont expliqués immédiatement (vérification automatique comme en 9.9) ; un conseil de défausse ; lors d’un ajout, les combinaisons de la table qui conviennent sont signalées.
- La partie est comptée normalement, mais **ne compte ni pour les statistiques ni pour le classement**, et elle est marquée « Entraînement » dans la liste.
