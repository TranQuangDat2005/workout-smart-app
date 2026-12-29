import { useId, useRef, useState, type FormHTMLAttributes } from 'react';
import './validatedForm.css';

import {fieldError,type Field} from './fieldValidation';
type Issue = { name: string; message: string };
type Props = FormHTMLAttributes<HTMLFormElement> & {
  check?: (data: FormData) => Issue | undefined;
};
function isField(el: Element): el is Field {
  return (
    el instanceof HTMLInputElement ||
    el instanceof HTMLSelectElement ||
    el instanceof HTMLTextAreaElement
  );
}

// Preserve native constraints and React form handlers, with consistent localized feedback.
export default function ValidatedForm({
  children,
  onSubmit,
  check,
  onInput,
  onReset,
  ...props
}: Props) {
  const [message, setMessage] = useState('');
  const id = useId();
  const marked = useRef<Field>();
  function clear() {
    const old = marked.current;
    if (old) {
      old.removeAttribute('aria-invalid');
      old.removeAttribute('aria-errormessage');
      marked.current = undefined;
    }
    setMessage('');
  }
  function report(el: Field | undefined, reason: string) {
    if (el) {
      marked.current = el;
      el.setAttribute('aria-invalid', 'true');
      el.setAttribute('aria-errormessage', id);
      for (let parent = el.parentElement; parent; parent = parent.parentElement)
        if (parent instanceof HTMLDetailsElement) parent.open = true;
      el.focus();
    }
    const label =
      el?.getAttribute('aria-label') || el?.labels?.[0]?.firstChild?.textContent?.trim();
    if (!label || label.length > 64 || el?.dataset.apiKey !== undefined) setMessage(reason);
    else if (reason === 'Không được để trống.') setMessage(label + ' không được để trống.');
    else setMessage(label + ' · ' + reason);
  }
  return (
    <form
      {...props}
      noValidate
      onInput={(e) => {
        if (message) clear();
        onInput?.(e);
      }}
      onReset={(e) => {
        clear();
        onReset?.(e);
      }}
      onSubmit={(e) => {
        e.preventDefault();
        clear();
        const form = e.currentTarget;
        const fields = Array.from(form.elements).filter(isField);
        for (const field of fields) {
          const error = fieldError(field);
          if (error) return report(field, error);
        }
        const issue = check?.(new FormData(form));
        if (issue)
          return report(
            fields.find((f) => f.name === issue.name),
            issue.message,
          );
        onSubmit?.(e);
      }}
    >
      {children}
      {message && (
        <p role="alert" id={id} className="form-issue">
          {message}
        </p>
      )}
    </form>
  );
}
