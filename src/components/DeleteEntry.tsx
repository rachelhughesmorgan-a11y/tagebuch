"use client";

import MoreMenu from "./MoreMenu";
import { deleteEntry } from "@/lib/db";
import { clearBackup } from "@/lib/localStore";
import { announceEntriesChanged } from "@/lib/events";

/** The entry's ⋯ menu, with "Eintrag löschen" (asks once first). */
export default function DeleteEntry({ id, date, onDeleted }: { id: string; date: string; onDeleted: () => void }) {
  return (
    <MoreMenu
      label="Mehr zu diesem Eintrag"
      actions={[
        {
          label: "Eintrag löschen",
          ask: "Den ganzen Eintrag mit Fotos und Korrekturen für immer löschen?",
          run: async () => {
            await deleteEntry(id);
            clearBackup(date);
            announceEntriesChanged();
            onDeleted();
          },
        },
      ]}
    />
  );
}
