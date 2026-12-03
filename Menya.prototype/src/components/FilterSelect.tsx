import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../app/components/ui/select";

// Radix dropdown used for table filters (My Students, Curriculum, and the Program tables). "" means
// "all", shown with allLabel.
export default function FilterSelect({ label, value, onChange, allLabel, options }: {
  label: string; value: string; onChange: (value: string) => void; allLabel: string;
  options: { value: string; label: string }[];
}) {
  return (
    <Select value={value || "all"} onValueChange={(v) => onChange(v === "all" ? "" : v)}>
      <SelectTrigger aria-label={label}
        className="w-auto min-w-[9rem] h-auto py-2 pl-3 pr-3 bg-background dark:bg-background border-border rounded-lg text-sm text-foreground focus-visible:ring-2 focus-visible:ring-primary/25 focus-visible:border-border cursor-pointer">
        <SelectValue />
      </SelectTrigger>
      <SelectContent className="rounded-lg">
        <SelectItem value="all" className="focus:bg-muted focus:text-foreground">{allLabel}</SelectItem>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value} className="focus:bg-muted focus:text-foreground">{o.label}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

