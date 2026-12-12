export interface SyncStatus {
  enabled: boolean;
  configured: boolean;
  pendingCount: number;
  pendingDependencyCount: number;
  lastSuccessUtc?: string;
  lastErrorCode?: string;
  folderDisplayPath?: string;
  manualSyncAvailable: boolean;
  devices: Array<{ deviceId: string; displayName: string; status: 'active'|'retired'; isLocal: boolean }>;
}

type TauriWindow = Window & {
  __TAURI__?: { core?: { invoke<T>(command: string, args?: unknown): Promise<T> } };
};

function invoke<T>(command: string, args?: unknown): Promise<T> {
  const native = (window as TauriWindow).__TAURI__?.core?.invoke<T>;
  if (!native) return Promise.reject(new Error('Đồng bộ chỉ khả dụng trong ứng dụng desktop'));
  return native(command, args);
}

export function isNativeSync(): boolean {
  return Boolean((window as TauriWindow).__TAURI__?.core?.invoke);
}

export function getSyncStatus(): Promise<SyncStatus> { return invoke('get_sync_status'); }
export function pickSyncFolder(): Promise<string | null> { return invoke('pick_sync_folder'); }
export function configureSync(folderPath: string, recoveryPassphrase: string): Promise<SyncStatus> {
  return invoke('configure_sync', { input: { folderPath, recoveryPassphrase } });
}
export function importSyncRecovery(packageJson: string, recoveryPassphrase: string): Promise<void> {
  return invoke('import_sync_recovery', { input: { packageJson, recoveryPassphrase } });
}
export function runSyncNow(): Promise<SyncStatus> { return invoke('run_sync_now'); }
export function retireSyncDevice(deviceId: string): Promise<void> {
  return invoke('retire_sync_device', { deviceId });
}
export function disableSync(deleteLocalKey: boolean): Promise<SyncStatus> {
  return invoke('disable_sync', { deleteLocalKey });
}
