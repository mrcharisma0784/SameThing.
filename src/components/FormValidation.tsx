import { useEffect } from "react";
import { toast } from "sonner";

type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

function messageFor(field: Field) {
  const v = field.validity;
  if (v.valueMissing) return "This field is required.";
  if (v.typeMismatch && field.type === "email") return "Enter a valid email address.";
  if (v.typeMismatch) return "Enter a valid value.";
  if (v.tooShort) return `Use at least ${(field as HTMLInputElement).minLength} characters.`;
  return field.validationMessage;
}

/** Replaces the browser's validation bubbles with a site-styled toast. */
export function FormValidation() {
  useEffect(() => {
    let handled = false;
    const onInvalid = (event: Event) => {
      event.preventDefault();
      // "invalid" fires once per field; report only the first one of a submit.
      if (handled) return;
      handled = true;
      window.setTimeout(() => (handled = false), 0);
      const field = event.target as Field;
      const name =
        field.getAttribute("aria-label") ||
        field.getAttribute("placeholder") ||
        field.labels?.[0]?.textContent?.trim();
      field.focus();
      toast.error(name ? `${name}: ${messageFor(field)}` : messageFor(field), {
        id: "form-invalid",
      });
    };
    document.addEventListener("invalid", onInvalid, true);
    return () => document.removeEventListener("invalid", onInvalid, true);
  }, []);
  return null;
}
