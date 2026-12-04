function normalizeWhitespace(value) {
  return value.replace(/\s+/g, ' ').trim();
}

function findUniqueIndex(text, value, description) {
  const normalized = normalizeWhitespace(value);
  const index = text.indexOf(normalized);
  if (index < 0 || text.indexOf(normalized, index + normalized.length) >= 0) {
    throw new Error(`Could not uniquely locate ${description} in the Start List`);
  }
  return index;
}

function findIndexAfter(text, value, start, description) {
  const normalized = normalizeWhitespace(value);
  const index = text.indexOf(normalized, start);
  if (index < 0) {
    if (text.indexOf(normalized) >= 0) {
      throw new Error('Formation nodes do not align with the official team order');
    }
    throw new Error(`Could not locate ${description} in the Start List`);
  }
  return index;
}

export function parseTeamFormations(teamNames, tabText, formationLabels) {
  if (
    !Array.isArray(teamNames) ||
    teamNames.length !== 2 ||
    teamNames.some((name) => typeof name !== 'string' || name.trim() === '')
  ) {
    throw new Error('Expected the two official team names');
  }
  if (typeof tabText !== 'string' || tabText.trim() === '') {
    throw new Error('Start List content is empty');
  }
  if (!Array.isArray(formationLabels) || formationLabels.length !== 2) {
    throw new Error(`Expected two formation labels, received ${formationLabels?.length ?? 0}`);
  }

  const normalizedText = normalizeWhitespace(tabText);
  const teams = teamNames.map((name, index) => ({
    name,
    index: findUniqueIndex(normalizedText, name, `team ${index + 1}`),
  }));
  const formations = formationLabels.map((label, index) => {
    if (typeof label !== 'string') {
      throw new Error(`Formation label ${index + 1} is not text`);
    }
    const match = /^Formation\s+(\d+(?:-\d+){2,4})$/.exec(normalizeWhitespace(label));
    if (!match) {
      throw new Error(`Unrecognized formation label: ${label}`);
    }
    return {
      label,
      value: match[1],
    };
  });
  const firstFormationIndex = findIndexAfter(
    normalizedText,
    formations[0].label,
    teams[0].index + normalizeWhitespace(teams[0].name).length,
    'formation 1',
  );
  const secondFormationIndex = findIndexAfter(
    normalizedText,
    formations[1].label,
    teams[1].index + normalizeWhitespace(teams[1].name).length,
    'formation 2',
  );

  if (
    teams[0].index >= firstFormationIndex ||
    firstFormationIndex >= teams[1].index ||
    teams[1].index >= secondFormationIndex
  ) {
    throw new Error('Formation nodes do not align with the official team order');
  }

  return [
    { name: teams[0].name, formation: formations[0].value },
    { name: teams[1].name, formation: formations[1].value },
  ];
}
