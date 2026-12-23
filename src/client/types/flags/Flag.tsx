import { useState } from "preact/hooks";
import { flagUrl } from "./images.ts";
import "./flag.css";

/**
 * A country's flag in a 4:3 tile, a plain one until the picture is there.
 * Always an <img>, never inline markup. It has no name here: whoever shows it
 * says what a screen reader may hear.
 */
export function Flag({ code }: { code: string }) {
  const [ready, setReady] = useState("");
  return (
    <span class="flag-tile">
      <img
        key={code}
        ref={(img) => {
          if (img?.complete && img.naturalWidth > 0) setReady(code);
        }}
        src={flagUrl(code)}
        alt=""
        decoding="sync"
        draggable={false}
        data-ready={ready === code ? "" : undefined}
        onLoad={() => setReady(code)}
      />
    </span>
  );
}
