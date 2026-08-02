# Sources officielles — système de week-end V48

La V48 conserve la structure réglementaire validée en V47 et ajoute une
couche d’ingénieur de course et d’objectifs jouables. Les règles ci-dessous
ont été revérifiées le 1er août 2026.

La V48 reprend la logique générale d’un week-end de Formule 1 à partir de
sources publiques officielles. Le système a été adapté aux quatre circuits et
aux huit voitures d’APEX FORMULA. Il ne copie ni le code, ni les ressources, ni
l’interface d’un jeu EA SPORTS.

## Références utilisées

- [EA SPORTS — F1 22, structure du week-end](https://www.ea.com/able/resources/f1-22/steam/weekend-structure) : référence pour l’organisation d’un événement en sessions et la navigation depuis un hub de week-end. La V48 reprend le principe de choisir une session puis de la piloter ou de la simuler avec sa propre interface.
- [Formula 1 — guide du week-end de Grand Prix](https://www.formula1.com/en/latest/article/the-beginners-guide-to-the-formula-1-weekend.5RFZzGXNhEi9AEuMXwo987) : référence pour l’ordre FP1, FP2, FP3, qualifications et Grand Prix du format Standard.
- [Formula 1 — guide du Sprint](https://www.formula1.com/en/latest/article/the-beginners-guide-to-the-f1-sprint.55yJBEiF7vYkZEwSV9lZJ9) : référence pour l’ordre FP1, Sprint Qualifying, Sprint, qualifications principales et Grand Prix, ainsi que pour le barème Sprint 8–7–6–5–4–3–2–1.
- [FIA — calendrier Sprint 2026](https://www.fia.com/news/fia-and-formula-1-announce-2026-sprint-calendar) : référence pour proposer Silverstone en format Sprint parmi Spa, Monaco, Monza et Silverstone.
- [Formula 1 — guide des pneus](https://www.formula1.com/en/latest/article/the-beginners-guide-to-f1-tyres.61SvF0Kfg29UR2SPhakDqd) : référence pour les familles Soft, Medium, Hard, Intermediate et Wet, les allocations Standard/Sprint et la sélection selon la météo.
- [FIA — fonctionnement du parc fermé](https://www.fia.com/news/fia-insights-parc-life-how-fias-parc-ferme-regulations-make-sure-car-qualifies-one-races) : référence pour verrouiller le setup de SQ1 au Sprint, rouvrir ensuite les réglages, puis les verrouiller de Q1 au Grand Prix.
- [FIA — Règlement sportif F1 2026, section B](https://www.fia.com/system/files/documents/fia_2026_f1_regulations_-_section_b_sporting_-_iss_07_-_2026-06-25.pdf) : référence pour le seuil de classement à 90 % arrondi à l’entier inférieur, la règle des deux spécifications de pneus secs et les ajustements encore autorisés sous parc fermé.
- [Formula 1 — Grand Prix de Monaco 2026](https://www.formula1.com/en/latest/article/need-to-know-the-most-important-facts-stats-and-trivia-ahead-of-the-2026-monaco-grand-prix.1dphiN7qz6fiI4sm4MaC4V) : confirmation du retour au format classique en 2026 après l’expérience des deux arrêts obligatoires en 2025.
- [Formula 1 — calendrier Sprint 2026](https://www.formula1.com/en/latest/article/formula-1-and-fia-announce-2026-sprint-calendar.3PyLPAazrBNe8kQIS3wOfY) : confirmation que Silverstone accueille un Sprint 2026 et que l’ordre est FP1, Sprint Qualifying, Sprint, qualifications puis Grand Prix.
- [EA SPORTS — F1 25, mode Carrière et pack Saison 2026](https://www.ea.com/games/f1/f1-25/features/career-mode) : référence fonctionnelle pour les programmes d’essais et les objectifs de course, sans reproduction de ressources propriétaires.
- [FIA — règlements F1 2026](https://www.fia.com/regulation/category/110) : index officiel de la Section B sportive, Issue 07 du 25 juin 2026.

## Adaptations propres à APEX FORMULA

Le jeu comporte huit voitures au lieu d’une grille complète. Les éliminations
ont donc été mises à l’échelle tout en conservant trois parties :

- Q1 ou SQ1 : 8 voitures ;
- Q2 ou SQ2 : 6 voitures ;
- Q3 ou SQ3 : 4 voitures.

Le barème Sprint officiel récompense les huit premiers. Avec une grille de huit
voitures, chaque pilote classé peut donc recevoir de 8 à 1 point.

Silverstone utilise le format Sprint 2026 parmi les quatre circuits du jeu.
Spa, Monaco et Monza utilisent le format Standard. La grille du Sprint vient du
Sprint Qualifying ; la grille du Grand Prix vient des qualifications
principales.

Les références 2026 sont affichées dans le hub : FP1/FP2/FP3 durent 60 minutes,
Q1/Q2/Q3 18, 15 et 13 minutes, et SQ1/SQ2/SQ3 12, 10 et 8 minutes. Pour éviter
des séances beaucoup trop longues dans cette version du jeu, chaque séance
chronométrée est condensée à quelques minutes tout en gardant le même ordre,
les éliminations et le drapeau à damier. La distance du Sprint est mise à
l’échelle à environ un tiers du Grand Prix choisi.

Pour les allocations, la V48 applique le tableau B6.2.4 du règlement FIA
Issue 07 daté du 25 juin 2026 : 8 Soft, 3 Medium, 2 Hard, 5 Inter et 2 Wet en
format Standard ; 6 Soft, 4 Medium, 2 Hard, 6 Inter et 2 Wet en format Sprint.
Cette source réglementaire datée prévaut sur toute page éditoriale plus
ancienne ou contradictoire.

## Fonctionnalités de la V48

- hub de sessions avec état terminé, actuel ou à venir ;
- actions **Piloter** et **Simuler** ;
- météo et prévisions persistées pour chaque session ;
- suivi des jeux de pneus neufs et réutilisation possible d’un jeu rodé ;
- parc fermé appliqué aux vrais réglages structurels de la monoplace, avec
  aileron avant, freins et pneus laissés ajustables ;
- programmes d’essais avec objectifs et notation ;
- sauvegarde et reprise du week-end en cours ;
- résultats de session et progression automatique vers la prochaine étape.
- briefing propre à FP1, FP2, FP3, qualifications, Sprint et Grand Prix ;
- objectifs mesurables : tours valides, régularité, arrêt aux stands, rythme de
  qualification, gestion des pneus, freins et dégâts ;
- ingénieur de course en direct avec zone d’élimination, fenêtre d’arrêt,
  alertes thermiques, limites de piste et pénalités ;
- stratégie recommandée selon la session, la distance et la météo, applicable
  depuis le centre de course ;
- rythme IA adapté aux essais, aux qualifications, au Sprint et à la course ;
- connaissance de chaque circuit qui progresse avec les séances terminées ;
- simulation en plusieurs tentatives avec évolution de piste, au lieu d’un
  unique temps artificiel ;
- délai maximal de chargement de 45 secondes avec retour propre au hub en cas
  de blocage ;
- modèle de collision resserré autour de la carrosserie.

Ces éléments visent une expérience cohérente avec les flux officiels, tout en
restant adaptés au moteur et à l’échelle d’APEX FORMULA.
