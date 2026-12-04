import { useState } from "react";

/** 投了ボタン。押すと「投了する？ はい／やめる」で確かめてから onResign を呼ぶ */
export function ResignButton({ onResign }: { onResign: () => void }) {
  const [confirming, setConfirming] = useState(false);
  return (
    <div className="hand-resign">
      {confirming ? (
        <>
          <span>投了する？</span>
          <button className="btn btn-danger btn-small" onClick={() => { setConfirming(false); onResign(); }}>はい</button>
          <button className="btn btn-quiet btn-small" onClick={() => setConfirming(false)}>やめる</button>
        </>
      ) : (
        <button className="btn-text" onClick={() => setConfirming(true)}>投了</button>
      )}
    </div>
  );
}
