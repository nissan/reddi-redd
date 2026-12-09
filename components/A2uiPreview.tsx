"use client";
import { useEffect, useState } from "react";
import { A2uiSurface } from "@a2ui/react";
import { MessageProcessor } from "@a2ui/web_core";
import { basicCatalog } from "@a2ui/web_core/catalogs/basic/v1";

/** Draw A2UI 1.0 messages with the official React renderer and the basic catalog, as an outside host would. */
export function A2uiPreview({ messages }: { messages: Array<Record<string, unknown>> }) {
  const [processor] = useState(() => new MessageProcessor([basicCatalog]));
  const [surfaces, setSurfaces] = useState<ReturnType<typeof list>>([]);
  const list = () => Array.from(processor.model.surfacesMap.values());
  useEffect(() => {
    if (!list().length) processor.processMessages(messages as never);
    setSurfaces(list());
    const sub = processor.onSurfaceCreated(() => setSurfaces(list()));
    return () => sub.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [processor]);
  return (
    <div className="a2ui-host">
      {surfaces.map((s) => (
        <A2uiSurface key={s.id} surface={s} />
      ))}
    </div>
  );
}
