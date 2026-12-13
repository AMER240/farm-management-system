"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form-fields";
import { todayUtc } from "@/lib/format";
import { getRangeError, lastDays, type DateRange } from "@/lib/report-range";

const PRESETS = [7, 30, 90, 365];

interface RangeFilterProps {
  value: DateRange;
  /** Called with valid ranges only; an invalid one stays in the inputs with its reason. */
  onChange: (range: DateRange) => void;
}

export function RangeFilter({ value, onChange }: RangeFilterProps) {
  const [draft, setDraft] = useState(value);
  const error = getRangeError(draft);

  function update(range: DateRange) {
    setDraft(range);
    if (!getRangeError(range)) onChange(range);
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end gap-3">
        <div role="group" aria-label="Hazır dönemler" className="flex flex-wrap gap-2">
          {PRESETS.map((days) => {
            const range = lastDays(days, todayUtc());
            const isSelected = draft.from === range.from && draft.to === range.to;
            return (
              <Button
                key={days}
                variant={isSelected ? "primary" : "secondary"}
                aria-pressed={isSelected}
                onClick={() => update(range)}
              >
                Son {days} gün
              </Button>
            );
          })}
        </div>
        <Input
          label="Başlangıç"
          type="date"
          value={draft.from}
          onChange={(event) => update({ ...draft, from: event.target.value })}
        />
        <Input
          label="Bitiş"
          type="date"
          value={draft.to}
          onChange={(event) => update({ ...draft, to: event.target.value })}
        />
      </div>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
