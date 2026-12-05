import { useState } from "react";

/** 降参ボタン。押すと「降参する？ はい／やめる」で確かめてから onResign を呼ぶ */
export function ResignButton({ onResign }: { onResign: () => void }) {
  const [confirming, setConfirming] = useState(false);
  return (
    <div className="hand-resign">
      {confirming ? (
        <>
          <span>降参する？</span>
          <button className="btn btn-danger btn-small" onClick={() => { setConfirming(false); onResign(); }}>はい</button>
          <button className="btn btn-quiet btn-small" onClick={() => setConfirming(false)}>やめる</button>
        </>
      ) : (
        <button className="btn-text" onClick={() => setConfirming(true)}>降参</button>
      )}
    </div>
  );
}
