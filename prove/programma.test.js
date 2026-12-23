const prova = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const P = require('../js/programma.js');
const leggi = f => fs.readFileSync(__dirname + '/../esempi/' + f, 'utf8');

prova('tempo di recupero nelle varie scritture', () => {
  for (const [v, s] of [['90', 90], ['90s', 90], ["1'30\"", 90], ['1:30', 90], ['2 min', 120], ["2'", 120], [2, 120], ['', 0]]) {
    assert.strictEqual(P.tempo(v), s, String(v));
  }
});

prova('riga di esercizio', () => {
  const e = P.rigaEsercizio('- Stacco rumeno: 4x8-10 32,5 kg rec 1\'30" (lento in discesa)');
  assert.strictEqual(e.nome, 'Stacco rumeno');
  assert.strictEqual(e.serie, '4');
  assert.strictEqual(e.ripetizioni, '8-10');
  assert.strictEqual(e.peso, '32,5');
  assert.strictEqual(P.tempo(e.recupero), 90);
  assert.match(e.note, /lento in discesa/);
});

prova('esempio Markdown: cicli, colori, sedute', () => {
  const { programma: p, ignorate } = P.daTesto(leggi('programma-esempio.md'));
  assert.strictEqual(p.nome, 'Allenamento funzionale - base');
  assert.strictEqual(p.cicli.length, 2);
  assert.deepStrictEqual(p.cicli.map(c => c.settimane), [4, 4]);
  assert.notStrictEqual(p.cicli[0].colore, p.cicli[1].colore);
  assert.strictEqual(P.contaEsercizi(p), 10);
  assert.deepStrictEqual(ignorate, []);
});

prova('tabella Markdown e testo con barre', () => {
  const t = 'Ciclo 1\nSeduta A\n| Esercizio | Serie | Ripetizioni | Peso | Recupero |\n|---|---|---|---|---|\n| Squat | 4 | 8 | 40 kg | 90 |\n| Panca | 3x10 |  | 30 | 1 min |';
  const e = P.daTesto(t).programma.cicli[0].sedute[0].esercizi;
  assert.deepStrictEqual(e.map(x => [x.nome, x.serie, x.ripetizioni, x.peso, x.recupero]), [['Squat', '4', '8', 40, 90], ['Panca', '3', '10', 30, 60]]);
});

prova('fogli Excel con colonne ciclo e seduta', () => {
  const righe = [['Ciclo', 'Seduta', 'Esercizio', 'Serie', 'Rip', 'Kg', 'Rec'], ['1', 'A', 'Squat', '3', '10', '20', '60'], ['', '', 'Affondi', '3', '12', '', ''], ['2', 'A', 'Stacco', '5', '5', '60', '120']];
  const p = P.daFogli([{ nome: 'Foglio1', righe }], 'x').programma;
  assert.strictEqual(p.cicli.length, 2);
  assert.strictEqual(P.contaEsercizi(p), 3);
});

prova('JSON: identificativi nuovi e colore non valido sostituito', () => {
  const p = P.daOggetto(JSON.parse(leggi('programma-esempio.json')));
  assert.strictEqual(P.contaEsercizi(p), 2);
  const q = P.daOggetto({ cicli: [{ id: '"><x', colore: 'red;x', sedute: [] }] });
  assert.match(q.cicli[0].id, /^[a-z0-9]+$/);
  assert.ok(P.coloreValido(q.cicli[0].colore));
});

prova('pianificazione sul calendario', () => {
  const p = P.daTesto(leggi('programma-esempio.md')).programma;
  const agenda = P.pianifica(p, '2027-01-04', [1, 4]); // lunedì e giovedì
  const date = Object.keys(agenda);
  assert.strictEqual(date.length, 16);
  assert.deepStrictEqual(date.slice(0, 2), ['2027-01-04', '2027-01-07']);
  assert.strictEqual(agenda['2027-01-04'], p.cicli[0].sedute[0].id);
  assert.strictEqual(agenda['2027-01-07'], p.cicli[0].sedute[1].id);
  assert.strictEqual(agenda[date[8]], p.cicli[1].sedute[0].id);
});

prova('variazione delle ripetizioni', () => {
  assert.strictEqual(P.varia('8-10', 1), '9-11');
  assert.strictEqual(P.varia('30"', -1), '29"');
  assert.strictEqual(P.varia('1', -1), '1');
});

prova('tabella senza separatori, come esce da un PDF', () => {
  const t = 'Programma PDF\nCiclo 1\nSeduta A\nEsercizio Serie Ripetizioni Peso Recupero\nSquat\t4\t8\t40\t90\nPanca piana 3 10 30 60\nPlank 3 30" 45';
  const { programma: p, ignorate } = P.daTesto(t);
  const e = p.cicli[0].sedute[0].esercizi;
  assert.deepStrictEqual(e.map(x => [x.nome, x.serie, x.ripetizioni, x.peso, x.recupero]),
    [['Squat', '4', '8', 40, 90], ['Panca piana', '3', '10', 30, 60], ['Plank', '3', '30"', '', 45]]);
  assert.deepStrictEqual(ignorate, []);
});

prova('celle unite: ciclo ripetuto e seduta solo sulla prima riga', () => {
  const righe = [['Ciclo', 'Seduta', 'Esercizio', 'Serie'], ['1', 'A', 'Squat', '3'], ['1', '', 'Affondi', '3'], ['', '', '', '9']];
  const { programma: p, ignorate } = P.daFogli([{ nome: 'F', righe }, { nome: 'Senza titoli', righe: [['Panca', '3x10']] }], 'x');
  assert.deepStrictEqual(p.cicli[0].sedute.map(s => s.esercizi.length), [2]);
  assert.strictEqual(ignorate.length, 2);
});

prova('CSV separato da virgole, con virgolette', () => {
  const t = 'Seduta,Esercizio,Serie,Ripetizioni,Kg\r\nA,"Squat, lento",3,10,"22,5"\r\n';
  const e = P.daFogli([{ nome: 'x', righe: P.righeCsv(t) }], 'x').programma.cicli[0].sedute[0].esercizi[0];
  assert.deepStrictEqual([e.nome, e.serie, e.peso], ['Squat, lento', '3', 22.5]);
});

const nomi = p => p.cicli.flatMap(c => c.sedute.flatMap(s => s.esercizi.map(e => e.nome)));

prova('JSON con maiuscole e righe piatte', () => {
  const p = P.daOggetto([{ Ciclo: 1, Seduta: 'A', Esercizio: 'Squat', Serie: 3, Carico: '2x16kg' }, { Ciclo: 2, Seduta: 'A', Nome_Esercizio: 'Stacco' }]);
  assert.deepStrictEqual(nomi(p), ['Squat', 'Stacco']);
  assert.strictEqual(p.cicli.length, 2);
  assert.strictEqual(p.cicli[0].sedute[0].esercizi[0].peso, '');
  assert.match(p.cicli[0].sedute[0].esercizi[0].note, /2x16kg/);
});

prova('JSON a blocchi di TrainingLab: una seduta sola', () => {
  const p = P.daOggetto({ titolo: 'Forza gambe', blocchi: [
    { nome: 'Riscaldamento', esercizi: [{ nome: 'Corsa', durata: '5 min' }] },
    { nome: 'Centrale', esercizi: [{ Name: 'Affondi', rip: '10', rec: '30″' }, 'Plank 3x30s'] }] });
  assert.strictEqual(p.nome, 'Forza gambe');
  assert.strictEqual(p.cicli.length, 1);
  assert.strictEqual(p.cicli[0].sedute.length, 1);
  assert.deepStrictEqual(nomi(p), ['Corsa', 'Affondi', 'Plank']);
  assert.strictEqual(p.cicli[0].sedute[0].esercizi[0].ripetizioni, '5 min');
});

prova('JSON con sedute come chiavi e nomi annidati o insoliti', () => {
  const p = P.daOggetto({ cicli: { 'Adattamento': { sedute: { 'Lunedì': [{ esercizio: { nome: 'Panca' } }, { 'Squat': { serie: 4 } }, { descrizione_breve: 'Ponte glutei', serie: 3 }] } } } });
  assert.strictEqual(p.cicli[0].nome, 'Adattamento');
  assert.strictEqual(p.cicli[0].sedute[0].nome, 'Lunedì');
  assert.deepStrictEqual(nomi(p), ['Panca', 'Squat', 'Ponte glutei']);
});

prova('JSON: chiave «attività», nome come chiave, cadenza e righe vuote', () => {
  assert.deepStrictEqual(nomi(P.daOggetto([{ giorno: 'Lunedì', 'attività': 'Squat', serie: 3 }])), ['Squat']);
  assert.deepStrictEqual(nomi(P.daOggetto([{ 'attività': 'Squat' }, { 'attività': 'Panca' }])), ['Squat', 'Panca']);
  assert.deepStrictEqual(nomi(P.daOggetto({ esercizi: { Squat: ['3x10'] } })), ['Squat']);
  assert.deepStrictEqual(nomi(P.daOggetto([{ seduta: 'A', nome: 'Stacco' }, null, 7])), ['Stacco']);
  const e = P.daOggetto([{ nome: 'Panca', tempo: '3010', ripetizioni: 8 }]).cicli[0].sedute[0].esercizi[0];
  assert.deepStrictEqual([e.ripetizioni, e.note], ['8', 'Cadenza: 3010']);
});

prova('JSON: giorni come chiavi e nomi annidati', () => {
  const p = P.daOggetto({ 'Lunedì': [{ nome: 'Squat', serie: 3 }], 'Giovedì': { Stacco: { serie: 4 } } });
  assert.deepStrictEqual(p.cicli[0].sedute.map(s => s.nome), ['Lunedì', 'Giovedì']);
  assert.deepStrictEqual(nomi(p), ['Squat', 'Stacco']);
  assert.deepStrictEqual(nomi(P.daOggetto({ sedute: { 'Giorno 1': 'Squat 3x10', A: { Panca: { serie: 3 } } } })), ['Squat', 'Panca']);
  assert.deepStrictEqual(nomi(P.daOggetto({ esercizi: [{ nome: { it: 'Squat' } }, { nome: ['Panca'] }, { esercizio: { nome: 'Ponte', serie: 3 } }] })), ['Squat', 'Panca', 'Ponte']);
});

prova('fasi divise in settimane con righe, giorni e serie×ripetizioni', () => {
  const riga = (giorno, esercizio, serie_rep, recupero = '90"') => ({ giorno, esercizio, serie_rep, recupero, note: '' });
  const p = P.daOggetto({
    titolo: 'Prova', data: '2026-11-23', note_esecuzione: { generali: ['Segnare i carichi.'] },
    routine_mobilita: [{ esercizio: 'Hip hinge', dose: '10' }],
    esercizi_descrizione: [{ esercizio: 'Sottopanca (bench pull)', descrizione: 'proni sulla panca' }],
    fasi: [{ nome: 'Fase 1', settimane: [1, 2].map(n => ({ nome: `Week ${n} (x)`, righe: [
      riga('Day A', 'Routine di mobilità', "10'", '–'), riga('Day A', 'Back squat', '3×5'), riga('Day B', 'Sottopanca', '4×3–5', '–'), riga('Day B', 'Side plank', '2×30" per lato')] })) },
      { nome: 'Fase 2', settimane: [{ nome: 'Week 3', righe: [riga('Seduta', 'Push press', '2×', '120"')] }] }]
  });
  assert.deepStrictEqual(p.cicli.map(c => [c.settimane, c.sedute.length]), [[2, 4], [1, 1]]);
  assert.deepStrictEqual(p.cicli[0].sedute.map(s => s.nome), ['W1 · Day A', 'W1 · Day B', 'W2 · Day A', 'W2 · Day B']);
  const [mob, squat] = p.cicli[0].sedute[0].esercizi;
  assert.strictEqual(mob.note, '• Hip hinge – 10');
  assert.deepStrictEqual([mob.ripetizioni, mob.recupero, squat.serie, squat.ripetizioni, squat.recupero], ["10'", 0, '3', '5', 90]);
  const [sotto, plank] = p.cicli[0].sedute[1].esercizi;
  assert.deepStrictEqual([sotto.ripetizioni, sotto.descrizione, plank.ripetizioni], ['3–5', 'proni sulla panca', '30" per lato']);
  assert.strictEqual(p.inizio, '2026-11-23');
  assert.deepStrictEqual(p.indicazioni, ['Segnare i carichi.']);
  const agenda = P.pianifica(p, p.inizio, [1, 4]);
  assert.deepStrictEqual(Object.keys(agenda), ['2026-11-23', '2026-11-26', '2026-11-30', '2026-12-03', '2026-12-07']);
});

prova('la struttura data alle IA è leggibile dall\'app, anche incollata con testo attorno', () => {
  const risposta = 'Ecco il programma:\n' + P.RICHIESTA.match(/```json[\s\S]*?```/)[0] + '\nBuon lavoro';
  const { programma: p } = P.daIncolla(risposta);
  const e = p.cicli[0].sedute[0].esercizi[0];
  assert.deepStrictEqual([p.nome, p.inizio, e.serie, e.ripetizioni, e.peso, e.recupero, e.descrizione],
    ['Nome del programma', '2027-01-11', '3', '10', 20, 90, 'Come si esegue']);
  assert.strictEqual(P.daIncolla('Seduta A\nSquat 3x10').programma.cicli[0].sedute[0].esercizi.length, 1);
  assert.throws(() => P.daIncolla('{"fasi": [ {"nome": '), /incompleto/);
});

prova('fasi miste: una a settimane e una a sedute', () => {
  const p = P.daOggetto({ fasi: [{ nome: 'A', settimane: [{ righe: [{ giorno: 'A', esercizio: 'Squat' }] }] }, { nome: 'B', settimane: 4, sedute: [{ nome: 'S', esercizi: [{ nome: 'Panca' }] }] }] });
  assert.deepStrictEqual(nomi(p), ['Squat', 'Panca']);
  assert.notStrictEqual(p.cicli[0].colore, p.cicli[1].colore);
});

prova('testo che comincia con «[» e righe raggruppate per giorno', () => {
  assert.strictEqual(P.daIncolla('[Fase 1]\nSeduta A\nSquat 3x10').programma.cicli[0].sedute[0].esercizi.length, 1);
  const p = P.daOggetto({ fasi: [{ settimane: [{ righe: { 'Day A': [{ esercizio: 'Squat' }], 'Day B': [{ esercizio: 'Panca' }] } }] }] });
  assert.deepStrictEqual(p.cicli[0].sedute.map(s => s.nome), ['Sett. 1 · Day A', 'Sett. 1 · Day B']);
});

prova('routine di mobilità già caricata: passa nelle note', () => {
  const p = P.daOggetto({ esercizi: [{ nome: 'Routine di mobilità', note: "Vedi note per l'esecuzione" }] });
  const e = p.cicli[0].sedute[0].esercizi[0];
  e.descrizione = 'Open book – 8 per lato\nHip hinge – 10';
  P.aggiorna(p);
  P.aggiorna(p);
  assert.deepStrictEqual([e.note, e.descrizione], ['• Open book – 8 per lato\n• Hip hinge – 10', '']);
});
