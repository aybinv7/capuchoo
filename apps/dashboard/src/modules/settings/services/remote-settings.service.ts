import { http } from "@/shared/api/http";
import type {
  NewSetting,
  RemoteSetting,
  RemoteSettingsList,
  SettingChangeEntry,
  SettingEdit,
  SettingRemoval,
  SettingValueChange,
} from "../types/remote-settings.types";

const root = (appId: string) => `/apps/${appId}/settings`;
const one = (appId: string, key: string) => `${root(appId)}/${encodeURIComponent(key)}`;

export const fetchSettings = (appId: string, signal?: AbortSignal) =>
  http.get<RemoteSettingsList>(root(appId), undefined, signal);
export const fetchSettingHistory = (appId: string, key: string, signal?: AbortSignal) =>
  http.get<SettingChangeEntry[]>(`${one(appId, key)}/history`, undefined, signal);
export const createSetting = (appId: string, setting: NewSetting) =>
  http.post<RemoteSetting>(root(appId), setting);
export const editSetting = (appId: string, { key, ...edit }: SettingEdit) =>
  http.patch<RemoteSetting>(one(appId, key), edit);
export const changeSettingValue = (appId: string, { key, ...change }: SettingValueChange) =>
  http.put<RemoteSetting>(`${one(appId, key)}/value`, change);
export const deleteSetting = (appId: string, { key, revision, confirm }: SettingRemoval) =>
  http.delete(one(appId, key), { revision, confirm });
