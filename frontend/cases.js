'use strict';
/* The cases on the roster. A case here is only an identity, a pointer to today's note and
   a FHIR patient id. Age, sex, history, results and symptoms are not written here: they come from
   extracting the note (POST /extract) and from the chart service (GET /chart/history).

   noteUrl stands in for the EHR's "current encounter note" until the chart service serves
   the note itself; the files are copies of extraction/fixtures/. */
const CASES = [
  {id: 'shah-demo', fhirId: 'shah-demo', name: 'Mr. Shah', initials: 'S', bed: 'ED · Bed 12', reason: 'Shortness of breath and diaphoresis',
    source: 'Organizers’ supplied Mr. Shah scenario', noteUrl: 'notes/shah.txt'},
  {id: 'okafor-variant', fhirId: null, name: 'Ms. Okafor', initials: 'O', bed: 'ED · Bed 08', reason: 'Shortness of breath and diaphoresis',
    source: 'Independently authored fictional variant note', noteUrl: 'notes/okafor.txt'}
];
/* Fictional follow-up used by the "Insert demo ECG update" button (extraction/fixtures/ecg_update.txt). */
const DEMO_ECG_UPDATE = 'A prior ECG from 12 months earlier has now been retrieved. The clinician\'s comparison reports that the same T-wave inversions and pathological Q waves were present previously.';
