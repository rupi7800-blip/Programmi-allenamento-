const prova = require('node:test');
const assert = require('node:assert');
const R = require('../js/presenze.js');

const taino = { id: 'a1', nome: 'Sci Club Taino' };
const renese = { id: 'b2', nome: '=Renese' };

prova('una presenza per gruppo e giorno, rapporto per mese', () => {
  let l = [];
  R.segna(l, taino, '2026-11-23', 1);
  R.segna(l, taino, '2026-11-23', '1,5');
  R.segna(l, renese, '2026-11-26', 1);
  R.segna(l, taino, '2026-12-01', '');
  assert.strictEqual(l.length, 3);
  const m = R.rapporto(l);
  assert.deepStrictEqual(m.map(x => [x.mese, x.presenze, x.ore]), [['2026-12', 1, 1], ['2026-11', 2, 2.5]]);
  assert.deepStrictEqual(m[1].gruppi.map(g => [g.nome, g.presenze, g.ore]), [['Sci Club Taino', 1, 1.5], ['=Renese', 1, 1]]);
  l = R.togli(l, 'a1', '2026-12-01');
  assert.strictEqual(l.length, 2);
  assert.ok(l.every(R.valida));
});

prova('file per foglio di calcolo', () => {
  const l = [];
  R.segna(l, renese, '2026-11-26', 1.5);
  assert.match(R.csv(l), /"2026-11";"26\/11\/2026";"'=Renese";"1,5"/);
});
