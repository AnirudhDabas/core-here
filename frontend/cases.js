'use strict';
/* The cases on the roster. A case here is only an identity, a pointer to today's note and
   a FHIR patient id. Age, sex, history, results and symptoms are not written here: they come from
   extracting the note (POST /extract) and from the chart service (GET /chart/history).

   noteUrl stands in for the EHR's "current encounter note" until the chart service serves
   the note itself; the files are copies of extraction/fixtures/. */
const CASES = [
  {id: 'shah-demo', fhirId: 'shah-demo', name: 'Rohan Shah', initials: 'RS', bed: 'ED · Bed 12', reason: 'Shortness of breath and diaphoresis',
    source: 'Organizers’ supplied Mr. Shah scenario', noteUrl: 'notes/shah.txt', arrivedMinutesAgo: 160},
  {id: 'okafor-variant', fhirId: null, name: 'Adaeze Okafor', initials: 'AO', bed: 'ED · Bed 08', reason: 'Shortness of breath and diaphoresis',
    source: 'Independently authored fictional variant note', noteUrl: 'notes/okafor.txt', arrivedMinutesAgo: 205},
  /* Six more fictional patients for the ED board, notes assembled by demo_data/make_roster_notes.py. */
  {id: 'demo0002', fhirId: 'DEMO0002', name: 'Luc Tremblay', initials: 'LT', bed: 'ED · Resus 2', reason: 'Chest pressure with sweating and nausea',
    source: 'Fictional demo case DEMO0002', noteUrl: 'notes/demo0002.txt', arrivedMinutesAgo: 35},
  {id: 'demo0003', fhirId: 'DEMO0003', name: 'Simran Kaur', initials: 'SK', bed: 'ED · Bed 04', reason: 'Nausea, vomiting and fatigue',
    source: 'Fictional demo case DEMO0003', noteUrl: 'notes/demo0003.txt', arrivedMinutesAgo: 100},
  {id: 'demo0009', fhirId: 'DEMO0009', name: 'Isabelle Roy', initials: 'IR', bed: 'ED · Bed 10', reason: 'Breathless, chest discomfort since yesterday',
    source: 'Fictional demo case DEMO0009', noteUrl: 'notes/demo0009.txt', arrivedMinutesAgo: 140},
  {id: 'demo0012', fhirId: 'DEMO0012', name: 'Ian Campbell', initials: 'IC', bed: 'ED · Bed 03', reason: 'Breathless with leg swelling',
    source: 'Fictional demo case DEMO0012', noteUrl: 'notes/demo0012.txt', arrivedMinutesAgo: 215},
  {id: 'demo0006', fhirId: 'DEMO0006', name: 'Karim Haddad', initials: 'KH', bed: 'ED · Bed 06', reason: 'Leg swelling and reduced urine output',
    source: 'Fictional demo case DEMO0006', noteUrl: 'notes/demo0006.txt', arrivedMinutesAgo: 250},
  {id: 'demo0004', fhirId: null, name: 'Minh Nguyen', initials: 'MN', bed: 'ED · Bed 15', reason: 'Sharp chest pain after exercise',
    source: 'Fictional demo case DEMO0004', noteUrl: 'notes/demo0004.txt', arrivedMinutesAgo: 320}
];
/* Fictional follow-up used by the "Insert demo ECG update" button (extraction/fixtures/ecg_update.txt). */
const DEMO_ECG_UPDATE = 'A prior ECG from 12 months earlier has now been retrieved. The clinician\'s comparison reports that the same T-wave inversions and pathological Q waves were present previously.';
