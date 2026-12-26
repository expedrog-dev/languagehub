// langs.js — línguas disponíveis: arquivo de conteúdo, banco de provas, voz e textos da interface
(function (LH) {
  const flag = body => `<svg class="flag" viewBox="0 0 24 16" aria-hidden="true">${body}</svg>`;
  const LANGS = {
    en: {
      id: "en", name: "Inglês", adj: "inglês", native: "English", voice: "en-US", content: "data/content.json", exam: "data/exams/en.json",
      flag: flag('<rect width="24" height="16" fill="#fff"/><path d="M0 1h24M0 5h24M0 9h24M0 13h24" stroke="#C8453B" stroke-width="2"/><rect width="11" height="8" fill="#33508F"/>'),
      hint: "Ex.: participio, give up, piece of cake", typing: "Sua resposta em inglês ou português",
      pitch: "Seu caderno de inglês: flashcards, quizzes, áudio e vídeo.",
    },
    es: {
      id: "es", name: "Espanhol", adj: "espanhol", native: "Español", voice: "es-ES", content: "data/es.json", exam: "data/exams/es.json",
      flag: flag('<rect width="24" height="16" fill="#C8453B"/><rect y="4" width="24" height="8" fill="#F5B731"/>'),
      hint: "Ex.: por y para, exquisito, subjuntivo", typing: "Sua resposta em espanhol",
      pitch: "Seu caderno de espanhol: flashcards, quizzes, leitura e áudio.",
    },
    de: {
      id: "de", name: "Alemão", adj: "alemão", native: "Deutsch", voice: "de-DE", content: "data/de.json", exam: "data/exams/de.json",
      flag: flag('<rect width="24" height="16" fill="#2A302B"/><rect y="5.33" width="24" height="5.34" fill="#C8453B"/><rect y="10.67" width="24" height="5.33" fill="#F5B731"/>'),
      hint: "Ex.: Dativ, der die das, aufstehen", typing: "Sua resposta em alemão",
      pitch: "Seu caderno de alemão: flashcards, quizzes, leitura e áudio.",
    },
  };
  const ORDER = ["en", "es", "de"];
  const valid = id => (Object.prototype.hasOwnProperty.call(LANGS, id) ? id : "en");
  // O inglês veio primeiro e não tem prefixo nos ids; as outras línguas usam "es-..." e "de-..."
  const ofItem = id => { const p = String(id).slice(0, 3); return p === "es-" ? "es" : p === "de-" ? "de" : "en"; };
  LH.langs = { LANGS, ORDER, valid, ofItem, get: id => LANGS[valid(id)] };
})(globalThis.LH = globalThis.LH || {});
