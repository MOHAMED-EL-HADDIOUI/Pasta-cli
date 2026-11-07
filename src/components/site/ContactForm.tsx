import { useRef, useState, type FormEvent } from "react";
import { AlertCircle, Check, Copy, Mail, RotateCcw, Send } from "lucide-react";
import { Button } from "../ui/Button";
import { Field } from "../ui/Field";
import { Input } from "../ui/Input";
import { Select } from "../ui/Select";
import { Textarea } from "../ui/Textarea";
import { SUPPORT_EMAIL, SUPPORT_TOPICS, topicLabel } from "../../content/contact";

interface FormValues {
  name: string;
  email: string;
  topic: string;
  message: string;
}

type FormErrors = Partial<Record<keyof FormValues, string>>;
type FieldName = keyof FormValues;

const EMPTY: FormValues = { name: "", email: "", topic: "problem", message: "" };
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MIN_MESSAGE = 20;

function validate(values: FormValues): FormErrors {
  const errors: FormErrors = {};
  if (!values.name.trim()) {
    errors.name = "Tell us who you are — a first name is enough.";
  }
  if (!values.email.trim()) {
    errors.email = "We need an address to reply to.";
  } else if (!EMAIL_PATTERN.test(values.email.trim())) {
    errors.email = "That does not look like an email address.";
  }
  if (!values.message.trim()) {
    errors.message = "Tell us what you need.";
  } else if (values.message.trim().length < MIN_MESSAGE) {
    errors.message = `A little more detail helps — at least ${MIN_MESSAGE} characters.`;
  }
  return errors;
}

function compose(values: FormValues): string {
  return [
    `To: ${SUPPORT_EMAIL}`,
    `Subject: [Pasta] ${topicLabel(values.topic)}`,
    "",
    values.message.trim(),
    "",
    "—",
    values.name.trim(),
    values.email.trim(),
  ].join("\n");
}

/**
 * The support form.
 *
 * Pasta ships no mail server, and pretending otherwise would mean a form
 * that silently swallows what people type. Instead the form validates the
 * message properly and then hands the reader a finished, copyable draft to
 * send from their own mail client — nothing is lost, and nothing is
 * claimed to have been delivered.
 */
export function ContactForm() {
  const [values, setValues] = useState<FormValues>(EMPTY);
  const [errors, setErrors] = useState<FormErrors>({});
  const [draft, setDraft] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const refs = useRef<Partial<Record<FieldName, HTMLElement | null>>>({});

  function update(field: FieldName, value: string) {
    setValues((previous) => ({ ...previous, [field]: value }));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found = validate(values);
    setErrors(found);
    setCopied(false);
    setCopyFailed(false);

    const firstInvalid = (Object.keys(found) as FieldName[]).find((key) => found[key]);
    if (firstInvalid) {
      refs.current[firstInvalid]?.focus();
      return;
    }
    setDraft(compose(values));
  }

  function reset() {
    setValues(EMPTY);
    setErrors({});
    setDraft(null);
    setCopied(false);
    setCopyFailed(false);
  }

  async function copyDraft() {
    if (!draft) return;
    try {
      await navigator.clipboard.writeText(draft);
      setCopied(true);
      setCopyFailed(false);
    } catch {
      setCopied(false);
      setCopyFailed(true);
    }
  }

  if (draft) {
    return (
      <div className="panel p-6">
        <div className="flex items-start gap-3">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[var(--success-subtle)] text-[var(--success)]">
            <Check className="size-4" aria-hidden="true" />
          </span>
          <div>
            <h3 className="text-base font-bold text-[var(--ink-strong)]">Your message is ready</h3>
            <p className="mt-1 text-sm leading-relaxed text-[var(--ink-muted)]">
              Nothing has been sent yet — Pasta has no server of its own. Copy the message below and
              send it from your own mail client, or open it there directly.
            </p>
          </div>
        </div>

        <label htmlFor="contact-draft" className="sr-only">
          Your message, ready to send
        </label>
        <Textarea
          id="contact-draft"
          readOnly
          rows={10}
          value={draft}
          className="mt-5 font-mono text-[0.8125rem]"
        />

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button type="button" variant="primary" onClick={copyDraft}>
            {copied ? (
              <Check className="size-4" aria-hidden="true" />
            ) : (
              <Copy className="size-4" aria-hidden="true" />
            )}
            {copied ? "Copied" : "Copy the message"}
          </Button>
          <Button asChild variant="secondary">
            <a
              href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(
                `[Pasta] ${topicLabel(values.topic)}`,
              )}&body=${encodeURIComponent(values.message.trim())}`}
            >
              <Mail className="size-4" aria-hidden="true" />
              Open in your mail app
            </a>
          </Button>
          <Button type="button" variant="ghost" onClick={reset}>
            <RotateCcw className="size-4" aria-hidden="true" />
            Write another
          </Button>
        </div>

        <p aria-live="polite" className="mt-3 text-xs text-[var(--ink-muted)]">
          {copied && "The message is on your clipboard — paste it into your mail client."}
          {copyFailed &&
            "The clipboard is not available here. Select the text above and copy it manually."}
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="panel p-6">
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Your name *" htmlFor="contact-name" error={errors.name}>
          <Input
            id="contact-name"
            name="name"
            value={values.name}
            autoComplete="name"
            aria-required="true"
            aria-invalid={errors.name ? true : undefined}
            onChange={(event) => update("name", event.target.value)}
            ref={(node) => {
              refs.current.name = node;
            }}
          />
        </Field>

        <Field label="Email *" htmlFor="contact-email" error={errors.email}>
          <Input
            id="contact-email"
            name="email"
            type="email"
            value={values.email}
            autoComplete="email"
            aria-required="true"
            aria-invalid={errors.email ? true : undefined}
            onChange={(event) => update("email", event.target.value)}
            ref={(node) => {
              refs.current.email = node;
            }}
          />
        </Field>
      </div>

      <Field
        label="What is this about?"
        htmlFor="contact-topic"
        className="mt-5"
        hint="Pick the closest one — it tells us who should answer."
      >
        <Select
          id="contact-topic"
          name="topic"
          value={values.topic}
          onChange={(event) => update("topic", event.target.value)}
        >
          {SUPPORT_TOPICS.map((topic) => (
            <option key={topic.value} value={topic.value}>
              {topic.label}
            </option>
          ))}
        </Select>
      </Field>

      <Field
        label="Your message *"
        htmlFor="contact-message"
        className="mt-5"
        error={errors.message}
        hint="What you were trying to do, what happened instead, and what you expected."
      >
        <Textarea
          id="contact-message"
          name="message"
          rows={6}
          value={values.message}
          aria-required="true"
          aria-invalid={errors.message ? true : undefined}
          onChange={(event) => update("message", event.target.value)}
          ref={(node) => {
            refs.current.message = node;
          }}
        />
      </Field>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Button type="submit" variant="primary">
          <Send className="size-4" aria-hidden="true" />
          Prepare my message
        </Button>
        <p className="text-xs text-[var(--ink-muted)]">Fields marked * are required.</p>
      </div>

      <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-[var(--ink-muted)]">
        <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        <span>
          Pasta runs entirely on your machine and sends no telemetry, so this form does not post
          anywhere. It builds the message and hands it to you.
        </span>
      </p>
    </form>
  );
}
