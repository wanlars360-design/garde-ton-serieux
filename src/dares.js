export const DARES = [
  { tag: "Accent", text: "Parle avec un accent marseillais jusqu’à la fin du tour." },
  { tag: "Accent", text: "Prends un accent québécois et commande un kebab imaginaire." },
  { tag: "Accent", text: "Parle avec un accent belge et raconte ta journée comme si c’était un feuilleton." },
  { tag: "Anecdote", text: "Raconte ta pire anecdote de vacances, en l’exagérant beaucoup trop." },
  { tag: "Anecdote", text: "Invente à chaud une légende bretonne sur un croissant magique." },
  { tag: "Anecdote", text: "Raconte un rêve absurde en chuchotant, puis de plus en plus fort." },
  { tag: "Imitation", text: "Imite un GPS perdu qui commence à paniquer." },
  { tag: "Imitation", text: "Imite un GPS passif-agressif qui en a marre de répéter « tournez à droite »." },
  { tag: "Imitation", text: "Imite un chat qui réclame à manger à 5 heures du matin." },
  { tag: "Imitation", text: "Imite un chien qui vient de faire une bêtise et tente de se faire pardonner." },
  { tag: "Imitation", text: "Imite un robot qui tombe amoureux d’un grille-pain." },
  { tag: "Imitation", text: "Imite quelqu’un qui découvre que le Wi-Fi vient de tomber." },
  { tag: "Imitation", text: "Imite un réveil qui n’en peut plus de sonner." },
  { tag: "Imitation", text: "Imite quelqu’un qui essaie de plier un drap housse, et perd patience." },
  { tag: "Imitation", text: "Imite quelqu’un qui ouvre un pot de cornichons beaucoup trop serré." },
  { tag: "Chanson", text: "Chante « Joyeux anniversaire » comme si tu étais à l’opéra." },
  { tag: "Chanson", text: "Chante l’alphabet comme une chanson incroyablement triste." },
  { tag: "Chanson", text: "Chante une pub de lessive sur l’air d’« Au clair de la lune »." },
  { tag: "Chanson", text: "Fais un karaoké sans son, très investi, sur une chanson que tu inventes." },
  { tag: "Pub", text: "Tourne une pub pour un shampoing imaginaire, en mode années 80." },
  { tag: "Pub", text: "Invente le nom et le slogan d’une lessive, avec jingle." },
  { tag: "Pub", text: "Imite un influenceur qui présente un gaufrier « révolutionnaire »." },
  { tag: "Pub", text: "Fais un tuto maquillage… sans maquillage et sans miroir." },
  { tag: "TV", text: "Présente la météo avec une voix de commentateur sportif." },
  { tag: "TV", text: "Présente un journal télévisé dont la seule actu est un caddie perdu." },
  { tag: "TV", text: "Annonce les résultats du loto, mais les numéros te rendent très ému." },
  { tag: "TV", text: "Fais une météo spéciale émotions : il pleut de la honte, vent de fierté, etc." },
  { tag: "TV", text: "Présente les potes autour de la table comme des candidats d’un jeu télé." },
  { tag: "TV", text: "Lis les crédits d’un film que tu inventes, d’une voix super dramatique." },
  { tag: "Discours", text: "Fais un discours présidentiel solennel… sur les frites." },
  { tag: "Discours", text: "Fais une déclaration d’amour très sérieuse à un grille-pain." },
  { tag: "Docu", text: "Raconte ta matinée comme un documentaire animalier." },
  { tag: "Docu", text: "Explique les règles du foot comme si tu n’avais vraiment rien compris." },
  { tag: "Docu", text: "Explique pourquoi les pigeons ont (évidemment) un syndicat." },
  { tag: "Docu", text: "Explique Internet à un chevalier du Moyen Âge." },
  { tag: "Catch", text: "Fais la revue de presse avec la voix d’un commentateur de catch." },
  { tag: "Cuisine", text: "Fais semblant d’être un chef étoilé qui goûte une pizza surgelée." },
  { tag: "Action", text: "Joue une scène de film d’action au ralenti, avec tous les bruits." },
  { tag: "Zen", text: "Imite un prof de yoga un peu trop zen qui commente le silence." },
  { tag: "Machine", text: "Fais le bruit et le geste d’un photocopieur en panne." },
  { tag: "Horreur", text: "Raconte une histoire d’horreur… avec la voix d’un dessin animé pour enfants." },
  { tag: "Théâtre", text: "Imite quelqu’un qui tente de rester stoïque pendant qu’une mouche tourne autour de son nez." },
];

export function shuffle(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function pickDare(excludeText = "") {
  const pool = excludeText ? DARES.filter((d) => d.text !== excludeText) : DARES;
  return pool[Math.floor(Math.random() * pool.length)];
}
