/* Interfaccia. I dati restano nel dispositivo (localStorage). */
(function () {
  'use strict';
  const P = window.Programma;
  const R = window.Presenze;
  const CHIAVE = 'allenamento.v1';
  const app = document.getElementById('app');
  const MESI = ['Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno', 'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'];
  const GIORNI = [[1, 'Lun'], [2, 'Mar'], [3, 'Mer'], [4, 'Gio'], [5, 'Ven'], [6, 'Sab'], [0, 'Dom']];

  const esc = s => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const dataLunga = s => P.daIso(s).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const oggi = () => P.iso(new Date());

  /* ---------- Archivio ---------- */

  let avviso = null;          // messaggio mostrato nella prossima pagina
  let db = leggi();
  let meseVisto = null;       // {anno, mese}
  let meseDi = '';
  let giornoScelto = '';
  const aperte = new Set();  // sedute aperte nella modifica
  let giornoPresenza = '';

  function leggi() {
    let grezzo = null;
    try { grezzo = localStorage.getItem(CHIAVE); }
    catch (e) { console.error(e); avviso = { testo: 'Il navigatore blocca la memoria: i dati non verranno salvati.', errore: true }; }
    if (grezzo === null) return { soggetti: [], presenze: [] };
    try {
      const d = JSON.parse(grezzo);
      if (d && Array.isArray(d.soggetti)) {
        if (!Array.isArray(d.presenze)) d.presenze = [];
        try { d.soggetti.forEach(s => s.programmi.forEach(P.aggiorna)); } catch (e) { console.error(e); }
        return d;
      }
    } catch (e) { console.error(e); }
    try { localStorage.setItem(CHIAVE + '.danneggiato', grezzo); } catch (e) { console.error(e); }
    avviso = { testo: 'I dati salvati risultano danneggiati. Ne ho conservato una copia nel dispositivo: ripristina l\'ultima copia di sicurezza.', errore: true };
    return { soggetti: [], presenze: [] };
  }
  function salva() {
    try { localStorage.setItem(CHIAVE, JSON.stringify(db)); return true; }
    catch (e) { alert('Non riesco a salvare: la memoria del navigatore è piena o bloccata. Scarica subito una copia di sicurezza.'); return false; }
  }

  const trovaSoggetto = id => db.soggetti.find(s => s.id === id);
  const trovaProgramma = (s, id) => s && s.programmi.find(p => p.id === id);
  function trovaSeduta(p, id) {
    for (const c of p.cicli) {
      const s = c.sedute.find(x => x.id === id);
      if (s) return { ciclo: c, seduta: s };
    }
    return null;
  }
  const quantiFatti = (p, data) => Object.keys(p.registro[data] || {}).length;
  // un giorno passato con spunte resta «svolto» anche se poi la scheda cambia
  const completa = (p, data) => {
    if (!quantiFatti(p, data)) return false;
    const previsti = (p.previsti || {})[data];
    if (data < oggi() && previsti) return quantiFatti(p, data) >= previsti;
    const t = trovaSeduta(p, p.agenda[data]);
    return !!t && t.seduta.esercizi.every(e => p.registro[data][e.id]);
  };
  // toglie dal calendario le sedute eliminate, tranne nei giorni già svolti
  const pulisciAgenda = p => {
    for (const d of Object.keys(p.agenda)) if (!trovaSeduta(p, p.agenda[d]) && !quantiFatti(p, d)) delete p.agenda[d];
  };
  const conArchivio = p => Object.assign(p, { id: P.nuovoId(), agenda: {}, registro: {} });

  /* ---------- Percorsi ---------- */

  const percorso = () => location.hash.replace(/^#\/?/, '').split('/');
  const vai = h => { if (location.hash === h) disegna(); else location.hash = h; };

  function contesto() {
    const [pagina, sid, pid, extra, extra2] = percorso();
    const s = trovaSoggetto(sid);
    const p = trovaProgramma(s, pid);
    return { pagina, s, p, extra, extra2 };
  }

  function disegna() {
    const { pagina, s, p, extra, extra2 } = contesto();
    document.body.classList.toggle('tema-blu', !!s && s.tema === 'blu');
    document.body.classList.toggle('con-barra', !!p && (pagina === 'p' || pagina === 'g'));
    if (pagina === 's' && s) app.innerHTML = paginaSoggetto(s);
    else if (pagina === 'p' && p) app.innerHTML = paginaProgramma(s, p, extra || 'programma');
    else if (pagina === 'g' && p && /^\d{4}-\d{2}-\d{2}$/.test(extra || '')) app.innerHTML = paginaGiorno(s, p, extra, extra2);
    else if (pagina === 'presenze') app.innerHTML = paginaPresenze();
    else app.innerHTML = paginaIniziale();
    avviso = null;
  }

  const riquadroAvviso = () => avviso ? `<div class="avviso ${avviso.errore ? 'errore' : ''}" role="status">${esc(avviso.testo)}${
    avviso.righe && avviso.righe.length ? `<details><summary>${avviso.righe.length} righe non riconosciute</summary><ul>${avviso.righe.map(r => `<li>${esc(r)}</li>`).join('')}</ul></details>` : ''}</div>` : '';

  const testata = (titolo, sotto, indietro, destra = '') => `
    <header class="top">
      ${indietro ? `<a class="icbtn" href="${indietro}" aria-label="Indietro">‹</a>` : '<img src="icona.svg" alt="" class="top-logo">'}
      <div class="top-t"><h1>${esc(titolo)}</h1>${sotto ? `<small>${esc(sotto)}</small>` : ''}</div>${destra}
    </header>`;
  const barra = (s, p, attiva) => `
    <nav class="barra">${[['atleti', '#/', '👥', 'Atleti'], ['programma', `#/p/${s.id}/${p.id}/programma`, '📋', 'Programma'],
      ['calendario', `#/p/${s.id}/${p.id}/calendario`, '📅', 'Calendario'], ['oggi', `#/g/${s.id}/${p.id}/${oggi()}`, '🏋️', 'Oggi'], ['presenze', '#/presenze', '📊', 'Presenze']]
      .map(([k, h, i, n]) => `<a href="${h}" class="${k === attiva ? 'attiva' : ''}"><i aria-hidden="true">${i}</i>${n}</a>`).join('')}</nav>`;
  const sceltaAspetto = (valore, extra) => `<select ${extra}><option value="rosso">Rosso (TrainingLab)</option><option value="blu" ${valore === 'blu' ? 'selected' : ''}>Blu (Renese)</option></select>`;

  const testoLungo = (titolo, righe) => righe && righe.length
    ? `<details class="spiega"><summary>${titolo}</summary>${righe.map(r => `<p>${esc(r).replace(/\n/g, '<br>')}</p>`).join('')}</details>` : '';

  // ultimo peso segnato per lo stesso esercizio prima di quel giorno
  function ultimoPeso(p, nome, data) {
    const n = nome.trim().toLowerCase();
    for (const d of Object.keys(p.registro).filter(x => x < data).sort().reverse()) {
      const r = Object.values(p.registro[d]).find(e => (e.nome || '').trim().toLowerCase() === n && e.peso !== '' && e.peso > 0);
      if (r) return { peso: r.peso, data: d };
    }
    return null;
  }

  /* ---------- Presenze dell'istruttore ---------- */

  const oreTesto = n => String(n).replace('.', ',') + (n === 1 ? ' ora' : ' ore');
  const quantePresenze = n => n + (n === 1 ? ' presenza' : ' presenze');
  const nomeMese = m => MESI[Number(m.slice(5)) - 1] + ' ' + m.slice(0, 4);

  function riquadroPresenza(s, data) {
    const x = R.trova(db.presenze, s.id, data);
    return `<div class="presenza ${x ? 'segnata' : ''}">
      <button class="${x ? '' : 'secondario'}" data-az="presenza" data-id="${data}">${x ? '✓ Istruttore presente' : '✋ Segna la mia presenza'}</button>
      <label>Ore<input type="number" min="0.25" max="12" step="0.25" value="${esc(x ? x.ore : db.ore || 1)}" data-campo="ore" data-id="${data}"></label>
    </div>`;
  }

  function paginaPresenze() {
    const mesi = R.rapporto(db.presenze);
    const totale = mesi.reduce((t, m) => t + m.ore, 0);
    return `
      ${testata('Presenze istruttore', mesi.length ? quantePresenze(db.presenze.length) + ' · ' + oreTesto(Math.round(totale * 100) / 100) : '', '#/')}
      ${mesi.length ? `<div class="riga senza-stampa azioni-rapporto">
        <button data-az="stampa">🖨 Stampa o salva in PDF</button>
        <button class="secondario" data-az="scarica-presenze">Scarica per Excel</button></div>` : '<p class="scheda">Nessuna presenza segnata. Usa il tasto «Segna la mia presenza» nella pagina di un gruppo o nell\'allenamento del giorno.</p>'}
      ${mesi.map(m => `
        <section class="scheda mese-presenze">
          <h2>${nomeMese(m.mese)}</h2>
          <p><strong>${quantePresenze(m.presenze)} · ${oreTesto(m.ore)}</strong></p>
          <table><thead><tr><th>Gruppo o atleta</th><th>Presenze</th><th>Ore</th></tr></thead>
            <tbody>${m.gruppi.map(g => `<tr><td>${esc(g.nome)}</td><td>${g.presenze}</td><td>${esc(String(g.ore).replace('.', ','))}</td></tr>`).join('')}</tbody></table>
          <details><summary>Elenco dei giorni</summary>
            <table><tbody>${m.righe.map(x => `<tr><td>${esc(x.data.split('-').reverse().join('/'))}</td><td>${esc(x.nome)}</td><td>${esc(String(x.ore).replace('.', ','))}</td>
              <td class="senza-stampa"><button class="icona" data-az="togli-presenza" data-id="${x.data}" data-sid="${x.sid}" aria-label="Togli la presenza">✕</button></td></tr>`).join('')}</tbody></table>
          </details>
        </section>`).join('')}`;
  }

  function scarica(nome, contenuto, tipo) {
    const url = URL.createObjectURL(new Blob([contenuto], { type: tipo }));
    Object.assign(document.createElement('a'), { href: url, download: nome }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /* ---------- Pagina iniziale ---------- */

  function paginaIniziale() {
    const schede = db.soggetti.map(s => `
      <li class="scheda riga">
        <a class="cresce" href="#/s/${s.id}"><strong>${esc(s.nome)}</strong>
          <span class="tenue">${s.tipo === 'gruppo' ? 'Gruppo' + (s.membri.length ? ' · ' + s.membri.length + ' atleti' : '') : 'Atleta'} · ${s.programmi.length} programmi</span></a>
        <button class="secondario" data-az="elimina-soggetto" data-id="${s.id}" aria-label="Elimina ${esc(s.nome)}">Elimina</button>
      </li>`).join('');
    return `
      ${testata('Schede di allenamento', 'Atleti e gruppi')}
      ${riquadroAvviso()}
      <a class="bottone secondario rapporto" href="#/presenze">📊 Rapporto presenze istruttore</a>
      <ul class="elenco">${schede || '<li class="vuoto">Nessun atleta o gruppo. Aggiungine uno qui sotto.</li>'}</ul>
      <form class="scheda" data-modulo="soggetto">
        <h2>Nuovo atleta o gruppo</h2>
        <label>Nome<input name="nome" required maxlength="80" autocomplete="off"></label>
        <label>Tipo<select name="tipo"><option value="atleta">Atleta</option><option value="gruppo">Gruppo</option></select></label>
        <label>Aspetto${sceltaAspetto('rosso', 'name="tema"')}</label>
        <label>Atleti del gruppo (uno per riga, facoltativo)<textarea name="membri" rows="3"></textarea></label>
        <button>Aggiungi</button>
      </form>
      <section class="scheda">
        <h2>Copia di sicurezza</h2>
        <p class="tenue">I dati sono salvati solo in questo dispositivo. Scarica una copia ogni tanto, o per passarli a un altro.</p>
        <div class="riga">
          <button class="secondario" data-az="esporta">Scarica la copia</button>
          <label class="bottone secondario">Ripristina una copia<input type="file" accept=".json" data-file="ripristino" hidden></label>
        </div>
      </section>`;
  }

  /* ---------- Atleta o gruppo ---------- */

  function paginaSoggetto(s) {
    if (!giornoPresenza) giornoPresenza = oggi();
    const programmi = s.programmi.map(p => `
      <li class="scheda riga">
        <a class="cresce" href="#/p/${s.id}/${p.id}"><strong>${esc(p.nome)}</strong>
          <span class="tenue">${p.cicli.length} cicli · ${P.contaEsercizi(p)} esercizi</span>
          <span class="pallini">${p.cicli.map(c => `<i style="background:${c.colore}" title="${esc(c.nome)}"></i>`).join('')}</span></a>
        <button class="secondario" data-az="elimina-programma" data-id="${p.id}">Elimina</button>
      </li>`).join('');
    return `
      ${testata(s.nome, s.tipo === 'gruppo' ? 'Gruppo' : 'Atleta', '#/')}
      ${s.membri.length ? `<p class="tenue">${s.membri.map(esc).join(', ')}</p>` : ''}
      ${riquadroAvviso()}
      <section class="scheda">
        <h2>Presenza istruttore</h2>
        <label>Giorno<input type="date" value="${esc(giornoPresenza)}" max="${oggi()}" data-campo="giorno-presenza"></label>
        ${riquadroPresenza(s, giornoPresenza)}
        <a href="#/presenze">Vedi il rapporto di tutti i mesi</a>
      </section>
      <ul class="elenco">${programmi || '<li class="vuoto">Nessun programma.</li>'}</ul>
      <section class="scheda">
        <h2>Prepara il programma con un'IA</h2>
        <p class="tenue">1. Copia la richiesta. 2. Incollala nell'IA che preferisci. 3. Descrivi il programma che vuoi. 4. Incolla qui sotto la risposta.</p>
        <button data-az="copia-richiesta">Copia la richiesta</button>
        <div class="riga ia">${[['ChatGPT', 'https://chatgpt.com/'], ['Claude', 'https://claude.ai/new'], ['Gemini', 'https://gemini.google.com/'],
          ['Copilot', 'https://copilot.microsoft.com/'], ['Perplexity', 'https://www.perplexity.ai/'], ['Mistral', 'https://chat.mistral.ai/']]
          .map(([n, u]) => `<a class="bottone secondario" href="${u}" target="_blank" rel="noopener noreferrer">${n}</a>`).join('')}</div>
        <details><summary>Leggi la richiesta</summary><textarea id="richiesta" rows="12" readonly aria-label="Richiesta per l'IA">${esc(P.RICHIESTA)}</textarea></details>
      </section>
      <section class="scheda">
        <h2>Inserisci un programma</h2>
        <div class="riga">
          <label class="bottone">Carica un file<input type="file" accept=".json,.txt,.md,.markdown,.csv,.pdf,.docx,.doc,.xlsx,.xls,.ods" data-file="programma" hidden></label>
          <button class="secondario" data-az="nuovo-programma">Crea a mano</button>
        </div>
        <p class="tenue">JSON, testo, Markdown, PDF, Word (.docx), Excel.</p>
        <label>Aspetto${sceltaAspetto(s.tema, 'data-campo="tema"')}</label>
        <details><summary>Oppure incolla il testo o la risposta dell'IA</summary>
          <form data-modulo="incolla">
            <textarea name="testo" rows="10" required placeholder="# Forza base&#10;## Ciclo 1 - 4 settimane&#10;### Seduta A&#10;- Squat 4x8 40kg rec 90s&#10;- Plank 3x30&quot; rec 1'"></textarea>
            <button>Leggi il testo</button>
          </form>
        </details>
      </section>`;
  }

  /* ---------- Programma: modifica e calendario ---------- */

  const dataBreve = d => P.daIso(d).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' });
  const dateDi = (p, sedutaId) => Object.keys(p.agenda).filter(d => p.agenda[d] === sedutaId).sort();

  // «Apri» usa il giorno in calendario: il prossimo, altrimenti l'ultimo passato
  const dataDiApertura = (p, sedutaId) => {
    const date = dateDi(p, sedutaId);
    return date.find(d => d >= oggi()) || date[date.length - 1] || oggi();
  };

  // quante sedute a settimana prevede il programma (0 se non è diviso in settimane)
  function sedutePerSettimana(p) {
    const n = {};
    p.cicli.forEach((c, i) => c.sedute.forEach(x => { if (x.settimana) n[i + '-' + x.settimana] = (n[i + '-' + x.settimana] || 0) + 1; }));
    return Math.max(0, ...Object.values(n));
  }

  /* Inizio e giorni della settimana: il calendario si compila da solo. */
  function moduloPianifica(p) {
    const scelti = p.giorni || [];
    const previste = sedutePerSettimana(p);
    const date = Object.keys(p.agenda).sort();
    const campi = `
      <label>Data di inizio<input type="date" name="inizio" required value="${esc(p.inizio || oggi())}"></label>
      <fieldset><legend>In quali giorni vi allenate?</legend>${GIORNI.map(([n, nome]) => `<label class="spunta giorno-scelta"><input type="checkbox" name="giorni" value="${n}" ${scelti.includes(n) ? 'checked' : ''}><span>${nome}</span></label>`).join('')}</fieldset>
      ${previste > 1 ? `<p class="tenue">Il programma prevede ${previste} sedute a settimana: scegli ${previste} giorni.</p>` : ''}
      <button>📅 Organizza il calendario</button>
      <p class="tenue">Le sedute vengono distribuite in ordine sui giorni scelti. I giorni già svolti non vengono toccati.</p>`;
    if (!date.length) return `<form class="scheda pianifica-nuovo" data-modulo="pianifica"><h2>Quando vi allenate?</h2>${campi}</form>`;
    return `<details class="scheda"><summary>📅 In calendario dal ${esc(dataBreve(date[0]))} al ${esc(dataBreve(date[date.length - 1]))} · cambia data o giorni</summary>
      <form data-modulo="pianifica">${campi}</form></details>`;
  }

  function paginaProgramma(s, p, scheda) {
    return `
      ${testata(s.nome, scheda === 'calendario' ? 'Calendario' : 'Programma', '#/s/' + s.id)}
      <input class="titolo" value="${esc(p.nome)}" data-campo="nome-programma" aria-label="Nome del programma">
      ${riquadroAvviso()}
      ${scheda === 'calendario' ? calendario(s, p) : moduloPianifica(p) + editore(s, p)}
      ${barra(s, p, scheda === 'calendario' ? 'calendario' : 'programma')}`;
  }

  function editore(s, p) {
    const campo = (e, nome, etichetta, extra = '') => `<label class="piccolo ${nome}">${etichetta}<input data-campo="es-${nome}" data-id="${e.id}" value="${esc(e[nome] === 0 ? '' : e[nome])}" ${extra}></label>`;
    const molte = p.cicli.reduce((n, c) => n + c.sedute.length, 0) > 4;
    return testoLungo('Indicazioni generali', p.indicazioni) + p.cicli.map(c => `
      <section class="ciclo" style="--colore:${c.colore}">
        <div class="testata-ciclo">
          <input type="color" value="${c.colore}" data-campo="colore" data-id="${c.id}" aria-label="Colore del ciclo">
          <input class="cresce" value="${esc(c.nome)}" data-campo="nome-ciclo" data-id="${c.id}" aria-label="Nome del ciclo">
          <label class="settimane">Settimane<input type="number" min="1" max="52" value="${c.settimane}" data-campo="settimane" data-id="${c.id}"></label>
          <button class="icona" data-az="elimina-ciclo" data-id="${c.id}" aria-label="Elimina ciclo">✕</button>
        </div>
        ${testoLungo('Descrizione della fase', c.descrizione ? [c.descrizione] : [])}
        ${c.sedute.map(sd => `
          <details class="seduta" data-seduta="${sd.id}" ${!molte || aperte.has(sd.id) ? 'open' : ''}>
            <summary>${esc(sd.nome)} <span class="tenue">· ${sd.esercizi.length} esercizi</span></summary>
            ${sd.descrizione ? `<p class="tenue">${esc(sd.descrizione)}</p>` : ''}
            <div class="data-seduta">
              <label class="bottone secondario">📅 Inserisci data<input type="date" data-campo="data-seduta" data-id="${sd.id}" aria-label="Data di ${esc(sd.nome)}"></label>
              <span class="tenue">${dateDi(p, sd.id).length ? 'In calendario: ' + esc(dateDi(p, sd.id).map(dataBreve).join(', ')) : 'Non ancora in calendario'}</span>
            </div>
            <div class="riga">
              <input class="cresce nome-seduta" value="${esc(sd.nome)}" data-campo="nome-seduta" data-id="${sd.id}" aria-label="Nome della seduta">
              <a class="bottone" href="#/g/${s.id}/${p.id}/${dataDiApertura(p, sd.id)}/${sd.id}">Apri</a>
              <button class="icona" data-az="copia-seduta" data-id="${sd.id}" aria-label="Duplica seduta">⧉</button>
              <button class="icona" data-az="elimina-seduta" data-id="${sd.id}" aria-label="Elimina seduta">✕</button>
            </div>
            ${sd.esercizi.map((e, n) => `
              <div class="esercizio-modifica">
                <label class="casella-es">Esercizio ${n + 1}<input class="nome-es" value="${esc(e.nome)}" data-campo="es-nome" data-id="${e.id}" placeholder="Nome dell'esercizio"></label>
                ${campo(e, 'serie', 'Serie', 'inputmode="numeric"')}
                ${campo(e, 'ripetizioni', 'Ripet.')}
                ${campo(e, 'peso', 'Kg', 'inputmode="decimal"')}
                ${campo(e, 'recupero', 'Rec. (s)')}
                <textarea class="note" rows="${Math.min(8, e.note.split('\n').length)}" data-campo="es-note" data-id="${e.id}" placeholder="Note" aria-label="Note">${esc(e.note)}</textarea>
                <span class="azioni">
                  <button class="icona" data-az="su" data-id="${e.id}" aria-label="Sposta su">↑</button>
                  <button class="icona" data-az="giu" data-id="${e.id}" aria-label="Sposta giù">↓</button>
                  <button class="icona" data-az="elimina-esercizio" data-id="${e.id}" aria-label="Elimina esercizio">✕</button>
                </span>
              </div>`).join('')}
            <button class="secondario" data-az="nuovo-esercizio" data-id="${sd.id}">+ Esercizio</button>
          </details>`).join('')}
        <button class="secondario" data-az="nuova-seduta" data-id="${c.id}">+ Seduta</button>
      </section>`).join('') + '<button data-az="nuovo-ciclo">+ Ciclo</button>';
  }

  function calendario(s, p) {
    if (meseDi !== p.id) {
      // si apre sul mese di oggi, o sul primo giorno pianificato se è tutto nel futuro
      const date = Object.keys(p.agenda).sort();
      const d = P.daIso(date.length && date[0] > oggi() ? date[0] : oggi());
      meseVisto = { anno: d.getFullYear(), mese: d.getMonth() };
      meseDi = p.id;
      giornoScelto = '';
    }
    const { anno, mese } = meseVisto;
    const vuoti = (new Date(anno, mese, 1).getDay() + 6) % 7;
    const quanti = new Date(anno, mese + 1, 0).getDate();
    let celle = '<span></span>'.repeat(vuoti);
    for (let g = 1; g <= quanti; g++) {
      const data = P.iso(new Date(anno, mese, g, 12));
      const t = trovaSeduta(p, p.agenda[data]);
      const fatti = quantiFatti(p, data);
      const fatta = completa(p, data);
      const nomeCella = t ? t.seduta.nome : fatti ? 'Svolto' : '';
      celle += `<button class="giorno ${t || fatti ? 'pieno' : ''} ${data === oggi() ? 'oggi' : ''} ${data === giornoScelto ? 'scelto' : ''}" ${t ? `style="--colore:${t.ciclo.colore}"` : ''}
        data-az="scegli-giorno" data-id="${data}" aria-label="${esc(dataLunga(data))}${nomeCella ? ', ' + esc(nomeCella) : ''}${fatta ? ', completata' : ''}">
        <b>${g}${R.trova(db.presenze, s.id, data) ? '<span class="io" title="Istruttore presente">👤</span>' : ''}</b>${nomeCella ? `<small>${fatta ? '✓ ' : fatti ? '◐ ' : ''}${esc(nomeCella)}</small>` : ''}</button>`;
    }

    let dettaglio = '';
    if (giornoScelto) {
      const t = trovaSeduta(p, p.agenda[giornoScelto]);
      const opzioni = p.cicli.map(c => `<optgroup label="${esc(c.nome)}">${c.sedute.map(sd => `<option value="${sd.id}" ${t && t.seduta.id === sd.id ? 'selected' : ''}>${esc(sd.nome)}</option>`).join('')}</optgroup>`).join('');
      dettaglio = `
        <section class="scheda">
          <h2>${esc(dataLunga(giornoScelto))}</h2>
          <label>Seduta di questo giorno<select data-campo="assegna"><option value="">Riposo</option>${opzioni}</select></label>
          ${t || quantiFatti(p, giornoScelto) ? `<a class="bottone" href="#/g/${s.id}/${p.id}/${giornoScelto}">Apri l'allenamento</a>` : ''}
        </section>`;
    }

    return `
      <div class="riga mese">
        <button class="secondario" data-az="mese" data-id="-1" aria-label="Mese precedente">‹</button>
        <h2 class="cresce">${MESI[mese]} ${anno}</h2>
        <button class="secondario" data-az="mese" data-id="1" aria-label="Mese successivo">›</button>
      </div>
      <div class="griglia">${GIORNI.map(([, n]) => `<em>${n}</em>`).join('')}${celle}</div>
      <p class="legenda">${p.cicli.map(c => `<span><i style="background:${c.colore}"></i>${esc(c.nome)}</span>`).join('')}</p>
      ${dettaglio}
      ${moduloPianifica(p)}`;
  }

  /* ---------- Allenamento del giorno (pagina intera) ---------- */

  function paginaGiorno(s, p, data, sedutaId) {
    const t = trovaSeduta(p, sedutaId || p.agenda[data]);
    const ritorno = `#/p/${s.id}/${p.id}/${sedutaId ? 'programma' : 'calendario'}`;
    const registro = p.registro[data] || {};
    const previsti = t ? t.seduta.esercizi : [];
    // esercizi svolti quel giorno che non fanno più parte della seduta
    const altri = Object.keys(registro).filter(id => !previsti.some(e => e.id === id))
      .map(id => ({ ...registro[id], id, note: 'Svolto quel giorno' }));
    const lista = previsti.concat(altri);
    if (!t && !lista.length) return testata(s.nome, dataLunga(data), ritorno) +
      `<p class="scheda">Nessuna seduta in questo giorno. Scegli il giorno sul calendario.</p>${barra(s, p, 'oggi')}`;
    const fatti = lista.filter(e => registro[e.id]).length;
    const colore = t ? t.ciclo.colore : '#6b7785';
    const regola = (e, v, chiave, etichetta, valore, passo) => `
      <div class="regola"><span>${etichetta}</span>
        <div><button data-az="varia" data-id="${e.id}" data-chiave="${chiave}" data-passo="${-passo}" aria-label="Diminuisci ${etichetta}">−</button>
        <output class="${String(valore).length > 6 ? 'lungo' : ''}">${esc(valore === '' ? '–' : valore)}</output>
        <button data-az="varia" data-id="${e.id}" data-chiave="${chiave}" data-passo="${passo}" aria-label="Aumenta ${etichetta}">+</button></div></div>`;
    return `
      ${testata(s.nome, dataLunga(data), ritorno, document.fullscreenEnabled ? '<button class="icbtn" data-az="schermo" aria-label="Schermo intero">⛶</button>' : '')}
      <section class="testata-giorno" style="--colore:${colore}">
        <h2>${esc(t ? t.seduta.nome : 'Allenamento svolto')}</h2>
        <p class="tenue">${t ? esc(t.ciclo.nome) : ''}</p>
        <label class="data">Data<input type="date" value="${data}" data-campo="data-giorno"></label>
        ${t && t.seduta.descrizione ? `<p class="tenue">${esc(t.seduta.descrizione)}</p>` : ''}
        ${testoLungo('Indicazioni generali', p.indicazioni)}
        ${data <= oggi() ? riquadroPresenza(s, data) : ''}
        <p><strong>${fatti} di ${lista.length}</strong> esercizi fatti</p>
        <progress max="${lista.length || 1}" value="${fatti}"></progress>
      </section>
      <ol class="elenco">${lista.map(e => {
        const fatto = registro[e.id];
        const v = fatto || e; // se è fatto si vedono i valori usati quel giorno
        const prima = ultimoPeso(p, e.nome, data);
        return `<li class="scheda esercizio ${fatto ? 'fatto' : ''}" style="--colore:${colore}">
          <label class="titolo-es"><input type="checkbox" data-campo="fatto" data-id="${e.id}" ${fatto ? 'checked' : ''}><strong>${esc(e.nome || 'Esercizio')}</strong></label>
          ${e.note ? `<p class="nota">${esc(e.note)}</p>` : ''}
          ${testoLungo('Come si esegue', e.descrizione ? [e.descrizione] : [])}
          ${prima ? `<p class="tenue">Ultima volta: <strong>${esc(prima.peso)} kg</strong> (${esc(P.daIso(prima.data).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }))})</p>` : ''}
          <div class="regole">
            ${regola(e, v, 'serie', 'Serie', v.serie, 1)}
            ${regola(e, v, 'ripetizioni', 'Ripetizioni', v.ripetizioni, 1)}
            ${regola(e, v, 'peso', 'Peso kg', v.peso, 2.5)}
            ${regola(e, v, 'recupero', 'Recupero s', v.recupero, 15)}
          </div>
          ${v.recupero ? `<button class="secondario" data-az="timer" data-id="${esc(v.recupero)}">⏱ Avvia recupero ${esc(v.recupero)}s</button>` : ''}
        </li>`;
      }).join('')}</ol>
      <p class="tenue centro">Le modifiche di oggi e dei giorni futuri aggiornano la scheda. Sui giorni passati già spuntati correggono solo quel giorno.</p>
      ${barra(s, p, 'oggi')}`;
  }

  /* ---------- Cronometro di recupero ---------- */

  let timer = null;
  const boxTimer = document.getElementById('timer');
  function fermaTimer() { clearInterval(timer); timer = null; boxTimer.hidden = true; }
  function avviaTimer(secondi) {
    fermaTimer();
    const fine = Date.now() + secondi * 1000;
    const passo = () => {
      const resta = Math.max(0, Math.ceil((fine - Date.now()) / 1000));
      boxTimer.querySelector('output').textContent = resta ? `${Math.floor(resta / 60)}:${String(resta % 60).padStart(2, '0')}` : 'Via!';
      if (!resta) {
        clearInterval(timer);
        if (navigator.vibrate) navigator.vibrate([300, 100, 300]);
      }
    };
    boxTimer.hidden = false;
    timer = setInterval(passo, 250);
    passo();
  }
  boxTimer.querySelector('button').addEventListener('click', fermaTimer);

  /* ---------- Azioni ---------- */

  function tuttiEsercizi(p) {
    const r = [];
    p.cicli.forEach(c => c.sedute.forEach(s => s.esercizi.forEach((e, i) => r.push({ c, s, e, i }))));
    return r;
  }

  app.addEventListener('click', ev => {
    const b = ev.target.closest('[data-az]');
    if (!b) return;
    const { az, id } = b.dataset;
    const { s, p, extra, extra2 } = contesto();
    const conferma = m => window.confirm(m);

    switch (az) {
      case 'elimina-soggetto':
        if (!conferma('Eliminare «' + trovaSoggetto(id).nome + '» con tutti i suoi programmi?')) return;
        db.soggetti = db.soggetti.filter(x => x.id !== id); break;
      case 'elimina-programma':
        if (!conferma('Eliminare il programma «' + trovaProgramma(s, id).nome + '»?')) return;
        s.programmi = s.programmi.filter(x => x.id !== id); break;
      case 'nuovo-programma': {
        const np = conArchivio({ nome: 'Nuovo programma', cicli: [P.nuovoCiclo('Ciclo 1', 0)] });
        np.cicli[0].sedute.push(P.nuovaSeduta('Seduta A'));
        s.programmi.push(np); salva(); return vai(`#/p/${s.id}/${np.id}`);
      }
      case 'nuovo-ciclo': p.cicli.push(P.nuovoCiclo('', p.cicli.length)); break;
      case 'elimina-ciclo':
        if (!conferma('Eliminare il ciclo con le sue sedute?')) return;
        p.cicli = p.cicli.filter(c => c.id !== id); pulisciAgenda(p); break;
      case 'nuova-seduta': {
        const c = p.cicli.find(x => x.id === id);
        const nuova = P.nuovaSeduta('Seduta ' + (c.sedute.length + 1));
        const ultima = c.sedute[c.sedute.length - 1];
        if (ultima && ultima.settimana) nuova.settimana = ultima.settimana;
        aperte.add(nuova.id);
        c.sedute.push(nuova); break;
      }
      case 'copia-seduta': {
        const t = trovaSeduta(p, id);
        const copia = P.nuovaSeduta(t.seduta.nome + ' (copia)');
        copia.esercizi = t.seduta.esercizi.map(e => ({ ...e, id: P.nuovoId() }));
        if (t.seduta.settimana) copia.settimana = t.seduta.settimana;
        aperte.add(copia.id);
        t.ciclo.sedute.push(copia); break;
      }
      case 'elimina-seduta': {
        if (!conferma('Eliminare la seduta?')) return;
        const t = trovaSeduta(p, id);
        t.ciclo.sedute = t.ciclo.sedute.filter(x => x.id !== id); pulisciAgenda(p); break;
      }
      case 'nuovo-esercizio': trovaSeduta(p, id).seduta.esercizi.push(P.nuovoEsercizio()); break;
      case 'elimina-esercizio': case 'su': case 'giu': {
        const t = tuttiEsercizi(p).find(x => x.e.id === id);
        const lista = t.s.esercizi;
        if (az === 'elimina-esercizio') {
          if (t.e.nome && !conferma('Eliminare «' + t.e.nome + '»?')) return;
          lista.splice(t.i, 1);
        } else {
          const j = t.i + (az === 'su' ? -1 : 1);
          if (j < 0 || j >= lista.length) return;
          [lista[t.i], lista[j]] = [lista[j], lista[t.i]];
        }
        break;
      }
      case 'mese': {
        const d = new Date(meseVisto.anno, meseVisto.mese + Number(id), 1);
        meseVisto = { anno: d.getFullYear(), mese: d.getMonth() };
        giornoScelto = ''; return disegna();
      }
      case 'scegli-giorno': giornoScelto = id; return disegna();
      case 'varia': {
        const chiave = b.dataset.chiave, passo = Number(b.dataset.passo);
        const trovato = tuttiEsercizi(p).find(x => x.e.id === id);
        const registrato = (p.registro[extra] || {})[id];
        const e = trovato && !(registrato && extra < oggi()) ? trovato.e : null;
        const base = registrato || e;
        let v;
        if (chiave === 'peso') {
          const prima = base.peso === '' && ultimoPeso(p, base.nome, extra);
          v = prima ? prima.peso : Math.max(0, Math.round(((Number(base.peso) || 0) + passo) * 100) / 100);
        }
        else if (chiave === 'recupero') v = Math.max(0, (base.recupero || 0) + passo);
        else v = P.varia(base[chiave], passo);
        if (e) e[chiave] = v;
        if (registrato) registrato[chiave] = v;
        break;
      }
      case 'copia-richiesta': {
        // senza permesso di copia si mostra il testo già selezionato
        const aMano = () => {
          const area = document.getElementById('richiesta');
          area.closest('details').open = true;
          area.select();
          alert('Copia il testo selezionato.');
        };
        if (!navigator.clipboard) return aMano();
        navigator.clipboard.writeText(P.RICHIESTA).then(() => { b.textContent = 'Copiata ✓'; }, aMano);
        return;
      }
      case 'presenza': {
        const soggetto = s;
        if (id > oggi()) return alert('Non si può segnare la presenza per un giorno futuro.');
        if (R.trova(db.presenze, soggetto.id, id)) {
          if (!conferma('Togliere la presenza di questo giorno?')) return;
          db.presenze = R.togli(db.presenze, soggetto.id, id);
        } else {
          const campo = app.querySelector('[data-campo="ore"]');
          db.ore = R.oreValide(campo ? campo.value : 1);
          R.segna(db.presenze, soggetto, id, db.ore);
        }
        break;
      }
      case 'togli-presenza':
        if (!conferma('Togliere questa presenza?')) return;
        db.presenze = R.togli(db.presenze, b.dataset.sid, id); break;
      case 'stampa':
        app.querySelectorAll('details').forEach(d => { d.open = true; });
        return window.print();
      case 'scarica-presenze': return scarica('presenze-' + oggi() + '.csv', R.csv(db.presenze), 'text/csv;charset=utf-8');
      case 'timer': return avviaTimer(Number(id));
      case 'schermo':
        if (document.fullscreenElement) document.exitFullscreen();
        else document.documentElement.requestFullscreen().catch(e => console.warn(e));
        return;
      case 'esporta': {
        const url = URL.createObjectURL(new Blob([JSON.stringify(db, null, 1)], { type: 'application/json' }));
        const a = Object.assign(document.createElement('a'), { href: url, download: 'allenamenti-' + oggi() + '.json' });
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        return;
      }
      default: return;
    }
    salva();
    disegna();
  });

  app.addEventListener('change', async ev => {
    const el = ev.target;
    if (el.dataset.file) return caricaFile(el);
    const campo = el.dataset.campo;
    if (!campo) return;
    const { s, p, extra, extra2 } = contesto();
    const id = el.dataset.id;
    if (campo === 'giorno-presenza') {
      if (!el.value || el.value < '2000') return;
      giornoPresenza = el.value > oggi() ? oggi() : el.value;
      return disegna();
    }
    if (campo === 'ore') {
      db.ore = R.oreValide(el.value);
      if (R.trova(db.presenze, s.id, id)) R.segna(db.presenze, s, id, db.ore);
      el.value = db.ore;
      salva(); return;
    }

    if (campo === 'nome-programma') p.nome = el.value.trim() || p.nome;
    else if (campo === 'tema') { s.tema = el.value === 'blu' ? 'blu' : 'rosso'; salva(); return disegna(); }
    else if (campo === 'nome-ciclo') p.cicli.find(c => c.id === id).nome = el.value;
    else if (campo === 'settimane') p.cicli.find(c => c.id === id).settimane = Math.min(52, Math.max(1, parseInt(el.value, 10) || 1));
    else if (campo === 'colore') {
      p.cicli.find(c => c.id === id).colore = el.value;
      el.closest('.ciclo').style.setProperty('--colore', el.value);
    } else if (campo === 'nome-seduta') trovaSeduta(p, id).seduta.nome = el.value;
    else if (campo.startsWith('es-')) {
      const e = tuttiEsercizi(p).find(x => x.e.id === id).e;
      const chiave = campo.slice(3);
      e[chiave] = chiave === 'peso' ? P.numero(el.value) : chiave === 'recupero' ? P.tempo(el.value) : el.value.trim();
      if (chiave === 'peso' || chiave === 'recupero') el.value = e[chiave] === 0 && chiave === 'recupero' ? '' : e[chiave];
    } else if (campo === 'assegna') {
      if (el.value) p.agenda[giornoScelto] = el.value;
      else delete p.agenda[giornoScelto];
      salva(); return disegna();
    } else if (campo === 'data-seduta') {
      // scrivendo a mano l'anno arriva una cifra alla volta: si aspetta che sia completo
      if (!el.value || el.value < '2000') return;
      if (quantiFatti(p, el.value)) { el.value = ''; return alert('In quel giorno ci sono già esercizi svolti: scegli un\'altra data.'); }
      // una seduta con una sola data viene spostata, altrimenti si aggiunge il giorno
      const prima = dateDi(p, id);
      if (prima.length === 1 && !quantiFatti(p, prima[0])) delete p.agenda[prima[0]];
      p.agenda[el.value] = id;
      salva(); return disegna();
    } else if (campo === 'data-giorno') {
      if (!el.value) return;
      const sd = extra2 || p.agenda[extra];
      // la seduta aperta segue la nuova data
      return vai(`#/g/${s.id}/${p.id}/${el.value}/${sd}`);
    } else if (campo === 'fatto') {
      const trovato = tuttiEsercizi(p).find(x => x.e.id === id);
      const r = p.registro[extra] || (p.registro[extra] = {});
      if (el.checked && trovato) {
        const e = trovato.e;
        r[id] = { nome: e.nome, serie: e.serie, ripetizioni: e.ripetizioni, peso: e.peso, recupero: e.recupero };
        // una seduta svolta compare nel calendario
        if (!trovaSeduta(p, p.agenda[extra])) p.agenda[extra] = extra2 || p.agenda[extra];
        const seduta = trovaSeduta(p, extra2 || p.agenda[extra]);
        if (seduta) (p.previsti || (p.previsti = {}))[extra] = seduta.seduta.esercizi.length;
      } else if (!el.checked) {
        if (!trovato && !window.confirm('Questo esercizio non è più nella scheda: togliendo la spunta si perde la registrazione. Continuare?')) { el.checked = true; return; }
        delete r[id];
      }
      if (!Object.keys(r).length) delete p.registro[extra];
      salva(); return disegna();
    }
    salva();
  });

  // ricorda quali sedute sono aperte quando la pagina si ridisegna
  app.addEventListener('toggle', ev => {
    const id = ev.target.dataset && ev.target.dataset.seduta;
    if (id) ev.target.open ? aperte.add(id) : aperte.delete(id);
  }, true);

  app.addEventListener('submit', ev => {
    ev.preventDefault();
    const modulo = ev.target;
    const dati = new FormData(modulo);
    const { s, p } = contesto();
    if (modulo.dataset.modulo === 'soggetto') {
      const nome = dati.get('nome').trim();
      if (!nome) return;
      const nuovo = {
        id: P.nuovoId(), nome, tipo: dati.get('tipo') === 'gruppo' ? 'gruppo' : 'atleta', tema: dati.get('tema') === 'blu' ? 'blu' : 'rosso',
        membri: dati.get('membri').split('\n').map(x => x.trim()).filter(Boolean), programmi: []
      };
      db.soggetti.push(nuovo); salva(); return vai('#/s/' + nuovo.id);
    }
    if (modulo.dataset.modulo === 'incolla') {
      let esito;
      try { esito = P.daIncolla(dati.get('testo'), 'Programma'); }
      catch (e) { console.warn(e); return alert(e.message); }
      if (!P.contaEsercizi(esito.programma)) {
        // non si ridisegna, così il testo incollato non va perso
        return alert('Non ho trovato esercizi. Scrivi per esempio: Squat 4x8 40kg rec 90s');
      }
      return aggiungiImportato(s, esito);
    }
    if (modulo.dataset.modulo === 'pianifica') {
      const giorni = dati.getAll('giorni').map(Number);
      if (!giorni.length) return alert('Scegli almeno un giorno della settimana.');
      const inizio = dati.get('inizio');
      // si riorganizza tutto il programma: restano solo i giorni già svolti
      for (const d of Object.keys(p.agenda)) if (!quantiFatti(p, d)) delete p.agenda[d];
      p.inizio = inizio;
      p.giorni = giorni;
      for (const [d, sd] of Object.entries(P.pianifica(p, inizio, giorni))) if (!quantiFatti(p, d)) p.agenda[d] = sd;
      const d = P.daIso(inizio);
      const mostrato = inizio > oggi() ? d : new Date();
      meseVisto = { anno: mostrato.getFullYear(), mese: mostrato.getMonth() };
      meseDi = p.id;
      giornoScelto = '';
      avviso = { testo: 'Calendario organizzato.' };
      salva(); vai(`#/p/${s.id}/${p.id}/calendario`);
    }
  });

  function aggiungiImportato(s, esito) {
    const np = conArchivio(esito.programma);
    s.programmi.push(np);
    salva();
    const senzaNome = np.cicli.flatMap(c => c.sedute.flatMap(x => x.esercizi)).filter(e => !e.nome).length;
    avviso = { testo: `Programma letto: ${np.cicli.length} cicli, ${P.contaEsercizi(np)} esercizi. ` +
      (senzaNome ? `Attenzione: ${senzaNome} esercizi sono senza nome.` : 'Controlla e correggi qui sotto.'), righe: esito.ignorate, errore: senzaNome > 0 };
    vai(`#/p/${s.id}/${np.id}`);
  }

  /* Ripulisce una copia di sicurezza prima di usarla: identificativi e colori devono essere sicuri. */
  function copiaValida(d) {
    const idOk = x => typeof x === 'string' && /^[a-z0-9]+$/.test(x);
    const oggetto = x => !!x && typeof x === 'object' && !Array.isArray(x);
    const testo = x => typeof x === 'string';
    const valori = e => oggetto(e) && testo(e.nome) && testo(e.serie) && testo(e.ripetizioni) &&
      (e.peso === '' || Number.isFinite(e.peso)) && Number.isFinite(e.recupero);
    const data = x => /^\d{4}-\d{2}-\d{2}$/.test(x);
    const forse = x => x === undefined || testo(x);
    return oggetto(d) && (d.presenze === undefined || (Array.isArray(d.presenze) && d.presenze.every(R.valida))) &&
      (d.ore === undefined || Number.isFinite(d.ore)) && Array.isArray(d.soggetti) && d.soggetti.every(s => oggetto(s) && idOk(s.id) && testo(s.nome) &&
      Array.isArray(s.membri) && s.membri.every(testo) && Array.isArray(s.programmi) &&
      s.programmi.every(p => oggetto(p) && idOk(p.id) && testo(p.nome) && Array.isArray(p.cicli) &&
        (p.indicazioni === undefined || (Array.isArray(p.indicazioni) && p.indicazioni.every(testo))) && forse(p.inizio) &&
        (p.giorni === undefined || (Array.isArray(p.giorni) && p.giorni.every(n => Number.isInteger(n) && n >= 0 && n <= 6))) &&
        oggetto(p.agenda) && Object.entries(p.agenda).every(([k, v]) => data(k) && (v === '' || idOk(v))) &&
        oggetto(p.registro) && Object.entries(p.registro).every(([k, r]) => data(k) && oggetto(r) &&
          Object.entries(r).every(([id, e]) => idOk(id) && valori(e))) &&
        p.cicli.every(c => oggetto(c) && idOk(c.id) && testo(c.nome) && P.coloreValido(c.colore) && Number.isInteger(c.settimane) && forse(c.descrizione) && Array.isArray(c.sedute) &&
          c.sedute.every(x => oggetto(x) && idOk(x.id) && testo(x.nome) && Array.isArray(x.esercizi) &&
            forse(x.descrizione) && (x.settimana === undefined || Number.isInteger(x.settimana)) && x.esercizi.every(e => valori(e) && idOk(e.id) && testo(e.note) && forse(e.descrizione))))));
  }

  async function caricaFile(el) {
    const file = el.files[0];
    if (!file) return;
    const { s } = contesto();
    const tipo = el.dataset.file;
    el.value = '';
    try {
      if (tipo === 'ripristino') {
        const d = JSON.parse(await file.text());
        if (!copiaValida(d)) throw new Error('Questo file non è una copia di sicurezza valida.');
        if ((db.soggetti.length || db.presenze.length) && !window.confirm('I dati attuali saranno sostituiti da quelli della copia. Continuare?')) return;
        d.soggetti.forEach(s => s.programmi.forEach(P.aggiorna));
        if (!d.presenze) d.presenze = [];
        const prima = db;
        db = d;
        if (!salva()) db = prima;
        else avviso = { testo: 'Copia ripristinata.' };
        return disegna();
      }
      const esito = await window.Importa.leggiFile(file);
      const attuale = trovaSoggetto(s.id);
      if (!attuale) throw new Error('L\'atleta o il gruppo è stato eliminato: programma non inserito.');
      aggiungiImportato(attuale, esito);
    } catch (e) {
      console.error(e);
      avviso = { testo: e.message, errore: true };
      disegna();
    }
  }

  // un'altra finestra ha salvato: si rileggono i dati per non sovrascriverli
  window.addEventListener('storage', ev => {
    if (ev.key !== CHIAVE && ev.key !== null) return;
    db = leggi();
    disegna();
  });
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(e => console.warn(e));
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && giornoPresenza && percorso()[0] === 's') { giornoPresenza = ''; disegna(); }
  });
  window.addEventListener('hashchange', () => { fermaTimer(); giornoPresenza = ''; window.scrollTo(0, 0); disegna(); });
  disegna();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(e => console.warn(e));
  }
})();
