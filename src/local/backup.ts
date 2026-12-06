import {
  aesDecryptAsync, aesEncryptAsync, AESEncryptionKey, AESSealedData, CryptoDigestAlgorithm, digestStringAsync, getRandomBytesAsync,
} from 'expo-crypto';
import { scryptAsync } from '@noble/hashes/scrypt';
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils';
import { cadenceRange, categoryColors, categoryStyles, dayAfter, previousDay, validDate, type BudgetRule, type Category,
  type CategoryColor, type CategoryStyle, type Expense } from './model';
import { schemaVersion, validAmount, type LocalRecords } from './repository';

const format = 'budget-tracking-local';
const formatVersion = 2;
const metadata = utf8ToBytes(format + ':' + formatVersion);
export const maximumBackupBytes = 16 * 1024 * 1024;

const invalid = () => new Error('The backup contains invalid records.');
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const text = (value: unknown, limit: number, required = true): value is string =>
  typeof value === 'string' && value.length <= limit && (!required || value.trim().length > 0);
const timestamp = (value: unknown): value is string => typeof value === 'string' &&
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
const week = (value: unknown) => value === 'Monday' || value === 'Sunday';

async function deriveKey(password: string, salt: Uint8Array) {
  const bytes = await scryptAsync(password, salt, { N: 32768, r: 8, p: 3, dkLen: 32, asyncTick: 10, maxmem: 64 * 1024 * 1024 });
  try {
    return await AESEncryptionKey.import(bytes);
  } finally {
    bytes.fill(0);
  }
}

function validateRecords(value: unknown): LocalRecords {
  if (!isObject(value)) throw invalid();
  const { categories, expenses, rules, theme, weekStart } = value;
  if (!Array.isArray(categories) || !Array.isArray(expenses) || !Array.isArray(rules) ||
    !week(weekStart) || (theme !== 'Light' && theme !== 'Dark' && theme !== 'System')) throw invalid();

  const categoryIds = new Set<string>();
  const expenseIds = new Set<string>();
  const checkedCategories = categories.map((item: unknown): Category => {
    if (!isObject(item)) throw invalid();
    const { id, label, style, color, archived, createdAt, updatedAt } = item;
    if (!text(id, 100) || categoryIds.has(id) || !text(label, 50) || typeof style !== 'string' ||
      !categoryStyles.includes(style as CategoryStyle) || (archived !== 0 && archived !== 1) ||
      !timestamp(createdAt) || !timestamp(updatedAt) ||
      (color != null && !categoryColors.includes(color as CategoryColor))) throw invalid();
    categoryIds.add(id);
    return { id, label, style: style as CategoryStyle, color: (color ?? null) as CategoryColor | null, archived, createdAt, updatedAt };
  });

  let sum = 0;
  const checkedExpenses = expenses.map((item: unknown): Expense => {
    if (!isObject(item)) throw invalid();
    const { id, amount, merchant, category, date, notes, createdAt, updatedAt } = item;
    if (!text(id, 100) || expenseIds.has(id) || !validAmount(amount) || !text(merchant, 100) ||
      typeof category !== 'string' || !categoryIds.has(category) || typeof date !== 'string' || !validDate(date) ||
      !text(notes, 500, false) || !timestamp(createdAt) || !timestamp(updatedAt)) throw invalid();
    expenseIds.add(id);
    sum += amount;
    if (!Number.isSafeInteger(sum)) throw invalid();
    return { id, amount, merchant, category, date, notes, createdAt, updatedAt };
  });

  const checkedRules = rules.map((item: unknown): BudgetRule => {
    if (!isObject(item)) throw invalid();
    const { effective, limit, cadence, weekStart } = item;
    if (typeof effective !== 'string' || !validDate(effective) || !validAmount(limit) || !week(weekStart) ||
      (cadence !== 'Weekly' && cadence !== 'Monthly' && cadence !== 'Yearly')) throw invalid();
    return { effective, limit, cadence, weekStart };
  });
  for (let index = 1; index < checkedRules.length; index++) {
    const prior = checkedRules[index - 1];
    const date = checkedRules[index].effective;
    if (date <= prior.effective || date !== dayAfter(cadenceRange(previousDay(date), prior.cadence, prior.weekStart).end)) {
      throw invalid();
    }
  }

  return { expenses: checkedExpenses, categories: checkedCategories, rules: checkedRules, theme, weekStart };
}

export async function encryptBackup(records: LocalRecords, password: string) {
  const payload = JSON.stringify({ schemaVersion, currency: 'PHP', createdAt: new Date().toISOString(), records });
  const checksum = await digestStringAsync(CryptoDigestAlgorithm.SHA256, payload);
  const salt = await getRandomBytesAsync(16);
  const key = await deriveKey(password, salt);
  const encrypted = await aesEncryptAsync(utf8ToBytes(JSON.stringify({ payload, checksum })), key, { additionalData: metadata });
  const file = JSON.stringify({ format, version: formatVersion, salt: bytesToHex(salt), sealed: await encrypted.combined('base64') });
  if (file.length > maximumBackupBytes) throw new Error('These records exceed the backup file size limit.');
  return file;
}

export async function decryptBackup(file: string, password: string) {
  if (file.length > maximumBackupBytes) throw new Error('This backup file is too large.');
  let envelope: unknown;
  try { envelope = JSON.parse(file); } catch { throw new Error('Choose a valid Budgetry backup file.'); }
  if (!isObject(envelope) || envelope.format !== format || envelope.version !== formatVersion) {
    throw new Error('This backup format is incompatible.');
  }
  const { salt, sealed } = envelope;
  if (typeof salt !== 'string' || !/^[a-f0-9]{32}$/.test(salt) || typeof sealed !== 'string' ||
    sealed.length < 40 || sealed.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(sealed)) {
    throw new Error('This backup file is damaged.');
  }

  const key = await deriveKey(password, hexToBytes(salt));
  let bytes: Uint8Array;
  try {
    bytes = await aesDecryptAsync(AESSealedData.fromCombined(sealed), key, { additionalData: metadata });
  } catch {
    throw new Error('The password is incorrect or the backup is damaged.');
  }

  try {
    const { payload, checksum } = JSON.parse(new TextDecoder().decode(bytes));
    if (typeof payload !== 'string' || checksum !== await digestStringAsync(CryptoDigestAlgorithm.SHA256, payload)) throw invalid();
    const snapshot = JSON.parse(payload);
    if (![1, schemaVersion].includes(snapshot.schemaVersion) || snapshot.currency !== 'PHP' || !timestamp(snapshot.createdAt)) throw invalid();
    return { createdAt: snapshot.createdAt as string, records: validateRecords(snapshot.records) };
  } catch {
    throw invalid();
  } finally {
    bytes.fill(0);
  }
}
