import { SchedulePicker } from "@/components/SchedulePicker";
import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { adminCreatePromo, adminListPromos, adminSetPromoActive } from "@/lib/api/promo.functions";
import { describePromo, type Promo, type PromoKind, type PromoPlan } from "@/lib/promo";

const KINDS: { key: PromoKind; label: string; unit: string }[] = [
  { key: "percent", label: "Yüzde indirim", unit: "İndirim (%)" },
  { key: "price", label: "Özel fiyat", unit: "Fiyat (USD)" },
  { key: "trial_days", label: "Deneme", unit: "Gün sayısı" },
  { key: "free_months", label: "Ücretsiz kullanım", unit: "Ay sayısı" },
  { key: "credits", label: "Kredi hediyesi", unit: "Kredi miktarı" },
];
const EMPTY = { name: "", code: "", value: "", limit: "", starts: "", ends: "" };

function status(p: Promo) {
  if (!p.active) return "Duraklatıldı";
  if (p.ends_at && new Date(p.ends_at) <= new Date()) return "Süresi doldu";
  if (p.max_redemptions && p.redeemed_count >= p.max_redemptions) return "Limit doldu";
  if (new Date(p.starts_at) > new Date()) return "Planlandı";
  return "Yayında";
}
const date = (v: string) =>
  new Date(v).toLocaleString("tr-TR", { dateStyle: "medium", timeStyle: "short" });

export function PromotionsPanel() {
  const list = useServerFn(adminListPromos);
  const create = useServerFn(adminCreatePromo);
  const setActive = useServerFn(adminSetPromoActive);
  const promos = useQuery({ queryKey: ["admin-promos"], queryFn: () => list() });
  const [kind, setKind] = useState<PromoKind>("percent");
  const [plan, setPlan] = useState<PromoPlan>("any");
  const [f, setF] = useState(EMPTY);
  const discount = kind === "percent" || kind === "price";
  const effectivePlan: PromoPlan = !discount
    ? "any"
    : kind === "price" && plan === "any"
      ? "monthly"
      : plan;
  const value = Number(f.value);

  const save = useMutation({
    mutationFn: () =>
      create({
        data: {
          name: f.name,
          code: f.code,
          kind,
          plan: effectivePlan,
          value,
          max_redemptions: f.limit ? Number(f.limit) : null,
          starts_at: (f.starts ? new Date(f.starts) : new Date()).toISOString(),
          ends_at: f.ends ? new Date(f.ends).toISOString() : null,
        },
      }),
    onSuccess: () => {
      toast.success("Promosyon oluşturuldu");
      setF(EMPTY);
      void promos.refetch();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const toggle = useMutation({
    mutationFn: (p: Promo) => setActive({ data: { id: p.id, active: !p.active } }),
    onSuccess: () => void promos.refetch(),
    onError: (e: Error) => toast.error(e.message),
  });

  const field = (key: keyof typeof EMPTY, label: string, type = "text", placeholder = "") => (
    <label className="block text-xs text-muted-foreground">
      {label}
      <Input
        type={type}
        value={f[key]}
        placeholder={placeholder}
        className="mt-1 bg-background"
        min={type === "number" ? 0 : undefined}
        onChange={(e) =>
          setF({
            ...f,
            [key]:
              key === "code"
                ? e.target.value
                    .toUpperCase()
                    .replace(/[^A-Z0-9_-]/g, "")
                    .slice(0, 24)
                : e.target.value,
          })
        }
      />
    </label>
  );
  const chip = (on: boolean) =>
    `rounded-full border px-3 py-1.5 text-xs ${on ? "border-accent bg-accent/10 text-foreground" : "border-border text-muted-foreground"}`;

  return (
    <div className="space-y-6">
      <form
        className="space-y-4 rounded-2xl border border-border bg-card p-5"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <h2 className="text-base font-semibold">Yeni promosyon</h2>
        <div className="flex flex-wrap gap-2">
          {KINDS.map((k) => (
            <button
              type="button"
              key={k.key}
              aria-pressed={kind === k.key}
              className={chip(kind === k.key)}
              onClick={() => {
                setKind(k.key);
                setF({ ...f, value: "" });
              }}
            >
              {k.label}
            </button>
          ))}
        </div>
        {discount && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            Abonelik:
            {(["any", "monthly", "yearly"] as const)
              .filter((p) => kind !== "price" || p !== "any")
              .map((p) => (
                <button
                  type="button"
                  key={p}
                  aria-pressed={effectivePlan === p}
                  className={chip(effectivePlan === p)}
                  onClick={() => setPlan(p)}
                >
                  {p === "any" ? "Tümü" : p === "monthly" ? "Aylık" : "Yıllık"}
                </button>
              ))}
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          {field("name", "Promosyon adı", "text", "Yılbaşı kampanyası")}
          {field("code", "Kod", "text", "YENIYIL27")}
          {field("value", KINDS.find((k) => k.key === kind)!.unit, "number")}
          {field("limit", "Kişi limiti (boş = sınırsız)", "number", "10")}
          {(
            [
              ["starts", "Başlangıç (boş = şimdi)"],
              ["ends", "Bitiş (boş = süresiz)"],
            ] as const
          ).map(([key, label]) => (
            <div key={key} className="space-y-1 text-xs text-muted-foreground">
              {label}
              <SchedulePicker
                label={label}
                clearable
                value={f[key]}
                onChange={(next) => setF((current) => ({ ...current, [key]: next }))}
              />
            </div>
          ))}
        </div>
        <p className="rounded-xl border border-dashed border-border p-3 text-sm" aria-live="polite">
          {value > 0
            ? `${f.code || "KOD"}: ${describePromo({ kind, value, plan: effectivePlan })}. ${f.limit ? `İlk ${f.limit} kişi` : "Sınırsız kişi"}, kişi başı bir kez.`
            : "Değer girince kullanıcının ne alacağı burada görünür."}
          {discount && (
            <span className="mt-1 block text-xs text-muted-foreground">
              Ödeme henüz bağlı değil: indirim hesaba ayrılır, tahsilat yapılmaz.
            </span>
          )}
        </p>
        <Button
          type="submit"
          disabled={save.isPending || !f.name || !f.code || !(value > 0)}
          className="rounded-full"
        >
          {save.isPending ? "Oluşturuluyor…" : "Promosyon oluştur"}
        </Button>
      </form>

      <section className="space-y-2">
        {promos.isLoading && <p className="text-sm text-muted-foreground">Yükleniyor…</p>}
        {promos.isError && <p className="text-sm text-destructive">{promos.error.message}</p>}
        {promos.data?.length === 0 && (
          <p className="text-sm text-muted-foreground">
            Henüz promosyon yok. İlk kodunu yukarıdan oluştur.
          </p>
        )}
        {promos.data?.map((p) => (
          <article key={p.id} className="rounded-2xl border border-border bg-card p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold">{p.name}</h3>
                <button
                  type="button"
                  className="font-mono text-sm text-accent"
                  onClick={() =>
                    void navigator.clipboard
                      .writeText(p.code)
                      .then(() => toast.success("Kod kopyalandı"))
                  }
                >
                  {p.code}
                </button>
              </div>
              <span className="shrink-0 text-xs text-muted-foreground">{status(p)}</span>
            </div>
            <p className="mt-1 text-sm">{describePromo(p)}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {p.redeemed_count} / {p.max_redemptions ?? "∞"} kullanım. {date(p.starts_at)} –{" "}
              {p.ends_at ? date(p.ends_at) : "süresiz"}
            </p>
            {p.max_redemptions && (
              <progress
                className="mt-2 h-1 w-full"
                value={p.redeemed_count}
                max={p.max_redemptions}
              />
            )}
            <Button
              variant="secondary"
              size="sm"
              className="mt-2 rounded-full"
              disabled={toggle.isPending}
              onClick={() => toggle.mutate(p)}
            >
              {p.active ? "Duraklat" : "Devam ettir"}
            </Button>
          </article>
        ))}
      </section>
    </div>
  );
}
