import type {
  AdminRTAccount,
  AppNotification,
  AuditLogEntry,
  AuthUser,
  BantuanPemerintah,
  DokumenPdfWarga,
  PembaruanBulananRT,
  PengaturanKas,
  PengumumanRT,
  Transaction,
  Warga,
} from '../types';
import {
  getBantuanRTCode,
  getTransactionRTCode,
  getWargaRTCode,
  normalizeRTCode,
  normalizeRWCode,
} from './rtFilter';
import { isPengumumanExpired } from './security';

export interface MqttPublishOptions {
  qos?: 0 | 1 | 2;
  retain?: boolean;
}

export interface MqttClientLike {
  connected?: boolean;
  on: (event: string, listener: (...args: any[]) => void) => void;
  subscribe: (
    topic: string | string[],
    opts?: { qos?: 0 | 1 | 2 },
    cb?: (err?: Error | null) => void
  ) => void;
  publish: (
    topic: string,
    payload: string,
    opts?: MqttPublishOptions,
    cb?: (err?: Error | null) => void
  ) => void;
  end: (force?: boolean, cb?: () => void) => void;
  removeAllListeners?: () => void;
}

declare global {
  interface Window {
    mqtt?: {
      connect: (
        url: string,
        opts?: {
          clientId?: string;
          clean?: boolean;
          reconnectPeriod?: number;
          connectTimeout?: number;
          keepalive?: number;
          reschedulePings?: boolean;
          timerVariant?: 'auto' | 'worker' | 'native';
        }
      ) => MqttClientLike;
    };
  }
}

export const MQTT_BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
] as const;

export const MQTT_TOPIC_PREFIX = 'app_warga_rw05_sync_v1/';

export type MqttModuleTopic =
  | 'warga'
  | 'transactions'
  | 'bantuan'
  | 'pengumuman'
  | 'dokumen'
  | 'laporan'
  | 'accounts'
  | 'settings'
  | 'notifications'
  | 'audit_logs'
  | 'tombstones';

const ALL_MODULE_TOPICS: MqttModuleTopic[] = [
  'warga',
  'transactions',
  'bantuan',
  'pengumuman',
  'dokumen',
  'laporan',
  'accounts',
  'settings',
  'notifications',
  'audit_logs',
  'tombstones',
];

export type MqttConnectionState = 'connected' | 'syncing' | 'offline';

export interface TombstoneEntry {
  id: string;
  deletedAt: string;
  deletedBy?: string;
}

export interface TombstonesMap {
  warga: TombstoneEntry[];
  transactions: TombstoneEntry[];
  bantuan: TombstoneEntry[];
  pengumuman: TombstoneEntry[];
  dokumen: TombstoneEntry[];
  laporan: TombstoneEntry[];
  accounts: TombstoneEntry[];
}

export interface MqttDatabaseStore {
  warga: Warga[];
  transactions: Transaction[];
  bantuan: BantuanPemerintah[];
  pengumuman: PengumumanRT[];
  dokumen: DokumenPdfWarga[];
  laporan: PembaruanBulananRT[];
  accounts: AdminRTAccount[];
  settings: {
    pengaturanKas: PengaturanKas;
    tahunAktif: number;
    updatedAt: string;
    updatedBy?: string;
  };
  notifications: AppNotification[];
  audit_logs: AuditLogEntry[];
  tombstones: TombstonesMap;
  lastSyncedAt?: string;
}

const STORAGE_STORE_KEY = 'kaswarga_mqtt_store_v1';
const STORAGE_DIRTY_KEY = 'kaswarga_mqtt_dirty_v1';
const STORAGE_SESSION_KEY = 'kaswarga_active_session_v1';
const STORAGE_NOTIF_READS_PREFIX = 'kaswarga_notif_reads_v1_';
const SEED_TIMESTAMP = '2026-01-01T00:00:00.000Z';

export const DEFAULT_PENGATURAN_KAS: PengaturanKas = {
  nominalJimpitanTahunan: 300000,
  nominalJimpitanBulanan: 25000,
  nominalKematianTahunan: 120000,
  nominalKematianBulanan: 10000,
  saldoAwalKasUmum: 0,
  saldoAwalKasKematian: 0,
  keteranganSaldoAwal: 'Sisa Kas RT Periode Lalu (Pindahan Buku Manual)',
  tanggalSaldoAwal: '2026-01-01',
  kontakKetuaRT: { nama: 'Bpk. Suwardi', telp: '0812-3456-7890' },
  kontakBendahara: { nama: 'Bpk. Bambang S.', telp: '0813-9876-5432' },
  tahunAktif: 2026,
  profilRT: {
    namaRT: '08',
    namaRW: '05',
    dusun: 'Dusun III',
    desa: 'Desa Kotayasa',
    kecamatan: 'Kecamatan Sumbang',
    kabupaten: 'Kabupaten Banyumas',
    provinsi: 'Jawa Tengah',
    kodePos: '53183',
    alamatSekretariat: 'RT 08 RW 05 Desa Kotayasa, Kec. Sumbang, Kab. Banyumas 53183',
    judulKopSurat: 'PENGURUS RUKUN TETANGGA 08 RUKUN WARGA 05',
    sebutanWilayah: 'RT 08 RW 05 Desa Kotayasa',
  },
  updatedAt: SEED_TIMESTAMP,
};

export const DEFAULT_SEEDED_ACCOUNTS: AdminRTAccount[] = [
  {
    id: 'acc_super_rw05',
    username: 'adminrw05',
    passwordHash: '123456',
    nama: 'Super Admin RW 05',
    role: 'super_admin',
    rtId: 'ALL',
    rt: 'ALL',
    rw: '05',
    kontak: '0812-0000-0005',
    jabatan: 'Ketua RW 05',
    status: 'aktif',
    updatedAt: SEED_TIMESTAMP,
    updatedBy: 'system_seed',
    version: 1,
  },
  {
    id: 'acc_admin_rt01',
    username: 'adminrt01',
    passwordHash: '111111',
    nama: 'Admin RT 01',
    role: 'admin_rt',
    rtId: 'RT01',
    rt: '01',
    rw: '05',
    kontak: '0812-0000-0001',
    jabatan: 'Ketua RT 01',
    status: 'aktif',
    updatedAt: SEED_TIMESTAMP,
    updatedBy: 'system_seed',
    version: 1,
  },
  {
    id: 'acc_admin_rt02',
    username: 'adminrt02',
    passwordHash: '222222',
    nama: 'Admin RT 02',
    role: 'admin_rt',
    rtId: 'RT02',
    rt: '02',
    rw: '05',
    kontak: '0812-0000-0002',
    jabatan: 'Ketua RT 02',
    status: 'aktif',
    updatedAt: SEED_TIMESTAMP,
    updatedBy: 'system_seed',
    version: 1,
  },
  {
    id: 'acc_admin_rt03',
    username: 'adminrt03',
    passwordHash: '333333',
    nama: 'Admin RT 03',
    role: 'admin_rt',
    rtId: 'RT03',
    rt: '03',
    rw: '05',
    kontak: '0812-0000-0003',
    jabatan: 'Ketua RT 03',
    status: 'aktif',
    updatedAt: SEED_TIMESTAMP,
    updatedBy: 'system_seed',
    version: 1,
  },
  {
    id: 'acc_admin_rt04',
    username: 'adminrt04',
    passwordHash: '444444',
    nama: 'Admin RT 04',
    role: 'admin_rt',
    rtId: 'RT04',
    rt: '04',
    rw: '05',
    kontak: '0812-0000-0004',
    jabatan: 'Ketua RT 04',
    status: 'aktif',
    updatedAt: SEED_TIMESTAMP,
    updatedBy: 'system_seed',
    version: 1,
  },
  {
    id: 'acc_admin_rt05',
    username: 'adminrt05',
    passwordHash: '555555',
    nama: 'Admin RT 05',
    role: 'admin_rt',
    rtId: 'RT05',
    rt: '05',
    rw: '05',
    kontak: '0812-0000-0005',
    jabatan: 'Ketua RT 05',
    status: 'aktif',
    updatedAt: SEED_TIMESTAMP,
    updatedBy: 'system_seed',
    version: 1,
  },
  {
    id: 'acc_admin_rt06',
    username: 'adminrt06',
    passwordHash: '666666',
    nama: 'Admin RT 06',
    role: 'admin_rt',
    rtId: 'RT06',
    rt: '06',
    rw: '05',
    kontak: '0812-0000-0006',
    jabatan: 'Ketua RT 06',
    status: 'aktif',
    updatedAt: SEED_TIMESTAMP,
    updatedBy: 'system_seed',
    version: 1,
  },
  {
    id: 'acc_admin_rt07',
    username: 'adminrt07',
    passwordHash: '777777',
    nama: 'Admin RT 07',
    role: 'admin_rt',
    rtId: 'RT07',
    rt: '07',
    rw: '05',
    kontak: '0812-0000-0007',
    jabatan: 'Ketua RT 07',
    status: 'aktif',
    updatedAt: SEED_TIMESTAMP,
    updatedBy: 'system_seed',
    version: 1,
  },
  {
    id: 'acc_admin_rt08',
    username: 'adminrt08',
    passwordHash: '888888',
    nama: 'Admin RT 08',
    role: 'admin_rt',
    rtId: 'RT08',
    rt: '08',
    rw: '05',
    kontak: '0812-0000-0008',
    jabatan: 'Ketua RT 08',
    status: 'aktif',
    updatedAt: SEED_TIMESTAMP,
    updatedBy: 'system_seed',
    version: 1,
  },
];

export const EMPTY_TOMBSTONES: TombstonesMap = {
  warga: [],
  transactions: [],
  bantuan: [],
  pengumuman: [],
  dokumen: [],
  laporan: [],
  accounts: [],
};

export function createEmptyMqttStore(): MqttDatabaseStore {
  return {
    warga: [],
    transactions: [],
    bantuan: [],
    pengumuman: [],
    dokumen: [],
    laporan: [],
    accounts: DEFAULT_SEEDED_ACCOUNTS.map((a) => ({ ...a })),
    settings: {
      pengaturanKas: { ...DEFAULT_PENGATURAN_KAS },
      tahunAktif: DEFAULT_PENGATURAN_KAS.tahunAktif,
      updatedAt: SEED_TIMESTAMP,
      updatedBy: 'system_seed',
    },
    notifications: [],
    audit_logs: [],
    tombstones: {
      warga: [],
      transactions: [],
      bantuan: [],
      pengumuman: [],
      dokumen: [],
      laporan: [],
      accounts: [],
    },
  };
}

function toMs(iso?: string | null): number {
  if (!iso) return 0;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
}

export function scrubPII(text: string): string {
  if (!text) return '';
  return String(text).replace(/\b\d{12,18}\b/g, (digits) => {
    if (digits.length <= 6) return '******';
    return `${digits.slice(0, 4)}••••••••${digits.slice(-2)}`;
  });
}

export function formatRtId(rt?: string | null): string {
  const raw = String(rt || '').trim().toUpperCase();
  if (!raw || raw === 'ALL' || raw === 'SEMUA' || raw === 'SEMUA RT') return 'ALL';
  const norm = normalizeRTCode(raw);
  return norm ? `RT${norm}` : 'ALL';
}

export function getUserNormalizedRT(user?: AuthUser | null): string {
  if (!user) return '';
  if (user.role === 'server' || user.rtId === 'ALL') return 'ALL';
  return normalizeRTCode(user.rtId || user.rtScope || '') || '';
}

export function isSuperAdminUser(user?: AuthUser | null): boolean {
  if (!user) return false;
  return user.role === 'server' || user.rtId === 'ALL';
}

export function normalizeAccountRecord(acc: AdminRTAccount): AdminRTAccount {
  const isSuper =
    acc.role === 'super_admin' ||
    String(acc.rt).toUpperCase() === 'ALL' ||
    String(acc.rt).toUpperCase() === 'SEMUA' ||
    String(acc.rtId).toUpperCase() === 'ALL' ||
    acc.username?.trim().toLowerCase() === 'adminrw05';

  const rtCode = isSuper ? 'ALL' : normalizeRTCode(acc.rt || acc.rtId) || '08';
  return {
    ...acc,
    role: isSuper ? 'super_admin' : 'admin_rt',
    rt: rtCode,
    rtId: isSuper ? 'ALL' : `RT${rtCode}`,
    rw: normalizeRWCode(acc.rw, '05'),
    status: acc.status === 'nonaktif' ? 'nonaktif' : 'aktif',
    updatedAt: acc.updatedAt || SEED_TIMESTAMP,
  };
}

export function mergeTombstoneLists(
  a: TombstoneEntry[] = [],
  b: TombstoneEntry[] = []
): TombstoneEntry[] {
  const byId = new Map<string, TombstoneEntry>();
  for (const item of [...a, ...b]) {
    if (!item?.id) continue;
    const prev = byId.get(item.id);
    if (!prev || toMs(item.deletedAt) >= toMs(prev.deletedAt)) {
      byId.set(item.id, {
        id: String(item.id),
        deletedAt: item.deletedAt || new Date().toISOString(),
        deletedBy: item.deletedBy || prev?.deletedBy,
      });
    }
  }
  const cutoff = Date.now() - 90 * 24 * 60 * 60 * 1000;
  return Array.from(byId.values())
    .filter((t) => toMs(t.deletedAt) === 0 || toMs(t.deletedAt) >= cutoff)
    .slice(-1500);
}

export function mergeTombstoneMaps(a?: Partial<TombstonesMap>, b?: Partial<TombstonesMap>): TombstonesMap {
  return {
    warga: mergeTombstoneLists(a?.warga, b?.warga),
    transactions: mergeTombstoneLists(a?.transactions, b?.transactions),
    bantuan: mergeTombstoneLists(a?.bantuan, b?.bantuan),
    pengumuman: mergeTombstoneLists(a?.pengumuman, b?.pengumuman),
    dokumen: mergeTombstoneLists(a?.dokumen, b?.dokumen),
    laporan: mergeTombstoneLists(a?.laporan, b?.laporan),
    accounts: mergeTombstoneLists(a?.accounts, b?.accounts),
  };
}

function getTombstoneMs(tombstones: TombstoneEntry[], id: string): number {
  const entry = tombstones.find((t) => t.id === id);
  return entry ? toMs(entry.deletedAt) : 0;
}

export function mergeModuleLists<T extends { id: string; updatedAt?: string }>(
  localList: T[],
  remoteList: T[],
  tombstones: TombstoneEntry[] = [],
  secondaryKeyFn?: (item: T) => string | null
): T[] {
  const byId = new Map<string, T>();

  const applyItem = (item: T) => {
    if (!item || !item.id) return;
    const itemMs = toMs(item.updatedAt);
    const delMs = getTombstoneMs(tombstones, item.id);
    if (delMs > 0 && delMs >= itemMs) return;

    const existing = byId.get(item.id);
    if (!existing) {
      byId.set(item.id, item);
      return;
    }
    const existingMs = toMs(existing.updatedAt);
    if (itemMs >= existingMs) {
      byId.set(item.id, item);
    }
  };

  for (const item of localList) applyItem(item);
  for (const item of remoteList) applyItem(item);

  const values = Array.from(byId.values());
  if (!secondaryKeyFn) return values;

  const bySecondary = new Map<string, T>();
  const passthrough: T[] = [];

  for (const item of values) {
    const secKey = secondaryKeyFn(item);
    if (!secKey) {
      passthrough.push(item);
      continue;
    }
    const prev = bySecondary.get(secKey);
    if (!prev) {
      bySecondary.set(secKey, item);
      continue;
    }
    const itemMs = toMs(item.updatedAt);
    const prevMs = toMs(prev.updatedAt);
    if (itemMs >= prevMs) {
      bySecondary.set(secKey, item);
    }
  }

  return [...passthrough, ...Array.from(bySecondary.values())];
}

export function mergeAccountsWithSeeds(
  localAccounts: AdminRTAccount[],
  remoteAccounts: AdminRTAccount[],
  accountTombstones: TombstoneEntry[] = []
): AdminRTAccount[] {
  const normalizedLocal = localAccounts.map(normalizeAccountRecord);
  const normalizedRemote = remoteAccounts.map(normalizeAccountRecord);
  const normalizedSeeds = DEFAULT_SEEDED_ACCOUNTS.map(normalizeAccountRecord);

  // Merge seeds first, then local + remote so newer edits or tombstones override seeds
  const seededPlusLocal = mergeModuleLists(
    normalizedSeeds,
    normalizedLocal,
    accountTombstones,
    (acc) => acc.username?.trim().toLowerCase() || null
  );
  return mergeModuleLists(
    seededPlusLocal,
    normalizedRemote,
    accountTombstones,
    (acc) => acc.username?.trim().toLowerCase() || null
  );
}

function mergeNotificationsList(
  localList: AppNotification[],
  remoteList: AppNotification[]
): AppNotification[] {
  const byId = new Map<string, AppNotification>();
  for (const item of [...localList, ...remoteList]) {
    if (!item?.id) continue;
    const prev = byId.get(item.id);
    if (!prev || toMs(item.createdAt) >= toMs(prev.createdAt)) {
      byId.set(item.id, item);
    }
  }
  return Array.from(byId.values())
    .sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt))
    .slice(0, 120);
}

function mergeAuditLogsList(
  localList: AuditLogEntry[],
  remoteList: AuditLogEntry[]
): AuditLogEntry[] {
  const byId = new Map<string, AuditLogEntry>();
  for (const item of [...localList, ...remoteList]) {
    if (!item?.id) continue;
    const prev = byId.get(item.id);
    if (!prev || toMs(item.createdAt) >= toMs(prev.createdAt)) {
      byId.set(item.id, item);
    }
  }
  return Array.from(byId.values())
    .sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt))
    .slice(0, 200);
}

// ---------- Notification Local Read State ----------
function getUserReadStorageKey(user?: AuthUser | null): string {
  if (!user) return `${STORAGE_NOTIF_READS_PREFIX}anon`;
  const key =
    user.role === 'warga'
      ? `warga_${user.wargaId || user.noKK || user.username}`
      : `${user.role}_${user.username.toLowerCase()}`;
  return `${STORAGE_NOTIF_READS_PREFIX}${key}`;
}

export function readUserReadNotifIds(user?: AuthUser | null): Set<string> {
  try {
    const raw = localStorage.getItem(getUserReadStorageKey(user));
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

export function writeUserReadNotifIds(user: AuthUser | null, ids: Set<string>) {
  try {
    localStorage.setItem(getUserReadStorageKey(user), JSON.stringify(Array.from(ids).slice(-300)));
  } catch {
    // ignore storage quota
  }
}

// ---------- RT Isolation & Scoped Filtering ----------
export function doesPengumumanMatchRT(p: PengumumanRT, targetRtCode: string): boolean {
  if (!targetRtCode || targetRtCode === 'ALL' || targetRtCode === 'SEMUA') return true;
  if (Array.isArray(p.targetRts) && p.targetRts.length > 0) {
    if (p.targetRts.some((r) => String(r).toUpperCase() === 'SEMUA' || String(r).toUpperCase() === 'ALL')) {
      return true;
    }
    return p.targetRts.some((r) => normalizeRTCode(r) === targetRtCode);
  }
  const scope = String(p.rtScope || '').trim();
  if (!scope || /semua/i.test(scope)) return true;
  return normalizeRTCode(scope) === targetRtCode;
}

export function doesNotificationMatchUser(notif: AppNotification, user: AuthUser): boolean {
  if (isSuperAdminUser(user)) return true;
  const userRt = getUserNormalizedRT(user);
  if (user.role === 'warga' && notif.targetRoles && !notif.targetRoles.includes('warga')) {
    return false;
  }
  if (!Array.isArray(notif.targetRts) || notif.targetRts.length === 0) return true;
  if (notif.targetRts.some((r) => String(r).toUpperCase() === 'SEMUA' || String(r).toUpperCase() === 'ALL')) {
    return true;
  }
  if (!userRt) return false;
  return notif.targetRts.some((r) => normalizeRTCode(r) === userRt);
}

export interface ScopedUserViewData {
  wargaList: Warga[];
  transactions: Transaction[];
  bantuanList: BantuanPemerintah[];
  pengumumanList: PengumumanRT[];
  dokumenList: DokumenPdfWarga[];
  laporanBulananRT: PembaruanBulananRT[];
  adminAccounts: AdminRTAccount[];
  pengaturanKas: PengaturanKas;
  tahunAktif: number;
  notifications: AppNotification[];
  unreadCount: number;
  auditLogs: AuditLogEntry[];
}

export function filterStoreForUser(
  store: MqttDatabaseStore,
  user: AuthUser | null
): ScopedUserViewData {
  const basePengaturan = store.settings?.pengaturanKas || DEFAULT_PENGATURAN_KAS;
  const tahunAktif = store.settings?.tahunAktif || basePengaturan.tahunAktif || 2026;
  const readIds = readUserReadNotifIds(user);

  if (!user) {
    return {
      wargaList: [],
      transactions: [],
      bantuanList: [],
      pengumumanList: [],
      dokumenList: [],
      laporanBulananRT: [],
      adminAccounts: store.accounts,
      pengaturanKas: { ...basePengaturan, tahunAktif },
      tahunAktif,
      notifications: [],
      unreadCount: 0,
      auditLogs: [],
    };
  }

  if (isSuperAdminUser(user)) {
    const notifications = store.notifications.map((n) => ({
      ...n,
      isRead: readIds.has(n.id),
    }));
    return {
      wargaList: store.warga,
      transactions: store.transactions,
      bantuanList: store.bantuan,
      pengumumanList: store.pengumuman,
      dokumenList: store.dokumen,
      laporanBulananRT: store.laporan,
      adminAccounts: store.accounts,
      pengaturanKas: { ...basePengaturan, tahunAktif },
      tahunAktif,
      notifications,
      unreadCount: notifications.filter((n) => !n.isRead).length,
      auditLogs: store.audit_logs,
    };
  }

  const userRt = getUserNormalizedRT(user) || '08';
  const defaultRt = userRt;

  const wargaByRT = store.warga.filter((w) => getWargaRTCode(w, defaultRt) === userRt);
  const transactionsByRT = store.transactions.filter(
    (t) => getTransactionRTCode(t, wargaByRT, defaultRt) === userRt
  );
  const bantuanByRT = store.bantuan.filter(
    (b) => getBantuanRTCode(b, wargaByRT, defaultRt) === userRt
  );
  const pengumumanByRT = store.pengumuman.filter((p) => doesPengumumanMatchRT(p, userRt));
  const dokumenByRT = store.dokumen.filter((d) => {
    const dRt = normalizeRTCode(d.rtScope || '');
    return !dRt || /semua/i.test(String(d.rtScope || '')) || dRt === userRt;
  });
  const laporanByRT = store.laporan.filter((l) => normalizeRTCode(l.rt) === userRt);

  const notifications = store.notifications
    .filter((n) => doesNotificationMatchUser(n, user))
    .map((n) => ({
      ...n,
      isRead: readIds.has(n.id),
    }));

  const scopedProfil = basePengaturan.profilRT
    ? {
        ...basePengaturan.profilRT,
        namaRT: userRt,
        judulKopSurat: `PENGURUS RUKUN TETANGGA ${userRt} RUKUN WARGA ${normalizeRWCode(basePengaturan.profilRT.namaRW, '05')}`,
        sebutanWilayah: `RT ${userRt} RW ${normalizeRWCode(basePengaturan.profilRT.namaRW, '05')} ${basePengaturan.profilRT.desa || 'Desa Kotayasa'}`,
      }
    : DEFAULT_PENGATURAN_KAS.profilRT;

  if (user.role === 'warga') {
    const ownWarga = wargaByRT.filter(
      (w) =>
        (user.wargaId && w.id === user.wargaId) ||
        (user.noKK && w.noKK === user.noKK)
    );
    const activePengumuman = pengumumanByRT.filter((p) => !isPengumumanExpired(p.tanggalBerakhir));

    return {
      wargaList: ownWarga,
      transactions: transactionsByRT,
      bantuanList: bantuanByRT.filter(
        (b) => !user.noKK || String(b.noKK || '').trim() === String(user.noKK).trim()
      ),
      pengumumanList: activePengumuman,
      dokumenList: dokumenByRT,
      laporanBulananRT: [],
      adminAccounts: store.accounts.filter((a) => normalizeRTCode(a.rt) === userRt),
      pengaturanKas: { ...basePengaturan, tahunAktif, profilRT: scopedProfil },
      tahunAktif,
      notifications,
      unreadCount: notifications.filter((n) => !n.isRead).length,
      auditLogs: [],
    };
  }

  return {
    wargaList: wargaByRT,
    transactions: transactionsByRT,
    bantuanList: bantuanByRT,
    pengumumanList: pengumumanByRT,
    dokumenList: dokumenByRT,
    laporanBulananRT: laporanByRT,
    adminAccounts: store.accounts.filter((a) => normalizeRTCode(a.rt) === userRt),
    pengaturanKas: { ...basePengaturan, tahunAktif, profilRT: scopedProfil },
    tahunAktif,
    notifications,
    unreadCount: notifications.filter((n) => !n.isRead).length,
    auditLogs: store.audit_logs.filter((l) => !l.actorRt || normalizeRTCode(l.actorRt) === userRt),
  };
}

export function assertRtWriteAllowed(
  user: AuthUser | null,
  targetRt?: string | null
): { ok: true } | { ok: false; message: string } {
  if (!user) {
    return { ok: false, message: 'Sesi login belum aktif. Silakan masuk terlebih dahulu.' };
  }
  if (isSuperAdminUser(user)) return { ok: true };
  if (user.role === 'warga') {
    return { ok: false, message: 'Akun Warga tidak memiliki izin mengubah data RT.' };
  }
  const userRt = getUserNormalizedRT(user);
  const reqRt = normalizeRTCode(targetRt || '');
  if (reqRt && userRt && reqRt !== userRt) {
    return {
      ok: false,
      message: `Akses ditolak: Admin RT ${userRt} hanya dapat mengelola data wilayah RT ${userRt}.`,
    };
  }
  return { ok: true };
}

// ---------- Active Session Helpers ----------
export function getSavedAuthSession(): AuthUser | null {
  try {
    const raw = localStorage.getItem(STORAGE_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthUser;
    if (!parsed || !parsed.role || !parsed.username) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveAuthSession(user: AuthUser | null) {
  try {
    if (!user) {
      localStorage.removeItem(STORAGE_SESSION_KEY);
    } else {
      localStorage.setItem(STORAGE_SESSION_KEY, JSON.stringify(user));
    }
  } catch {
    // ignore storage errors
  }
}

// ---------- MQTT Sync Manager Singleton (Dual-Broker Active Mesh) ----------
type StoreListener = (store: MqttDatabaseStore) => void;
type StatusListener = (status: {
  connectionState: MqttConnectionState;
  brokerUrl: string | null;
  error: string | null;
  pendingTopics: number;
  lastSyncedAt: string | null;
}) => void;

interface BrokerSlot {
  index: number;
  url: string;
  client: MqttClientLike | null;
  connected: boolean;
  subscribed: boolean;
  connecting: boolean;
  retryCount: number;
  lastActivityAt: number;
  connectTimeoutTimer: ReturnType<typeof setTimeout> | null;
  reconnectTimer: ReturnType<typeof setTimeout> | null;
  postSubscribeFlushTimer: ReturnType<typeof setTimeout> | null;
  seedCheckTimer: ReturnType<typeof setTimeout> | null;
  receivedModules: Set<MqttModuleTopic>;
  dirtyTopics: Set<MqttModuleTopic>;
  lastError: string | null;
}

const PUBLISH_ACK_TIMEOUT_MS = 5000;
const MAX_SAFE_MQTT_PAYLOAD_BYTES = 700_000;
const MAX_CLOCK_AHEAD_CLAMP_MS = 30 * 24 * 60 * 60 * 1000;
const BROADCAST_CHANNEL_NAME = 'app_warga_rw05_sync_v1_bc';
const utf8Decoder = typeof TextDecoder !== 'undefined' ? new TextDecoder('utf-8') : null;

function decodeMqttPayloadText(rawPayload: any): string {
  if (typeof rawPayload === 'string') return rawPayload;
  if (rawPayload instanceof Uint8Array && utf8Decoder) {
    return utf8Decoder.decode(rawPayload);
  }
  if (rawPayload && typeof rawPayload.toString === 'function') {
    const str = rawPayload.toString('utf8');
    if (typeof str === 'string') return str;
  }
  return String(rawPayload || '');
}

function getValidWargaSecondaryKey(w: Warga): string | null {
  const kk = String(w?.noKK || '').trim();
  if (/^\d{16}$/.test(kk) && !/^0+$/.test(kk)) {
    return `kk_${kk}`;
  }
  return null;
}

class MqttSyncEngine {
  private readonly instanceId = `inst_${Math.random().toString(36).slice(2, 9)}_${Date.now().toString(36)}`;
  private store: MqttDatabaseStore;
  private globalDirtyTopics: Set<MqttModuleTopic>;
  private slots: BrokerSlot[];
  private connectionState: MqttConnectionState = 'syncing';
  private lastError: string | null = null;
  private initialized = false;
  private maxKnownTimestampMs = 0;
  private publishInFlightCount = 0;
  private lastForegroundResumeAt = 0;
  private storeListeners = new Set<StoreListener>();
  private statusListeners = new Set<StatusListener>();
  private broadcastChannel: BroadcastChannel | null = null;
  private healthIntervalTimer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    this.store = this.loadStoreFromLocal();
    this.globalDirtyTopics = this.loadDirtyFromLocal();
    this.absorbStoreTimestamps(this.store);
    this.slots = MQTT_BROKERS.map((url, index) => ({
      index,
      url,
      client: null,
      connected: false,
      subscribed: false,
      connecting: false,
      retryCount: 0,
      lastActivityAt: 0,
      connectTimeoutTimer: null,
      reconnectTimer: null,
      postSubscribeFlushTimer: null,
      seedCheckTimer: null,
      receivedModules: new Set<MqttModuleTopic>(),
      dirtyTopics: new Set<MqttModuleTopic>(this.globalDirtyTopics),
      lastError: null,
    }));
  }

  private clampRemoteTimestamp(ms: number): number {
    if (!Number.isFinite(ms) || ms <= 0) return 0;
    const ceiling = Date.now() + MAX_CLOCK_AHEAD_CLAMP_MS;
    return ms <= ceiling ? ms : 0;
  }

  private bumpObservedTimestamp(iso?: string | null) {
    const ms = this.clampRemoteTimestamp(toMs(iso));
    if (ms > this.maxKnownTimestampMs) {
      this.maxKnownTimestampMs = ms;
    }
  }

  private absorbStoreTimestamps(store: MqttDatabaseStore) {
    this.bumpObservedTimestamp(store.settings?.updatedAt);
    this.bumpObservedTimestamp(store.settings?.pengaturanKas?.updatedAt);
    for (const w of store.warga) this.bumpObservedTimestamp(w.updatedAt);
    for (const t of store.transactions) this.bumpObservedTimestamp(t.updatedAt);
    for (const b of store.bantuan) this.bumpObservedTimestamp(b.updatedAt);
    for (const p of store.pengumuman) this.bumpObservedTimestamp(p.updatedAt);
    for (const d of store.dokumen) this.bumpObservedTimestamp(d.updatedAt);
    for (const l of store.laporan) this.bumpObservedTimestamp(l.updatedAt);
    for (const a of store.accounts) this.bumpObservedTimestamp(a.updatedAt);
    for (const n of store.notifications) this.bumpObservedTimestamp(n.createdAt);
    for (const g of store.audit_logs) this.bumpObservedTimestamp(g.createdAt);
    for (const key of Object.keys(store.tombstones) as (keyof TombstonesMap)[]) {
      for (const t of store.tombstones[key] || []) {
        this.bumpObservedTimestamp(t.deletedAt);
      }
    }
  }

  private nextSafeTimestampIso(): string {
    const nextMs = Math.max(Date.now(), this.maxKnownTimestampMs + 10);
    this.maxKnownTimestampMs = nextMs;
    return new Date(nextMs).toISOString();
  }

  private loadStoreFromLocal(): MqttDatabaseStore {
    const empty = createEmptyMqttStore();
    try {
      const raw = localStorage.getItem(STORAGE_STORE_KEY);
      if (!raw) return empty;
      const parsed = JSON.parse(raw) as Partial<MqttDatabaseStore>;
      if (!parsed || typeof parsed !== 'object') return empty;
      const tombstones = mergeTombstoneMaps(empty.tombstones, parsed.tombstones);
      return {
        warga: Array.isArray(parsed.warga) ? parsed.warga : [],
        transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
        bantuan: Array.isArray(parsed.bantuan) ? parsed.bantuan : [],
        pengumuman: Array.isArray(parsed.pengumuman) ? parsed.pengumuman : [],
        dokumen: Array.isArray(parsed.dokumen) ? parsed.dokumen : [],
        laporan: Array.isArray(parsed.laporan) ? parsed.laporan : [],
        accounts: mergeAccountsWithSeeds(
          Array.isArray(parsed.accounts) ? parsed.accounts : [],
          [],
          tombstones.accounts
        ),
        settings: parsed.settings?.pengaturanKas
          ? {
              pengaturanKas: {
                ...DEFAULT_PENGATURAN_KAS,
                ...parsed.settings.pengaturanKas,
                profilRT: {
                  ...DEFAULT_PENGATURAN_KAS.profilRT!,
                  ...(parsed.settings.pengaturanKas.profilRT || {}),
                },
              },
              tahunAktif:
                parsed.settings.tahunAktif ||
                parsed.settings.pengaturanKas.tahunAktif ||
                2026,
              updatedAt: parsed.settings.updatedAt || SEED_TIMESTAMP,
              updatedBy: parsed.settings.updatedBy,
            }
          : empty.settings,
        notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
        audit_logs: Array.isArray(parsed.audit_logs) ? parsed.audit_logs : [],
        tombstones,
        lastSyncedAt: parsed.lastSyncedAt,
      };
    } catch {
      return empty;
    }
  }

  private saveStoreToLocal() {
    try {
      localStorage.setItem(STORAGE_STORE_KEY, JSON.stringify(this.store));
    } catch (err) {
      console.warn('Gagal menulis cache lokal MQTT:', err);
    }
  }

  private loadDirtyFromLocal(): Set<MqttModuleTopic> {
    try {
      const raw = localStorage.getItem(STORAGE_DIRTY_KEY);
      if (!raw) return new Set();
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? new Set(arr as MqttModuleTopic[]) : new Set();
    } catch {
      return new Set();
    }
  }

  private saveDirtyToLocal() {
    try {
      if (this.globalDirtyTopics.size === 0) {
        localStorage.removeItem(STORAGE_DIRTY_KEY);
      } else {
        localStorage.setItem(STORAGE_DIRTY_KEY, JSON.stringify(Array.from(this.globalDirtyTopics)));
      }
    } catch {
      // ignore storage errors
    }
  }

  private notifyStore() {
    for (const cb of this.storeListeners) {
      try {
        cb(this.store);
      } catch (e) {
        console.error('Store listener error:', e);
      }
    }
  }

  private recomputeConnectionState() {
    const isBrowserOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
    if (isBrowserOffline) {
      this.connectionState = 'offline';
      return;
    }
    const readySlots = this.slots.filter((s) => s.connected && s.subscribed);
    const anyConnecting = this.slots.some((s) => s.connecting || (s.connected && !s.subscribed));

    if (readySlots.length === 0) {
      this.connectionState = anyConnecting ? 'syncing' : 'offline';
      return;
    }

    if (this.publishInFlightCount > 0 || this.globalDirtyTopics.size > 0) {
      this.connectionState = 'syncing';
      return;
    }

    this.connectionState = 'connected';
    this.lastError = null;
  }

  private getActiveBrokerUrl(): string | null {
    const ready = this.slots.find((s) => s.connected && s.subscribed);
    if (ready) return ready.url;
    const connected = this.slots.find((s) => s.connected || s.connecting);
    return connected ? connected.url : MQTT_BROKERS[0];
  }

  private notifyStatus() {
    this.recomputeConnectionState();
    const snapshot = this.getStatus();
    for (const cb of this.statusListeners) {
      try {
        cb(snapshot);
      } catch (e) {
        console.error('Status listener error:', e);
      }
    }
  }

  public getStore(): MqttDatabaseStore {
    return this.store;
  }

  public getStatus() {
    return {
      connectionState: this.connectionState,
      brokerUrl: this.getActiveBrokerUrl(),
      error: this.lastError,
      pendingTopics: this.globalDirtyTopics.size,
      lastSyncedAt: this.store.lastSyncedAt || null,
    };
  }

  public subscribeStore(cb: StoreListener): () => void {
    this.storeListeners.add(cb);
    cb(this.store);
    return () => {
      this.storeListeners.delete(cb);
    };
  }

  public subscribeStatus(cb: StatusListener): () => void {
    this.statusListeners.add(cb);
    cb(this.getStatus());
    return () => {
      this.statusListeners.delete(cb);
    };
  }

  public start() {
    if (this.initialized) return;
    this.initialized = true;

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        this.broadcastChannel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
        this.broadcastChannel.onmessage = (ev) => {
          const data = ev?.data;
          if (!data || data.senderId === this.instanceId) return;
          if (data.type === 'store_updated') {
            const localLatest = this.loadStoreFromLocal();
            this.mergeStoreSnapshot(localLatest);
          }
        };
      } catch {
        this.broadcastChannel = null;
      }
    }

    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        this.handleForegroundResume();
      });
      window.addEventListener('offline', () => {
        this.slots.forEach((s) => {
          s.connected = false;
          s.subscribed = false;
        });
        this.lastError = 'Perangkat sedang offline. Perubahan disimpan di antrean lokal.';
        this.notifyStatus();
      });
      window.addEventListener('focus', () => {
        this.handleForegroundResume();
      });
      window.addEventListener('pageshow', () => {
        this.handleForegroundResume();
      });
      window.addEventListener('storage', (ev) => {
        if (ev.key === STORAGE_STORE_KEY && ev.newValue) {
          const localLatest = this.loadStoreFromLocal();
          this.mergeStoreSnapshot(localLatest);
        }
      });
    }

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) {
          this.handleForegroundResume();
        }
      });
    }

    // Periodic guard to ensure both primary & backup brokers recover cleanly on mobile/tablet
    this.healthIntervalTimer = setInterval(() => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      for (const slot of this.slots) {
        if (!slot.client && !slot.connecting && !slot.reconnectTimer) {
          this.connectSlot(slot);
        } else if (slot.client && !slot.client.connected && !slot.connecting && !slot.reconnectTimer) {
          this.scheduleSlotReconnect(slot, 1000, 'Koneksi MQTT terhenti di latar belakang.');
        }
      }
    }, 20000);

    // Connect BOTH primary (EMQX) and backup (HiveMQ) brokers simultaneously
    // so tablet & other devices never get stuck on separate disconnected brokers.
    for (const slot of this.slots) {
      this.connectSlot(slot);
    }
  }

  private mergeStoreSnapshot(remoteStore: MqttDatabaseStore) {
    let changed = false;
    const mergedTombstones = mergeTombstoneMaps(this.store.tombstones, remoteStore.tombstones);
    const mergedWarga = mergeModuleLists(
      this.store.warga,
      remoteStore.warga,
      mergedTombstones.warga,
      getValidWargaSecondaryKey
    );
    const mergedTx = mergeModuleLists(
      this.store.transactions,
      remoteStore.transactions,
      mergedTombstones.transactions
    );
    const mergedBantuan = mergeModuleLists(
      this.store.bantuan,
      remoteStore.bantuan,
      mergedTombstones.bantuan
    );
    const mergedPengumuman = mergeModuleLists(
      this.store.pengumuman,
      remoteStore.pengumuman,
      mergedTombstones.pengumuman
    );
    const mergedDokumen = mergeModuleLists(
      this.store.dokumen,
      remoteStore.dokumen,
      mergedTombstones.dokumen
    );
    const mergedLaporan = mergeModuleLists(
      this.store.laporan,
      remoteStore.laporan,
      mergedTombstones.laporan
    );
    const mergedAccounts = mergeAccountsWithSeeds(
      this.store.accounts,
      remoteStore.accounts,
      mergedTombstones.accounts
    );
    const mergedNotifications = mergeNotificationsList(
      this.store.notifications,
      remoteStore.notifications
    );
    const mergedAudit = mergeAuditLogsList(this.store.audit_logs, remoteStore.audit_logs);

    let nextSettings = this.store.settings;
    if (toMs(remoteStore.settings?.updatedAt) > toMs(this.store.settings?.updatedAt)) {
      nextSettings = remoteStore.settings;
      changed = true;
    }

    if (
      mergedWarga.length !== this.store.warga.length ||
      mergedTx.length !== this.store.transactions.length ||
      mergedBantuan.length !== this.store.bantuan.length ||
      mergedPengumuman.length !== this.store.pengumuman.length ||
      mergedDokumen.length !== this.store.dokumen.length ||
      mergedLaporan.length !== this.store.laporan.length ||
      mergedAccounts.length !== this.store.accounts.length ||
      mergedNotifications.length !== this.store.notifications.length ||
      changed
    ) {
      changed = true;
    }

    // Always accept merged snapshot cleanly if remote had newer items
    this.store = {
      ...this.store,
      warga: mergedWarga,
      transactions: mergedTx,
      bantuan: mergedBantuan,
      pengumuman: mergedPengumuman,
      dokumen: mergedDokumen,
      laporan: mergedLaporan,
      accounts: mergedAccounts,
      settings: nextSettings,
      notifications: mergedNotifications,
      audit_logs: mergedAudit,
      tombstones: mergedTombstones,
    };
    this.absorbStoreTimestamps(this.store);
    if (changed) {
      this.notifyStore();
      this.notifyStatus();
    }
  }

  public handleForegroundResume() {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    const now = Date.now();
    if (now - this.lastForegroundResumeAt < 1200) return;
    this.lastForegroundResumeAt = now;

    for (const slot of this.slots) {
      if (slot.connecting) continue;
      const isStale = slot.connected && slot.lastActivityAt > 0 && now - slot.lastActivityAt > 45000;
      if (!slot.client || !slot.client.connected || isStale) {
        this.connectSlot(slot);
      } else if (slot.connected) {
        // Re-subscribe to pull any retained updates missed while tablet slept
        try {
          slot.client.subscribe(`${MQTT_TOPIC_PREFIX}#`, { qos: 1 }, (err) => {
            if (err) {
              this.connectSlot(slot);
              return;
            }
            slot.subscribed = true;
            slot.lastActivityAt = Date.now();
            if (slot.dirtyTopics.size > 0) {
              setTimeout(() => {
                void this.flushSlotDirtyTopics(slot);
              }, 500);
            }
            this.notifyStatus();
          });
        } catch {
          this.connectSlot(slot);
        }
      }
    }
  }

  public reconnectNow() {
    for (const slot of this.slots) {
      slot.retryCount = 0;
      this.connectSlot(slot);
    }
  }

  private clearSlotTimers(slot: BrokerSlot) {
    if (slot.connectTimeoutTimer) {
      clearTimeout(slot.connectTimeoutTimer);
      slot.connectTimeoutTimer = null;
    }
    if (slot.reconnectTimer) {
      clearTimeout(slot.reconnectTimer);
      slot.reconnectTimer = null;
    }
    if (slot.postSubscribeFlushTimer) {
      clearTimeout(slot.postSubscribeFlushTimer);
      slot.postSubscribeFlushTimer = null;
    }
    if (slot.seedCheckTimer) {
      clearTimeout(slot.seedCheckTimer);
      slot.seedCheckTimer = null;
    }
  }

  private teardownSlotClient(slot: BrokerSlot) {
    this.clearSlotTimers(slot);
    slot.connected = false;
    slot.subscribed = false;
    slot.connecting = false;
    const oldClient = slot.client;
    slot.client = null;
    if (oldClient) {
      try {
        // Keep an error listener attached so async WebSocket close/error events
        // never throw an Unhandled 'error' event inside mqtt.min.js
        oldClient.on('error', () => {});
        oldClient.end(true);
      } catch {
        // ignore close error
      }
    }
  }

  private connectSlot(slot: BrokerSlot) {
    this.teardownSlotClient(slot);

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      this.lastError = 'Tidak ada koneksi internet. Mode Offline aktif.';
      this.notifyStatus();
      return;
    }

    const mqttLib = typeof window !== 'undefined' ? window.mqtt : undefined;
    if (!mqttLib || typeof mqttLib.connect !== 'function') {
      this.lastError = 'Library sinkronisasi MQTT belum termuat di browser.';
      this.notifyStatus();
      slot.reconnectTimer = setTimeout(() => this.connectSlot(slot), 3000);
      return;
    }

    slot.connecting = true;
    slot.receivedModules.clear();
    slot.lastError = null;
    this.notifyStatus();

    const clientId = `rw05_b${slot.index}_${Math.random().toString(36).slice(2, 8)}_${Date.now().toString(36)}`;
    let client: MqttClientLike;
    try {
      client = mqttLib.connect(slot.url, {
        clientId,
        clean: true,
        reconnectPeriod: 0,
        connectTimeout: 8500,
        keepalive: 20,
        reschedulePings: true,
        timerVariant: 'native',
      });
    } catch (err: any) {
      this.scheduleSlotReconnect(slot, 2000, err?.message || 'Gagal membuka koneksi WSS MQTT.');
      return;
    }

    slot.client = client;

    slot.connectTimeoutTimer = setTimeout(() => {
      if (slot.client === client && !client.connected) {
        this.scheduleSlotReconnect(slot, 1800, `Timeout menghubungkan ke broker ${slot.url}`);
      }
    }, 9500);

    client.on('connect', () => {
      if (slot.client !== client) return;
      if (slot.connectTimeoutTimer) {
        clearTimeout(slot.connectTimeoutTimer);
        slot.connectTimeoutTimer = null;
      }
      slot.connecting = false;
      slot.connected = true;
      slot.retryCount = 0;
      slot.lastActivityAt = Date.now();
      slot.lastError = null;
      this.notifyStatus();

      client.subscribe(`${MQTT_TOPIC_PREFIX}#`, { qos: 1 }, (subErr) => {
        if (slot.client !== client) return;
        if (subErr) {
          slot.lastError = `Gagal subscribe topik sinkronisasi: ${subErr.message}`;
          this.scheduleSlotReconnect(slot, 2500, slot.lastError);
          return;
        }

        slot.subscribed = true;
        slot.lastActivityAt = Date.now();
        this.notifyStatus();

        // Wait briefly (650ms) so broker's retained messages arrive & merge first
        // before flushing offline edits, preventing stale snapshot overwrites.
        if (slot.dirtyTopics.size > 0) {
          if (slot.postSubscribeFlushTimer) clearTimeout(slot.postSubscribeFlushTimer);
          slot.postSubscribeFlushTimer = setTimeout(() => {
            if (slot.client !== client || !client.connected) return;
            void this.flushSlotDirtyTopics(slot);
          }, 650);
        }

        // After 1800ms, seed/heal any local non-empty modules or accounts missing on this broker
        if (slot.seedCheckTimer) clearTimeout(slot.seedCheckTimer);
        slot.seedCheckTimer = setTimeout(() => {
          if (slot.client !== client || !client.connected) return;
          const missingTopics = this.getMissingNonEmptyModulesForSlot(slot);
          if (missingTopics.length > 0) {
            void this.publishTopicsToSlot(slot, missingTopics);
          }
        }, 1800);
      });
    });

    client.on('message', (topic: string, rawPayload: any) => {
      if (slot.client !== client) return;
      slot.lastActivityAt = Date.now();
      if (!topic || !topic.startsWith(MQTT_TOPIC_PREFIX)) return;
      const mod = topic.slice(MQTT_TOPIC_PREFIX.length) as MqttModuleTopic;
      if (!ALL_MODULE_TOPICS.includes(mod)) return;

      try {
        const text = decodeMqttPayloadText(rawPayload);
        if (!text || !text.trim()) return;
        const parsed = JSON.parse(text);
        slot.receivedModules.add(mod);
        if (parsed?.senderId && parsed.senderId === this.instanceId) {
          return;
        }
        this.handleIncomingModulePayload(mod, parsed);
      } catch (err) {
        console.warn(`Gagal parse payload MQTT (${topic}):`, err);
      }
    });

    client.on('packetsend', () => {
      if (slot.client === client) slot.lastActivityAt = Date.now();
    });

    client.on('packetreceive', () => {
      if (slot.client === client) slot.lastActivityAt = Date.now();
    });

    client.on('error', (err: any) => {
      if (slot.client !== client) return;
      this.scheduleSlotReconnect(
        slot,
        undefined,
        err?.message || `Koneksi broker ${slot.url} terganggu.`
      );
    });

    client.on('close', () => {
      if (slot.client !== client) return;
      this.scheduleSlotReconnect(slot, undefined, `Koneksi ${slot.url} terputus.`);
    });

    client.on('offline', () => {
      if (slot.client !== client) return;
      slot.connected = false;
      slot.subscribed = false;
      this.notifyStatus();
    });
  }

  private scheduleSlotReconnect(slot: BrokerSlot, explicitDelayMs?: number, reason?: string) {
    this.teardownSlotClient(slot);
    if (reason) slot.lastError = reason;

    const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
    if (!isOnline) {
      this.lastError = 'Perangkat sedang offline. Perubahan disimpan di antrean lokal.';
      this.notifyStatus();
      return;
    }

    const delay =
      explicitDelayMs ?? Math.min(12000, 1200 * Math.pow(1.6, Math.min(slot.retryCount, 5)));
    slot.retryCount += 1;

    // Only surface an error message if ALL brokers are currently down
    const anyConnected = this.slots.some((s) => s.connected && s.subscribed);
    if (!anyConnected && reason) {
      this.lastError = null; // still syncing while reconnecting
    }
    this.notifyStatus();

    slot.reconnectTimer = setTimeout(() => {
      this.connectSlot(slot);
    }, delay);
  }

  private getMissingNonEmptyModulesForSlot(slot: BrokerSlot): MqttModuleTopic[] {
    const missing: MqttModuleTopic[] = [];
    if (!slot.receivedModules.has('accounts')) missing.push('accounts');
    if (
      !slot.receivedModules.has('settings') &&
      toMs(this.store.settings?.updatedAt) > toMs(SEED_TIMESTAMP)
    ) {
      missing.push('settings');
    }
    if (!slot.receivedModules.has('warga') && this.store.warga.length > 0) missing.push('warga');
    if (!slot.receivedModules.has('transactions') && this.store.transactions.length > 0) {
      missing.push('transactions');
    }
    if (!slot.receivedModules.has('bantuan') && this.store.bantuan.length > 0) {
      missing.push('bantuan');
    }
    if (!slot.receivedModules.has('pengumuman') && this.store.pengumuman.length > 0) {
      missing.push('pengumuman');
    }
    if (!slot.receivedModules.has('dokumen') && this.store.dokumen.length > 0) {
      missing.push('dokumen');
    }
    if (!slot.receivedModules.has('laporan') && this.store.laporan.length > 0) {
      missing.push('laporan');
    }
    if (!slot.receivedModules.has('notifications') && this.store.notifications.length > 0) {
      missing.push('notifications');
    }
    const hasTombstones = Object.values(this.store.tombstones).some((arr) => arr.length > 0);
    if (!slot.receivedModules.has('tombstones') && hasTombstones) {
      missing.push('tombstones');
    }
    return missing;
  }

  private handleIncomingModulePayload(mod: MqttModuleTopic, payload: any) {
    let changed = false;
    this.bumpObservedTimestamp(payload?.updatedAt);

    if (mod === 'tombstones' && payload?.map) {
      const merged = mergeTombstoneMaps(this.store.tombstones, payload.map);
      this.store = {
        ...this.store,
        tombstones: merged,
        warga: mergeModuleLists(this.store.warga, [], merged.warga, getValidWargaSecondaryKey),
        transactions: mergeModuleLists(this.store.transactions, [], merged.transactions),
        bantuan: mergeModuleLists(this.store.bantuan, [], merged.bantuan),
        pengumuman: mergeModuleLists(this.store.pengumuman, [], merged.pengumuman),
        dokumen: mergeModuleLists(this.store.dokumen, [], merged.dokumen),
        laporan: mergeModuleLists(this.store.laporan, [], merged.laporan),
        accounts: mergeAccountsWithSeeds(this.store.accounts, [], merged.accounts),
        lastSyncedAt: new Date().toISOString(),
      };
      changed = true;
    } else if (mod === 'warga' && Array.isArray(payload?.list)) {
      const merged = mergeModuleLists(
        this.store.warga,
        payload.list as Warga[],
        this.store.tombstones.warga,
        getValidWargaSecondaryKey
      );
      this.store = { ...this.store, warga: merged, lastSyncedAt: new Date().toISOString() };
      changed = true;
    } else if (mod === 'transactions' && Array.isArray(payload?.list)) {
      const merged = mergeModuleLists(
        this.store.transactions,
        payload.list as Transaction[],
        this.store.tombstones.transactions
      );
      this.store = { ...this.store, transactions: merged, lastSyncedAt: new Date().toISOString() };
      changed = true;
    } else if (mod === 'bantuan' && Array.isArray(payload?.list)) {
      const merged = mergeModuleLists(
        this.store.bantuan,
        payload.list as BantuanPemerintah[],
        this.store.tombstones.bantuan
      );
      this.store = { ...this.store, bantuan: merged, lastSyncedAt: new Date().toISOString() };
      changed = true;
    } else if (mod === 'pengumuman' && Array.isArray(payload?.list)) {
      const merged = mergeModuleLists(
        this.store.pengumuman,
        payload.list as PengumumanRT[],
        this.store.tombstones.pengumuman
      );
      this.store = { ...this.store, pengumuman: merged, lastSyncedAt: new Date().toISOString() };
      changed = true;
    } else if (mod === 'dokumen' && Array.isArray(payload?.list)) {
      const merged = mergeModuleLists(
        this.store.dokumen,
        payload.list as DokumenPdfWarga[],
        this.store.tombstones.dokumen
      );
      this.store = { ...this.store, dokumen: merged, lastSyncedAt: new Date().toISOString() };
      changed = true;
    } else if (mod === 'laporan' && Array.isArray(payload?.list)) {
      const merged = mergeModuleLists(
        this.store.laporan,
        payload.list as PembaruanBulananRT[],
        this.store.tombstones.laporan
      );
      this.store = { ...this.store, laporan: merged, lastSyncedAt: new Date().toISOString() };
      changed = true;
    } else if (mod === 'accounts' && Array.isArray(payload?.list)) {
      const merged = mergeAccountsWithSeeds(
        this.store.accounts,
        payload.list as AdminRTAccount[],
        this.store.tombstones.accounts
      );
      this.store = { ...this.store, accounts: merged, lastSyncedAt: new Date().toISOString() };
      changed = true;
    } else if (mod === 'settings' && payload?.pengaturanKas) {
      const incomingMs = toMs(payload.updatedAt || payload.pengaturanKas?.updatedAt);
      const localMs = toMs(this.store.settings?.updatedAt);
      if (incomingMs >= localMs) {
        this.store = {
          ...this.store,
          settings: {
            pengaturanKas: {
              ...DEFAULT_PENGATURAN_KAS,
              ...payload.pengaturanKas,
              profilRT: {
                ...DEFAULT_PENGATURAN_KAS.profilRT!,
                ...(payload.pengaturanKas.profilRT || {}),
              },
            },
            tahunAktif: payload.tahunAktif || payload.pengaturanKas.tahunAktif || 2026,
            updatedAt: payload.updatedAt || new Date().toISOString(),
            updatedBy: payload.updatedBy,
          },
          lastSyncedAt: new Date().toISOString(),
        };
        changed = true;
      }
    } else if (mod === 'notifications' && Array.isArray(payload?.list)) {
      const merged = mergeNotificationsList(
        this.store.notifications,
        payload.list as AppNotification[]
      );
      this.store = { ...this.store, notifications: merged, lastSyncedAt: new Date().toISOString() };
      changed = true;
    } else if (mod === 'audit_logs' && Array.isArray(payload?.list)) {
      const merged = mergeAuditLogsList(
        this.store.audit_logs,
        payload.list as AuditLogEntry[]
      );
      this.store = { ...this.store, audit_logs: merged, lastSyncedAt: new Date().toISOString() };
      changed = true;
    }

    if (changed) {
      this.absorbStoreTimestamps(this.store);
      this.saveStoreToLocal();
      this.notifyStore();
      this.notifyStatus();
    }
  }

  private buildTopicPayload(mod: MqttModuleTopic): string {
    const now = this.nextSafeTimestampIso();
    const senderId = this.instanceId;
    switch (mod) {
      case 'warga':
        return JSON.stringify({ list: this.store.warga, updatedAt: now, senderId });
      case 'transactions':
        return JSON.stringify({ list: this.store.transactions, updatedAt: now, senderId });
      case 'bantuan':
        return JSON.stringify({ list: this.store.bantuan, updatedAt: now, senderId });
      case 'pengumuman':
        return JSON.stringify({ list: this.store.pengumuman, updatedAt: now, senderId });
      case 'dokumen':
        return JSON.stringify({ list: this.store.dokumen, updatedAt: now, senderId });
      case 'laporan':
        return JSON.stringify({ list: this.store.laporan, updatedAt: now, senderId });
      case 'accounts':
        return JSON.stringify({ list: this.store.accounts, updatedAt: now, senderId });
      case 'settings':
        return JSON.stringify({ ...this.store.settings, senderId });
      case 'notifications':
        return JSON.stringify({ list: this.store.notifications, updatedAt: now, senderId });
      case 'audit_logs':
        return JSON.stringify({ list: this.store.audit_logs, updatedAt: now, senderId });
      case 'tombstones':
        return JSON.stringify({ map: this.store.tombstones, updatedAt: now, senderId });
    }
  }

  private async publishSingleTopicToSlot(slot: BrokerSlot, mod: MqttModuleTopic): Promise<boolean> {
    if (!slot.client || !slot.client.connected) return false;
    const topic = `${MQTT_TOPIC_PREFIX}${mod}`;
    const payload = this.buildTopicPayload(mod);
    if (payload.length > MAX_SAFE_MQTT_PAYLOAD_BYTES) {
      console.warn(
        `Payload topik ${mod} (${Math.round(payload.length / 1024)} KB) melebihi batas aman broker publik MQTT.`
      );
      if (mod === 'dokumen') {
        // Trim oversized dataBase64 inside dokumen cloud sync fallback metadata if too huge
        const compactList = this.store.dokumen.map((d) =>
          d.dataBase64 && d.dataBase64.length > 180_000
            ? { ...d, dataBase64: '' }
            : d
        );
        const compactPayload = JSON.stringify({
          list: compactList,
          updatedAt: this.nextSafeTimestampIso(),
          senderId: this.instanceId,
        });
        if (compactPayload.length <= MAX_SAFE_MQTT_PAYLOAD_BYTES) {
          return this.rawPublishWithTimeout(slot, topic, compactPayload);
        }
      }
      return false;
    }
    return this.rawPublishWithTimeout(slot, topic, payload);
  }

  private rawPublishWithTimeout(
    slot: BrokerSlot,
    topic: string,
    payload: string
  ): Promise<boolean> {
    const client = slot.client;
    if (!client || !client.connected) return Promise.resolve(false);

    return new Promise<boolean>((resolve) => {
      let settled = false;
      const done = (ok: boolean, timedOut = false) => {
        if (settled) return;
        settled = true;
        clearTimeout(ackTimer);
        if (ok) {
          slot.lastActivityAt = Date.now();
        } else if (timedOut && slot.client === client) {
          // Half-open/stale socket detected on tablet -> reconnect cleanly
          this.scheduleSlotReconnect(
            slot,
            800,
            `Publish timeout ke ${slot.url}, menyambungkan ulang...`
          );
        }
        resolve(ok);
      };

      const ackTimer = setTimeout(() => {
        done(false, true);
      }, PUBLISH_ACK_TIMEOUT_MS);

      try {
        client.publish(topic, payload, { retain: true, qos: 1 }, (err) => {
          done(!err, false);
        });
      } catch {
        done(false, false);
      }
    });
  }

  private async publishTopicsToSlot(slot: BrokerSlot, topics: MqttModuleTopic[]): Promise<boolean> {
    if (!slot.client?.connected) return false;
    let allOk = true;
    for (const mod of topics) {
      const ok = await this.publishSingleTopicToSlot(slot, mod);
      if (ok) {
        slot.dirtyTopics.delete(mod);
      } else {
        allOk = false;
      }
    }
    return allOk;
  }

  private async flushSlotDirtyTopics(slot: BrokerSlot): Promise<boolean> {
    if (slot.dirtyTopics.size === 0 || !slot.client?.connected) return false;
    const topics = Array.from(slot.dirtyTopics);
    const ok = await this.publishTopicsToSlot(slot, topics);
    this.recomputeGlobalDirtyFromSlots();
    this.notifyStatus();
    return ok;
  }

  private recomputeGlobalDirtyFromSlots() {
    // A topic is globally pending ONLY if NO ready broker has received it yet,
    // OR if all brokers still have it dirty.
    const nextGlobal = new Set<MqttModuleTopic>();
    for (const mod of ALL_MODULE_TOPICS) {
      const ackedByAnySlot = this.slots.some((s) => s.connected && !s.dirtyTopics.has(mod));
      const dirtyAnywhere = this.slots.some((s) => s.dirtyTopics.has(mod));
      if (dirtyAnywhere && !ackedByAnySlot) {
        nextGlobal.add(mod);
      }
    }
    this.globalDirtyTopics = nextGlobal;
    this.saveDirtyToLocal();
  }

  public async publishTopics(topics: MqttModuleTopic[]): Promise<boolean> {
    const unique = Array.from(new Set(topics));
    if (unique.length === 0) return true;

    for (const t of unique) {
      this.globalDirtyTopics.add(t);
      for (const slot of this.slots) {
        slot.dirtyTopics.add(t);
      }
    }
    this.saveDirtyToLocal();

    const connectedSlots = this.slots.filter((s) => s.client?.connected);
    if (connectedSlots.length === 0) {
      // Trigger reconnect if browser reports online
      if (typeof navigator === 'undefined' || navigator.onLine !== false) {
        for (const slot of this.slots) {
          if (!slot.connecting && !slot.reconnectTimer) {
            this.connectSlot(slot);
          }
        }
      }
      this.notifyStatus();
      return false;
    }

    this.publishInFlightCount += 1;
    this.notifyStatus();

    try {
      const slotResults = await Promise.all(
        connectedSlots.map(async (slot) => {
          let allSlotOk = true;
          for (const mod of unique) {
            const ok = await this.publishSingleTopicToSlot(slot, mod);
            if (ok) {
              slot.dirtyTopics.delete(mod);
            } else {
              allSlotOk = false;
            }
          }
          return allSlotOk;
        })
      );

      // A topic is considered synced if at least one connected broker confirmed PUBACK for EVERY topic
      const syncedAtLeastOneBroker = unique.every((mod) =>
        this.slots.some((s) => s.connected && !s.dirtyTopics.has(mod))
      );

      this.recomputeGlobalDirtyFromSlots();
      if (syncedAtLeastOneBroker || slotResults.some(Boolean)) {
        this.store = { ...this.store, lastSyncedAt: new Date().toISOString() };
        this.saveStoreToLocal();
        this.lastError = null;
      }
      return syncedAtLeastOneBroker;
    } finally {
      this.publishInFlightCount = Math.max(0, this.publishInFlightCount - 1);
      this.notifyStatus();
    }
  }

  public async flushDirtyTopics(): Promise<boolean> {
    const unionDirty = new Set<MqttModuleTopic>(this.globalDirtyTopics);
    for (const slot of this.slots) {
      for (const t of slot.dirtyTopics) unionDirty.add(t);
    }
    if (unionDirty.size === 0) return true;
    return this.publishTopics(Array.from(unionDirty));
  }

  public async forceSyncNow(): Promise<boolean> {
    const connectedSlots = this.slots.filter((s) => s.client?.connected);
    if (connectedSlots.length === 0) {
      this.reconnectNow();
      return false;
    }

    // 1. Re-subscribe on all connected brokers to pull latest retained state
    await Promise.all(
      connectedSlots.map(
        (slot) =>
          new Promise<void>((resolve) => {
            try {
              slot.client?.subscribe(`${MQTT_TOPIC_PREFIX}#`, { qos: 1 }, () => {
                resolve();
              });
            } catch {
              resolve();
            }
          })
      )
    );

    // Give retained messages ~400ms to arrive and merge cleanly
    await new Promise((r) => setTimeout(r, 400));

    // Also wake any disconnected slot
    for (const slot of this.slots) {
      if (!slot.client?.connected && !slot.connecting) {
        this.connectSlot(slot);
      }
    }

    // 2. Push any dirty topics, plus all non-empty core modules so both brokers are healed
    const topicsToPush = new Set<MqttModuleTopic>(['accounts', 'settings']);
    for (const t of this.globalDirtyTopics) topicsToPush.add(t);
    for (const slot of this.slots) {
      for (const t of slot.dirtyTopics) topicsToPush.add(t);
    }
    if (this.store.warga.length > 0) topicsToPush.add('warga');
    if (this.store.transactions.length > 0) topicsToPush.add('transactions');
    if (this.store.bantuan.length > 0) topicsToPush.add('bantuan');
    if (this.store.pengumuman.length > 0) topicsToPush.add('pengumuman');
    if (this.store.laporan.length > 0) topicsToPush.add('laporan');
    if (this.store.notifications.length > 0) topicsToPush.add('notifications');
    if (Object.values(this.store.tombstones).some((arr) => arr.length > 0)) {
      topicsToPush.add('tombstones');
    }

    return this.publishTopics(Array.from(topicsToPush));
  }

  public async mutate(
    mutator: (draft: MqttDatabaseStore, nowIso: string) => MqttModuleTopic[],
    auditMeta?: {
      user?: AuthUser | null;
      action: string;
      entityType: string;
      entityId: string;
      rtScope?: string;
      summary: string;
      notification?: Omit<AppNotification, 'id' | 'createdAt' | 'rwId'>;
    }
  ): Promise<{ ok: boolean; synced: boolean; store: MqttDatabaseStore }> {
    const nowIso = this.nextSafeTimestampIso();
    const draft: MqttDatabaseStore = {
      ...this.store,
      warga: [...this.store.warga],
      transactions: [...this.store.transactions],
      bantuan: [...this.store.bantuan],
      pengumuman: [...this.store.pengumuman],
      dokumen: [...this.store.dokumen],
      laporan: [...this.store.laporan],
      accounts: [...this.store.accounts],
      settings: {
        ...this.store.settings,
        pengaturanKas: { ...this.store.settings.pengaturanKas },
      },
      notifications: [...this.store.notifications],
      audit_logs: [...this.store.audit_logs],
      tombstones: {
        warga: [...this.store.tombstones.warga],
        transactions: [...this.store.tombstones.transactions],
        bantuan: [...this.store.tombstones.bantuan],
        pengumuman: [...this.store.tombstones.pengumuman],
        dokumen: [...this.store.tombstones.dokumen],
        laporan: [...this.store.tombstones.laporan],
        accounts: [...this.store.tombstones.accounts],
      },
    };

    const touched = new Set<MqttModuleTopic>(mutator(draft, nowIso));

    if (auditMeta) {
      const actor = auditMeta.user;
      const actorRt = actor ? getUserNormalizedRT(actor) || 'ALL' : 'SYSTEM';
      const entry: AuditLogEntry = {
        id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        actorUsername: actor?.username || 'system',
        actorRole: actor?.role || 'system',
        actorRt,
        actorRw: '05',
        action: auditMeta.action,
        entityType: auditMeta.entityType,
        entityId: auditMeta.entityId,
        rtScope: auditMeta.rtScope,
        summary: scrubPII(auditMeta.summary),
        createdAt: nowIso,
      };
      draft.audit_logs = [entry, ...draft.audit_logs].slice(0, 200);
      touched.add('audit_logs');

      if (auditMeta.notification) {
        const notif: AppNotification = {
          id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          title: scrubPII(auditMeta.notification.title),
          body: scrubPII(auditMeta.notification.body),
          category: auditMeta.notification.category,
          entityType: auditMeta.notification.entityType,
          entityId: auditMeta.notification.entityId,
          rwId: '05',
          targetRts: auditMeta.notification.targetRts,
          targetRoles: auditMeta.notification.targetRoles,
          createdBy: auditMeta.notification.createdBy || actor?.username || 'system',
          createdAt: nowIso,
        };
        draft.notifications = [notif, ...draft.notifications].slice(0, 120);
        touched.add('notifications');
      }
    }

    this.store = draft;
    this.absorbStoreTimestamps(this.store);
    this.saveStoreToLocal();
    this.notifyStore();

    try {
      this.broadcastChannel?.postMessage({
        type: 'store_updated',
        senderId: this.instanceId,
      });
    } catch {
      // ignore broadcast errors
    }

    const synced = await this.publishTopics(Array.from(touched));
    return { ok: true, synced, store: this.store };
  }

  public addTombstone(
    draft: MqttDatabaseStore,
    key: keyof TombstonesMap,
    id: string,
    deletedAt: string,
    deletedBy?: string
  ) {
    draft.tombstones[key] = mergeTombstoneLists(draft.tombstones[key], [
      { id, deletedAt, deletedBy },
    ]);
  }
}

export const mqttSync = new MqttSyncEngine();

// ---------- Authentication against Synced Accounts & Warga ----------
export async function authenticateMqttUser(
  tabRole: 'server' | 'admin' | 'warga',
  username: string,
  secret: string
): Promise<{ ok: boolean; user?: AuthUser; message?: string }> {
  const cleanUser = String(username || '').trim();
  const cleanSecret = String(secret || '').trim();
  const store = mqttSync.getStore();
  const accounts = mergeAccountsWithSeeds(store.accounts, [], store.tombstones.accounts);

  if (tabRole === 'server' || tabRole === 'admin') {
    const matched = accounts.find(
      (acc) => acc.username.trim().toLowerCase() === cleanUser.toLowerCase()
    );

    // Also allow legacy RW05 super admin fallback if user still types RW05GLEMPANG
    if (!matched && tabRole === 'server' && cleanUser.toUpperCase() === 'RW05GLEMPANG' && cleanSecret === '123456') {
      const superAcc = accounts.find((a) => a.role === 'super_admin' || a.rtId === 'ALL') || DEFAULT_SEEDED_ACCOUNTS[0];
      const user: AuthUser = {
        role: 'server',
        username: superAcc.username,
        nama: superAcc.nama,
        rtScope: 'Semua RT',
        rtId: 'ALL',
      };
      saveAuthSession(user);
      return { ok: true, user };
    }

    if (!matched) {
      return {
        ok: false,
        message: `Username "${cleanUser}" tidak ditemukan. Akun awal: adminrw05 (PIN: 123456) atau adminrt01–adminrt08.`,
      };
    }

    if (matched.status === 'nonaktif') {
      return {
        ok: false,
        message: `Akun "${matched.username}" sedang dinonaktifkan oleh Super Admin RW 05.`,
      };
    }

    if (matched.passwordHash !== cleanSecret) {
      return {
        ok: false,
        message: 'PIN / Password salah. Periksa kembali kredensial Anda.',
      };
    }

    const isSuper = matched.role === 'super_admin' || matched.rt === 'ALL' || matched.rtId === 'ALL';
    if (tabRole === 'server' && !isSuper) {
      return {
        ok: false,
        message: `Akun "${matched.username}" adalah Admin RT ${matched.rt}. Gunakan tab Admin RT untuk masuk.`,
      };
    }

    const rtCode = isSuper ? 'ALL' : normalizeRTCode(matched.rt || matched.rtId) || '08';
    const user: AuthUser = {
      role: isSuper ? 'server' : 'admin',
      username: matched.username,
      nama: matched.nama,
      rtScope: isSuper ? 'Semua RT' : `RT ${rtCode} RW ${normalizeRWCode(matched.rw, '05')}`,
      rtId: isSuper ? 'ALL' : `RT${rtCode}`,
    };

    saveAuthSession(user);

    // Record login timestamp cleanly without blocking login UX
    void mqttSync.mutate((draft, nowIso) => {
      draft.accounts = draft.accounts.map((a) =>
        a.id === matched.id ? { ...a, terakhirLogin: nowIso, updatedAt: nowIso } : a
      );
      return ['accounts'];
    });

    return { ok: true, user };
  }

  // Warga login: Nama Kepala Keluarga / No. KK + 16-digit No. KK
  const matchedWarga = store.warga.find((w) => {
    const kkMatch = String(w.noKK || '').trim() === cleanSecret;
    if (!kkMatch) return false;
    const targetLower = cleanUser.toLowerCase();
    if (w.nama?.trim().toLowerCase() === targetLower) return true;
    if (String(w.noKK || '').trim() === cleanUser) return true;
    return (w.anggotaKeluarga || []).some(
      (ang) => ang.nama?.trim().toLowerCase() === targetLower
    );
  });

  if (!matchedWarga) {
    return {
      ok: false,
      message: 'Nama warga atau Nomor KK 16 digit tidak cocok dengan data yang tersinkronisasi.',
    };
  }

  const rtCode = getWargaRTCode(matchedWarga, '08');
  const rwCode = normalizeRWCode(matchedWarga.rw, '05');
  const user: AuthUser = {
    role: 'warga',
    username: matchedWarga.nama,
    nama: matchedWarga.nama,
    noKK: matchedWarga.noKK,
    wargaId: matchedWarga.id,
    rtScope: `RT ${rtCode} RW ${rwCode}`,
    rtId: `RT${rtCode}`,
  };
  saveAuthSession(user);
  return { ok: true, user };
}

export async function probeMqttConnection() {
  const status = mqttSync.getStatus();
  const isConnected = status.connectionState === 'connected';
  return {
    connected: isConnected || status.connectionState === 'syncing',
    databaseEngine: 'Cloud Broker MQTT WSS (EMQX / HiveMQ)',
    schemaReady: true,
    endpointUrl: status.brokerUrl || MQTT_BROKERS[0],
    message: isConnected
      ? `Terhubung & Tersinkron ke ${status.brokerUrl || MQTT_BROKERS[0]}`
      : status.connectionState === 'syncing'
      ? `Menyinkronkan ke ${status.brokerUrl || MQTT_BROKERS[0]}...`
      : status.error || 'Mode Offline (Cache & Antrean Lokal Aktif)',
  };
}
