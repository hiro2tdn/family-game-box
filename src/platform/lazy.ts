/**
 * 画面の一部をあとから読み込む（最初に読むファイルを小さくして、トップを早く出すため）。
 *
 * 新しい版を公開すると、前の版のファイルは消える。前の版の画面を開いたままだと、あとから読むファイルが
 * 見つからずに失敗するので、そのときは1回だけページを読み込み直して新しい版にする（何度もくり返さない）。
 */
const RELOADED_KEY = "kazoku-game-box:reloaded";

export function loadOrReload<T>(load: () => Promise<T>): Promise<T> {
  return load().then(
    (mod) => {
      try {
        sessionStorage.removeItem(RELOADED_KEY);
      } catch {
        /* 保存できなくてもよい */
      }
      return mod;
    },
    (error: unknown) => {
      let reloaded = true;
      try {
        reloaded = sessionStorage.getItem(RELOADED_KEY) !== null;
        if (!reloaded) sessionStorage.setItem(RELOADED_KEY, "1");
      } catch {
        /* 保存できないときは、くり返しにならないよう読み込み直さない */
      }
      if (reloaded) throw error;
      location.reload();
      // 読み込み直すまでの間は、何も出さずに待つ
      return new Promise<T>(() => {});
    },
  );
}
