/* Lettura dei file: tutto avviene nel dispositivo, nessun file viene inviato in rete. */
(function () {
  'use strict';
  const P = window.Programma;
  const BASE = new URL('../vendor/', document.currentScript.src).href;
  const DIMENSIONE_MASSIMA = 10 * 1024 * 1024;

  function carica(file, globale) {
    if (window[globale]) return Promise.resolve(window[globale]);
    return new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = BASE + file;
      s.onload = () => ok(window[globale]);
      s.onerror = () => { s.remove(); no(new Error('Manca la libreria ' + file + ' per leggere questo tipo di file.')); };
      document.head.appendChild(s);
    });
  }

  async function testoPdf(dati) {
    let pdfjs;
    try { pdfjs = await import(BASE + 'pdf.min.mjs'); }
    catch (e) { throw new Error('Per leggere i PDF apri l\'app da un indirizzo web (non con doppio clic sul file).'); }
    pdfjs.GlobalWorkerOptions.workerSrc = BASE + 'pdf.worker.min.mjs';
    const doc = await pdfjs.getDocument({ data: dati, isEvalSupported: false }).promise;
    const righe = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const contenuto = await (await doc.getPage(n)).getTextContent();
      // ricompone le righe raggruppando i frammenti con la stessa altezza
      const linee = [];
      for (const pezzo of contenuto.items) {
        if (!pezzo.str || !pezzo.str.trim()) continue;
        const x = pezzo.transform[4], y = pezzo.transform[5];
        let linea = linee.find(l => Math.abs(l.y - y) < 3);
        if (!linea) linee.push(linea = { y, pezzi: [] });
        linea.pezzi.push({ x, fine: x + pezzo.width, s: pezzo.str });
      }
      linee.sort((a, b) => b.y - a.y);
      for (const l of linee) {
        l.pezzi.sort((a, b) => a.x - b.x);
        let s = '', fine = null;
        for (const p of l.pezzi) {
          // uno spazio largo indica una colonna di tabella
          if (fine !== null) s += p.x - fine > 14 ? '\t' : (p.x - fine > 1 ? ' ' : '');
          s += p.s;
          fine = p.fine;
        }
        righe.push(s);
      }
    }
    return righe.join('\n');
  }

  async function testoWord(dati) {
    const mammoth = await carica('mammoth.browser.min.js', 'mammoth');
    const { value } = await mammoth.convertToHtml({ arrayBuffer: dati }, { convertImage: mammoth.images.imgElement(() => Promise.resolve({ src: '' })) });
    // DOMParser crea un documento inerte: nessuno script viene eseguito
    const doc = new DOMParser().parseFromString(value, 'text/html');
    const righe = [];
    const visita = el => {
      for (const f of el.children) {
        const tag = f.tagName;
        if (/^H[1-6]$/.test(tag)) righe.push('#'.repeat(+tag[1]) + ' ' + f.textContent);
        else if (tag === 'TABLE') {
          righe.push('');
          for (const tr of f.querySelectorAll('tr')) {
            righe.push('|' + [...tr.children].map(td => td.textContent.replace(/\|/g, '/').trim()).join('|') + '|');
          }
          righe.push('');
        } else if (tag === 'LI') {
          const copia = f.cloneNode(true);
          copia.querySelectorAll('ul,ol').forEach(x => x.remove());
          righe.push('- ' + copia.textContent);
          f.querySelectorAll(':scope > ul, :scope > ol').forEach(visita);
        } else if (tag === 'UL' || tag === 'OL') visita(f);
        else righe.push(f.textContent);
      }
    };
    visita(doc.body);
    return righe.join('\n');
  }

  async function fogliExcel(dati) {
    const XLSX = await carica('xlsx.full.min.js', 'XLSX');
    const libro = XLSX.read(dati, { type: 'array' });
    return libro.SheetNames.map(nome => ({
      nome,
      righe: XLSX.utils.sheet_to_json(libro.Sheets[nome], { header: 1, raw: false, defval: '' })
    }));
  }

  async function leggiFile(file) {
    if (file.size > DIMENSIONE_MASSIMA) throw new Error('File troppo grande (massimo 10 MB).');
    const est = file.name.split('.').pop().toLowerCase();
    const nome = file.name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ');
    let esito;
    if (est === 'json') {
      let dati;
      try { dati = JSON.parse(await file.text()); }
      catch (e) { throw new Error('Il file JSON ha un errore di scrittura: ' + e.message); }
      esito = { programma: P.daOggetto(dati, nome), ignorate: [] };
    } else if (est === 'csv') {
      esito = P.daFogli([{ nome, righe: P.righeCsv(await file.text()) }], nome);
    } else if (est === 'txt' || est === 'md' || est === 'markdown') {
      esito = P.daIncolla(await file.text(), nome);
    } else if (est === 'pdf') {
      esito = P.daTesto(await testoPdf(await file.arrayBuffer()), nome);
    } else if (est === 'docx') {
      esito = P.daTesto(await testoWord(await file.arrayBuffer()), nome);
    } else if (est === 'xlsx' || est === 'xls' || est === 'ods') {
      esito = P.daFogli(await fogliExcel(await file.arrayBuffer()), nome);
    } else if (est === 'doc') {
      throw new Error('Il vecchio formato .doc non si può leggere: salvalo in Word come .docx.');
    } else {
      throw new Error('Tipo di file non riconosciuto: .' + est);
    }
    if (!P.contaEsercizi(esito.programma)) throw new Error('Nel file non ho trovato esercizi. Controlla il formato negli esempi.');
    return esito;
  }

  window.Importa = { leggiFile };
})();
