/**
 * Licence — jedini izvor oznaka, boja i pravila o rokovima.
 *
 * Od 24.11.2026. licenca je zapis u istorijatu: vrsta radnje (prvo izdavanje,
 * produženje, obnavljanje), broj, vrsta, početak i istek važenja, sedmogodišnji
 * licencni period i PDF. Pogrešno evidentiran zapis se STORNIRA (ne briše) —
 * ostaje u istorijatu sa razlogom i svojim rednim brojem.
 *
 * Dva roka se razlikuju i prate odvojeno:
 *  - istek pojedinačne licence (`expires_at`) — vodi na PRODUŽENJE;
 *  - istek sedmogodišnjeg perioda (`period_end`) — vodi na OBNAVLJANJE.
 * Kod privremenih licenci to nisu isti datumi, pa Komora traži oba filtera.
 */
import dayjs from 'dayjs';

export const LICENSE_PERIOD_YEARS = 7;

export const LICENSE_TYPE = {
  permanent: 'permanent',
  temporary: 'temporary',
};

export const LICENSE_TYPE_OPTIONS = [
  { value: LICENSE_TYPE.permanent, label: 'Stalna' },
  { value: LICENSE_TYPE.temporary, label: 'Privremena' },
];

export const LICENSE_TYPE_LABELS = {
  permanent: 'Stalna',
  temporary: 'Privremena',
};

export const LICENSE_ACTION = {
  issue: 'issue',
  extension: 'extension',
  renewal: 'renewal',
};

export const LICENSE_ACTION_OPTIONS = [
  {
    value: LICENSE_ACTION.issue,
    label: 'Prvo izdavanje',
    hint: 'Licenca se izdaje prvi put — počinje novi sedmogodišnji period.',
  },
  {
    value: LICENSE_ACTION.extension,
    label: 'Produženje',
    hint: 'Produžava se važenje unutar istog sedmogodišnjeg perioda — period se ne mijenja.',
  },
  {
    value: LICENSE_ACTION.renewal,
    label: 'Obnavljanje',
    hint: 'Po isteku sedam godina — počinje novi sedmogodišnji period.',
  },
];

export const LICENSE_ACTION_TAG = {
  issue: { label: 'Prvo izdavanje', color: 'blue' },
  extension: { label: 'Produženje', color: 'cyan' },
  renewal: { label: 'Obnavljanje', color: 'geekblue' },
};

/** Vrsta licence je slobodan tekst; ovo su vrijednosti koje su u upotrebi. */
export const LICENSE_KIND_OPTIONS = [{ value: 'konsultantska', label: 'Konsultantska' }];

export function licenseActionLabel(action) {
  return (LICENSE_ACTION_TAG[action] || LICENSE_ACTION_TAG.issue).label;
}

export function formatLicenseDate(value) {
  return value ? dayjs(value).format('DD.MM.YYYY') : '–';
}

/**
 * Kraj sedmogodišnjeg perioda. Server ga već računa (`period_end`), ovo je
 * rezerva kad se radi sa zapisom koji nije prošao kroz API.
 */
export function periodEndOf(license) {
  if (!license) return null;
  if (license.period_end) return license.period_end;
  if (!license.period_start) return null;
  return dayjs(license.period_start).add(LICENSE_PERIOD_YEARS, 'year').format('YYYY-MM-DD');
}

/**
 * Stanje roka: nema datuma / istekao / ističe uskoro / u redu.
 * `soonDays` je prozor "uskoro" — za licencu 90 dana (opomena se šalje 3
 * mjeseca prije), za sedmogodišnji period 180 dana (postupak obnavljanja
 * traje duže).
 */
export function expiryState(date, soonDays = 90) {
  if (!date) return { state: 'none', days: null };
  const dana = dayjs(date).startOf('day').diff(dayjs().startOf('day'), 'day');
  if (dana < 0) return { state: 'expired', days: dana };
  if (dana <= soonDays) return { state: 'soon', days: dana };
  return { state: 'ok', days: dana };
}

export const EXPIRY_STATE_COLOR = {
  expired: 'red',
  soon: 'orange',
  ok: 'green',
  none: 'default',
};

/** Opcije filtera po roku — isti oblik za licencu i za sedmogodišnji period. */
export const EXPIRY_FILTER_OPTIONS = [
  { value: 'all', label: 'svi rokovi' },
  { value: 'expired', label: 'već istekli' },
  { value: 'd90', label: 'ističu u 3 mjeseca' },
  { value: 'd180', label: 'ističu u 6 mjeseci' },
  { value: 'd365', label: 'ističu u godini' },
  { value: 'none', label: 'bez datuma' },
];

const FILTER_DAYS = { d90: 90, d180: 180, d365: 365 };

/** Da li datum odgovara izabranom filteru roka. */
export function matchesExpiryFilter(date, filter) {
  if (!filter || filter === 'all') return true;
  if (filter === 'none') return !date;
  if (!date) return false;

  const dana = dayjs(date).startOf('day').diff(dayjs().startOf('day'), 'day');
  if (filter === 'expired') return dana < 0;

  const prozor = FILTER_DAYS[filter];
  return prozor ? dana >= 0 && dana <= prozor : true;
}

/** Nestornirani zapisi doktora, poređani hronološki. */
export function validLicenses(licenses) {
  if (!Array.isArray(licenses)) return [];
  return licenses
    .filter((l) => !l.is_voided && !l.voided_at)
    .slice()
    .sort((a, b) => (a.ordinal || 0) - (b.ordinal || 0));
}

/**
 * Važeća licenca doktora: najkasniji istek, zapis bez datuma na kraj,
 * stornirani se ne računaju. Isto pravilo kao `LicenseService` na serveru —
 * ako se mijenja, mijenja se na oba mjesta.
 */
export function currentLicense(licenses) {
  const spisak = validLicenses(licenses);
  if (!spisak.length) return null;

  return spisak.reduce((najbolja, l) => {
    const a = l.expires_at || '0000-00-00';
    const b = najbolja.expires_at || '0000-00-00';
    if (a !== b) return a > b ? l : najbolja;
    return (l.ordinal || 0) > (najbolja.ordinal || 0) ? l : najbolja;
  }, spisak[0]);
}

/** Datum iz forme (dayjs ili tekst) u oblik koji server prima. */
function datum(v) {
  if (!v) return null;
  return v.format ? v.format('YYYY-MM-DD') : v;
}

/** Prvi fajl iz antd Upload liste. */
function fajl(v) {
  if (!v) return null;
  const prvi = Array.isArray(v) ? v[0] : v;
  if (!prvi) return null;
  return prvi.originFileObj || (prvi instanceof File ? prvi : null);
}

/**
 * Vrijednosti forme u telo zahtjeva. Prazan `period_start` server shvata kao
 * „obračunaj automatski", pa se šalje kao prazan tekst (ne kao null) da
 * `$request->has('period_start')` prepozna izričito čišćenje polja.
 */
export function buildLicensePayload(values, { userId = null } = {}) {
  return {
    user_id: userId || values.user_id,
    action: values.action || LICENSE_ACTION.issue,
    license_number: (values.license_number || '').trim(),
    faksimil_number: (values.faksimil_number || '').trim(),
    type: values.type,
    kind: values.kind ? String(values.kind).trim() : null,
    issued_at: datum(values.issued_at),
    expires_at: datum(values.expires_at),
    period_start: datum(values.period_start) || '',
    note: values.note || null,
    document: fajl(values.document),
  };
}

/** Zapis sa servera u vrijednosti forme (za ispravku). */
export function licenseFormValues(license, dayjsFn) {
  if (!license) return {};
  const d = (v) => (v ? dayjsFn(v) : null);
  return {
    user_id: license.user_id ?? license.user?.id,
    action: license.action || LICENSE_ACTION.issue,
    license_number: license.license_number,
    faksimil_number: license.faksimil_number || undefined,
    type: license.type,
    kind: license.kind || undefined,
    issued_at: d(license.issued_at),
    expires_at: d(license.expires_at),
    period_start: d(license.period_start),
    note: license.note || undefined,
    document: undefined,
  };
}
