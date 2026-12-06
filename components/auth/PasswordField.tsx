'use client';

import { Eye, EyeOff } from 'lucide-react';
import { type InputHTMLAttributes, useState } from 'react';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { label?: string };

export function PasswordField({ label, className = 'field', ...props }: Props) {
  const [visible, setVisible] = useState(false);
  const input = (
    <span className="relative block">
      <input {...props} type={visible ? 'text' : 'password'} className={`${className} pr-12`} />
      <button type="button" aria-label={visible ? 'Ocultar senha' : 'Mostrar senha'} aria-pressed={visible} onClick={() => setVisible((value) => !value)} className="absolute right-1 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-lg text-text-secondary hover:text-text-primary">
        {visible ? <EyeOff size={19} aria-hidden="true" /> : <Eye size={19} aria-hidden="true" />}
      </button>
    </span>
  );
  return label ? <label className="block font-semibold">{label}{input}</label> : input;
}
