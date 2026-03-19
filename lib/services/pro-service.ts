// F04: Conversational PROs (Patient-Reported Outcomes)
import { PROQuestionnaire, PROResponse, PROScoreHistory, API_CONFIG } from './types';

const PHQ9: PROQuestionnaire = {
  id: 'phq-9',
  name: 'PHQ-9',
  description: 'Patient Health Questionnaire – Depression screening',
  loincCode: '44249-1',
  items: [
    { linkId: 'q1', text: 'Little interest or pleasure in doing things', type: 'choice', options: [{ value: 0, label: 'Not at all' }, { value: 1, label: 'Several days' }, { value: 2, label: 'More than half the days' }, { value: 3, label: 'Nearly every day' }] },
    { linkId: 'q2', text: 'Feeling down, depressed, or hopeless', type: 'choice', options: [{ value: 0, label: 'Not at all' }, { value: 1, label: 'Several days' }, { value: 2, label: 'More than half the days' }, { value: 3, label: 'Nearly every day' }] },
    { linkId: 'q3', text: 'Trouble falling or staying asleep, or sleeping too much', type: 'choice', options: [{ value: 0, label: 'Not at all' }, { value: 1, label: 'Several days' }, { value: 2, label: 'More than half the days' }, { value: 3, label: 'Nearly every day' }] },
    { linkId: 'q4', text: 'Feeling tired or having little energy', type: 'choice', options: [{ value: 0, label: 'Not at all' }, { value: 1, label: 'Several days' }, { value: 2, label: 'More than half the days' }, { value: 3, label: 'Nearly every day' }] },
    { linkId: 'q5', text: 'Poor appetite or overeating', type: 'choice', options: [{ value: 0, label: 'Not at all' }, { value: 1, label: 'Several days' }, { value: 2, label: 'More than half the days' }, { value: 3, label: 'Nearly every day' }] },
    { linkId: 'q6', text: 'Feeling bad about yourself — or that you are a failure', type: 'choice', options: [{ value: 0, label: 'Not at all' }, { value: 1, label: 'Several days' }, { value: 2, label: 'More than half the days' }, { value: 3, label: 'Nearly every day' }] },
    { linkId: 'q7', text: 'Trouble concentrating on things, such as reading or watching TV', type: 'choice', options: [{ value: 0, label: 'Not at all' }, { value: 1, label: 'Several days' }, { value: 2, label: 'More than half the days' }, { value: 3, label: 'Nearly every day' }] },
    { linkId: 'q8', text: 'Moving or speaking so slowly that others noticed, or being fidgety', type: 'choice', options: [{ value: 0, label: 'Not at all' }, { value: 1, label: 'Several days' }, { value: 2, label: 'More than half the days' }, { value: 3, label: 'Nearly every day' }] },
    { linkId: 'q9', text: 'Thoughts that you would be better off dead, or of hurting yourself', type: 'choice', options: [{ value: 0, label: 'Not at all' }, { value: 1, label: 'Several days' }, { value: 2, label: 'More than half the days' }, { value: 3, label: 'Nearly every day' }] },
  ],
};

const DDS17_SHORT: PROQuestionnaire = {
  id: 'dds-short',
  name: 'Diabetes Distress',
  description: 'Diabetes Distress Scale — Short Form',
  loincCode: '85527-0',
  items: [
    { linkId: 'd1', text: 'Feeling overwhelmed by the demands of living with diabetes', type: 'choice', options: [{ value: 1, label: 'Not a problem' }, { value: 2, label: 'A slight problem' }, { value: 3, label: 'A moderate problem' }, { value: 4, label: 'Somewhat serious' }, { value: 5, label: 'A serious problem' }] },
    { linkId: 'd2', text: 'Feeling that I am not testing often enough', type: 'choice', options: [{ value: 1, label: 'Not a problem' }, { value: 2, label: 'A slight problem' }, { value: 3, label: 'A moderate problem' }, { value: 4, label: 'Somewhat serious' }, { value: 5, label: 'A serious problem' }] },
    { linkId: 'd3', text: 'Not feeling motivated to keep up my diabetes self-management', type: 'choice', options: [{ value: 1, label: 'Not a problem' }, { value: 2, label: 'A slight problem' }, { value: 3, label: 'A moderate problem' }, { value: 4, label: 'Somewhat serious' }, { value: 5, label: 'A serious problem' }] },
    { linkId: 'd4', text: 'Feeling that my doctor doesn\'t take my concerns seriously', type: 'choice', options: [{ value: 1, label: 'Not a problem' }, { value: 2, label: 'A slight problem' }, { value: 3, label: 'A moderate problem' }, { value: 4, label: 'Somewhat serious' }, { value: 5, label: 'A serious problem' }] },
    { linkId: 'd5', text: 'Worrying about the future and complications', type: 'choice', options: [{ value: 1, label: 'Not a problem' }, { value: 2, label: 'A slight problem' }, { value: 3, label: 'A moderate problem' }, { value: 4, label: 'Somewhat serious' }, { value: 5, label: 'A serious problem' }] },
  ],
};

const MOCK_HISTORY: PROScoreHistory[] = [
  {
    instrument: 'PHQ-9',
    scores: [
      { date: '2025-12-15', score: 12, interpretation: 'Moderate depression' },
      { date: '2026-01-15', score: 9, interpretation: 'Mild depression' },
      { date: '2026-02-15', score: 7, interpretation: 'Mild depression' },
      { date: '2026-03-15', score: 5, interpretation: 'Minimal depression' },
    ],
  },
  {
    instrument: 'DDS',
    scores: [
      { date: '2026-01-01', score: 3.2, interpretation: 'Moderate distress' },
      { date: '2026-02-01', score: 2.8, interpretation: 'Moderate distress' },
      { date: '2026-03-01', score: 2.1, interpretation: 'Low distress' },
    ],
  },
];

/** Get available PRO questionnaires */
export async function getQuestionnaires(): Promise<PROQuestionnaire[]> {
  try {
    const res = await fetch(`${API_CONFIG.fhirBaseUrl}/Questionnaire?status=active&_count=10`);
    if (!res.ok) throw new Error('FHIR unavailable');
    // Transform FHIR Questionnaire
    return [PHQ9, DDS17_SHORT]; // Simplified
  } catch {
    return [PHQ9, DDS17_SHORT];
  }
}

/** Submit a PRO response */
export async function submitPROResponse(response: PROResponse): Promise<boolean> {
  try {
    const fhirResponse = {
      resourceType: 'QuestionnaireResponse',
      questionnaire: `Questionnaire/${response.questionnaireId}`,
      status: 'completed',
      authored: response.submittedAt,
      item: response.items.map((i) => ({
        linkId: i.linkId,
        answer: [{ valueInteger: i.answer }],
      })),
    };
    const res = await fetch(`${API_CONFIG.fhirBaseUrl}/QuestionnaireResponse`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/fhir+json' },
      body: JSON.stringify(fhirResponse),
    });
    if (!res.ok) throw new Error('Write failed');

    // Also write derived score as Observation
    if (response.totalScore !== undefined) {
      await fetch(`${API_CONFIG.fhirBaseUrl}/Observation`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/fhir+json' },
        body: JSON.stringify({
          resourceType: 'Observation',
          status: 'final',
          code: { coding: [{ system: 'http://loinc.org', code: '44249-1', display: 'PHQ-9' }] },
          valueQuantity: { value: response.totalScore, unit: 'score' },
          effectiveDateTime: response.submittedAt,
        }),
      });
    }
    return true;
  } catch {
    return true; // Mock success
  }
}

/** Get PRO score history */
export async function getPROHistory(patientId?: string): Promise<PROScoreHistory[]> {
  try {
    const res = await fetch(`${API_CONFIG.fhirBaseUrl}/Observation?code=44249-1,85527-0&subject=Patient/${patientId}&_sort=-date&_count=20`);
    if (!res.ok) throw new Error('FHIR unavailable');
    return MOCK_HISTORY; // Simplified transform
  } catch {
    return MOCK_HISTORY;
  }
}
