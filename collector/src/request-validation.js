const OFFICIAL_ORIGIN = 'https://stacy.olympics.com';
const DETAIL_PATH = /^\/en\/paris-2024\/results\/football\/(men|women)\/[a-z0-9-]+\/?$/i;
const EVENT_UNIT_CODE = /^FBL[MW]TEAM11[A-Z0-9-]{10,40}$/;

function isObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requiredText(value, path) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`Expected non-empty text at ${path}`);
  }
  return value;
}

function validateTeam(value, path, genderMarker) {
  if (!isObject(value)) {
    throw new Error(`Expected an object at ${path}`);
  }
  const code = requiredText(value.code, `${path}.code`);
  const name = requiredText(value.name, `${path}.name`);
  if (!code.startsWith(`FBL${genderMarker}TEAM11--`)) {
    throw new Error(`Team code is outside the football competition at ${path}.code`);
  }
  return { code, name };
}

function validateEntry(value, index) {
  const path = `entries[${index}]`;
  if (!isObject(value)) {
    throw new Error(`Expected an object at ${path}`);
  }

  const eventUnitCode = requiredText(value.eventUnitCode, `${path}.eventUnitCode`);
  if (!EVENT_UNIT_CODE.test(eventUnitCode)) {
    throw new Error(`Invalid official football event-unit code at ${path}`);
  }
  const genderMarker = eventUnitCode[3];
  if (!Array.isArray(value.teams) || value.teams.length !== 2) {
    throw new Error(`Expected two teams at ${path}.teams`);
  }
  const teams = value.teams.map((team, teamIndex) =>
    validateTeam(team, `${path}.teams[${teamIndex}]`, genderMarker),
  );
  if (teams[0].code === teams[1].code) {
    throw new Error(`Duplicate team code at ${path}.teams`);
  }

  const detailUrl = requiredText(value.detailUrl, `${path}.detailUrl`);
  if (!detailUrl.startsWith('/') || detailUrl.startsWith('//')) {
    throw new Error(`Detail route must be relative at ${path}.detailUrl`);
  }
  const url = new URL(detailUrl, OFFICIAL_ORIGIN);
  const expectedGender = genderMarker === 'M' ? 'men' : 'women';
  if (
    url.origin !== OFFICIAL_ORIGIN ||
    url.search ||
    url.hash ||
    url.pathname !== detailUrl ||
    !DETAIL_PATH.test(url.pathname) ||
    url.pathname.split('/')[5]?.toLowerCase() !== expectedGender
  ) {
    throw new Error(`Detail route is outside the approved official football pages at ${path}`);
  }

  return { eventUnitCode, detailUrl: url.href, teams };
}

export function validateFormationRequest(payload) {
  if (!isObject(payload) || !Array.isArray(payload.entries)) {
    throw new Error('Request must contain an entries array');
  }
  if (payload.entries.length === 0 || payload.entries.length > 58) {
    throw new Error(`Expected between 1 and 58 entries, received ${payload.entries.length}`);
  }

  const seen = new Set();
  return payload.entries.map((entry, index) => {
    const validated = validateEntry(entry, index);
    if (seen.has(validated.eventUnitCode)) {
      throw new Error(`Duplicate event-unit code: ${validated.eventUnitCode}`);
    }
    seen.add(validated.eventUnitCode);
    return validated;
  });
}
