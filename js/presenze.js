/* Presenze dell'istruttore: registro e rapporto mensile. Funziona nel navigatore e in Node (per le prove). */
(function (radice) {
  'use strict';

  const stessa = (x, sid, data) => x.sid === sid && x.data === data;
  const trova = (lista, sid, data) => lista.find(x => stessa(x, sid, data));

  const oreValide = v => {
    const n = Number(String(v).replace(',', '.'));
    return Number.isFinite(n) && n > 0 ? Math.min(12, Math.max(0.25, Math.round(n * 100) / 100)) : 1;
  };

  /* Una sola presenza per gruppo e per giorno; segnarla di nuovo aggiorna le ore.
     Il nome resta scritto anche se poi il gruppo viene eliminato. */
  function segna(lista, soggetto, data, ore) {
    const gia = trova(lista, soggetto.id, data);
    if (gia) { gia.ore = oreValide(ore); gia.nome = soggetto.nome; }
    else lista.push({ sid: soggetto.id, nome: soggetto.nome, data, ore: oreValide(ore) });
  }
  const togli = (lista, sid, data) => lista.filter(x => !stessa(x, sid, data));

  const somma = righe => Math.round(righe.reduce((t, x) => t + x.ore, 0) * 100) / 100;

  /* Mesi dal più recente, ognuno con i totali per gruppo e l'elenco dei giorni. */
  function rapporto(lista) {
    const mesi = new Map();
    for (const x of [...lista].sort((a, b) => a.data.localeCompare(b.data) || a.nome.localeCompare(b.nome))) {
      const m = x.data.slice(0, 7);
      if (!mesi.has(m)) mesi.set(m, []);
      mesi.get(m).push(x);
    }
    return [...mesi.keys()].sort().reverse().map(mese => {
      const righe = mesi.get(mese);
      const gruppi = [...new Set(righe.map(x => x.sid))].map(sid => {
        const sue = righe.filter(x => x.sid === sid);
        return { nome: sue[sue.length - 1].nome, presenze: sue.length, ore: somma(sue) };
      });
      return { mese, righe, gruppi, presenze: righe.length, ore: somma(righe) };
    });
  }

  /* Per i fogli di calcolo in italiano: punto e virgola, virgola decimale. */
  function csv(lista) {
    const cella = v => {
      let s = String(v);
      if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // evita che un nome diventi una formula
      return '"' + s.replace(/"/g, '""') + '"';
    };
    const righe = [['Mese', 'Data', 'Gruppo o atleta', 'Ore']];
    for (const m of rapporto(lista).reverse()) {
      for (const x of m.righe) righe.push([m.mese, x.data.split('-').reverse().join('/'), x.nome, String(x.ore).replace('.', ',')]);
    }
    return '\uFEFF' + righe.map(r => r.map(cella).join(';')).join('\r\n') + '\r\n';
  }

  const valida = x => !!x && typeof x === 'object' && typeof x.sid === 'string' && /^[a-z0-9]+$/.test(x.sid) &&
    typeof x.nome === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x.data) && x.ore > 0 && x.ore <= 12;

  const api = { trova, segna, togli, rapporto, csv, oreValide, valida };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else radice.Presenze = api;
})(this);
