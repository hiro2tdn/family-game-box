/**
 * iPhone などは、傾きセンサーを使う前に許可が要る（ボタンを押したときにしか聞けない）。
 * ゲーム選択の「準備OK」を押したとき（GameModule の prepare）と、ゲーム中の「センサーをオン」で聞く
 */
export async function askSensor(): Promise<boolean> {
  const D = (globalThis as { DeviceOrientationEvent?: { requestPermission?: () => Promise<string> } }).DeviceOrientationEvent;
  if (!D) return false;
  if (typeof D.requestPermission !== "function") return true;
  try {
    return (await D.requestPermission()) === "granted";
  } catch {
    return false;
  }
}
