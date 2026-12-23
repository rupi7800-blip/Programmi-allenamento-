# Schede di allenamento

App per chinesiologi, personal trainer e istruttori. Funziona nel navigatore di telefono, tavoletta o calcolatore.

## Cosa fa
- Atleti singoli o gruppi.
- Programma da file JSON, testo, Markdown, PDF, Word (.docx) o Excel, da testo incollato o scritto a mano.
- Cicli con colori diversi, sedute ed esercizi modificabili.
- Calendario con pianificazione automatica per giorni della settimana.
- Allenamento del giorno a pagina intera, spunta degli esercizi fatti, cronometro di recupero.
- Aumento e diminuzione di serie, ripetizioni, peso e recupero con un tocco.
- Copia di sicurezza da scaricare e ripristinare.

## Dove stanno i dati
Solo nel dispositivo (memoria del navigatore). Niente viene inviato in rete. Scarica la copia di sicurezza ogni tanto.

## Avvio
Serve un piccolo servitore web (con il doppio clic su `index.html` non si leggono i PDF):

```
python3 -m http.server 8000
```
poi apri `http://localhost:8000`. Per usarla sul telefono va pubblicata a un indirizzo `https`.

## Con un'intelligenza artificiale
Nella pagina dell'atleta premi «Copia la richiesta», incollala nell'IA che preferisci, descrivi il programma e incolla la risposta nell'app.

## Come scrivere un programma
Vedi `esempi/`. In sintesi:

```
# Nome del programma
## Ciclo 1 - Adattamento - 4 settimane
### Seduta A
- Squat 4x8 40kg rec 90s
```
In Excel (e nelle tabelle di Word o PDF) usa le colonne: Ciclo, Seduta, Esercizio, Serie, Ripetizioni, Peso, Recupero, Note.

I PDF fatti di immagini (fogli fotografati o scansionati) non si possono leggere. Dopo ogni importazione controlla il risultato.

## Prove
```
node --test prove/*.test.js
```

## Licenza
Solo uso privato, vedi `LICENSE`. Autore: rupi7800-blip. Le librerie in `vendor/` hanno le loro licenze.
