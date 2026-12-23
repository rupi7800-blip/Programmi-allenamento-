/* Modello del programma di allenamento e lettura di testo, tabelle e JSON.
   Nessuna dipendenza: funziona nel navigatore e in Node (per le prove). */
(function (radice) {
  'use strict';

  const COLORI = ['#e4572e', '#2e86de', '#27ae60', '#f0a202', '#8e44ad', '#16a3a3', '#d6336c', '#6d7a1f'];

  let contatore = 0;
  const nuovoId = () => Date.now().toString(36) + (contatore++).toString(36) + Math.random().toString(36).slice(2, 6);

  const testo = v => (v === undefined || v === null) ? '' : String(v).trim();
  const coloreValido = c => /^#[0-9a-f]{6}$/i.test(c || '');

  function numero(v) {
    const m = testo(v).replace(',', '.').match(/\d+(\.\d+)?/);
    return m ? Number(m[0]) : '';
  }

  // "90", "90s", "1'30\"", "1:30", "2 min" -> secondi
  function tempo(v) {
    if (typeof v === 'number') return v > 0 && v <= 5 ? Math.round(v * 60) : Math.max(0, Math.round(v));
    const s = testo(v).toLowerCase().replace(/[’′]/g, "'").replace(/[”″]|''/g, '"').replace(',', '.');
    if (!s) return 0;
    let m = s.match(/^(\d+):(\d{1,2})/);
    if (m) return +m[1] * 60 + +m[2];
    m = s.match(/^(\d+(?:\.\d+)?)\s*(?:'|min[a-z]*|m\b)\s*(?:e\s*)?(\d{1,2})?/);
    if (m) return Math.round(+m[1] * 60) + (m[2] ? +m[2] : 0);
    m = s.match(/^(\d+(?:\.\d+)?)\s*("|s)?/);
    if (!m) return 0;
    const n = +m[1];
    return !m[2] && n <= 5 ? Math.round(n * 60) : Math.round(n);
  }

  /* ---------- Costruzione ---------- */

  const nuovoEsercizio = (d = {}) => ({
    id: nuovoId(), nome: testo(d.nome), serie: testo(d.serie), ripetizioni: testo(d.ripetizioni),
    peso: d.peso === '' || d.peso === undefined ? '' : numero(d.peso), recupero: tempo(d.recupero), note: testo(d.note)
  });
  const nuovaSeduta = nome => ({ id: nuovoId(), nome: nome || 'Seduta', esercizi: [] });
  const nuovoCiclo = (nome, i, settimane, colore) => ({
    id: nuovoId(), nome: nome || 'Ciclo ' + (i + 1),
    colore: coloreValido(colore) ? colore : COLORI[i % COLORI.length],
    settimane: Math.min(52, Math.max(1, parseInt(settimane, 10) || 4)), sedute: []
  });

  function costruttore() {
    const p = { nome: '', cicli: [] };
    let ciclo = null, seduta = null;
    return {
      p,
      ciclo(nome, settimane) {
        const esistente = p.cicli.find(c => c.nome.toLowerCase() === testo(nome).toLowerCase());
        if (esistente && esistente === ciclo) return;
        if (esistente) { ciclo = esistente; }
        else { ciclo = nuovoCiclo(testo(nome), p.cicli.length, settimane); p.cicli.push(ciclo); }
        seduta = null;
      },
      seduta(nome) {
        if (!ciclo) this.ciclo('');
        const n = testo(nome);
        seduta = ciclo.sedute.find(s => s.nome.toLowerCase() === n.toLowerCase());
        if (!seduta) { seduta = nuovaSeduta(n); ciclo.sedute.push(seduta); }
      },
      cicloCorrente: () => ciclo,
      sedutaCorrente: () => seduta,
      esercizio(d) {
        if (!seduta) this.seduta('Seduta 1');
        seduta.esercizi.push(nuovoEsercizio(d));
      }
    };
  }

  /* ---------- Riga di esercizio scritta a mano ---------- */

  const SERIE_RIP = /(\d+)\s*(?:[x×*]|serie\s*(?:da|di|x)?)\s*(max|cedimento|\d+(?:\s*[-–\/]\s*\d+)*(?:\s*(?:''|["″”'’′]|sec(?:ondi)?\b|s\b|min\b|metri\b|mt\b|m\b))?(?:\s*(?:per|x)\s*(?:lato|gamba|braccio))?)(?:\s*(?:ripetizioni|rip\b\.?|reps?\b))?/i;
  const RECUPERO = /\b(?:recupero|rec|pausa|riposo|rest)\b\.?\s*:?\s*(\d+(?::\d+)?(?:[.,]\d+)?\s*(?:(?:''|["″”'’′]|min[a-z]*|sec[a-z]*|m\b|s\b)(?:\s*\d{1,2}\s*(?:''|["″”]|sec\b|s\b)?)?)?)/i;
  const PESO = /(?:(?:peso|carico)\s*:?\s*)?(\d+(?:[.,]\d+)?)\s*kg\b|(?:peso|carico)\s*:?\s*(\d+(?:[.,]\d+)?)/i;

  const pulisciBordi = s => s.replace(/^[\s:;,|\-–—(@)\[\].]+|[\s:;,|\-–—(@\[]+$/g, '').trim();

  function rigaEsercizio(riga) {
    let resto = riga.replace(/^\s*(?:[-*•·▪◦]|\d{1,2}[.)])\s+/, '').replace(/\*\*|__|`/g, '').trim();
    const d = { serie: '', ripetizioni: '', peso: '', recupero: '', note: '' };
    let primo = resto.length;
    const estrai = (re, fn) => {
      const m = resto.match(re);
      if (!m) return;
      fn(m);
      primo = Math.min(primo, m.index);
      resto = resto.slice(0, m.index) + '\u0000'.repeat(m[0].length) + resto.slice(m.index + m[0].length);
    };
    estrai(RECUPERO, m => { d.recupero = m[1]; });
    estrai(SERIE_RIP, m => { d.serie = m[1]; d.ripetizioni = m[2].trim(); });
    estrai(PESO, m => { d.peso = m[1] || m[2]; });
    let nome = pulisciBordi(resto.slice(0, primo).replace(/\u0000/g, ''));
    let note = resto.slice(primo).split(/\u0000+/).map(pulisciBordi).filter(Boolean).join(' · ');
    if (!nome) { nome = note; note = ''; }
    d.nome = nome;
    d.note = note.replace(/^\)|\($/g, '').trim();
    return d;
  }

  /* ---------- Tabelle (Excel, Word, PDF, Markdown) ---------- */

  const COLONNE = {
    ciclo: /^(meso|micro)?ciclo$|^fase$|^blocco$/,
    settimane: /^settiman[ae]$/,
    seduta: /^seduta$|^giorno$|^giornata$|^allenamento$|^sessione$/,
    nome: /^esercizi[o]?$|^nome( esercizio)?$|^exercise$|^movimento$/,
    serie: /^serie$|^sets?$|^set$/,
    ripetizioni: /^ripetizioni$|^rip\.?$|^reps?$/,
    peso: /^peso|^carico|^kg$/,
    recupero: /^recupero|^rec\.?$|^pausa$|^riposo$/,
    note: /^note?$|^indicazioni$/
  };

  function intestazione(celle) {
    const col = {};
    celle.forEach((c, i) => {
      const s = testo(c).toLowerCase().replace(/\*/g, '');
      for (const k in COLONNE) if (col[k] === undefined && COLONNE[k].test(s)) col[k] = i;
    });
    return col.nome !== undefined && Object.keys(col).length > 1 ? col : null;
  }

  function rigaTabella(b, col, celle) {
    const v = k => col[k] === undefined ? '' : testo(celle[col[k]]).replace(/\*\*/g, '');
    const c = v('ciclo');
    if (c) b.ciclo(/^\d+$/.test(c) ? 'Ciclo ' + c : c, v('settimane'));
    const s = v('seduta');
    if (s) b.seduta(/^\d+$/.test(s) ? 'Seduta ' + s : s);
    const nome = v('nome');
    if (!nome) return !!(c || s);
    let serie = v('serie'), ripetizioni = v('ripetizioni');
    const m = serie.match(SERIE_RIP);
    if (m) { serie = m[1]; ripetizioni = ripetizioni || m[2]; }
    b.esercizio({ nome, serie, ripetizioni, peso: v('peso'), recupero: v('recupero'), note: v('note') });
    return true;
  }

  /* ---------- Tabelle senza separatori (tipiche dei PDF) ---------- */

  const VALORE = /^(?:\d+(?:[.,x×:\-\/]\d+)*(?:kg|''|["″'’]\d*["″]?|s|sec|min|m)?|max|-|–)$/i;

  // "Esercizio Serie Ripetizioni Peso Recupero" -> ordine delle colonne
  function intestazioneStretta(riga) {
    const parole = riga.split(/\s+/);
    if (!COLONNE.nome.test(parole[0].toLowerCase())) return null;
    const ordine = parole.slice(1).map(w => ['serie', 'ripetizioni', 'peso', 'recupero', 'note']
      .find(k => COLONNE[k].test(w.toLowerCase().replace(/[()]/g, ''))) || (/^\(?(?:kg|s|sec)\)?$/i.test(w) ? '' : null));
    if (ordine.includes(null)) return null;
    const colonne = ordine.filter(k => k && k !== 'note');
    return colonne.length > 1 ? colonne : null;
  }

  function rigaStretta(riga, colonne) {
    const parole = riga.split(/\s+/);
    let i = parole.length;
    while (i > 1 && parole.length - i < colonne.length && VALORE.test(parole[i - 1])) i--;
    const valori = parole.slice(i);
    if (valori.length < 2) return null;
    let nomi = colonne;
    // una cella vuota è quasi sempre il peso (esercizi a corpo libero)
    if (valori.length < nomi.length) nomi = nomi.filter(k => k !== 'peso');
    const d = { nome: parole.slice(0, i).join(' ') };
    valori.forEach((v, j) => { if (nomi[j] && v !== '-' && v !== '–') d[nomi[j]] = v; });
    return d;
  }

  /* ---------- Testo libero e Markdown ---------- */

  const RE_CICLO = /^(?:meso|micro|macro)?ciclo\b|^fase\b|^blocco\b/i;
  const RE_SEDUTA = /^(?:seduta|giorno|giornata|allenamento|sessione|scheda|day|workout|luned[iì]|marted[iì]|mercoled[iì]|gioved[iì]|venerd[iì]|sabato|domenica)(?![a-zà-ù])/i;

  function daTesto(contenuto, nomePredefinito) {
    const b = costruttore();
    const ignorate = [];
    let col = null;
    let stretta = null;

    for (const originale of String(contenuto).replace(/\r/g, '').split('\n')) {
      let riga = originale.trim();
      if (!riga || /^[-=_*~]{3,}$/.test(riga)) { if (!riga) col = stretta = null; continue; }
      const ordine = intestazioneStretta(riga);
      if (ordine) { stretta = ordine; col = null; continue; }
      if (stretta && !/^#/.test(riga) && !RE_CICLO.test(riga) && !RE_SEDUTA.test(riga) && !/[|;]/.test(riga)) {
        const d = rigaStretta(riga, stretta);
        if (d) { b.esercizio(d); continue; }
      }

      const celle = riga.startsWith('|') ? riga.replace(/^\||\|$/g, '').split('|')
        : riga.includes('\t') ? riga.split('\t')
        : riga.split(/\s*[|;]\s*/);
      if (celle.length > 1) {
        if (celle.every(c => /^\s*:?-*:?\s*$/.test(c))) continue;
        const nuova = intestazione(celle);
        if (nuova) { col = nuova; continue; }
        if (col) { if (!rigaTabella(b, col, celle)) ignorate.push(originale.trim()); continue; }
        if (riga.startsWith('|')) riga = celle.map(c => c.trim()).filter(Boolean).join(' ');
      }

      const titolo = riga.match(/^(#{1,6})\s+(.*)$/);
      const livello = titolo ? titolo[1].length : 0;
      const pulita = (titolo ? titolo[2] : riga).replace(/\*\*|__/g, '').replace(/:\s*$/, '').trim();
      const haSerie = SERIE_RIP.test(pulita);

      const programma = pulita.match(/^(?:programma|titolo)\s*:\s*(.+)$/i);
      if (programma) { b.p.nome = programma[1]; col = null; continue; }

      // il primo titolo è il nome del programma, anche se comincia con «Allenamento» o «Scheda»
      if (livello === 1 && !b.p.nome && !b.p.cicli.length && !RE_CICLO.test(pulita) && !/^(?:seduta|giorno)\s+\w{1,2}$/i.test(pulita)) {
        b.p.nome = pulita; col = null; continue;
      }
      if (RE_CICLO.test(pulita) && !haSerie) {
        const s = pulita.match(/(\d+)\s*settiman/i);
        const nome = pulita.replace(/[\s\-–—,(]*\d+\s*settiman[ae]\)?/i, '').trim();
        b.ciclo(nome, s && s[1]);
        col = null; continue;
      }
      if (RE_SEDUTA.test(pulita) && !haSerie) { b.seduta(pulita); col = null; continue; }
      if (livello) {
        col = null;
        if (livello === 2) b.ciclo(pulita);
        else b.seduta(pulita);
        continue;
      }

      const punto = /^(?:[-*•·▪◦]|\d{1,2}[.)])\s+/.test(riga);
      if (haSerie || RECUPERO.test(pulita) || /\d\s*kg\b/i.test(pulita) || (punto && b.sedutaCorrente())) {
        b.esercizio(rigaEsercizio(riga));
      } else if (!b.p.nome && !b.p.cicli.length) {
        b.p.nome = pulita;
      } else {
        const s = b.sedutaCorrente();
        const ultimo = s && s.esercizi[s.esercizi.length - 1];
        if (/^note?\s*:/i.test(pulita) && ultimo) {
          ultimo.note = [ultimo.note, pulita.replace(/^note?\s*:\s*/i, '')].filter(Boolean).join(' · ');
        } else ignorate.push(originale.trim());
      }
    }
    b.p.nome = b.p.nome || nomePredefinito || 'Programma';
    return { programma: b.p, ignorate };
  }

  /* fogli: [{ nome, righe: [[cella, ...]] }] */
  function daFogli(fogli, nomePredefinito) {
    const b = costruttore();
    const ignorate = [];
    let trovata = false;
    for (const foglio of fogli) {
      let col = null;
      for (const celle of foglio.righe) {
        const piene = celle.map(testo).filter(Boolean);
        if (!piene.length) continue;
        const nuova = intestazione(celle);
        if (nuova) {
          col = nuova; trovata = true;
          // senza colonna "ciclo" il nome del foglio distingue i cicli (o le sedute)
          if (col.ciclo === undefined && fogli.length > 1) {
            if (RE_SEDUTA.test(foglio.nome)) b.seduta(foglio.nome); else b.ciclo(foglio.nome);
          }
          continue;
        }
        if (!col || !rigaTabella(b, col, celle)) ignorate.push(foglio.nome + ': ' + piene.join(' '));
      }
    }
    if (!trovata) {
      const unico = fogli.map(f => f.righe.map(r => r.map(testo).filter(Boolean).join(' ')).join('\n')).join('\n');
      return daTesto(unico, nomePredefinito);
    }
    b.p.nome = nomePredefinito || 'Programma';
    return { programma: b.p, ignorate };
  }

  /* ---------- CSV ---------- */

  function righeCsv(contenuto) {
    const s = String(contenuto).replace(/^\uFEFF/, '');
    const riga = s.split('\n').find(r => /[;,]/.test(r)) || '';
    const sep = riga.split(';').length > 1 ? ';' : ',';
    const righe = [[]];
    let cella = '', virgolette = false;
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (virgolette) {
        if (c !== '"') cella += c;
        else if (s[i + 1] === '"') { cella += '"'; i++; }
        else virgolette = false;
      } else if (c === '"' && !cella) virgolette = true;
      else if (c === sep) { righe[righe.length - 1].push(cella); cella = ''; }
      else if (c === '\n') { righe[righe.length - 1].push(cella); cella = ''; righe.push([]); }
      else if (c !== '\r') cella += c;
    }
    righe[righe.length - 1].push(cella);
    return righe;
  }

  /* ---------- JSON ---------- */

  const prendi = (o, ...chiavi) => {
    for (const k of chiavi) if (o && o[k] !== undefined && o[k] !== null) return o[k];
  };
  const elenco = v => Array.isArray(v) ? v : [];

  /* Accetta un programma anche parziale e restituisce sempre una struttura valida con identificativi nuovi. */
  function daOggetto(o, nomePredefinito) {
    if (Array.isArray(o)) o = { cicli: o };
    if (!o || typeof o !== 'object') throw new Error('Il file JSON non contiene un programma.');
    if (o.programma && typeof o.programma === 'object') o = o.programma;

    let cicli = prendi(o, 'cicli', 'fasi', 'mesocicli', 'blocchi', 'cycles');
    if (!cicli) cicli = [{ sedute: prendi(o, 'sedute', 'giorni', 'allenamenti', 'sessioni', 'days') || [{ nome: 'Seduta 1', esercizi: prendi(o, 'esercizi', 'exercises') }] }];
    // lista piatta di esercizi
    if (cicli.length && cicli.every(c => c && !prendi(c, 'sedute', 'giorni', 'allenamenti', 'sessioni', 'days', 'esercizi', 'exercises'))) {
      cicli = [{ sedute: [{ nome: 'Seduta 1', esercizi: cicli }] }];
    }

    const p = { nome: testo(prendi(o, 'nome', 'titolo', 'name')) || nomePredefinito || 'Programma', cicli: [] };
    elenco(cicli).forEach((c, i) => {
      c = c || {};
      const ciclo = nuovoCiclo(testo(prendi(c, 'nome', 'titolo', 'name')), i, prendi(c, 'settimane', 'weeks'), prendi(c, 'colore', 'color'));
      const sedute = prendi(c, 'sedute', 'giorni', 'allenamenti', 'sessioni', 'days') || [{ nome: 'Seduta 1', esercizi: prendi(c, 'esercizi', 'exercises') }];
      elenco(sedute).forEach((s, j) => {
        s = s || {};
        const seduta = nuovaSeduta(testo(prendi(s, 'nome', 'giorno', 'titolo', 'name')) || 'Seduta ' + (j + 1));
        elenco(prendi(s, 'esercizi', 'exercises')).forEach(e => {
          if (typeof e === 'string') return seduta.esercizi.push(nuovoEsercizio(rigaEsercizio(e)));
          e = e || {};
          seduta.esercizi.push(nuovoEsercizio({
            nome: prendi(e, 'nome', 'esercizio', 'name'),
            serie: prendi(e, 'serie', 'sets'),
            ripetizioni: prendi(e, 'ripetizioni', 'rip', 'reps'),
            peso: prendi(e, 'peso', 'carico', 'kg', 'weight'),
            recupero: prendi(e, 'recupero', 'rec', 'pausa', 'rest'),
            note: prendi(e, 'note', 'notes')
          }));
        });
        ciclo.sedute.push(seduta);
      });
      p.cicli.push(ciclo);
    });
    return p;
  }

  const contaEsercizi = p => p.cicli.reduce((t, c) => t + c.sedute.reduce((n, s) => n + s.esercizi.length, 0), 0);

  /* ---------- Calendario ---------- */

  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const daIso = s => { const [a, m, g] = s.split('-').map(Number); return new Date(a, m - 1, g, 12); };

  /* giorni: numeri di Date.getDay (0 = domenica). Le sedute di ogni ciclo si alternano per le sue settimane. */
  function pianifica(programma, inizio, giorni) {
    const agenda = {};
    if (!giorni.length) return agenda;
    const d = daIso(inizio);
    for (const c of programma.cicli) {
      if (!c.sedute.length) continue;
      const quanti = c.settimane * giorni.length;
      for (let i = 0; i < quanti; d.setDate(d.getDate() + 1)) {
        if (!giorni.includes(d.getDay())) continue;
        agenda[iso(d)] = c.sedute[i % c.sedute.length].id;
        i++;
      }
    }
    return agenda;
  }

  /* Aumenta o diminuisce tutti i numeri di un valore: "8-10" -> "9-11" */
  function varia(valore, passo) {
    const s = testo(valore);
    if (!/\d/.test(s)) return s || (passo > 0 ? String(passo) : '');
    return s.replace(/\d+/, n => Math.max(1, +n + passo))
      .replace(/([-–\/]\s*)(\d+)/g, (_, sep, n) => sep + Math.max(1, +n + passo));
  }

  const api = {
    COLORI, nuovoId, coloreValido, tempo, numero, varia, iso, daIso, pianifica, contaEsercizi,
    nuovoEsercizio, nuovaSeduta, nuovoCiclo, rigaEsercizio, daTesto, daFogli, daOggetto, righeCsv
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else radice.Programma = api;
})(this);
