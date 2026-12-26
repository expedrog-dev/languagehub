// exam-core.js — regras da prova de proficiência (sem tela, para poder testar no Node)
//
// A prova é adaptativa: começa no nível escolhido e cada etapa tem 2 itens de cada habilidade.
// 70% ou mais sobe um nível; abaixo disso desce (se nenhum nível foi aprovado ainda) ou termina.
// O resultado é o nível mais alto aprovado.
(function (LH) {
  const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];
  const SKILLS = ["gram", "vocab", "read", "listen", "write"];
  const SKILL_NAME = { gram: "Gramática", vocab: "Vocabulário", read: "Leitura", listen: "Escuta", write: "Escrita" };
  const PER_SKILL = 2;
  const PASS = 0.7;
  const CAN_DO = {
    "Pré-A1": "Você está começando. Os temas de Primeiros passos são o melhor ponto de partida.",
    A1: "Você se apresenta, entende frases curtas e resolve necessidades imediatas.",
    A2: "Você se vira em situações simples e conversa sobre rotina, compras e lugares.",
    B1: "Você lida com viagens, conta experiências e explica opiniões de forma simples.",
    B2: "Você entende textos complexos e conversa com naturalidade sobre temas variados.",
    C1: "Você usa a língua com flexibilidade no estudo e no trabalho e percebe sentidos implícitos.",
    C2: "Você entende praticamente tudo e se expressa com precisão e nuance.",
  };

  // Escolhe os itens da etapa: primeiro os que não caíram nas provas anteriores
  function pickStage(bank, level, { used = new Set(), skip = new Set(), random = Math.random } = {}) {
    const out = [];
    for (const skill of SKILLS) {
      if (skip.has(skill)) continue;
      const pool = bank.filter(i => i.level === level && i.skill === skill)
        .map(i => ({ i, k: (used.has(i.id) ? 1 : 0) + random() * 0.99 }))
        .sort((a, b) => a.k - b.k).map(x => x.i);
      out.push(...pool.slice(0, PER_SKILL));
    }
    return out;
  }

  const passed = s => s.n > 0 && s.ok / s.n >= PASS;

  // stages: [{ lv, ok, n }] na ordem em que foram feitas. Devolve o próximo nível ou null (fim)
  function nextLevel(stages) {
    const last = stages[stages.length - 1];
    if (!last) return null;
    const i = LEVELS.indexOf(last.lv);
    const done = new Set(stages.map(s => s.lv));
    const target = passed(last) ? LEVELS[i + 1] : stages.some(passed) ? null : LEVELS[i - 1];
    return target && !done.has(target) ? target : null;
  }

  function finalLevel(stages) {
    const ok = stages.filter(passed).map(s => LEVELS.indexOf(s.lv));
    return ok.length ? LEVELS[Math.max(...ok)] : "Pré-A1";
  }

  // answers: [{ skill, ok }] → { gram: [acertos, total], ... }
  function bySkill(answers) {
    const m = {};
    for (const a of answers) { const r = m[a.skill] || (m[a.skill] = [0, 0]); r[1]++; if (a.ok) r[0]++; }
    return m;
  }

  // Na escrita o acento conta, mas maiúscula, pontuação e espaços sobrando não
  const normWrite = t => String(t).normalize("NFC").toLowerCase().replace(/[’‘`´]/g, "'").replace(/[.,!?;:…"¿¡()]/g, " ").replace(/\s+/g, " ").trim();
  function checkWrite(value, accept) {
    const v = normWrite(value);
    return !!v && accept.some(a => normWrite(a) === v);
  }

  // Fala: fração das palavras da frase que o reconhecimento de voz ouviu, na ordem
  function speechScore(expected, heard) {
    const words = t => normWrite(t).normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss").split(" ").filter(Boolean);
    const a = words(expected), b = words(heard);
    if (!a.length) return 0;
    let prev = new Array(b.length + 1).fill(0);
    for (const w of a) {
      const row = [0];
      b.forEach((x, j) => { row.push(w === x ? prev[j] + 1 : Math.max(prev[j + 1], row[j])); });
      prev = row;
    }
    return prev[b.length] / a.length;
  }

  const levelIndex = lv => LEVELS.indexOf(lv) + 1; // Pré-A1 = 0

  LH.examCore = { LEVELS, SKILLS, SKILL_NAME, PER_SKILL, PASS, CAN_DO, pickStage, passed, nextLevel, finalLevel, bySkill, checkWrite, speechScore, levelIndex };
})(globalThis.LH = globalThis.LH || {});
