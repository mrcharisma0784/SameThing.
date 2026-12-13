import { useEffect, useState, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Brand } from "@/components/Brand";
import { completeOnboarding } from "@/lib/api/things.functions";
import { cancelSignup, saveDemographics } from "@/lib/api/me.functions";
import { getParentalConsent, requestParentalConsent } from "@/lib/api/parental.functions";
import { BirthDatePicker } from "@/components/BirthDatePicker";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { DEFAULT_AVATAR } from "@/lib/avatars";
import { effectivePlan } from "@/lib/premium";
import { ProfilePhotoPicker, type PreparedProfilePhoto } from "@/components/ProfilePhotoPicker";
import { uploadMyProfilePhoto } from "@/lib/api/me.functions";
import { ProfileGlyph } from "@/components/ProfileGlyph";
import { ageFromBirthDate, MAX_AGE, MIN_AGE } from "@/lib/age";
import { USERNAME_REGEX, sanitizeUsernameInput } from "@/lib/username";

const GENDERS = ["woman", "man"];
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
/** Wraps a screen and ensures the user has completed onboarding and demographics. */
export function OnboardingGate({ children }: { children: ReactNode }) {
  const { user, profile, refreshProfile } = useAuth();
  const onboard = useServerFn(completeOnboarding);
  const saveDemo = useServerFn(saveDemographics);
  const uploadPhoto = useServerFn(uploadMyProfilePhoto);
  const [queuedPhoto, setQueuedPhoto] = useState<PreparedProfilePhoto | null>(null);
  const [step, setStep] = useState(0);
  const [username, setUsername] = useState("");
  const [emoji, setEmoji] = useState(DEFAULT_AVATAR);
  const [language, setLanguage] = useState<"en" | "tr">("en");
  const [gender, setGender] = useState<string>("");
  const [birthDay, setBirthDay] = useState("");
  const [birthMonth, setBirthMonth] = useState("");
  const [birthYear, setBirthYear] = useState("");
  const [saving, setSaving] = useState(false);
  const [parentEmail, setParentEmail] = useState("");
  const getConsent = useServerFn(getParentalConsent);
  const askConsent = useServerFn(requestParentalConsent);
  const cancel = useServerFn(cancelSignup);

  const thisYear = new Date().getFullYear();
  const birthYears = Array.from({ length: MAX_AGE + 1 }, (_, i) => thisYear - i);
  const daysInMonth =
    birthMonth && birthYear
      ? new Date(Number(birthYear), Number(birthMonth), 0).getDate()
      : birthMonth
        ? new Date(2000, Number(birthMonth), 0).getDate()
        : 31;
  useEffect(() => {
    if (birthDay && Number(birthDay) > daysInMonth) setBirthDay("");
  }, [birthDay, daysInMonth]);

  const needsOnboarding = !!user && !!profile && !profile.onboarded_at;
  const needsDemographics =
    !!user && !!profile && !!profile.onboarded_at && !profile.demographics_completed_at;
  const savedAge = Number(profile?.age_range);
  const isUnder15 = !!user && !!profile?.age_range && savedAge >= 0 && savedAge < MIN_AGE;
  const consent = useQuery({
    queryKey: ["parental-consent", user?.id],
    queryFn: () => getConsent(),
    enabled: isUnder15,
    // The parent answers on another device, so check again while waiting.
    refetchInterval: (q) => (q.state.data?.status === "approved" ? false : 10_000),
  });
  const approved = consent.data?.status === "approved";
  // An established, approved account must not flash this screen while the check loads.
  const needsUnder15 =
    isUnder15 && !approved && !(consent.isPending && !!profile?.demographics_completed_at);
  const open = needsOnboarding || needsDemographics || needsUnder15;

  useEffect(() => {
    if (profile && !profile.onboarded_at) {
      setUsername(profile.username || "");
      setEmoji(profile.emoji || DEFAULT_AVATAR);
      setLanguage((profile.language as "en" | "tr") || "en");
      setStep(0);
    } else if (needsUnder15) {
      setStep(4);
    } else if (profile && !profile.demographics_completed_at) {
      setStep(3);
    }
  }, [profile, needsUnder15]);

  useEffect(() => {
    if (approved && profile && !profile.demographics_completed_at) void refreshProfile();
  }, [approved, profile, refreshProfile]);

  const sendConsent = async () => {
    setSaving(true);
    try {
      const res = await askConsent({
        data: { parent_email: parentEmail, gender: gender || profile?.gender || "unspecified" },
      });
      if (res.error) toast.error(res.error);
      else {
        toast.success("Approval email sent.");
        await consent.refetch();
      }
    } catch {
      toast.error("Check the email address and try again.");
    } finally {
      setSaving(false);
    }
  };

  const cancelRegistration = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const res = await cancel();
      if (res.error) {
        toast.error(res.error);
        setSaving(false);
        return;
      }
      await supabase.auth.signOut({ scope: "local" });
      window.location.assign("/");
    } catch {
      toast.error("Could not cancel registration.");
      setSaving(false);
    }
  };

  const submitOnboarding = async () => {
    setSaving(true);
    const res = await onboard({ data: { username: username.toLowerCase(), emoji, language } });
    setSaving(false);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    if (queuedPhoto) {
      try {
        const photoRes = await uploadPhoto({ data: queuedPhoto });
        if (!photoRes.ok)
          toast.error(`Your account was created, but the photo was not saved: ${photoRes.error}`);
        else toast.success("Profile photo saved.");
      } catch {
        toast.error("Your account was created, but the photo could not be uploaded.");
      }
      setQueuedPhoto(null);
    }
    await refreshProfile();
    setStep(3);
  };

  const submitDemographics = async () => {
    if (!gender) {
      toast.error("Please select a gender.");
      return;
    }
    const birthDate = `${birthYear}-${birthMonth.padStart(2, "0")}-${birthDay.padStart(2, "0")}`;
    const n = ageFromBirthDate(birthDate);
    if (n === null || n < 0 || n > MAX_AGE) {
      toast.error("Please enter a valid date of birth.");
      return;
    }
    setSaving(true);
    const res = await saveDemo({ data: { gender, birth_date: birthDate } });
    setSaving(false);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    await refreshProfile();
    if (n >= MIN_AGE) toast.success("Welcome.");
  };

  return (
    <>
      {children}
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!next) void cancelRegistration();
        }}
      >
        <DialogContent
          className="max-h-[92dvh] max-w-sm overflow-y-auto border-border bg-card"
          onPointerDownOutside={(e) => e.preventDefault()}
          onEscapeKeyDown={(e) => e.preventDefault()}
        >
          {step === 4 && needsUnder15 && (
            <div className="space-y-4 text-center">
              <p className="font-serif text-2xl italic text-foreground">
                {consent.data?.status === "denied"
                  ? "Not approved."
                  : consent.data?.status === "review"
                    ? "Almost there."
                    : "Ask a parent."}
              </p>
              {consent.isPending ? (
                <p className="text-sm text-muted-foreground">Checking…</p>
              ) : consent.data?.status === "denied" ? (
                <p className="text-sm text-muted-foreground">
                  A parent or guardian declined this request.
                </p>
              ) : consent.data?.status === "review" ? (
                <p className="text-sm text-muted-foreground">
                  Your parent sent their ID photo. We are checking it, and this screen will update
                  on its own.
                </p>
              ) : (
                <>
                  <p className="text-sm text-muted-foreground">
                    {consent.data
                      ? `We emailed ${consent.data.parent_email}. This screen updates after they approve. You can also send a new link.`
                      : "Because you are under 15, a parent or guardian needs to approve your account. Enter their email and we will send them a link."}
                  </p>
                  <Input
                    type="email"
                    inputMode="email"
                    aria-label="Parent or guardian email"
                    placeholder="Parent or guardian email"
                    value={parentEmail}
                    onChange={(e) => setParentEmail(e.target.value)}
                    className="bg-background"
                  />
                  <Button
                    onClick={sendConsent}
                    disabled={saving || !parentEmail.includes("@")}
                    className="w-full rounded-full bg-accent text-accent-foreground hover:bg-accent/90"
                  >
                    {consent.data ? "Send again" : "Send approval email"}
                  </Button>
                </>
              )}
              <Button
                variant="ghost"
                onClick={() => void supabase.auth.signOut()}
                className="w-full rounded-full"
              >
                Sign out and wait
              </Button>
            </div>
          )}
          {step === 0 && needsOnboarding && (
            <div className="space-y-4 text-center">
              <Brand size="lg" />
              <p className="font-serif text-2xl italic text-foreground">
                You're never the only one.
              </p>
              <p className="text-sm text-muted-foreground">
                Drop a thing. Vote Same or Nah. Watch the world quietly agree with you.
              </p>
              <Button
                onClick={() => setStep(1)}
                className="w-full rounded-full bg-accent text-accent-foreground hover:bg-accent/90"
              >
                Show me how
              </Button>
            </div>
          )}
          {step === 1 && needsOnboarding && (
            <div className="space-y-4 text-center">
              <p className="font-serif text-2xl italic text-foreground">Same or Nah?</p>
              <p className="text-sm text-muted-foreground">
                Every Thing gets a <span className="text-[color:var(--same)]">Same</span> /{" "}
                <span className="text-foreground">Nah</span> vote. The Similarity Score tells you
                how many people felt it too. If no one ever does, you earn a{" "}
                <span className="text-[color:var(--rare)]">Rare Thing</span>.
              </p>
              <Button
                onClick={() => setStep(2)}
                className="w-full rounded-full bg-accent text-accent-foreground hover:bg-accent/90"
              >
                Last step
              </Button>
            </div>
          )}
          {step === 2 && needsOnboarding && (
            <div className="space-y-4">
              <p className="font-serif text-2xl italic text-foreground">Pick your mark.</p>
              <div>
                <Label className="text-xs uppercase tracking-widest text-muted-foreground">
                  Username
                </Label>
                <Input
                  value={username}
                  onChange={(e) => setUsername(sanitizeUsernameInput(e.target.value))}
                  maxLength={24}
                  className="mt-1 bg-background"
                />
              </div>
              <div>
                <Label className="text-xs uppercase tracking-widest text-muted-foreground">
                  Optional profile photo
                </Label>
                <div className="mt-2">
                  <ProfilePhotoPicker
                    premium={effectivePlan(profile) === "premium"}
                    onPrepared={setQueuedPhoto}
                  />
                </div>
                {queuedPhoto && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Photo selected; it will upload after your profile is saved.
                  </p>
                )}
              </div>
              <div>
                <Label className="text-xs uppercase tracking-widest text-muted-foreground">
                  Language
                </Label>
                <div className="mt-2 flex gap-2">
                  {(["en", "tr"] as const).map((l) => (
                    <button
                      key={l}
                      onClick={() => setLanguage(l)}
                      className={`flex-1 rounded-full border px-3 py-2 text-xs uppercase tracking-widest ${language === l ? "border-accent bg-accent text-accent-foreground" : "border-border text-muted-foreground"}`}
                    >
                      {l === "en" ? "English" : "Türkçe"}
                    </button>
                  ))}
                </div>
              </div>
              <Button
                onClick={submitOnboarding}
                disabled={saving || !USERNAME_REGEX.test(username)}
                className="w-full rounded-full bg-accent text-accent-foreground hover:bg-accent/90"
              >
                {saving ? "Saving…" : "Continue"}
              </Button>
            </div>
          )}
          {step === 3 && (
            <div className="space-y-4">
              <p className="font-serif text-2xl italic text-foreground">A little about you.</p>
              <p className="text-xs text-muted-foreground">
                Kept private. Never shown on your profile. Used only as anonymised stats for
                research partners.
              </p>
              <div>
                <Label className="text-xs uppercase tracking-widest text-muted-foreground">
                  Gender
                </Label>
                <div className="mt-2 flex gap-2">
                  {GENDERS.map((g) => (
                    <button
                      key={g}
                      onClick={() => setGender(g)}
                      className={`flex-1 rounded-full border px-3 py-2 text-xs capitalize ${gender === g ? "border-accent bg-accent text-accent-foreground" : "border-border text-muted-foreground"}`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <Label className="text-xs uppercase tracking-widest text-muted-foreground">
                  Date of birth
                </Label>
                <BirthDatePicker
                  day={birthDay}
                  month={birthMonth}
                  year={birthYear}
                  daysInMonth={daysInMonth}
                  years={birthYears}
                  months={MONTHS}
                  onDay={setBirthDay}
                  onMonth={setBirthMonth}
                  onYear={setBirthYear}
                />
                <p className="mt-1 text-[11px] text-muted-foreground">
                  The general minimum age is 15. If you are younger, a parent or guardian must
                  approve your account. Higher local age requirements still apply.
                </p>
              </div>
              <Button
                onClick={submitDemographics}
                disabled={saving || !gender || !birthDay || !birthMonth || !birthYear}
                className="w-full rounded-full bg-accent text-accent-foreground hover:bg-accent/90"
              >
                {saving ? "Saving…" : "Enter SameThing."}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
