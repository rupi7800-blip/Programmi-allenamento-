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

  const nuovoEsercizio = (d = {}) => {
    const carico = testo(d.peso);
    const semplice = /^\d+(?:[.,]\d+)?\s*(?:kg)?\.?$/i.test(carico);
    return {
      id: nuovoId(), nome: testo(d.nome), serie: testo(d.serie), ripetizioni: testo(d.ripetizioni),
      peso: semplice ? numero(carico) : '', recupero: tempo(d.recupero), descrizione: testo(d.descrizione),
      note: [testo(d.note), carico && !semplice && !/^[-–]$/.test(carico) ? 'Carico: ' + carico : ''].filter(Boolean).join(' · ')
    };
  };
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

  // "Nome_Esercizio", "nome esercizio", "NOME" diventano confrontabili
  const chiave = k => String(k).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\s_.\-]+/g, '');
  const eOggetto = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const prendi = (o, ...chiavi) => {
    if (!eOggetto(o)) return undefined;
    const mappa = {};
    for (const k of Object.keys(o)) mappa[chiave(k)] = o[k];
    for (const k of chiavi) if (mappa[k] !== undefined && mappa[k] !== null && mappa[k] !== '') return mappa[k];
    return undefined;
  };

  const K = {
    cicli: ['cicli', 'ciclo', 'mesocicli', 'fasi', 'cycles', 'phases'],
    blocchi: ['blocchi', 'sezioni', 'parti', 'circuiti', 'blocks', 'sections', 'workout'],
    sedute: ['sedute', 'giorni', 'allenamenti', 'sessioni', 'giornate', 'schede', 'days', 'sessions', 'workouts'],
    esercizi: ['esercizi', 'listaesercizi', 'exercises', 'movimenti', 'drills', 'items'],
    nome: ['nome', 'nomeesercizio', 'esercizio', 'name', 'exercise', 'exercisename', 'titolo', 'title', 'movimento', 'attivita'],
    serie: ['serie', 'sets', 'set', 'giri', 'rounds'],
    ripetizioni: ['ripetizioni', 'rip', 'reps', 'rep', 'repetitions', 'ripetute'],
    durata: ['durata', 'duration', 'tempo', 'time', 'duratasec', 'secondi', 'duratamin', 'minuti'],
    peso: ['peso', 'pesokg', 'carico', 'caricokg', 'kg', 'load', 'weight', 'intensita'],
    recupero: ['recupero', 'recuperosec', 'rec', 'pausa', 'riposo', 'rest', 'restsec'],
    note: ['note', 'nota', 'notes', 'descrizione', 'description', 'indicazioni', 'dettagli', 'esecuzione', 'consigli']
  };
  const valore = (o, campo) => prendi(o, ...K[campo]);
  const nomeDi = o => {
    let v = prendi(o, 'nome', 'name', 'titolo', 'title', 'giorno', 'fase', 'blocco');
    return typeof v === 'number' ? '' : testo(v);
  };

  // un elenco può essere scritto anche come oggetto: { "Seduta A": [...] }
  function elenco(v, contenuto) {
    if (Array.isArray(v)) return v;
    if (!eOggetto(v)) return [];
    if (contenuto && valore(v, contenuto)) return [v];
    return Object.entries(v).map(([k, x]) => Array.isArray(x) ? (contenuto === 'nome' ? { nome: k, ripetizioni: x.join(', ') } : { nome: k, [contenuto]: x })
      : eOggetto(x) ? { nome: k, ...x } : { nome: k, ripetizioni: x });
  }

  function nomeEsercizio(e) {
    let v = valore(e, 'nome');
    if (eOggetto(v)) v = valore(v, 'nome') || Object.values(v).find(x => typeof x === 'string');
    if (Array.isArray(v)) v = v.find(x => typeof x === 'string');
    if (typeof v === 'string') return v;
    // chiavi inattese: "nome_it", "esercizio_1", ...
    const altra = Object.keys(e).find(k => /nome|name|eserc|exerc/.test(chiave(k)) && typeof e[k] === 'string');
    if (altra) return e[altra];
    const note = [].concat(...Object.values(K)).filter(k => !K.nome.includes(k)).concat('id', 'tipo', 'ciclo', 'seduta', 'giorno', 'colore', 'video', 'link');
    const libera = Object.keys(e).find(k => !note.includes(chiave(k)) && typeof e[k] === 'string' && /[a-z]{3}/i.test(e[k]));
    return libera ? e[libera] : '';
  }

  function esercizioDa(e, blocco) {
    if (typeof e === 'string') { const d = rigaEsercizio(e); if (blocco) d.note = [blocco, d.note].filter(Boolean).join(' · '); return nuovoEsercizio(d); }
    if (!eOggetto(e)) return null;
    // { "Squat": { "serie": 3 } }
    const chiavi = Object.keys(e);
    // { "esercizio": { "nome": ..., "serie": ... } } è solo un involucro
    if (chiavi.length === 1 && eOggetto(e[chiavi[0]]) && K.nome.includes(chiave(chiavi[0])) &&
      ['nome', 'serie', 'ripetizioni', 'peso', 'recupero'].some(k => valore(e[chiavi[0]], k) !== undefined)) e = e[chiavi[0]];
    else if (chiavi.length === 1 && eOggetto(e[chiavi[0]]) && !K.nome.includes(chiave(chiavi[0]))) e = { nome: chiavi[0], ...e[chiavi[0]] };
    let serie = valore(e, 'serie');
    let ripetizioni = valore(e, 'ripetizioni');
    const unite = testo(prendi(e, 'seriexrep', 'serierep', 'seriereps', 'serieripetizioni', 'serieeripetizioni', 'setsreps', 'dose'));
    if (unite && serie === undefined && ripetizioni === undefined) {
      const m = unite.match(/^(\d+)\s*[x×*]\s*(.*)$/i);
      if (m) { serie = m[1]; ripetizioni = m[2]; } else ripetizioni = unite;
    }
    let durata = valore(e, 'durata');
    let cadenza = '';
    if (/^(?:\d{4}|\d(?:-\d){2,3})$/.test(testo(prendi(e, 'tempo')))) {
      cadenza = 'Cadenza: ' + testo(prendi(e, 'tempo'));
      if (durata === prendi(e, 'tempo')) durata = undefined;
    }
    if (typeof durata === 'number') durata = durata + (prendi(e, 'duratamin', 'minuti') !== undefined ? ' min' : '"');
    const note = [blocco, testo(valore(e, 'note')), cadenza];
    if (ripetizioni === undefined) ripetizioni = durata;
    else if (durata !== undefined) note.push('Durata: ' + durata);
    return nuovoEsercizio({
      nome: nomeEsercizio(e), serie, ripetizioni,
      peso: valore(e, 'peso'), recupero: valore(e, 'recupero'), note: note.filter(Boolean).join(' · ')
    });
  }

  /* Gli esercizi di una seduta, anche se divisi in blocchi (riscaldamento, parte centrale...). */
  function eserciziDi(seduta) {
    if (Array.isArray(seduta)) return seduta.map(e => esercizioDa(e)).filter(Boolean);
    const r = elenco(valore(seduta, 'esercizi'), 'nome').map(e => esercizioDa(e)).filter(Boolean);
    for (const b of elenco(valore(seduta, 'blocchi'), 'esercizi')) {
      r.push(...elenco(valore(b, 'esercizi'), 'nome').map(e => esercizioDa(e, nomeDi(b))).filter(Boolean));
    }
    return r;
  }

  const META = ['nome', 'name', 'titolo', 'title', 'note', 'descrizione', 'obiettivo', 'attrezzatura', 'colore', 'color', 'settimane', 'weeks', 'id', 'durata', 'durataminuti', 'duratamin', 'livello'];
  const vociLibere = o => Object.entries(o).filter(([k, v]) => !META.includes(chiave(k)) && v && (typeof v === 'object' || (typeof v === 'string' && SERIE_RIP.test(v))));

  /* Una seduta senza la voce "esercizi": il contenuto sta direttamente sotto chiavi proprie. */
  function completaSeduta(s) {
    if (typeof s === 'string') return { esercizi: [s] };
    if (!eOggetto(s) || valore(s, 'esercizi') !== undefined || valore(s, 'blocchi') !== undefined) return s;
    // { "Giorno 1": "Squat 3x10" } arriva qui come testo nella voce "ripetizioni"
    if (typeof s.ripetizioni === 'string' && SERIE_RIP.test(s.ripetizioni) && /^[a-z]/i.test(s.ripetizioni)) return { nome: s.nome, esercizi: [s.ripetizioni] };
    const voci = vociLibere(s);
    const esercizi = voci.flatMap(([k, v]) => Array.isArray(v) ? v : typeof v === 'string' ? [k + ' ' + v] : [{ nome: k, ...v }]);
    return esercizi.length ? { nome: nomeDi(s), esercizi } : s;
  }

  /* Elenco piatto di righe con le colonne ciclo e seduta. */
  function daRighePiatte(righe) {
    const b = costruttore();
    for (const r of righe) {
      const c = testo(prendi(r, 'ciclo', 'fase', 'mesociclo', 'blocco'));
      if (c) b.ciclo(/^\d+$/.test(c) ? 'Ciclo ' + c : c, prendi(r, 'settimane', 'weeks'));
      const s = testo(prendi(r, 'seduta', 'giorno', 'allenamento', 'sessione', 'day'));
      if (s) b.seduta(/^\d+$/.test(s) ? 'Seduta ' + s : s);
      const e = esercizioDa(r);
      if (!e) continue;
      if (!b.sedutaCorrente()) b.seduta('Seduta 1');
      b.sedutaCorrente().esercizi.push(e);
    }
    return b.p;
  }

  /* ---------- Fasi divise in settimane, ognuna con le sue righe ---------- */

  const aSettimane = c => eOggetto(c) && Array.isArray(prendi(c, 'settimane', 'weeks')) && prendi(c, 'settimane', 'weeks').some(eOggetto);

  function sedutaSettimanale(nome, settimana, descrizione, esercizi) {
    return Object.assign(nuovaSeduta(nome), { settimana, descrizione, esercizi });
  }

  function cicloASettimane(c, i) {
    const settimane = prendi(c, 'settimane', 'weeks').filter(eOggetto);
    const ciclo = nuovoCiclo(nomeDi(c), i, settimane.length, prendi(c, 'colore', 'color'));
    ciclo.descrizione = testo(prendi(c, 'descrizione', 'description', 'note'));
    settimane.forEach((w, k) => {
      const nome = nomeDi(w);
      const n = (nome.match(/(?:week|settimana)\s*(\d+)/i) || [])[1];
      const etichetta = n ? 'W' + n : 'Sett. ' + (k + 1);
      const descrizione = [nome, testo(prendi(w, 'descrizione', 'description', 'note'))].filter(Boolean).join(' · ');
      let righe = prendi(w, 'righe', 'rows', 'esercizi');
      // { "Day A": [...], "Day B": [...] }
      if (eOggetto(righe)) righe = Object.entries(righe).flatMap(([g, v]) => Array.isArray(v) ? v.map(r => eOggetto(r) ? { giorno: g, ...r } : r) : [v]);
      if (Array.isArray(righe)) {
        const giorni = new Map();
        for (const r of righe) {
          const e = esercizioDa(r);
          if (!e) continue;
          const g = testo(prendi(r, 'giorno', 'seduta', 'day'));
          if (!giorni.has(g)) giorni.set(g, []);
          giorni.get(g).push(e);
        }
        for (const [g, es] of giorni) ciclo.sedute.push(sedutaSettimanale(g ? etichetta + ' · ' + g : etichetta, k + 1, descrizione, es));
      } else {
        elenco(prendi(w, 'sedute', 'giorni', 'days'), 'esercizi').forEach((s, j) => {
          const seduta = completaSeduta(s) || {};
          ciclo.sedute.push(sedutaSettimanale(etichetta + ' · ' + ((eOggetto(seduta) && nomeDi(seduta)) || 'Seduta ' + (j + 1)), k + 1, descrizione, eserciziDi(seduta)));
        });
      }
    });
    return ciclo;
  }

  const eMobilita = nome => /mobilita|riscaldamento/.test(chiave(nome));

  /* La routine va letta subito: sta nelle note, al posto di «Vedi note per l'esecuzione». */
  function routineNelleNote(e, routine) {
    if (!routine || e.note.includes(routine)) return;
    const propria = /^vedi (le )?note per l['’]esecuzione\.?$/i.test(e.note) ? '' : e.note;
    e.note = [propria, routine].filter(Boolean).join('\n');
  }

  /* Programmi già caricati, con la routine ancora nascosta nella spiegazione. */
  function aggiorna(programma) {
    for (const c of programma.cicli) for (const s of c.sedute) for (const e of s.esercizi) {
      if (!e.descrizione || !eMobilita(e.nome) || !e.descrizione.includes(' – ')) continue;
      routineNelleNote(e, elencoPuntato(e.descrizione));
      e.descrizione = '';
    }
  }
  const elencoPuntato = t => t.split('\n').map(r => '• ' + r.replace(/^•\s*/, '')).join('\n');

  /* Indicazioni generali, riscaldamento e spiegazioni scritte a parte vengono collegati al programma. */
  function aggiungiSpiegazioni(p, o) {
    if (!eOggetto(o)) return p;
    const inizio = testo(prendi(o, 'data', 'datainizio', 'inizio'));
    if (/^\d{4}-\d{2}-\d{2}$/.test(inizio)) p.inizio = inizio;

    const righe = [];
    const raccogli = v => {
      if (typeof v === 'string') righe.push(v);
      else if (v && typeof v === 'object') Object.values(v).forEach(raccogli);
    };
    raccogli(prendi(o, 'noteesecuzione', 'indicazioni', 'note', 'notegenerali'));
    if (righe.length) p.indicazioni = righe;

    const semplifica = s => chiave(testo(s).replace(/\(.*?\)/g, ''));
    const spiegazioni = new Map();
    for (const d of [].concat(prendi(o, 'eserciziodescrizione', 'esercizidescrizione', 'descrizioneesercizi', 'glossario') || [])) {
      const nome = semplifica(prendi(d, 'esercizio', 'nome'));
      const spiegazione = testo(prendi(d, 'descrizione', 'description'));
      if (nome && spiegazione) spiegazioni.set(nome, spiegazione);
    }
    const mobilita = [].concat(prendi(o, 'routinemobilita', 'mobilita', 'riscaldamento') || []).filter(eOggetto)
      .map(r => [prendi(r, 'esercizio', 'nome'), prendi(r, 'dose', 'ripetizioni'), prendi(r, 'cosasilavora', 'note')].map(testo).filter(Boolean).join(' – '))
      .filter(Boolean).join('\n');
    for (const c of p.cicli) for (const s of c.sedute) for (const e of s.esercizi) {
      const nome = semplifica(e.nome);
      if (mobilita && eMobilita(e.nome)) routineNelleNote(e, elencoPuntato(mobilita));
      else if (!e.descrizione && spiegazioni.has(nome)) e.descrizione = spiegazioni.get(nome);
    }
    return p;
  }

  /* Accetta un programma anche parziale e restituisce sempre una struttura valida con identificativi nuovi. */
  function daOggetto(o, nomePredefinito) {
    if (!o || typeof o !== 'object') throw new Error('Il file JSON non contiene un programma.');
    if (eOggetto(prendi(o, 'programma', 'scheda', 'piano'))) o = prendi(o, 'programma', 'scheda', 'piano');
    const nome = (eOggetto(o) && nomeDi(o)) || nomePredefinito || 'Programma';

    const fasi = Array.isArray(o) ? o : elenco(valore(o, 'cicli'), 'sedute');
    if (fasi.some(aSettimane)) {
      const cicliASettimane = fasi.filter(eOggetto).map((c, i) => {
        if (aSettimane(c)) return cicloASettimane(c, i);
        const ciclo = daOggetto({ cicli: [c] }).cicli[0];
        if (!coloreValido(prendi(c, 'colore', 'color'))) ciclo.colore = COLORI[i % COLORI.length];
        return ciclo;
      });
      return aggiungiSpiegazioni({ nome, cicli: cicliASettimane }, o);
    }

    const lista = Array.isArray(o) ? o : valore(o, 'esercizi');
    if (Array.isArray(lista) && lista.some(r => prendi(r, 'seduta', 'giorno', 'ciclo') !== undefined && !valore(r, 'esercizi') && !valore(r, 'blocchi'))) {
      const p = daRighePiatte(lista);
      p.nome = nome;
      return p;
    }

    const haDentro = (x, ...campi) => campi.some(c => valore(x, c) !== undefined);
    let cicli, sedute;
    if (Array.isArray(o)) {
      if (o.some(x => haDentro(x, 'sedute'))) cicli = o;
      else if (o.some(x => haDentro(x, 'esercizi', 'blocchi'))) sedute = o;
      else sedute = [{ esercizi: o }];
    } else {
      cicli = elenco(valore(o, 'cicli'), 'sedute');
      // "blocchi" sono cicli solo se contengono sedute, altrimenti sono le parti di un allenamento
      const blocchi = elenco(valore(o, 'blocchi'), 'esercizi');
      if (!cicli.length && blocchi.some(x => haDentro(x, 'sedute'))) cicli = blocchi;
      if (!cicli.length) {
        const giorni = vociLibere(o).filter(([k]) => RE_SEDUTA.test(k));
        sedute = valore(o, 'sedute') ? elenco(valore(o, 'sedute'), 'esercizi')
          : giorni.length && valore(o, 'esercizi') === undefined && valore(o, 'blocchi') === undefined ? elenco(Object.fromEntries(giorni), 'esercizi')
          : [{ ...o, nome: nomeDi(o) }];
      }
    }
    if (!cicli || !cicli.length) cicli = [{ sedute }];

    const p = { nome, cicli: [] };
    cicli.forEach((c, i) => {
      c = c || {};
      const ciclo = nuovoCiclo(nomeDi(c), i, prendi(c, 'settimane', 'weeks', 'duratasettimane'), prendi(c, 'colore', 'color'));
      const interne = valore(c, 'sedute') ? elenco(valore(c, 'sedute'), 'esercizi') : [{ ...(Array.isArray(c) ? { esercizi: c } : c), nome: '' }];
      interne.forEach((grezza, j) => {
        const s = completaSeduta(grezza);
        const seduta = nuovaSeduta((eOggetto(s) && nomeDi(s)) || 'Seduta ' + (j + 1));
        seduta.esercizi = eserciziDi(s || {});
        ciclo.sedute.push(seduta);
      });
      p.cicli.push(ciclo);
    });
    return p;
  }

  /* ---------- Richiesta per le IA e lettura della risposta ---------- */

  const RICHIESTA = `Ti chiedo di usare una struttura precisa per i programmi di allenamento, così la mia app li può leggere.
Per ora NON scrivere nessun programma: conferma di aver capito la struttura e aspetta che ti descriva il programma che voglio.

Quando lo scriverai, rispondi solo con un blocco JSON valido, in italiano, con questa struttura:

\`\`\`json
{
  "titolo": "Nome del programma",
  "data": "2027-01-11",
  "indicazioni": ["Indicazione generale valida per tutto il programma"],
  "fasi": [
    {
      "nome": "Fase 1 - nome della fase",
      "descrizione": "Obiettivo della fase",
      "settimane": [
        {
          "nome": "Week 1",
          "descrizione": "",
          "righe": [
            { "giorno": "Day A", "esercizio": "Nome dell'esercizio", "serie": "3", "ripetizioni": "10", "peso": "20", "recupero": "90s", "note": "" }
          ]
        }
      ]
    }
  ],
  "esercizi_descrizione": [
    { "esercizio": "Nome dell'esercizio", "descrizione": "Come si esegue" }
  ]
}
\`\`\`

Regole della struttura:
- Se c'è riscaldamento o mobilità, scrivi nelle "note" di quella riga tutti gli esercizi da fare, con la dose.
- "data" è il lunedì di inizio, scritto AAAA-MM-GG.
- Ogni fase ha le sue settimane; ogni settimana va scritta per intero, anche se uguale alla precedente.
- Una riga per ogni esercizio; "giorno" indica la seduta (Day A, Day B...).
- "ripetizioni" può contenere intervalli, tempi o lati: "8-10", "30s", "10 per lato", "10 min".
- "peso" è solo il numero in kg; se non c'è lascia "". Carichi diversi (percentuali, elastici) vanno in "note".
- "recupero" è in secondi, per esempio "90s"; se non c'è lascia "".
- Non aggiungere testo fuori dal blocco JSON e non abbreviare con "..." o "come sopra".`;

  /* Testo incollato: può essere JSON (anche dentro ``` ```) oppure testo normale. */
  function daIncolla(contenuto, nomePredefinito) {
    const t = String(contenuto).trim().replace(/^\uFEFF/, '');
    const recinto = t.match(/```(?:json)?\s*([{\[][\s\S]*?)```/i);
    const inizio = t.indexOf('{'), fine = t.lastIndexOf('}');
    const candidato = recinto ? recinto[1].trim()
      : /^[{\[]/.test(t) ? t
      : inizio >= 0 && fine > inizio && /\{\s*"/.test(t) ? t.slice(inizio, fine + 1) : null;
    if (candidato) {
      let dati;
      try { dati = JSON.parse(candidato); }
      catch (e) {
        // un testo normale può cominciare con «[»: se contiene esercizi lo si legge come testo
        const comeTesto = !recinto && daTesto(t, nomePredefinito);
        if (comeTesto && contaEsercizi(comeTesto.programma) && !/"\s*:/.test(t)) return comeTesto;
        throw new Error('Il JSON è incompleto o ha un errore di scrittura. Controlla di averlo copiato tutto, dalla prima all\'ultima parentesi.');
      }
      return { programma: daOggetto(dati, nomePredefinito), ignorate: [] };
    }
    return daTesto(t, nomePredefinito);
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
      if (c.sedute.every(s => s.settimana)) {
        const numeri = [...new Set(c.sedute.map(s => s.settimana))];
        for (const n of numeri) {
          const lunedi = new Date(d);
          for (const s of c.sedute.filter(x => x.settimana === n)) {
            while (!giorni.includes(d.getDay())) d.setDate(d.getDate() + 1);
            agenda[iso(d)] = s.id;
            d.setDate(d.getDate() + 1);
          }
          // si riparte dalla settimana successiva
          do { lunedi.setDate(lunedi.getDate() + 7); } while (lunedi < d);
          d.setTime(lunedi.getTime());
        }
        continue;
      }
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
    nuovoEsercizio, nuovaSeduta, nuovoCiclo, rigaEsercizio, daTesto, daFogli, daOggetto, righeCsv, daIncolla, aggiorna, RICHIESTA
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else radice.Programma = api;
})(this);
