const LOINC_BLOOD_GLUCOSE = {
  system: 'http://loinc.org',
  code: '2339-0',
  display: 'Glucose [Mass/volume] in Blood',
};

const LOINC_INTERSTITIAL_GLUCOSE = {
  system: 'http://loinc.org',
  code: '41653-7',
  display: 'Glucose [Mass/volume] in Capillary blood by Glucometer',
};

function observation({ patientRef, effectiveDateTime, value, code }) {
  return {
    resourceType: 'Observation',
    status: 'final',
    category: [
      {
        coding: [
          {
            system: 'http://terminology.hl7.org/CodeSystem/observation-category',
            code: 'laboratory',
            display: 'Laboratory',
          },
        ],
      },
    ],
    code: { coding: [code] },
    subject: { reference: patientRef },
    effectiveDateTime,
    valueQuantity: {
      value,
      unit: 'mg/dL',
      system: 'http://unitsofmeasure.org',
      code: 'mg/dL',
    },
  };
}

function buildFhirBundle({ user, readings, cgmEntries }) {
  const patientRef = `urn:uuid:patient-${user.id}`;
  const entries = [
    {
      fullUrl: patientRef,
      resource: {
        resourceType: 'Patient',
        id: `patient-${user.id}`,
        name: [{ text: user.name }],
        telecom: [{ system: 'email', value: user.email }],
      },
    },
  ];

  for (const reading of readings) {
    const hour = { morning: 7, after_breakfast: 9, after_lunch: 14, after_dinner: 20 }[reading.slot] || 12;
    entries.push({
      resource: observation({
        patientRef,
        effectiveDateTime: `${reading.date}T${String(hour).padStart(2, '0')}:00:00`,
        value: reading.value,
        code: LOINC_BLOOD_GLUCOSE,
      }),
    });
  }

  for (const entry of cgmEntries) {
    entries.push({
      resource: observation({
        patientRef,
        effectiveDateTime: new Date(entry.recorded_at).toISOString(),
        value: entry.value,
        code: LOINC_INTERSTITIAL_GLUCOSE,
      }),
    });
  }

  return {
    resourceType: 'Bundle',
    type: 'collection',
    timestamp: new Date().toISOString(),
    entry: entries,
  };
}

module.exports = { buildFhirBundle };
