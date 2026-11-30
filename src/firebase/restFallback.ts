import firebaseConfig from '../../firebase-applet-config.json';
import {
  Coupon,
  MenuCategory,
  MenuItem,
  RestaurantSettings,
  RestaurantTable,
} from '../types/restaurant';

type FirestoreRestValue =
  | { stringValue: string }
  | { integerValue: string }
  | { doubleValue: number }
  | { booleanValue: boolean }
  | { timestampValue: string }
  | { nullValue: null }
  | { arrayValue: { values?: FirestoreRestValue[] } }
  | { mapValue: { fields?: Record<string, FirestoreRestValue> } };

interface FirestoreRestDoc {
  name: string;
  fields?: Record<string, FirestoreRestValue>;
}

function decodeRestValue(val: FirestoreRestValue): unknown {
  if ('stringValue' in val) return val.stringValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('booleanValue' in val) return val.booleanValue;
  if ('timestampValue' in val) return val.timestampValue;
  if ('nullValue' in val) return null;
  if ('arrayValue' in val) {
    return (val.arrayValue.values || []).map(decodeRestValue);
  }
  if ('mapValue' in val) {
    return decodeRestFields(val.mapValue.fields || {});
  }
  return undefined;
}

function decodeRestFields<T>(fields?: Record<string, FirestoreRestValue>, fallbackId?: string): T {
  const out: Record<string, unknown> = {};
  if (fields) {
    for (const [k, v] of Object.entries(fields)) {
      out[k] = decodeRestValue(v);
    }
  }
  if (fallbackId && !out.id) {
    out.id = fallbackId;
  }
  return out as T;
}

function docIdFromName(name: string): string {
  const parts = name.split('/');
  return parts[parts.length - 1] || '';
}

function baseDocumentsUrl(): string | null {
  if (
    !firebaseConfig?.projectId ||
    !firebaseConfig?.apiKey ||
    !firebaseConfig?.firestoreDatabaseId
  ) {
    return null;
  }
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${encodeURIComponent(
    firebaseConfig.firestoreDatabaseId
  )}/documents`;
}

async function fetchRestDoc(docPath: string): Promise<FirestoreRestDoc | null> {
  const base = baseDocumentsUrl();
  if (!base) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(
      `${base}/${docPath}?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
      { method: 'GET', signal: controller.signal }
    );
    if (!res.ok) return null;
    return (await res.json()) as FirestoreRestDoc;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function runRestQuery<T>(structuredQuery: Record<string, unknown>): Promise<T[] | null> {
  const base = baseDocumentsUrl();
  if (!base) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(
      `${base}:runQuery?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ structuredQuery }),
        signal: controller.signal,
      }
    );
    if (!res.ok) return null;
    const rows = (await res.json()) as Array<{ document?: FirestoreRestDoc }>;
    return rows
      .filter((r): r is { document: FirestoreRestDoc } => Boolean(r.document?.fields))
      .map((r) => decodeRestFields<T>(r.document.fields, docIdFromName(r.document.name)));
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchPublicCatalogViaRest(): Promise<{
  settings?: RestaurantSettings;
  categories?: MenuCategory[];
  menuItems?: MenuItem[];
  tables?: RestaurantTable[];
  coupons?: Coupon[];
}> {
  const [settingsDoc, categories, menuItems, tables, coupons] = await Promise.all([
    fetchRestDoc('settings/restaurant'),
    runRestQuery<MenuCategory>({
      from: [{ collectionId: 'categories' }],
      where: {
        fieldFilter: {
          field: { fieldPath: 'sortOrder' },
          op: 'GREATER_THAN_OR_EQUAL',
          value: { integerValue: '0' },
        },
      },
      orderBy: [{ field: { fieldPath: 'sortOrder' }, direction: 'ASCENDING' }],
    }),
    runRestQuery<MenuItem>({
      from: [{ collectionId: 'menuItems' }],
      where: {
        fieldFilter: {
          field: { fieldPath: 'price' },
          op: 'GREATER_THAN_OR_EQUAL',
          value: { integerValue: '0' },
        },
      },
    }),
    runRestQuery<RestaurantTable>({
      from: [{ collectionId: 'tables' }],
      where: {
        fieldFilter: {
          field: { fieldPath: 'capacity' },
          op: 'GREATER_THAN_OR_EQUAL',
          value: { integerValue: '1' },
        },
      },
    }),
    runRestQuery<Coupon>({
      from: [{ collectionId: 'coupons' }],
      where: {
        fieldFilter: {
          field: { fieldPath: 'isActive' },
          op: 'EQUAL',
          value: { booleanValue: true },
        },
      },
    }),
  ]);

  const result: {
    settings?: RestaurantSettings;
    categories?: MenuCategory[];
    menuItems?: MenuItem[];
    tables?: RestaurantTable[];
    coupons?: Coupon[];
  } = {};

  if (settingsDoc?.fields) {
    result.settings = decodeRestFields<RestaurantSettings>(
      settingsDoc.fields,
      docIdFromName(settingsDoc.name)
    );
  }
  if (categories?.length) {
    result.categories = categories.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  }
  if (menuItems?.length) {
    result.menuItems = menuItems;
  }
  if (tables?.length) {
    result.tables = tables.sort((a, b) => (a.number || '').localeCompare(b.number || ''));
  }
  if (coupons?.length) {
    result.coupons = coupons;
  }

  return result;
}
