import { EMPTY_PROFILE, type CvInput, type CvRecord, type Profile } from "../../src/cv/schema";
import type { Settings } from "../../src/shared/api";
import type { Photo, Store } from "../../src/server/types";

type Data = { profile: Profile; cvs: CvRecord[]; photos: Photo[]; settings: Settings };

const notUsed = async (): Promise<never> => {
  throw new Error("Kho giả chưa có chức năng này");
};

/** Kho dữ liệu trong bộ nhớ, đủ cho việc xuất trang tĩnh. */
export function fakeStore(initial: Partial<Data> = {}): Store {
  const data: Data = {
    profile: EMPTY_PROFILE,
    cvs: [],
    photos: [],
    settings: { defaultCvId: null, publicBaseUrl: "" },
    ...initial,
  };
  return {
    listCvs: async () => data.cvs,
    getCv: async (id) => data.cvs.find((cv) => cv.id === id) ?? null,
    getCvBySlug: async (slug) => data.cvs.find((cv) => cv.slug === slug && cv.deletedAt === null) ?? null,
    getProfile: async () => data.profile,
    getPhoto: async (id) => data.photos.find((photo) => photo.id === id) ?? null,
    getSettings: async () => data.settings,
    checkSession: async () => false,
    close: async () => {},
    createCv: notUsed,
    updateCv: notUsed,
    saveProfile: notUsed,
    savePhoto: notUsed,
    saveSettings: notUsed,
    exportBackup: notUsed,
    hasPassword: notUsed,
    setPassword: notUsed,
    verifyPassword: notUsed,
    duplicateCv: notUsed,
    trashCv: notUsed,
    restoreCv: notUsed,
    deleteCvForever: notUsed,
    listVersions: notUsed,
    getVersion: notUsed,
    restoreBackup: notUsed,
    createSession: notUsed,
    endSession: notUsed,
  };
}

export function record(input: CvInput, extra: Partial<CvRecord> = {}): CvRecord {
  return { ...input, id: input.slug, version: 1, createdAt: 0, updatedAt: 1_767_000_000_000, deletedAt: null, ...extra };
}
